import {
  basicGateModuleIds,
  CONTRACT_RENEWAL_WINDOW_DAYS,
  type ApplicationListItem,
  type PaymentItem,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useServices, useSession } from "../app/session";
import { deskFocusCounts } from "./desk-counts";

export { invalidateWorkspaceDesk } from "./workspace-desk-sync";

/** remind=false：僅顯示數字（通知類），不加灰底；預設 true 為流程待辦提醒 */
export type NavBadge = { count: number; tone?: "r" | "a" | "g"; remind?: boolean };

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
    queryKey: ["workspace-apps", area, session.user?.id],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    enabled: enabled && canApps,
    refetchOnMount: "always",
  });
  const portalPayments = useQuery({
    queryKey: ["my-payments", session.user?.id],
    queryFn: () => services.myPayments(),
    enabled: enabled && area === "portal" && isApplicant,
    refetchOnMount: "always",
  });
  const portalContracts = useQuery({
    queryKey: ["contracts", "mine", session.user?.id],
    queryFn: () => services.myContracts(),
    enabled: enabled && area === "portal" && isApplicant && features.has("contracts.sign"),
    refetchOnMount: "always",
  });
  const portalRenewals = useQuery({
    queryKey: ["renewals", "mine", session.user?.id],
    queryFn: () => services.myRenewals(),
    enabled: enabled && area === "portal" && isApplicant && features.has("contracts.sign"),
    refetchOnMount: "always",
  });
  const adminRenewals = useQuery({
    queryKey: ["renewals", "admin", session.user?.id],
    queryFn: () => services.adminRenewals(),
    enabled: enabled && area === "admin" && canContract,
    refetchOnMount: "always",
  });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk", session.user?.id],
    queryFn: () => services.paymentDesk(),
    // 確認合約內容也要讀已核帳付款，故含 contracts.issue。
    enabled: enabled && area === "admin" && (canPay || canContract),
    refetchOnMount: "always",
  });
  const adminContracts = useQuery({
    queryKey: ["admin-contracts", "all", session.user?.id],
    queryFn: () => services.adminContracts(),
    enabled: enabled && area === "admin" && canContract,
    refetchOnMount: "always",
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
    refetchOnMount: "always",
  });
  const serviceUnlocked = portalPayments.data?.serviceUnlocked === true;
  const basic = useQuery({
    queryKey: ["basic-training", session.user?.id],
    queryFn: () => services.basicTrainingStatus(),
    // 未開通也可查（API 回未通過）；有付款資料後再打，避免登入當下與付款查詢搶跑。
    enabled: enabled && area === "portal" && isApplicant && portalPayments.isSuccess,
    refetchOnMount: "always",
  });
  const hourProofs = useQuery({
    queryKey: ["portal-hour-proofs", session.user?.id],
    queryFn: () => services.listHourProofs(),
    enabled: enabled && area === "portal" && isApplicant && (portalPayments.isSuccess || serviceUnlocked),
    refetchOnMount: "always",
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
    area,
  });

  const badges: Record<string, NavBadge> = {};
  const put = (href: string, count: number, tone?: NavBadge["tone"], remind = true) => {
    if (count > 0) badges[href] = { count, tone, remind };
  };

  if (area === "portal") {
    const published = (courses.data ?? []).filter((course) => course.status === "PUBLISHED");
    const hourProofCount = (hourProofs.data ?? []).length;
    put("/portal/cases", counts.all, "g", false);
    put("/portal/payments/unpaid", counts.unpaid, "r");
    put("/portal/contracts", counts.unsigned, "a");
    put("/portal/contracts?tab=pending", counts.unsigned, "a");
    put("/portal/contracts?tab=pending_seal", counts.pendingSeal, "a");
    put("/portal/applications", counts.draft, "a");
    put("/portal/supplements", counts.supplement, "r");
    put("/portal/work/second-review", counts.portalSecondReview);
    put("/portal/work/review-result", counts.reviewResult, "g", false);
    put("/portal/work/learning", counts.learning, "a");
    put("/portal/work/certified", counts.certified, "g", false);
    put("/portal/training/quiz", counts.learning, "a");
    put("/portal/renewals", counts.renewal, "r");
    put("/portal/work/void", counts.voided, undefined, false);
    if (serviceUnlocked && basic.data && !basic.data.passed && !basic.data.requiredComplete) {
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
    put("/portal/training/certificates", hourProofCount, "g", false);
    put("/portal/training/hours", hourProofCount, "g", false);
  }

  if (area === "admin") {
    if (canReview || canDecide) put("/admin/cases", counts.all, "g");
    if (canQuote) put("/admin/payments/quoted", counts.quoted);
    if (canReconcile) put("/admin/payments/unpaid", counts.unpaid, "r");
    if (canReconcile) put("/admin/payments/accounting", counts.paymentReview + counts.contractConfirm, "a");
    if (canContract) {
      put("/admin/work/unsigned", counts.unsigned, "a");
      put("/admin/contracts?tab=pending_seal", counts.pendingSeal, "a");
    }
    const canInitial = features.has("applications.initial_review") || features.has("applications.review") || features.has("applications.decide");
    const canSite = features.has("applications.site_review") || features.has("applications.review") || features.has("applications.decide");
    const canLearn = canTraining || canDecide;
    const canRenewal = canContract || canDecide;
    if (canReview) {
      put("/admin/work/unapplied", counts.draft, "a");
    }
    if (canInitial) {
      put("/admin/applications", counts.submitted, "a");
      put("/admin/applications/need-supplement", counts.staffSupplement, "a");
      put("/admin/work/supplement", counts.staffSupplement, "a");
    }
    if (canSite) {
      put("/admin/work/second-review", counts.secondReviewApproval, "a");
      put("/admin/applications/second-review", counts.secondReviewApproval, "a");
    }
    if (canDecide) put("/admin/certificates", counts.certificateReview, "g");
    if (canRenewal) put("/admin/work/renewal", counts.renewal, "a");
    if (canTraining) put("/admin/training/quiz-mail", 0);
    if (canLearn) put("/admin/work/learning", counts.learning, "a");
  }

  return badges;
}
