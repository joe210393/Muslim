import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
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
  resolveContractExpiresOn,
  type DemoDataset,
  type RenewalCaseItem,
  type RenewalIntentStatus,
  type RenewalPriorDetails,
  type RenewalSurveyStatus,
} from "@mf/contracts";
import { ClientError } from "../services/types";
import { ensureOperationSetting, type PlatformState } from "./platform";
import { upsertMockSurveyResponse } from "./surveys";

type Actor = DemoDataset["users"][number];

export type MockRenewalCase = {
  id: string;
  organizationId: string;
  certificationId: string | null;
  contractId: string | null;
  priorPaymentId: string | null;
  certificateNo: string;
  certificateIssuedOn: string;
  certificateValidUntil: string;
  planSummaryLabel: string;
  priorDetails: RenewalPriorDetails;
  intentStatus: RenewalIntentStatus;
  declineReason: string | null;
  nextRemindOn: string | null;
  surveyStatus: RenewalSurveyStatus;
  surveyAnswers: ReturnType<typeof emptyRenewalSurveyAnswers> | null;
  surveySubmittedAt: string | null;
  resultingPaymentId: string | null;
  resultingApplicationId: string | null;
  completedAt: string | null;
  version: number;
  updatedAt: string;
};

function ensureRenewalCases(platform: PlatformState) {
  platform.renewalCases ??= [];
  return platform.renewalCases;
}

function priorFromPayment(
  platform: PlatformState,
  data: DemoDataset,
  organizationId: string,
  applicationId: string,
  categoryCode?: string | null,
): { prior: RenewalPriorDetails; paymentId: string | null; label: string; contractId: string | null; needsManualConfirm: boolean } {
  const org = data.organizations.find((item) => item.id === organizationId);
  const contract = platform.contracts.find((item) => item.applicationId === applicationId && item.status !== "VOID") ?? null;
  const payment = contract?.paymentId
    ? platform.payments.find((item) => item.id === contract.paymentId && item.organizationId === organizationId) ?? null
    : null;
  const needsManualConfirm = !payment;
  const snap = payment?.applicantSnapshot
    ? paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot)
    : null;
  const s = snap?.success ? snap.data : null;
  const staffMap = (org?.categoryStaff && typeof org.categoryStaff === "object")
    ? (org.categoryStaff as Record<string, unknown>)
    : {};
  const staff = (s?.staff as unknown as Record<string, unknown> | undefined)
    ?? (categoryCode ? (staffMap[categoryCode] as Record<string, unknown> | undefined) : undefined)
    ?? {};
  const details = restoreWizardDetailsFromSnapshot(s);
  const prior = renewalPriorDetailsSchema.parse({
    wizardCardId: s?.wizardCardId ?? "",
    planSummaryLabel: s?.planSummaryLabel ?? payment?.planName ?? "",
    venue: details.venue,
    meals: details.meals,
    size: details.size,
    bf: details.bf,
    food: details.food,
    products: details.products,
    extras: details.extras,
    organizationName: s?.organizationName ?? org?.organizationName ?? "",
    organizationNameEn: s?.organizationNameEn ?? org?.organizationNameEn ?? "",
    address: s?.address ?? org?.address ?? "",
    addressEn: s?.addressEn ?? org?.addressEn ?? "",
    contactPhone: s?.contactPhone ?? org?.contactPhone ?? "",
    taxId: s?.taxId ?? org?.taxId ?? null,
    contactName: s?.contactName ?? org?.contactName ?? "",
    businessRegistrationName: s?.businessRegistrationName ?? org?.businessRegistrationName ?? null,
    businessRegistrationAddress: s?.businessRegistrationAddress ?? org?.businessRegistrationAddress ?? null,
    companyScale: s?.companyScale ?? org?.companyScale ?? "",
    staff,
  });
  return {
    prior,
    paymentId: payment?.id ?? null,
    label: needsManualConfirm ? "" : (prior.planSummaryLabel || payment?.planName || ""),
    contractId: contract?.id ?? null,
    needsManualConfirm,
  };
}

function mockRenewalUntil(platform: PlatformState, cert: DemoDataset["certifications"][number]): string {
  const contract = platform.contracts.find((item) => item.applicationId === cert.applicationId && (item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED"))
    ?? platform.contracts.find((item) => item.applicationId === cert.applicationId && item.status !== "VOID");
  return resolveContractExpiresOn({
    signedAt: contract?.signedAt ?? null,
    certificateValidUntil: cert.validUntilDate,
    plannedExpiresOn: contract?.fill?.expiresOn ?? null,
  }) ?? cert.validUntilDate;
}

function present(platform: PlatformState, data: DemoDataset, row: MockRenewalCase, windowDays = CONTRACT_RENEWAL_WINDOW_DAYS): RenewalCaseItem {
  const org = data.organizations.find((item) => item.id === row.organizationId);
  const daysRemaining = daysUntilDateOnly(row.certificateValidUntil);
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: org?.organizationName ?? "",
    certificationId: row.certificationId,
    contractId: row.contractId,
    priorPaymentId: row.priorPaymentId,
    certificateNo: row.certificateNo,
    certificateIssuedOn: row.certificateIssuedOn,
    certificateValidUntil: row.certificateValidUntil,
    daysRemaining,
    needsStaffConfirm: daysRemaining > windowDays && (row.intentStatus === "WILL_RENEW" || row.surveyStatus !== "NONE" || Boolean(row.resultingPaymentId)) && !row.completedAt,
    needsManualConfirm: !row.priorPaymentId,
    planSummaryLabel: row.planSummaryLabel,
    priorDetails: row.priorDetails,
    intentStatus: row.intentStatus,
    declineReason: row.declineReason,
    nextRemindOn: row.nextRemindOn,
    surveyStatus: row.surveyStatus,
    surveyAnswers: row.surveyAnswers,
    surveySubmittedAt: row.surveySubmittedAt,
    resultingPaymentId: row.resultingPaymentId,
    resultingApplicationId: row.resultingApplicationId ?? null,
    completedAt: row.completedAt ?? null,
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

export function listRenewalCases(platform: PlatformState, actor: Actor, data: DemoDataset): RenewalCaseItem[] {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ClientError("只有業者可以查看續約", { status: 403, code: "FORBIDDEN" });
  }
  const organizationId = actor.organizationId;
  const windowDays = ensureOperationSetting(platform).renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const cases = ensureRenewalCases(platform);
  const orgApps = new Set(data.applications.filter((item) => item.organizationId === organizationId).map((item) => item.id));
  const certs = data.certifications.filter((item) => orgApps.has(item.applicationId));

  for (const cert of certs) {
    const until = mockRenewalUntil(platform, cert);
    const remaining = daysUntilDateOnly(until);
    const existing = cases.find((item) => item.certificationId === cert.id);
    const successor = data.applications.find((item) => item.priorApplicationId === cert.applicationId);
    if (successor) {
      if (existing) {
        const app = data.applications.find((item) => item.id === cert.applicationId);
        const category = data.categories.find((item) => item.id === app?.categoryId);
        existing.priorDetails = priorFromPayment(platform, data, organizationId, cert.applicationId, category?.code).prior;
        existing.resultingApplicationId = successor.id;
        const successorCert = data.certifications.find((item) => item.applicationId === successor.id);
        if (successorCert && !existing.completedAt) existing.completedAt = new Date().toISOString();
        const priorContract = existing.contractId
          ? platform.contracts.find((item) => item.id === existing.contractId)
          : platform.contracts.find((item) => item.applicationId === cert.applicationId);
        if (successorCert && priorContract?.status === "SIGNED") priorContract.status = "RENEWED";
      }
      continue;
    }
    if (!existing && (remaining > windowDays || remaining < 0)) continue;
    const app = data.applications.find((item) => item.id === cert.applicationId);
    const category = data.categories.find((item) => item.id === app?.categoryId);
    const built = priorFromPayment(platform, data, organizationId, cert.applicationId, category?.code);
    if (!existing) {
      cases.push({
        id: crypto.randomUUID(),
        organizationId,
        certificationId: cert.id,
        contractId: built.contractId,
        priorPaymentId: built.paymentId,
        certificateNo: cert.certificateNo,
        certificateIssuedOn: cert.issuedOnDate,
        certificateValidUntil: until,
        planSummaryLabel: built.label,
        priorDetails: built.prior,
        intentStatus: "PENDING_REMIND",
        declineReason: null,
        nextRemindOn: null,
        surveyStatus: "NONE",
        surveyAnswers: null,
        surveySubmittedAt: null,
        resultingPaymentId: null,
        resultingApplicationId: null,
        completedAt: null,
        version: 1,
        updatedAt: new Date().toISOString(),
      });
    } else {
      existing.certificateNo = cert.certificateNo;
      existing.certificateIssuedOn = cert.issuedOnDate;
      existing.certificateValidUntil = until;
      existing.contractId = existing.contractId ?? built.contractId;
      existing.priorPaymentId = built.paymentId;
      existing.planSummaryLabel = built.needsManualConfirm ? "" : (built.label || existing.planSummaryLabel);
      if (!built.needsManualConfirm) existing.priorDetails = built.prior;
      if (existing.intentStatus === "DEFERRED") existing.nextRemindOn = nextRenewalRemindOn(until);
    }
  }

  return cases
    .filter((item) => item.organizationId === organizationId)
    .sort((a, b) => a.certificateValidUntil.localeCompare(b.certificateValidUntil))
    .map((item) => present(platform, data, item, windowDays))
    .filter((item) => !renewalPendingOutsideWindow(item, windowDays) || item.intentStatus === "WILL_RENEW" || Boolean(item.resultingPaymentId) || Boolean(item.completedAt) || item.intentStatus === "DECLINED");
}

export function getRenewalCase(platform: PlatformState, actor: Actor, data: DemoDataset, id: string): RenewalCaseItem {
  listRenewalCases(platform, actor, data);
  const row = ensureRenewalCases(platform).find((item) => item.id === id && item.organizationId === actor.organizationId);
  if (!row) throw new ClientError("找不到續約案件", { status: 404, code: "NOT_FOUND" });
  const windowDays = ensureOperationSetting(platform).renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const item = present(platform, data, row, windowDays);
  if (renewalPendingOutsideWindow(item, windowDays)) {
    throw new ClientError("證書效期已調整，目前不在續約提醒期間", { status: 404, code: "NOT_FOUND" });
  }
  return item;
}

export function decideRenewalIntent(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, input: unknown): RenewalCaseItem {
  listRenewalCases(platform, actor, data);
  const parsed = decideRenewalIntentSchema.parse(input);
  const row = ensureRenewalCases(platform).find((item) => item.id === id && item.organizationId === actor.organizationId);
  if (!row) throw new ClientError("找不到續約案件", { status: 404, code: "NOT_FOUND" });
  if (row.version !== parsed.expectedVersion) {
    throw new ClientError("資料已被更新，請重新整理後再試", { status: 409, code: "VERSION_CONFLICT" });
  }
  if (row.resultingPaymentId) throw new ClientError("此續約已送出選方案，不可再改意向", { status: 400, code: "VALIDATION_ERROR" });
  const windowDays = ensureOperationSetting(platform).renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const current = present(platform, data, row, windowDays);
  if (!renewalApplicantCanContinue(current, windowDays) || current.needsStaffConfirm) {
    throw new ClientError("證書效期已調整，目前不在續約提醒期間，不能決定續約意願", { status: 400, code: "VALIDATION_ERROR" });
  }

  if (parsed.decision === "will_renew") {
    row.intentStatus = "WILL_RENEW";
    row.declineReason = null;
    row.nextRemindOn = null;
    if (row.surveyStatus === "NONE") row.surveyStatus = "DRAFT";
  } else if (parsed.decision === "defer") {
    row.intentStatus = "DEFERRED";
    row.declineReason = null;
    row.nextRemindOn = nextRenewalRemindOn(row.certificateValidUntil);
  } else {
    row.intentStatus = "DECLINED";
    row.declineReason = parsed.declineReason ?? null;
    row.nextRemindOn = null;
    const contract = row.contractId ? platform.contracts.find((item) => item.id === row.contractId) : null;
    if (contract && contract.status === "SIGNED") contract.status = "NOT_RENEWED";
  }
  row.version += 1;
  row.updatedAt = new Date().toISOString();
  return present(platform, data, row);
}

export function saveRenewalSurvey(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, input: unknown): RenewalCaseItem {
  listRenewalCases(platform, actor, data);
  const parsed = saveRenewalSurveySchema.parse(input);
  const row = ensureRenewalCases(platform).find((item) => item.id === id && item.organizationId === actor.organizationId);
  if (!row) throw new ClientError("找不到續約案件", { status: 404, code: "NOT_FOUND" });
  if (row.version !== parsed.expectedVersion) {
    throw new ClientError("資料已被更新，請重新整理後再試", { status: 409, code: "VERSION_CONFLICT" });
  }
  if (row.intentStatus !== "WILL_RENEW") throw new ClientError("請先選擇要續約", { status: 400, code: "VALIDATION_ERROR" });
  if (row.resultingPaymentId) throw new ClientError("此續約已送出選方案", { status: 400, code: "VALIDATION_ERROR" });
  const windowDays = ensureOperationSetting(platform).renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const current = present(platform, data, row, windowDays);
  if (!renewalApplicantCanContinue(current, windowDays) || current.needsStaffConfirm) {
    throw new ClientError("證書效期已調整，目前不在續約提醒期間，不能填寫問卷", { status: 400, code: "VALIDATION_ERROR" });
  }

  if (parsed.submit) {
    row.surveyAnswers = renewalSurveyAnswersSchema.parse(parsed.answers);
    row.surveyStatus = "SUBMITTED";
    row.surveySubmittedAt = new Date().toISOString();
    const org = data.organizations.find((item) => item.id === row.organizationId);
    upsertMockSurveyResponse(platform, data, {
      renewalCaseId: row.id,
      organizationId: row.organizationId,
      organizationName: org?.organizationName ?? "",
      taxId: org?.taxId ?? null,
      certificateNo: row.certificateNo,
      certificateValidUntil: row.certificateValidUntil,
      answers: row.surveyAnswers as unknown as Record<string, unknown>,
      submittedAt: row.surveySubmittedAt,
    });
  } else {
    row.surveyAnswers = renewalSurveyDraftSchema.parse(parsed.answers) as ReturnType<typeof emptyRenewalSurveyAnswers>;
    row.surveyStatus = "DRAFT";
  }
  row.version += 1;
  row.updatedAt = new Date().toISOString();
  return present(platform, data, row);
}

export function adminGetRenewalCase(platform: PlatformState, data: DemoDataset, id: string): RenewalCaseItem {
  const row = ensureRenewalCases(platform).find((item) => item.id === id);
  if (!row) throw new ClientError("找不到續約案件", { status: 404, code: "NOT_FOUND" });
  return present(platform, data, row);
}

export function listAdminRenewalCases(platform: PlatformState, data: DemoDataset): RenewalCaseItem[] {
  const windowDays = ensureOperationSetting(platform).renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  for (const row of ensureRenewalCases(platform)) {
    const cert = row.certificationId ? data.certifications.find((item) => item.id === row.certificationId) : null;
    if (!cert) continue;
    const until = mockRenewalUntil(platform, cert);
    row.certificateValidUntil = until;
    if (row.intentStatus === "DEFERRED") row.nextRemindOn = nextRenewalRemindOn(until);
  }
  return ensureRenewalCases(platform)
    .slice()
    .sort((a, b) => a.certificateValidUntil.localeCompare(b.certificateValidUntil))
    .map((item) => present(platform, data, item, windowDays));
}

export function prepareRenewalPaymentMeta(
  platform: PlatformState,
  renewalCaseId: string,
  cardId: string,
  details: { venue?: string; meals?: string[]; size?: string; bf?: string; food?: string; products?: Array<{ zh: string; en: string }> },
  summaryLabel: string,
) {
  const row = ensureRenewalCases(platform).find((item) => item.id === renewalCaseId);
  if (!row) throw new ClientError("找不到續約案件", { status: 404, code: "NOT_FOUND" });
  if (row.surveyStatus !== "SUBMITTED") throw new ClientError("請先完成成效追蹤問卷再選方案", { status: 400, code: "VALIDATION_ERROR" });
  if (row.resultingPaymentId) throw new ClientError("此續約已送出選方案", { status: 400, code: "VALIDATION_ERROR" });
  if (!row.priorPaymentId) throw new ClientError("找不到這張證書對應的上期付款方案，請先由承辦確認", { status: 400, code: "VALIDATION_ERROR" });
  const diff = computeRenewalDiff({
    priorCardId: row.priorDetails.wizardCardId || "",
    priorDetails: row.priorDetails,
    priorCardName: row.priorDetails.planSummaryLabel || row.priorDetails.wizardCardId,
    nextCardId: cardId,
    nextDetails: details,
    nextCardName: summaryLabel,
  });
  const planChanged = diff.some((line) => line.isPlanChange);
  return {
    renewalCaseId: row.id,
    renewalUnchanged: !planChanged,
    renewalDiscountEligible: !planChanged,
    renewalDiffSummary: diff.map((line) => `${line.label}:${line.detail}`),
  };
}

export function linkRenewalPayment(platform: PlatformState, renewalCaseId: string, paymentId: string) {
  const row = ensureRenewalCases(platform).find((item) => item.id === renewalCaseId);
  if (!row) return;
  row.resultingPaymentId = paymentId;
  row.version += 1;
  row.updatedAt = new Date().toISOString();
}
