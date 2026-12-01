import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
  isContractRenewalDue,
  paymentStatusLabels,
  type ApplicationListItem,
  type PaymentItem,
  type PaymentStatusValue,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useServices } from "../../app/session";
import { OrgLink } from "../../components/OrgLink";
import { AdminPageHeader, Badge, Button, Empty, ErrorText, Pager, SectionHeader, TextInput, tableRowClass } from "../../components/ui";
import type { ContractItem } from "../../services/types";

export type CaseFocus =
  | "all"
  | "quoted"
  | "unpaid"
  | "unsigned"
  | "draft"
  | "supplement"
  | "second-review"
  | "learning"
  | "certified"
  | "renewal"
  | "void"
  | "submitted"
  | "payment-review"
  | "certificate-review"
  | "select-plan";

const PAGE_SIZE = 20;

const portalFocusMeta: Record<string, { title: string }> = {
  all: { title: "案件查詢" },
  "select-plan": { title: "選方案" },
  unpaid: { title: "未付款" },
  unsigned: { title: "未簽約" },
  draft: { title: "未申請" },
  supplement: { title: "未補件" },
  "second-review": { title: "未複審" },
  learning: { title: "未學習" },
  certified: { title: "核發證書" },
  renewal: { title: "續約提醒" },
  void: { title: "未成立" },
};

const adminFocusMeta: Record<string, { title: string }> = {
  all: { title: "案件總覽" },
  quoted: { title: "未核案件" },
  "payment-review": { title: "未核付款" },
  unsigned: { title: "未核合約" },
  submitted: { title: "未核申請" },
  supplement: { title: "未核補件" },
  "second-review": { title: "未核複審" },
  "certificate-review": { title: "未核證書" },
  renewal: { title: "續約提醒" },
  void: { title: "未成立" },
};

type DeskKind = "application" | "payment" | "contract";

type DeskRow = {
  key: string;
  kind: DeskKind;
  organizationId: string;
  organizationName: string;
  taxId: string | null;
  applicationNo: string;
  categoryName: string;
  planName: string;
  applyAt: string | null;
  stage: string;
  paymentLabel: string;
  paymentHref: string | null;
  contractLabel: string;
  contractHref: string | null;
  validUntil: string | null;
  viewHref: string;
  actionHref: string | null;
  actionLabel: string | null;
};

function parseFocus(value: string | null, area: "portal" | "admin"): CaseFocus {
  const allowed = area === "portal" ? portalFocusMeta : adminFocusMeta;
  if (value && value in allowed) return value as CaseFocus;
  return "all";
}

function appHref(area: "portal" | "admin", item: ApplicationListItem) {
  if (area === "admin") return `/admin/applications/${item.id}`;
  if (item.status === "DRAFT" || item.status === "NEED_SUPPLEMENT") return `/portal/applications/${item.id}/edit`;
  return `/portal/applications/${item.id}`;
}

/** 一案一約：有 paymentId 時只認該筆付款的合約，絕不沿用同業者其他案件。 */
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
  // 舊約：無 paymentId／applicationId 才可當該業者唯一候補
  const legacy = contracts.filter(
    (item) => item.organizationId === organizationId && item.status !== "VOID" && !item.applicationId && !item.paymentId,
  );
  return legacy.length === 1 ? legacy[0]! : null;
}

/** 綁在既有申請上的付款：優先已開通的 PAID，避免第二筆未核方案把案件階段蓋成「未核案件」。 */
function pickPayment(payments: PaymentItem[], organizationId: string) {
  const rows = payments.filter((item) => item.organizationId === organizationId);
  const order = ["PAID", "PAID_PENDING", "PENDING", "QUOTED", "VOID"] as const;
  for (const status of order) {
    const hit = rows.find((item) => item.status === status);
    if (hit) return hit;
  }
  return rows[0] ?? null;
}

type StageContext = {
  /** null＝管理員端未知業者基礎課狀態，視為可進未申請 */
  basicPassed: boolean | null;
  requireBasic: boolean;
};

function contractIsSigned(contract: ContractItem | null) {
  return contract?.status === "SIGNED" || contract?.status === "RENEWED";
}

/**
 * 判斷這筆付款對應的案件是否已有有效申請。
 * 優先看合約上的 applicationId；舊資料未綁申請時，用同業者「已簽約約」與「有效申請」FIFO 對上，避免第一案已送件後又重複列出已付款列，同時不擋第二筆新約。
 */
function paymentHasActiveApplication(
  paymentId: string,
  organizationId: string,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
) {
  const contract = pickContract(contracts, { organizationId, paymentId });
  if (contract?.applicationId) {
    return apps.some((item) => item.id === contract.applicationId && item.status !== "REJECTED");
  }
  const orgApps = apps
    .filter((item) => item.organizationId === organizationId && item.status !== "REJECTED")
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!orgApps.length) return false;

  const claimedAppIds = new Set<string>();
  for (const row of contracts) {
    if (row.organizationId !== organizationId || row.status === "VOID" || !row.applicationId) continue;
    if (orgApps.some((app) => app.id === row.applicationId)) claimedAppIds.add(row.applicationId);
  }
  const freeApps = orgApps.filter((app) => !claimedAppIds.has(app.id));

  const signedUnbound = contracts
    .filter(
      (item) =>
        item.organizationId === organizationId
        && contractIsSigned(item)
        && item.paymentId
        && !item.applicationId,
    )
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (let i = 0; i < signedUnbound.length; i += 1) {
    const slot = signedUnbound[i]!;
    if (slot.paymentId === paymentId) return i < freeApps.length;
  }
  // 尚未簽約的已付款：不算「已有申請」
  return false;
}

/** 已付款＋已簽約、尚無有效申請 → 可走未學習／未申請 */
function readyForApplicationPipeline(
  payment: PaymentItem | null,
  contract: ContractItem | null,
  hasActiveApp: boolean,
) {
  return Boolean(payment?.status === "PAID" && contractIsSigned(contract) && !hasActiveApp);
}

/**
 * 業務「目前階段」：業者與管理員必須同一套名稱。
 * 付完款、簽完約後：基礎課未過＝未學習；基礎課完成＝未申請。
 */
function businessStage(
  area: "portal" | "admin",
  app: ApplicationListItem | null,
  payment: PaymentItem | null,
  contract: ContractItem | null,
  reminderDays: number,
  ctx: StageContext,
) {
  if (payment?.status === "QUOTED") return "未核案件";
  if (payment?.status === "PENDING") return "未付款";
  if (payment?.status === "PAID_PENDING") return "未核付款";
  if (payment?.status === "VOID") return "未成立";
  if (contract?.status === "ISSUED") return area === "portal" ? "未簽約" : "未核合約";
  if (contract?.status === "SIGNED" && isContractRenewalDue(contract.signedAt, new Date(), reminderDays)) return "續約提醒";
  if (!app && readyForApplicationPipeline(payment, contract, false)) {
    if (ctx.requireBasic && ctx.basicPassed === false) return "未學習";
    return "未申請";
  }
  if (!app) return "—";
  if (app.status === "DRAFT") return "未申請";
  if (app.status === "NEED_SUPPLEMENT") return area === "portal" ? "未補件" : "未核補件";
  if (app.status === "SUBMITTED" || app.status === "INITIAL_REVIEW") return "未核申請";
  if (app.status === "SECOND_REVIEW" || app.status === "FINAL_REVIEW") return area === "portal" ? "未複審" : "未核複審";
  if (app.status === "APPROVED" && !app.certificateNo) return "未核證書";
  if (app.certificateNo) return "核發證書";
  if (app.status === "REJECTED") return "未成立";
  return "—";
}

function paymentDisplay(payment: PaymentItem | null) {
  if (!payment) return { label: "—", href: null as string | null };
  return {
    label: paymentStatusLabels[payment.status as PaymentStatusValue]?.label ?? payment.status,
    href: null as string | null,
  };
}

/** 合約欄：業者顯示未簽約／管理員顯示未核合約，不混用合約序號。 */
function contractLabelOf(area: "portal" | "admin", contract: ContractItem | null) {
  if (!contract) return "—";
  if (contract.status === "ISSUED") return area === "portal" ? "未簽約" : "未核合約";
  if (contract.status === "SIGNED") return "已簽約";
  if (contract.status === "RENEWED") return "已續約";
  if (contract.status === "NOT_RENEWED") return "未續約";
  return "已收回";
}

function contractHrefOf(area: "portal" | "admin", contract: ContractItem | null) {
  if (!contract) return null;
  return area === "portal" ? `/portal/contracts/${contract.id}` : `/admin/contracts/issued/${contract.id}`;
}

/** 申請日期：日期與時間分兩行。 */
function applyAtCell(iso: string | null | undefined) {
  if (!iso) return "—";
  const date = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
  const time = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
  return (
    <span className="block leading-5">
      <span className="block whitespace-nowrap">{date}</span>
      <span className="block whitespace-nowrap text-[var(--muted)]">{time}</span>
    </span>
  );
}

/** 證書效期：日期與剩餘／逾期天數分兩行。 */
function certificateValidityCell(validUntil: string | null | undefined) {
  if (!validUntil) return "—";
  const end = new Date(`${validUntil}T23:59:59+08:00`);
  if (Number.isNaN(end.getTime())) return validUntil;
  const start = new Date();
  const today = new Date(start.toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  today.setHours(0, 0, 0, 0);
  const endDay = new Date(end.toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  endDay.setHours(0, 0, 0, 0);
  const days = Math.round((endDay.getTime() - today.getTime()) / 86_400_000);
  const note = days > 0 ? `（剩 ${days} 天）` : days === 0 ? "（今天到期）" : `（已過期 ${Math.abs(days)} 天）`;
  return (
    <span className="block leading-5">
      <span className="block whitespace-nowrap">{validUntil}</span>
      <span className="block whitespace-nowrap text-[var(--muted)]">{note}</span>
    </span>
  );
}

function fromApplication(
  area: "portal" | "admin",
  app: ApplicationListItem,
  payments: PaymentItem[],
  contracts: ContractItem[],
  reminderDays: number,
  ctx: StageContext,
): DeskRow {
  const payment = pickPayment(payments, app.organizationId);
  const contract = pickContract(contracts, {
    applicationId: app.id,
    organizationId: app.organizationId,
    paymentId: payment?.id ?? null,
  }) ?? pickContract(contracts, { applicationId: app.id, organizationId: app.organizationId });
  const stage = businessStage(area, app, payment, contract, reminderDays, ctx);
  const pay = paymentDisplay(payment);
  const payHref = area === "portal" ? "/portal/payments" : "/admin/payments/reconciliation";
  return {
    key: `app-${app.id}`,
    kind: "application",
    organizationId: app.organizationId,
    organizationName: app.organizationName,
    taxId: app.taxId,
    applicationNo: app.applicationNo,
    categoryName: app.categoryName,
    planName: payment?.planName ?? "—",
    applyAt: app.submittedAt ?? app.createdAt,
    stage,
    paymentLabel: pay.label,
    paymentHref: payment ? payHref : null,
    contractLabel: contractLabelOf(area, contract),
    contractHref: contractHrefOf(area, contract),
    validUntil: app.validUntilDate,
    viewHref: appHref(area, app),
    actionHref: area === "portal" && app.status === "DRAFT"
      ? `/portal/applications/${app.id}/edit`
      : area === "admin" && payment?.status === "PAID_PENDING"
        ? "/admin/payments/reconciliation"
        : area === "portal" && payment?.status === "PENDING"
          ? "/portal/payments"
          : null,
    actionLabel: area === "portal" && app.status === "DRAFT"
      ? "填寫申請"
      : area === "admin" && payment?.status === "PAID_PENDING"
        ? "核帳"
        : area === "portal" && payment?.status === "PENDING"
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
): DeskRow {
  const contract = pickContract(contracts, {
    organizationId: payment.organizationId,
    paymentId: payment.id,
  });
  const app = (contract?.applicationId
    ? apps.find((item) => item.id === contract.applicationId)
    : null)
    ?? null;
  const stage = businessStage(area, app, payment, contract, reminderDays, ctx);
  const payHref = area === "portal" ? "/portal/payments" : "/admin/payments/reconciliation";
  const canStartApply = area === "portal" && stage === "未申請" && !app;
  const goLearn = area === "portal" && stage === "未學習";
  return {
    key: `pay-${payment.id}`,
    kind: "payment",
    organizationId: payment.organizationId,
    organizationName: payment.organizationName,
    taxId: null,
    applicationNo: app?.applicationNo ?? "—",
    categoryName: app?.categoryName ?? "—",
    planName: payment.planName,
    applyAt: payment.createdAt,
    stage,
    paymentLabel: paymentStatusLabels[payment.status].label,
    paymentHref: payment.status === "QUOTED" ? null : payHref,
    contractLabel: contractLabelOf(area, contract),
    contractHref: contractHrefOf(area, contract),
    validUntil: app?.validUntilDate ?? null,
    viewHref: app
      ? appHref(area, app)
      : goLearn
        ? "/portal/training/basic"
        : canStartApply
          ? "/portal/applications/new"
          : area === "admin" && payment.status === "QUOTED"
            ? "/admin/cases?focus=quoted"
            : payHref,
    actionHref: area === "admin" && payment.status === "PAID_PENDING"
      ? `/admin/contracts/issue?organizationId=${payment.organizationId}&paymentId=${payment.id}`
      : area === "admin" && payment.status === "QUOTED"
        ? "/admin/payments/reconciliation"
        : area === "portal" && payment.status === "PENDING"
          ? "/portal/payments"
          : canStartApply
            ? "/portal/applications/new"
            : goLearn
              ? "/portal/training/basic"
              : null,
    actionLabel: area === "admin" && payment.status === "PAID_PENDING"
      ? "核帳並發約"
      : area === "admin" && payment.status === "QUOTED"
        ? "核定"
      : area === "portal" && payment.status === "PENDING"
        ? "上傳單據"
        : canStartApply
          ? "申請"
          : goLearn
            ? "去基礎課"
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
): DeskRow {
  const app = (contract.applicationId ? apps.find((item) => item.id === contract.applicationId) : null) ?? null;
  const payment = (contract.paymentId
    ? payments.find((item) => item.id === contract.paymentId)
    : null)
    ?? pickPayment(payments, contract.organizationId);
  const stage = businessStage(area, app, payment, contract, reminderDays, ctx);
  const pay = paymentDisplay(payment);
  const payHref = area === "portal" ? "/portal/payments" : "/admin/payments/reconciliation";
  const contractHref = contractHrefOf(area, contract);
  const canStartApply = area === "portal" && stage === "未申請" && !app;
  const goLearn = area === "portal" && stage === "未學習";
  return {
    key: `con-${contract.id}`,
    kind: "contract",
    organizationId: contract.organizationId,
    organizationName: contract.organizationName,
    taxId: app?.taxId ?? null,
    applicationNo: app?.applicationNo ?? "—",
    categoryName: app?.categoryName ?? "—",
    planName: payment?.planName ?? "—",
    applyAt: contract.createdAt,
    stage,
    paymentLabel: pay.label,
    paymentHref: payment ? payHref : null,
    contractLabel: contractLabelOf(area, contract),
    contractHref,
    validUntil: app?.validUntilDate ?? null,
    viewHref: canStartApply
      ? "/portal/applications/new"
      : goLearn
        ? "/portal/training/basic"
        : contractHref ?? (app ? appHref(area, app) : "/admin/cases"),
    actionHref: contract.status === "ISSUED"
      ? contractHref
      : canStartApply
        ? "/portal/applications/new"
        : goLearn
          ? "/portal/training/basic"
          : contractHref,
    actionLabel: contract.status === "ISSUED"
      ? (area === "portal" ? "簽約" : "預覽合約")
      : canStartApply
        ? "申請"
        : goLearn
          ? "去基礎課"
          : area === "portal"
            ? "查看合約"
            : "預覽合約",
  };
}

function matchesQuery(row: DeskRow, q: string) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [row.applicationNo, row.organizationName, row.taxId, row.categoryName, row.planName, row.stage]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(needle));
}

function buildDeskRows(
  area: "portal" | "admin",
  focus: CaseFocus,
  apps: ApplicationListItem[],
  payments: PaymentItem[],
  contracts: ContractItem[],
  reminderDays: number,
  ctx: StageContext,
): DeskRow[] {
  const now = new Date();
  const mapPay = (item: PaymentItem) => fromPayment(area, item, apps, contracts, reminderDays, ctx);
  const mapApp = (item: ApplicationListItem) => fromApplication(area, item, payments, contracts, reminderDays, ctx);
  const mapCon = (item: ContractItem) => fromContract(area, item, apps, payments, reminderDays, ctx);
  const pipelineReady = (payment: PaymentItem) => {
    const contract = pickContract(contracts, {
      organizationId: payment.organizationId,
      paymentId: payment.id,
    });
    const hasAppForThis = paymentHasActiveApplication(payment.id, payment.organizationId, contracts, apps);
    return readyForApplicationPipeline(payment, contract, hasAppForThis);
  };
  switch (focus) {
    case "select-plan":
      return [];
    case "quoted":
      return payments.filter((item) => item.status === "QUOTED").map(mapPay);
    case "unpaid":
      return payments.filter((item) => item.status === "PENDING").map(mapPay);
    case "payment-review":
      return payments.filter((item) => item.status === "PAID_PENDING").map(mapPay);
    case "unsigned":
      return contracts.filter((item) => item.status === "ISSUED").map(mapCon);
    case "renewal":
      return contracts
        .filter((item) => item.status === "SIGNED" && isContractRenewalDue(item.signedAt, now, reminderDays))
        .map(mapCon);
    case "draft": {
      const drafts = apps.filter((item) => item.status === "DRAFT").map(mapApp);
      const ready = payments
        .filter((item) => item.status === "PAID" && pipelineReady(item))
        .filter((item) => !(ctx.requireBasic && ctx.basicPassed === false))
        .map(mapPay);
      return [...ready, ...drafts];
    }
    case "supplement":
      return apps.filter((item) => item.status === "NEED_SUPPLEMENT").map(mapApp);
    case "submitted":
      return apps
        .filter((item) => item.status === "SUBMITTED" || item.status === "INITIAL_REVIEW")
        .map(mapApp);
    case "second-review":
      return apps
        .filter((item) => item.status === "SECOND_REVIEW" || item.status === "FINAL_REVIEW")
        .map(mapApp);
    case "certificate-review":
      return apps
        .filter((item) => item.status === "APPROVED" && !item.certificateNo)
        .map(mapApp);
    case "certified":
      return apps.filter((item) => Boolean(item.certificateNo)).map(mapApp);
    case "void":
      return [
        ...payments.filter((item) => item.status === "VOID").map(mapPay),
        ...apps.filter((item) => item.status === "REJECTED").map(mapApp),
      ];
    case "learning":
      return payments
        .filter((item) => item.status === "PAID" && pipelineReady(item) && ctx.requireBasic && ctx.basicPassed === false)
        .map(mapPay);
    case "all":
    default: {
      // 進行中的付款／報價一律獨立列（同一業者可同時有已送件案件＋第二次選方案）
      const openPaymentRows = payments
        .filter((item) => item.status === "QUOTED" || item.status === "PENDING" || item.status === "PAID_PENDING")
        .map(mapPay);
      const paidReadyRows = payments
        .filter((item) => {
          if (item.status !== "PAID") return false;
          return !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps);
        })
        .map(mapPay);
      const appRows = apps.map(mapApp);
      return [...openPaymentRows, ...paidReadyRows, ...appRows];
    }
  }
}

async function loadAllApplications(
  fetchPage: (page: number, pageSize: number) => Promise<{ items: ApplicationListItem[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }>,
  q: string,
) {
  const pageSize = 50;
  const first = await fetchPage(1, pageSize);
  if (first.meta.totalPages <= 1) return first.items;
  const rest = await Promise.all(
    Array.from({ length: first.meta.totalPages - 1 }, (_, index) => fetchPage(index + 2, pageSize)),
  );
  const items = [...first.items, ...rest.flatMap((page) => page.items)];
  if (!q) return items;
  const needle = q.toLowerCase();
  return items.filter((item) =>
    item.applicationNo.toLowerCase().includes(needle)
    || item.organizationName.toLowerCase().includes(needle)
    || (item.taxId ?? "").toLowerCase().includes(needle),
  );
}

export function PortalCaseDesk() {
  return <CaseDesk area="portal" />;
}

export function AdminCaseDesk() {
  return <CaseDesk area="admin" />;
}

function CaseDesk({ area }: { area: "portal" | "admin" }) {
  const services = useServices();
  const [params] = useSearchParams();
  const focus = parseFocus(params.get("focus"), area);
  const metaMap = area === "portal" ? portalFocusMeta : adminFocusMeta;
  const meta = metaMap[focus] ?? metaMap.all!;
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [focus, q]);

  const applications = useQuery({
    queryKey: ["workspace-apps", area, q],
    queryFn: () => loadAllApplications((pageNum, pageSize) => services.applications({ q, page: pageNum, pageSize }), q),
  });
  const contracts = useQuery({
    queryKey: [area === "portal" ? "contracts" : "admin-contracts", area === "portal" ? "mine" : "all"],
    queryFn: () => (area === "portal" ? services.myContracts() : services.adminContracts()),
  });
  const portalPayments = useQuery({
    queryKey: ["my-payments"],
    queryFn: () => services.myPayments(),
    enabled: area === "portal",
  });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk"],
    queryFn: () => services.paymentDesk(),
    enabled: area === "admin",
  });
  const basic = useQuery({
    queryKey: ["basic-training"],
    queryFn: () => services.basicTrainingStatus(),
    enabled: area === "portal",
  });
  const payments = useMemo(() => {
    if (area === "portal") return portalPayments.data?.payments ?? [];
    const desk = paymentDesk.data;
    if (!desk) return [];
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
  }, [area, portalPayments.data, paymentDesk.data]);
  const operation = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const reminderDays = operation.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const stageCtx: StageContext = useMemo(() => {
    if (area !== "portal") return { basicPassed: null, requireBasic: true };
    const policy = basic.data?.policy;
    return {
      basicPassed: basic.data ? Boolean(basic.data.passed) : false,
      requireBasic: policy?.requireBasicBeforeApply ?? true,
    };
  }, [area, basic.data]);

  const allRows = useMemo(() => {
    const rows = buildDeskRows(area, focus, applications.data ?? [], payments, contracts.data ?? [], reminderDays, stageCtx);
    return rows.filter((row) => matchesQuery(row, q));
  }, [area, focus, applications.data, payments, contracts.data, reminderDays, stageCtx, q]);

  const total = allRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = allRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const columns = area === "admin"
    ? ["案件編號", "業者名稱／編號", "驗證類別", "方案", "申請日期", "目前階段", "付款", "合約", "證書效期", "操作"]
    : ["案件編號", "驗證類別", "方案", "申請日期", "目前階段", "付款", "合約", "證書效期", "操作"];

  const paymentsLoading = area === "portal" ? portalPayments.isLoading : paymentDesk.isLoading;
  const paymentsError = area === "portal" ? portalPayments.error : paymentDesk.error;
  const loading = applications.isLoading || paymentsLoading || contracts.isLoading;
  const errored = applications.error || paymentsError || contracts.error;

  return (
    <div className="app-panel space-y-4">
      {area === "admin" ? (
        <AdminPageHeader
          title={meta.title}
          actions={
            <Button variant="secondary" onClick={async () => downloadText("cases.csv", await services.exportApplications())}>
              匯出 CSV
            </Button>
          }
        />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold">{meta.title}</h1>
          {focus === "select-plan" || focus === "all" ? (
            <Link className="btn rounded-[10px] px-3 py-2 text-sm no-underline" to="/portal/payments">選方案</Link>
          ) : null}
        </div>
      )}

      {focus === "select-plan" ? (
        <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <Link className="btn btn-primary inline-flex rounded-[10px] px-3 py-2 text-sm no-underline" to="/portal/payments">前往選方案</Link>
        </div>
      ) : null}

      {focus === "draft" && area === "portal" ? (
        <p className="text-sm text-[var(--muted)]">付完款、簽完約並完成基礎課後，案件會出現在這裡。請從列上的「申請」或「填寫申請」進入，不要另外亂開新案。</p>
      ) : null}

      {focus === "learning" ? (
        <p className="text-sm">
          已簽約後請先完成基礎課，通過後會進入「未申請」。
          <Link className="ml-2 text-[var(--link)] underline" to="/portal/training/basic">前往基礎課程</Link>
        </p>
      ) : null}

      {focus !== "select-plan" ? (
        <>
          <SectionHeader
            title="案件表"
            hint={`共 ${total} 筆`}
            actions={
              <TextInput
                className="w-56"
                placeholder={area === "admin" ? "搜尋編號或業者" : "搜尋案件編號"}
                value={q}
                onChange={(event) => setQ(event.target.value)}
                aria-label="搜尋案件"
              />
            }
          />

          {loading ? <p>載入中…</p> : null}
          {errored ? <ErrorText message="無法載入案件表" /> : null}
          {!loading && !errored && pageRows.length === 0 ? (
            <Empty title="沒有符合的資料" body={focus === "all" ? "目前沒有案件。" : "這個階段目前沒有資料。"} />
          ) : null}

          {pageRows.length > 0 ? (
            <div className="case-desk-table overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]">
              <table className="w-full min-w-[1080px] table-fixed text-left text-[15px] leading-6">
                <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                  <tr>
                    {columns.map((column) => (
                      <th key={column} className="px-4 py-3.5 font-medium">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => (
                    <tr key={row.key} className={tableRowClass}>
                      <td className="px-4 py-3.5 font-medium">
                        {row.applicationNo === "—" ? (
                          row.applicationNo
                        ) : (
                          <Link className="text-[var(--link)] underline" to={row.viewHref}>{row.applicationNo}</Link>
                        )}
                      </td>
                      {area === "admin" ? (
                        <td className="px-4 py-3.5">
                          <OrgLink name={row.organizationName} organizationId={row.organizationId} />
                          <div className="mt-1 text-xs text-[var(--muted)]">{row.taxId || "—"}</div>
                        </td>
                      ) : null}
                      <td className="px-4 py-3.5">{row.categoryName}</td>
                      <td className="px-4 py-3.5">{row.planName}</td>
                      <td className="px-4 py-3.5">{applyAtCell(row.applyAt)}</td>
                      <td className="px-4 py-3.5">
                        <Badge tone={stageTone(row.stage)}>{row.stage}</Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        {row.paymentHref ? (
                          <Link className="text-[var(--link)] underline" to={row.paymentHref}>{row.paymentLabel}</Link>
                        ) : row.paymentLabel}
                        {row.kind === "payment" && row.planName !== "—" ? (
                          <div className="mt-1 text-xs text-[var(--muted)]">{row.planName}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 break-words">
                        {row.contractHref ? (
                          <Link className="text-[var(--link)] underline" to={row.contractHref}>{row.contractLabel}</Link>
                        ) : row.contractLabel}
                      </td>
                      <td className="px-4 py-3.5">{certificateValidityCell(row.validUntil)}</td>
                      <td className="px-4 py-3.5">
                        {row.actionHref && row.actionLabel ? (
                          <Link className="text-[var(--link)] underline" to={row.actionHref}>{row.actionLabel}</Link>
                        ) : (
                          <Link className="text-[var(--link)] underline" to={row.viewHref}>查看</Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {!loading && total > 0 ? (
            <Pager
              page={safePage}
              totalPages={totalPages}
              total={total}
              onChange={setPage}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function stageTone(stage: string): "neutral" | "info" | "success" | "warning" | "danger" {
  if (stage.includes("未核") || stage.includes("未付") || stage.includes("未簽") || stage.includes("未補") || stage.includes("未複") || stage.includes("未申") || stage.includes("續約")) return "warning";
  if (stage.includes("核發") || stage.includes("已")) return "success";
  if (stage.includes("未成立")) return "danger";
  return "info";
}

async function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
