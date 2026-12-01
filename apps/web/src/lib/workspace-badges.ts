import { CONTRACT_RENEWAL_WINDOW_DAYS, type ApplicationListItem, type PaymentItem } from "@mf/contracts";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useServices, useSession } from "../app/session";
import { deskFocusCounts } from "./desk-counts";

export type NavBadge = { count: number; tone?: "r" | "a" | "g" };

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

  const canReview = features.has("applications.review") || features.has("applications.decide");
  const canDecide = features.has("applications.decide");
  const canPay = features.has("payments.manage");
  const canContract = features.has("contracts.issue");
  const canTraining = features.has("training.manage");
  const canApps = canReview || canDecide || area === "portal";

  const apps = useQuery({
    queryKey: ["workspace-apps", area],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    enabled: enabled && canApps,
  });
  const portalPayments = useQuery({
    queryKey: ["my-payments"],
    queryFn: () => services.myPayments(),
    enabled: enabled && area === "portal",
  });
  const portalContracts = useQuery({
    queryKey: ["contracts", "mine"],
    queryFn: () => services.myContracts(),
    enabled: enabled && area === "portal",
  });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk"],
    queryFn: () => services.paymentDesk(),
    enabled: enabled && area === "admin" && canPay,
  });
  const adminContracts = useQuery({
    queryKey: ["admin-contracts", "all"],
    queryFn: () => services.adminContracts(),
    enabled: enabled && area === "admin" && canContract,
  });
  const operation = useQuery({
    queryKey: ["operation-setting"],
    queryFn: () => services.operationSetting(),
    enabled: enabled && (area === "portal" || canContract),
  });
  const courses = useQuery({
    queryKey: ["courses", "public"],
    queryFn: () => services.courses("public"),
    enabled: enabled && area === "portal",
  });
  const learning = useQuery({
    queryKey: ["learning"],
    queryFn: () => services.learning(),
    enabled: enabled && area === "portal",
  });
  const basic = useQuery({
    queryKey: ["basic-training"],
    queryFn: () => services.basicTrainingStatus(),
    enabled: enabled && area === "portal",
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
  const hoursReady = (learning.data ?? []).filter((row) => row.quizPassed).length;
  const counts = deskFocusCounts({
    apps: apps.data ?? [],
    payments,
    contracts,
    reminderDays,
    basicPassed: area === "portal" ? Boolean(basic.data?.passed) : null,
    requireBasic: area === "portal" ? (basic.data?.policy.requireBasicBeforeApply ?? true) : false,
  });

  const badges: Record<string, NavBadge> = {};
  const put = (href: string, count: number, tone?: NavBadge["tone"]) => {
    if (count > 0) badges[href] = { count, tone };
  };

  if (area === "portal") {
    const published = (courses.data ?? []).filter((course) => course.status === "PUBLISHED");
    put("/portal/cases", counts.all, "g");
    put("/portal/cases?focus=unpaid", counts.unpaid, "r");
    put("/portal/cases?focus=unsigned", counts.unsigned, "a");
    put("/portal/cases?focus=draft", counts.draft, "a");
    put("/portal/cases?focus=supplement", counts.supplement, "r");
    put("/portal/cases?focus=second-review", counts.secondReview);
    put("/portal/cases?focus=learning", counts.learning, "a");
    put("/portal/cases?focus=certified", counts.certified, "g");
    put("/portal/cases?focus=renewal", counts.renewal, "r");
    if (basic.data && !basic.data.passed) {
      const modulesLeft = basic.data.modules.filter((item) => item.isRequired && !item.completed).length;
      if (modulesLeft > 0) {
        put("/portal/training/basic", modulesLeft, "a");
        put("/portal/training/basic-videos", modulesLeft, "a");
      } else {
        put("/portal/training/basic", 1, "a");
        put("/portal/training/basic-quiz", 1, "a");
      }
    }
    put("/portal/training/online", published.filter((course) => course.delivery === "ONLINE").length);
    put("/portal/training/offline", published.filter((course) => course.delivery === "OFFLINE").length);
    put("/portal/training/hours", hoursReady, "g");
  }

  if (area === "admin") {
    if (canReview || canDecide) put("/admin/cases", counts.all, "g");
    if (canPay) {
      put("/admin/cases?focus=quoted", counts.quoted);
      put("/admin/cases?focus=payment-review", counts.paymentReview, "a");
    }
    if (canContract) {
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
