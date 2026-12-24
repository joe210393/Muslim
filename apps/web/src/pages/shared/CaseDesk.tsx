import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
  type ApplicationListItem,
  type PaymentItem,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { currentReturnTo, withReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { OrgLink } from "../../components/OrgLink";
import { AdminPageHeader, Badge, Button, Empty, ErrorText, Field, Modal, Pager, SectionHeader, SelectInput, TextInput, tableRowClass } from "../../components/ui";
import { buildDeskRows, officerReviewActionLabel, portalQueueShortcut, type CaseFocus, type DeskRow, type StageContext } from "../../lib/desk-rows";
import { PortalCaseOverviewPage } from "../portal/PortalCaseOverviewPage";
import { PortalCertifiedPanel, PortalDraftPanel, PortalLearningPanel, PortalReviewResultPanel, PortalSecondReviewPanel, PortalSupplementPanel, PortalUnpaidPanel, PortalUnsignedPanel, PortalVoidPanel } from "../portal/PortalWorkPanels";
import {
  bundleFromDeskRow,
  passedPeopleForPortalCase,
  PortalCaseCard,
  readPortalCaseOpenMap,
  usePortalCaseDocuments,
  writePortalCaseOpenMap,
} from "../portal/PortalCaseCard";
import { ClientError } from "../../services/types";
import "../../styles/case-overview.css";

export type { CaseFocus } from "../../lib/desk-rows";

const PAGE_SIZE = 20;

function withReturnToKeepHash(href: string, returnTo: string) {
  const hashAt = href.indexOf("#");
  if (hashAt < 0) return withReturnTo(href, returnTo);
  return `${withReturnTo(href.slice(0, hashAt), returnTo)}${href.slice(hashAt)}`;
}

function portalQueueShortcuts(row: DeskRow, origin: string, focus: CaseFocus) {
  const shortcut = portalQueueShortcut(focus, row);
  if (!shortcut) return [];
  const purpose = focus === "second-review" || focus === "review-result" ? "view" as const : "act" as const;
  return [{ label: shortcut.label, to: withReturnToKeepHash(shortcut.href, origin), purpose }];
}

function deskActionHref(action: { href: string; label: string }, row: DeskRow) {
  if (action.label === "查看申請並報價") {
    return row.paymentId ? `/admin/payments/quoted?quotePaymentId=${encodeURIComponent(row.paymentId)}` : "";
  }
  return action.href ?? "";
}

const portalFocusMeta: Record<string, { title: string }> = {
  all: { title: "驗證歷程" },
  "select-plan": { title: "選方案" },
  unpaid: { title: "未付款" },
  unsigned: { title: "未簽約" },
  draft: { title: "未申請" },
  supplement: { title: "未補件" },
  "second-review": { title: "未複審" },
  "review-result": { title: "查核結果" },
  learning: { title: "未學習" },
  certified: { title: "核發證書" },
  renewal: { title: "續約提醒" },
  void: { title: "未成立" },
};

const adminFocusMeta: Record<string, { title: string }> = {
  all: { title: "案件總覽" },
  quoted: { title: "未核案件" },
  "payment-review": { title: "未核付款" },
  draft: { title: "未申請" },
  unsigned: { title: "未簽約" },
  submitted: { title: "未核申請" },
  supplement: { title: "未核補件" },
  "second-review": { title: "未核複審" },
  learning: { title: "未學習" },
  "certificate-review": { title: "未核證書" },
  renewal: { title: "續約提醒" },
  void: { title: "未成立" },
};

const ADMIN_STAGE_FILTERS = [
  "未核案件",
  "未付款",
  "未核付款",
  "未申請",
  "未簽約",
  "未核申請",
  "未核合約",
  "未補件",
  "未核補件",
  "未核複審",
  "未學習",
  "未核證書",
  "已發證",
  "續約提醒",
  "未成立",
] as const;

function parseFocus(value: string | null, area: "portal" | "admin"): CaseFocus {
  const allowed = area === "portal" ? portalFocusMeta : adminFocusMeta;
  if (value && value in allowed) return value as CaseFocus;
  return "all";
}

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

function certificateValidityNote(validUntil: string, issuedOn?: string | null) {
  if (issuedOn) {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
    if (today < issuedOn) return "（尚未生效）";
  }
  const end = new Date(`${validUntil}T23:59:59+08:00`);
  if (Number.isNaN(end.getTime())) return null;
  const start = new Date();
  const today = new Date(start.toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  today.setHours(0, 0, 0, 0);
  const endDay = new Date(end.toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  endDay.setHours(0, 0, 0, 0);
  const days = Math.round((endDay.getTime() - today.getTime()) / 86_400_000);
  if (days > 0) return `（剩 ${days} 天）`;
  if (days === 0) return "（今天到期）";
  return `（已過期 ${Math.abs(days)} 天）`;
}

/** 兩端清單顯示證書效期。業者端不顯示證號。 */
function CertificateValidityCell({
  row,
  onOpen,
  area,
}: {
  row: DeskRow;
  onOpen?: (applicationId: string, certificateNo: string | null) => void;
  area: "portal" | "admin";
}) {
  if (area === "portal") {
    if (!row.validUntil && !row.issuedOn) return <span className="text-[var(--muted)]">—</span>;
    const range = row.issuedOn && row.validUntil ? `${row.issuedOn} ～ ${row.validUntil}` : (row.validUntil ?? row.issuedOn);
    return <span className="block whitespace-nowrap leading-5">{range}</span>;
  }
  if (!row.validUntil && !row.issuedOn) return <span className="text-[var(--muted)]">—</span>;
  const note = row.validUntil ? certificateValidityNote(row.validUntil, row.issuedOn) : null;
  const range = row.issuedOn && row.validUntil ? `${row.issuedOn} ～ ${row.validUntil}` : (row.validUntil ?? row.issuedOn);
  return (
    <span className="block leading-5">
      {range ? <span className="block whitespace-nowrap">{range}</span> : <span>—</span>}
      {note ? <span className="block whitespace-nowrap text-[var(--muted)]">{note}</span> : null}
      {onOpen && row.applicationId ? (
        <button
          type="button"
          className="mt-1 text-[var(--link)] underline"
          onClick={() => onOpen(row.applicationId!, row.certificateNo)}
        >
          查看／下載證書
        </button>
      ) : null}
    </span>
  );
}

function matchesQuery(row: DeskRow, q: string) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [row.applicationNo, row.organizationName, row.taxId, row.categoryName, row.planName, row.stage, ...(row.queues ?? [])]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(needle));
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

export function PortalCaseDesk({ lockedFocus }: { lockedFocus?: CaseFocus } = {}) {
  const [params] = useSearchParams();
  // 無 focus＝驗證歷程主頁，改用進度總覽（示意）內容。
  if (!lockedFocus && !params.get("focus")) {
    return <PortalCaseOverviewPage />;
  }
  return <CaseDesk area="portal" lockedFocus={lockedFocus} />;
}

export function AdminCaseDesk({ lockedFocus }: { lockedFocus?: CaseFocus } = {}) {
  return <CaseDesk area="admin" lockedFocus={lockedFocus} />;
}

function CaseDesk({ area, lockedFocus }: { area: "portal" | "admin"; lockedFocus?: CaseFocus }) {
  const services = useServices();
  const session = useSession();
  const features = new Set(session.user?.featureKeys ?? []);
  const canPay = area === "portal"
    || features.has("payments.quote")
    || features.has("payments.reconcile")
    || features.has("payments.manage");
  const canQuote = area === "portal" || features.has("payments.quote");
  const canReconcile = area === "portal" || features.has("payments.reconcile");
  const canContract = area === "portal" || features.has("contracts.issue") || features.has("payments.reconcile");
  const canReviewApps = area === "portal" || features.has("applications.initial_review") || features.has("applications.site_review") || features.has("applications.review") || features.has("applications.decide");
  const canApps = canReviewApps || canPay || canContract;
  const canManagePay = area === "portal" || features.has("payments.manage") || features.has("payments.quote");
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const rawFocus = lockedFocus ?? parseFocus(params.get("focus"), area);
  const focus: CaseFocus = area === "admin" && rawFocus === "quoted" && !canQuote
    ? "all"
    : area === "admin" && rawFocus === "payment-review" && !canReconcile
      ? "all"
      : rawFocus;
  const metaMap = area === "portal" ? portalFocusMeta : adminFocusMeta;
  const meta = metaMap[focus] ?? metaMap.all!;
  const [q, setQ] = useState(() => params.get("q") ?? "");
  const [categoryFilter, setCategoryFilter] = useState(() => (area === "admin" ? params.get("category") ?? "" : ""));
  const [stageFilter, setStageFilter] = useState(() => {
    if (area !== "admin") return "";
    const requested = params.get("stage") ?? "";
    return requested === "未複審" ? "未核複審" : requested;
  });
  const [applyFrom, setApplyFrom] = useState(() => (area === "admin" ? params.get("from") ?? "" : ""));
  const [applyTo, setApplyTo] = useState(() => (area === "admin" ? params.get("to") ?? "" : ""));
  const [page, setPage] = useState(() => Math.max(1, Number(params.get("page") || "1") || 1));
  const origin = currentReturnTo(location.pathname, location.search);
  const deskScrollKey = `desk-scroll:${location.pathname}${location.search}`;
  const deskScrollRestored = useRef(false);
  const deskScrollUserMoved = useRef(false);
  const [certPreview, setCertPreview] = useState<{ title: string; url: string; name: string } | null>(null);
  const [certBusyId, setCertBusyId] = useState<string | null>(null);
  const [certError, setCertError] = useState<string | null>(null);
  const [fileBusyKey, setFileBusyKey] = useState<string | null>(null);
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(readPortalCaseOpenMap);
  const documents = usePortalCaseDocuments();
  const filterReady = useRef(false);
  useEffect(() => {
    if (!filterReady.current) {
      filterReady.current = true;
      return;
    }
    setPage(1);
  }, [focus, q, categoryFilter, stageFilter, applyFrom, applyTo]);

  useEffect(() => {
    const nextQ = params.get("q") ?? "";
    if (area !== "admin") {
      const nextPage = Math.max(1, Number(params.get("page") || "1") || 1);
      setQ((prev) => (prev === nextQ ? prev : nextQ));
      setPage((prev) => (prev === nextPage ? prev : nextPage));
      return;
    }
    const nextCategory = params.get("category") ?? "";
    const requestedStage = params.get("stage") ?? "";
    const nextStage = requestedStage === "未複審" ? "未核複審" : requestedStage;
    const nextFrom = params.get("from") ?? "";
    const nextTo = params.get("to") ?? "";
    const nextPage = Math.max(1, Number(params.get("page") || "1") || 1);
    setQ((prev) => (prev === nextQ ? prev : nextQ));
    setCategoryFilter((prev) => (prev === nextCategory ? prev : nextCategory));
    setStageFilter((prev) => (prev === nextStage ? prev : nextStage));
    setApplyFrom((prev) => (prev === nextFrom ? prev : nextFrom));
    setApplyTo((prev) => (prev === nextTo ? prev : nextTo));
    setPage((prev) => (prev === nextPage ? prev : nextPage));
  }, [area, params]);

  const deskPath = location.pathname;
  useEffect(() => {
    // 翻頁後若已點進單案作業，不可再把總覽參數寫回，否則會清掉 quotePaymentId／returnTo。
    if (window.location.pathname !== deskPath) return;
    setParams((prev) => {
      if (window.location.pathname !== deskPath) return prev;
      const next = new URLSearchParams(prev);
      const before = next.toString();
      if (area === "admin") {
        if (categoryFilter) next.set("category", categoryFilter);
        else next.delete("category");
        if (stageFilter) next.set("stage", stageFilter);
        else next.delete("stage");
        if (applyFrom) next.set("from", applyFrom);
        else next.delete("from");
        if (applyTo) next.set("to", applyTo);
        else next.delete("to");
        next.delete("plan");
      }
      if (q) next.set("q", q);
      else next.delete("q");
      if (page > 1) next.set("page", String(page));
      else next.delete("page");
      return next.toString() === before ? prev : next;
    }, { replace: true, preventScrollReset: true });
  }, [area, categoryFilter, stageFilter, applyFrom, applyTo, q, page, setParams, deskPath]);

  useEffect(() => {
    deskScrollRestored.current = false;
    deskScrollUserMoved.current = false;
  }, [deskScrollKey]);

  useEffect(() => {
    const here = `${location.pathname}${location.search}`;
    let locked = false;
    const save = (y = window.scrollY) => {
      sessionStorage.setItem(deskScrollKey, String(y));
    };
    const onScroll = () => {
      if (locked || !deskScrollRestored.current) return;
      save();
    };
    const onUserMove = () => {
      if (!deskScrollRestored.current) return;
      deskScrollUserMoved.current = true;
    };
    const onLeaveClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest("a");
      if (!link) return;
      save();
      locked = true;
      window.setTimeout(() => {
        if (`${window.location.pathname}${window.location.search}` === here) locked = false;
      }, 400);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onUserMove, { passive: true });
    window.addEventListener("touchmove", onUserMove, { passive: true });
    document.addEventListener("click", onLeaveClick, true);
    return () => {
      locked = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onUserMove);
      window.removeEventListener("touchmove", onUserMove);
      document.removeEventListener("click", onLeaveClick, true);
    };
  }, [deskScrollKey, location.pathname, location.search]);

  useEffect(() => () => {
    if (certPreview?.url) URL.revokeObjectURL(certPreview.url);
  }, [certPreview]);

  async function openCertificate(applicationId: string, certificateNo: string | null) {
    setCertError(null);
    setCertBusyId(applicationId);
    try {
      const file = await services.certificationDocument(applicationId);
      if (certPreview?.url) URL.revokeObjectURL(certPreview.url);
      const url = URL.createObjectURL(file.blob);
      setCertPreview({
        title: certificateNo ? `證書 ${certificateNo}` : "電子證書",
        url,
        name: file.name || `${certificateNo || "certificate"}.pdf`,
      });
    } catch (error) {
      setCertError(error instanceof ClientError ? error.message : "無法開啟證書");
    } finally {
      setCertBusyId(null);
    }
  }

  const applications = useQuery({
    queryKey: ["workspace-apps", area, session.user?.id],
    queryFn: () => loadAllApplications((pageNum, pageSize) => services.applications({ page: pageNum, pageSize }), q),
    enabled: canApps,
    refetchOnMount: "always",
  });
  const isApplicant = session.user?.role === "APPLICANT";
  const contracts = useQuery({
    queryKey: [area === "portal" ? "contracts" : "admin-contracts", area === "portal" ? "mine" : "all", session.user?.id],
    queryFn: () => (area === "portal" ? services.myContracts() : services.adminContracts()),
    enabled: area === "portal" ? isApplicant : canContract,
    refetchOnMount: "always",
  });
  const renewals = useQuery({
    queryKey: ["renewals", area === "portal" ? "mine" : "admin", session.user?.id],
    queryFn: () => (area === "portal" ? services.myRenewals() : services.adminRenewals()),
    enabled: area === "portal" ? isApplicant : canContract,
    refetchOnMount: "always",
  });
  const portalPayments = useQuery({
    queryKey: ["my-payments", session.user?.id],
    queryFn: () => services.myPayments(),
    enabled: area === "portal" && isApplicant,
    refetchOnMount: "always",
  });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk", session.user?.id],
    queryFn: () => services.paymentDesk(),
    enabled: area === "admin" && canPay,
    refetchOnMount: "always",
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => services.categories(),
    enabled: area === "admin" && canApps,
  });
  const basic = useQuery({
    queryKey: ["basic-training", session.user?.id],
    queryFn: () => services.basicTrainingStatus(),
    enabled: area === "portal" && isApplicant,
    refetchOnMount: "always",
  });
  const organization = useQuery({
    queryKey: ["organization", session.user?.id],
    queryFn: () => services.organization(),
    enabled: area === "portal" && isApplicant,
    refetchOnMount: "always",
  });
  const quizInvites = useQuery({
    queryKey: ["portal-quiz-mail", "all", session.user?.id],
    queryFn: () => services.listQuizMailInvites(),
    enabled: area === "portal" && isApplicant,
    refetchOnMount: "always",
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
      // 載入中保持 null，避免誤當未通過而跳學習／藏草稿。
      basicPassed: basic.data ? Boolean(basic.data.passed || basic.data.requiredComplete) : null,
      requireBasic: policy?.requireBasicBeforeApply ?? true,
    };
  }, [area, basic.data]);
  const categoryLabelByCode = useMemo(() => {
    const map = new Map<string, string>();
    // 類別不顯示代號（VF-15）
    for (const item of categories.data ?? []) map.set(item.code, item.name);
    return map;
  }, [categories.data]);

  const focusedRows = useMemo(() => {
    const rows = buildDeskRows(
      area,
      focus,
      applications.data ?? [],
      payments,
      contracts.data ?? [],
      reminderDays,
      stageCtx,
      renewals.data ?? [],
    );
    return rows.map((row) => {
      // desk-rows 已用選方案／申請項目細分名稱（Halal廚房等）；勿再用官方 CAT_01「穆斯林友善餐廳」蓋掉。
      let next = row;
      if (!(row.categoryName && row.categoryName !== "—" && row.categoryCode && row.categoryName !== row.categoryCode) && row.categoryCode) {
        const label = categoryLabelByCode.get(row.categoryCode);
        if (label) next = { ...row, categoryName: label };
      }
      // 沒有合約讀取權限時，不能把「看不到合約」當成尚未產約。
      if (area === "admin" && !canContract) {
        const actions = (next.actions ?? []).filter((action) => action.label !== "補產空白合約");
        next = { ...next, actions, actionHref: actions[0]?.href ?? next.actionHref, actionLabel: actions[0]?.label ?? next.actionLabel };
      }
      if (area === "admin" && !canReconcile) {
        const actions = (next.actions ?? []).filter((action) => action.label !== "核帳");
        next = { ...next, actions, actionHref: actions[0]?.href ?? (next.actionLabel === "核帳" ? next.viewHref : next.actionHref), actionLabel: actions[0]?.label ?? (next.actionLabel === "核帳" ? "查看案件" : next.actionLabel) };
      }
      if (area === "admin" && session.user?.role === "CASE_OFFICER") {
        const actions = (next.actions ?? []).map((action) => {
          if (action.label !== "審查申請" && action.label !== "審核補件") return action;
          return {
            ...action,
            label: officerReviewActionLabel({
              role: session.user?.role,
              userId: session.user?.id,
              assignedToId: next.assignedToId,
              defaultLabel: action.label,
            }),
          };
        });
        next = { ...next, actions, actionHref: actions[0]?.href ?? next.actionHref, actionLabel: actions[0]?.label ?? next.actionLabel };
      }
      // 會計看不到申請進度時，不能把缺申請資料顯示成未申請。
      if (area === "admin" && !canReviewApps) {
        const paymentQueues = (next.queues ?? []).filter((item) => item === "未核案件" || item === "未付款" || item === "未核付款" || item === "未成立");
        const stage = paymentQueues[0]
          ?? (next.paymentLabel === "未付款" ? "未付款" : next.paymentLabel === "已付款" ? "已付款" : next.paymentLabel === "未成立" ? "未成立" : next.stage);
        const allowed = new Set<string>();
        if (canQuote) allowed.add("查看申請並報價");
        if (canManagePay) allowed.add("展延期限／未成立");
        if (canReconcile) {
          allowed.add("核帳");
          allowed.add("確認合約");
          allowed.add("發送通知");
        }
        const actions = (next.actions ?? []).filter((action) => allowed.has(action.label));
        next = {
          ...next,
          stage,
          queues: paymentQueues.length ? paymentQueues : [stage],
          applyAt: null,
          contractId: null,
          contractHref: null,
          contractLabel: "—",
          certificateNo: null,
          issuedOn: null,
          validUntil: null,
          actions,
          actionHref: actions[0]?.href ?? null,
          actionLabel: actions[0]?.label ?? "—",
        };
      }
      return next;
    });
  }, [area, canContract, canManagePay, canQuote, canReconcile, canReviewApps, focus, applications.data, payments, contracts.data, renewals.data, reminderDays, stageCtx, categoryLabelByCode, session.user?.id, session.user?.role]);

  const stageOptions = ADMIN_STAGE_FILTERS;

  const allRows = useMemo(() => {
    return focusedRows.filter((row) => {
      if (!matchesQuery(row, q)) return false;
      if (area !== "admin") return true;
      if (categoryFilter) {
        const hit = row.categoryCode === categoryFilter
          || row.categoryName.includes(categoryFilter)
          || (categoryLabelByCode.get(categoryFilter) ? row.categoryName === categoryLabelByCode.get(categoryFilter) : false);
        if (!hit) return false;
      }
      const resolvedStage = stageFilter === "未複審" ? "未核複審" : stageFilter;
      if (resolvedStage && row.stage !== resolvedStage && !(row.queues ?? []).includes(resolvedStage)) return false;
      if (applyFrom || applyTo) {
        if (!row.applyAt) return false;
        const day = new Date(row.applyAt).toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
        if (applyFrom && day < applyFrom) return false;
        if (applyTo && day > applyTo) return false;
      }
      return true;
    });
  }, [focusedRows, q, area, categoryFilter, stageFilter, applyFrom, applyTo, categoryLabelByCode]);

  const filtersActive = Boolean(categoryFilter || stageFilter || applyFrom || applyTo);

  const learningDeepLinkRows = useMemo(() => {
    if (area !== "portal" || focus !== "learning") return [];
    const applicationId = params.get("applicationId");
    const paymentId = params.get("paymentId");
    if (!applicationId && !paymentId) return [];
    const alreadyListed = allRows.some((row) => (
      (!applicationId || row.applicationId === applicationId) && (!paymentId || row.paymentId === paymentId)
    ));
    if (alreadyListed) return [];
    const historyRows = buildDeskRows(
      area,
      "all",
      applications.data ?? [],
      payments,
      contracts.data ?? [],
      reminderDays,
      stageCtx,
      renewals.data ?? [],
    );
    const hit = historyRows.find((row) => (
      (!applicationId || row.applicationId === applicationId) && (!paymentId || row.paymentId === paymentId)
    ));
    if (!hit?.applicationId) return [];
    const application = (applications.data ?? []).find((item) => item.id === hit.applicationId);
    if (!application || application.status !== "APPROVED" || application.certificateIssued === true) return [];
    if (!application.learningReportedAt) return [];
    return [hit];
  }, [allRows, applications.data, area, contracts.data, focus, params, payments, reminderDays, renewals.data, stageCtx]);

  const visibleRows = learningDeepLinkRows.length > 0 ? learningDeepLinkRows : allRows;
  const total = visibleRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = visibleRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const columns = area === "admin"
    ? ["案件編號", "業者名稱／編號", "驗證類別", "申請日期", "目前階段", "證書效期", "檔案下載", "操作"]
    : ["案件編號", "驗證類別", "方案", "申請日期", "目前階段", "付款", "合約", "證書效期", "操作"];

  async function downloadContractPdf(contractId: string, label: string) {
    setCertError(null);
    setFileBusyKey(`contract-${contractId}`);
    try {
      const file = await services.contractDocument(contractId);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name || `${label || "contract"}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setCertError(error instanceof ClientError ? error.message : "無法下載合約");
    } finally {
      setFileBusyKey(null);
    }
  }

  const paymentsLoading = area === "portal" ? portalPayments.isLoading : paymentDesk.isLoading;
  const paymentsError = area === "portal" ? portalPayments.error : paymentDesk.error;
  const loading = applications.isLoading || paymentsLoading || contracts.isLoading || (area === "portal" && organization.isLoading) || (area === "portal" && quizInvites.isLoading) || (area === "portal" && basic.isLoading) || (area === "portal" && renewals.isLoading);
  const fetching = applications.isFetching || (area === "portal" ? portalPayments.isFetching : paymentDesk.isFetching) || contracts.isFetching;
  const errored = applications.error || paymentsError || contracts.error || (area === "portal" ? organization.error : null);

  useLayoutEffect(() => {
    if (loading || errored) return;
    const saved = Number(sessionStorage.getItem(deskScrollKey) || "0");
    const apply = () => {
      if (saved > 0 && !deskScrollUserMoved.current) window.scrollTo(0, saved);
      deskScrollRestored.current = true;
    };
    apply();
    queueMicrotask(apply);
  }, [deskScrollKey, loading, errored, pageRows.length, location.key]);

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

      {focus === "learning" && loading ? <p className="text-sm text-[var(--muted)]">正在載入未學習案件…</p> : null}
      {focus === "learning" && errored ? <ErrorText message="無法載入未學習案件" /> : null}

      {contracts.isError ? (
        <ErrorText message={contracts.error instanceof ClientError ? contracts.error.message : "無法載入合約，案件表的合約欄會暫時空白。"} />
      ) : null}

      {focus !== "select-plan" ? (
        <>
          {area === "admin" ? (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
              <Field label="驗證類別">
                <SelectInput
                  aria-label="篩選驗證類別"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                >
                  <option value="">全部類別</option>
                  {(categories.data ?? []).map((item) => (
                    <option key={item.id} value={item.code}>{item.name}</option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="目前階段">
                <SelectInput
                  aria-label="篩選目前階段"
                  value={stageFilter}
                  onChange={(event) => setStageFilter(event.target.value)}
                >
                  <option value="">全部階段</option>
                  {stageOptions.map((stage) => (
                    <option key={stage} value={stage}>{stage}</option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="申請日期起">
                <TextInput type="date" aria-label="申請日期起" value={applyFrom} onChange={(event) => setApplyFrom(event.target.value)} />
              </Field>
              <Field label="申請日期迄">
                <TextInput type="date" aria-label="申請日期迄" value={applyTo} onChange={(event) => setApplyTo(event.target.value)} />
              </Field>
              <Field label="搜尋業者">
                <TextInput
                  className="w-56"
                  placeholder="名稱或統編"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  aria-label="搜尋業者名稱或統編"
                />
              </Field>
              <Button
                variant="ghost"
                disabled={!filtersActive && !q}
                onClick={() => {
                  setCategoryFilter("");
                  setStageFilter("");
                  setApplyFrom("");
                  setApplyTo("");
                  setQ("");
                }}
              >
                清除篩選
              </Button>
            </div>
          ) : null}

          <SectionHeader
            title={loading ? "載入中…" : `共 ${total} 筆`}
            hint={undefined}
            actions={area === "admin" ? undefined : (
              <TextInput
                className="w-56"
                placeholder="搜尋案件編號"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                aria-label="搜尋案件"
              />
            )}
          />

          {loading ? <p>載入中…</p> : null}
          {errored ? <ErrorText message="無法載入案件表" /> : null}
          {!loading && !errored && pageRows.length === 0 ? (
            <Empty
              title="沒有符合的資料"
              body={
                filtersActive || q
                  ? "沒有符合目前篩選條件的資料，請調整後再試。"
                  : focus === "all"
                    ? "目前沒有案件。"
                    : undefined
              }
            />
          ) : null}

          {!loading && !errored && pageRows.length > 0 && area === "portal" ? (
            <div className="co-page">
              <div className="co-list is-operation">
                {pageRows
                  .filter((row) => {
                    const applicationId = params.get("applicationId");
                    const paymentId = params.get("paymentId");
                    if (applicationId && row.applicationId !== applicationId) return false;
                    if (paymentId && row.paymentId !== paymentId) return false;
                    return true;
                  })
                  .map((row) => {
                  const bundle = bundleFromDeskRow(row, payments, contracts.data ?? [], applications.data ?? []);
                  const work = focus === "learning"
                    ? <PortalLearningPanel bundle={bundle} origin={origin} onReportLearning={documents.actions.onReportLearning} busyKey={documents.busyKey} />
                    : focus === "review-result" && row.applicationId
                      ? <PortalReviewResultPanel applicationId={row.applicationId} />
                      : focus === "second-review" && row.applicationId
                        ? <PortalSecondReviewPanel applicationId={row.applicationId} />
                        : focus === "unpaid"
                          ? <PortalUnpaidPanel bundle={bundle} />
                          : focus === "draft"
                            ? <PortalDraftPanel bundle={bundle} />
                            : focus === "unsigned"
                              ? <PortalUnsignedPanel bundle={bundle} />
                              : focus === "supplement" && row.applicationId
                                ? <PortalSupplementPanel applicationId={row.applicationId} />
                                : focus === "void"
                                  ? <PortalVoidPanel bundle={bundle} />
                                  : focus === "certified"
                                    ? <PortalCertifiedPanel bundle={bundle} />
                                    : null;
                  return (
                    <PortalCaseCard
                      key={row.key}
                      bundle={bundle}
                      org={organization.data}
                      basicPassed={basic.data ? Boolean(basic.data.passed || basic.data.requiredComplete) : null}
                      origin={origin}
                      passedPeople={quizInvites.isSuccess ? passedPeopleForPortalCase(quizInvites.data, bundle) : null}
                      passedPeopleFailed={quizInvites.isError}
                      open={false}
                      onToggle={() => undefined}
                      busyKey={documents.busyKey}
                      shortcuts={portalQueueShortcuts(row, origin, focus)}
                      actions={documents.actions}
                      variant="operation"
                      work={work}
                    />
                  );
                })}
              </div>
            </div>
          ) : null}
          {area === "portal" ? documents.layer : null}

          {!loading && !errored && pageRows.length > 0 && area === "admin" ? (
            <div className={`case-desk-table data-table-scroll rounded-lg border border-[var(--line)] bg-[var(--surface)] ${area === "admin" ? "case-desk-table--admin" : ""} ${fetching ? "opacity-70" : ""}`} aria-busy={fetching}>
              <table className={`data-table w-full text-left text-[15px] leading-6 ${area === "admin" ? "" : "min-w-[960px]"}`}>
                <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                  <tr>
                    {columns.map((column) => (
                      <th key={column} className="px-3 py-3 font-medium">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => (
                    <tr key={row.key} className={tableRowClass}>
                      <td className="px-3 py-3 font-medium">
                        {row.applicationNo === "—" ? (
                          row.applicationNo
                        ) : (
                          <Link className="text-[var(--link)] underline" to={withReturnTo(row.viewHref, origin)}>{row.applicationNo}</Link>
                        )}
                      </td>
                      {area === "admin" ? (
                        <td className="px-3 py-3">
                          <OrgLink name={row.organizationName} organizationId={row.organizationId} />
                          <div className="mt-1 text-xs text-[var(--muted)]">{row.taxId || "—"}</div>
                        </td>
                      ) : null}
                      <td className="px-3 py-3">{row.categoryName}</td>
                      {area !== "admin" ? <td className="px-3 py-3">{row.planName}</td> : null}
                      <td className={`px-3 py-3 ${area === "admin" ? "" : "whitespace-nowrap"}`}>{applyAtCell(row.applyAt)}</td>
                      <td className="px-3 py-3">
                        <Badge tone={stageTone(row.stage)}>{row.stage}</Badge>
                        {(row.queues ?? []).filter((item) => item !== row.stage).length ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(row.queues ?? []).filter((item) => item !== row.stage).map((item) => (
                              <Badge key={item} tone={stageTone(item)}>{item}</Badge>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      {area !== "admin" ? (
                        <>
                          <td className="px-3 py-3">
                            {row.paymentHref ? (
                              <Link className="text-[var(--link)] underline" to={row.paymentHref}>{row.paymentLabel}</Link>
                            ) : row.paymentLabel}
                            {row.kind === "payment" && row.planName !== "—" ? (
                              <div className="mt-1 text-xs text-[var(--muted)]">{row.planName}</div>
                            ) : null}
                          </td>
                          <td className="px-3 py-3 break-words">
                            {row.contractHref ? (
                              <Link className="text-[var(--link)] underline" to={row.contractHref}>{row.contractLabel}</Link>
                            ) : row.contractLabel}
                          </td>
                        </>
                      ) : null}
                      <td className="px-3 py-3">
                        <CertificateValidityCell
                          row={row}
                          onOpen={undefined}
                          area={area}
                        />
                      </td>
                      {area === "admin" ? (
                        <td className="px-3 py-3">
                          <div className="flex flex-col gap-1 text-sm">
                            {row.contractId ? (
                              <button
                                type="button"
                                className="text-left text-[var(--link)] underline disabled:opacity-50"
                                disabled={fileBusyKey === `contract-${row.contractId}`}
                                onClick={() => void downloadContractPdf(row.contractId!, row.applicationNo)}
                              >
                                {fileBusyKey === `contract-${row.contractId}` ? "下載中…" : "合約 PDF"}
                              </button>
                            ) : (
                              <span className="text-[var(--muted)]">合約 —</span>
                            )}
                            {row.applicationId && row.certificateNo ? (
                              <button
                                type="button"
                                className="text-left text-[var(--link)] underline disabled:opacity-50"
                                disabled={certBusyId === row.applicationId}
                                onClick={() => void openCertificate(row.applicationId!, row.certificateNo)}
                              >
                                {certBusyId === row.applicationId ? "開啟中…" : "證書 PDF"}
                              </button>
                            ) : (
                              <span className="text-[var(--muted)]">證書 —</span>
                            )}
                          </div>
                        </td>
                      ) : null}
                      <td className="px-3 py-3">
                        {(row.actions?.length ? row.actions : (row.actionHref && row.actionLabel ? [{ href: row.actionHref, label: row.actionLabel }] : [])).length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {(row.actions?.length ? row.actions : [{ href: row.actionHref as string, label: row.actionLabel as string }]).map((action) => {
                              const href = area === "admin" ? deskActionHref(action, row) : (action.href ?? row.viewHref);
                              if (!href) return null;
                              return (
                                <Link
                                  key={`${action.label}-${href}`}
                                  className="text-[var(--link)] underline"
                                  to={area === "admin" ? withReturnTo(href, origin) : href}
                                >{action.label}</Link>
                              );
                            })}
                          </div>
                        ) : row.actionLabel ? (
                          <span className="text-sm text-[var(--muted)]">{row.actionLabel}</span>
                        ) : (
                          <span className="text-sm text-[var(--muted)]">—</span>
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

      {certError ? <ErrorText message={certError} /> : null}
      {certPreview ? (
        <Modal
          title={certPreview.title}
          wide
          onClose={() => {
            URL.revokeObjectURL(certPreview.url);
            setCertPreview(null);
          }}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <a className="inline-flex items-center justify-center rounded-md bg-[var(--pri)] px-3 py-2 text-sm font-medium text-white no-underline" href={certPreview.url} download={certPreview.name}>
                下載 PDF
              </a>
              <a className="inline-flex items-center justify-center rounded-md border border-[var(--line)] px-3 py-2 text-sm no-underline" href={certPreview.url} target="_blank" rel="noopener noreferrer">
                另開視窗
              </a>
            </div>
            <iframe title={certPreview.title} src={certPreview.url} className="h-[70vh] w-full rounded-md border border-[var(--line)] bg-white" />
          </div>
        </Modal>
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
