import {
  ApplicationAction,
  ApplicationStatus,
  ConfigurationStatus,
  ErrorCodes,
  UserRole,
  applicationStatusLabels,
  applyTypeForWizardCard,
  attachmentIsVisible,
  baseVerificationCategoryCode,
  canEditApplicationContent,
  canViewApplication,
  categoryStaffLookupKeys,
  commentRequirement,
  formatApplicationNo,
  pageMeta,
  parseCategoryDefinition,
  parseSiteChecks,
  siteCheckAcknowledged,
  checkFieldReviews,
  reviewTargets,
  resolveApplicationCategoryCode,
  resolveRenewalOutcome,
  resolveTransition,
  customerNotice,
  sha256Hex,
  siteReviewAtFromDateSlot,
  categoryStaffToFormData,
  CONTRACT_CHECK_KEYS,
  formDataFromOrganization,
  formDataFromVerificationChecks,
  productApplyTypeFromPlanName,
  productFormNamesFromItems,
  normalizeCategoryStaffMap,
  paymentApplicantSnapshotSchema,
  snapshotPayload,
  contractFillSnapshotSchema,
  plannedExpiresOnFromFill,
  plannedStartsOnFromFill,
  contractCertificateTermMismatch,
  taipeiYear,
  validateCategoryStaffForCode,
  validateDraft,
  validateSubmit,
  hasInitialReviewFeature,
  hasSiteReviewFeature,
  type ApplicationPatch,
  type CategoryDefinition,
  type CategoryStaffProfile,
  type FieldReview,
  type SiteReviewSlot,
} from "@mf/contracts";
import { randomUUID } from "node:crypto";
import { ContractStatus, OrganizationDocumentKind, PlanKind } from "@mf/db/enums";
import { Prisma, prisma } from "@mf/db/server";
import type { Env } from "../../config/env";
import { ApiError } from "../../lib/errors";
import { enabledFeatureKeys } from "../platform/access";
import { fieldFailure } from "../../lib/http";
import type { SessionActor as Actor } from "../../middleware/auth";
import { deliverNotification } from "../notifications/mailer";
import { loadMailTemplates } from "../notifications/desk";
import type { StorageAdapter } from "../../storage/storage";

/** 單位檔案種類 → 申請附件 requirementKey（表單有該鍵才掛）。 */
const ORG_DOC_REQUIREMENT_KEYS: Record<OrganizationDocumentKind, string[]> = {
  [OrganizationDocumentKind.BUSINESS_REGISTRATION]: ["registration_copy", "business_registration"],
  // operating_license＝廚房／餐廳；lodging_license＝旅宿；trade_license＝商店／旅行社／環境／體驗
  [OrganizationDocumentKind.INDUSTRY_LICENSE]: ["operating_license", "lodging_license", "trade_license"],
  [OrganizationDocumentKind.OTHER]: [],
};

/** 把單位「公司營業登記／行業許可證」掛到草稿附件（共用同一 fileId，不重傳）。 */
async function ensureOrganizationDocumentAttachments(
  applicationId: string,
  organizationId: string,
  definition: CategoryDefinition,
) {
  const allowed = new Set(definition.attachmentRequirements.map((item) => item.key));
  if (!allowed.size) return;
  const existing = await prisma.applicationAttachment.findMany({
    where: { applicationId, removedAt: null, capturedOnSite: false },
    select: { requirementKey: true },
  });
  const have = new Set(existing.map((item) => item.requirementKey));
  const docs = await prisma.organizationDocument.findMany({
    where: {
      organizationId,
      kind: { in: [OrganizationDocumentKind.BUSINESS_REGISTRATION, OrganizationDocumentKind.INDUSTRY_LICENSE] },
    },
    select: { fileId: true, kind: true },
  });
  for (const doc of docs) {
    for (const key of ORG_DOC_REQUIREMENT_KEYS[doc.kind] ?? []) {
      if (!allowed.has(key) || have.has(key)) continue;
      await prisma.applicationAttachment.create({
        data: { applicationId, fileId: doc.fileId, requirementKey: key },
      });
      have.add(key);
    }
  }
}

const OPEN_REVIEW_STATUSES: ApplicationStatus[] = [
  ApplicationStatus.SUBMITTED,
  ApplicationStatus.INITIAL_REVIEW,
  ApplicationStatus.NEED_SUPPLEMENT,
  ApplicationStatus.SECOND_REVIEW,
  ApplicationStatus.FINAL_REVIEW,
];

type ReviewPoolFeature = "applications.initial_review" | "applications.site_review";

/**
 * 自動分派承辦：只派有對應權限的「承辦人」。
 * 管理員不進池；沒有可派者回傳 null。
 * - initial_review → 以 assignedToId 計負載（送件初審）
 * - site_review → 以 siteReviewerId 計負載（複審）
 * 舊鍵 applications.review 仍視為兩種權限皆有（相容）。
 */
export async function pickLeastLoadedByReviewFeature(
  tx: Prisma.TransactionClient | typeof prisma,
  featureKey: ReviewPoolFeature,
): Promise<{ id: string; displayName: string } | null> {
  const pool = await tx.user.findMany({
    where: {
      isActive: true,
      role: UserRole.CASE_OFFICER,
      OR: [
        { features: { some: { featureKey, enabled: true } } },
        { features: { some: { featureKey: "applications.review", enabled: true } } },
      ],
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, displayName: true },
  });
  if (!pool.length) return null;
  if (pool.length === 1) return pool[0]!;
  const loadField = featureKey === "applications.initial_review" ? "assignedToId" : "siteReviewerId";
  const loads = await tx.application.groupBy({
    by: [loadField],
    where: {
      [loadField]: { in: pool.map((row) => row.id) },
      status: { in: OPEN_REVIEW_STATUSES },
    },
    _count: { _all: true },
  });
  const countById = new Map(loads.map((row) => [row[loadField] as string | null, row._count._all]));
  let best = pool[0]!;
  let bestCount = countById.get(best.id) ?? 0;
  for (const candidate of pool.slice(1)) {
    const count = countById.get(candidate.id) ?? 0;
    if (count < bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

/** @deprecated 改用 pickLeastLoadedByReviewFeature("applications.initial_review") */
export function pickLeastLoadedReviewer(tx: Prisma.TransactionClient | typeof prisma) {
  return pickLeastLoadedByReviewFeature(tx, "applications.initial_review");
}

const SEED_FORM_KEYS = new Set<string>([
  ...CONTRACT_CHECK_KEYS,
  "applyType",
  "mealBreakfast",
  "mealLunch",
  "mealDinner",
  "mealDrink",
  "mealSnack",
  "productNameZh1",
  "productNameEn1",
  "productNameZh2",
  "productNameEn2",
  "productNameZh3",
  "productNameEn3",
  "productNameZh4",
  "productNameEn4",
  "productNameZh5",
  "productNameEn5",
  "productNameZh6",
  "productNameEn6",
  "productNameZh7",
  "productNameEn7",
]);

type Tx = Prisma.TransactionClient;

const listInclude = { organization: true, category: true, assignedTo: true, siteReviewer: true, certification: { select: { certificateNo: true, issuedOnDate: true, startsOnDate: true, validUntilDate: true, templateKey: true, renewalCase: { select: { intentStatus: true, surveyStatus: true, resultingPaymentId: true, resultingApplicationId: true, completedAt: true } } } }, priorApplication: { select: { id: true, applicationNo: true } }, renewalApplications: { select: { id: true, applicationNo: true, certification: { select: { id: true } } }, orderBy: { createdAt: "desc" }, take: 1 }, contracts: { where: { status: { not: "VOID" } }, select: { id: true, contractNo: true, status: true, contentRevision: true, fillSnapshot: true }, orderBy: { updatedAt: "desc" }, take: 1 } } satisfies Prisma.ApplicationInclude;

function contractIsSignedStatus(status: ContractStatus) {
  return status === ContractStatus.SIGNED || status === ContractStatus.RENEWED;
}

async function resolvePaymentCategoryCode(
  tx: Tx | typeof prisma,
  paymentId: string,
): Promise<string | null> {
  const payment = await tx.paymentRecord.findUnique({
    where: { id: paymentId },
    include: { plan: { select: { categoryCode: true, wizardCardId: true } } },
  });
  if (!payment) return null;
  const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  return resolveApplicationCategoryCode({
    categoryCode: (snap.success ? snap.data.categoryCode : null) ?? payment.plan?.categoryCode,
    wizardCardId: (snap.success ? snap.data.wizardCardId : null) ?? payment.plan?.wizardCardId,
    verificationChecks: snap.success ? snap.data.verificationChecks : null,
  });
}

/**
 * 已核帳未綁有效申請時：同業者、同驗證類別，依建立時間配對。
 * 申請在簽約之前；不再要求先有已簽約合約。
 */
async function paymentAlreadyHasActiveApplication(
  tx: Tx | typeof prisma,
  paymentId: string,
  organizationId: string,
) {
  const contract = await tx.contractRecord.findFirst({
    where: { paymentId, status: { not: ContractStatus.VOID } },
    select: { id: true, applicationId: true },
  });
  if (contract?.applicationId) {
    const linked = await tx.application.findFirst({
      where: { id: contract.applicationId, status: { not: ApplicationStatus.REJECTED } },
      select: { id: true },
    });
    return Boolean(linked);
  }
  const categoryCode = await resolvePaymentCategoryCode(tx, paymentId);
  if (!categoryCode) return false;

  const [orgApps, contracts, paidRows] = await Promise.all([
    tx.application.findMany({
      // 續約 DRAFT 不佔驗證方案名額；送出後才算正式占用
      where: {
        organizationId,
        status: { not: ApplicationStatus.REJECTED },
        category: { code: categoryCode },
        NOT: { sourceSystem: "renewal", status: ApplicationStatus.DRAFT },
      },
      select: { id: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    tx.contractRecord.findMany({
      where: { organizationId, status: { not: ContractStatus.VOID } },
      select: { id: true, applicationId: true, paymentId: true, status: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    tx.paymentRecord.findMany({
      where: {
        organizationId,
        status: "PAID",
        kind: PlanKind.VERIFICATION,
      },
      include: { plan: { select: { categoryCode: true, wizardCardId: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  if (!orgApps.length) return false;

  const categoryByPayment = new Map<string, string>();
  for (const row of paidRows) {
    const snap = paymentApplicantSnapshotSchema.safeParse(row.applicantSnapshot);
    const code = resolveApplicationCategoryCode({
      categoryCode: (snap.success ? snap.data.categoryCode : null) || row.plan?.categoryCode,
      wizardCardId: (snap.success ? snap.data.wizardCardId : null) || row.plan?.wizardCardId,
      verificationChecks: snap.success ? snap.data.verificationChecks : null,
    });
    if (code) categoryByPayment.set(row.id, code);
  }

  const claimed = new Set(
    contracts
      .map((row) => row.applicationId)
      .filter((id): id is string => Boolean(id) && orgApps.some((app) => app.id === id)),
  );
  const freeApps = orgApps.filter((app) => !claimed.has(app.id));

  const activeAppByContractPayment = new Set(
    contracts
      .filter((row) => row.paymentId && row.applicationId && claimed.has(row.applicationId))
      .map((row) => row.paymentId as string),
  );

  const paidSlots = paidRows.filter((row) => {
    if (categoryByPayment.get(row.id) !== categoryCode) return false;
    return !activeAppByContractPayment.has(row.id);
  });
  const index = paidSlots.findIndex((row) => row.id === paymentId);
  if (index < 0) return false;
  return index < freeApps.length;
}

/**
 * 把「已簽約且尚未寫 applicationId」的合約，依同業者＋同驗證類別寫回申請。
 * 併發安全：只更新 applicationId 仍為 null 的列。列表／送件時呼叫，消化舊 FIFO 資料債。
 */
export async function persistContractApplicationLinks(organizationId?: string): Promise<number> {
  const unbound = await prisma.contractRecord.findMany({
    where: {
      ...(organizationId ? { organizationId } : {}),
      applicationId: null,
      paymentId: { not: null },
      status: { in: [ContractStatus.PREPARED, ContractStatus.ISSUED, ContractStatus.PENDING_SEAL, ContractStatus.SIGNED, ContractStatus.RENEWED, ContractStatus.NOT_RENEWED] },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, organizationId: true, paymentId: true },
  });
  if (!unbound.length) return 0;

  const orgIds = [...new Set(unbound.map((row) => row.organizationId))];
  const paymentIds = [...new Set(unbound.map((row) => row.paymentId).filter((id): id is string => Boolean(id)))];
  const [payments, apps, claimedRows] = await Promise.all([
    prisma.paymentRecord.findMany({
      where: { id: { in: paymentIds } },
      include: { plan: { select: { categoryCode: true } } },
    }),
    prisma.application.findMany({
      where: {
        organizationId: { in: orgIds },
        status: { not: ApplicationStatus.REJECTED },
        NOT: { sourceSystem: "renewal", status: ApplicationStatus.DRAFT },
      },
      select: { id: true, organizationId: true, createdAt: true, category: { select: { code: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.contractRecord.findMany({
      where: {
        organizationId: { in: orgIds },
        applicationId: { not: null },
        status: { not: ContractStatus.VOID },
      },
      select: { applicationId: true },
    }),
  ]);

  const categoryByPayment = new Map<string, string>();
  for (const row of payments) {
    const snap = paymentApplicantSnapshotSchema.safeParse(row.applicantSnapshot);
    const code = (snap.success ? snap.data.categoryCode : null) || row.plan?.categoryCode;
    if (code) categoryByPayment.set(row.id, code);
  }
  const claimed = new Set(
    claimedRows.map((row) => row.applicationId).filter((id): id is string => Boolean(id)),
  );

  let linked = 0;
  for (const orgId of orgIds) {
    const orgUnbound = unbound.filter((row) => row.organizationId === orgId);
    const byCategory = new Map<string, typeof orgUnbound>();
    for (const row of orgUnbound) {
      const code = row.paymentId ? categoryByPayment.get(row.paymentId) : undefined;
      if (!code) continue;
      const list = byCategory.get(code) ?? [];
      list.push(row);
      byCategory.set(code, list);
    }
    for (const [code, contracts] of byCategory) {
      const freeApps = apps.filter(
        (app) => app.organizationId === orgId && app.category.code === code && !claimed.has(app.id),
      );
      let appIndex = 0;
      for (const contract of contracts) {
        while (appIndex < freeApps.length && claimed.has(freeApps[appIndex]!.id)) appIndex += 1;
        if (appIndex >= freeApps.length) break;
        const app = freeApps[appIndex]!;
        appIndex += 1;
        const updated = await prisma.contractRecord.updateMany({
          where: { id: contract.id, applicationId: null },
          data: { applicationId: app.id },
        });
        if (updated.count === 1) {
          claimed.add(app.id);
          linked += 1;
        }
      }
    }
  }
  return linked;
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function asFormData(value: unknown): Record<string, string | number | boolean | null | Array<Record<string, string>>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string | number | boolean | null | Array<Record<string, string>>> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === null || typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      result[key] = item;
      continue;
    }
    if (Array.isArray(item)) {
      const rows: Array<Record<string, string>> = [];
      for (const row of item) {
        if (!row || typeof row !== "object" || Array.isArray(row)) continue;
        const next: Record<string, string> = {};
        for (const [cellKey, cellValue] of Object.entries(row as Record<string, unknown>)) {
          next[cellKey] = cellValue == null ? "" : String(cellValue);
        }
        rows.push(next);
      }
      result[key] = rows;
    }
  }
  return result;
}

function presentFieldReviews(value: unknown, includeInternal: boolean): FieldReview[] {
  if (!Array.isArray(value)) return [];
  const rows: FieldReview[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.key !== "string") continue;
    rows.push({
      key: row.key,
      needsSupplement: row.needsSupplement === true,
      publicComment: typeof row.publicComment === "string" ? row.publicComment : "",
      internalNote: includeInternal && typeof row.internalNote === "string" ? row.internalNote : "",
    });
  }
  return rows;
}

function contentOf(app: {
  organizationNameSnapshot: string | null;
  taxIdSnapshot: string | null;
  contactNameSnapshot: string | null;
  contactPhoneSnapshot: string | null;
  contactEmailSnapshot: string | null;
  organizationAddressSnapshot: string | null;
  businessRegistrationNameSnapshot: string | null;
  businessRegistrationAddressSnapshot: string | null;
  siteName: string | null;
  siteAddress: string | null;
  applicationDescription: string | null;
  declarationAccepted: boolean;
  formData: unknown;
}) {
  return {
    organizationName: app.organizationNameSnapshot,
    taxId: app.taxIdSnapshot,
    contactName: app.contactNameSnapshot,
    contactPhone: app.contactPhoneSnapshot,
    contactEmail: app.contactEmailSnapshot,
    organizationAddress: app.organizationAddressSnapshot,
    businessRegistrationName: app.businessRegistrationNameSnapshot,
    businessRegistrationAddress: app.businessRegistrationAddressSnapshot,
    siteName: app.siteName,
    siteAddress: app.siteAddress,
    applicationDescription: app.applicationDescription,
    declarationAccepted: app.declarationAccepted,
    formData: asFormData(app.formData),
  };
}


function currentContractOf(app: Prisma.ApplicationGetPayload<{ include: typeof listInclude }>, staff: boolean) {
  const contract = app.contracts[0] ?? null;
  if (!contract) return null;
  if (!staff && contract.status === ContractStatus.PREPARED) return null;
  return contract;
}

function contractTermFields(app: Prisma.ApplicationGetPayload<{ include: typeof listInclude }>, staff: boolean) {
  const contract = currentContractOf(app, staff);
  const fill = contract ? contractFillSnapshotSchema.safeParse(contract.fillSnapshot) : null;
  const contractStartsOn = fill?.success ? plannedStartsOnFromFill(fill.data) : null;
  const contractExpiresOn = fill?.success ? plannedExpiresOnFromFill(fill.data) : null;
  const contractIssuedOn = fill?.success && /^\d{4}-\d{2}-\d{2}$/.test(fill.data.issuedOn) ? fill.data.issuedOn : null;
  const certificateStartsOn = app.certification?.startsOnDate || app.certification?.issuedOnDate || null;
  const signed = contract && (contract.status === ContractStatus.SIGNED || contract.status === ContractStatus.RENEWED || contract.status === ContractStatus.NOT_RENEWED);
  const mismatch = signed && app.certification
    ? contractCertificateTermMismatch({
      contractStartsOn,
      contractExpiresOn,
      certificateStartsOn,
      certificateExpiresOn: app.certification.validUntilDate,
    }).mismatch
    : false;
  return {
    startsOnDate: app.certification?.startsOnDate ?? (app.certification ? app.certification.issuedOnDate : null),
    contractId: contract?.id ?? null,
    contractNo: contract?.contractNo ?? null,
    contractStatus: contract?.status ?? null,
    contractIssuedOn,
    contractStartsOn,
    contractExpiresOn,
    contractContentRevision: contract?.contentRevision ?? null,
    termMismatch: mismatch,
  };
}

export function toListItem(app: Prisma.ApplicationGetPayload<{ include: typeof listInclude }>, actor?: Actor) {
  const staff = !actor || actor.role !== UserRole.APPLICANT;
  const signedContract = app.contracts.find((row) => row.status === ContractStatus.SIGNED || row.status === ContractStatus.RENEWED || row.status === ContractStatus.NOT_RENEWED);
  const term = contractTermFields(app, staff);
  return {
    id: app.id,
    applicationNo: app.applicationNo,
    organizationId: app.organizationId,
    organizationName: app.organization.organizationName,
    taxId: app.organization.taxId ?? null,
    categoryId: app.categoryId,
    categoryCode: app.category.code,
    categoryName: app.category.name,
    wizardCardId: app.category.wizardCardId ?? null,
    status: app.status,
    resumeStatus: app.resumeStatus,
    assignedToId: app.assignedToId,
    assignedToName: app.assignedTo?.displayName ?? null,
    siteReviewerId: staff ? app.siteReviewerId : null,
    siteReviewerName: staff ? app.siteReviewer?.displayName ?? null : null,
    // 業者可見預約時間（驗證歷程現場查核）；複審人員姓名仍僅內部。
    siteReviewScheduledAt: iso(app.siteReviewScheduledAt),
    certificateNo: app.certification?.certificateNo ?? null,
    issuedOnDate: app.certification?.issuedOnDate ?? null,
    startsOnDate: term.startsOnDate,
    validUntilDate: app.certification?.validUntilDate ?? null,
    templateKey: app.certification?.templateKey ?? null,
    contractId: term.contractId,
    contractNo: term.contractNo,
    contractStatus: term.contractStatus,
    contractIssuedOn: term.contractIssuedOn,
    contractStartsOn: term.contractStartsOn,
    contractExpiresOn: term.contractExpiresOn,
    contractContentRevision: term.contractContentRevision,
    termMismatch: term.termMismatch,
    version: app.version,
    submittedAt: iso(app.submittedAt),
    updatedAt: app.updatedAt.toISOString(),
    createdAt: app.createdAt.toISOString(),
    sourceSystem: app.sourceSystem ?? null,
    priorApplicationId: app.priorApplication?.id ?? app.priorApplicationId ?? null,
    priorApplicationNo: app.priorApplication?.applicationNo ?? null,
    successorApplicationId: app.renewalApplications[0]?.id ?? null,
    successorApplicationNo: app.renewalApplications[0]?.applicationNo ?? null,
    renewalClosed: Boolean(
      app.renewalApplications[0]
      || app.certification?.renewalCase?.completedAt
      || app.certification?.renewalCase?.resultingApplicationId
      || app.certification?.renewalCase?.resultingPaymentId
      || app.certification?.renewalCase?.intentStatus === "DECLINED",
    ),
    renewalOutcome: resolveRenewalOutcome({
      intentStatus: app.certification?.renewalCase?.intentStatus,
      surveyStatus: app.certification?.renewalCase?.surveyStatus,
      resultingPaymentId: app.certification?.renewalCase?.resultingPaymentId,
      resultingApplicationId: app.certification?.renewalCase?.resultingApplicationId,
      completedAt: app.certification?.renewalCase?.completedAt,
      successorApplicationId: app.renewalApplications[0]?.id ?? null,
      successorCertified: Boolean(app.renewalApplications[0]?.certification),
      contractStatus: signedContract?.status ?? null,
    }),
  };
}

async function nextApplicationNo(tx: Tx): Promise<string> {
  const rows = await tx.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('application_no_seq')::int AS nextval`);
  const sequence = rows[0]?.nextval;
  if (!sequence) throw new Error("無法取得案件編號");
  return formatApplicationNo(taipeiYear(), sequence);
}

export function officerCaseWhere(actorId: string): Prisma.ApplicationWhereInput {
  // 與 canViewApplication 對齊：承辦只看派給自己／複審給自己／尚未派案。
  return {
    OR: [
      { assignedToId: actorId },
      { siteReviewerId: actorId },
      { assignedToId: null, status: { not: ApplicationStatus.DRAFT } },
    ],
  };
}

function scopeWhere(actor: Actor): Prisma.ApplicationWhereInput {
  if (actor.role === UserRole.ADMIN) return {};
  if (actor.role === UserRole.APPLICANT) return { organizationId: actor.organizationId ?? "00000000-0000-0000-0000-000000000000" };
  return officerCaseWhere(actor.id);
}

export async function listApplications(actor: Actor, query: { q?: string; status?: string; categoryId?: string; assignedToId?: string; certification?: "pending" | "issued"; page: number; pageSize: number }) {
  // 讀取前先把同業者同類別的未綁合約寫回 applicationId（併發用 null 條件更新）
  if (actor.role === UserRole.APPLICANT && actor.organizationId) {
    await persistContractApplicationLinks(actor.organizationId).catch(() => undefined);
  } else if (actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER) {
    await persistContractApplicationLinks().catch(() => undefined);
  }
  const where: Prisma.ApplicationWhereInput = { ...scopeWhere(actor) };
  if (query.status) where.status = query.status as never;
  if (query.certification === "pending") {
    where.certification = { is: null };
    where.contracts = { some: { status: { in: [ContractStatus.SIGNED, ContractStatus.RENEWED] } } };
  }
  if (query.certification === "issued") where.certification = { isNot: null };
  if (query.categoryId) where.categoryId = query.categoryId;
  if (actor.role === UserRole.ADMIN && query.assignedToId) where.assignedToId = query.assignedToId;
  if (query.q) {
    where.OR = [
      { applicationNo: { contains: query.q, mode: "insensitive" } },
      { organization: { organizationName: { contains: query.q, mode: "insensitive" } } },
    ];
  }
  const [total, rows] = await prisma.$transaction([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      include: listInclude,
      orderBy: { updatedAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return { items: rows.map((row) => toListItem(row, actor)), meta: pageMeta(query.page, query.pageSize, total) };
}

async function consecutiveValidityHint(app: {
  id: string;
  organizationId: string;
  priorApplicationId: string | null;
  sourceSystem: string | null;
  sourceRecordKey: string | null;
}) {
  const { resolveRenewalPriorLink } = await import("./renewal-link");
  const link = await resolveRenewalPriorLink(app);
  return link?.consecutiveValidity ?? null;
}

export async function getApplication(actor: Actor, id: string) {
  let app = await prisma.application.findUnique({
    where: { id },
    include: {
      ...listInclude,
      categoryFormVersion: true,
      attachments: { where: { removedAt: null }, include: { file: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
  // 可編輯草稿：單位營業登記／行業許可證尚未掛到申請附件時自動帶入。
  if (canEditApplicationContent(actor, app) && (app.status === ApplicationStatus.DRAFT || app.status === ApplicationStatus.NEED_SUPPLEMENT)) {
    await ensureOrganizationDocumentAttachments(app.id, app.organizationId, definition);
    app = await prisma.application.findUnique({
      where: { id },
      include: {
        ...listInclude,
        categoryFormVersion: true,
        attachments: { where: { removedAt: null }, include: { file: true }, orderBy: { createdAt: "asc" } },
      },
    }) ?? app;
  }
  const staff = actor.role !== UserRole.APPLICANT;
  const { resolveRenewalPriorLink } = await import("./renewal-link");
  const renewalLink = await resolveRenewalPriorLink(app);
  const consecutiveValidity = renewalLink?.consecutiveValidity ?? null;
  return {
    ...toListItem(app, actor),
    ...contentOf(app),
    priorApplicationId: renewalLink?.priorApplicationId ?? app.priorApplicationId ?? null,
    priorApplicationNo: renewalLink?.priorApplicationNo ?? app.priorApplication?.applicationNo ?? null,
    categoryFormVersionId: app.categoryFormVersionId,
    formVersion: app.categoryFormVersion.version,
    configurationStatus: app.categoryFormVersion.configurationStatus,
    definition,
    createdById: app.createdById,
    sourceSystem: app.sourceSystem,
    sourceRecordKey: app.sourceRecordKey,
    decidedAt: iso(app.decidedAt),
    consecutiveValidity,
    attachments: app.attachments.filter((item) => staff || !item.capturedOnSite).map((item) => ({
      id: item.id,
      requirementKey: item.requirementKey,
      fileId: item.fileId,
      originalName: item.file.originalName,
      mimeType: item.file.mimeType,
      sizeBytes: item.file.sizeBytes,
      capturedOnSite: item.capturedOnSite,
      createdAt: item.createdAt.toISOString(),
    })),
    fieldReviews: presentFieldReviews(app.fieldReviews, staff),
    // 業者可看自己案件的複審通過／未通過與簽名告知；內部註記仍只在 fieldReviews 對職員開放。
    siteChecks: parseSiteChecks(app.siteChecks),
  };
}

export async function createDraft(actor: Actor, categoryId: string, staffInput?: CategoryStaffProfile) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以建立申請");
  }
  const { assertServiceUnlocked } = await import("../payments/service");
  await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能建立驗證申請");
  const { assertBasicTrainingGate } = await import("../training/basic");
  await assertBasicTrainingGate(actor);
  const [category, organization] = await Promise.all([
    prisma.applicationCategory.findUnique({
      where: { id: categoryId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
    prisma.organization.findUnique({ where: { id: actor.organizationId } }),
  ]);
  const version = category?.versions[0];
  if (!category || !category.isActive || !version) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到申請類別");
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者資料");
  const existingStaff = normalizeCategoryStaffMap(organization.categoryStaff);
  const staffKeys = categoryStaffLookupKeys(category.code);
  const staff = staffInput ?? staffKeys.map((key) => existingStaff[key]).find(Boolean);
  if (!staff) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先在選方案時填寫此類別的人員資料");
  }
  const staffIssues = validateCategoryStaffForCode(category.code, staff);
  if (staffIssues.length) {
    if (staffInput) fieldFailure(staffIssues);
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此類別人員資料不完整，請回選方案或人員資料頁補齊");
  }
  const definition = parseCategoryDefinition(version.definition);
  const allowed = new Set(definition.fields.map((field) => field.key));
  // 找與此申請類別（選方案卡）相符、尚可新申請的已核帳方案。
  const paidRows = await prisma.paymentRecord.findMany({
    where: {
      organizationId: organization.id,
      status: "PAID",
      kind: PlanKind.VERIFICATION,
    },
    orderBy: { createdAt: "desc" },
    include: { plan: { select: { categoryCode: true, wizardCardId: true, name: true } }, contracts: true },
    take: 40,
  });
  const matchingCandidates = paidRows.filter((row) => {
    const snap = paymentApplicantSnapshotSchema.safeParse(row.applicantSnapshot);
    const resolved = resolveApplicationCategoryCode({
      categoryCode: (snap.success ? snap.data.categoryCode : null) ?? row.plan?.categoryCode,
      wizardCardId: (snap.success ? snap.data.wizardCardId : null) ?? row.plan?.wizardCardId,
      verificationChecks: snap.success ? snap.data.verificationChecks : null,
    });
    if (resolved === category.code) return true;
    if (category.wizardCardId) {
      const cardId = (snap.success ? snap.data.wizardCardId : null) ?? row.plan?.wizardCardId;
      if (cardId === category.wizardCardId) return true;
    }
    return false;
  });
  let matchingPaid: (typeof paidRows)[number] | null = null;
  let matchingPreparedId: string | null = null;
  for (const row of matchingCandidates) {
    if (await paymentAlreadyHasActiveApplication(prisma, row.id, organization.id)) continue;
    const prepared = row.contracts.find((item) => item.status === ContractStatus.PREPARED) ?? null;
    if (!prepared) continue;
    matchingPaid = row;
    matchingPreparedId = prepared.id;
    break;
  }
  if (!matchingPaid || !matchingPreparedId) {
    throw new ApiError(
      400,
      ErrorCodes.VALIDATION_ERROR,
      "此類別沒有可新建的方案（需已核帳、承辦已確認合約內容，且尚未建立案件）。",
    );
  }
  const snap = paymentApplicantSnapshotSchema.safeParse(matchingPaid.applicantSnapshot);
  const { priorApplicationIdForPayment } = await import("./renewal-link");
  const priorApplicationId = await priorApplicationIdForPayment(matchingPaid.id, organization.id);
  const fromPayment = formDataFromVerificationChecks(
    category.code,
    snap.success ? snap.data.verificationChecks : {},
    { meals: snap.success ? snap.data.meals : undefined },
  );
  const productNames = category.code === "CAT_02" && snap.success
    ? productFormNamesFromItems(snap.data.productItems, allowed)
    : {};
  const lockedApplyType = applyTypeForWizardCard(category.wizardCardId)
    ?? applyTypeForWizardCard(snap.success ? snap.data.wizardCardId : null);
  const productKind = productApplyTypeFromPlanName(matchingPaid.planName ?? matchingPaid.plan?.name);
  const venueName = snap.success ? snap.data.venueName?.trim() : "";
  const siteName = venueName || organization.organizationName;
  const seeded = formDataFromOrganization(
    definition,
    organization,
    {
      ...categoryStaffToFormData(staff, allowed),
      ...Object.fromEntries(
        Object.entries(fromPayment).filter(([key]) => SEED_FORM_KEYS.has(key) || allowed.has(key)),
      ),
      ...productNames,
      ...(lockedApplyType && allowed.has("applyType") ? { applyType: lockedApplyType } : {}),
      ...(productKind && allowed.has("applyType") && !lockedApplyType ? { applyType: productKind } : {}),
    },
  );
  const created = await prisma.$transaction(async (tx) => {
    if (await paymentAlreadyHasActiveApplication(tx, matchingPaid.id, organization.id)) {
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "此方案剛被其他申請占用，請重新整理後再試");
    }
    if (staffInput) {
      const staffMap = { ...existingStaff };
      for (const key of staffKeys) staffMap[key] = staff;
      staffMap[baseVerificationCategoryCode(category.code)] = staff;
      await tx.organization.update({
        where: { id: organization.id },
        data: {
          companyScale: staff.companyScale,
          categoryStaff: staffMap,
        },
      });
    }
    const applicationNo = await nextApplicationNo(tx);
    const createdApp = await tx.application.create({
      data: {
        applicationNo,
        organizationId: organization.id,
        createdById: actor.id,
        categoryId: category.id,
        categoryFormVersionId: version.id,
        status: ApplicationStatus.DRAFT,
        assignedToId: matchingPaid.assignedOfficerId ?? null,
        organizationNameSnapshot: organization.organizationName,
        taxIdSnapshot: organization.taxId,
        contactNameSnapshot: organization.contactName,
        contactPhoneSnapshot: organization.contactPhone,
        contactEmailSnapshot: organization.contactEmail,
        organizationAddressSnapshot: organization.address,
        businessRegistrationNameSnapshot: organization.businessRegistrationName,
        businessRegistrationAddressSnapshot: organization.businessRegistrationAddress,
        siteName,
        siteAddress: organization.address,
        declarationAccepted: false,
        formData: seeded,
        priorApplicationId,
      },
      include: listInclude,
    });
    await tx.contractRecord.updateMany({
      where: {
        id: matchingPreparedId,
        organizationId: organization.id,
        status: ContractStatus.PREPARED,
        OR: [{ applicationId: null }, { application: { status: ApplicationStatus.REJECTED } }],
      },
      data: { applicationId: createdApp.id },
    });
    return createdApp;
  });
  if (matchingPaid.id) {
    const { linkRenewalResultingApplication } = await import("../platform/renewals");
    await linkRenewalResultingApplication({
      paymentId: matchingPaid.id,
      applicationId: created.id,
      priorApplicationId,
    });
  }
  await ensureOrganizationDocumentAttachments(created.id, organization.id, definition);
  return getApplication(actor, created.id);
}

/** 續約成功後另開一筆草稿，綁定該類別目前正式版本。舊案件的表單版本不變。 */
export async function openRenewalDraft(actor: Actor, contractId: string, categoryId: string, sourceApplicationId: string | null) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以建立續約申請");
  }
  const existing = await prisma.application.findFirst({
    where: { sourceSystem: "renewal", sourceRecordKey: contractId },
  });
  if (existing) return { id: existing.id, applicationNo: existing.applicationNo };
  const { assertServiceUnlocked } = await import("../payments/service");
  await assertServiceUnlocked(actor, "續約已登記。新版申請要先完成方案付款與核帳才能建立");
  const { assertBasicTrainingGate } = await import("../training/basic");
  await assertBasicTrainingGate(actor);
  const [category, organization, source, sourceContract] = await Promise.all([
    prisma.applicationCategory.findUnique({
      where: { id: categoryId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
    prisma.organization.findUnique({ where: { id: actor.organizationId } }),
    sourceApplicationId ? prisma.application.findUnique({ where: { id: sourceApplicationId } }) : Promise.resolve(null),
    prisma.contractRecord.findUnique({ where: { id: contractId }, select: { applicationId: true } }),
  ]);
  const priorApplicationId = source?.id ?? sourceContract?.applicationId ?? null;
  const version = category?.versions[0];
  if (!category || !category.isActive || !version) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到申請類別");
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者資料");
  const definition = parseCategoryDefinition(version.definition);
  const allowed = new Set(definition.fields.map((field) => field.key));
  const copied = Object.fromEntries(Object.entries(asFormData(source?.formData)).filter(([key]) => allowed.has(key)));
  try {
    const created = await prisma.$transaction(async (tx) => {
      const applicationNo = await nextApplicationNo(tx);
      return tx.application.create({
        data: {
          applicationNo,
          organizationId: organization.id,
          createdById: actor.id,
          categoryId: category.id,
          categoryFormVersionId: version.id,
          status: ApplicationStatus.DRAFT,
          organizationNameSnapshot: organization.organizationName,
          taxIdSnapshot: organization.taxId,
          contactNameSnapshot: organization.contactName,
          contactPhoneSnapshot: organization.contactPhone,
          contactEmailSnapshot: organization.contactEmail,
          organizationAddressSnapshot: organization.address,
          businessRegistrationNameSnapshot: organization.businessRegistrationName,
          businessRegistrationAddressSnapshot: organization.businessRegistrationAddress,
          siteName: source?.siteName ?? organization.organizationName,
          siteAddress: source?.siteAddress ?? organization.address,
          applicationDescription: "續約申請，使用目前正式的表單版本。先前的案件維持原版本。",
          declarationAccepted: false,
          formData: formDataFromOrganization(definition, organization, copied),
          sourceSystem: "renewal",
          sourceRecordKey: contractId,
          priorApplicationId,
        },
      });
    });
    const { linkRenewalResultingApplication } = await import("../platform/renewals");
    await linkRenewalResultingApplication({
      applicationId: created.id,
      priorApplicationId,
      contractId,
    });
    return { id: created.id, applicationNo: created.applicationNo };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await prisma.application.findFirst({ where: { sourceSystem: "renewal", sourceRecordKey: contractId } });
      if (again) return { id: again.id, applicationNo: again.applicationNo };
    }
    throw error;
  }
}

export async function deleteDraft(actor: Actor, storage: StorageAdapter, id: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以刪除草稿");
  const app = await prisma.application.findUnique({
    where: { id },
    include: { attachments: { include: { file: true } } },
  });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  if (app.status !== ApplicationStatus.DRAFT) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "只有草稿可以刪除");
  await prisma.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "DELETE_DRAFT",
        entityType: "Application",
        entityId: id,
        requestId: randomUUID(),
        safeChanges: { applicationNo: app.applicationNo },
      },
    });
    // 先鬆綁合約，避免只靠 FK SetNull 時列表／FIFO 短暫看到殘留綁定
    await tx.contractRecord.updateMany({ where: { applicationId: id }, data: { applicationId: null } });
    await tx.applicationEvent.deleteMany({ where: { applicationId: id } });
    await tx.certification.deleteMany({ where: { applicationId: id } });
    await tx.notificationJob.deleteMany({ where: { applicationId: id } });
    await tx.applicationAttachment.deleteMany({ where: { applicationId: id } });
    await tx.applicationSubmission.deleteMany({ where: { applicationId: id } });
    await tx.application.delete({ where: { id } });
    if (app.attachments.length > 0) {
      await tx.fileObject.deleteMany({ where: { id: { in: app.attachments.map((item) => item.fileId) } } });
    }
  });
  for (const item of app.attachments) await storage.delete(item.file.storageKey).catch(() => undefined);
}

export async function updateDraft(actor: Actor, id: string, patch: ApplicationPatch) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id }, include: { categoryFormVersion: true, attachments: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (!canEditApplicationContent(actor, app)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "目前狀態不能修改申請內容");
    if (app.version !== patch.expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const categoryFormVersionId = app.categoryFormVersionId;
    const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
    const formData = patch.formData ?? asFormData(app.formData);
    if (patch.categoryId && patch.categoryId !== app.categoryId) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "申請類別依選方案綁定，不能變更");
    }
    const next = {
      ...contentOf(app),
      ...(patch.organizationName !== undefined ? { organizationName: patch.organizationName } : {}),
      ...(patch.taxId !== undefined ? { taxId: patch.taxId } : {}),
      ...(patch.contactName !== undefined ? { contactName: patch.contactName } : {}),
      ...(patch.contactPhone !== undefined ? { contactPhone: patch.contactPhone } : {}),
      ...(patch.contactEmail !== undefined ? { contactEmail: patch.contactEmail } : {}),
      ...(patch.organizationAddress !== undefined ? { organizationAddress: patch.organizationAddress } : {}),
      ...(patch.businessRegistrationName !== undefined ? { businessRegistrationName: patch.businessRegistrationName } : {}),
      ...(patch.businessRegistrationAddress !== undefined ? { businessRegistrationAddress: patch.businessRegistrationAddress } : {}),
      ...(patch.siteName !== undefined ? { siteName: patch.siteName } : {}),
      ...(patch.siteAddress !== undefined ? { siteAddress: patch.siteAddress } : {}),
      ...(patch.applicationDescription !== undefined ? { applicationDescription: patch.applicationDescription } : {}),
      ...(patch.declarationAccepted !== undefined ? { declarationAccepted: patch.declarationAccepted } : {}),
      formData,
    };
    const stored = contentOf(app);
    const contentChanged = JSON.stringify({
      organizationName: stored.organizationName,
      taxId: stored.taxId,
      contactName: stored.contactName,
      contactPhone: stored.contactPhone,
      contactEmail: stored.contactEmail,
      organizationAddress: stored.organizationAddress,
      businessRegistrationName: stored.businessRegistrationName,
      businessRegistrationAddress: stored.businessRegistrationAddress,
      siteName: stored.siteName,
      siteAddress: stored.siteAddress,
      applicationDescription: stored.applicationDescription,
      formData: stored.formData,
    }) !== JSON.stringify({
      organizationName: next.organizationName,
      taxId: next.taxId,
      contactName: next.contactName,
      contactPhone: next.contactPhone,
      contactEmail: next.contactEmail,
      organizationAddress: next.organizationAddress,
      businessRegistrationName: next.businessRegistrationName,
      businessRegistrationAddress: next.businessRegistrationAddress,
      siteName: next.siteName,
      siteAddress: next.siteAddress,
      applicationDescription: next.applicationDescription,
      formData: next.formData,
    });
    if (contentChanged) {
      next.declarationAccepted = false;
    }
    const issues = validateDraft(next, definition);
    if (issues.length) fieldFailure(issues);
    const updated = await tx.application.updateMany({
      where: { id, version: patch.expectedVersion },
      data: {
        categoryId: app.categoryId,
        categoryFormVersionId,
        organizationNameSnapshot: next.organizationName,
        taxIdSnapshot: next.taxId,
        contactNameSnapshot: next.contactName,
        contactPhoneSnapshot: next.contactPhone,
        contactEmailSnapshot: next.contactEmail,
        organizationAddressSnapshot: next.organizationAddress,
        businessRegistrationNameSnapshot: next.businessRegistrationName,
        businessRegistrationAddressSnapshot: next.businessRegistrationAddress,
        siteName: next.siteName,
        siteAddress: next.siteAddress,
        applicationDescription: next.applicationDescription,
        declarationAccepted: next.declarationAccepted,
        formData: next.formData,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    return { version: app.version + 1, updatedAt: new Date().toISOString() };
  });
}

async function writeSubmission(env: Env, actor: Actor, id: string, action: typeof ApplicationAction.SUBMIT | typeof ApplicationAction.RESUBMIT, expectedVersion: number, requestId: string) {
  if (action === ApplicationAction.SUBMIT) {
    const { assertServiceUnlocked } = await import("../payments/service");
    await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能送出驗證申請");
    if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以送出驗證申請");
    const { assertBasicTrainingGate } = await import("../training/basic");
    await assertBasicTrainingGate(actor);
  }
  const requestHash = await sha256Hex(JSON.stringify({ action, expectedVersion, id }));
  const templates = await loadMailTemplates().catch(() => undefined);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId } } });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "相同 requestId 的內容不一致");
      return { replay: true as const, jobId: null, email: null };
    }
    const app = await tx.application.findUnique({
      where: { id },
      include: { categoryFormVersion: true, attachments: { where: { removedAt: null } }, createdBy: true },
    });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    const transition = resolveTransition({
      action,
      status: app.status,
      resumeStatus: app.resumeStatus,
      role: actor.role,
      isAssignee: app.assignedToId === actor.id,
      isSiteReviewer: app.siteReviewerId === actor.id,
      hasAssignee: Boolean(app.assignedToId),
    });
    if (!transition.ok) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, transition.message);
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
    if (app.categoryFormVersion.configurationStatus !== ConfigurationStatus.CONFIRMED && !env.DEMO_MODE) {
      throw new ApiError(409, ErrorCodes.CATEGORY_NOT_CONFIRMED, "此類別仍是示範或未確認設定，正式環境不能送件");
    }
    const content = contentOf(app);
    const issues = validateSubmit(content, definition, app.attachments.filter((item) => !item.capturedOnSite).map((item) => item.requirementKey));
    if (issues.length) fieldFailure(issues);
    // 首次送件自動分派「初審」承辦（不含管理員）；沒有可派則維持未派案。
    let nextAssigneeId = app.assignedToId;
    let assigneeName: string | null = null;
    if (action === ApplicationAction.SUBMIT || !app.assignedToId) {
      const assignee = await pickLeastLoadedByReviewFeature(tx, "applications.initial_review");
      if (assignee) {
        nextAssigneeId = assignee.id;
        assigneeName = assignee.displayName;
      } else if (action === ApplicationAction.SUBMIT) {
        nextAssigneeId = null;
      }
    }
    const revision = (await tx.applicationSubmission.count({ where: { applicationId: id } })) + 1;
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion, status: app.status },
      data: {
        status: transition.toStatus,
        resumeStatus: transition.nextResumeStatus,
        assignedToId: nextAssigneeId,
        version: { increment: 1 },
        submittedAt: app.submittedAt ?? new Date(),
      },
    });
    if (changed.count !== 1) {
      const raced = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId } } });
      if (raced?.requestHash === requestHash) return { replay: true as const, jobId: null, email: null };
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    }
    const submission = await tx.applicationSubmission.create({
      data: {
        applicationId: id,
        revision,
        submittedById: actor.id,
        submittedAt: new Date(),
        formVersionId: app.categoryFormVersionId,
        payloadSnapshot: snapshotPayload(content, app.categoryFormVersionId) as Prisma.InputJsonValue,
        attachmentIdsSnapshot: app.attachments.map((item) => item.id),
      },
    });
    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        submissionId: submission.id,
        actorId: actor.id,
        action,
        fromStatus: app.status,
        toStatus: transition.toStatus,
        requestId,
        requestHash,
      },
    });
    const notice = customerNotice({
      action,
      applicationNo: app.applicationNo,
      toStatus: transition.toStatus,
      publicComment: null,
      templates,
    });
    const job = await tx.notificationJob.create({
      data: {
        dedupeKey: `submission:${id}:${revision}`,
        type: notice.type,
        subject: notice.subject,
        body: notice.body,
        recipientUserId: actor.id,
        recipientEmail: actor.email,
        applicationId: id,
        status: "PENDING",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action,
        entityType: "Application",
        entityId: id,
        requestId,
        safeChanges: {
          fromStatus: app.status,
          toStatus: transition.toStatus,
          revision,
          assignedToId: nextAssigneeId,
          assignedToName: assigneeName ?? undefined,
          autoAssigned: Boolean(assigneeName),
        },
      },
    });
    return { replay: false as const, jobId: job.id, email: actor.email };
  });
  if (result.jobId) await deliverNotification(env, result.jobId, `案件已更新，請登入查看。`);
  if (actor.organizationId) {
    await persistContractApplicationLinks(actor.organizationId).catch(() => undefined);
  }
  return getApplication(actor, id);
}

export function submitApplication(env: Env, actor: Actor, id: string, expectedVersion: number, requestId: string) {
  return writeSubmission(env, actor, id, ApplicationAction.SUBMIT, expectedVersion, requestId);
}

export function resubmitApplication(env: Env, actor: Actor, id: string, expectedVersion: number, requestId: string) {
  return writeSubmission(env, actor, id, ApplicationAction.RESUBMIT, expectedVersion, requestId);
}

export async function listEvents(actor: Actor, id: string) {
  const app = await prisma.application.findUnique({ where: { id } });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const events = await prisma.applicationEvent.findMany({
    where: { applicationId: id },
    include: { actor: true },
    orderBy: { createdAt: "asc" },
  });
  const showInternal = actor.role !== UserRole.APPLICANT;
  return events.map((event) => ({
    id: event.id,
    action: event.action,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    publicComment: event.publicComment,
    internalNote: showInternal ? event.internalNote : null,
    actorId: event.actorId,
    actorName: event.actor.displayName,
    createdAt: event.createdAt.toISOString(),
  }));
}

export async function listSubmissions(actor: Actor, id: string) {
  const app = await prisma.application.findUnique({ where: { id } });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const rows = await prisma.applicationSubmission.findMany({ where: { applicationId: id }, orderBy: { revision: "asc" } });
  return rows.map((row) => ({
    id: row.id,
    revision: row.revision,
    submittedAt: row.submittedAt.toISOString(),
    formVersionId: row.formVersionId,
    payloadSnapshot: row.payloadSnapshot as Record<string, unknown>,
    attachmentIdsSnapshot: Array.isArray(row.attachmentIdsSnapshot) ? row.attachmentIdsSnapshot.map(String) : [],
  }));
}

export async function assignApplication(env: Env, actor: Actor, id: string, assignedToId: string, expectedVersion: number, requestId: string) {
  if (actor.role !== UserRole.ADMIN) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有管理員可以派案");
  const requestHash = await sha256Hex(JSON.stringify({ action: "ASSIGN", assignedToId, expectedVersion }));
  const templates = await loadMailTemplates().catch(() => undefined);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId } } });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "相同 requestId 的內容不一致");
      return { jobId: null as string | null };
    }
    const assignee = await tx.user.findUnique({
      where: { id: assignedToId },
      include: {
        features: {
          where: {
            enabled: true,
            featureKey: { in: ["applications.initial_review", "applications.review"] },
          },
          take: 1,
        },
      },
    });
    if (!assignee || !assignee.isActive || assignee.role !== UserRole.CASE_OFFICER || assignee.features.length === 0) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "初審承辦須為有「初審」權限的啟用中承辦人");
    }
    const app = await tx.application.findUnique({ where: { id }, include: { createdBy: true } });
    if (!app) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (app.status === ApplicationStatus.DRAFT) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "草稿尚未送件，不能派案");
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion },
      data: { assignedToId, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const publicComment = `已指派承辦：${assignee.displayName}`;
    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        actorId: actor.id,
        action: ApplicationAction.ASSIGN,
        fromStatus: app.status,
        toStatus: app.status,
        publicComment,
        requestId,
        requestHash,
      },
    });
    const notice = customerNotice({
      action: ApplicationAction.ASSIGN,
      applicationNo: app.applicationNo,
      toStatus: app.status,
      publicComment,
      templates,
    });
    const job = await tx.notificationJob.create({
      data: {
        dedupeKey: `ASSIGN:${id}:${requestId}`,
        type: notice.type,
        subject: notice.subject,
        body: notice.body,
        recipientUserId: app.createdById,
        recipientEmail: app.createdBy.email,
        applicationId: id,
        status: "PENDING",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "ASSIGN",
        entityType: "Application",
        entityId: id,
        requestId,
        safeChanges: { assignedToId },
      },
    });
    return { jobId: job.id };
  });
  if (result.jobId) await deliverNotification(env, result.jobId);
  return getApplication(actor, id);
}

export async function saveFieldReviews(actor: Actor, id: string, expectedVersion: number, fieldReviews: FieldReview[]) {
  await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id }, include: { categoryFormVersion: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    const canMark = actor.role === UserRole.ADMIN
      || app.assignedToId === actor.id
      || app.siteReviewerId === actor.id;
    if (!canMark) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有指派承辦、複審人員或管理員可以寫審查意見");
    if (app.status !== ApplicationStatus.INITIAL_REVIEW && app.status !== ApplicationStatus.SECOND_REVIEW && app.status !== ApplicationStatus.FINAL_REVIEW) {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "目前階段不能勾選補件");
    }
    if (app.status === ApplicationStatus.FINAL_REVIEW) {
      const keys = await enabledFeatureKeys(actor.id, actor.role);
      if (actor.role !== UserRole.ADMIN && !keys.includes("applications.decide")) {
        throw new ApiError(403, ErrorCodes.FORBIDDEN, "待核定階段需要「核定與發證」權限");
      }
    }
    const checked = checkFieldReviews(ApplicationAction.PASS_INITIAL, reviewTargets(parseCategoryDefinition(app.categoryFormVersion.definition)), fieldReviews);
    if (!checked.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, checked.message);
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion },
      data: { fieldReviews: fieldReviews as Prisma.InputJsonValue, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
  });
  return getApplication(actor, id);
}

export async function reviewApplication(
  env: Env,
  actor: Actor,
  id: string,
  input: {
    action: string;
    expectedVersion: number;
    requestId: string;
    publicComment?: string;
    internalNote?: string;
    fieldReviews?: FieldReview[];
    siteReviewerId?: string;
    siteReviewDate?: string;
    siteReviewSlot?: SiteReviewSlot;
  },
) {
  const action = input.action as ApplicationAction;
  const requestHash = await sha256Hex(JSON.stringify(input));
  const templates = await loadMailTemplates().catch(() => undefined);
  if (action === ApplicationAction.PASS_SECOND || action === ApplicationAction.APPROVE) {
    const pending = await prisma.application.findUnique({ where: { id }, select: { organizationId: true } });
    if (pending) await persistContractApplicationLinks(pending.organizationId).catch(() => undefined);
  }
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId: input.requestId } } });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "相同 requestId 的內容不一致");
      return { jobId: null as string | null };
    }
    const app = await tx.application.findUnique({ where: { id }, include: { createdBy: true, categoryFormVersion: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    // 管理員可介入任何動作；承辦依初審／複審權限分開。
    if (actor.role !== UserRole.ADMIN) {
      const keys = await enabledFeatureKeys(actor.id, actor.role);
      const needInitial =
        action === ApplicationAction.START_REVIEW
        || action === ApplicationAction.PASS_INITIAL
        || (action === ApplicationAction.REQUEST_SUPPLEMENT && app.status === ApplicationStatus.INITIAL_REVIEW);
      const needSite =
        action === ApplicationAction.PASS_SECOND
        || (action === ApplicationAction.REQUEST_SUPPLEMENT && app.status === ApplicationStatus.SECOND_REVIEW);
      const needDecide = action === ApplicationAction.APPROVE || action === ApplicationAction.REJECT;
      if (needInitial && !hasInitialReviewFeature(keys)) {
        throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有初審權限");
      }
      if (needSite && !hasSiteReviewFeature(keys)) {
        throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有複審權限");
      }
      if (needDecide && !keys.includes("applications.decide")) {
        throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有核定權限");
      }
    }
    const reviews = input.fieldReviews ?? presentFieldReviews(app.fieldReviews, true);
    const checked = checkFieldReviews(action, reviewTargets(parseCategoryDefinition(app.categoryFormVersion.definition)), reviews);
    if (!checked.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, checked.message);
    const publicComment = checked.publicComment ?? input.publicComment;
    const transition = resolveTransition({
      action,
      status: app.status,
      resumeStatus: app.resumeStatus,
      role: actor.role,
      isAssignee: app.assignedToId === actor.id,
      isSiteReviewer: app.siteReviewerId === actor.id,
      hasAssignee: Boolean(app.assignedToId),
    });
    if (!transition.ok) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, transition.message);
    const requirement = commentRequirement(action);
    if (requirement === "public" && !publicComment?.trim()) fieldFailure([{ path: "publicComment", message: "請填寫公開意見" }]);
    const hasInternal = Boolean(input.internalNote?.trim() || reviews.some((item) => item.internalNote.trim()));
    if (requirement === "review" && !publicComment?.trim() && !hasInternal) {
      fieldFailure([{ path: "publicComment", message: "請填寫審查意見" }]);
    }
    if (action === ApplicationAction.PASS_SECOND || (action === ApplicationAction.REQUEST_SUPPLEMENT && app.status === ApplicationStatus.SECOND_REVIEW)) {
      const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
      const formData = contentOf(app).formData;
      // 與畫面一致：只要求「目前可見」的送件附件通過＋簽名；條件隱藏項（如飲品／點心）不擋。
      const checkable = definition.attachmentRequirements.filter(
        (item) => item.group !== "checklist" && attachmentIsVisible(item, formData),
      );
      const checks = parseSiteChecks(app.siteChecks);
      if (action === ApplicationAction.PASS_SECOND) {
        const missing = checkable.filter((item) => {
          const check = checks.find((row) => row.key === item.key);
          return !check || check.result !== "pass" || !siteCheckAcknowledged(check);
        });
        if (missing.length > 0) {
          throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "複審通過前，每項附件都要標通過，並請業者簽名表示已告知");
        }
      }
      // 複審補件才強制 siteChecks；初審／待核定補件改依 fieldReviews.needsSupplement。
      if (action === ApplicationAction.REQUEST_SUPPLEMENT) {
        const failed = checks.filter((row) => row.result === "fail");
        if (failed.length === 0) {
          throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先把沒通過的附件標出來");
        }
        if (failed.some((row) => !siteCheckAcknowledged(row))) {
          throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "沒通過的項目都要請業者簽名，表示已告知結果");
        }
      }
    }
    let nextSiteReviewerId = app.siteReviewerId;
    let nextSiteReviewScheduledAt = app.siteReviewScheduledAt;
    let assignmentNote: string | null = null;
    if (action === ApplicationAction.PASS_INITIAL) {
      if (!input.siteReviewDate) fieldFailure([{ path: "siteReviewDate", message: "請選擇複審日期" }]);
      if (!input.siteReviewSlot) fieldFailure([{ path: "siteReviewSlot", message: "請選擇上午或下午" }]);
      let scheduledIso: string;
      try {
        scheduledIso = siteReviewAtFromDateSlot(input.siteReviewDate!, input.siteReviewSlot!);
      } catch (error) {
        fieldFailure([{ path: "siteReviewDate", message: error instanceof Error ? error.message : "複審時間格式不正確" }]);
        throw new Error("unreachable");
      }
      let reviewerId = input.siteReviewerId ?? null;
      let reviewerName: string | null = null;
      if (reviewerId) {
        const reviewer = await tx.user.findUnique({
          where: { id: reviewerId },
          include: {
            features: {
              where: {
                enabled: true,
                featureKey: { in: ["applications.site_review", "applications.review"] },
              },
              take: 1,
            },
          },
        });
        if (!reviewer || !reviewer.isActive || reviewer.role !== UserRole.CASE_OFFICER || reviewer.features.length === 0) {
          fieldFailure([{ path: "siteReviewerId", message: "複審人員須為有「複審」權限的承辦人" }]);
          throw new Error("unreachable");
        }
        reviewerName = reviewer.displayName;
      } else {
        const picked = await pickLeastLoadedByReviewFeature(tx, "applications.site_review");
        if (!picked) {
          fieldFailure([{ path: "siteReviewerId", message: "目前沒有可分派的複審承辦，請先在權限管理開通「複審」" }]);
          throw new Error("unreachable");
        }
        reviewerId = picked.id;
        reviewerName = picked.displayName;
      }
      nextSiteReviewerId = reviewerId;
      nextSiteReviewScheduledAt = new Date(scheduledIso);
      const slotLabel = input.siteReviewSlot === "MORNING" ? "上午" : "下午";
      assignmentNote = `已分派複審：${reviewerName}（預約 ${input.siteReviewDate} ${slotLabel}）`;
    }
    // 初審通過後清掉補件旗標，避免複審頁誤顯示「業者已補件送回」。
    const reviewsToStore = action === ApplicationAction.PASS_INITIAL
      ? reviews.map((row) => (row.needsSupplement ? { ...row, needsSupplement: false } : row))
      : reviews;
    const visibleComment = [publicComment?.trim(), assignmentNote].filter(Boolean).join("\n");
    const changed = await tx.application.updateMany({
      where: { id, version: input.expectedVersion, status: app.status },
      data: {
        status: transition.toStatus,
        resumeStatus: transition.nextResumeStatus,
        fieldReviews: reviewsToStore as Prisma.InputJsonValue,
        siteReviewerId: nextSiteReviewerId,
        siteReviewScheduledAt: nextSiteReviewScheduledAt,
        version: { increment: 1 },
        decidedAt: transition.toStatus === ApplicationStatus.APPROVED || transition.toStatus === ApplicationStatus.REJECTED ? new Date() : app.decidedAt,
        ...(action === ApplicationAction.REQUEST_SUPPLEMENT ? { declarationAccepted: false } : {}),
      },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    if (action === ApplicationAction.PASS_SECOND) {
      const { applyContractStartAfterSecondReview } = await import("../platform/contracts");
      const linked = await tx.contractRecord.findFirst({
        where: {
          organizationId: app.organizationId,
          status: { in: [ContractStatus.PREPARED, ContractStatus.ISSUED] },
          applicationId: id,
        },
        select: { paymentId: true },
        orderBy: { createdAt: "asc" },
      });
      await applyContractStartAfterSecondReview(tx, {
        actorId: actor.id,
        applicationId: id,
        organizationId: app.organizationId,
        paymentId: linked?.paymentId ?? null,
        priorApplicationId: app.priorApplicationId,
        sourceSystem: app.sourceSystem,
        sourceRecordKey: app.sourceRecordKey,
      });
    }
    if (transition.toStatus === ApplicationStatus.APPROVED) {
      const { promotePreparedContractOnApproval } = await import("../platform/contracts");
      const linked = await tx.contractRecord.findFirst({
        where: {
          organizationId: app.organizationId,
          status: ContractStatus.PREPARED,
          applicationId: id,
        },
        select: { paymentId: true },
        orderBy: { createdAt: "asc" },
      });
      await promotePreparedContractOnApproval(tx, {
        actorId: actor.id,
        applicationId: id,
        organizationId: app.organizationId,
        paymentId: linked?.paymentId ?? null,
      });
    }
    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        actorId: actor.id,
        action,
        fromStatus: app.status,
        toStatus: transition.toStatus,
        publicComment: visibleComment || null,
        internalNote: input.internalNote?.trim() || null,
        requestId: input.requestId,
        requestHash,
      },
    });
    let jobId: string | null = null;
    const notice = customerNotice({
      action,
      applicationNo: app.applicationNo,
      toStatus: transition.toStatus,
      publicComment: visibleComment || null,
      templates,
    });
    const job = await tx.notificationJob.create({
      data: {
        dedupeKey: `${action}:${id}:${input.requestId}`,
        type: notice.type,
        subject: notice.subject,
        body: notice.body,
        recipientUserId: app.createdById,
        recipientEmail: app.createdBy.email,
        applicationId: id,
        status: "PENDING",
      },
    });
    jobId = job.id;
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action,
        entityType: "Application",
        entityId: id,
        requestId: input.requestId,
        safeChanges: {
          fromStatus: app.status,
          toStatus: transition.toStatus,
          siteReviewerId: nextSiteReviewerId,
          siteReviewScheduledAt: nextSiteReviewScheduledAt?.toISOString() ?? null,
        },
      },
    });
    return { jobId };
  });
  if (result.jobId) await deliverNotification(env, result.jobId, "請登入系統查看案件，信件失敗不影響審核結果。");
  return getApplication(actor, id);
}

/** 複審中可調整預約時間；複審人員或管理員。 */
export async function updateSiteReviewSchedule(
  actor: Actor,
  id: string,
  expectedVersion: number,
  siteReviewDate: string,
  siteReviewSlot: SiteReviewSlot,
) {
  let scheduledAt: Date;
  try {
    scheduledAt = new Date(siteReviewAtFromDateSlot(siteReviewDate, siteReviewSlot));
  } catch (error) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, error instanceof Error ? error.message : "複審時間格式不正確");
  }
  await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (app.status !== ApplicationStatus.SECOND_REVIEW) {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "只有複審中可以調整複審時間");
    }
    if (actor.role !== UserRole.ADMIN && app.siteReviewerId !== actor.id) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有指定的複審人員或管理員可以調整複審時間");
    }
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion, status: ApplicationStatus.SECOND_REVIEW },
      data: { siteReviewScheduledAt: scheduledAt, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SITE_REVIEW_SCHEDULE_UPDATE",
        entityType: "Application",
        entityId: id,
        requestId: randomUUID(),
        safeChanges: {
          siteReviewScheduledAt: scheduledAt.toISOString(),
          siteReviewDate,
          siteReviewSlot,
        },
      },
    });
  });
  return getApplication(actor, id);
}

/** 現場複審人選：僅啟用中、有「複審」權限的承辦人（舊 review 鍵亦算）。初審畫面已改自動分派，此 API 供內部／相容查詢。 */
export async function listStaffOptions() {
  return prisma.user.findMany({
    where: {
      isActive: true,
      role: UserRole.CASE_OFFICER,
      OR: [
        { features: { some: { featureKey: "applications.site_review", enabled: true } } },
        { features: { some: { featureKey: "applications.review", enabled: true } } },
      ],
    },
    select: { id: true, displayName: true, role: true },
    orderBy: { displayName: "asc" },
  });
}

export async function saveSiteCheck(
  actor: Actor,
  id: string,
  expectedVersion: number,
  requirementKey: string,
  result: "pass" | "fail",
  acknowledgerName: string,
  signatureDataUrl: string,
) {
  await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id }, include: { categoryFormVersion: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "目前不是現場複審");
    if (actor.role !== UserRole.ADMIN && app.siteReviewerId !== actor.id) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有指定的複審人員或管理員可以登錄現場結果");
    const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
    const requirement = definition.attachmentRequirements.find((item) => item.key === requirementKey);
    if (!requirement || requirement.group === "checklist") throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這個項目不能標通過或沒通過");
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const name = acknowledgerName.trim();
    if (!name) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請填業者簽名姓名");
    if (!signatureDataUrl.startsWith("data:image/png;base64,")) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請業者完成手寫簽名");
    }
    // 保留 DB 既有列，避免 zod 重解析時因單筆簽名異常把其他項的通過／未通過清掉。
    const previous = Array.isArray(app.siteChecks) ? (app.siteChecks as Array<Record<string, unknown>>) : [];
    const checks = previous.filter((item) => item && item.key !== requirementKey);
    checks.push({
      key: requirementKey,
      result,
      acknowledgerName: name,
      acknowledgedAt: new Date().toISOString(),
      signatureDataUrl,
    });
    // 補件重看：重新標通過後清掉該附件的 needsSupplement，讓複審清單收斂。
    let nextReviews = presentFieldReviews(app.fieldReviews, true);
    if (result === "pass") {
      const reviewKey = `attachment:${requirementKey}`;
      nextReviews = nextReviews.map((row) => (
        row.key === reviewKey ? { ...row, needsSupplement: false } : row
      ));
    }
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion, status: ApplicationStatus.SECOND_REVIEW },
      data: {
        siteChecks: checks as Prisma.InputJsonValue,
        fieldReviews: nextReviews as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
  });
  return getApplication(actor, id);
}

/** 業者／承辦於驗證歷程同頁預覽或下載用的申請表／查核摘要 PDF。 */
export async function applicationDocument(
  actor: Actor,
  repoRoot: string,
  id: string,
  kind: "application" | "site-review" = "application",
) {
  const detail = await getApplication(actor, id);
  if (kind === "site-review") {
    if (detail.status !== ApplicationStatus.APPROVED && !detail.certificateNo) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "查核通過後才可下載查核結果");
    }
    const labelsByKey = new Map(
      detail.definition.attachmentRequirements.map((requirement) => [requirement.key, requirement.label] as const),
    );
    const rows = (detail.siteChecks ?? []).map((check) => ({
      label: labelsByKey.get(check.key) ?? check.key,
      result: check.result === "pass" ? "通過" : "沒通過",
      signer: check.acknowledgerName?.trim() ?? "",
    }));
    const { renderSiteReviewSummaryPdf } = await import("./application-pdf");
    const bytes = await renderSiteReviewSummaryPdf(repoRoot, {
      applicationNo: detail.applicationNo,
      categoryName: detail.categoryName,
      rows,
    });
    return { bytes, name: `${detail.applicationNo}-查核結果.pdf` };
  }

  if (detail.status === ApplicationStatus.DRAFT) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "草稿尚未送件，無法下載申請表");
  }
  const definition = detail.definition;
  const formData = detail.formData ?? {};
  const rows: Array<{ label: string; value: string }> = [
    { label: "單位名稱（中文）", value: detail.organizationName ?? "" },
    { label: "統一編號", value: detail.taxId ?? "" },
    { label: "負責人", value: detail.contactName ?? "" },
    { label: "單位電話", value: detail.contactPhone ?? "" },
    { label: "Email", value: detail.contactEmail ?? "" },
    { label: "單位地址（中文）", value: detail.organizationAddress ?? "" },
    { label: "營業登記名稱", value: detail.businessRegistrationName ?? "" },
    { label: "營業登記地址", value: detail.businessRegistrationAddress ?? "" },
    { label: "場域名稱", value: detail.siteName ?? "" },
    { label: "場域地址", value: detail.siteAddress ?? "" },
    { label: "申請說明", value: detail.applicationDescription ?? "" },
  ];
  for (const field of definition.fields) {
    const raw = formData[field.key];
    if (raw == null || raw === "") continue;
    const value = Array.isArray(raw) ? raw.map(String).join("、") : typeof raw === "boolean" ? (raw ? "是" : "否") : String(raw);
    rows.push({ label: field.label, value });
  }
  const { renderApplicationSummaryPdf } = await import("./application-pdf");
  const bytes = await renderApplicationSummaryPdf(repoRoot, {
    applicationNo: detail.applicationNo,
    categoryName: detail.categoryName,
    statusLabel: applicationStatusLabels[detail.status]?.label ?? detail.status,
    rows,
  });
  return { bytes, name: `${detail.applicationNo}-申請表.pdf` };
}

export type { Actor };
