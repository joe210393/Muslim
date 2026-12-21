import {
  basicGateModuleIds,
  CONTRACT_RENEWAL_WINDOW_DAYS,
  renewalCaseListedOnReminder,
  type ApplicationListItem,
  type PaymentItem,
} from "@mf/contracts";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useServices, useSession } from "../app/session";
import { deskFocusCounts } from "./desk-counts";

/** remind=false：僅顯示數字（通知類），不加灰底；預設 true 為流程待辦提醒 */
export type NavBadge = { count: number; tone?: "r" | "a" | "g"; remind?: boolean };

/** 案件／付款／合約狀態變更後，讓側欄數字與案件表立刻重抓。 */
export async function invalidateWorkspaceDesk(client: QueryClient) {
  await Promise.all([
    client.invalidateQueries({ queryKey: ["workspace-apps"] }),
    client.invalidateQueries({ queryKey: ["applications"] }),
    client.invalidateQueries({ queryKey: ["admin-applications"] }),
    client.invalidateQueries({ queryKey: ["summary"] }),
    client.invalidateQueries({ queryKey: ["my-payments"] }),
    client.invalidateQueries({ queryKey: ["payment-desk"] }),
    client.invalidateQueries({ queryKey: ["contracts"] }),
    client.invalidateQueries({ queryKey: ["admin-contracts"] }),
    client.invalidateQueries({ queryKey: ["basic-training"] }),
    client.invalidateQueries({ queryKey: ["renewals"] }),
  ]);
}

async function loadAllApplications(
  fetchPage: (page: number, pageSize: number) => Promise<{ items: ApplicationListItem[]; meta: { totalPages: number } }>,
) {
  const pageSize = 50;
  const first = await fetchPage(1, pageSize);
  if (first.meta.totalPages <= 1) return first.items;
  const rest = await Promise.all(
    Array.from({ length: first.meta.totalPages - 1 }, (_, index) => fetchPage(index + 2, pageSize)),
  );
  return [...first.items, ...rest.flatMap((page) => page.items)];
}

function adminPaymentsFromDesk(desk: {
  awaitingQuote: PaymentItem[];
  awaitingPayment: PaymentItem[];
  awaitingReconciliation: PaymentItem[];
  recentVoid: PaymentItem[];
  payments: PaymentItem[];
}) {
  const byId = new Map<string, PaymentItem>();
  for (const row of [
    ...desk.awaitingQuote,
    ...desk.awaitingPayment,
    ...desk.awaitingReconciliation,
    ...desk.recentVoid,
    ...desk.payments,
  ]) {
    byId.set(row.id, row);
  }
  return [...byId.values()];
}

/** 側欄與工作總覽共用的待辦數字（與案件表同一套計數）。 */
export function useWorkspaceBadges(area: "portal" | "admin"): Record<string, NavBadge> {
  const services = useServices();
  const session = useSession();
  const features = new Set(session.user?.featureKeys ?? []);
  const enabled = Boolean(session.user);

  const canReview = features.has("applications.initial_review") || features.has("applications.site_review") || features.has("applications.review") || features.has("applications.decide");
  const canDecide = features.has("applications.decide");
  const canQuote = features.has("payments.quote");
  const canReconcile = features.has("payments.reconcile");
  const canManagePay = features.has("payments.manage");
  const canPay = canQuote || canReconcile || canManagePay;
  const canContract = features.has("contracts.issue");
  const canTraining = features.has("training.manage");
  const isApplicant = session.user?.role === "APPLICANT";
  // 切帳後若仍短暫停在 /portal，職員不要當成業者去打申請列表。
  const canApps = area === "admin"
    ? (canReview || canDecide || canPay || canContract)
    : isApplicant;

  const apps = useQuery({
    queryKey: ["workspace-apps", area],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    enabled: enabled && canApps,
  });
  const portalPayments = useQuery({
    queryKey: ["my-payments"],
    queryFn: () => services.myPayments(),
    enabled: enabled && area === "portal" && isApplicant,
  });
  const portalContracts = useQuery({
    queryKey: ["contracts", "mine"],
    queryFn: () => services.myContracts(),
    enabled: enabled && area === "portal" && isApplicant && features.has("contracts.sign"),
  });
  const portalRenewals = useQuery({
    queryKey: ["renewals", "mine"],
    queryFn: () => services.myRenewals(),
    enabled: enabled && area === "portal" && isApplicant && features.has("contracts.sign"),
  });
  const adminRenewals = useQuery({
    queryKey: ["renewals", "admin"],
    queryFn: () => services.adminRenewals(),
    enabled: enabled && area === "admin" && canContract,
  });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk"],
    queryFn: () => services.paymentDesk(),
    // 確認合約內容也要讀已核帳付款，故含 contracts.issue。
    enabled: enabled && area === "admin" && (canPay || canContract),
  });
  const adminContracts = useQuery({
    queryKey: ["admin-contracts", "all"],
    queryFn: () => services.adminContracts(),
    enabled: enabled && area === "admin" && canContract,
  });
  const operation = useQuery({
    queryKey: ["operation-setting"],
    queryFn: () => services.operationSetting(),
    enabled: enabled && ((area === "portal" && isApplicant) || (area === "admin" && canContract)),
  });
  const courses = useQuery({
    queryKey: ["courses", "public"],
    queryFn: () => services.courses("public"),
    enabled: enabled && area === "portal" && isApplicant,
  });
  const serviceUnlocked = portalPayments.data?.serviceUnlocked === true;
  const basic = useQuery({
    queryKey: ["basic-training"],
    queryFn: () => services.basicTrainingStatus(),
    // 未開通也可查（API 回未通過）；有付款資料後再打，避免登入當下與付款查詢搶跑。
    enabled: enabled && area === "portal" && isApplicant && portalPayments.isSuccess,
  });
  const quizMail = useQuery({
    queryKey: ["portal-quiz-mail", "all"],
    queryFn: () => services.listQuizMailInvites(),
    enabled: enabled && area === "portal" && isApplicant && (portalPayments.isSuccess || serviceUnlocked),
  });
  const trainingRequests = useQuery({
    queryKey: ["admin-company-training"],
    queryFn: () => services.adminCompanyTrainingRequests(),
    enabled: enabled && area === "admin" && canTraining,
  });

  const reminderDays = operation.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const payments = area === "portal"
    ? (portalPayments.data?.payments ?? [])
    : paymentDesk.data
      ? adminPaymentsFromDesk(paymentDesk.data)
      : [];
  const contracts = area === "portal" ? (portalContracts.data ?? []) : (adminContracts.data ?? []);
  const renewalCases = area === "portal" ? (portalRenewals.data ?? []) : (adminRenewals.data ?? []);
  const counts = deskFocusCounts({
    apps: apps.data ?? [],
    payments,
    contracts,
    reminderDays,
    renewalCases,
    // 載入中為 null（不當 false），與 CaseDesk／deskFocusCounts 一致。
    basicPassed: area === "portal"
      ? (basic.data ? Boolean(basic.data.passed || basic.data.requiredComplete) : null)
      : null,
    requireBasic: area === "portal" ? (basic.data?.policy.requireBasicBeforeApply ?? true) : false,
    plans: area === "portal" ? (portalPayments.data?.plans ?? []) : (paymentDesk.data?.plans ?? []),
  });

  const badges: Record<string, NavBadge> = {};
  const put = (href: string, count: number, tone?: NavBadge["tone"], remind = true) => {
    if (count > 0) badges[href] = { count, tone, remind };
  };

  if (area === "portal") {
    const published = (courses.data ?? []).filter((course) => course.status === "PUBLISHED");
    const quizPassed = (quizMail.data ?? []).filter((row) => row.passed).length;
    put("/portal/cases", counts.all, "g", false);
    put("/portal/payments/unpaid", counts.unpaid, "r");
    put("/portal/cases?focus=unpaid", counts.unpaid, "r");
    put("/portal/cases?focus=unsigned", counts.unsigned, "a");
    put("/portal/cases?focus=draft", counts.draft, "a");
    put("/portal/cases?focus=supplement", counts.supplement, "r");
    put("/portal/cases?focus=second-review", counts.portalSecondReview);
    put("/portal/cases?focus=review-result", counts.reviewResult, "g", false);
    put("/portal/cases?focus=learning", counts.learning, "a");
    put("/portal/cases?focus=certified", counts.certified, "g", false);
    // 續約提醒＝效期窗內且尚未開始／結束旅程；與後台同一套 contractNeedsRenewalReminder。
    put("/portal/cases?focus=renewal", counts.renewal, "r");
    put("/portal/renewals", (portalRenewals.data ?? []).filter((item) => renewalCaseListedOnReminder(item, new Date(), reminderDays)).length, "r");
    put("/portal/cases?focus=void", counts.voided, undefined, false);
    if (basic.data && !basic.data.passed && !basic.data.requiredComplete) {
      const gateIds = new Set(basicGateModuleIds(basic.data.modules));
      const modulesLeft = basic.data.modules.filter((item) => gateIds.has(item.id) && !item.completed).length;
      // 門檻影片都完成時不顯示數字；尚無模組也不假造 1。
      if (modulesLeft > 0) {
        put("/portal/training/notice", modulesLeft, "a");
        put("/portal/training/basic", modulesLeft, "a");
        put("/portal/training/basic-videos", modulesLeft, "a");
      }
    }
    put("/portal/training/foundation-online", published.filter((course) => (course.track ?? "BASIC") === "BASIC" && course.delivery === "ONLINE").length, undefined, false);
    put("/portal/training/foundation-offline", published.filter((course) => (course.track ?? "BASIC") === "BASIC" && course.delivery === "OFFLINE").length, undefined, false);
    put("/portal/training/advanced-online", published.filter((course) => course.track === "ADVANCED" && course.delivery === "ONLINE").length, undefined, false);
    put("/portal/training/advanced-offline", published.filter((course) => course.track === "ADVANCED" && course.delivery === "OFFLINE").length, undefined, false);
    put("/portal/training/certificates", quizPassed, "g", false);
    put("/portal/training/hours", quizPassed, "g", false);
  }

  if (area === "admin") {
    if (canReview || canDecide) put("/admin/cases", counts.all, "g");
    if (canQuote) put("/admin/cases?focus=quoted", counts.quoted);
    if (canReconcile) put("/admin/cases?focus=payment-review", counts.paymentReview, "a");
    if (canContract) {
      put("/admin/contracts/issue", counts.contractConfirm, "a");
      put("/admin/contracts?tab=prepared", counts.contractTermConfirm, "a");
      put("/admin/cases?focus=unsigned", counts.unsigned, "a");
      put("/admin/cases?focus=renewal", counts.renewal, "r");
    }
    if (canReview) {
      put("/admin/cases?focus=submitted", counts.submitted, "a");
      put("/admin/cases?focus=supplement", counts.supplement);
      put("/admin/cases?focus=second-review", counts.secondReview, "a");
    }
    if (canDecide) put("/admin/cases?focus=certificate-review", counts.certificateReview, "g");
    if (canTraining) {
      put("/admin/training/company-requests", (trainingRequests.data ?? []).filter((item) => item.status === "SUBMITTED").length);
    }
  }

  return badges;
}
