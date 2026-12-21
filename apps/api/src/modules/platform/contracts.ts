import {
  ApplicationStatus,
  CASE_DESK_READ_FEATURES,
  ContractStatus,
  ErrorCodes,
  UserRole,
  applicationNeedsContract,
  detectFileSignature,
  extensionForMime,
  formatContractNo,
  ensureContractHtml,
  dayAfterDateOnly,
  certificateDefaultUntil,
  isOpenApplicationForContract,
  issuableApplicationLabel,
  resolveContractExpiresOn,
  contractFillSnapshotSchema,
  contractTemplateCodeForCategory,
  isOfficialContractTemplateCode,
  matchContractForExactLink,
  paymentApplicantSnapshotSchema,
  resolveContractCategoryCode,
  refillContractBodyFields,
  applyContractRemittanceToBody,
  contractPrepareRemittanceIssue,
  applyContractTermDatesToBody,
  returnContractSealSchema,
  contractTermDateIssue,
  plannedExpiresOnFromFill,
  plannedStartsOnFromFill,
  contractCertificateTermMismatch,
  type IssuePreparedContractInput,
  renderContractBody,
  sha256Hex,
  taipeiDateLabel,
  taipeiYear,
  type ContractFillSnapshot,
  type ContractRenewal,
  type ContractTemplateCreate,
  type ContractTemplateWrite,
  type IssueContractInput,
  type ReviseContractInput,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../lib/errors";
import { ensureRenewalNotices } from "../notifications/desk";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { assertAnyFeature, assertFeature } from "./access";
import { renderIssuedContractPdf } from "./contract-pdf";
import { ensureContent } from "./content";

function summary(row: {
  id: string;
  contractNo: string;
  organizationId: string;
  applicationId?: string | null;
  paymentId?: string | null;
  title: string;
  status: ContractStatus;
  signerName: string | null;
  signerTitle: string | null;
  signedAt: Date | null;
  signatureFileId?: string | null;
  faceFileId?: string | null;
  pdfFileId?: string | null;
  version: number;
  contentRevision?: number;
  downloadedContentRevision?: number;
  fillSnapshot?: unknown;
  createdAt: Date;
  organization: { organizationName: string };
}, certificateValidUntil: string | null = null) {
  const signedAt = row.signedAt?.toISOString() ?? null;
  const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
  return {
    id: row.id,
    contractNo: row.contractNo,
    organizationId: row.organizationId,
    applicationId: row.applicationId ?? null,
    paymentId: row.paymentId ?? null,
    organizationName: row.organization.organizationName,
    title: row.title,
    status: row.status,
    signerName: row.signerName,
    signerTitle: row.signerTitle,
    signedAt,
    certificateValidUntil,
    expiresOn: resolveContractExpiresOn({
      signedAt,
      certificateValidUntil,
      plannedExpiresOn: fill.success ? plannedExpiresOnFromFill(fill.data) : null,
    }),
    hasSignature: Boolean(row.signatureFileId),
    hasFace: Boolean(row.faceFileId),
    hasPdf: Boolean(row.pdfFileId),
    version: row.version,
    contentRevision: row.contentRevision ?? 1,
    downloadedContentRevision: row.downloadedContentRevision ?? 0,
    createdAt: row.createdAt.toISOString(),
  };
}

async function assertTemplateMatchesPayment(
  templateCode: string,
  payment: { applicantSnapshot: unknown; planId: string },
  applicationCategoryCode?: string | null,
) {
  const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  const plan = await prisma.servicePlan.findUnique({ where: { id: payment.planId }, select: { categoryCode: true } });
  const categoryCode = resolveContractCategoryCode({
    snapshotCategoryCode: snap.success ? snap.data.categoryCode : null,
    applicationCategoryCode,
    planCategoryCode: plan?.categoryCode ?? null,
  });
  if (templateCode !== contractTemplateCodeForCategory(categoryCode)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此申請類別應使用對應的合約範本");
  }
}

async function certificateUntilByApplicationIds(applicationIds: Array<string | null | undefined>) {
  const ids = [...new Set(applicationIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return new Map<string, string>();
  const rows = await prisma.certification.findMany({
    where: { applicationId: { in: ids } },
    select: { applicationId: true, validUntilDate: true },
  });
  return new Map(rows.map((row) => [row.applicationId, row.validUntilDate]));
}

function presentTemplate(template: { id: string; code: string; revision: number; title: string; body: string; version: number; isActive: boolean; updatedAt: Date }) {
  return { id: template.id, code: template.code, revision: template.revision, title: template.title, body: template.body, version: template.version, isActive: template.isActive, updatedAt: template.updatedAt.toISOString() };
}

export async function listTemplates(actor: SessionActor) {
  await assertFeature(actor, "contracts.issue");
  await ensureContent();
  const rows = await prisma.contractTemplate.findMany({ orderBy: [{ title: "asc" }, { revision: "desc" }] });
  return rows.map(presentTemplate);
}

async function createOfficialTemplateRevision(
  actor: SessionActor,
  code: string,
  input: ContractTemplateCreate,
) {
  if (!isOfficialContractTemplateCode(code)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能為場域、產品或旅行社合約新增版本");
  }
  const latest = await prisma.contractTemplate.aggregate({ where: { code }, _max: { revision: true } });
  const created = await prisma.$transaction(async (tx) => {
    await tx.contractTemplate.updateMany({ where: { code }, data: { isActive: false } });
    return tx.contractTemplate.create({
      data: {
        code,
        revision: (latest._max.revision ?? 0) + 1,
        title: input.title,
        body: ensureContractHtml(input.body),
        isActive: true,
        updatedById: actor.id,
      },
    });
  });
  return presentTemplate(created);
}

export async function createTemplate(actor: SessionActor, input: ContractTemplateCreate) {
  await assertFeature(actor, "contracts.issue");
  if (!input.code) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請指定場域、產品或旅行社合約類型");
  return createOfficialTemplateRevision(actor, input.code, input);
}

export async function createTemplateVersion(actor: SessionActor, id: string, input: ContractTemplateCreate) {
  await assertFeature(actor, "contracts.issue");
  const current = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約範本");
  return createOfficialTemplateRevision(actor, current.code, input);
}

export async function activateTemplate(actor: SessionActor, id: string) {
  await assertFeature(actor, "contracts.issue");
  const current = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約範本");
  if (!isOfficialContractTemplateCode(current.code)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "舊的非正式範本不能設為啟用");
  }
  await prisma.$transaction(async (tx) => {
    await tx.contractTemplate.updateMany({ where: { code: current.code }, data: { isActive: false } });
    await tx.contractTemplate.update({ where: { id }, data: { isActive: true, updatedById: actor.id } });
  });
  const updated = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!updated) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約範本");
  return presentTemplate(updated);
}

export async function saveTemplate(actor: SessionActor, id: string, input: ContractTemplateWrite) {
  await assertFeature(actor, "contracts.issue");
  const result = await prisma.contractTemplate.updateMany({
    where: { id, version: input.expectedVersion },
    data: { title: input.title, body: ensureContractHtml(input.body), updatedById: actor.id, version: { increment: 1 } },
  });
  if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "範本已被更新，請重新載入");
  const template = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!template) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約範本");
  return presentTemplate(template);
}

/** 已核定後不再自動送出合約。保留函式避免舊呼叫端誤發，實際改由承辦確認效期後發出。 */
export async function issuePreparedContractsForApprovedApplications(_organizationId?: string) {
  return 0;
}

export async function listAdminContracts(actor: SessionActor) {
  // 案件表／確認合約列表唯讀：初審／複審／報價／核帳／發約任一。
  await assertAnyFeature(actor, CASE_DESK_READ_FEATURES);
  await ensureRenewalNotices().catch(() => undefined);
  const { persistContractApplicationLinks } = await import("../applications/service");
  await persistContractApplicationLinks().catch(() => undefined);
  const rows = await prisma.contractRecord.findMany({ include: { organization: true }, orderBy: { createdAt: "desc" } });
  const certMap = await certificateUntilByApplicationIds(rows.map((row) => row.applicationId));
  return rows.map((row) => summary(row, row.applicationId ? certMap.get(row.applicationId) ?? null : null));
}

/** 已核帳業者＋尚未完成合約的申請（供發約時帶出類別名稱）。 */
export async function listIssuableOrganizations(actor: SessionActor) {
  await assertFeature(actor, "contracts.issue");
  // 已核帳、尚未有有效合約（含 PREPARED）的驗證付款 → 待確認合約內容。
  const paid = await prisma.paymentRecord.findMany({
    where: { status: "PAID", kind: "VERIFICATION" },
    select: { id: true, organizationId: true },
  });
  if (!paid.length) return [];
  const contracts = await prisma.contractRecord.findMany({
    where: {
      paymentId: { in: paid.map((row) => row.id) },
      status: { not: ContractStatus.VOID },
    },
    select: { paymentId: true, applicationId: true, status: true },
  });
  const coveredPayments = new Set(contracts.map((row) => row.paymentId).filter(Boolean));
  const needsPrepare = paid.filter((row) => !coveredPayments.has(row.id));
  const ids = [...new Set(needsPrepare.map((row) => row.organizationId))];
  if (ids.length === 0) return [];
  const [organizations, applications] = await Promise.all([
    prisma.organization.findMany({
      where: { id: { in: ids } },
      orderBy: { organizationName: "asc" },
      select: { id: true, organizationName: true, taxId: true, address: true, contactName: true },
    }),
    prisma.application.findMany({
      where: {
        organizationId: { in: ids },
        status: { notIn: [ApplicationStatus.REJECTED] },
      },
      include: { category: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const appContracts = await prisma.contractRecord.findMany({
    where: { organizationId: { in: ids }, status: { not: ContractStatus.VOID } },
    select: { applicationId: true, status: true },
  });
  return organizations.map((org) => {
    const pendingApplications = applications
      .filter((app) => app.organizationId === org.id && isOpenApplicationForContract(app.status) && applicationNeedsContract(app.id, appContracts))
      .map((app) => ({
        id: app.id,
        applicationNo: app.applicationNo,
        categoryCode: app.category.code,
        categoryName: app.category.name,
        siteName: app.siteName,
        status: app.status,
        label: issuableApplicationLabel(app.category.name, app.siteName),
        formData: (app.formData ?? {}) as Record<string, unknown>,
      }));
    return { ...org, pendingApplications };
  });
}

export async function listMyContracts(actor: SessionActor) {
  await assertFeature(actor, "contracts.sign");
  if (!actor.organizationId) return [];
  await ensureRenewalNotices().catch(() => undefined);
  const { persistContractApplicationLinks } = await import("../applications/service");
  await persistContractApplicationLinks(actor.organizationId).catch(() => undefined);
  // PREPARED＝內部確認，業者不可見。
  const rows = await prisma.contractRecord.findMany({
    where: {
      organizationId: actor.organizationId,
      status: { notIn: [ContractStatus.VOID, ContractStatus.PREPARED] },
    },
    include: { organization: true },
    orderBy: { createdAt: "desc" },
  });
  const certMap = await certificateUntilByApplicationIds(rows.map((row) => row.applicationId));
  return rows.map((row) => summary(row, row.applicationId ? certMap.get(row.applicationId) ?? null : null));
}

const CONTRACT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertContractId(id: string) {
  if (!CONTRACT_ID_RE.test(id)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
}

async function loadReadable(actor: SessionActor, id: string) {
  assertContractId(id);
  const row = await prisma.contractRecord.findUnique({ where: { id }, include: { organization: true } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  if (actor.role === UserRole.APPLICANT) {
    if (
      actor.organizationId !== row.organizationId
      || row.status === ContractStatus.VOID
      || row.status === ContractStatus.PREPARED
    ) {
      throw new ApiError(404, ErrorCodes.NOT_FOUND, row.status === ContractStatus.VOID ? "這份合約已收回" : "找不到合約");
    }
    await assertFeature(actor, "contracts.sign");
  } else {
    await assertFeature(actor, "contracts.issue");
  }
  return row;
}

async function remittanceForContract(paymentId: string | null | undefined) {
  if (paymentId) {
    const payment = await prisma.paymentRecord.findUnique({
      where: { id: paymentId },
      select: { remittanceSnapshot: true },
    });
    const snap = payment?.remittanceSnapshot;
    if (snap && typeof snap === "object" && !Array.isArray(snap)) {
      const row = snap as Record<string, unknown>;
      return {
        bankName: String(row.bankName ?? ""),
        branchName: String(row.branchName ?? ""),
        bankCode: String(row.bankCode ?? ""),
        accountNo: String(row.accountNo ?? ""),
        accountName: String(row.accountName ?? ""),
      };
    }
  }
  const setting = await prisma.operationSetting.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} });
  return {
    bankName: setting.remitBankName,
    branchName: setting.remitBranchName,
    bankCode: setting.remitBankCode,
    accountNo: setting.remitAccountNo,
    accountName: setting.remitAccountName,
  };
}

function contractBodyFrozen(status: ContractStatus) {
  return status === ContractStatus.SIGNED
    || status === ContractStatus.RENEWED
    || status === ContractStatus.NOT_RENEWED
    || status === ContractStatus.PENDING_SEAL;
}

async function presentContractBody(row: {
  status: ContractStatus;
  bodySnapshot: string;
  fillSnapshot?: unknown;
  paymentId?: string | null;
}) {
  let body = ensureContractHtml(row.bodySnapshot);
  if (contractBodyFrozen(row.status)) return body;
  const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
  if (fill.success) {
    body = applyContractTermDatesToBody(body, fill.data);
  }
  body = applyContractRemittanceToBody(body, await remittanceForContract(row.paymentId));
  return body;
}

async function filledContractBody(
  drafted: string,
  fill: { issuedOn?: string | null; startsOn?: string | null; expiresOn?: string | null },
  paymentId: string | null | undefined,
) {
  const remittance = await remittanceForContract(paymentId);
  const bodySnapshot = applyContractRemittanceToBody(applyContractTermDatesToBody(drafted, fill), remittance);
  const issue = contractPrepareRemittanceIssue(bodySnapshot, remittance);
  if (issue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issue);
  return bodySnapshot;
}

export async function getContract(actor: SessionActor, id: string) {
  const row = await loadReadable(actor, id);
  const stored = ensureContractHtml(row.bodySnapshot);
  if (stored !== row.bodySnapshot && !contractBodyFrozen(row.status)) {
    await prisma.contractRecord.update({ where: { id: row.id }, data: { bodySnapshot: stored } }).catch(() => undefined);
  }
  const body = await presentContractBody({ ...row, bodySnapshot: stored });
  const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
  const certMap = await certificateUntilByApplicationIds([row.applicationId]);
  const certificateValidUntil = row.applicationId ? certMap.get(row.applicationId) ?? null : null;
  const sealReturns = await prisma.contractSealReturn.findMany({
    where: { contractId: row.id },
    include: { returnedBy: { select: { displayName: true } } },
    orderBy: { returnedAt: "desc" },
  });
  return {
    ...summary(row, certificateValidUntil),
    body,
    templateId: row.templateId,
    fill: fill.success ? fill.data : null,
    sealReturns: sealReturns.map((item) => ({
      id: item.id,
      pdfFileId: item.pdfFileId,
      contentRevision: item.contentRevision,
      uploadedAt: item.uploadedAt?.toISOString() ?? null,
      returnedAt: item.returnedAt.toISOString(),
      returnedById: item.returnedById,
      returnedByName: item.returnedBy.displayName,
      reasonCode: item.reasonCode,
      reasonNote: item.reasonNote,
    })),
  };
}

function fillOf(
  input: IssueContractInput | ReviseContractInput,
  dates: { issuedOn: string; startsOn?: string; expiresOn?: string },
): ContractFillSnapshot {
  return contractFillSnapshotSchema.parse({
    ...input,
    issuedOn: dates.issuedOn,
    startsOn: dates.startsOn ?? "",
    expiresOn: dates.expiresOn ?? "",
  });
}

function resolvedReviseDates(
  input: ReviseContractInput,
  previous: ContractFillSnapshot | null,
  fallbackIssuedOn: string,
) {
  return {
    issuedOn: input.issuedOn !== undefined ? input.issuedOn : (previous ? previous.issuedOn : fallbackIssuedOn),
    startsOn: input.startsOn !== undefined ? input.startsOn : (previous?.startsOn ?? ""),
    expiresOn: input.expiresOn !== undefined ? input.expiresOn : (previous?.expiresOn ?? ""),
  };
}

function renderedBody(
  templateBody: string,
  organization: { organizationName: string; taxId: string | null },
  contractNo: string,
  fill: ContractFillSnapshot,
) {
  return renderContractBody(templateBody, {
    organizationName: organization.organizationName,
    taxId: organization.taxId ?? "",
    contractNo,
    ...fill,
  });
}

/**
 * 承辦確認合約內容：寫入 PREPARED（業者不可見）。
 * 須已會計核帳（付款 PAID）；不再於此夾帶核帳。
 * 申請已核定後仍停在 PREPARED，須承辦確認效期後才發出。
 */
export async function issueContract(actor: SessionActor, input: IssueContractInput) {
  await assertFeature(actor, "contracts.issue");
  await ensureContent();
  const paymentId = input.paymentId ?? null;
  if (!paymentId) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請指定已核帳的方案付款後再確認合約內容");
  }
  const payment = await prisma.paymentRecord.findUnique({ where: { id: paymentId } });
  if (!payment || payment.organizationId !== input.organizationId) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到對應的已核帳付款");
  }
  if (payment.status !== "PAID") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "請先完成會計核帳，再確認合約內容");
  }
  const [organization, template] = await Promise.all([
    prisma.organization.findUnique({ where: { id: input.organizationId } }),
    prisma.contractTemplate.findUnique({ where: { id: input.templateId } }),
  ]);
  if (!organization || !template) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者或合約範本");
  if (!isOfficialContractTemplateCode(template.code)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能使用場域、產品或旅行社合約範本");
  }
  let applicationId: string | null = input.applicationId ?? null;
  let applicationCategoryCode: string | null = null;
  if (applicationId) {
    const application = await prisma.application.findUnique({ where: { id: applicationId }, include: { category: { select: { code: true } } } });
    if (!application || application.organizationId !== organization.id) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到此業者的申請");
    }
    applicationCategoryCode = application.category.code;
    const linked = await prisma.contractRecord.findFirst({
      where: { applicationId, status: { not: ContractStatus.VOID } },
    });
    if (linked) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這筆申請已有合約，請選其他尚未完成的申請");
  }
  await assertTemplateMatchesPayment(template.code, payment, applicationCategoryCode);
  const existingForPayment = await prisma.contractRecord.findFirst({
    where: { paymentId, status: { not: ContractStatus.VOID } },
    select: { id: true },
  });
  if (existingForPayment) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這筆方案付款已確認過合約內容，請勿重複確認");
  }
  const rows = await prisma.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('contract_no_seq')::int AS nextval`);
  const contractNo = formatContractNo(taipeiYear(), rows[0]?.nextval ?? 0);
  // 確認內容階段起算日留空；複審通過隔日由 applyContractStartAfterSecondReview 寫入。
  const fill = fillOf({
    ...input,
    partyBName: input.partyBName || organization.organizationName,
    partyBAddress: input.partyBAddress || organization.address || "",
    partyBOwner: input.partyBOwner || organization.contactName || "",
    partyBTaxId: input.partyBTaxId || organization.taxId || "",
  }, { issuedOn: "" });
  // 有 bodySnapshot＝本合約微調後全文；否則依範本代換。皆不寫回範本。
  const drafted = input.bodySnapshot?.trim()
    ? ensureContractHtml(input.bodySnapshot)
    : renderedBody(template.body, organization, contractNo, fill);
  const bodySnapshot = await filledContractBody(drafted, fill, paymentId);
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.contractRecord.create({
      data: {
        contractNo,
        organizationId: organization.id,
        applicationId,
        paymentId,
        templateId: template.id,
        title: template.title,
        bodySnapshot,
        fillSnapshot: fill as Prisma.InputJsonValue,
        status: ContractStatus.PREPARED,
        issuedById: actor.id,
      },
      include: { organization: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CONTRACT_PREPARE",
        entityType: "ContractRecord",
        entityId: row.id,
        requestId: crypto.randomUUID(),
        safeChanges: { contractNo, paymentId, status: "PREPARED" },
      },
    });
    return row;
  });
  return summary(created);
}

/**
 * 複審通過隔日＝合約起算日（發出日期欄）。
 * 只更新仍空白的 issuedOn；已有日期者不覆寫。
 */
export async function applyContractStartAfterSecondReview(
  tx: Prisma.TransactionClient,
  opts: {
    actorId: string;
    applicationId: string;
    organizationId: string;
    paymentId?: string | null;
    priorApplicationId?: string | null;
    sourceSystem?: string | null;
    sourceRecordKey?: string | null;
  },
) {
  const { resolveRenewalPriorLink } = await import("../applications/renewal-link");
  const renewal = await resolveRenewalPriorLink({
    id: opts.applicationId,
    organizationId: opts.organizationId,
    priorApplicationId: opts.priorApplicationId ?? null,
    sourceSystem: opts.sourceSystem ?? null,
    sourceRecordKey: opts.sourceRecordKey ?? null,
  });
  const startsOn = renewal?.consecutiveValidity.issuedOnDate ?? dayAfterDateOnly(taipeiDateLabel());
  if (!startsOn) return null;
  const candidates = await tx.contractRecord.findMany({
    where: {
      organizationId: opts.organizationId,
      status: { in: [ContractStatus.PREPARED, ContractStatus.ISSUED] },
    },
    include: { organization: true },
  });
  const contract = matchContractForExactLink(candidates, {
    applicationId: opts.applicationId,
    paymentId: opts.paymentId,
  });
  if (!contract) {
    await tx.auditLog.create({
      data: {
        actorId: opts.actorId,
        action: "CONTRACT_START_SKIPPED",
        entityType: "Application",
        entityId: opts.applicationId,
        requestId: crypto.randomUUID(),
        safeChanges: { reason: "no_exact_contract", paymentId: opts.paymentId ?? undefined },
      },
    });
    return null;
  }
  const previous = contractFillSnapshotSchema.safeParse(contract.fillSnapshot);
  if (!previous.success) return null;
  const months = (await prisma.operationSetting.findUnique({ where: { id: "default" }, select: { certificateTermMonths: true } }))?.certificateTermMonths ?? 12;
  const alreadyDated = Boolean(previous.data.startsOn && previous.data.expiresOn);
  if (alreadyDated) {
    return contract;
  }
  const startsOnValue = previous.data.startsOn || startsOn;
  const fill = {
    ...previous.data,
    issuedOn: previous.data.issuedOn || "",
    startsOn: startsOnValue,
    expiresOn: previous.data.expiresOn || certificateDefaultUntil(startsOnValue, months),
  };
  const drafted = contract.status === ContractStatus.ISSUED
    ? contract.bodySnapshot
    : refillContractBodyFields(contract.bodySnapshot, {
      organizationName: contract.organization.organizationName,
      taxId: contract.organization.taxId ?? "",
      contractNo: contract.contractNo,
      ...fill,
    });
  const remittance = await remittanceForContract(contract.paymentId);
  const bodySnapshot = applyContractRemittanceToBody(applyContractTermDatesToBody(drafted, fill), remittance);
  const remittanceIssue = contractPrepareRemittanceIssue(bodySnapshot, remittance);
  if (remittanceIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, remittanceIssue);
  const updated = await tx.contractRecord.update({
    where: { id: contract.id },
    data: {
      fillSnapshot: fill as Prisma.InputJsonValue,
      bodySnapshot,
      applicationId: contract.applicationId ?? opts.applicationId,
    },
  });
  await tx.auditLog.create({
    data: {
      actorId: opts.actorId,
      action: "CONTRACT_START_AFTER_SECOND_REVIEW",
      entityType: "ContractRecord",
      entityId: updated.id,
      requestId: crypto.randomUUID(),
      safeChanges: { issuedOn: startsOn, applicationId: opts.applicationId },
    },
  });
  return updated;
}

/** 申請已核定：只綁定 PREPARED 合約，不自動發出。業者須等承辦確認效期。 */
export async function promotePreparedContractOnApproval(
  tx: Prisma.TransactionClient,
  opts: {
    actorId: string;
    applicationId: string;
    organizationId: string;
    paymentId?: string | null;
  },
) {
  const prepared = await tx.contractRecord.findFirst({
    where: {
      organizationId: opts.organizationId,
      status: ContractStatus.PREPARED,
      applicationId: opts.applicationId,
    },
    orderBy: { createdAt: "asc" },
  }) ?? (opts.paymentId
    ? await tx.contractRecord.findFirst({
      where: {
        organizationId: opts.organizationId,
        status: ContractStatus.PREPARED,
        paymentId: opts.paymentId,
      },
      orderBy: { createdAt: "asc" },
    })
    : null);
  if (!prepared) {
    await tx.auditLog.create({
      data: {
        actorId: opts.actorId,
        action: "CONTRACT_TERM_CONFIRM_SKIPPED",
        entityType: "Application",
        entityId: opts.applicationId,
        requestId: crypto.randomUUID(),
        safeChanges: { reason: "no_prepared_contract", paymentId: opts.paymentId ?? undefined },
      },
    });
    return null;
  }
  if (!prepared.applicationId) {
    await tx.contractRecord.update({
      where: { id: prepared.id },
      data: { applicationId: opts.applicationId },
    });
  }
  await tx.auditLog.create({
    data: {
      actorId: opts.actorId,
      action: "CONTRACT_AWAIT_TERM_CONFIRM",
      entityType: "ContractRecord",
      entityId: prepared.id,
      requestId: crypto.randomUUID(),
      safeChanges: {
        contractNo: prepared.contractNo,
        applicationId: opts.applicationId,
        status: "PREPARED",
      },
    },
  });
  return prepared.id;
}

/** 核定後承辦確認效期並正式發出合約。未發出前業者不能下載。 */
export async function issuePreparedContract(actor: SessionActor, id: string, input: IssuePreparedContractInput) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  const contract = await prisma.contractRecord.findUnique({ where: { id }, include: { organization: true } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  if (contract.status !== ContractStatus.PREPARED) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約不是待確認效期狀態，不能再發出");
  }
  if (!contract.applicationId) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約尚未對應申請，不能發出");
  const application = await prisma.application.findUnique({ where: { id: contract.applicationId }, select: { id: true, status: true, organizationId: true } });
  if (!application || application.organizationId !== contract.organizationId) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "找不到這份合約對應的申請");
  }
  if (application.status !== ApplicationStatus.APPROVED) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "申請核定後才能確認效期並發出合約");
  }
  const dateIssue = contractTermDateIssue({
    issuedOn: input.issuedOn,
    startsOn: input.startsOn,
    expiresOn: input.expiresOn,
    required: true,
  });
  if (dateIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, dateIssue);
  const previous = contractFillSnapshotSchema.safeParse(contract.fillSnapshot);
  if (!previous.success) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這份合約缺少填寫內容，請先修改後再發出");
  const fill = {
    ...previous.data,
    issuedOn: input.issuedOn,
    startsOn: input.startsOn,
    expiresOn: input.expiresOn,
  };
  const drafted = refillContractBodyFields(contract.bodySnapshot, {
    organizationName: contract.organization.organizationName,
    taxId: contract.organization.taxId ?? "",
    contractNo: contract.contractNo,
    ...fill,
  });
  const bodySnapshot = await filledContractBody(drafted, fill, contract.paymentId);
  await prisma.$transaction(async (tx) => {
    const result = await tx.contractRecord.updateMany({
      where: { id, status: ContractStatus.PREPARED, version: input.expectedVersion },
      data: {
        status: ContractStatus.ISSUED,
        fillSnapshot: fill as Prisma.InputJsonValue,
        bodySnapshot,
        contentRevision: { increment: 1 },
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CONTRACT_ISSUE",
        entityType: "ContractRecord",
        entityId: id,
        requestId: crypto.randomUUID(),
        safeChanges: {
          contractNo: contract.contractNo,
          applicationId: contract.applicationId,
          issuedOn: fill.issuedOn,
          startsOn: fill.startsOn,
          expiresOn: fill.expiresOn,
          from: "PREPARED",
          to: "ISSUED",
        },
      },
    });
  });
  return getContract(actor, id);
}

export async function listContractTermMismatches(actor: SessionActor) {
  await assertAnyFeature(actor, CASE_DESK_READ_FEATURES);
  const contracts = await prisma.contractRecord.findMany({
    where: { status: { in: [ContractStatus.SIGNED, ContractStatus.RENEWED, ContractStatus.NOT_RENEWED] }, applicationId: { not: null } },
    include: { organization: true, application: { select: { applicationNo: true } } },
    orderBy: { updatedAt: "desc" },
  });
  const applicationIds = contracts.map((row) => row.applicationId).filter((id): id is string => Boolean(id));
  const certs = applicationIds.length
    ? await prisma.certification.findMany({
      where: { applicationId: { in: applicationIds } },
      select: { applicationId: true, certificateNo: true, issuedOnDate: true, startsOnDate: true, validUntilDate: true },
    })
    : [];
  const certByApp = new Map(certs.map((row) => [row.applicationId, row]));
  return contracts.flatMap((row) => {
    if (!row.applicationId || !row.application) return [];
    const cert = certByApp.get(row.applicationId);
    if (!cert) return [];
    const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
    const contractStartsOn = fill.success ? plannedStartsOnFromFill(fill.data) : null;
    const contractExpiresOn = fill.success ? plannedExpiresOnFromFill(fill.data) : null;
    const certificateStartsOn = cert.startsOnDate || cert.issuedOnDate;
    const diff = contractCertificateTermMismatch({
      contractStartsOn,
      contractExpiresOn,
      certificateStartsOn,
      certificateExpiresOn: cert.validUntilDate,
    });
    if (!diff.mismatch) return [];
    return [{
      organizationName: row.organization.organizationName,
      applicationNo: row.application.applicationNo,
      applicationId: row.applicationId,
      contractId: row.id,
      contractNo: row.contractNo,
      contractStartsOn,
      contractExpiresOn,
      certificateNo: cert.certificateNo,
      certificateStartsOn,
      certificateExpiresOn: cert.validUntilDate,
      startDiffDays: diff.startDiffDays,
      endDiffDays: diff.endDiffDays,
    }];
  });
}

export async function reviseContract(actor: SessionActor, id: string, input: ReviseContractInput) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  const contract = await prisma.contractRecord.findUnique({ where: { id }, include: { organization: true } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  if (contract.status === ContractStatus.VOID) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約已收回，請重新發送");
  if (contract.status !== ContractStatus.ISSUED && contract.status !== ContractStatus.PREPARED) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "業者已上傳或已簽約，不能直接改。請先收回，再重新發送");
  }
  const template = await prisma.contractTemplate.findUnique({ where: { id: input.templateId } });
  if (!template) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約範本");
  if (!isOfficialContractTemplateCode(template.code)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能使用場域、產品或旅行社合約範本");
  }
  if (contract.paymentId) {
    const payment = await prisma.paymentRecord.findUnique({ where: { id: contract.paymentId } });
    const applicationCategoryCode = contract.applicationId
      ? (await prisma.application.findUnique({ where: { id: contract.applicationId }, include: { category: { select: { code: true } } } }))?.category.code ?? null
      : null;
    if (payment) await assertTemplateMatchesPayment(template.code, payment, applicationCategoryCode);
  }
  const previous = contractFillSnapshotSchema.safeParse(contract.fillSnapshot);
  const dates = resolvedReviseDates(
    input,
    previous.success ? previous.data : null,
    previous.success ? previous.data.issuedOn : taipeiDateLabel(contract.createdAt),
  );
  const dateIssue = contractTermDateIssue({
    ...dates,
    required: contract.status === ContractStatus.ISSUED,
  });
  if (dateIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, dateIssue);
  const fill = fillOf({
    ...input,
    partyBName: input.partyBName || contract.organization.organizationName,
    partyBAddress: input.partyBAddress || contract.organization.address || "",
    partyBOwner: input.partyBOwner || contract.organization.contactName || "",
    partyBTaxId: input.partyBTaxId || contract.organization.taxId || "",
  }, dates);
  // 有 bodySnapshot＝保留／覆寫本合約全文；否則依範本代換。不改範本原檔。
  // 發出日期一律依快照重寫，避免只改編輯器文字、資料庫仍留舊日。
  const draftedBody = input.bodySnapshot?.trim()
    ? ensureContractHtml(input.bodySnapshot)
    : renderedBody(template.body, contract.organization, contract.contractNo, fill);
  const bodySnapshot = await filledContractBody(draftedBody, fill, contract.paymentId);
  await prisma.$transaction(async (tx) => {
    const result = await tx.contractRecord.updateMany({
      where: {
        id,
        status: { in: [ContractStatus.ISSUED, ContractStatus.PREPARED] },
        version: input.expectedVersion,
      },
      data: {
        templateId: template.id,
        title: template.title,
        bodySnapshot,
        fillSnapshot: fill as Prisma.InputJsonValue,
        contentRevision: { increment: 1 },
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CONTRACT_REVISE",
        entityType: "ContractRecord",
        entityId: id,
        requestId: crypto.randomUUID(),
        safeChanges: {
          contractNo: contract.contractNo,
          templateId: template.id,
          issuedOn: fill.issuedOn,
          startsOn: fill.startsOn,
          expiresOn: fill.expiresOn,
          previousIssuedOn: previous.success ? previous.data.issuedOn : null,
          previousStartsOn: previous.success ? previous.data.startsOn : null,
          previousExpiresOn: previous.success ? previous.data.expiresOn : null,
        },
      },
    });
  });
  return getContract(actor, id);
}

export async function recallContract(actor: SessionActor, id: string, expectedVersion: number) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  const contract = await prisma.contractRecord.findUnique({ where: { id } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  if (contract.status === ContractStatus.VOID) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約已經收回");
  await prisma.$transaction(async (tx) => {
    const result = await tx.contractRecord.updateMany({
      where: { id, version: expectedVersion, status: { not: ContractStatus.VOID } },
      data: { status: ContractStatus.VOID, version: { increment: 1 } },
    });
    if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CONTRACT_RECALL",
        entityType: "ContractRecord",
        entityId: id,
        requestId: crypto.randomUUID(),
        safeChanges: { contractNo: contract.contractNo, from: contract.status },
      },
    });
  });
  return getContract(actor, id);
}

export async function recordRenewal(actor: SessionActor, id: string, input: ContractRenewal) {
  await assertFeature(actor, "contracts.sign");
  const contract = await loadReadable(actor, id);
  if (actor.role !== UserRole.APPLICANT || actor.organizationId !== contract.organizationId) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  }
  if (contract.status !== ContractStatus.SIGNED || contract.version !== input.expectedVersion) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "只有已簽署的合約可以登記續約");
  }
  const status = input.decision === "RENEWED" ? ContractStatus.RENEWED : ContractStatus.NOT_RENEWED;
  const result = await prisma.contractRecord.updateMany({
    where: { id, status: ContractStatus.SIGNED, version: input.expectedVersion },
    data: { status, version: { increment: 1 } },
  });
  if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
  let renewalApplicationNo: string | null = null;
  let renewalApplicationId: string | null = null;
  let renewalNote: string | null = null;
  if (input.decision === "RENEWED" && actor.organizationId) {
    let categoryId: string | null = null;
    if (contract.applicationId) {
      const linked = await prisma.application.findUnique({ where: { id: contract.applicationId }, select: { categoryId: true } });
      categoryId = linked?.categoryId ?? null;
    }
    if (!categoryId) {
      const approved = await prisma.application.findFirst({
        where: { organizationId: actor.organizationId, status: "APPROVED" },
        orderBy: { decidedAt: "desc" },
        select: { categoryId: true },
      });
      categoryId = approved?.categoryId ?? null;
    }
    if (!categoryId) {
      renewalNote = "這份合約沒有對應的申請類別，沒有建立新申請。";
    } else {
      try {
        const { openRenewalDraft } = await import("../applications/service");
        const draft = await openRenewalDraft(actor, id, categoryId, contract.applicationId);
        renewalApplicationNo = draft.applicationNo;
        renewalApplicationId = draft.id;
      } catch (error) {
        renewalNote = error instanceof ApiError ? error.message : "續約已登記，但新版申請沒有建立。";
      }
    }
  }
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CONTRACT_RENEWAL",
      entityType: "ContractRecord",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { contractNo: contract.contractNo, status, renewalApplicationNo, renewalNote },
    },
  });
  const detail = await getContract(actor, id);
  return { ...detail, renewalApplicationNo, renewalApplicationId, renewalNote };
}

/** 業者下載合約 PDF：待上傳時依快照產生；已繳回則下載上傳檔。 */
export async function readContractPdf(actor: SessionActor, storage: StorageAdapter, repoRoot: string, id: string) {
  const contract = await loadReadable(actor, id);
  if (contract.pdfFileId) {
    const file = await prisma.fileObject.findUnique({ where: { id: contract.pdfFileId } });
    if (!file) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約 PDF");
    const bytes = await storage.read(file.storageKey);
    return { bytes, name: file.originalName, mimeType: file.mimeType };
  }
  if (contract.status !== ContractStatus.ISSUED && contract.status !== ContractStatus.PENDING_SEAL && contract.status !== ContractStatus.VOID) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "這份合約還沒有 PDF");
  }
  const body = await presentContractBody(contract);
  if (contract.status === ContractStatus.ISSUED) {
    const remittance = await remittanceForContract(contract.paymentId);
    const remittanceIssue = contractPrepareRemittanceIssue(body, remittance);
    if (remittanceIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, remittanceIssue);
  }
  const { loadSealBytes } = await import("./contract-seals");
  const seals = await loadSealBytes(storage);
  const bytes = await renderIssuedContractPdf(
    repoRoot,
    {
      title: contract.title,
      contractNo: contract.contractNo,
      body,
    },
    seals,
  );
  if (actor.role === UserRole.APPLICANT && contract.status === ContractStatus.ISSUED) {
    await prisma.contractRecord.updateMany({
      where: { id: contract.id, status: ContractStatus.ISSUED },
      data: { downloadedContentRevision: contract.contentRevision },
    });
  }
  return { bytes, name: `${contract.contractNo}.pdf`, mimeType: "application/pdf" };
}

/** 業者蓋章後上傳 PDF，改為未核簽約，等承辦確認用印。 */
export async function uploadSignedContractPdf(
  actor: SessionActor,
  storage: StorageAdapter,
  id: string,
  input: { expectedVersion: number; expectedContentRevision: number },
  pdf: { buffer: Buffer; mimetype: string; originalname?: string },
) {
  // 權限由 loadReadable 檢查：業者需 contracts.sign，內部需 contracts.issue。
  // 合約已是 ISSUED 即可上傳蓋章 PDF，不再重查付款開通（避免種子／人工發約後無法上傳）。
  const contract = await loadReadable(actor, id);
  if (contract.status !== ContractStatus.ISSUED) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這份合約目前不能上傳");
  if (contract.version !== input.expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
  if (contract.contentRevision !== input.expectedContentRevision) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, `合約內容已更新為第 ${contract.contentRevision} 版，請重新下載後再上傳`);
  }
  if (contract.downloadedContentRevision !== contract.contentRevision) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, `請先下載目前第 ${contract.contentRevision} 版合約，蓋章後再上傳`);
  }
  const bytes = new Uint8Array(pdf.buffer);
  const mime = detectFileSignature(bytes);
  if (mime !== "application/pdf" || pdf.mimetype !== "application/pdf") {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "請上傳 PDF 檔");
  }
  if (bytes.byteLength < 100) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "PDF 檔案太小，請重新上傳");
  const pdfFile = await storeFile(actor.id, storage, `contracts/${id}`, `${contract.contractNo}-signed.pdf`, "application/pdf", bytes);
  try {
    const result = await prisma.contractRecord.updateMany({
      where: { id, status: ContractStatus.ISSUED, version: input.expectedVersion, contentRevision: input.expectedContentRevision },
      data: {
        status: ContractStatus.PENDING_SEAL,
        pdfFileId: pdfFile.id,
        signedById: actor.id,
        signedAt: new Date(),
        signerName: actor.displayName,
        signerTitle: "蓋章上傳",
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
  } catch (error) {
    await storage.delete(pdfFile.storageKey).catch(() => undefined);
    throw error;
  }
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CONTRACT_SIGN",
      entityType: "ContractRecord",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { contractNo: contract.contractNo, status: ContractStatus.PENDING_SEAL, method: "upload_pdf" },
    },
  });
  if (contract.organizationId) {
    const { persistContractApplicationLinks } = await import("../applications/service");
    await persistContractApplicationLinks(contract.organizationId).catch(() => undefined);
  }
  return getContract(actor, id);
}

/** 承辦確認用印後才改為已簽約。既有已簽約紀錄不回寫。 */
export async function confirmContractSeal(actor: SessionActor, id: string, expectedVersion: number) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  const contract = await prisma.contractRecord.findUnique({ where: { id } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  if (contract.status !== ContractStatus.PENDING_SEAL) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約目前不是未核簽約");
  if (!contract.pdfFileId) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約還沒有業者上傳的 PDF");
  const result = await prisma.contractRecord.updateMany({
    where: { id, status: ContractStatus.PENDING_SEAL, version: expectedVersion },
    data: { status: ContractStatus.SIGNED, version: { increment: 1 } },
  });
  if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CONTRACT_SEAL_CONFIRM",
      entityType: "ContractRecord",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { contractNo: contract.contractNo, status: ContractStatus.SIGNED },
    },
  });
  if (contract.organizationId) {
    const { persistContractApplicationLinks } = await import("../applications/service");
    await persistContractApplicationLinks(contract.organizationId).catch(() => undefined);
  }
  return getContract(actor, id);
}

/** 用印不合格時退回待上傳，業者須重新下載後再上傳。 */
export async function returnContractSeal(actor: SessionActor, id: string, input: unknown) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  const parsed = returnContractSealSchema.parse(input);
  const contract = await prisma.contractRecord.findUnique({ where: { id } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  if (contract.status !== ContractStatus.PENDING_SEAL) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約目前不是未核簽約");
  await prisma.$transaction(async (tx) => {
    const result = await tx.contractRecord.updateMany({
      where: { id, status: ContractStatus.PENDING_SEAL, version: parsed.expectedVersion },
      data: {
        status: ContractStatus.ISSUED,
        pdfFileId: null,
        signedById: null,
        signedAt: null,
        signerName: null,
        signerTitle: null,
        downloadedContentRevision: 0,
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
    await tx.contractSealReturn.create({
      data: {
        contractId: id,
        pdfFileId: contract.pdfFileId,
        contentRevision: contract.contentRevision,
        uploadedAt: contract.signedAt,
        returnedById: actor.id,
        reasonCode: parsed.reasonCode,
        reasonNote: parsed.reasonNote,
      },
    });
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CONTRACT_SEAL_RETURN",
      entityType: "ContractRecord",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { contractNo: contract.contractNo, status: ContractStatus.ISSUED, reasonCode: parsed.reasonCode, reasonNote: parsed.reasonNote },
    },
  });
  return getContract(actor, id);
}

/** 承辦下載某次退回前業者上傳的蓋章 PDF。 */
export async function readSealReturnPdf(actor: SessionActor, storage: StorageAdapter, contractId: string, returnId: string) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(contractId);
  if (!/^[0-9a-f-]{36}$/i.test(returnId)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到退回紀錄");
  const row = await prisma.contractSealReturn.findFirst({
    where: { id: returnId, contractId },
  });
  if (!row?.pdfFileId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到這次退回的原始檔");
  const file = await prisma.fileObject.findUnique({ where: { id: row.pdfFileId } });
  if (!file) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到這次退回的原始檔");
  const bytes = await storage.read(file.storageKey);
  return { bytes, name: file.originalName, mimeType: file.mimeType };
}

async function readContractFile(actor: SessionActor, storage: StorageAdapter, id: string, kind: "pdf" | "signature" | "face") {
  const contract = await loadReadable(actor, id);
  const fileId = kind === "pdf" ? contract.pdfFileId : kind === "signature" ? contract.signatureFileId : contract.faceFileId;
  if (!fileId) throw new ApiError(404, ErrorCodes.NOT_FOUND, kind === "pdf" ? "這份合約還沒有簽署檔" : "這份合約還沒有客戶簽名");
  const file = await prisma.fileObject.findUnique({ where: { id: fileId } });
  if (!file) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到簽署檔");
  const bytes = await storage.read(file.storageKey);
  return { bytes, name: file.originalName, mimeType: file.mimeType };
}

async function storeFile(actorId: string, storage: StorageAdapter, folder: string, originalName: string, mime: "image/png" | "image/jpeg" | "application/pdf", bytes: Uint8Array) {
  const fileId = randomUUID();
  const storageKey = `${folder}/${fileId}.${extensionForMime(mime)}`;
  await storage.save(storageKey, bytes);
  return prisma.fileObject.create({
    data: {
      id: fileId,
      uploadedById: actorId,
      storageKey,
      originalName,
      mimeType: mime,
      sizeBytes: bytes.byteLength,
      sha256: await sha256Hex(bytes),
    },
  });
}
