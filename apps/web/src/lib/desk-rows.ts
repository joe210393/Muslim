/**
 * 案件表列組裝（純函式）。CaseDesk UI 與 vitest 共用，避免側欄／表格兩套邏輯再分叉。
 */
import {
  contractNeedsRenewalReminder,
  paymentAwaitsReceipt,
  paymentStatusLabels,
  verificationSubtypeLabel,
  type ApplicationListItem,
  type PaymentItem,
  type PaymentStatusValue,
  type RenewalCaseItem,
} from "@mf/contracts";
import { paymentHasActiveApplication } from "./desk-counts";

function paymentHrefOf(area: "portal" | "admin", payment: { status: PaymentStatusValue } | null | undefined) {
  if (!payment) return null;
  if (area === "admin") return "/admin/payments/reconciliation";
  if (payment.status === "QUOTED" || payment.status === "PAID" || payment.status === "VOID") return null;
  if (paymentAwaitsReceipt(payment.status) || payment.status === "PAID_PENDING") return "/portal/payments/unpaid";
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
  applicationNo: string;
  categoryCode: string | null;
  categoryName: string;
  planName: string;
  applyAt: string | null;
  stage: string;
  paymentLabel: string;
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
};

export type StageContext = {
  /** null＝管理員端未知業者基礎課狀態，視為可進未申請 */
  basicPassed: boolean | null;
  requireBasic: boolean;
};

function appHref(area: "portal" | "admin", item: ApplicationListItem) {
  if (area === "admin") return `/admin/applications/${item.id}`;
  if (item.status === "DRAFT" || item.status === "NEED_SUPPLEMENT") return `/portal/applications/${item.id}/edit`;
  return `/portal/applications/${item.id}`;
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

function readyForApplicationPipeline(
  payment: PaymentItem | null,
  contract: ContractItem | null,
  hasActiveApp: boolean,
) {
  // 須已核帳且承辦已確認合約內容（PREPARED）。
  return Boolean(payment?.status === "PAID" && contractPreparedForPayment(payment, contract) && !hasActiveApp);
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
  if (payment?.status === "RECEIPT_RETURNED") return "待補繳費證明";
  if (payment?.status === "PAID_PENDING") return "未核付款";
  if (contract && contractNeedsRenewalReminder(contract, renewalCases, new Date(), reminderDays)) return "續約提醒";
  const preparedOrBeyond = contractPreparedForPayment(payment, contract)
    || contract?.status === "ISSUED"
    || contract?.status === "PENDING_SEAL"
    || contract?.status === "SIGNED"
    || contract?.status === "RENEWED";
  if (!app && payment?.status === "PAID" && !preparedOrBeyond) {
    return "待確認合約";
  }
  if (!app && readyForApplicationPipeline(payment, contract, false)) {
    if (ctx.requireBasic && ctx.basicPassed === false) return "未學習";
    return "未申請";
  }
  if (!app) {
    if (contract?.status === "ISSUED") return area === "portal" ? "未簽約" : "未核合約";
    if (contract?.status === "PENDING_SEAL") return "未核簽約";
    if (payment?.status === "PAID") return "待確認合約";
    return "—";
  }
  if (app.status === "DRAFT") return "未申請";
  if (app.status === "NEED_SUPPLEMENT") return area === "portal" ? "未補件" : "未核補件";
  if (app.status === "SUBMITTED" || app.status === "INITIAL_REVIEW") return "未核申請";
  if (app.status === "SECOND_REVIEW") return area === "portal" ? "未複審" : "未核複審";
  if (app.status === "FINAL_REVIEW") return area === "portal" ? "查核結果" : "未核複審";
  if (app.status === "APPROVED" && !app.certificateNo) {
    // 申請通過後：先確認效期、發約、簽約，再核發證書。
    if (contract?.status === "PREPARED") return area === "portal" ? "查核結果" : "待確認合約效期";
    if (contract?.status === "ISSUED") return area === "portal" ? "未簽約" : "未核合約";
    if (contract?.status === "PENDING_SEAL") return "未核簽約";
    if (contract?.status === "SIGNED" || contract?.status === "RENEWED") return area === "portal" ? "查核結果" : "未核證書";
    return area === "portal" ? "查核結果" : "未核合約";
  }
  if (app.certificateNo) return "核發證書";
  return "—";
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
  if (contract.status === "ISSUED") return area === "portal" ? "未簽約" : "未核合約";
  if (contract.status === "PENDING_SEAL") return "未核簽約";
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
    applicationNo: app.applicationNo,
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
    applyAt: app.submittedAt ?? app.createdAt,
    stage,
    paymentLabel: pay.label,
    paymentHref: paymentHrefOf(area, payment),
    contractLabel: contractLabelOf(area, contract),
    contractHref: contractHrefOf(area, contract),
    contractId: contract?.id ?? null,
    certificateNo: app.certificateNo,
    issuedOn: app.contractStartsOn ?? app.startsOnDate ?? app.issuedOnDate,
    validUntil: app.contractExpiresOn ?? app.validUntilDate,
    viewHref: appHref(area, app),
    actionHref: area === "portal" && app.status === "DRAFT"
      ? `/portal/applications/${app.id}/edit`
      : area === "admin" && payment?.status === "PAID_PENDING"
        ? "/admin/payments/reconciliation"
        : area === "portal" && payment && paymentAwaitsReceipt(payment.status)
          ? "/portal/payments/unpaid"
          : null,
    actionLabel: area === "portal" && app.status === "DRAFT"
      ? "填寫申請"
      : area === "admin" && payment?.status === "PAID_PENDING"
        ? "核帳"
        : area === "portal" && payment && paymentAwaitsReceipt(payment.status)
          ? "上傳單據"
          : null,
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
  const goLearn = area === "portal" && stage === "未學習";
  return {
    key: `pay-${payment.id}`,
    kind: "payment",
    organizationId: payment.organizationId,
    organizationName: payment.organizationName,
    taxId: null,
    applicationId: app?.id ?? null,
    applicationNo: app?.applicationNo ?? "—",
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
    applyAt: payment.createdAt,
    stage,
    paymentLabel: paymentStatusLabels[payment.status].label,
    paymentHref: paymentHrefOf(area, payment),
    contractLabel: contractLabelOf(area, contract),
    contractHref: contractHrefOf(area, contract),
    contractId: contract?.id ?? null,
    certificateNo: app?.certificateNo ?? null,
    issuedOn: app?.contractStartsOn ?? app?.startsOnDate ?? app?.issuedOnDate ?? null,
    validUntil: app?.contractExpiresOn ?? app?.validUntilDate ?? null,
    viewHref: app
      ? appHref(area, app)
      : goLearn
        ? "/portal/training/basic"
        : canStartApply
          ? "/portal/applications/new"
          : area === "admin" && payment.status === "QUOTED"
            ? `/admin/payments/reconciliation?quotePaymentId=${payment.id}`
            : paymentHrefOf(area, payment) ?? (area === "portal" ? "/portal/cases" : "/admin/payments/reconciliation"),
    actionHref: area === "admin" && payment.status === "PAID_PENDING"
      ? "/admin/payments/reconciliation"
      : area === "admin" && payment.status === "PAID" && contract?.status !== "PREPARED" && !app
        ? `/admin/contracts/issue?organizationId=${payment.organizationId}&paymentId=${payment.id}`
      : area === "admin" && payment.status === "QUOTED"
        ? `/admin/payments/reconciliation?quotePaymentId=${payment.id}`
        : area === "portal" && paymentAwaitsReceipt(payment.status)
          ? "/portal/payments/unpaid"
          : canStartApply
            ? "/portal/applications/new"
            : goLearn
              ? "/portal/training/basic"
              : null,
    actionLabel: area === "admin" && payment.status === "PAID_PENDING"
      ? "核帳"
      : area === "admin" && payment.status === "PAID" && contract?.status !== "PREPARED" && !app
        ? "確認合約"
      : area === "admin" && payment.status === "QUOTED"
        ? "查看申請並報價"
      : area === "portal" && paymentAwaitsReceipt(payment.status)
        ? "上傳單據"
        : canStartApply
          ? "申請"
          : goLearn
            ? "去基礎課"
            : area === "portal" && stage === "待確認合約"
              ? "等待承辦確認合約"
              : null,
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
  const goLearn = area === "portal" && stage === "未學習";
  return {
    key: `con-${contract.id}`,
    kind: "contract",
    organizationId: contract.organizationId,
    organizationName: contract.organizationName,
    taxId: app?.taxId ?? null,
    applicationId: app?.id ?? null,
    applicationNo: app?.applicationNo ?? "—",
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
    applyAt: contract.createdAt,
    stage,
    paymentLabel: pay.label,
    paymentHref: paymentHrefOf(area, payment),
    contractLabel: contractLabelOf(area, contract),
    contractHref,
    contractId: contract.id,
    certificateNo: app?.certificateNo ?? null,
    issuedOn: app?.contractStartsOn ?? app?.startsOnDate ?? app?.issuedOnDate ?? null,
    validUntil: app?.contractExpiresOn ?? app?.validUntilDate ?? null,
    viewHref: canStartApply
      ? "/portal/applications/new"
      : goLearn
        ? "/portal/training/basic"
        : contractHref ?? (app ? appHref(area, app) : "/admin/cases"),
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
  const mapPay = (item: PaymentItem) => fromPayment(area, item, apps, contracts, reminderDays, ctx, renewalCases);
  const mapApp = (item: ApplicationListItem) => fromApplication(area, item, payments, contracts, reminderDays, ctx, renewalCases);
  const mapCon = (item: ContractItem) => fromContract(area, item, apps, payments, reminderDays, ctx, renewalCases);
  const verificationPayments = payments.filter(isVerificationPayment);
  const pipelineReady = (payment: PaymentItem) => {
    if (!isVerificationPayment(payment)) return false;
    const contract = pickContract(contracts, {
      organizationId: payment.organizationId,
      paymentId: payment.id,
    });
    const hasAppForThis = paymentHasActiveApplication(payment.id, payment.organizationId, contracts, apps, payments);
    return readyForApplicationPipeline(payment, contract, hasAppForThis);
  };
  switch (focus) {
    case "select-plan":
      return [];
    case "quoted":
      return verificationPayments.filter((item) => item.status === "QUOTED").map(mapPay);
    case "unpaid":
      return verificationPayments.filter((item) => paymentAwaitsReceipt(item.status)).map(mapPay);
    case "payment-review":
      return verificationPayments.filter((item) => item.status === "PAID_PENDING").map(mapPay);
    case "unsigned":
      return contracts.filter((item) => item.status === "ISSUED" || item.status === "PENDING_SEAL").map(mapCon);
    case "renewal":
      return contracts
        .filter((item) => contractNeedsRenewalReminder(item, renewalCases, now, reminderDays))
        .map(mapCon);
    case "draft": {
      const drafts = apps.filter((item) => item.status === "DRAFT").map(mapApp);
      // 已付款、還沒有進行中申請：含「等承辦確認合約」與「可以開始申請」。
      // （需先完成驗證須知者改列在「未學習」。）
      const paidWaiting = verificationPayments
        .filter((item) => item.status === "PAID")
        .filter((item) => !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps, payments))
        .filter((item) => {
          if (!pipelineReady(item)) return true; // 待確認合約
          if (ctx.requireBasic && ctx.basicPassed === false) return false; // 未學習
          return true;
        })
        .map(mapPay);
      return [...paidWaiting, ...drafts];
    }
    case "supplement":
      return apps.filter((item) => item.status === "NEED_SUPPLEMENT").map(mapApp);
    case "submitted":
      return apps
        .filter((item) => item.status === "SUBMITTED" || item.status === "INITIAL_REVIEW")
        .map(mapApp);
    case "second-review":
      return apps
        .filter((item) =>
          area === "portal"
            ? item.status === "SECOND_REVIEW"
            : item.status === "SECOND_REVIEW" || item.status === "FINAL_REVIEW",
        )
        .map(mapApp);
    case "review-result":
      // 查核結果＝複審完、還沒發證（與「核發證書」互不重疊）。
      return apps
        .filter((item) =>
          item.status === "FINAL_REVIEW"
          || (item.status === "APPROVED" && !item.certificateNo),
        )
        .map(mapApp)
        .map((row) => ({
          ...row,
          actionHref: row.applicationId
            ? (area === "portal"
              ? `/portal/applications/${row.applicationId}#site-review-record`
              : `/admin/applications/${row.applicationId}`)
            : row.actionHref,
          actionLabel: area === "portal" ? "查看複審通過／未通過" : (row.actionLabel ?? "打開案件"),
        }));
    case "certificate-review":
      return apps
        .filter((item) => {
          if (item.status !== "APPROVED" || item.certificateNo) return false;
          const contract = pickContract(contracts, { applicationId: item.id, organizationId: item.organizationId });
          return contract?.status === "SIGNED" || contract?.status === "RENEWED";
        })
        .map(mapApp);
    case "certified":
      // 核發證書＝已有證書編號，可下載 PDF（不含尚未發證的查核結果）。
      return apps
        .filter((item) => Boolean(item.certificateNo))
        .map(mapApp)
        .map((row) => ({
          ...row,
          actionHref: row.applicationId
            ? (area === "portal" ? `/portal/applications/${row.applicationId}` : `/admin/applications/${row.applicationId}`)
            : row.actionHref,
          actionLabel: area === "portal" ? "打開案件" : (row.actionLabel ?? "打開案件"),
        }));
    case "void":
      return [
        ...verificationPayments.filter((item) => item.status === "VOID").map(mapPay),
        ...apps.filter((item) => item.status === "REJECTED").map(mapApp),
      ];
    case "learning":
      return verificationPayments
        .filter((item) => item.status === "PAID" && pipelineReady(item) && ctx.requireBasic && ctx.basicPassed === false)
        .map(mapPay);
    case "all":
    default: {
      const openPaymentRows = verificationPayments
        .filter((item) => item.status === "QUOTED" || paymentAwaitsReceipt(item.status) || item.status === "PAID_PENDING")
        .map(mapPay);
      const paidReadyRows = verificationPayments
        .filter((item) => {
          if (item.status !== "PAID") return false;
          return !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps, payments);
        })
        .map(mapPay);
      const appRows = apps.map(mapApp);
      return [...openPaymentRows, ...paidReadyRows, ...appRows];
    }
  }
}
