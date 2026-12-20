import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
  type ApplicationListItem,
  type PaymentItem,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { OrgLink } from "../../components/OrgLink";
import { AdminPageHeader, Badge, Button, Empty, ErrorText, Field, Modal, Pager, SectionHeader, SelectInput, TextInput, tableRowClass } from "../../components/ui";
import { buildDeskRows, type CaseFocus, type DeskRow, type StageContext } from "../../lib/desk-rows";
import { PortalCaseOverviewPage } from "../portal/PortalCaseOverviewPage";
import { ClientError } from "../../services/types";

export type { CaseFocus } from "../../lib/desk-rows";

const PAGE_SIZE = 20;

const portalFocusMeta: Record<string, { title: string }> = {
  all: { title: "驗證歷程" },
  "select-plan": { title: "選方案" },
  unpaid: { title: "未付款" },
  unsigned: { title: "未簽約" },
  draft: { title: "未申請" },
  supplement: { title: "未補件" },
  "second-review": { title: "未複審" },
  "review-result": { title: "查核結果（尚未發證）" },
  learning: { title: "未學習" },
  certified: { title: "核發證書（已發證）" },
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

const ADMIN_STAGE_FILTERS = [
  "未核案件",
  "未付款",
  "未核付款",
  "待確認合約",
  "未核合約",
  "未核簽約",
  "未核申請",
  "未核補件",
  "未核複審",
  "未核證書",
  "核發證書",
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

/** 證書效期僅核發後顯示（有證號才算）。 */
function CertificateValidityCell({
  row,
  onOpen,
}: {
  row: DeskRow;
  onOpen?: (applicationId: string, certificateNo: string | null) => void;
}) {
  if (!row.certificateNo) return <span className="text-[var(--muted)]">—</span>;
  const note = row.validUntil ? certificateValidityNote(row.validUntil, row.issuedOn) : null;
  const range = row.issuedOn && row.validUntil ? `${row.issuedOn} ～ ${row.validUntil}` : row.validUntil;
  return (
    <span className="block leading-5">
      {range ? <span className="block whitespace-nowrap">{range}</span> : <span>—</span>}
      {note ? <span className="block whitespace-nowrap text-[var(--muted)]">{note}</span> : null}
      <span className="mt-1 block text-xs text-[var(--muted)]">證號 {row.certificateNo}</span>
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
  return [row.applicationNo, row.organizationName, row.taxId, row.categoryName, row.planName, row.stage]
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

export function PortalCaseDesk() {
  const [params] = useSearchParams();
  // 無 focus＝驗證歷程主頁，改用進度總覽（示意）內容。
  if (!params.get("focus")) {
    return <PortalCaseOverviewPage />;
  }
  return <CaseDesk area="portal" />;
}

export function AdminCaseDesk() {
  return <CaseDesk area="admin" />;
}

function CaseDesk({ area }: { area: "portal" | "admin" }) {
  const services = useServices();
  const session = useSession();
  const features = new Set(session.user?.featureKeys ?? []);
  const canPay = area === "portal"
    || features.has("payments.quote")
    || features.has("payments.reconcile")
    || features.has("payments.manage");
  const canQuote = area === "portal" || features.has("payments.quote");
  const canReconcile = area === "portal" || features.has("payments.reconcile");
  const canContract = area === "portal" || features.has("contracts.issue");
  const canApps = area === "portal" || features.has("applications.initial_review") || features.has("applications.site_review") || features.has("applications.review") || features.has("applications.decide") || canPay || canContract;
  const [params, setParams] = useSearchParams();
  const rawFocus = parseFocus(params.get("focus"), area);
  const focus: CaseFocus = area === "admin" && rawFocus === "quoted" && !canQuote
    ? "all"
    : area === "admin" && rawFocus === "payment-review" && !canReconcile
      ? "all"
      : rawFocus;
  const metaMap = area === "portal" ? portalFocusMeta : adminFocusMeta;
  const meta = metaMap[focus] ?? metaMap.all!;
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(() => (area === "admin" ? params.get("category") ?? "" : ""));
  const [stageFilter, setStageFilter] = useState(() => (area === "admin" ? params.get("stage") ?? "" : ""));
  const [page, setPage] = useState(1);
  const [certPreview, setCertPreview] = useState<{ title: string; url: string; name: string } | null>(null);
  const [certBusyId, setCertBusyId] = useState<string | null>(null);
  const [certError, setCertError] = useState<string | null>(null);
  const [fileBusyKey, setFileBusyKey] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [focus, q, categoryFilter, stageFilter]);

  useEffect(() => {
    if (area !== "admin") return;
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      const before = next.toString();
      if (categoryFilter) next.set("category", categoryFilter);
      else next.delete("category");
      if (stageFilter) next.set("stage", stageFilter);
      else next.delete("stage");
      next.delete("plan");
      return next.toString() === before ? prev : next;
    }, { replace: true });
  }, [area, categoryFilter, stageFilter, setParams]);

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
    queryKey: ["workspace-apps", area, q],
    queryFn: () => loadAllApplications((pageNum, pageSize) => services.applications({ q, page: pageNum, pageSize }), q),
    enabled: canApps,
  });
  const isApplicant = session.user?.role === "APPLICANT";
  const contracts = useQuery({
    queryKey: [area === "portal" ? "contracts" : "admin-contracts", area === "portal" ? "mine" : "all"],
    queryFn: () => (area === "portal" ? services.myContracts() : services.adminContracts()),
    enabled: area === "portal" ? isApplicant : canContract,
  });
  const renewals = useQuery({
    queryKey: ["renewals", area === "portal" ? "mine" : "admin"],
    queryFn: () => (area === "portal" ? services.myRenewals() : services.adminRenewals()),
    enabled: area === "portal" ? isApplicant : canContract,
  });
  const portalPayments = useQuery({
    queryKey: ["my-payments"],
    queryFn: () => services.myPayments(),
    enabled: area === "portal" && isApplicant,
  });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk"],
    queryFn: () => services.paymentDesk(),
    enabled: area === "admin" && canPay,
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => services.categories(),
    enabled: area === "admin" && canApps,
  });
  const basic = useQuery({
    queryKey: ["basic-training"],
    queryFn: () => services.basicTrainingStatus(),
    enabled: area === "portal" && isApplicant,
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
      if (row.categoryName && row.categoryName !== "—" && row.categoryCode && row.categoryName !== row.categoryCode) {
        return row;
      }
      if (!row.categoryCode) return row;
      const label = categoryLabelByCode.get(row.categoryCode);
      if (!label) return row;
      return { ...row, categoryName: label };
    });
  }, [area, focus, applications.data, payments, contracts.data, renewals.data, reminderDays, stageCtx, categoryLabelByCode]);

  const stageOptions = useMemo(() => {
    const present = new Set(focusedRows.map((row) => row.stage));
    return ADMIN_STAGE_FILTERS.filter((stage) => present.has(stage));
  }, [focusedRows]);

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
      if (stageFilter && row.stage !== stageFilter) return false;
      return true;
    });
  }, [focusedRows, q, area, categoryFilter, stageFilter, categoryLabelByCode]);

  const filtersActive = Boolean(categoryFilter || stageFilter);

  const total = allRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = allRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
        <p className="text-sm text-[var(--muted)]">
          付完款、還沒送出驗證申請的會出現在這裡（含還在等承辦確認合約內容）。請從列上的「申請」或「填寫申請」進入。
          若階段顯示「未學習」，請先完成驗證須知。
          「查核結果／核發證書」是申請送審之後的階段，不會出現付完款未申請的資料。
        </p>
      ) : null}

      {focus === "learning" ? (
        <p className="text-sm">
          付完款後請先完成驗證須知／基礎課，通過後會進入「未申請」。
          <Link className="ml-2 text-[var(--link)] underline" to="/portal/training/basic">前往基礎課程</Link>
        </p>
      ) : null}

      {focus === "review-result" && area === "portal" ? (
        <p className="text-sm text-[var(--muted)]">
          <strong className="font-medium text-[var(--ink)]">查核結果</strong>
          ＝現場複審已經做完、但<strong className="font-medium text-[var(--ink)]">還沒發電子證書</strong>的案件（可看各附件通過／未通過與簽名）。
          已發證的請到「核發證書」。付完款還沒申請的請到
          {" "}
          <Link className="text-[var(--link)] underline" to="/portal/cases?focus=draft">未申請</Link>
          。
        </p>
      ) : null}

      {focus === "certified" && area === "portal" ? (
        <p className="text-sm text-[var(--muted)]">
          <strong className="font-medium text-[var(--ink)]">核發證書</strong>
          ＝已經有證書編號、可下載 PDF 的案件（與「查核結果」不重複）。
          付完款還沒申請的請到
          {" "}
          <Link className="text-[var(--link)] underline" to="/portal/cases?focus=draft">未申請</Link>
          。
        </p>
      ) : null}

      {contracts.isError ? (
        <ErrorText message={contracts.error instanceof ClientError ? contracts.error.message : "無法載入合約，案件表的合約欄會暫時空白。"} />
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

          {area === "admin" ? (
            <div className="grid gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:grid-cols-2 lg:grid-cols-3">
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
              <div className="flex items-end">
                <Button
                  variant="ghost"
                  disabled={!filtersActive && !q}
                  onClick={() => {
                    setCategoryFilter("");
                    setStageFilter("");
                    setQ("");
                  }}
                >
                  清除篩選
                </Button>
              </div>
            </div>
          ) : null}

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
                    : "這個階段目前沒有資料。"
              }
            />
          ) : null}

          {pageRows.length > 0 ? (
            <div className={`case-desk-table rounded-lg border border-[var(--line)] bg-[var(--surface)] ${area === "admin" ? "case-desk-table--admin overflow-x-hidden" : "overflow-x-auto"}`}>
              <table className={`w-full table-fixed text-left text-[15px] leading-6 ${area === "admin" ? "min-w-0 max-w-full" : "min-w-[960px]"}`}>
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
                          <Link className="text-[var(--link)] underline" to={row.viewHref}>{row.applicationNo}</Link>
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
                          onOpen={area === "portal"
                            ? (applicationId, certificateNo) => {
                              void openCertificate(applicationId, certificateNo);
                            }
                            : undefined}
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
                        {row.actionHref && row.actionLabel ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Link className="text-[var(--link)] underline" to={row.actionHref}>{row.actionLabel}</Link>
                            {area === "portal" && row.actionLabel === "上傳單據" ? (
                              <button type="button" className="btn btn-secondary rounded-md px-2.5 py-1 text-sm">線上付款</button>
                            ) : null}
                          </div>
                        ) : row.actionLabel ? (
                          <span className="text-sm text-[var(--muted)]">{row.actionLabel}</span>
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
