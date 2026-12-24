import {
  CASE_DESK_READ_FEATURES,
  ErrorCodes,
  contractChecksForCategory,
  detectFileSignature,
  pdfLooksOpenable,
  extensionForMime,
  hasAnyContractCheck,
  productVerificationIssues,
  isInTaipeiMonth,
  paymentNoticeDedupeKey,
  paymentAccountingReadyToNotify,
  paymentPipelineUnlocked,
  paymentPipelineUnlockInput,
  paymentStaysInAccountingQueue,
  paymentAccountingNoticeSchema,
  issueTrainingPaymentSchema,
  normalizeCategoryStaffMap,
  paymentActionSchema,
  isLaterPaymentDueOn,
  paymentAwaitsReceipt,
  paymentDueAt,
  paymentDueAtOnDate,
  paymentExtendDueSchema,
  receiptReturnDueAt,
  paymentRecordWriteSchema,
  paymentReviewSchema,
  taipeiDateString,
  taipeiYear,
  formatApplicationNo,
  planIsVisibleToUser,
  redactCatalogPriceText,
  remittanceSlipNo,
  type CategoryStaffProfile,
  type PaymentApplicantSnapshot,
  type PaymentDecision,
  type PlanKindValue,
  paymentApplicantSnapshotSchema,
  identitySkipsPayment,
  initialWizardPaymentAmount,
  isPlanWizardPresetCardId,
  normalizePlanWizardConfig,
  pickWizardServicePlan,
  planWizardCardNeedsKitchenStaff,
  planWizardCardNeedsLodgingStaff,
  planWizardIdentityLabel,
  planWizardSummaryLabel,
  selectPlanSchema,
  selectPlansSchema,
  selectPlanWizardSchema,
  verificationChecksFromWizard,
  buildRequiredExamRoster,
  servicePlanUpdateSchema,
  servicePlanWriteSchema,
  sha256Hex,
  taipeiMonthTitle,
  validateCategoryStaffForCode,
  type PaymentDesk,
  type PaymentItem,
  type PaymentRecordWrite,
  type PaymentStatusValue,
  type ServicePlanItem,
  type ServicePlanUpdate,
  type ServicePlanWrite,
  type VerificationCategoryCode,
} from "@mf/contracts";
import { Prisma, prisma } from "@mf/db/server";
import { PlanKind, UserRole } from "@mf/db/enums";
import { listWizardCategories } from "./wizard-categories";
export {
  createWizardCategory,
  deleteWizardCategory,
  ensurePlanWizardCategories,
  listWizardCategories,
  updateWizardCategory,
} from "./wizard-categories";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { getEnv, type Env } from "../../config/env";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { assertAnyFeature, assertFeature } from "../platform/access";
import { ecpaySettings } from "./ecpay-config";
import { ecpayBody, ecpayCheckMac } from "./ecpay-mac";

type PlanRow = {
  id: string;
  name: string;
  amount: number;
  description: string;
  paymentUrl: string;
  isActive: boolean;
  kind: PlanKindValue;
  categoryCode: string | null;
  wizardCardId?: string | null;
  sizeMatch?: string | null;
  wizardConfig?: unknown;
  version: number;
  updatedAt: Date;
  images?: Array<{ id: string; fileId: string; caption: string; sortOrder: number }>;
  viewers?: Array<{
    userId: string;
    user: { id: string; displayName: string; email: string; organization: { organizationName: string } | null };
  }>;
};

function planImageView(row: { id: string; fileId: string; caption: string; sortOrder: number }) {
  return {
    id: row.id,
    fileId: row.fileId,
    caption: row.caption,
    sortOrder: row.sortOrder,
    imageUrl: `/api/v1/media/${row.fileId}`,
  };
}

function planItem(row: PlanRow): ServicePlanItem {
  const viewers = (row.viewers ?? []).map((item) => ({
    userId: item.userId,
    displayName: item.user.displayName,
    email: item.user.email,
    organizationName: item.user.organization?.organizationName ?? null,
  }));
  const visibleUserIds = viewers.map((item) => item.userId);
  return {
    id: row.id,
    name: row.name,
    amount: row.amount,
    description: row.description,
    paymentUrl: row.paymentUrl,
    isActive: row.isActive,
    kind: row.kind,
    categoryCode: (row.categoryCode as VerificationCategoryCode | null) ?? null,
    wizardCardId: row.wizardCardId ?? null,
    sizeMatch: row.sizeMatch ?? null,
    wizardConfig: normalizePlanWizardConfig(row.wizardConfig),
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    images: (row.images ?? []).map(planImageView),
    visibleUserIds,
    viewers,
    visibilityLabel: visibleUserIds.length === 0 ? "全體會員" : `已發送 ${visibleUserIds.length} 人`,
  };
}

type PaymentRow = {
  id: string;
  organizationId: string;
  organizationName: string;
  planId: string;
  planName: string;
  amount: number;
  status: PaymentStatusValue;
  kind: PlanKindValue;
  paymentMethod: string;
  paidAt: Date | null;
  quoteConfirmedAt?: Date | null;
  accountingConfirmedAt?: Date | null;
  merchantTradeNo?: string | null;
  dueAt?: Date | null;
  receiptFileId?: string | null;
  receipt?: { originalName: string } | null;
  voidedAt?: Date | null;
  voidReason?: string;
  note: string;
  applicantSnapshot?: unknown;
  remittanceSnapshot?: unknown;
  assignedOfficerId?: string | null;
  assignedOfficer?: { id: string; displayName: string } | null;
  createdAt: Date;
  caseNo?: string | null;
};

const paymentInclude = {
  receipt: { select: { originalName: true } },
  assignedOfficer: { select: { id: true, displayName: true } },
} as const;

function presentApplicantSnapshot(value: unknown): PaymentApplicantSnapshot | null {
  if (value == null) return null;
  const parsed = paymentApplicantSnapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function paymentItem(
  row: PaymentRow,
  opts?: {
    contractPrepared?: boolean;
    linkedApplicationId?: string | null;
    linkedApplicationStatus?: string | null;
    contractStatus?: string | null;
    noticeStatus?: PaymentItem["noticeStatus"];
    noticeRequired?: boolean;
    noticeBody?: string | null;
  },
): PaymentItem {
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    planId: row.planId,
    planName: row.planName,
    amount: row.amount,
    status: row.status,
    kind: row.kind,
    paymentMethod: row.paymentMethod,
    paidAt: row.paidAt?.toISOString() ?? null,
    quoteConfirmedAt: row.quoteConfirmedAt?.toISOString() ?? null,
    accountingConfirmedAt: row.accountingConfirmedAt?.toISOString() ?? null,
    note: row.note,
    slipNo: row.merchantTradeNo ?? null,
    dueAt: row.dueAt?.toISOString() ?? null,
    receiptUploaded: Boolean(row.receiptFileId),
    receiptName: row.receipt?.originalName ?? null,
    voidedAt: row.voidedAt?.toISOString() ?? null,
    voidReason: row.voidReason ?? "",
    createdAt: row.createdAt.toISOString(),
    applicantSnapshot: presentApplicantSnapshot(row.applicantSnapshot),
    remittance: presentRemittanceSnapshot(row.remittanceSnapshot),
    assignedOfficerId: row.assignedOfficerId ?? row.assignedOfficer?.id ?? null,
    assignedOfficerName: row.assignedOfficer?.displayName ?? null,
    contractPrepared: Boolean(opts?.contractPrepared),
    linkedApplicationId: opts?.linkedApplicationId ?? null,
    caseNo: row.caseNo ?? null,
    contractStatus: opts?.contractStatus ?? null,
    pipelineUnlocked: paymentPipelineUnlocked(paymentPipelineUnlockInput({
      status: row.status,
      contractStatus: opts?.contractStatus ?? null,
      noticeStatus: opts?.noticeStatus ?? null,
      noticeRequired: opts?.noticeRequired === true,
    }, opts?.contractStatus ?? null, opts?.linkedApplicationStatus ?? null)),
    noticeStatus: opts?.noticeStatus ?? null,
    noticeRequired: opts?.noticeRequired === true,
    noticeBody: opts?.noticeBody ?? null,
  };
}

type PaymentContractLink = {
  preparedIds: Set<string>;
  linkedAppByPayment: Map<string, string>;
  linkedAppStatusByPayment: Map<string, string>;
  statusByPayment: Map<string, string>;
  noticeByPayment: Map<string, NonNullable<PaymentItem["noticeStatus"]>>;
  noticeBodyByPayment: Map<string, string>;
  noticeRequiredIds: Set<string>;
};

async function paymentContractLinks(organizationId?: string | null): Promise<PaymentContractLink> {
  const rows = await prisma.contractRecord.findMany({
    where: {
      status: { not: "VOID" },
      paymentId: { not: null },
      ...(organizationId ? { organizationId } : {}),
    },
    select: { paymentId: true, status: true, applicationId: true },
  });
  const preparedIds = new Set<string>();
  const linkedAppByPayment = new Map<string, string>();
  const statusByPayment = new Map<string, string>();
  for (const row of rows) {
    if (!row.paymentId) continue;
    preparedIds.add(row.paymentId);
    if (!statusByPayment.has(row.paymentId)) statusByPayment.set(row.paymentId, row.status);
    if (row.applicationId && !linkedAppByPayment.has(row.paymentId)) {
      linkedAppByPayment.set(row.paymentId, row.applicationId);
    }
  }
  const linkedAppStatusByPayment = new Map<string, string>();
  const linkedAppIds = [...new Set(linkedAppByPayment.values())];
  if (linkedAppIds.length) {
    const apps = await prisma.application.findMany({
      where: { id: { in: linkedAppIds } },
      select: { id: true, status: true },
    });
    const statusByApp = new Map(apps.map((item) => [item.id, item.status]));
    for (const [paymentId, applicationId] of linkedAppByPayment) {
      const status = statusByApp.get(applicationId);
      if (status) linkedAppStatusByPayment.set(paymentId, status);
    }
  }
  const paymentIds = [...statusByPayment.keys()];
  const noticeByPayment = new Map<string, NonNullable<PaymentItem["noticeStatus"]>>();
  const noticeBodyByPayment = new Map<string, string>();
  if (paymentIds.length) {
    const jobs = await prisma.notificationJob.findMany({
      where: { dedupeKey: { in: paymentIds.map((id) => paymentNoticeDedupeKey(id)) } },
      select: { dedupeKey: true, status: true, body: true },
    });
    for (const job of jobs) {
      const paymentId = job.dedupeKey.slice("payment-accounting-notice:".length);
      noticeByPayment.set(paymentId, job.status);
      if (job.body.trim()) noticeBodyByPayment.set(paymentId, job.body);
    }
  }
  const noticeRequiredIds = new Set<string>();
  const confirmLogs = await prisma.auditLog.findMany({
    where: { action: "CONTRACT_CASE_CONFIRM" },
    select: { safeChanges: true },
  });
  for (const log of confirmLogs) {
    const paymentId = log.safeChanges && typeof log.safeChanges === "object" && "paymentId" in log.safeChanges
      ? String((log.safeChanges as { paymentId?: unknown }).paymentId ?? "")
      : "";
    if (paymentId) noticeRequiredIds.add(paymentId);
  }
  return { preparedIds, linkedAppByPayment, linkedAppStatusByPayment, statusByPayment, noticeByPayment, noticeBodyByPayment, noticeRequiredIds };
}

function paymentLinkOpts(links: PaymentContractLink, paymentId: string) {
  return {
    contractPrepared: links.preparedIds.has(paymentId),
    linkedApplicationId: links.linkedAppByPayment.get(paymentId) ?? null,
    linkedApplicationStatus: links.linkedAppStatusByPayment.get(paymentId) ?? null,
    contractStatus: links.statusByPayment.get(paymentId) ?? null,
    noticeStatus: links.noticeByPayment.get(paymentId) ?? null,
    noticeRequired: links.noticeRequiredIds.has(paymentId),
    noticeBody: links.noticeBodyByPayment.get(paymentId) ?? null,
  };
}

type TxClient = Prisma.TransactionClient;

async function nextCaseNo(tx: TxClient): Promise<string> {
  const rows = await tx.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('application_no_seq')::int AS nextval`);
  const sequence = rows[0]?.nextval;
  if (!sequence) throw new Error("無法取得案件編號");
  return formatApplicationNo(taipeiYear(), sequence);
}

/** 只在獨立驗收庫補歷史缺號，不改 mf_dev，也不重編既有編號。 */
async function backfillMissingCaseNosOnAcceptDb() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.includes("mf_chatgpt_accept")) return;
  const missing = await prisma.paymentRecord.findMany({
    where: { kind: PlanKind.VERIFICATION, caseNo: null },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  for (const row of missing) {
    await prisma.$transaction(async (tx) => {
      const current = await tx.paymentRecord.findUnique({ where: { id: row.id }, select: { caseNo: true } });
      if (!current || current.caseNo) return;
      const caseNo = await nextCaseNo(tx);
      await tx.paymentRecord.update({ where: { id: row.id }, data: { caseNo } });
    });
  }
}

/** 啟用中、可接驗證流程的承辦（有確認合約或初審）；排除純會計。1 人全給該人，多人 round-robin。 */
export async function pickNextCaseOfficer(tx: TxClient | typeof prisma): Promise<{ id: string; displayName: string }> {
  const officers = await tx.user.findMany({
    where: {
      role: UserRole.CASE_OFFICER,
      isActive: true,
      features: {
        some: {
          enabled: true,
          featureKey: { in: ["contracts.issue", "applications.initial_review"] },
        },
      },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, displayName: true },
  });
  if (!officers.length) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "目前沒有可確認合約／初審的承辦，無法分派核帳後案件（會計帳不能當成驗證承辦）");
  }
  if (officers.length === 1) return officers[0]!;
  const setting = await tx.operationSetting.findUnique({ where: { id: "default" } });
  const index = setting?.officerRoundRobinIndex ?? 0;
  const picked = officers[index % officers.length]!;
  await tx.operationSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      officerRoundRobinIndex: (index + 1) % officers.length,
    },
    update: {
      officerRoundRobinIndex: (index + 1) % officers.length,
    },
  });
  return picked;
}

async function assignOfficerToPayment(
  tx: TxClient | typeof prisma,
  paymentId: string,
): Promise<{ id: string; displayName: string }> {
  const officer = await pickNextCaseOfficer(tx);
  await tx.paymentRecord.update({
    where: { id: paymentId },
    data: { assignedOfficerId: officer.id },
  });
  return officer;
}

const OPEN_STATUSES: PaymentStatusValue[] = ["QUOTED", "PENDING", "RECEIPT_RETURNED", "PAID_PENDING", "PAID"];
const OVERDUE_REASON = "逾期未上傳繳費單據";
const AWAITING_RECEIPT_STATUSES: PaymentStatusValue[] = ["PENDING", "RECEIPT_RETURNED"];

/** 未付款或待補繳費證明且過了繳費期限的單改為未成立。讀取付款清單與上傳前都會先跑，避免依賴排程才鎖住上傳。 */
export async function expireOverduePayments(now = new Date()) {
  const rows = await prisma.paymentRecord.findMany({
    where: { status: { in: AWAITING_RECEIPT_STATUSES }, dueAt: { lt: now } },
    select: { id: true, planName: true, amount: true, dueAt: true, status: true },
  });
  for (const row of rows) {
    await prisma.$transaction(async (tx) => {
      const changed = await tx.paymentRecord.updateMany({
        where: { id: row.id, status: row.status, dueAt: { lt: now } },
        data: { status: "VOID", voidedAt: now, voidReason: OVERDUE_REASON },
      });
      if (changed.count !== 1) return;
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "PAYMENT_EXPIRE",
          entityType: "PaymentRecord",
          entityId: row.id,
          requestId: crypto.randomUUID(),
          safeChanges: { planName: row.planName, amount: row.amount, dueAt: row.dueAt?.toISOString() ?? null },
        },
      });
    });
  }
  return rows.length;
}

async function remittanceInfo() {
  const setting = await prisma.operationSetting.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} });
  return {
    bankName: setting.remitBankName,
    branchName: setting.remitBranchName,
    bankCode: setting.remitBankCode,
    accountNo: setting.remitAccountNo,
    accountName: setting.remitAccountName,
    dueDays: setting.paymentDueDays,
  };
}

function remittanceSnapshotOf(info: Awaited<ReturnType<typeof remittanceInfo>>) {
  return {
    bankName: info.bankName,
    branchName: info.branchName,
    bankCode: info.bankCode,
    accountNo: info.accountNo,
    accountName: info.accountName,
  };
}

function presentRemittanceSnapshot(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return {
    bankName: String(row.bankName ?? ""),
    branchName: String(row.branchName ?? ""),
    bankCode: String(row.bankCode ?? ""),
    accountNo: String(row.accountNo ?? ""),
    accountName: String(row.accountName ?? ""),
  };
}

const planInclude = {
  images: { orderBy: { sortOrder: "asc" as const } },
  viewers: { include: { user: { include: { organization: true } } } },
};

async function loadPlans() {
  return prisma.servicePlan.findMany({
    orderBy: { updatedAt: "desc" },
    include: planInclude,
  });
}

async function replaceViewers(planId: string, visibleUserIds: string[]) {
  const unique = [...new Set(visibleUserIds)];
  if (unique.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: unique }, role: UserRole.APPLICANT, isActive: true },
      select: { id: true },
    });
    if (users.length !== unique.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "指定的可見使用者必須是啟用中的業者帳號");
  }
  await prisma.servicePlanViewer.deleteMany({ where: { planId } });
  if (unique.length > 0) {
    await prisma.servicePlanViewer.createMany({
      data: unique.map((userId) => ({ planId, userId })),
    });
  }
}

export async function paymentIsPipelineUnlocked(paymentId: string) {
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    include: { contracts: { where: { status: { not: "VOID" } }, select: { status: true, applicationId: true } } },
  });
  if (!payment) return false;
  const links = await paymentContractLinks(payment.organizationId);
  const contract = payment.contracts[0] ?? null;
  const applicationId = links.linkedAppByPayment.get(payment.id) ?? contract?.applicationId ?? null;
  const application = applicationId
    ? await prisma.application.findUnique({ where: { id: applicationId }, select: { status: true } })
    : payment.caseNo
      ? await prisma.application.findFirst({ where: { applicationNo: payment.caseNo }, select: { status: true } })
      : null;
  return paymentPipelineUnlocked(paymentPipelineUnlockInput({
    status: payment.status,
    contractStatus: contract?.status ?? links.statusByPayment.get(payment.id) ?? null,
    noticeStatus: links.noticeByPayment.get(payment.id) ?? null,
    noticeRequired: links.noticeRequiredIds.has(payment.id),
  }, contract?.status ?? null, application?.status ?? null));
}

export async function organizationServiceUnlocked(organizationId: string) {
  const rows = await prisma.paymentRecord.findMany({
    where: { organizationId, status: "PAID", kind: PlanKind.VERIFICATION },
    select: { id: true },
  });
  for (const row of rows) {
    if (await paymentIsPipelineUnlocked(row.id)) return true;
  }
  return false;
}

export async function assertServiceUnlocked(actor: SessionActor, message = "請先完成方案付款與核帳後，才能使用此功能") {
  if (actor.role !== "APPLICANT" || !actor.organizationId) return;
  const unlocked = await organizationServiceUnlocked(actor.organizationId);
  if (!unlocked) throw new ApiError(403, ErrorCodes.FORBIDDEN, message);
}

export async function paymentDesk(actor: SessionActor): Promise<PaymentDesk> {
  // 案件表／確認合約需讀付款列；初審／複審／報價／核帳／發約任一。
  await assertAnyFeature(actor, CASE_DESK_READ_FEATURES);
  await expireOverduePayments();
  await backfillMissingCaseNosOnAcceptDb();
  const [plans, payments, organizations, applicantUsers, wizardCategories] = await Promise.all([
    loadPlans(),
    prisma.paymentRecord.findMany({ orderBy: { createdAt: "desc" }, include: paymentInclude }),
    prisma.organization.findMany({ orderBy: { organizationName: "asc" }, select: { id: true, organizationName: true } }),
    prisma.user.findMany({
      where: { role: UserRole.APPLICANT, isActive: true },
      orderBy: { displayName: "asc" },
      include: { organization: true },
    }),
    listWizardCategories(false),
  ]);
  const verificationPayments = payments.filter((row) => row.kind === PlanKind.VERIFICATION);
  const verificationPlans = plans.filter((row) => row.kind === PlanKind.VERIFICATION);
  const paid = verificationPayments.filter((row) => row.status === "PAID");
  const month = paid.filter((row) => row.paidAt && isInTaipeiMonth(row.paidAt.toISOString()));
  const unlockedIds = [...new Set(paid.map((row) => row.organizationId))];
  const unlockedRows = unlockedIds.length
    ? await prisma.organization.findMany({
      where: { id: { in: unlockedIds } },
      orderBy: { organizationName: "asc" },
      select: { id: true, organizationName: true, taxId: true, address: true, contactName: true },
    })
    : [];
  const links = await paymentContractLinks();
  const withLinks = (row: (typeof payments)[number]) => paymentItem(row, paymentLinkOpts(links, row.id));
  return {
    monthLabel: taipeiMonthTitle(),
    dealCount: month.length,
    paidAmount: month.reduce((sum, row) => sum + row.amount, 0),
    // 案件總覽／側欄要用完整 PAID／VOID 對方案；本月統計仍用 month（dealCount／paidAmount）。
    payments: paid.map(withLinks),
    awaitingQuote: verificationPayments.filter((row) => row.status === "QUOTED").map(withLinks),
    awaitingPayment: verificationPayments.filter((row) => paymentAwaitsReceipt(row.status)).map(withLinks),
    awaitingReconciliation: verificationPayments.filter((row) => paymentStaysInAccountingQueue({
      paymentStatus: row.status,
      contractStatus: links.statusByPayment.get(row.id) ?? null,
      noticeStatus: links.noticeByPayment.get(row.id) ?? null,
      noticeRequired: links.noticeRequiredIds.has(row.id),
    })).map(withLinks),
    recentVoid: verificationPayments.filter((row) => row.status === "VOID").map(withLinks),
    plans: verificationPlans.map(planItem),
    wizardCategories,
    organizations,
    unlockedOrganizations: unlockedRows,
    applicantUsers: applicantUsers.map((user) => ({
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      organizationName: user.organization?.organizationName ?? null,
    })),
  };
}

export async function createPlan(actor: SessionActor, input: ServicePlanWrite, options?: { feature?: "payments.manage" | "training.manage" }) {
  await assertFeature(actor, options?.feature ?? "payments.manage");
  const parsed = servicePlanWriteSchema.parse(input);
  const { visibleUserIds, ...data } = parsed;
  if (options?.feature === "training.manage") {
    data.kind = PlanKind.TRAINING;
    data.categoryCode = null;
    data.wizardCardId = null;
    data.sizeMatch = null;
    data.wizardConfig = null;
  }
  if (options?.feature === "payments.manage" && data.kind === PlanKind.TRAINING) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "教育訓練方案請到教育訓練模組建立");
  }
  const saved = await prisma.servicePlan.create({
    data: {
      ...data,
      wizardConfig: data.wizardConfig === null ? Prisma.DbNull : data.wizardConfig,
    },
    include: planInclude,
  });
  await replaceViewers(saved.id, visibleUserIds);
  const refreshed = await prisma.servicePlan.findUniqueOrThrow({ where: { id: saved.id }, include: planInclude });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "PLAN_CREATE",
      entityType: "ServicePlan",
      entityId: saved.id,
      requestId: crypto.randomUUID(),
      safeChanges: { name: saved.name, amount: saved.amount, viewerCount: visibleUserIds.length },
    },
  });
  return planItem(refreshed);
}

export async function updatePlan(actor: SessionActor, id: string, input: ServicePlanUpdate) {
  await assertFeature(actor, "payments.manage");
  const parsed = servicePlanUpdateSchema.parse(input);
  const { expectedVersion, visibleUserIds, ...data } = parsed;
  const changed = await prisma.servicePlan.updateMany({
    where: { id, version: expectedVersion },
    data: {
      ...data,
      wizardConfig: data.wizardConfig === null ? Prisma.DbNull : data.wizardConfig,
      version: { increment: 1 },
    },
  });
  if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "方案已被更新，請重新載入");
  await replaceViewers(id, visibleUserIds);
  const saved = await prisma.servicePlan.findUniqueOrThrow({ where: { id }, include: planInclude });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "PLAN_UPDATE",
      entityType: "ServicePlan",
      entityId: saved.id,
      requestId: crypto.randomUUID(),
      safeChanges: { name: saved.name, amount: saved.amount, isActive: saved.isActive, viewerCount: visibleUserIds.length },
    },
  });
  return planItem(saved);
}

export async function uploadPlanImage(
  actor: SessionActor,
  storage: StorageAdapter,
  planId: string,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  caption = "",
) {
  await assertFeature(actor, "payments.manage");
  const plan = await prisma.servicePlan.findUnique({
    where: { id: planId },
    include: { images: true },
  });
  if (!plan) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到方案");
  if (plan.images.length >= 8) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "每個方案最多 8 張說明圖");
  const bytes = new Uint8Array(file.buffer);
  const mime = detectFileSignature(bytes);
  if (!mime || mime === "application/pdf" || mime !== file.mimetype) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "圖片只接受 JPEG 或 PNG");
  }
  const fileId = randomUUID();
  const storageKey = `plans/${planId}/${fileId}.${extensionForMime(mime)}`;
  await storage.save(storageKey, bytes);
  try {
    await prisma.fileObject.create({
      data: {
        id: fileId,
        uploadedById: actor.id,
        storageKey,
        originalName: file.originalname.slice(0, 180) || "plan-image",
        mimeType: mime,
        sizeBytes: bytes.byteLength,
        sha256: await sha256Hex(bytes),
      },
    });
    await prisma.servicePlanImage.create({
      data: {
        planId,
        fileId,
        caption: caption.slice(0, 200),
        sortOrder: plan.images.length,
      },
    });
    await prisma.servicePlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
  const saved = await prisma.servicePlan.findUniqueOrThrow({ where: { id: planId }, include: planInclude });
  return planItem(saved);
}

export async function deletePlan(actor: SessionActor, storage: StorageAdapter, id: string) {
  await assertFeature(actor, "payments.manage");
  const plan = await prisma.servicePlan.findUnique({
    where: { id },
    include: { images: { include: { file: true } }, _count: { select: { payments: true } } },
  });
  if (!plan) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到方案");
  if (plan._count.payments > 0) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "已有業者選過或付過這個方案，不能刪除。可以改成不開放。");
  }
  const files = plan.images.map((image) => image.file);
  await prisma.servicePlan.delete({ where: { id } });
  if (files.length > 0) {
    await prisma.fileObject.deleteMany({ where: { id: { in: files.map((file) => file.id) } } }).catch(() => undefined);
    for (const file of files) await storage.delete(file.storageKey).catch(() => undefined);
  }
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "PLAN_DELETE",
      entityType: "ServicePlan",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { name: plan.name },
    },
  });
  return { id };
}

export async function removePlanImage(actor: SessionActor, planId: string, imageId: string) {
  await assertFeature(actor, "payments.manage");
  const image = await prisma.servicePlanImage.findFirst({ where: { id: imageId, planId } });
  if (!image) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到方案圖片");
  await prisma.servicePlanImage.delete({ where: { id: image.id } });
  await prisma.servicePlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
  const saved = await prisma.servicePlan.findUniqueOrThrow({ where: { id: planId }, include: planInclude });
  return planItem(saved);
}

export async function selectPlan(actor: SessionActor, input: unknown) {
  const parsed = selectPlanSchema.parse(input);
  const saved = await selectPlans(actor, {
    planIds: [parsed.planId],
    staffByPlanId: { [parsed.planId]: parsed.staff },
    verificationChecks: parsed.verificationChecks,
  });
  if (saved.length === 0) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "選方案失敗");
  return saved[0]!;
}

/** 示意選方案精靈：依類別卡對到方案後送出等待報價。 */
export async function selectPlanWizard(actor: SessionActor, input: unknown) {
  if (actor.role !== "APPLICANT" || !actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以選擇方案");
  const parsed = selectPlanWizardSchema.parse(input);
  const candidates = await prisma.servicePlan.findMany({
    where: { isActive: true, kind: PlanKind.VERIFICATION },
    include: { viewers: true },
  });
  const plan = pickWizardServicePlan(candidates, parsed.cardId, parsed.details);
  if (!plan || !plan.categoryCode) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到對應方案，請聯繫管理員在方案管理開通此類別");
  }
  if (!planIsVisibleToUser(plan.viewers.map((item) => item.userId), actor.id)) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, `「${plan.name}」未開放給你的帳號`);
  }
  const verificationChecks = verificationChecksFromWizard(parsed.cardId, parsed.details);
  const planConfig = normalizePlanWizardConfig(plan.wizardConfig);
  for (const issue of validateCategoryStaffForCode(plan.categoryCode, parsed.staff, {
    requireKitchen: planConfig?.staffExtras.includes("kitchen") || planWizardCardNeedsKitchenStaff(parsed.cardId) || undefined,
    requireLodging: planConfig?.staffExtras.includes("lodging") || planWizardCardNeedsLodgingStaff(parsed.cardId) || undefined,
    kitchen: parsed.cardId === "kitchen",
  })) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issue.message, [issue]);
  }
  if (plan.categoryCode === "CAT_02") {
    const issues = productVerificationIssues(verificationChecks, plan.name);
    if (issues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issues.map((item) => item.message).join("、"), issues);
  } else if (
    isPlanWizardPresetCardId(parsed.cardId)
    && !hasAnyContractCheck(verificationChecks, plan.categoryCode)
    && ["CAT_01", "CAT_03", "CAT_04", "CAT_06", "CAT_07"].includes(plan.categoryCode)
  ) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請完成驗證細項選擇");
  }

  const organizationId = actor.organizationId;
  const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  if (parsed.clientRequestId) {
    const replay = await prisma.paymentRecord.findFirst({
      where: { organizationId, clientRequestId: parsed.clientRequestId },
      include: paymentInclude,
    });
    if (replay) return paymentItem(replay);
  }
  // 續約必須能再選同一方案（上期多半仍是 PAID／進行中）；非續約才擋重複申請。
  if (parsed.identity.kind !== "renew") {
    const open = await prisma.paymentRecord.findFirst({
      where: { organizationId, planId: plan.id, status: { in: OPEN_STATUSES } },
      select: { id: true },
    });
    if (open) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `「${plan.name}」已經申請過，請等候處理；未成立的才可以重新申請`);
  }

  const nextStaff = { ...normalizeCategoryStaffMap(organization.categoryStaff), [plan.categoryCode]: parsed.staff };
  const orgPatch = parsed.organization;
  const now = new Date();
  const requestId = crypto.randomUUID();
  const identityExtras: Record<string, string> = {};
  if (parsed.identity.kind === "group") {
    identityExtras.groupName = parsed.identity.groupName;
    identityExtras.groupTaxId = parsed.identity.groupTaxId;
  }
  if (parsed.identity.kind === "renew") {
    identityExtras.priorCertificateNo = parsed.identity.priorCertificateNo;
    identityExtras.priorCertificateExpiresOn = parsed.identity.priorCertificateExpiresOn;
  }
  const summary = planWizardSummaryLabel(parsed.cardId, parsed.details);
  const projectFree = identitySkipsPayment(parsed.identity.kind);

  let renewalMeta: {
    renewalCaseId?: string;
    renewalUnchanged?: boolean;
    renewalDiscountEligible?: boolean;
    renewalDiffSummary?: string[];
  } = {};
  if (parsed.identity.kind === "renew" && parsed.renewalCaseId) {
    const { getRenewalCase, renewalDiffForSubmit } = await import("../platform/renewals");
    const renewal = await getRenewalCase(actor, parsed.renewalCaseId);
    if (renewal.surveyStatus !== "SUBMITTED") {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先完成成效追蹤問卷再選方案");
    }
    if (renewal.resultingPaymentId) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此續約已送出選方案");
    }
    if (renewal.needsManualConfirm) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到這張證書對應的上期付款方案，請先由承辦確認");
    }
    if (renewal.needsStaffConfirm) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "證書效期已調整，請等待承辦確認後再建立續約付款單");
    }
    const { originalContractExpiresOn } = await import("../platform/renewals");
    const originalExpiresOn = await originalContractExpiresOn(renewal.contractId);
    if (!originalExpiresOn) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到原合約到期日");
    }
    identityExtras.priorCertificateExpiresOn = originalExpiresOn;
    const diff = renewalDiffForSubmit(renewal.priorDetails, parsed.cardId, parsed.details, summary);
    renewalMeta = {
      renewalCaseId: renewal.id,
      renewalUnchanged: diff.renewalUnchanged,
      renewalDiscountEligible: diff.renewalDiscountEligible,
      renewalDiffSummary: diff.summary,
    };
  }

  let row;
  try {
    row = await prisma.$transaction(async (tx) => {
    await tx.organization.update({
      where: { id: organization.id },
      data: {
        organizationName: orgPatch.organizationName,
        organizationNameEn: orgPatch.organizationNameEn,
        taxId: orgPatch.taxId || null,
        contactName: orgPatch.contactName,
        contactPhone: orgPatch.contactPhone,
        address: orgPatch.address,
        addressEn: orgPatch.addressEn,
        businessRegistrationName: orgPatch.businessRegistrationName || null,
        businessRegistrationAddress: orgPatch.businessRegistrationAddress || null,
        companyScale: parsed.staff.companyScale,
        categoryStaff: nextStaff,
      },
    });
    const applicantSnapshot: PaymentApplicantSnapshot = {
      categoryCode: plan.categoryCode as VerificationCategoryCode,
      organizationName: orgPatch.organizationName,
      organizationNameEn: orgPatch.organizationNameEn,
      taxId: orgPatch.taxId || null,
      contactName: orgPatch.contactName,
      contactPhone: orgPatch.contactPhone,
      contactEmail: organization.contactEmail ?? "",
      address: orgPatch.address,
      addressEn: orgPatch.addressEn,
      businessRegistrationName: orgPatch.businessRegistrationName || null,
      businessRegistrationAddress: orgPatch.businessRegistrationAddress || null,
      companyScale: parsed.staff.companyScale,
      staff: parsed.staff,
      verificationChecks,
      wizardCardId: parsed.cardId,
      planSummaryLabel: summary,
      venueName: parsed.details.venue || undefined,
      examRoster: buildRequiredExamRoster(parsed.staff, parsed.cardId, () => crypto.randomUUID(), {
        kitchen: Boolean(planConfig?.staffExtras.includes("kitchen") || planWizardCardNeedsKitchenStaff(parsed.cardId)),
        lodging: Boolean(planConfig?.staffExtras.includes("lodging") || planWizardCardNeedsLodgingStaff(parsed.cardId)),
      }),
      examRosterSource: "staff-roles",
      clientRequestId: parsed.clientRequestId,
      meals: parsed.details.meals,
      sizeLabel: parsed.details.size || parsed.details.bf || parsed.details.food || undefined,
      size: parsed.details.size || undefined,
      bf: parsed.details.bf || undefined,
      food: parsed.details.food || undefined,
      productItems: parsed.details.products.length ? parsed.details.products : undefined,
      wizardExtras: Object.keys(parsed.details.extras ?? {}).length ? parsed.details.extras : undefined,
      identityKind: parsed.identity.kind,
      identityLabel: planWizardIdentityLabel(parsed.identity.kind),
      identityExtras,
      ...renewalMeta,
    };
    const renewNote = renewalMeta.renewalDiscountEligible
      ? "續約無異動，適用續約折扣（％見全域設定）；已送出等候管理員報價"
      : renewalMeta.renewalCaseId
        ? "續約有異動，需承辦重新報價；已送出等候管理員報價"
        : "續約案件，已送出等候管理員報價";
    // 專案：系統免繳直接 PAID 開通；個人／續約仍進未核案件等報價。
    const caseNo = plan.kind === PlanKind.VERIFICATION ? await nextCaseNo(tx) : null;
    const created = await tx.paymentRecord.create({
      data: projectFree
        ? {
          organizationId: organization.id,
          organizationName: orgPatch.organizationName,
          planId: plan.id,
          planName: plan.name,
          amount: 0,
          kind: plan.kind,
          status: "PAID",
          recordedById: actor.id,
          note: "團體專案，系統免繳已開通",
          quoteConfirmedAt: now,
          accountingConfirmedAt: now,
          dueAt: null,
          merchantTradeNo: null,
          paidAt: now,
          paymentMethod: "PROJECT",
          applicantSnapshot,
          caseNo,
          clientRequestId: parsed.clientRequestId ?? null,
        }
        : {
          organizationId: organization.id,
          organizationName: orgPatch.organizationName,
          planId: plan.id,
          planName: plan.name,
          amount: initialWizardPaymentAmount({
            categoryCode: plan.categoryCode,
            planAmount: plan.amount,
            verificationChecks,
            productItems: parsed.details.products,
          }),
          kind: plan.kind,
          status: "QUOTED",
          recordedById: actor.id,
          note: parsed.identity.kind === "renew" ? renewNote : "一般案件，已送出等候管理員報價",
          quoteConfirmedAt: null,
          dueAt: null,
          merchantTradeNo: null,
          paidAt: null,
          applicantSnapshot,
          caseNo,
          clientRequestId: parsed.clientRequestId ?? null,
        },
      include: paymentInclude,
    });
    if (projectFree) {
      await assignOfficerToPayment(tx, created.id);
    }
    if (renewalMeta.renewalCaseId) {
      await tx.renewalCase.update({
        where: { id: renewalMeta.renewalCaseId },
        data: { resultingPaymentId: created.id, version: { increment: 1 } },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "PLAN_SELECT_WIZARD",
        entityType: "PaymentRecord",
        entityId: created.id,
        requestId,
        safeChanges: {
          planName: plan.name,
          amount: created.amount,
          status: created.status,
          categoryCode: plan.categoryCode,
          wizardCardId: parsed.cardId,
          identityKind: parsed.identity.kind,
          projectFree,
          renewalDiscountEligible: renewalMeta.renewalDiscountEligible ?? false,
        },
      },
    });
    return tx.paymentRecord.findUniqueOrThrow({ where: { id: created.id }, include: paymentInclude });
    });
  } catch (error) {
    if (parsed.clientRequestId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replay = await prisma.paymentRecord.findFirst({
        where: { organizationId, clientRequestId: parsed.clientRequestId },
        include: paymentInclude,
      });
      if (replay) return paymentItem(replay);
    }
    throw error;
  }
  if (row.status === "PAID") {
    const { tryAutoIssueBlankContract } = await import("../platform/contracts");
    await tryAutoIssueBlankContract(actor.id, row.id);
  }
  return paymentItem(row);
}

/** 一次複選多個方案；每個方案各開一筆付款紀錄，並寫入對應類別人員資料。 */
export async function selectPlans(actor: SessionActor, input: unknown) {
  if (actor.role !== "APPLICANT" || !actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以選擇方案");
  const parsed = selectPlansSchema.parse(input);
  const organizationId = actor.organizationId;
  const [organization, plans, openRows] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId } }),
    prisma.servicePlan.findMany({ where: { id: { in: parsed.planIds } }, include: { viewers: true } }),
    prisma.paymentRecord.findMany({
      where: {
        organizationId,
        planId: { in: parsed.planIds },
        status: { in: OPEN_STATUSES },
      },
      select: { planId: true },
    }),
  ]);
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const openPlanIds = new Set(openRows.map((row) => row.planId));
  const staffIssues: Array<{ path: string; message: string }> = [];
  const ready = parsed.planIds.map((planId) => {
    const plan = planById.get(planId);
    if (!plan || !plan.isActive) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到開放中的方案");
    if (plan.kind !== PlanKind.VERIFICATION) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "教育訓練方案由管理員開單，業者不能自行選購");
    if (!plan.categoryCode) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `「${plan.name}」尚未對應申請類別，請聯繫管理員`);
    }
    if (!planIsVisibleToUser(plan.viewers.map((item) => item.userId), actor.id)) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, `「${plan.name}」未開放給你的帳號`);
    }
    if (openPlanIds.has(plan.id)) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `「${plan.name}」已經申請過，請等候處理；未成立的才可以重新申請`);
    }
    const staff = parsed.staffByPlanId[planId]!;
    for (const issue of validateCategoryStaffForCode(plan.categoryCode, staff)) {
      staffIssues.push({ path: `staffByPlanId.${planId}.${issue.path}`, message: `「${plan.name}」${issue.message}` });
    }
    const verificationChecks = contractChecksForCategory(parsed.verificationChecks, plan.categoryCode);
    if (plan.categoryCode === "CAT_02") {
      for (const issue of productVerificationIssues(parsed.verificationChecks, plan.name)) staffIssues.push(issue);
    } else if (!hasAnyContractCheck(parsed.verificationChecks, plan.categoryCode) && ["CAT_01", "CAT_03", "CAT_04", "CAT_06", "CAT_07"].includes(plan.categoryCode)) {
      staffIssues.push({ path: "verificationChecks", message: `「${plan.name}」請先勾選對應的驗證類別／項目` });
    }
    return { plan, staff, categoryCode: plan.categoryCode, verificationChecks };
  });
  if (staffIssues.length) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, staffIssues.map((item) => item.message).join("、"), staffIssues);
  }
  const now = new Date();
  const requestId = crypto.randomUUID();
  const existingStaff = normalizeCategoryStaffMap(organization.categoryStaff);
  const nextStaff: Record<string, CategoryStaffProfile> = { ...existingStaff };
  let companyScale = organization.companyScale;
  for (const item of ready) {
    nextStaff[item.categoryCode] = item.staff;
    companyScale = item.staff.companyScale;
  }
  const saved = await prisma.$transaction(async (tx) => {
    await tx.organization.update({
      where: { id: organization.id },
      data: {
        companyScale,
        categoryStaff: nextStaff,
      },
    });
    const created: Array<Awaited<ReturnType<typeof tx.paymentRecord.create>> & { receipt?: { originalName: string } | null }> = [];
    for (const item of ready) {
      const plan = item.plan;
      // 驗證方案金額 0＝待管理員依項數／類別報價（如 Halal 產線），不可當成免費即開通。
      const free = plan.amount === 0 && plan.kind !== PlanKind.VERIFICATION;
      const applicantSnapshot: PaymentApplicantSnapshot = {
        categoryCode: item.categoryCode as VerificationCategoryCode,
        organizationName: organization.organizationName,
        organizationNameEn: organization.organizationNameEn,
        taxId: organization.taxId,
        contactName: organization.contactName ?? "",
        contactPhone: organization.contactPhone ?? "",
        contactEmail: organization.contactEmail ?? "",
        address: organization.address ?? "",
        addressEn: organization.addressEn,
        businessRegistrationName: organization.businessRegistrationName,
        businessRegistrationAddress: organization.businessRegistrationAddress,
        companyScale: item.staff.companyScale,
        staff: item.staff,
        verificationChecks: item.verificationChecks,
      };
      const caseNo = plan.kind === PlanKind.VERIFICATION ? await nextCaseNo(tx) : null;
      const row = await tx.paymentRecord.create({
        data: free
          ? {
            organizationId: organization.id,
            organizationName: organization.organizationName,
            planId: plan.id,
            planName: plan.name,
            amount: plan.amount,
            kind: plan.kind,
            status: "PAID",
            recordedById: actor.id,
            note: "免費方案，申請即開通",
            quoteConfirmedAt: now,
            accountingConfirmedAt: now,
            paidAt: now,
            paymentMethod: "FREE",
            applicantSnapshot,
            caseNo,
          }
          : {
            organizationId: organization.id,
            organizationName: organization.organizationName,
            planId: plan.id,
            planName: plan.name,
            amount: initialWizardPaymentAmount({
              categoryCode: item.categoryCode,
              planAmount: plan.amount,
              verificationChecks: item.verificationChecks,
            }),
            kind: plan.kind,
            status: "QUOTED",
            recordedById: actor.id,
            note: "已送出方案，等候管理員核定",
            quoteConfirmedAt: null,
            dueAt: null,
            merchantTradeNo: null,
            paidAt: null,
            applicantSnapshot,
            caseNo,
          },
        include: paymentInclude,
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "PLAN_SELECT",
          entityType: "PaymentRecord",
          entityId: row.id,
          requestId,
          safeChanges: {
            planName: plan.name,
            amount: plan.amount,
            status: row.status,
            batchSize: ready.length,
            categoryCode: item.categoryCode,
          },
        },
      });
      if (free) {
        await assignOfficerToPayment(tx, row.id);
      }
      created.push(await tx.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude }));
    }
    return created;
  });
  const { tryAutoIssueBlankContract } = await import("../platform/contracts");
  for (const row of saved) {
    if (row.status === "PAID") await tryAutoIssueBlankContract(actor.id, row.id);
  }
  return saved.map((row) => paymentItem(row));
}

/** 已改為上傳繳費單據；保留路徑避免舊頁面送出時默默成功。 */
export async function markPaidPending(actor: SessionActor, _paymentId: string): Promise<PaymentItem> {
  if (actor.role !== "APPLICANT" || !actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以付款");
  throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請依匯款單繳費後上傳繳費單據");
}

const RECEIPT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function uploadPaymentReceipt(
  actor: SessionActor,
  storage: StorageAdapter,
  paymentId: string,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
) {
  if (actor.role !== "APPLICANT" || !actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以上傳繳費單據");
  await expireOverduePayments();
  const row = await prisma.paymentRecord.findFirst({ where: { id: paymentId, organizationId: actor.organizationId } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到匯款單");
  if (row.status === "VOID") throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "此繳費已未成立，上傳已鎖定；請重新選擇方案申請");
  if (!paymentAwaitsReceipt(row.status)) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, row.status === "QUOTED" ? "管理員尚未核准方案，還沒有匯款單" : "這筆已上傳單據或已核帳");
  const setting = await prisma.operationSetting.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} });
  if (file.size > setting.attachmentMaxBytes) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `單據檔案不可超過 ${Math.round(setting.attachmentMaxBytes / (1024 * 1024))} MB`);
  }
  const bytes = new Uint8Array(file.buffer);
  const mime = detectFileSignature(bytes);
  if (!mime || !RECEIPT_TYPES.has(mime)) throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "繳費單據只接受 PDF、JPEG 或 PNG");
  if (mime === "application/pdf" && !pdfLooksOpenable(bytes)) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "繳費單據 PDF 無法開啟，請重新上傳有效檔案");
  }
  const fileId = randomUUID();
  const storageKey = `payment-receipts/${row.id}/${fileId}.${extensionForMime(mime)}`;
  await storage.save(storageKey, bytes);
  try {
    const saved = await prisma.$transaction(async (tx) => {
      await tx.fileObject.create({
        data: {
          id: fileId,
          uploadedById: actor.id,
          storageKey,
          originalName: file.originalname.slice(0, 180) || "receipt",
          mimeType: mime,
          sizeBytes: bytes.byteLength,
          sha256: await sha256Hex(bytes),
        },
      });
      const changed = await tx.paymentRecord.updateMany({
        where: { id: row.id, status: { in: AWAITING_RECEIPT_STATUSES }, OR: [{ dueAt: null }, { dueAt: { gte: new Date() } }] },
        data: { status: "PAID_PENDING", receiptFileId: fileId, paidAt: new Date(), paymentMethod: "TRANSFER" },
      });
      if (changed.count !== 1) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "匯款單狀態已變更，請重新整理");
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "PAYMENT_RECEIPT_UPLOAD",
          entityType: "PaymentRecord",
          entityId: row.id,
          requestId: crypto.randomUUID(),
          safeChanges: { planName: row.planName, amount: row.amount, mimeType: mime, sizeBytes: bytes.byteLength },
        },
      });
      return tx.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude });
    });
    return paymentItem(saved);
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
}

export async function readPaymentReceipt(actor: SessionActor, storage: StorageAdapter, paymentId: string) {
  const row = await prisma.paymentRecord.findUnique({ where: { id: paymentId }, include: { receipt: true } });
  if (!row || !row.receipt) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到繳費單據");
  if (actor.role === "APPLICANT") {
    if (row.organizationId !== actor.organizationId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到繳費單據");
  } else {
    await assertAnyFeature(actor, ["payments.quote", "payments.reconcile", "payments.manage"]);
  }
  const bytes = await storage.read(row.receipt.storageKey);
  return { bytes, mimeType: row.receipt.mimeType, name: row.receipt.originalName };
}

/** 報價核准／不核准、單據退回、改未成立。以 expectedStatus 做條件更新，重複送出會得到 409。 */
export async function reviewPayment(actor: SessionActor, input: unknown) {
  const parsed = paymentReviewSchema.parse(input);
  const decisionFeature =
    parsed.decision === "APPROVE_QUOTE" || parsed.decision === "REJECT_QUOTE"
      ? "payments.quote"
      : "payments.reconcile";
  await assertFeature(actor, decisionFeature);
  const allowed: Record<PaymentDecision, PaymentStatusValue[]> = {
    APPROVE_QUOTE: ["QUOTED"],
    REJECT_QUOTE: ["QUOTED"],
    RETURN_RECEIPT: ["PAID_PENDING"],
    VOID: ["PENDING", "RECEIPT_RETURNED", "PAID_PENDING"],
  };
  if (!allowed[parsed.decision].includes(parsed.expectedStatus)) {
    throw new ApiError(400, ErrorCodes.INVALID_TRANSITION, "這個狀態不能做這個處理");
  }
  const row = await prisma.paymentRecord.findUnique({ where: { id: parsed.paymentId } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到付款紀錄");
  const now = new Date();
  const remittance = await remittanceInfo();
  const quotedAmount = parsed.decision === "APPROVE_QUOTE" ? parsed.amount! : row.amount;
  const free = parsed.decision === "APPROVE_QUOTE" && quotedAmount === 0;
  const data = (() => {
    switch (parsed.decision) {
      case "APPROVE_QUOTE":
        return free
          ? {
            amount: 0,
            status: "PAID" as const,
            quoteConfirmedAt: now,
            accountingConfirmedAt: now,
            paidAt: now,
            paymentMethod: "FREE",
            note: "免費方案，核准即開通",
          }
          : {
            amount: quotedAmount,
            status: "PENDING" as const,
            quoteConfirmedAt: now,
            dueAt: paymentDueAt(remittance.dueDays, now),
            merchantTradeNo: row.merchantTradeNo ?? remittanceSlipNo(now, randomUUID().replaceAll("-", "")),
            remittanceSnapshot: remittanceSnapshotOf(remittance),
            note: parsed.note || "已核准，已產生匯款單",
          };
      case "REJECT_QUOTE":
      case "VOID":
        return { status: "VOID" as const, voidedAt: now, voidReason: parsed.note };
      case "RETURN_RECEIPT":
        return {
          status: "RECEIPT_RETURNED" as const,
          dueAt: receiptReturnDueAt(row.dueAt, now),
          note: `單據退回：${parsed.note}`.slice(0, 200),
        };
    }
  })();
  const saved = await prisma.$transaction(async (tx) => {
    const changed = await tx.paymentRecord.updateMany({ where: { id: row.id, status: parsed.expectedStatus }, data });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這筆已被處理，請重新整理");
    if (free) {
      await assignOfficerToPayment(tx, row.id);
    }
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: `PAYMENT_${parsed.decision}`,
        entityType: "PaymentRecord",
        entityId: row.id,
        requestId: crypto.randomUUID(),
        safeChanges: {
          planName: row.planName,
          listAmount: row.amount,
          amount: "amount" in data ? data.amount : row.amount,
          from: parsed.expectedStatus,
          to: data.status,
        },
      },
    });
    return tx.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude });
  });
  if (saved.status === "PAID") {
    const { tryAutoIssueBlankContract } = await import("../platform/contracts");
    await tryAutoIssueBlankContract(actor.id, saved.id);
  }
  return paymentItem(saved);
}

/** 未付款或待補繳費證明的匯款單手動展延繳費期限；必須晚於目前截止日，且不可早於今天（台北）。 */
export async function extendPaymentDue(actor: SessionActor, input: unknown) {
  await assertAnyFeature(actor, ["payments.reconcile", "payments.quote", "payments.manage"]);
  const parsed = paymentExtendDueSchema.parse(input);
  const today = taipeiDateString();
  if (parsed.dueOn < today) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "展延日不可早於今天");
  }
  const row = await prisma.paymentRecord.findUnique({ where: { id: parsed.paymentId } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到付款紀錄");
  if (row.kind === PlanKind.TRAINING) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "教育訓練繳費請到教育訓練核帳");
  if (!paymentAwaitsReceipt(row.status) || parsed.expectedStatus !== row.status) {
    throw new ApiError(400, ErrorCodes.INVALID_TRANSITION, "只有未付款的匯款單可以展延期限");
  }
  if (!isLaterPaymentDueOn(parsed.dueOn, row.dueAt, today)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "展延日必須晚於目前繳費期限");
  }
  const nextDue = paymentDueAtOnDate(parsed.dueOn);
  const note = parsed.note.trim();
  const saved = await prisma.$transaction(async (tx) => {
    const previousDue = row.dueAt?.toISOString() ?? null;
    const changed = await tx.paymentRecord.updateMany({
      where: { id: row.id, status: row.status, dueAt: row.dueAt },
      data: {
        dueAt: nextDue,
        ...(note ? { note: `期限展延至 ${parsed.dueOn}：${note}`.slice(0, 200) } : {}),
      },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這筆已被處理，請重新整理");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "PAYMENT_EXTEND_DUE",
        entityType: "PaymentRecord",
        entityId: row.id,
        requestId: crypto.randomUUID(),
        safeChanges: {
          planName: row.planName,
          amount: row.amount,
          fromDueAt: previousDue,
          toDueAt: nextDue.toISOString(),
          dueOn: parsed.dueOn,
          note: note || null,
        },
      },
    });
    return tx.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude });
  });
  return paymentItem(saved);
}

export async function confirmReconciliation(actor: SessionActor, input: unknown) {
  await assertFeature(actor, "payments.reconcile");
  const parsed = paymentActionSchema.parse(input);
  const row = await prisma.paymentRecord.findUnique({ where: { id: parsed.paymentId } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到付款紀錄");
  if (row.kind === PlanKind.TRAINING) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "教育訓練繳費請到教育訓練核帳");
  if (row.status === "RECEIPT_RETURNED") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "付款證明已退回，不能核帳或繼續發約");
  }
  if (row.status === "PAID") {
    const { tryAutoIssueBlankContract } = await import("../platform/contracts");
    await tryAutoIssueBlankContract(actor.id, row.id);
    const links = await paymentContractLinks(row.organizationId);
    const current = await prisma.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude });
    return paymentItem(current, paymentLinkOpts(links, current.id));
  }
  if (row.status !== "PAID_PENDING") throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這筆不是未核付款");
  if (parsed.expectedStatus && parsed.expectedStatus !== "PAID_PENDING") {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這筆已被處理，請重新整理");
  }
  const note = parsed.note?.trim();
  const saved = await prisma.$transaction(async (tx) => {
    const officer = await pickNextCaseOfficer(tx);
    const changed = await tx.paymentRecord.updateMany({
      where: { id: row.id, status: "PAID_PENDING" },
      data: {
        status: "PAID",
        accountingConfirmedAt: new Date(),
        paidAt: row.paidAt ?? new Date(),
        assignedOfficerId: officer.id,
        ...(note ? { note: note.slice(0, 200) } : {}),
      },
    });
    if (changed.count !== 1) {
      const latest = await tx.paymentRecord.findUnique({ where: { id: row.id }, include: paymentInclude });
      if (latest?.status === "PAID") return latest;
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這筆已被處理，請重新整理");
    }
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "RECONCILIATION_CONFIRM",
        entityType: "PaymentRecord",
        entityId: row.id,
        requestId: crypto.randomUUID(),
        safeChanges: {
          planName: row.planName,
          amount: row.amount,
          note: note || undefined,
          assignedOfficerId: officer.id,
          assignedOfficerName: officer.displayName,
        },
      },
    });
    return tx.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude });
  });
  const { tryAutoIssueBlankContract } = await import("../platform/contracts");
  await tryAutoIssueBlankContract(actor.id, saved.id);
  const links = await paymentContractLinks(saved.organizationId);
  return paymentItem(saved, paymentLinkOpts(links, saved.id));
}

async function presentAccountingPayment(paymentId: string, organizationId: string) {
  const links = await paymentContractLinks(organizationId);
  const current = await prisma.paymentRecord.findUniqueOrThrow({ where: { id: paymentId }, include: paymentInclude });
  return paymentItem(current, paymentLinkOpts(links, current.id));
}

/** 03 本案暫存合約草稿。 */
export async function saveAccountingContractDraft(actor: SessionActor, paymentId: string, input: unknown) {
  const { saveCaseContractDraft } = await import("../platform/contracts");
  return saveCaseContractDraft(actor, paymentId, input);
}

/** 03 本案確認合約。成功後仍留在未核付款，待通知發送成功才開 04／06／驗證須知；不寄通知。 */
export async function confirmAccountingContract(actor: SessionActor, paymentId: string, input: unknown) {
  const { confirmCaseBlankContract } = await import("../platform/contracts");
  await confirmCaseBlankContract(actor, paymentId, input);
  const payment = await prisma.paymentRecord.findUnique({ where: { id: paymentId }, select: { organizationId: true } });
  if (!payment) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到付款紀錄");
  return presentAccountingPayment(paymentId, payment.organizationId);
}

/**
 * 03 最後一步：寄本案核帳發約通知。
 * 同一付款去重；已 SENT／MOCKED 不重寄。寄送失敗可重試，成功後才開 04／06／驗證須知。
 */
export async function sendAccountingNotice(actor: SessionActor, paymentId: string, input: unknown) {
  await assertFeature(actor, "payments.reconcile");
  const parsed = paymentAccountingNoticeSchema.parse(input);
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    include: { organization: true },
  });
  if (!payment) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到付款紀錄");
  if (payment.kind === PlanKind.TRAINING) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "教育訓練繳費請到教育訓練核帳");
  if (payment.status === "RECEIPT_RETURNED") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "付款證明已退回，不能繼續發約");
  }
  if (payment.status !== "PAID") {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "請先完成核帳，再發送通知");
  }
  const contract = await prisma.contractRecord.findFirst({
    where: { paymentId: payment.id, status: { not: "VOID" } },
    select: { id: true, status: true, applicationId: true, bodySnapshot: true, fillSnapshot: true, templateId: true, paymentId: true },
  });
  if (!paymentAccountingReadyToNotify({ paymentStatus: payment.status, contractStatus: contract?.status ?? null })) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "請先確認本案合約，再發送通知");
  }
  const { contractOfficialBodyIssue, contractIssueContentIssue, contractFillSnapshotSchema } = await import("@mf/contracts");
  const bodyIssue = contractOfficialBodyIssue(contract?.bodySnapshot ?? "");
  if (bodyIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, bodyIssue);
  const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  const applicant = await prisma.user.findFirst({
    where: { organizationId: payment.organizationId, role: UserRole.APPLICANT, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true },
  });
  const recipientEmail = (snap.success ? snap.data.contactEmail : "")?.trim() || applicant?.email || payment.organization.contactEmail || "";
  if (!recipientEmail) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到本案通知收件信箱");
  const dedupeKey = paymentNoticeDedupeKey(payment.id);
  const existing = await prisma.notificationJob.findUnique({ where: { dedupeKey } });
  if (existing?.status === "SENT" || existing?.status === "MOCKED") {
    return presentAccountingPayment(payment.id, payment.organizationId);
  }
  if (contract) {
    const template = await prisma.contractTemplate.findUnique({ where: { id: contract.templateId }, select: { code: true } });
    const fill = contractFillSnapshotSchema.safeParse(contract.fillSnapshot);
    const contentIssue = contractIssueContentIssue({
      templateCode: template?.code,
      bodyHtml: contract.bodySnapshot,
      fill: fill.success ? fill.data : null,
      items: snap.success ? snap.data.productItems : [],
    });
    if (contentIssue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, contentIssue);
  }
  const subject = parsed.subject?.trim() || "本案已完成核帳與合約確認";
  const job = existing
    ? await prisma.notificationJob.update({
      where: { id: existing.id },
      data: {
        subject,
        body: parsed.body,
        recipientEmail,
        recipientUserId: applicant?.id ?? existing.recipientUserId,
        status: "PENDING",
        lastErrorCode: null,
      },
    })
    : await prisma.notificationJob.create({
      data: {
        dedupeKey,
        type: "CASE_PROGRESS",
        subject,
        body: parsed.body,
        recipientEmail,
        recipientUserId: applicant?.id ?? null,
        applicationId: contract?.applicationId ?? null,
        status: "PENDING",
      },
    });
  const { deliverNotification } = await import("../notifications/mailer");
  try {
    await deliverNotification(getEnv(), job.id);
  } catch (error) {
    const interrupted = await prisma.notificationJob.findUnique({ where: { id: job.id }, select: { status: true } });
    if (interrupted?.status !== "SENT" && interrupted?.status !== "MOCKED") throw error;
    throw new ApiError(502, ErrorCodes.INVALID_TRANSITION, "通知已寄出，但回應中斷，請重新整理確認");
  }
  const latest = await prisma.notificationJob.findUnique({ where: { id: job.id }, select: { status: true } });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "PAYMENT_ACCOUNTING_NOTICE",
      entityType: "PaymentRecord",
      entityId: payment.id,
      requestId: crypto.randomUUID(),
      safeChanges: { paymentId: payment.id, noticeStatus: latest?.status ?? "PENDING" },
    },
  });
  if (latest?.status !== "SENT" && latest?.status !== "MOCKED") {
    throw new ApiError(502, ErrorCodes.INVALID_TRANSITION, "通知尚未寄出，請稍後重試");
  }
  return presentAccountingPayment(payment.id, payment.organizationId);
}

export async function recordPayment(actor: SessionActor, input: PaymentRecordWrite) {
  await assertFeature(actor, "payments.manage");
  const parsed = paymentRecordWriteSchema.parse(input);
  const [plan, organization, alreadySelected] = await Promise.all([
    prisma.servicePlan.findUnique({ where: { id: parsed.planId } }),
    prisma.organization.findUnique({ where: { id: parsed.organizationId } }),
    prisma.paymentRecord.findFirst({
      where: {
        organizationId: parsed.organizationId,
        planId: parsed.planId,
        status: { in: OPEN_STATUSES },
      },
    }),
  ]);
  if (!plan) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到方案");
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  if (alreadySelected) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此業者已選過這個方案，不能重複登錄");
  const saved = await prisma.$transaction(async (tx) => {
    const caseNo = plan.kind === PlanKind.VERIFICATION ? await nextCaseNo(tx) : null;
    return tx.paymentRecord.create({
      data: {
        organizationId: organization.id,
        organizationName: organization.organizationName,
        planId: plan.id,
        planName: plan.name,
        amount: plan.amount,
        kind: plan.kind,
        status: "PAID_PENDING",
        paidAt: new Date(),
        quoteConfirmedAt: new Date(),
        recordedById: actor.id,
        note: parsed.note || "人工登錄未核付款",
        caseNo,
      },
      include: paymentInclude,
    });
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "PAYMENT_RECORD",
      entityType: "PaymentRecord",
      entityId: saved.id,
      requestId: crypto.randomUUID(),
      safeChanges: { organizationId: organization.id, planName: plan.name, amount: plan.amount },
    },
  });
  return paymentItem(saved);
}

export async function myPayments(actor: SessionActor) {
  if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
  await expireOverduePayments();
  await backfillMissingCaseNosOnAcceptDb();
  const [payments, plans, remittance, wizardCategories] = await Promise.all([
    prisma.paymentRecord.findMany({ where: { organizationId: actor.organizationId }, orderBy: { createdAt: "desc" }, include: paymentInclude }),
    prisma.servicePlan.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: planInclude,
    }),
    remittanceInfo(),
    listWizardCategories(true),
  ]);
  const links = await paymentContractLinks(actor.organizationId);
  const items = payments.map((row) => {
    const item = paymentItem(row, paymentLinkOpts(links, row.id));
    // 業者在核定前看不到目錄價；實際金額於管理員核准報價後才揭露。
    if (item.status === "QUOTED") return { ...item, amount: 0 };
    return item;
  });
  const visiblePlans = plans
    .map(planItem)
    .filter((plan) => plan.kind === "VERIFICATION" && planIsVisibleToUser(plan.visibleUserIds, actor.id))
    .map((plan) => ({
      ...plan,
      amount: 0,
      description: redactCatalogPriceText(plan.description),
    }));
  const activeOrder = items.find((item) => paymentAwaitsReceipt(item.status) || item.status === "PAID_PENDING" || item.status === "QUOTED") ?? null;
  return {
    payments: items,
    plans: visiblePlans,
    wizardCategories,
    serviceUnlocked: items.some((item) => item.kind === "VERIFICATION" && item.pipelineUnlocked === true),
    activeOrder,
    remittance,
  };
}

/** 教育訓練：建立訓練方案後直接發匯款單給業者（出現在未付款）。 */
export async function issueTrainingPayment(actor: SessionActor, body: unknown) {
  await assertFeature(actor, "training.manage");
  const parsed = issueTrainingPaymentSchema.parse(body);
  const [plan, organization, open] = await Promise.all([
    prisma.servicePlan.findUnique({ where: { id: parsed.planId } }),
    prisma.organization.findUnique({ where: { id: parsed.organizationId } }),
    prisma.paymentRecord.findFirst({
      where: {
        organizationId: parsed.organizationId,
        planId: parsed.planId,
        status: { in: ["QUOTED", "PENDING", "RECEIPT_RETURNED", "PAID_PENDING"] },
      },
    }),
  ]);
  if (!plan || plan.kind !== PlanKind.TRAINING || !plan.isActive) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到開放中的教育訓練方案");
  }
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  if (open) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此業者已有同一訓練方案的進行中繳費單");
  const now = new Date();
  const remittance = await remittanceInfo();
  const free = plan.amount === 0;
  const saved = await prisma.paymentRecord.create({
    data: free
      ? {
        organizationId: organization.id,
        organizationName: organization.organizationName,
        planId: plan.id,
        planName: plan.name,
        amount: plan.amount,
        kind: PlanKind.TRAINING,
        status: "PAID",
        recordedById: actor.id,
        note: parsed.note || "訓練方案免費，直接核帳",
        quoteConfirmedAt: now,
        accountingConfirmedAt: now,
        paidAt: now,
        paymentMethod: "FREE",
      }
      : {
        organizationId: organization.id,
        organizationName: organization.organizationName,
        planId: plan.id,
        planName: plan.name,
        amount: plan.amount,
        kind: PlanKind.TRAINING,
        status: "PENDING",
        recordedById: actor.id,
        note: parsed.note || "教育訓練開班繳費單",
        quoteConfirmedAt: now,
        dueAt: paymentDueAt(remittance.dueDays, now),
        merchantTradeNo: remittanceSlipNo(now, randomUUID().replaceAll("-", "")),
        remittanceSnapshot: remittanceSnapshotOf(remittance),
      },
    include: paymentInclude,
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "TRAINING_PAYMENT_ISSUE",
      entityType: "PaymentRecord",
      entityId: saved.id,
      requestId: crypto.randomUUID(),
      safeChanges: { organizationId: organization.id, planName: plan.name, amount: plan.amount, status: saved.status },
    },
  });
  return paymentItem(saved);
}

export async function trainingPaymentDesk(actor: SessionActor) {
  await assertFeature(actor, "training.manage");
  await expireOverduePayments();
  const [plans, payments, organizations] = await Promise.all([
    prisma.servicePlan.findMany({ where: { kind: PlanKind.TRAINING }, orderBy: { name: "asc" }, include: planInclude }),
    prisma.paymentRecord.findMany({ where: { kind: PlanKind.TRAINING }, orderBy: { createdAt: "desc" }, include: paymentInclude }),
    prisma.organization.findMany({ orderBy: { organizationName: "asc" }, select: { id: true, organizationName: true } }),
  ]);
  return {
    plans: plans.map(planItem),
    awaitingPayment: payments.filter((row) => paymentAwaitsReceipt(row.status)).map((row) => paymentItem(row)),
    awaitingReconciliation: payments.filter((row) => row.status === "PAID_PENDING").map((row) => paymentItem(row)),
    paid: payments.filter((row) => row.status === "PAID").slice(0, 50).map((row) => paymentItem(row)),
    recentVoid: payments.filter((row) => row.status === "VOID").slice(0, 30).map((row) => paymentItem(row)),
    organizations,
  };
}

export async function confirmTrainingReconciliation(actor: SessionActor, input: unknown) {
  await assertFeature(actor, "training.manage");
  const parsed = paymentActionSchema.parse(input);
  const row = await prisma.paymentRecord.findUnique({ where: { id: parsed.paymentId } });
  if (!row || row.kind !== PlanKind.TRAINING) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到教育訓練付款");
  if (row.status !== "PAID_PENDING") throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這筆不是未核付款");
  const note = parsed.note?.trim();
  const saved = await prisma.$transaction(async (tx) => {
    const changed = await tx.paymentRecord.updateMany({
      where: { id: row.id, status: "PAID_PENDING", kind: PlanKind.TRAINING },
      data: {
        status: "PAID",
        accountingConfirmedAt: new Date(),
        paidAt: row.paidAt ?? new Date(),
        ...(note ? { note: note.slice(0, 200) } : {}),
      },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這筆已被處理，請重新整理");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TRAINING_RECONCILIATION_CONFIRM",
        entityType: "PaymentRecord",
        entityId: row.id,
        requestId: crypto.randomUUID(),
        safeChanges: { planName: row.planName, amount: row.amount, note: note || undefined },
      },
    });
    return tx.paymentRecord.findUniqueOrThrow({ where: { id: row.id }, include: paymentInclude });
  });
  return paymentItem(saved);
}

export async function startCheckout(actor: SessionActor, paymentId: string, _env: Env) {
  const item = await markPaidPending(actor, paymentId);
  return {
    action: "https://payment.local/mock-paid-pending",
    fields: { paymentId: item.id, status: item.status },
  };
}

export async function applyEcpayNotification(env: Env, body: unknown) {
  const settings = await ecpaySettings(env);
  const params = ecpayBody(body);
  const received = params.CheckMacValue ?? "";
  const expected = ecpayCheckMac(params, settings.hashKey, settings.hashIv);
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  if (receivedBytes.length !== expectedBytes.length || !timingSafeEqual(receivedBytes, expectedBytes)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "檢查碼不符");
  }
  if (params.MerchantID !== settings.merchantId) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "商店代號不符");
  const row = await prisma.paymentRecord.findUnique({ where: { merchantTradeNo: params.MerchantTradeNo ?? "" } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到訂單");
  if (params.SimulatePaid === "1" || params.RtnCode !== "1" || !paymentAwaitsReceipt(row.status)) return;
  if (Number(params.TradeAmt) !== row.amount) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "付款金額與方案不符");
  await prisma.paymentRecord.update({
    where: { id: row.id },
    data: {
      status: "PAID_PENDING",
      paidAt: new Date(),
      ecpayTradeNo: (params.TradeNo ?? "").slice(0, 20),
      paymentMethod: (params.PaymentType ?? "").slice(0, 20),
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: row.recordedById,
      action: "PAYMENT_ECPAY",
      entityType: "PaymentRecord",
      entityId: row.id,
      requestId: crypto.randomUUID(),
      safeChanges: { merchantTradeNo: row.merchantTradeNo, amount: row.amount, paymentType: (params.PaymentType ?? "").slice(0, 20) },
    },
  });
}
