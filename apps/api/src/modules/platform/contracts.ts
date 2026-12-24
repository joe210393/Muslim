import {
  ApplicationStatus,
  CASE_DESK_READ_FEATURES,
  ContractStatus,
  ErrorCodes,
  UserRole,
  paymentAccountingConfirmContractSchema,
  paymentAccountingDraftSchema,
  applicationNeedsContract,
  detectFileSignature,
  extensionForMime,
  formatContractNo,
  ensureContractHtml,
  contractTermFromConfirmDate,
  taipeiConfirmDate,
  stampOwnerSealsOnPdf,
  applyContractTermDatesToBody,
  prepareBlankIssuedContractBody,
  isOpenApplicationForContract,
  issuableApplicationLabel,
  resolveContractExpiresOn,
  contractChecksFromRecord,
  contractFillSnapshotSchema,
  issueContractSchema,
  caseContractDraftWriteSchema,
  caseContractPreviewSchema,
  caseContractConfirmSchema,
  caseContractFillFromPayment,
  caseContractCategoryCode,
  caseContractCheckboxGroups,
  contractTemplateCodeForCategory,
  mealChecksFromLabels,
  isOfficialContractTemplateCode,
  matchContractForExactLink,
  paymentApplicantSnapshotSchema,
  resolveContractCategoryCode,
  refillContractBodyFields,
  applyContractRemittanceToBody,
  ensureIssuedContractRemittance,
  contractOfficialBodyIssue,
  contractPrepareRemittanceIssue,
  returnContractSealSchema,
  contractTermDateIssue,
  plannedExpiresOnFromFill,
  plannedStartsOnFromFill,
  contractCertificateTermMismatch,
  type IssuePreparedContractInput,
  renderContractBody,
  sha256Hex,
  taipeiYear,
  type ContractFillSnapshot,
  type ContractRenewal,
  type ContractTemplateCreate,
  type ContractTemplateWrite,
  type IssueContractInput,
  type ReviseContractInput,
  type CaseContractDraftWrite,
  type CaseContractPreviewInput,
  type CaseContractConfirmInput,
  mergeProductNamesIntoFill,
  missingProductNameIssues,
  productNamesIncomplete,
  contractIssueContentIssue,
  isMeaningfulContractName,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../lib/errors";
import { ensureRenewalNotices } from "../notifications/desk";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { actorHasFeature, assertAnyFeature, assertFeature } from "./access";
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
  officialPdfFileId?: string | null;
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
    expiresOn: signedAt
      ? resolveContractExpiresOn({
        signedAt,
        certificateValidUntil,
        plannedExpiresOn: fill.success ? plannedExpiresOnFromFill(fill.data) : null,
      })
      : null,
    hasSignature: Boolean(row.signatureFileId),
    hasFace: Boolean(row.faceFileId),
    hasPdf: Boolean(row.pdfFileId || row.officialPdfFileId),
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
  // 讀取時把舊「證書效期一年」條文改成確認用印起算；不回寫歷史範本列。
  const body = applyContractTermDatesToBody(template.body, { issuedOn: "", startsOn: "", expiresOn: "" });
  return { id: template.id, code: template.code, revision: template.revision, title: template.title, body, version: template.version, isActive: template.isActive, updatedAt: template.updatedAt.toISOString() };
}

export async function listTemplates(actor: SessionActor) {
  // 03 本案核帳者可讀範本以帶入個案，不能改全域範本。
  await assertAnyFeature(actor, ["contracts.issue", "payments.reconcile"]);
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
  await releasePaidPreparedContracts().catch(() => undefined);
  const rows = await prisma.contractRecord.findMany({ include: { organization: true }, orderBy: { createdAt: "desc" } });
  const certMap = await certificateUntilByApplicationIds(rows.map((row) => row.applicationId));
  return rows.map((row) => summary(row, row.applicationId ? certMap.get(row.applicationId) ?? null : null));
}

/** 已核帳業者＋尚未完成合約的申請（供發約時帶出類別名稱）。 */
export async function listIssuableOrganizations(actor: SessionActor) {
  await assertFeature(actor, "contracts.issue");
  // 未核付款或已核帳、尚未確認合約內容的驗證付款。
  const paid = await prisma.paymentRecord.findMany({
    where: { status: { in: ["PAID_PENDING", "PAID"] }, kind: "VERIFICATION" },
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

export async function releasePaidPreparedContracts(organizationId?: string) {
  // 只補發舊流程：核帳前已確認的 PREPARED。核帳後才產生的 PREPARED 須等本案確認，不能自動 ISSUED。
  const rows = await prisma.contractRecord.findMany({
    where: {
      status: ContractStatus.PREPARED,
      ...(organizationId ? { organizationId } : {}),
      payment: { status: "PAID" },
    },
    select: { id: true, createdAt: true, payment: { select: { accountingConfirmedAt: true } } },
  });
  const legacyIds = rows
    .filter((row) => {
      const confirmedAt = row.payment?.accountingConfirmedAt;
      return Boolean(confirmedAt && row.createdAt.getTime() <= confirmedAt.getTime());
    })
    .map((row) => row.id);
  if (!legacyIds.length) return 0;
  const result = await prisma.contractRecord.updateMany({
    where: { id: { in: legacyIds }, status: ContractStatus.PREPARED },
    data: { status: ContractStatus.ISSUED, version: { increment: 1 } },
  });
  return result.count;
}

export async function listMyContracts(actor: SessionActor) {
  await assertFeature(actor, "contracts.sign");
  if (!actor.organizationId) return [];
  await ensureRenewalNotices().catch(() => undefined);
  await releasePaidPreparedContracts(actor.organizationId).catch(() => undefined);
  const { persistContractApplicationLinks } = await import("../applications/service");
  await persistContractApplicationLinks(actor.organizationId).catch(() => undefined);
  // PREPARED＝內部確認，業者不可見。通知未成功前，ISSUED 空白約也不可見。
  const rows = await prisma.contractRecord.findMany({
    where: {
      organizationId: actor.organizationId,
      status: { notIn: [ContractStatus.VOID, ContractStatus.PREPARED] },
    },
    include: { organization: true },
    orderBy: { createdAt: "desc" },
  });
  const visible = [];
  for (const row of rows) {
    if (await applicantMayAccessContract(row)) visible.push(row);
  }
  // 續約提醒依證書到期日；業者本案合約也要帶回效期，案件表才能列出。
  const certMap = await certificateUntilByApplicationIds(visible.map((row) => row.applicationId));
  return visible.map((row) => summary(row, row.applicationId ? certMap.get(row.applicationId) ?? null : null));
}

const CONTRACT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertContractId(id: string) {
  if (!CONTRACT_ID_RE.test(id)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
}

async function repairUnsignedProductContract<T extends {
  id: string;
  status: ContractStatus;
  templateId: string;
  paymentId: string | null;
  fillSnapshot: unknown;
  bodySnapshot: string;
  contractNo: string;
  organization: { organizationName: string; taxId: string | null };
  contentRevision: number;
  version: number;
}>(row: T): Promise<T> {
  if (row.status !== ContractStatus.ISSUED && row.status !== ContractStatus.PREPARED) return row;
  if (!row.paymentId) return row;
  const template = await prisma.contractTemplate.findUnique({ where: { id: row.templateId }, select: { code: true, body: true } });
  if (template?.code !== "HALAL_PRODUCT_CONTRACT_V1") return row;
  const payment = await prisma.paymentRecord.findUnique({ where: { id: row.paymentId } });
  const snap = paymentApplicantSnapshotSchema.safeParse(payment?.applicantSnapshot);
  const items = snap.success ? snap.data.productItems : [];
  const current = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
  if (!productNamesIncomplete(current.success ? current.data : null, items)) return row;
  const nextFill = contractFillSnapshotSchema.parse(mergeProductNamesIntoFill(current.success ? current.data : {}, items));
  if (missingProductNameIssues(nextFill, items).length) return row;
  const drafted = renderedBody(template.body, row.organization, row.contractNo, nextFill);
  const bodySnapshot = await filledContractBody(drafted, nextFill, row.paymentId);
  await prisma.contractRecord.update({
    where: { id: row.id },
    data: {
      fillSnapshot: nextFill as Prisma.InputJsonValue,
      bodySnapshot,
      contentRevision: { increment: 1 },
      version: { increment: 1 },
    },
  });
  const refreshed = await prisma.contractRecord.findUnique({ where: { id: row.id }, include: { organization: true } });
  return (refreshed ?? row) as T;
}

async function assertProductContractNames(row: { status: ContractStatus; templateId: string; paymentId: string | null; fillSnapshot: unknown }) {
  if (row.status === ContractStatus.SIGNED || row.status === ContractStatus.RENEWED || row.status === ContractStatus.NOT_RENEWED) return;
  const template = await prisma.contractTemplate.findUnique({ where: { id: row.templateId }, select: { code: true } });
  if (template?.code !== "HALAL_PRODUCT_CONTRACT_V1") return;
  const payment = row.paymentId ? await prisma.paymentRecord.findUnique({ where: { id: row.paymentId } }) : null;
  const snap = paymentApplicantSnapshotSchema.safeParse(payment?.applicantSnapshot);
  const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
  const issues = missingProductNameIssues(fill.success ? fill.data : null, snap.success ? snap.data.productItems : []);
  if (issues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `產品合約品名不完整，不能下載、上傳或確認用印：${issues.join("；")}`);
}

async function applicantMayAccessContract(row: { status: ContractStatus; paymentId: string | null; applicationId: string | null }) {
  if (row.status !== ContractStatus.ISSUED) return true;
  if (!row.paymentId) return true;
  const { paymentIsPipelineUnlocked } = await import("../payments/service");
  if (await paymentIsPipelineUnlocked(row.paymentId)) return true;
  if (row.applicationId) {
    const app = await prisma.application.findUnique({ where: { id: row.applicationId }, select: { status: true } });
    if (app?.status && app.status !== ApplicationStatus.DRAFT) return true;
  }
  return false;
}

async function loadReadable(actor: SessionActor, id: string) {
  assertContractId(id);
  if (actor.role === UserRole.APPLICANT && actor.organizationId) {
    await releasePaidPreparedContracts(actor.organizationId).catch(() => undefined);
  }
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
    if (!(await applicantMayAccessContract(row))) {
      throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
    }
    await assertFeature(actor, "contracts.sign");
  } else {
    const canIssue = await actorHasFeature(actor, "contracts.issue");
    const canReconcile = await actorHasFeature(actor, "payments.reconcile");
    const caseDraftReadable = canReconcile
      && Boolean(row.paymentId)
      && (row.status === ContractStatus.PREPARED || row.status === ContractStatus.ISSUED);
    if (!canIssue && !caseDraftReadable) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號目前沒有此功能");
    }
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
  contractNo: string;
}) {
  let body = ensureContractHtml(row.bodySnapshot);
  if (!contractBodyFrozen(row.status)) {
    // 空白約預覽／下載：確認用印前不寫正式日期；清掉舊快照殘留 key 與證書效期文字。不回寫 SIGNED。
    const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
    const feeAmount = fill.success ? fill.data.feeAmount : null;
    body = prepareBlankIssuedContractBody(body, row.contractNo, feeAmount);
    body = ensureIssuedContractRemittance(body, await remittanceForContract(row.paymentId));
    body = prepareBlankIssuedContractBody(body, row.contractNo, feeAmount);
  } else if (row.contractNo) {
    body = body.replace(/(合約編號[：:]\s*)（確認後產生）/gu, `$1${row.contractNo}`);
  }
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
  const bodyIssue = contractOfficialBodyIssue(bodySnapshot);
  if (bodyIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, bodyIssue);
  return bodySnapshot;
}

function assertOfficialContractBody(bodyHtml: string) {
  const bodyIssue = contractOfficialBodyIssue(bodyHtml);
  if (bodyIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, bodyIssue);
}

async function assertIssuableContractContent(row: {
  templateId: string;
  paymentId: string | null;
  fillSnapshot: unknown;
  bodySnapshot: string;
}) {
  const template = await prisma.contractTemplate.findUnique({ where: { id: row.templateId }, select: { code: true } });
  const payment = row.paymentId ? await prisma.paymentRecord.findUnique({ where: { id: row.paymentId } }) : null;
  const snap = paymentApplicantSnapshotSchema.safeParse(payment?.applicantSnapshot);
  const fill = contractFillSnapshotSchema.safeParse(row.fillSnapshot);
  const issue = contractIssueContentIssue({
    templateCode: template?.code,
    bodyHtml: row.bodySnapshot,
    fill: fill.success ? fill.data : null,
    items: snap.success ? snap.data.productItems : [],
  });
  if (issue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issue);
}

function assertFillSiteName(templateCode: string, siteName: string | null | undefined) {
  if (templateCode === "HALAL_PRODUCT_CONTRACT_V1") return;
  if (!isMeaningfulContractName(siteName)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "驗證場域名稱不能空白或只填標點，不能產生合約");
  }
}

export async function getContract(actor: SessionActor, id: string) {
  const loaded = await loadReadable(actor, id);
  const row = await repairUnsignedProductContract(loaded);
  const stored = ensureContractHtml(row.bodySnapshot);
  // 預覽只在讀取當下清理；不回寫 ISSUED／SIGNED 歷史快照。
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
  return renderContractBody(applyContractTermDatesToBody(templateBody, { issuedOn: "", startsOn: "", expiresOn: "" }), {
    organizationName: organization.organizationName,
    taxId: organization.taxId ?? "",
    contractNo,
    ...fill,
  });
}

/**
 * 未核付款確認合約內容。
 * 須先核帳（PAID）。寫入 PREPARED，業者不可見；確認送出後才 ISSUED。
 * 正式起迄日等管理員確認用印後再寫。沿用本案 payments.reconcile。
 */
export async function issueContract(actor: SessionActor, input: IssueContractInput) {
  await assertFeature(actor, "payments.reconcile");
  await ensureContent();
  const paymentId = input.paymentId ?? null;
  if (!paymentId) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請指定已核帳的方案付款後再確認合約內容");
  }
  const payment = await prisma.paymentRecord.findUnique({ where: { id: paymentId } });
  if (!payment || payment.organizationId !== input.organizationId) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到對應的付款");
  }
  if (payment.status === "RECEIPT_RETURNED" || payment.status === "PAID_PENDING") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, payment.status === "RECEIPT_RETURNED" ? "付款證明已退回，不能繼續發約" : "請先完成核帳，再確認合約內容");
  }
  if (payment.status !== "PAID") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "請先完成核帳，再確認合約內容");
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
  // 空白約不寫正式發出日／生效日／到期日；確認用印後再依台北確認日起算。
  const paymentSnap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  const fill = fillOf({
    ...input,
    ...mergeProductNamesIntoFill(input, paymentSnap.success ? paymentSnap.data.productItems : []),
    partyBName: input.partyBName || organization.organizationName,
    partyBAddress: input.partyBAddress || organization.address || "",
    partyBOwner: input.partyBOwner || organization.contactName || "",
    partyBTaxId: input.partyBTaxId || organization.taxId || "",
  }, { issuedOn: "", startsOn: "", expiresOn: "" });
  if (template.code === "HALAL_PRODUCT_CONTRACT_V1") {
    const issues = missingProductNameIssues(fill, paymentSnap.success ? paymentSnap.data.productItems : []);
    if (issues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `產品合約品名不完整：${issues.join("；")}`);
  }
  assertFillSiteName(template.code, fill.siteName);
  const nextStatus = ContractStatus.PREPARED;
  // 有 bodySnapshot＝本合約微調後全文；否則依範本代換。皆不寫回範本。
  const drafted = input.bodySnapshot?.trim()
    ? ensureContractHtml(input.bodySnapshot)
    : renderedBody(template.body, organization, contractNo, fill);
  const bodySnapshot = await filledContractBody(drafted, fill, paymentId);
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_records WHERE id = ${paymentId}::uuid FOR UPDATE`;
    const raced = await tx.contractRecord.findFirst({
      where: { paymentId, status: { not: ContractStatus.VOID } },
      select: { id: true },
    });
    if (raced) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這筆方案付款已有合約，請重新整理");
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
        status: nextStatus,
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
        safeChanges: { contractNo, paymentId, status: nextStatus },
      },
    });
    return row;
  });
  return summary(created);
}

/** 核帳成功後依方案產生 PREPARED 空白約草稿。不自動 ISSUED，失敗不回滾已核帳狀態。 */
export async function autoIssueBlankContractForPaidPayment(actorId: string, paymentId: string) {
  const payment = await prisma.paymentRecord.findUnique({ where: { id: paymentId } });
  if (!payment || payment.status !== "PAID") return null;
  if (payment.kind && payment.kind !== "VERIFICATION") return null;
  const existing = await prisma.contractRecord.findFirst({
    where: { paymentId, status: { not: ContractStatus.VOID } },
  });
  if (existing) {
    return existing.id;
  }
  await ensureContent();
  const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  const [organization, plan] = await Promise.all([
    prisma.organization.findUnique({ where: { id: payment.organizationId } }),
    prisma.servicePlan.findUnique({ where: { id: payment.planId }, select: { categoryCode: true } }),
  ]);
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  const categoryCode = caseContractCategoryCode({
    snapshotCategoryCode: snap.success ? snap.data.categoryCode : null,
    planCategoryCode: plan?.categoryCode ?? null,
  });
  const templateCode = contractTemplateCodeForCategory(categoryCode);
  const template = await prisma.contractTemplate.findFirst({
    where: { code: templateCode, isActive: true },
    orderBy: { revision: "desc" },
  });
  if (!template) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到對應的合約範本");
  const caseFill = caseContractFillFromPayment({
    amount: payment.amount,
    snapshot: snap.success ? snap.data : null,
    organization,
    planCategoryCode: plan?.categoryCode ?? null,
  });
  const fill = fillOf(issueContractSchema.parse({
    organizationId: organization.id,
    templateId: template.id,
    paymentId,
    ...caseFill,
  }), { issuedOn: "", startsOn: "", expiresOn: "" });
  if (templateCode === "HALAL_PRODUCT_CONTRACT_V1") {
    const issues = missingProductNameIssues(fill, snap.success ? snap.data.productItems : []);
    if (issues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `產品合約品名不完整：${issues.join("；")}`);
  }
  assertFillSiteName(templateCode, fill.siteName);
  const rows = await prisma.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('contract_no_seq')::int AS nextval`);
  const contractNo = formatContractNo(taipeiYear(), rows[0]?.nextval ?? 0);
  const drafted = renderedBody(template.body, organization, contractNo, fill);
  const bodySnapshot = await filledContractBody(drafted, fill, paymentId);
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_records WHERE id = ${paymentId}::uuid FOR UPDATE`;
    const raced = await tx.contractRecord.findFirst({
      where: { paymentId, status: { not: ContractStatus.VOID } },
    });
    if (raced) return raced;
    return tx.contractRecord.create({
      data: {
        contractNo,
        organizationId: organization.id,
        paymentId,
        templateId: template.id,
        title: template.title,
        bodySnapshot,
        fillSnapshot: fill as Prisma.InputJsonValue,
        status: ContractStatus.PREPARED,
        issuedById: actorId,
      },
    });
  });
  if (created.contractNo === contractNo) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "CONTRACT_AUTO_PREPARE",
        entityType: "ContractRecord",
        entityId: created.id,
        requestId: crypto.randomUUID(),
        safeChanges: { contractNo, paymentId, status: "PREPARED" },
      },
    });
  }
  return created.id;
}

export async function tryAutoIssueBlankContract(actorId: string, paymentId: string) {
  try {
    return await autoIssueBlankContractForPaidPayment(actorId, paymentId);
  } catch (error) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "CONTRACT_AUTO_ISSUE_FAILED",
        entityType: "PaymentRecord",
        entityId: paymentId,
        requestId: crypto.randomUUID(),
        safeChanges: { message: error instanceof Error ? error.message : "空白合約產生失敗" },
      },
    });
    return null;
  }
}

async function requirePaidPaymentForCaseContract(paymentId: string) {
  const payment = await prisma.paymentRecord.findUnique({ where: { id: paymentId } });
  if (!payment) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到付款紀錄");
  if (payment.kind && payment.kind !== "VERIFICATION") {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "教育訓練繳費請到教育訓練核帳");
  }
  if (payment.status === "RECEIPT_RETURNED") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "付款證明已退回，不能繼續發約");
  }
  if (payment.status !== "PAID") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "請先完成核帳，再確認合約內容");
  }
  return payment;
}

/** 03 本案暫存合約草稿。只改 PREPARED，不改全域範本，也不發出給業者。 */
export async function saveCaseContractDraft(actor: SessionActor, paymentId: string, input: unknown) {
  await assertFeature(actor, "payments.reconcile");
  const parsed = paymentAccountingDraftSchema.parse(input);
  const payment = await requirePaidPaymentForCaseContract(paymentId);
  await tryAutoIssueBlankContract(actor.id, payment.id);
  const contract = await prisma.contractRecord.findFirst({
    where: { paymentId: payment.id, status: { not: ContractStatus.VOID } },
    include: { organization: true },
  });
  if (!contract) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "本案合約草稿尚未產生，請稍後重試");
  if (contract.status !== ContractStatus.PREPARED) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "合約已確認發出，不能再以本案草稿修改");
  }
  const bodySnapshot = ensureContractHtml(parsed.bodySnapshot);
  assertOfficialContractBody(bodySnapshot);
  const changed = await prisma.contractRecord.updateMany({
    where: {
      id: contract.id,
      status: ContractStatus.PREPARED,
      ...(parsed.expectedVersion ? { version: parsed.expectedVersion } : {}),
    },
    data: { bodySnapshot, contentRevision: { increment: 1 }, version: { increment: 1 } },
  });
  if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CONTRACT_CASE_DRAFT",
      entityType: "ContractRecord",
      entityId: contract.id,
      requestId: crypto.randomUUID(),
      safeChanges: { paymentId: payment.id, contractNo: contract.contractNo, status: "PREPARED" },
    },
  });
  return getContract(actor, contract.id);
}

/**
 * 03 本案確認合約：PREPARED → ISSUED。已 ISSUED 則原樣回傳，不重複產約。
 * 不寄通知。成功後才開 04／06。
 */
export async function confirmCaseBlankContract(actor: SessionActor, paymentId: string, input: unknown) {
  await assertFeature(actor, "payments.reconcile");
  const parsed = paymentAccountingConfirmContractSchema.parse(input ?? {});
  const payment = await requirePaidPaymentForCaseContract(paymentId);
  await tryAutoIssueBlankContract(actor.id, payment.id);
  const saved = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_records WHERE id = ${payment.id}::uuid FOR UPDATE`;
    const latestPayment = await tx.paymentRecord.findUnique({ where: { id: payment.id } });
    if (!latestPayment || latestPayment.status !== "PAID") {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, latestPayment?.status === "RECEIPT_RETURNED" ? "付款證明已退回，不能繼續發約" : "請先完成核帳，再確認合約內容");
    }
    const contract = await tx.contractRecord.findFirst({
      where: { paymentId: payment.id, status: { not: ContractStatus.VOID } },
    });
    if (!contract) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "本案合約草稿尚未產生，請稍後重試");
    if (contract.status !== ContractStatus.PREPARED) {
      return contract;
    }
    if (parsed.expectedVersion && parsed.expectedVersion !== contract.version) {
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
    }
    const nextBody = parsed.bodySnapshot?.trim() ? ensureContractHtml(parsed.bodySnapshot) : contract.bodySnapshot;
    assertOfficialContractBody(nextBody);
    await assertIssuableContractContent({ ...contract, bodySnapshot: nextBody });
    const changed = await tx.contractRecord.updateMany({
      where: {
        id: contract.id,
        status: ContractStatus.PREPARED,
        ...(parsed.expectedVersion ? { version: parsed.expectedVersion } : {}),
      },
      data: {
        status: ContractStatus.ISSUED,
        bodySnapshot: nextBody,
        issuedById: actor.id,
        version: { increment: 1 },
        ...(parsed.bodySnapshot?.trim() ? { contentRevision: { increment: 1 } } : {}),
      },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CONTRACT_CASE_CONFIRM",
        entityType: "ContractRecord",
        entityId: contract.id,
        requestId: crypto.randomUUID(),
        safeChanges: { paymentId: payment.id, contractNo: contract.contractNo, from: "PREPARED", to: "ISSUED" },
      },
    });
    return tx.contractRecord.findUniqueOrThrow({ where: { id: contract.id } });
  });
  return getContract(actor, saved.id);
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
  // 合約正式效期改在確認用印時起算，複審通過不再寫入起迄日。
  void tx;
  void opts;
  return null;
}

/** 申請已核定：綁定尚未作廢的合約，不因核定才發出，也不再進入待確認效期。 */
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
      status: { in: [ContractStatus.PREPARED, ContractStatus.ISSUED, ContractStatus.PENDING_SEAL, ContractStatus.SIGNED] },
      applicationId: opts.applicationId,
    },
    orderBy: { createdAt: "asc" },
  }) ?? (opts.paymentId
    ? await tx.contractRecord.findFirst({
      where: {
        organizationId: opts.organizationId,
        status: { in: [ContractStatus.PREPARED, ContractStatus.ISSUED, ContractStatus.PENDING_SEAL, ContractStatus.SIGNED] },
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
      action: "CONTRACT_LINK_ON_APPROVAL",
      entityType: "ContractRecord",
      entityId: prepared.id,
      requestId: crypto.randomUUID(),
      safeChanges: {
        contractNo: prepared.contractNo,
        applicationId: opts.applicationId,
        status: prepared.status,
      },
    },
  });
  return prepared.id;
}

/** 舊「核定後確認效期再發出」入口。空白約由核帳後開放，正式效期在確認用印後寫入。 */
export async function issuePreparedContract(actor: SessionActor, id: string, input: IssuePreparedContractInput) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  void input;
  throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "空白合約在核帳後即可下載。正式效期於確認用印後寫入，不必再確認效期發出。");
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

async function assertCanReviseContract(actor: SessionActor, contract: { status: ContractStatus; paymentId: string | null }) {
  if (contract.status === ContractStatus.PREPARED && contract.paymentId) {
    const payment = await prisma.paymentRecord.findUnique({ where: { id: contract.paymentId }, select: { status: true } });
    if (!payment || payment.status !== "PAID") {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, payment?.status === "RECEIPT_RETURNED" ? "付款證明已退回，不能繼續發約" : "請先完成核帳，再編修本案合約");
    }
    const canReconcile = await actorHasFeature(actor, "payments.reconcile");
    const canIssue = await actorHasFeature(actor, "contracts.issue");
    if (!canReconcile && !canIssue) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號目前沒有此功能");
    return;
  }
  await assertFeature(actor, "contracts.issue");
}

export async function reviseContract(actor: SessionActor, id: string, input: ReviseContractInput) {
  assertContractId(id);
  const contract = await prisma.contractRecord.findUnique({ where: { id }, include: { organization: true } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  await assertCanReviseContract(actor, contract);
  if (contract.status === ContractStatus.VOID) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約已收回，請重新發送");
  if (contract.status !== ContractStatus.ISSUED && contract.status !== ContractStatus.PREPARED) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "業者已上傳或已簽約，不能直接改。請先收回，再重新發送");
  }
  if (contract.status === ContractStatus.ISSUED) {
    await assertFeature(actor, "contracts.issue");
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
    previous.success ? previous.data.issuedOn : "",
  );
  const dateIssue = contractTermDateIssue({
    ...dates,
    required: false,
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
  const loaded = await loadReadable(actor, id);
  const contract = await repairUnsignedProductContract(loaded);
  await assertProductContractNames(contract);
  const officialId = contract.officialPdfFileId ?? null;
  const signedLike = contract.status === ContractStatus.SIGNED || contract.status === ContractStatus.RENEWED || contract.status === ContractStatus.NOT_RENEWED;
  if (signedLike && officialId) {
    const file = await prisma.fileObject.findUnique({ where: { id: officialId } });
    if (!file) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到正式合約 PDF");
    const bytes = await storage.read(file.storageKey);
    return { bytes, name: file.originalName, mimeType: file.mimeType };
  }
  if (contract.pdfFileId) {
    const file = await prisma.fileObject.findUnique({ where: { id: contract.pdfFileId } });
    if (!file) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約 PDF");
    const bytes = await storage.read(file.storageKey);
    return { bytes, name: file.originalName, mimeType: file.mimeType };
  }
  if (contract.status !== ContractStatus.ISSUED && contract.status !== ContractStatus.PENDING_SEAL && contract.status !== ContractStatus.VOID && !signedLike) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "這份合約還沒有 PDF");
  }
  const body = await presentContractBody(contract);
  if (contract.status === ContractStatus.ISSUED) {
    const remittance = await remittanceForContract(contract.paymentId);
    const remittanceIssue = contractPrepareRemittanceIssue(body, remittance);
    if (remittanceIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, remittanceIssue);
    assertOfficialContractBody(body);
  }
  const { loadSealBytes } = await import("./contract-seals");
  const seals = signedLike ? await loadSealBytes(storage) : undefined;
  const bytes = await renderIssuedContractPdf(
    repoRoot,
    {
      title: contract.title,
      contractNo: contract.contractNo,
      body,
    },
    seals,
    { ownerSeals: signedLike },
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
  const loaded = await loadReadable(actor, id);
  const contract = await repairUnsignedProductContract(loaded);
  await assertProductContractNames(contract);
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

async function resolveStorage(storage?: StorageAdapter): Promise<StorageAdapter> {
  if (storage) return storage;
  const path = await import("node:path");
  const { getEnv, repoRoot } = await import("../../config/env");
  const { createStorage } = await import("../../storage/storage");
  const env = getEnv();
  return createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
}

/** 承辦確認用印後才改為已簽約。套印失敗維持未核簽約。既有已簽約紀錄不回寫。 */
export async function confirmContractSeal(actor: SessionActor, id: string, expectedVersion: number, storage?: StorageAdapter) {
  await assertFeature(actor, "contracts.issue");
  assertContractId(id);
  const store = await resolveStorage(storage);
  const contract = await prisma.contractRecord.findUnique({ where: { id }, include: { organization: true } });
  if (!contract) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到合約");
  await assertProductContractNames(contract);
  if (contract.status !== ContractStatus.PENDING_SEAL) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約目前不是未核簽約");
  if (!contract.pdfFileId) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "這份合約還沒有業者上傳的 PDF");
  const uploaded = await prisma.fileObject.findUnique({ where: { id: contract.pdfFileId } });
  if (!uploaded) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "找不到業者上傳的合約 PDF");
  const { loadSealBytes } = await import("./contract-seals");
  const seals = await loadSealBytes(store);
  if (!seals.company?.bytes?.byteLength || !seals.person?.bytes?.byteLength) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "尚未設定業主大小章，不能確認用印");
  }
  let officialBytes: Uint8Array;
  try {
    officialBytes = await stampOwnerSealsOnPdf(await store.read(uploaded.storageKey), {
      company: seals.company.bytes,
      person: seals.person.bytes,
      layout: seals.layout,
    }, {
      title: contract.title,
      contractNo: contract.contractNo,
      body: await presentContractBody(contract),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "套印失敗";
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, `${message}。合約仍維持未核簽約`);
  }
  const term = contractTermFromConfirmDate(taipeiConfirmDate());
  if (!term) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "無法計算合約效期，合約仍維持未核簽約");
  const previous = contractFillSnapshotSchema.safeParse(contract.fillSnapshot);
  if (!previous.success) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這份合約缺少填寫內容，不能確認用印");
  const fill = { ...previous.data, issuedOn: term.issuedOn, startsOn: term.startsOn, expiresOn: term.expiresOn };
  const bodySnapshot = applyContractTermDatesToBody(contract.bodySnapshot, fill);
  const officialFile = await storeFile(actor.id, store, `contracts/${id}`, `${contract.contractNo}-official.pdf`, "application/pdf", officialBytes);
  try {
    const result = await prisma.contractRecord.updateMany({
      where: { id, status: ContractStatus.PENDING_SEAL, version: expectedVersion },
      data: {
        status: ContractStatus.SIGNED,
        officialPdfFileId: officialFile.id,
        fillSnapshot: fill as Prisma.InputJsonValue,
        bodySnapshot,
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "合約已被更新，請重新載入");
  } catch (error) {
    await store.delete(officialFile.storageKey).catch(() => undefined);
    throw error;
  }
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CONTRACT_SEAL_CONFIRM",
      entityType: "ContractRecord",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { contractNo: contract.contractNo, status: ContractStatus.SIGNED, startsOn: term.startsOn, expiresOn: term.expiresOn, officialPdfFileId: officialFile.id },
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
