/**
 * 案件表列組裝（純函式）。CaseDesk UI 與 vitest 共用，避免側欄／表格兩套邏輯再分叉。
 */
import {
  adminAccountingHoldsCurrentStage,
  applicantCaseProgressLabel,
  contractNeedsRenewalReminder,
  paymentAwaitsReceipt,
  paymentPipelineUnlocked,
  paymentPipelineUnlockInput,
  paymentStaysInAccountingQueue,
  accountingQueueActionLabel,
  paymentStatusLabels,
  verificationSubtypeLabel,
  type ApplicationListItem,
  type PaymentItem,
  type PaymentStatusValue,
  type RenewalCaseItem,
} from "@mf/contracts";
import {
  appContractStatus,
  appInCertificateReview,
  appInLearningQueue,
  appReadyForSecondReviewApproval,
  appReadyForSecondReviewWork,
  paymentBoundToRejectedApplication,
  paymentHasActiveApplication,
  paymentHeldByAdminAccounting,
  portalDraftPipelineOpen,
} from "./desk-counts";

function deskTermDates(app: ApplicationListItem | null | undefined) {
  return {
    issuedOn: app?.startsOnDate ?? app?.issuedOnDate ?? null,
    validUntil: app?.validUntilDate ?? null,
  };
}

function paymentHrefOf(area: "portal" | "admin", payment: PaymentItem | { id?: string; status: PaymentStatusValue } | null | undefined) {
  if (!payment) return null;
  if (area === "admin") {
    if (payment?.status === "QUOTED") return payment.id ? `/admin/payments/quoted?quotePaymentId=${encodeURIComponent(payment.id)}` : null;
    if (payment.status === "PAID_PENDING" || paymentStaysInAccountingQueue({
      paymentStatus: payment.status,
      contractStatus: "contractStatus" in payment ? payment.contractStatus ?? null : null,
      noticeStatus: "noticeStatus" in payment ? payment.noticeStatus ?? null : null,
      noticeRequired: "noticeRequired" in payment ? payment.noticeRequired === true : false,
    })) {
      return payment.id ? `/admin/payments/accounting?paymentId=${payment.id}` : "/admin/payments/accounting";
    }
    return payment.id ? `/admin/payments/unpaid?paymentId=${payment.id}` : "/admin/payments/unpaid";
  }
  if (payment.status === "QUOTED" || payment.status === "PAID" || payment.status === "VOID") return null;
  if (paymentAwaitsReceipt(payment.status)) return "/portal/payments/unpaid";
  if (payment.status === "PAID_PENDING") {
    return payment.id ? `/portal/payments/unpaid?paymentId=${encodeURIComponent(payment.id)}` : null;
  }
  return null;
}
import type { ContractItem } from "../services/types";

type RenewalCaseHint = Pick<RenewalCaseItem, "contractId" | "intentStatus" | "nextRemindOn" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt">;

export type CaseFocus =
  | "all"
  | "quoted"
  | "unpaid"
  | "unsigned"
  | "draft"
  | "supplement"
  | "second-review"
  | "review-result"
  | "learning"
  | "certified"
  | "renewal"
  | "void"
  | "submitted"
  | "payment-review"
  | "certificate-review"
  | "select-plan";

export type DeskKind = "application" | "payment" | "contract";

export type DeskRow = {
  key: string;
  kind: DeskKind;
  organizationId: string;
  organizationName: string;
  taxId: string | null;
  applicationId: string | null;
  applicationStatus: string | null;
  assignedToId: string | null;
  paymentId: string | null;
  applicationNo: string;
  categoryCode: string | null;
  categoryName: string;
  planName: string;
  applyAt: string | null;
  stage: string;
  /** 同一案件可同時落在多個作業佇列，篩選不能只看單一目前階段。 */
  queues: string[];
  paymentLabel: string;
  paymentStatus: string | null;
  contractStatus: string | null;
  noticeStatus: string | null;
  noticeRequired: boolean;
  paymentHref: string | null;
  contractLabel: string;
  contractHref: string | null;
  contractId: string | null;
  certificateNo: string | null;
  issuedOn: string | null;
  validUntil: string | null;
  viewHref: string;
  actionHref: string | null;
  actionLabel: string | null;
  actions: Array<{ href: string; label: string }>;
};

export type StageContext = {
  /** null＝管理員端未知業者基礎課狀態，視為可進未申請 */
  basicPassed: boolean | null;
  requireBasic: boolean;
};

export function adminCaseHref(opts: { paymentId?: string | null; applicationId?: string | null }) {
  if (opts.applicationId) return `/admin/cases/${opts.applicationId}`;
  if (opts.paymentId) return `/admin/cases/${opts.paymentId}`;
  return "/admin/cases";
}

function accountingHoldInput(
  app: ApplicationListItem | null,
  payment: PaymentItem | null,
  contract: ContractItem | null,
) {
  return {
    paymentStatus: payment?.status ?? null,
    contractStatus: contract?.status ?? payment?.contractStatus ?? null,
    noticeStatus: payment?.noticeStatus ?? null,
    noticeRequired: payment?.noticeRequired === true,
    applicationStatus: app?.status ?? null,
  };
}

function appHref(area: "portal" | "admin", item: ApplicationListItem, paymentId?: string | null) {
  if (area === "admin") return adminCaseHref({ paymentId, applicationId: item.id });
  return `/portal/cases`;
}

function pickContract(
  contracts: ContractItem[],
  opts: { applicationId?: string | null; organizationId: string; paymentId?: string | null },
) {
  const { applicationId = null, organizationId, paymentId = null } = opts;
  if (paymentId) {
    return contracts.find((item) => item.paymentId === paymentId && item.status !== "VOID") ?? null;
  }
  if (applicationId) {
    const linked = contracts.find((item) => item.applicationId === applicationId && item.status !== "VOID");
    if (linked) return linked;
  }
  const legacy = contracts.filter(
    (item) => item.organizationId === organizationId && item.status !== "VOID" && !item.applicationId && !item.paymentId,
  );
  return legacy.length === 1 ? legacy[0]! : null;
}

function paymentCategoryCode(payment: PaymentItem): string | null {
  return payment.applicantSnapshot?.categoryCode ?? null;
}

function pickPayment(
  payments: PaymentItem[],
  organizationId: string,
  opts?: {
    applicationId?: string | null;
    categoryCode?: string | null;
    contracts?: ContractItem[];
  },
) {
  const applicationId = opts?.applicationId ?? null;
  const categoryCode = opts?.categoryCode ?? null;
  const contracts = opts?.contracts ?? [];
  if (applicationId) {
    const linked = contracts.find((item) => item.applicationId === applicationId && item.status !== "VOID" && item.paymentId);
    if (linked?.paymentId) {
      const byContract = payments.find((item) => item.id === linked.paymentId);
      if (byContract) return byContract;
    }
  }
  const rows = payments.filter((item) => item.organizationId === organizationId);
  if (categoryCode) {
    const matched = rows.filter((item) => paymentCategoryCode(item) === categoryCode);
    const orderMatched = ["PAID", "PAID_PENDING", "RECEIPT_RETURNED", "PENDING", "QUOTED", "VOID"] as const;
    for (const status of orderMatched) {
      const hit = matched.find((item) => item.status === status);
      if (hit) return hit;
    }
    if (matched[0]) return matched[0];
  }
  const order = ["PAID", "PAID_PENDING", "RECEIPT_RETURNED", "PENDING", "QUOTED", "VOID"] as const;
  for (const status of order) {
    const hit = rows.find((item) => item.status === status);
    if (hit) return hit;
  }
  return rows[0] ?? null;
}

function linkedActiveApplication(
  apps: ApplicationListItem[],
  applicationId: string | null | undefined,
): ApplicationListItem | null {
  if (!applicationId) return null;
  const app = apps.find((item) => item.id === applicationId) ?? null;
  if (!app || app.status === "REJECTED") return null;
  return app;
}

function isVerificationPayment(payment: PaymentItem) {
  return (payment.kind ?? "VERIFICATION") === "VERIFICATION";
}

function contractPreparedForPayment(payment: PaymentItem | null, contract: ContractItem | null) {
  // 業者 myContracts 不含 PREPARED 全文，改認付款列上的 contractPrepared。
  return Boolean(
    payment?.contractPrepared
    || contract?.status === "PREPARED",
  );
}

function applicantPipelineOpen(
  payment: PaymentItem | null,
  contract: ContractItem | null,
  app: ApplicationListItem | null,
) {
  if (!payment) return false;
  return payment.pipelineUnlocked === true || paymentPipelineUnlocked(
    paymentPipelineUnlockInput(payment, contract?.status ?? payment.contractStatus ?? null, app?.status ?? null),
  );
}

function readyForApplicationPipeline(
  payment: PaymentItem | null,
  contract: ContractItem | null,
  hasActiveApp: boolean,
) {
  return Boolean(
    payment?.status === "PAID"
    && !hasActiveApp
    && applicantPipelineOpen(payment, contract, null),
  );
}

export function businessStage(
  area: "portal" | "admin",
  app: ApplicationListItem | null,
  payment: PaymentItem | null,
  contract: ContractItem | null,
  reminderDays: number,
  ctx: StageContext,
  renewalCases: RenewalCaseHint[] = [],
) {
  if (app?.status === "REJECTED") return "未成立";
  if (payment?.status === "VOID") return "未成立";
  if (payment?.status === "QUOTED") return "未核案件";
  if (payment?.status === "PENDING") return "未付款";
  if (payment?.status === "RECEIPT_RETURNED") return "未付款";
  if (payment?.status === "PAID_PENDING") return area === "portal" ? "已付款" : "未核付款";
  if (payment && adminAccountingHoldsCurrentStage(accountingHoldInput(app, payment, contract))) {
    return area === "portal" ? "已付款" : "未核付款";
  }
  if (contract && contractNeedsRenewalReminder(contract, renewalCases, new Date(), reminderDays)) return "續約提醒";
  if (!app && readyForApplicationPipeline(payment, contract, false)) {
    return "未申請";
  }
  if (!app) {
    if (contract?.status === "ISSUED") {
      if (area === "portal" && !applicantPipelineOpen(payment, contract, app)) return "已付款";
      return "未簽約";
    }
    if (contract?.status === "PENDING_SEAL") return area === "portal" ? "未核簽約" : "未核合約";
    if (payment?.status === "PAID") return area === "portal" ? "已付款" : "未核付款";
    return "—";
  }
  if (app.status === "DRAFT") {
    if (area === "portal" && payment && !applicantPipelineOpen(payment, contract, app) && app.sourceSystem !== "renewal") {
      return "已付款";
    }
    return "未申請";
  }
  if (app.status === "NEED_SUPPLEMENT") return "未補件";
  if (app.status === "SUPPLEMENT_REVIEW") return area === "portal" ? "等待補件審核" : "未核補件";
  if (app.status === "SUBMITTED" || app.status === "INITIAL_REVIEW") return "未核申請";
  if (app.status === "SECOND_REVIEW" || app.status === "FINAL_REVIEW") return area === "portal" ? "未複審" : "未核複審";
  if (app.certificateNo || app.certificateIssued) return area === "portal" ? "已核證" : "已發證";
  if (app.status === "APPROVED" && !app.certificateNo) {
    // 申請通過後仍依合約狀態列出並行待辦；證書由發送證書頁獨立處理。
    if (contract?.status === "PREPARED") return area === "portal" ? (applicantCaseProgressLabel(app) ?? "已複審") : "未申請";
    if (contract?.status === "ISSUED") return "未簽約";
    if (contract?.status === "PENDING_SEAL") return area === "portal" ? "未核簽約" : "未核合約";
    if (contract?.status === "SIGNED" || contract?.status === "RENEWED") {
      if (area === "portal") return applicantCaseProgressLabel(app) ?? "已複審";
      return app.learningReportedAt && app.learningComplete === true ? "未核證書" : "未學習";
    }
    return area === "portal" ? (applicantCaseProgressLabel(app) ?? "已複審") : "未學習";
  }
  return "—";
}

/** 同一案件可同時出現在多個待辦；篩選與目前階段分開計算。 */
export function caseQueues(
  area: "portal" | "admin",
  app: ApplicationListItem | null,
  payment: PaymentItem | null,
  contract: ContractItem | null,
  reminderDays: number,
  ctx: StageContext,
  renewalCases: RenewalCaseHint[] = [],
) {
  const queues: string[] = [];
  const add = (label: string) => {
    if (!queues.includes(label)) queues.push(label);
  };
  if (app?.status === "REJECTED" || payment?.status === "VOID") {
    add("未成立");
    return queues;
  }
  if (payment?.status === "QUOTED") add("未核案件");
  if (payment?.status === "PENDING") add("未付款");
  if (payment?.status === "RECEIPT_RETURNED") add("未付款");
  if (payment?.status === "PAID_PENDING") {
    add(area === "portal" ? "已付款" : "未核付款");
    return queues;
  }
  if (payment && adminAccountingHoldsCurrentStage(accountingHoldInput(app, payment, contract))) {
    add(area === "portal" ? "已付款" : "未核付款");
    return queues;
  }
  if (payment?.status === "PAID" && (!app || app.status === "DRAFT") && applicantPipelineOpen(payment, contract, app)) add("未申請");
  if (contract?.status === "ISSUED" && (area === "admin" || applicantPipelineOpen(payment, contract, app) || Boolean(app && app.status !== "DRAFT"))) add("未簽約");
  if (contract?.status === "PENDING_SEAL") add(area === "portal" ? "未核簽約" : "未核合約");
  if (app?.status === "SUBMITTED" || app?.status === "INITIAL_REVIEW") add("未核申請");
  if (app?.status === "NEED_SUPPLEMENT") add("未補件");
  if (area === "admin" && app?.status === "SUPPLEMENT_REVIEW") add("未核補件");
  const contractStatus = app ? appContractStatus(app, contract ? [contract] : []) : (contract?.status ?? null);
  const inSecondReviewNode = Boolean(app && (
    appReadyForSecondReviewWork({ ...app, contractStatus }, contract ? [contract] : [])
    || appReadyForSecondReviewApproval({ ...app, contractStatus }, contract ? [contract] : [])
  ));
  if (inSecondReviewNode) add(area === "portal" ? "未複審" : "未核複審");
  const certified = Boolean(app?.certificateNo || app?.certificateIssued);
  if (app?.status === "APPROVED" && area === "portal") add("查核結果");
  if (app && appInLearningQueue(app)) {
    add("未學習");
  }
  if (app && appInCertificateReview(app)) {
    add("未核證書");
  }
  if (certified) add(area === "portal" ? "查核結果" : "已發證");
  if (contract && contractNeedsRenewalReminder(contract, renewalCases, new Date(), reminderDays)) add("續約提醒");
  if (!queues.length) add(businessStage(area, app, payment, contract, reminderDays, ctx, renewalCases));
  return queues;
}

function paymentDisplay(payment: PaymentItem | null) {
  if (!payment) return { label: "—", href: null as string | null };
  return {
    label: paymentStatusLabels[payment.status as PaymentStatusValue]?.label ?? payment.status,
    href: null as string | null,
  };
}

function contractLabelOf(area: "portal" | "admin", contract: ContractItem | null) {
  if (!contract) return "—";
  if (contract.status === "PREPARED") return "已確認內容";
  if (contract.status === "ISSUED") return "未簽約";
  if (contract.status === "PENDING_SEAL") return area === "portal" ? "未核簽約" : "未核合約";
  if (contract.status === "SIGNED") return "已簽約";
  if (contract.status === "RENEWED") return "已續約";
  if (contract.status === "NOT_RENEWED") return "未續約";
  return "已收回";
}

function contractHrefOf(area: "portal" | "admin", contract: ContractItem | null) {
  if (!contract) return null;
  return area === "portal" ? `/portal/contracts/${contract.id}` : `/admin/contracts/issued/${contract.id}`;
}

function fromApplication(
  area: "portal" | "admin",
  app: ApplicationListItem,
  payments: PaymentItem[],
  contracts: ContractItem[],
  reminderDays: number,
  ctx: StageContext,
  renewalCases: RenewalCaseHint[] = [],
): DeskRow {
  const contractByApp = pickContract(contracts, { applicationId: app.id, organizationId: app.organizationId });
  const payment = app.status === "REJECTED"
    ? (contractByApp?.paymentId
      ? payments.find((item) => item.id === contractByApp.paymentId) ?? null
      : null)
    : pickPayment(payments, app.organizationId, {
      applicationId: app.id,
      categoryCode: app.categoryCode,
      contracts,
    });
  const contract = (payment
    ? pickContract(contracts, {
        applicationId: app.id,
        organizationId: app.organizationId,
        paymentId: payment.id,
      })
    : null) ?? contractByApp;
  const stage = businessStage(area, app, payment, contract, reminderDays, ctx, renewalCases);
  const pay = paymentDisplay(payment);
  return {
    key: `app-${app.id}`,
    kind: "application",
    organizationId: app.organizationId,
    organizationName: app.organizationName,
    taxId: app.taxId,
    applicationId: app.id,
    applicationStatus: app.status,
    assignedToId: app.assignedToId,
    paymentId: payment?.id ?? null,
    applicationNo: app.applicationNo ?? payment?.caseNo ?? "—",
    categoryCode: app.categoryCode,
    categoryName: verificationSubtypeLabel({
      categoryCode: app.categoryCode,
      categoryName: app.categoryName,
      wizardCardId: payment?.applicantSnapshot?.wizardCardId,
      planSummaryLabel: payment?.applicantSnapshot?.planSummaryLabel,
      planName: payment?.planName,
      verificationChecks: payment?.applicantSnapshot?.verificationChecks,
    }),
    planName: payment?.planName ?? "—",
    applyAt: app.submittedAt,
    stage,
    queues: caseQueues(area, app, payment, contract, reminderDays, ctx, renewalCases),
    paymentLabel: pay.label,
    paymentStatus: payment?.status ?? null,
    contractStatus: contract?.status ?? payment?.contractStatus ?? null,
    noticeStatus: payment?.noticeStatus ?? null,
    noticeRequired: payment?.noticeRequired === true,
    paymentHref: paymentHrefOf(area, payment),
    contractLabel: contractLabelOf(area, contract),
    contractHref: contractHrefOf(area, contract),
    contractId: contract?.id ?? null,
    certificateNo: app.certificateNo,
    ...deskTermDates(app),
    viewHref: appHref(area, app, payment?.id),
    actionHref: area === "portal" && app.status === "DRAFT"
      ? `/portal/applications/${app.id}/edit`
      : area === "admin" && payment?.status === "PAID_PENDING"
        ? `/admin/payments/accounting?paymentId=${payment.id}`
        : area === "portal" && payment && paymentAwaitsReceipt(payment.status)
          ? "/portal/payments/unpaid"
          : null,
    actionLabel: area === "portal" && app.status === "DRAFT"
      ? "填寫申請"
      : area === "admin" && payment?.status === "PAID_PENDING"
        ? "核帳"
        : area === "portal" && payment && paymentAwaitsReceipt(payment.status)
          ? (payment.status === "RECEIPT_RETURNED" ? "重新上傳" : "立即繳費")
          : null,
    actions: [],
  };
}

function fromPayment(
  area: "portal" | "admin",
  payment: PaymentItem,
  apps: ApplicationListItem[],
  contracts: ContractItem[],
  reminderDays: number,
  ctx: StageContext,
  renewalCases: RenewalCaseHint[] = [],
): DeskRow {
  const contract = pickContract(contracts, {
    organizationId: payment.organizationId,
    paymentId: payment.id,
  });
  const app = linkedActiveApplication(apps, contract?.applicationId);
  const stage = businessStage(area, app, payment, contract, reminderDays, ctx, renewalCases);
  const canStartApply = area === "portal" && stage === "未申請" && !app;
  const goLearn = false;
  return {
    key: `pay-${payment.id}`,
    kind: "payment",
    organizationId: payment.organizationId,
    organizationName: payment.organizationName,
    taxId: payment.applicantSnapshot?.taxId ?? null,
    applicationId: app?.id ?? null,
    applicationStatus: app?.status ?? null,
    assignedToId: app?.assignedToId ?? null,
    paymentId: payment.id,
    applicationNo: app?.applicationNo ?? payment.caseNo ?? "—",
    categoryCode: app?.categoryCode ?? payment.applicantSnapshot?.categoryCode ?? null,
    categoryName: verificationSubtypeLabel({
      categoryCode: app?.categoryCode ?? payment.applicantSnapshot?.categoryCode,
      categoryName: app?.categoryName,
      wizardCardId: payment.applicantSnapshot?.wizardCardId,
      planSummaryLabel: payment.applicantSnapshot?.planSummaryLabel,
      planName: payment.planName,
      verificationChecks: payment.applicantSnapshot?.verificationChecks,
    }),
    planName: payment.planName,
    applyAt: app?.submittedAt ?? null,
    stage,
    queues: caseQueues(area, app, payment, contract, reminderDays, ctx, renewalCases),
    paymentLabel: paymentStatusLabels[payment.status].label,
    paymentStatus: payment.status,
    contractStatus: contract?.status ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
    paymentHref: paymentHrefOf(area, payment),
    contractLabel: contractLabelOf(area, contract),
    contractHref: contractHrefOf(area, contract),
    contractId: contract?.id ?? null,
    certificateNo: app?.certificateNo ?? null,
    ...deskTermDates(app),
    viewHref: area === "portal"
      ? (payment.status === "VOID" ? `/portal/void/${payment.id}` : "/portal/cases")
      : adminCaseHref({ paymentId: payment.id, applicationId: app?.id }),
    actionHref      : area === "admin" && paymentStaysInAccountingQueue({
      paymentStatus: payment.status,
      contractStatus: contract?.status ?? payment.contractStatus ?? null,
      noticeStatus: payment.noticeStatus ?? null,
      noticeRequired: payment.noticeRequired === true,
    })
      ? `/admin/payments/accounting?paymentId=${payment.id}`
      : area === "admin" && payment.status === "QUOTED"
        ? `/admin/payments/quoted?quotePaymentId=${encodeURIComponent(payment.id)}`
        : area === "portal" && paymentAwaitsReceipt(payment.status)
          ? "/portal/payments/unpaid"
          : canStartApply
            ? "/portal/applications/new"
            : goLearn
              ? "/portal/training/basic"
              : null,
    actionLabel: area === "admin" && paymentStaysInAccountingQueue({
      paymentStatus: payment.status,
      contractStatus: contract?.status ?? payment.contractStatus ?? null,
      noticeStatus: payment.noticeStatus ?? null,
      noticeRequired: payment.noticeRequired === true,
    })
      ? accountingQueueActionLabel({
        paymentStatus: payment.status,
        contractStatus: contract?.status ?? payment.contractStatus ?? null,
        noticeStatus: payment.noticeStatus ?? null,
        noticeRequired: payment.noticeRequired === true,
      })
      : area === "admin" && payment.status === "PAID" && !app
        ? "查看申請進度"
      : area === "admin" && payment.status === "QUOTED"
        ? "查看申請並報價"
      : area === "portal" && paymentAwaitsReceipt(payment.status)
        ? (payment.status === "RECEIPT_RETURNED" ? "重新上傳" : "立即繳費")
        : canStartApply
          ? "申請"
          : goLearn
            ? "去基礎課"
            : null,
    actions: [],
  };
}

function fromContract(
  area: "portal" | "admin",
  contract: ContractItem,
  apps: ApplicationListItem[],
  payments: PaymentItem[],
  reminderDays: number,
  ctx: StageContext,
  renewalCases: RenewalCaseHint[] = [],
): DeskRow {
  const app = linkedActiveApplication(apps, contract.applicationId);
  const payment = (contract.paymentId
    ? payments.find((item) => item.id === contract.paymentId)
    : null)
    ?? pickPayment(payments, contract.organizationId, {
      applicationId: app?.id ?? null,
      categoryCode: app?.categoryCode ?? null,
    });
  const stage = businessStage(area, app, payment, contract, reminderDays, ctx, renewalCases);
  const pay = paymentDisplay(payment);
  const contractHref = contractHrefOf(area, contract);
  const canStartApply = area === "portal" && stage === "未申請" && !app;
  const goLearn = false;
  return {
    key: `con-${contract.id}`,
    kind: "contract",
    organizationId: contract.organizationId,
    organizationName: contract.organizationName,
    taxId: app?.taxId ?? null,
    applicationId: app?.id ?? null,
    applicationStatus: app?.status ?? null,
    assignedToId: app?.assignedToId ?? null,
    paymentId: payment?.id ?? contract.paymentId ?? null,
    applicationNo: app?.applicationNo ?? payment?.caseNo ?? "—",
    categoryCode: app?.categoryCode ?? payment?.applicantSnapshot?.categoryCode ?? null,
    categoryName: verificationSubtypeLabel({
      categoryCode: app?.categoryCode ?? payment?.applicantSnapshot?.categoryCode,
      categoryName: app?.categoryName,
      wizardCardId: payment?.applicantSnapshot?.wizardCardId,
      planSummaryLabel: payment?.applicantSnapshot?.planSummaryLabel,
      planName: payment?.planName,
      verificationChecks: payment?.applicantSnapshot?.verificationChecks,
    }),
    planName: payment?.planName ?? "—",
    applyAt: app?.submittedAt ?? null,
    stage,
    queues: caseQueues(area, app, payment, contract, reminderDays, ctx, renewalCases),
    paymentLabel: pay.label,
    paymentStatus: payment?.status ?? null,
    contractStatus: contract.status,
    noticeStatus: payment?.noticeStatus ?? null,
    noticeRequired: payment?.noticeRequired === true,
    paymentHref: paymentHrefOf(area, payment),
    contractLabel: contractLabelOf(area, contract),
    contractHref,
    contractId: contract.id,
    certificateNo: app?.certificateNo ?? null,
    ...deskTermDates(app),
    viewHref: area === "portal"
      ? "/portal/cases"
      : adminCaseHref({ paymentId: payment?.id ?? contract.paymentId, applicationId: app?.id }),
    actionHref: contract.status === "ISSUED" || contract.status === "PENDING_SEAL"
      ? contractHref
      : canStartApply
        ? "/portal/applications/new"
        : goLearn
          ? "/portal/training/basic"
          : contractHref,
    actionLabel: contract.status === "ISSUED"
      ? (area === "portal" ? "簽約" : "預覽合約")
      : contract.status === "PENDING_SEAL"
        ? (area === "portal" ? "查看合約" : "核對用印")
      : canStartApply
        ? "申請"
        : goLearn
          ? "去基礎課"
          : area === "portal"
            ? "查看合約"
            : "預覽合約",
    actions: [],
  };
}

function adminActionsOf(row: DeskRow): Array<{ href: string; label: string }> {
  const actions: Array<{ href: string; label: string }> = [];
  const add = (label: string, href: string | null | undefined) => {
    if (!href || actions.some((item) => item.label === label)) return;
    actions.push({ href, label });
  };
  const queues = row.queues ?? [];
  if (queues.includes("未核案件") && row.paymentId) add("查看申請並報價", `/admin/payments/quoted?quotePaymentId=${encodeURIComponent(row.paymentId)}`);
  if (queues.includes("未付款") && row.paymentId) add("展延期限／未成立", `/admin/payments/unpaid?paymentId=${row.paymentId}`);
  if (queues.includes("未核付款") && row.paymentId) {
    add(accountingQueueActionLabel({
      paymentStatus: row.paymentStatus,
      contractStatus: row.contractStatus,
      noticeStatus: row.noticeStatus,
      noticeRequired: row.noticeRequired,
    }), `/admin/payments/accounting?paymentId=${row.paymentId}`);
  }
  if (queues.includes("未申請")) {
    add("查看申請進度", row.applicationId ? `/admin/applications/${row.applicationId}` : (row.paymentId ? `/admin/cases/${row.paymentId}` : "/admin/work/unapplied"));
  }
  if (row.paymentId && !row.contractId && row.paymentLabel === "已付款" && !queues.includes("未核付款")) {
    add("補產空白合約", `/admin/contracts/issue?paymentId=${row.paymentId}`);
  }
  if (queues.includes("未簽約") && row.contractId) add("查看合約", `/admin/contracts/issued/${row.contractId}`);
  if (queues.includes("未核申請") && row.applicationId) add("審查申請", `/admin/applications/${row.applicationId}`);
  if (queues.includes("未核合約") && row.contractId) add("審核合約", `/admin/contracts/issued/${row.contractId}`);
  if (queues.includes("未補件") && row.applicationId) add("查看案件", `/admin/applications/${row.applicationId}`);
  if (queues.includes("未核補件") && row.applicationId) add("審核補件", `/admin/applications/${row.applicationId}`);
  if (queues.includes("未核複審") && row.applicationId) {
    add(row.applicationStatus === "FINAL_REVIEW" ? "審核查核結果" : "安排查核", `/admin/applications/${row.applicationId}`);
  }
  if (queues.includes("未學習") && row.paymentId) add("查看考試結果", `/admin/training/quiz-mail?paymentId=${encodeURIComponent(row.paymentId)}`);
  if (queues.includes("未核證書") && row.applicationId) add("核發證書", `/admin/certificates/${row.applicationId}`);
  if (queues.includes("已發證") && row.applicationId) add("查看證書", `/admin/certificates/${row.applicationId}`);
  return actions;
}

export function officerReviewActionLabel(input: {
  role?: string | null;
  userId?: string | null;
  assignedToId?: string | null;
  defaultLabel: string;
}) {
  if (input.role === "CASE_OFFICER" && input.assignedToId && input.assignedToId !== input.userId) return "查看案件";
  return input.defaultLabel;
}

const PORTAL_QUEUE_FOCUSES = new Set<CaseFocus>([
  "unpaid",
  "draft",
  "unsigned",
  "supplement",
  "second-review",
  "review-result",
  "learning",
  "certified",
  "renewal",
  "void",
]);

/** 操作頁唯一快捷：依所在佇列決定，不看案件列目前階段。 */
export function portalQueueShortcut(focus: CaseFocus, row: DeskRow): { href: string; label: string } | null {
  switch (focus) {
    case "unpaid":
      return row.paymentId
        ? { label: row.paymentStatus === "RECEIPT_RETURNED" ? "重新上傳" : "立即繳費", href: `/portal/payments/unpaid?paymentId=${encodeURIComponent(row.paymentId)}` }
        : null;
    case "draft":
      if (row.applicationId) return { label: "提交申請", href: `/portal/applications/${row.applicationId}/edit` };
      if (row.paymentId) return { label: "提交申請", href: `/portal/applications/new?paymentId=${encodeURIComponent(row.paymentId)}` };
      return null;
    case "unsigned":
      return row.contractId ? { label: "立即簽約", href: `/portal/contracts/${row.contractId}` } : null;
    case "supplement":
      return row.applicationId ? { label: "立即補件", href: `/portal/applications/${row.applicationId}/edit` } : null;
    case "second-review":
      return row.applicationId ? { label: "查詢通知", href: `/portal/work/second-review?applicationId=${encodeURIComponent(row.applicationId)}` } : null;
    case "review-result":
      return row.applicationId
        ? { label: "查詢結果", href: `/portal/work/review-result?applicationId=${encodeURIComponent(row.applicationId)}` }
        : null;
    case "learning": {
      const params = new URLSearchParams();
      if (row.paymentId) params.set("paymentId", row.paymentId);
      if (row.applicationId) params.set("applicationId", row.applicationId);
      const query = params.toString();
      return { label: "參加測驗", href: `/portal/work/learning${query ? `?${query}` : ""}` };
    }
    case "certified":
      return null;
    case "renewal": {
      const params = new URLSearchParams();
      if (row.contractId) params.set("contractId", row.contractId);
      if (row.applicationId) params.set("applicationId", row.applicationId);
      if (row.paymentId) params.set("paymentId", row.paymentId);
      const query = params.toString();
      return { label: "回復意願", href: `/portal/renewals${query ? `?${query}` : ""}` };
    }
    case "void": {
      const params = new URLSearchParams();
      if (row.paymentId) params.set("voidPaymentId", row.paymentId);
      if (row.applicationId) params.set("voidApplicationId", row.applicationId);
      const query = params.toString();
      return { label: "重選方案", href: `/portal/payments${query ? `?${query}` : ""}` };
    }
    default:
      return null;
  }
}

function withDeskActions(area: "portal" | "admin", row: DeskRow, focus: CaseFocus): DeskRow {
  if (area === "portal" && PORTAL_QUEUE_FOCUSES.has(focus)) {
    const shortcut = portalQueueShortcut(focus, row);
    const actions = shortcut ? [shortcut] : [];
    return {
      ...row,
      actions,
      actionHref: shortcut?.href ?? null,
      actionLabel: shortcut?.label ?? null,
    };
  }
  const actions = area === "admin"
    ? adminActionsOf(row)
    : (row.actionHref && row.actionLabel ? [{ href: row.actionHref, label: row.actionLabel }] : []);
  return {
    ...row,
    actions,
    actionHref: actions[0]?.href ?? row.actionHref,
    actionLabel: actions[0]?.label ?? row.actionLabel,
  };
}

export function buildDeskRows(
  area: "portal" | "admin",
  focus: CaseFocus,
  apps: ApplicationListItem[],
  payments: PaymentItem[],
  contracts: ContractItem[],
  reminderDays: number,
  ctx: StageContext,
  renewalCases: RenewalCaseHint[] = [],
): DeskRow[] {
  const now = new Date();
  const mapPay = (item: PaymentItem) => withDeskActions(area, fromPayment(area, item, apps, contracts, reminderDays, ctx, renewalCases), focus);
  const mapApp = (item: ApplicationListItem) => withDeskActions(area, fromApplication(area, item, payments, contracts, reminderDays, ctx, renewalCases), focus);
  const mapCon = (item: ContractItem) => withDeskActions(area, fromContract(area, item, apps, payments, reminderDays, ctx, renewalCases), focus);
  const verificationPayments = payments.filter(isVerificationPayment);
  switch (focus) {
    case "select-plan":
      return [];
    case "quoted":
      return verificationPayments.filter((item) => item.status === "QUOTED").map(mapPay);
    case "unpaid":
      return verificationPayments.filter((item) => paymentAwaitsReceipt(item.status)).map(mapPay);
    case "payment-review":
      return verificationPayments.filter((item) => paymentStaysInAccountingQueue({
        paymentStatus: item.status,
        contractStatus: contracts.find((row) => row.paymentId === item.id && row.status !== "VOID")?.status ?? item.contractStatus ?? null,
        noticeStatus: item.noticeStatus ?? null,
        noticeRequired: item.noticeRequired === true,
      })).map(mapPay);
    case "unsigned":
      return contracts.filter((item) => {
        if (item.status !== "ISSUED") return false;
        const payment = item.paymentId ? payments.find((row) => row.id === item.paymentId) ?? null : null;
        if (area === "admin") {
          if (!item.paymentId || !payment) return true;
          return !paymentHeldByAdminAccounting(payment, contracts, apps, payments);
        }
        if (!payment) return true;
        const app = apps.find((row) => row.id === item.applicationId) ?? null;
        if (paymentHeldByAdminAccounting(payment, contracts, apps, payments)) return false;
        return applicantPipelineOpen(payment, item, app);
      }).map(mapCon);
    case "renewal":
      return contracts
        .filter((item) => contractNeedsRenewalReminder(item, renewalCases, now, reminderDays))
        .map(mapCon);
    case "draft": {
      const drafts = apps.filter((item) => item.status === "DRAFT").map(mapApp);
      // 已核帳且本案合約已確認發出、還沒有進行中申請：驗證須知不擋開表。
      const paidWaiting = verificationPayments
        .filter((item) => item.status === "PAID")
        .filter((item) => {
          const contract = contracts.find((row) => row.paymentId === item.id && row.status !== "VOID") ?? null;
          return item.pipelineUnlocked === true || paymentPipelineUnlocked(
            paymentPipelineUnlockInput(item, contract?.status ?? item.contractStatus ?? null, null),
          );
        })
        .filter((item) => !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps, payments))
        .filter((item) => !paymentBoundToRejectedApplication(item, contracts, apps))
        .filter((item) => area !== "admin" || !paymentHeldByAdminAccounting(item, contracts, apps, payments))
        .map(mapPay);
      const visibleDrafts = area === "admin"
        ? drafts.filter((row) => {
          const payment = payments.find((item) => item.id === row.paymentId) ?? null;
          return !payment || !paymentHeldByAdminAccounting(payment, contracts, apps, payments);
        })
        : drafts.filter((row) => {
          const app = apps.find((item) => item.id === row.applicationId);
          return !app || portalDraftPipelineOpen(app, payments, contracts);
        });
      return [...paidWaiting, ...visibleDrafts];
    }
    case "supplement":
      return apps.filter((item) => area === "portal" ? item.status === "NEED_SUPPLEMENT" : item.status === "SUPPLEMENT_REVIEW").map(mapApp);
    case "submitted":
      return apps
        .filter((item) => item.status === "SUBMITTED" || item.status === "INITIAL_REVIEW")
        .map(mapApp);
    case "second-review":
      return apps
        .filter((item) => area === "portal"
          ? (item.status === "SECOND_REVIEW" || item.status === "FINAL_REVIEW")
          : appReadyForSecondReviewWork(item, contracts) || appReadyForSecondReviewApproval(item, contracts))
        .map(mapApp);
    case "review-result":
      return apps
        .filter((item) => item.status === "APPROVED")
        .map(mapApp)
        .map((row) => area === "portal"
          ? row
          : {
            ...row,
            actionHref: row.applicationId ? `/admin/applications/${row.applicationId}` : row.actionHref,
            actionLabel: row.actionLabel ?? "打開案件",
          });
    case "certificate-review":
      return apps
        .filter((item) => appInCertificateReview(item))
        .map(mapApp);
    case "certified":
      // 核發證書＝已有證書編號，可下載 PDF（不含尚未發證的查核結果）。
      return apps
        .filter((item) => Boolean(item.certificateNo) || item.certificateIssued === true)
        .map(mapApp)
        .map((row) => area === "portal"
          ? row
          : {
            ...row,
            actionHref: row.applicationId ? adminCaseHref({ paymentId: row.paymentId, applicationId: row.applicationId }) : row.actionHref,
            actionLabel: row.actionLabel ?? "打開案件",
          });
    case "void":
      return [
        ...verificationPayments.filter((item) => item.status === "VOID").map(mapPay),
        ...apps.filter((item) => item.status === "REJECTED").map(mapApp),
      ];
    case "learning":
      return apps
        .filter((item) => appInLearningQueue(item))
        .map(mapApp)
        .map((row) => area === "portal"
          ? row
          : {
            ...row,
            actionHref: `/admin/training/quiz-mail${row.paymentId ? `?paymentId=${encodeURIComponent(row.paymentId)}` : ""}`,
            actionLabel: "查看考試結果",
            actions: [{ href: `/admin/training/quiz-mail${row.paymentId ? `?paymentId=${encodeURIComponent(row.paymentId)}` : ""}`, label: "查看考試結果" }],
          });
    case "all":
    default: {
      const openPaymentRows = verificationPayments
        .filter((item) => item.status === "QUOTED" || paymentAwaitsReceipt(item.status) || item.status === "PAID_PENDING")
        .map(mapPay);
      const paidReadyRows = verificationPayments
        .filter((item) => {
          if (item.status !== "PAID") return false;
          if (paymentBoundToRejectedApplication(item, contracts, apps)) return false;
          return !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps, payments);
        })
        .map(mapPay);
      const appRows = apps.map(mapApp);
      return [...openPaymentRows, ...paidReadyRows, ...appRows];
    }
  }
}
