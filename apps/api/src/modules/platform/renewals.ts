import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
  ErrorCodes,
  UserRole,
  computeRenewalDiff,
  daysUntilDateOnly,
  decideRenewalIntentSchema,
  emptyRenewalSurveyAnswers,
  nextRenewalRemindOn,
  paymentApplicantSnapshotSchema,
  restoreWizardDetailsFromSnapshot,
  renewalApplicantCanContinue,
  renewalPendingOutsideWindow,
  renewalPriorDetailsSchema,
  renewalSurveyAnswersSchema,
  renewalSurveyDraftSchema,
  saveRenewalSurveySchema,
  plannedExpiresOnFromFill,
  type RenewalCaseItem,
  type RenewalPriorDetails,
} from "@mf/contracts";
import { RenewalIntentStatus, RenewalSurveyStatus } from "@mf/db/enums";
import { Prisma, prisma } from "@mf/db/server";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { assertFeature } from "./access";
import { getOperationSetting } from "./operation-settings";

type PriorSnap = {
  wizardCardId?: string;
  planSummaryLabel?: string;
  venueName?: string;
  meals?: string[];
  sizeLabel?: string;
  size?: string;
  bf?: string;
  food?: string;
  productItems?: Array<{ zh: string; en: string }>;
  wizardExtras?: Record<string, string | string[]>;
  verificationChecks?: Record<string, boolean>;
  organizationName?: string;
  organizationNameEn?: string | null;
  address?: string;
  addressEn?: string | null;
  contactPhone?: string;
  taxId?: string | null;
  contactName?: string;
  businessRegistrationName?: string | null;
  businessRegistrationAddress?: string | null;
  companyScale?: string;
  staff?: Record<string, unknown>;
};

function priorFromSnapshot(snap: PriorSnap | null | undefined, fallbackOrg?: {
  organizationName: string;
  organizationNameEn: string | null;
  address: string | null;
  addressEn: string | null;
  contactPhone: string | null;
  taxId: string | null;
  contactName: string | null;
  businessRegistrationName: string | null;
  businessRegistrationAddress: string | null;
  companyScale: string | null;
  categoryStaff: unknown;
}, categoryCode?: string | null): RenewalPriorDetails {
  const staffMap = (fallbackOrg?.categoryStaff && typeof fallbackOrg.categoryStaff === "object")
    ? (fallbackOrg.categoryStaff as Record<string, unknown>)
    : {};
  const staff = (snap?.staff as Record<string, unknown> | undefined)
    ?? (categoryCode ? (staffMap[categoryCode] as Record<string, unknown> | undefined) : undefined)
    ?? {};
  const details = restoreWizardDetailsFromSnapshot(snap);
  return renewalPriorDetailsSchema.parse({
    wizardCardId: snap?.wizardCardId ?? "",
    planSummaryLabel: snap?.planSummaryLabel ?? "",
    venue: details.venue,
    meals: details.meals,
    size: details.size,
    bf: details.bf,
    food: details.food,
    products: details.products,
    extras: details.extras,
    organizationName: snap?.organizationName ?? fallbackOrg?.organizationName ?? "",
    organizationNameEn: snap?.organizationNameEn ?? fallbackOrg?.organizationNameEn ?? "",
    address: snap?.address ?? fallbackOrg?.address ?? "",
    addressEn: snap?.addressEn ?? fallbackOrg?.addressEn ?? "",
    contactPhone: snap?.contactPhone ?? fallbackOrg?.contactPhone ?? "",
    taxId: snap?.taxId ?? fallbackOrg?.taxId ?? null,
    contactName: snap?.contactName ?? fallbackOrg?.contactName ?? "",
    businessRegistrationName: snap?.businessRegistrationName ?? fallbackOrg?.businessRegistrationName ?? null,
    businessRegistrationAddress: snap?.businessRegistrationAddress ?? fallbackOrg?.businessRegistrationAddress ?? null,
    companyScale: snap?.companyScale ?? fallbackOrg?.companyScale ?? "",
    staff,
  });
}

function present(row: {
  id: string;
  organizationId: string;
  certificationId: string | null;
  contractId: string | null;
  priorPaymentId: string | null;
  certificateNo: string;
  certificateIssuedOn: string;
  certificateValidUntil: string;
  planSummaryLabel: string;
  priorDetails: unknown;
  intentStatus: RenewalIntentStatus;
  declineReason: string | null;
  nextRemindOn: string | null;
  surveyStatus: RenewalSurveyStatus;
  surveyAnswers: unknown;
  surveySubmittedAt: Date | null;
  resultingPaymentId: string | null;
  resultingApplicationId?: string | null;
  completedAt?: Date | null;
  version: number;
  updatedAt: Date;
  organization?: { organizationName: string };
  needsStaffConfirm?: boolean;
  needsManualConfirm?: boolean;
}, windowDays = CONTRACT_RENEWAL_WINDOW_DAYS): RenewalCaseItem {
  const draft = row.surveyAnswers == null
    ? null
    : renewalSurveyDraftSchema.catch(emptyRenewalSurveyAnswers()).parse(row.surveyAnswers);
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organization?.organizationName ?? "",
    certificationId: row.certificationId,
    contractId: row.contractId,
    priorPaymentId: row.priorPaymentId,
    certificateNo: row.certificateNo,
    certificateIssuedOn: row.certificateIssuedOn,
    certificateValidUntil: row.certificateValidUntil,
    daysRemaining: daysUntilDateOnly(row.certificateValidUntil),
    planSummaryLabel: row.planSummaryLabel,
    priorDetails: renewalPriorDetailsSchema.catch(renewalPriorDetailsSchema.parse({})).parse(row.priorDetails),
    intentStatus: row.intentStatus,
    declineReason: row.declineReason,
    nextRemindOn: row.nextRemindOn,
    surveyStatus: row.surveyStatus,
    surveyAnswers: draft,
    surveySubmittedAt: row.surveySubmittedAt?.toISOString() ?? null,
    resultingPaymentId: row.resultingPaymentId,
    resultingApplicationId: row.resultingApplicationId ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    needsStaffConfirm: Boolean(row.needsStaffConfirm) || (
      daysUntilDateOnly(row.certificateValidUntil) > windowDays
      && (row.intentStatus === "WILL_RENEW" || row.surveyStatus === "SUBMITTED" || Boolean(row.resultingPaymentId))
      && !row.completedAt
    ),
    needsManualConfirm: Boolean(row.needsManualConfirm) || !row.priorPaymentId,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 原合約到期日只讀合約快照，不用證書到期日填補。 */
export async function originalContractExpiresOn(contractId: string | null | undefined): Promise<string | null> {
  if (!contractId) return null;
  const contract = await prisma.contractRecord.findUnique({
    where: { id: contractId },
    select: { fillSnapshot: true },
  });
  if (!contract?.fillSnapshot || typeof contract.fillSnapshot !== "object" || Array.isArray(contract.fillSnapshot)) {
    return null;
  }
  return plannedExpiresOnFromFill(contract.fillSnapshot as { expiresOn?: string | null });
}

/** 業者續約依證書起迄；缺證書效期不改用合約日期填補。 */
async function presentForApplicant(item: RenewalCaseItem): Promise<RenewalCaseItem> {
  const until = (item.certificateValidUntil || "").trim();
  return {
    ...item,
    certificationId: null,
    certificateNo: "",
    certificateValidUntil: until,
    daysRemaining: until ? daysUntilDateOnly(until) : 0,
  };
}

type LinkedPayment = {
  id: string;
  planName: string;
  applicantSnapshot: unknown;
};

async function priorPaymentForCertificate(input: {
  applicationId: string;
  organizationId: string;
  contractPaymentId?: string | null;
}): Promise<{ payment: LinkedPayment | null; contractId: string | null; needsManualConfirm: boolean }> {
  const contract = await prisma.contractRecord.findFirst({
    where: {
      applicationId: input.applicationId,
      status: { in: ["SIGNED", "RENEWED", "NOT_RENEWED", "ISSUED", "PENDING_SEAL", "PREPARED"] },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, paymentId: true },
  });
  const paymentId = contract?.paymentId ?? input.contractPaymentId ?? null;
  if (!paymentId) return { payment: null, contractId: contract?.id ?? null, needsManualConfirm: true };
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    select: { id: true, organizationId: true, planName: true, applicantSnapshot: true },
  });
  if (!payment || payment.organizationId !== input.organizationId) {
    return { payment: null, contractId: contract?.id ?? null, needsManualConfirm: true };
  }
  return { payment, contractId: contract?.id ?? null, needsManualConfirm: false };
}

async function resolvedRenewalUntil(input: {
  applicationId?: string | null;
  contractId?: string | null;
  certificateValidUntil?: string | null;
}): Promise<string | null> {
  const certUntil = (input.certificateValidUntil || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(certUntil)) return certUntil;
  return null;
}

async function refreshRenewalCertificate(id: string) {
  const row = await prisma.renewalCase.findUniqueOrThrow({
    where: { id },
    include: { organization: { select: { organizationName: true } } },
  });
  if (!row.certificationId) return row;
  const cert = await prisma.certification.findUnique({
    where: { id: row.certificationId },
    select: { applicationId: true, certificateNo: true, issuedOnDate: true, validUntilDate: true },
  });
  if (!cert) return row;
  const until = (await resolvedRenewalUntil({
    applicationId: cert.applicationId,
    contractId: row.contractId,
    certificateValidUntil: cert.validUntilDate,
  }));
  if (!until) return row;
  return prisma.renewalCase.update({
    where: { id: row.id },
    data: {
      certificateNo: cert.certificateNo,
      certificateIssuedOn: cert.issuedOnDate,
      certificateValidUntil: until,
      ...(row.intentStatus === "DEFERRED" ? { nextRemindOn: nextRenewalRemindOn(until) } : {}),
    },
    include: { organization: { select: { organizationName: true } } },
  });
}

function assertRenewalStage(item: RenewalCaseItem, windowDays: number, action: string) {
  if (!renewalApplicantCanContinue(item, windowDays)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `合約效期已調整，目前不在續約提醒期間，不能${action}`);
  }
}

async function reminderDays() {
  const setting = await getOperationSetting();
  return setting.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
}

async function restoreStoredPriorDetails<T extends {
  id: string;
  organizationId: string;
  priorPaymentId: string | null;
  priorDetails: unknown;
}>(row: T): Promise<T> {
  if (!row.priorPaymentId) return row;
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: row.priorPaymentId },
    select: { applicantSnapshot: true, organizationId: true },
  });
  if (!payment || payment.organizationId !== row.organizationId) return row;
  const snapParsed = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  if (!snapParsed.success) return row;
  const org = await prisma.organization.findUnique({ where: { id: row.organizationId } });
  const priorDetails = priorFromSnapshot(snapParsed.data, org ?? undefined, snapParsed.data.categoryCode);
  await prisma.renewalCase.update({
    where: { id: row.id },
    data: { priorDetails: priorDetails as unknown as Prisma.InputJsonValue },
  });
  return { ...row, priorDetails };
}

/** 依即將到期證書／已存在案件，同步並回傳業者續約清單。 */
export async function listRenewalCases(actor: SessionActor): Promise<RenewalCaseItem[]> {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以查看續約");
  }
  const organizationId = actor.organizationId;
  const windowDays = await reminderDays();
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");

  const certs = await prisma.certification.findMany({
    where: { application: { organizationId } },
    include: {
      application: {
        include: {
          contracts: { where: { status: { in: ["SIGNED", "RENEWED", "NOT_RENEWED"] } }, orderBy: { updatedAt: "desc" }, take: 1 },
        },
      },
    },
    orderBy: { validUntilDate: "asc" },
  });

  for (const cert of certs) {
    const until = (await resolvedRenewalUntil({
      applicationId: cert.applicationId,
      contractId: cert.application.contracts[0]?.id ?? null,
      certificateValidUntil: cert.validUntilDate,
    }));
    if (!until) continue;
    const remaining = daysUntilDateOnly(until);
    const existing = await prisma.renewalCase.findUnique({ where: { certificationId: cert.id } });
    const successor = await prisma.application.findFirst({
      where: { priorApplicationId: cert.applicationId },
      select: { id: true },
    });
    if (successor) {
      if (existing) await restoreStoredPriorDetails(existing);
      continue;
    }
    if (!existing && remaining > windowDays) continue;
    if (existing && (existing.intentStatus === "DECLINED" || existing.resultingPaymentId)) {
      // 仍刷新效期，讓提醒重新計算；不刪既有續約紀錄
    } else if (!existing && remaining < 0) {
      continue;
    }

    const app = cert.application;
    const linked = await priorPaymentForCertificate({
      applicationId: cert.applicationId,
      organizationId,
      contractPaymentId: app.contracts[0]?.paymentId ?? null,
    });
    const matchingPay = linked.payment;
    const snapParsed = matchingPay ? paymentApplicantSnapshotSchema.safeParse(matchingPay.applicantSnapshot) : null;
    const snap = snapParsed?.success ? snapParsed.data : null;
    const priorDetails = priorFromSnapshot(snap, org, snap?.categoryCode);
    if (!priorDetails.planSummaryLabel && snap?.planSummaryLabel) {
      priorDetails.planSummaryLabel = snap.planSummaryLabel;
    }
    if (!priorDetails.wizardCardId && snap?.wizardCardId) priorDetails.wizardCardId = snap.wizardCardId;
    const planSummaryLabel = linked.needsManualConfirm
      ? ""
      : (priorDetails.planSummaryLabel || matchingPay?.planName || "");

    if (!existing) {
      await prisma.renewalCase.create({
        data: {
          organizationId,
          certificationId: cert.id,
          contractId: linked.contractId ?? app.contracts[0]?.id ?? null,
          priorPaymentId: matchingPay?.id ?? null,
          certificateNo: cert.certificateNo,
          certificateIssuedOn: cert.issuedOnDate,
          certificateValidUntil: until,
          planSummaryLabel,
          priorDetails: priorDetails as unknown as Prisma.InputJsonValue,
          intentStatus: "PENDING_REMIND",
          surveyStatus: "NONE",
        },
      });
    } else {
      await prisma.renewalCase.update({
        where: { id: existing.id },
        data: {
          certificateValidUntil: until,
          certificateIssuedOn: cert.issuedOnDate,
          certificateNo: cert.certificateNo,
          contractId: existing.contractId ?? linked.contractId ?? app.contracts[0]?.id ?? null,
          priorPaymentId: matchingPay?.id ?? null,
          planSummaryLabel: linked.needsManualConfirm ? "" : (planSummaryLabel || existing.planSummaryLabel),
          priorDetails: linked.needsManualConfirm
            ? (priorFromSnapshot(null, org) as unknown as Prisma.InputJsonValue)
            : (priorDetails as unknown as Prisma.InputJsonValue),
          ...(existing.intentStatus === "DEFERRED" ? { nextRemindOn: nextRenewalRemindOn(until) } : {}),
        },
      });
    }
  }

  const rows = await prisma.renewalCase.findMany({
    where: { organizationId },
    include: { organization: { select: { organizationName: true } } },
    orderBy: { certificateValidUntil: "asc" },
  });
  const visible = rows
    .map((row) => present({
      ...row,
      needsManualConfirm: !row.priorPaymentId,
      needsStaffConfirm: daysUntilDateOnly(row.certificateValidUntil) > windowDays
        && (row.intentStatus === "WILL_RENEW" || row.surveyStatus !== "NONE" || Boolean(row.resultingPaymentId))
        && !row.completedAt,
    }, windowDays))
    .filter((item) => !renewalPendingOutsideWindow(item, windowDays) || item.intentStatus === "WILL_RENEW" || Boolean(item.resultingPaymentId) || Boolean(item.completedAt) || item.intentStatus === "DECLINED");
  return Promise.all(visible.map(presentForApplicant));
}

export async function getRenewalCase(actor: SessionActor, id: string): Promise<RenewalCaseItem> {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以查看續約");
  }
  const row = await prisma.renewalCase.findFirst({
    where: { id, organizationId: actor.organizationId },
    include: { organization: { select: { organizationName: true } } },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到續約案件");
  const refreshed = await restoreStoredPriorDetails(await refreshRenewalCertificate(row.id));
  const windowDays = await reminderDays();
  const item = present({ ...refreshed, needsManualConfirm: !refreshed.priorPaymentId }, windowDays);
  if (renewalPendingOutsideWindow(item, windowDays)) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "合約效期已調整，目前不在續約提醒期間");
  }
  return presentForApplicant(item);
}

export async function decideRenewalIntent(actor: SessionActor, id: string, input: unknown): Promise<RenewalCaseItem> {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以決定續約");
  }
  const parsed = decideRenewalIntentSchema.parse(input);
  const row = await prisma.renewalCase.findFirst({
    where: { id, organizationId: actor.organizationId },
    include: { organization: { select: { organizationName: true } } },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到續約案件");
  if (row.version !== parsed.expectedVersion) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新整理後再試");
  }
  if (row.resultingPaymentId) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此續約已送出選方案，不可再改意向");
  }
  const refreshed = await refreshRenewalCertificate(row.id);
  const windowDays = await reminderDays();
  assertRenewalStage(present(refreshed, windowDays), windowDays, "決定續約意願");

  let intentStatus: RenewalIntentStatus = row.intentStatus;
  let declineReason: string | null = row.declineReason;
  let nextRemindOn: string | null = row.nextRemindOn;
  let surveyStatus = row.surveyStatus;

  if (parsed.decision === "will_renew") {
    intentStatus = "WILL_RENEW";
    declineReason = null;
    nextRemindOn = null;
    if (surveyStatus === "NONE") surveyStatus = "DRAFT";
  } else if (parsed.decision === "defer") {
    intentStatus = "DEFERRED";
    declineReason = null;
    nextRemindOn = nextRenewalRemindOn(refreshed.certificateValidUntil);
  } else {
    intentStatus = "DECLINED";
    declineReason = parsed.declineReason ?? null;
    nextRemindOn = null;
    if (row.contractId) {
      await prisma.contractRecord.updateMany({
        where: { id: row.contractId, organizationId: actor.organizationId, status: "SIGNED" },
        data: { status: "NOT_RENEWED" },
      });
    }
  }

  const updated = await prisma.renewalCase.update({
    where: { id: row.id },
    data: {
      intentStatus,
      declineReason,
      nextRemindOn,
      surveyStatus,
      version: { increment: 1 },
    },
    include: { organization: { select: { organizationName: true } } },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "RENEWAL_INTENT",
      entityType: "RenewalCase",
      entityId: row.id,
      requestId: crypto.randomUUID(),
      safeChanges: { decision: parsed.decision, intentStatus, nextRemindOn, declineReason },
    },
  });
  return presentForApplicant(present(updated));
}

export async function saveRenewalSurvey(actor: SessionActor, id: string, input: unknown): Promise<RenewalCaseItem> {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以填寫成效問卷");
  }
  const parsed = saveRenewalSurveySchema.parse(input);
  const row = await prisma.renewalCase.findFirst({
    where: { id, organizationId: actor.organizationId },
    include: { organization: { select: { organizationName: true } } },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到續約案件");
  if (row.version !== parsed.expectedVersion) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新整理後再試");
  }
  if (row.intentStatus !== "WILL_RENEW") {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先選擇要續約");
  }
  if (row.resultingPaymentId) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此續約已送出選方案");
  }
  const refreshed = await refreshRenewalCertificate(row.id);
  const windowDays = await reminderDays();
  const current = present(refreshed, windowDays);
  if (!renewalApplicantCanContinue(current, windowDays)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "合約效期已調整，目前不在續約提醒期間，不能填寫問卷");
  }

  let surveyAnswers = renewalSurveyDraftSchema.parse(parsed.answers);
  let surveyStatus: RenewalSurveyStatus = "DRAFT";
  let surveySubmittedAt: Date | null = row.surveySubmittedAt;

  if (parsed.submit) {
    surveyAnswers = renewalSurveyAnswersSchema.parse(parsed.answers);
    surveyStatus = "SUBMITTED";
    surveySubmittedAt = new Date();
  }

  const updated = await prisma.renewalCase.update({
    where: { id: row.id },
    data: {
      surveyAnswers: surveyAnswers as unknown as Prisma.InputJsonValue,
      surveyStatus,
      surveySubmittedAt,
      version: { increment: 1 },
    },
    include: { organization: { select: { organizationName: true, taxId: true } } },
  });

  if (parsed.submit && surveySubmittedAt) {
    const { upsertRenewalSurveyResponse } = await import("./surveys");
    await upsertRenewalSurveyResponse({
      actorId: actor.id,
      renewalCaseId: updated.id,
      organizationId: updated.organizationId,
      organizationName: updated.organization.organizationName,
      taxId: updated.organization.taxId,
      certificateNo: updated.certificateNo,
      certificateValidUntil: updated.certificateValidUntil,
      answers: surveyAnswers as unknown as Record<string, unknown>,
      submittedAt: surveySubmittedAt,
    });
  }

  return presentForApplicant(present(updated));
}

/** 承辦／管理員讀取續約案問卷（依付款快照 renewalCaseId 或組織＋證號）。 */
export async function adminRenewalSurvey(actor: SessionActor, renewalCaseId: string) {
  if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.CASE_OFFICER) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有權限查看成效問卷");
  }
  const row = await prisma.renewalCase.findUnique({
    where: { id: renewalCaseId },
    include: { organization: { select: { organizationName: true } } },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到續約案件");
  return present(row);
}

/** 後台續約提醒計數／案件表：列出全部續約案（已開始者不應再掛提醒）。 */
export async function listAdminRenewalCases(actor: SessionActor): Promise<RenewalCaseItem[]> {
  await assertFeature(actor, "contracts.issue");
  const rows = await prisma.renewalCase.findMany({
    include: { organization: { select: { organizationName: true } } },
    orderBy: { certificateValidUntil: "asc" },
  });
  const windowDays = await reminderDays();
  const refreshed = await Promise.all(rows.map(async (row) => refreshRenewalCertificate(row.id).catch(() => row)));
  return refreshed.map((row) => present({
    ...row,
    needsManualConfirm: !row.priorPaymentId,
    needsStaffConfirm: daysUntilDateOnly(row.certificateValidUntil) > windowDays
      && (row.intentStatus === "WILL_RENEW" || row.surveyStatus !== "NONE" || Boolean(row.resultingPaymentId))
      && !row.completedAt,
  }, windowDays));
}

export async function linkRenewalResultingApplication(input: {
  applicationId: string;
  priorApplicationId?: string | null;
  paymentId?: string | null;
  contractId?: string | null;
}) {
  const payment = input.paymentId
    ? await prisma.paymentRecord.findUnique({ where: { id: input.paymentId }, select: { applicantSnapshot: true } })
    : null;
  const snap = payment ? paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot) : null;
  const renewalCaseId = snap?.success ? snap.data.renewalCaseId : undefined;
  const priorCert = input.priorApplicationId
    ? await prisma.certification.findUnique({ where: { applicationId: input.priorApplicationId }, select: { id: true } })
    : null;
  const row = renewalCaseId
    ? await prisma.renewalCase.findUnique({ where: { id: renewalCaseId } })
    : priorCert
      ? await prisma.renewalCase.findUnique({ where: { certificationId: priorCert.id } })
      : input.contractId
        ? await prisma.renewalCase.findFirst({ where: { contractId: input.contractId }, orderBy: { createdAt: "desc" } })
        : null;
  if (!row || row.resultingApplicationId === input.applicationId) return;
  if (row.resultingApplicationId && row.resultingApplicationId !== input.applicationId) return;
  await prisma.renewalCase.update({
    where: { id: row.id },
    data: { resultingApplicationId: input.applicationId, version: { increment: 1 } },
  });
}

export async function completeRenewalForSuccessor(applicationId: string) {
  const successor = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { id: true, priorApplicationId: true, certification: { select: { id: true } } },
  });
  if (!successor?.priorApplicationId || !successor.certification) return false;
  const priorCert = await prisma.certification.findUnique({
    where: { applicationId: successor.priorApplicationId },
    select: { id: true },
  });
  const row = await prisma.renewalCase.findFirst({
    where: {
      OR: [
        { resultingApplicationId: successor.id },
        ...(priorCert ? [{ certificationId: priorCert.id }] : []),
      ],
    },
  });
  if (row && (row.resultingApplicationId !== successor.id || !row.completedAt)) {
    await prisma.renewalCase.update({
      where: { id: row.id },
      data: {
        resultingApplicationId: successor.id,
        completedAt: row.completedAt ?? new Date(),
        version: { increment: 1 },
      },
    });
  }
  await prisma.contractRecord.updateMany({
    where: { applicationId: successor.priorApplicationId, status: "SIGNED" },
    data: { status: "RENEWED" },
  });
  return true;
}

export async function backfillRenewalCompletions(): Promise<{ linked: number; completed: number }> {
  const cases = await prisma.renewalCase.findMany({
    select: {
      id: true,
      certificationId: true,
      contractId: true,
      resultingPaymentId: true,
      resultingApplicationId: true,
      completedAt: true,
      certification: { select: { applicationId: true } },
    },
  });
  let linked = 0;
  let completed = 0;
  for (const row of cases) {
    const priorApplicationId = row.certification?.applicationId
      ?? (row.contractId
        ? (await prisma.contractRecord.findUnique({ where: { id: row.contractId }, select: { applicationId: true } }))?.applicationId ?? null
        : null);
    let successorId = row.resultingApplicationId;
    if (!successorId && priorApplicationId) {
      successorId = (await prisma.application.findFirst({
        where: { priorApplicationId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      }))?.id ?? null;
    }
    if (!successorId && row.resultingPaymentId) {
      successorId = (await prisma.contractRecord.findFirst({
        where: { paymentId: row.resultingPaymentId, applicationId: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { applicationId: true },
      }))?.applicationId ?? null;
    }
    if (successorId && successorId !== row.resultingApplicationId) {
      await prisma.renewalCase.update({
        where: { id: row.id },
        data: { resultingApplicationId: successorId },
      });
      linked += 1;
    }
    if (successorId) {
      const didComplete = await completeRenewalForSuccessor(successorId);
      if (didComplete && !row.completedAt) completed += 1;
    }
  }
  return { linked, completed };
}

export function renewalDiffForSubmit(prior: RenewalPriorDetails, cardId: string, details: {
  venue?: string;
  meals?: string[];
  size?: string;
  bf?: string;
  food?: string;
  products?: Array<{ zh: string; en: string }>;
  extras?: Record<string, string | string[]>;
}, cardName?: string) {
  const lines = computeRenewalDiff({
    priorCardId: prior.wizardCardId || "",
    priorDetails: {
      venue: prior.venue,
      meals: prior.meals,
      size: prior.size,
      bf: prior.bf,
      food: prior.food,
      products: prior.products,
      extras: prior.extras,
    },
    priorCardName: prior.planSummaryLabel || prior.wizardCardId,
    nextCardId: cardId,
    nextDetails: { ...details, extras: details.extras },
    nextCardName: cardName,
  });
  const planChanged = lines.some((line) => line.isPlanChange);
  return {
    summary: lines.map((line) => `${line.label}:${line.detail}`),
    renewalUnchanged: !planChanged,
    renewalDiscountEligible: !planChanged,
  };
}
