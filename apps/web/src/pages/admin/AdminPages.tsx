import { AUDIT_CATEGORIES, TRAINING_CATEGORY_OPTIONS, applicationStatusLabels, auditActionLabel, auditCategoryDetail, auditCategoryOf, auditEntityLabel, buildQuizInviteEmailCsv, certificateDefaultUntil, contractTermInclusiveDays, courseDeliveryLabels, courseDisplayStatus, courseOccupancyLabel, courseSessionModeLabel, courseStatusLabels, defaultContractDateFields, formatSiteReviewSchedule, layoutCertificateRowsHtml, matchCertificateTemplates, parseQuizInviteEmailCsv, planWizardCardById, taipeiDateString, trainingTrackLabels, type ApplicationDetail, type ApplicationListItem, type CourseStatus, type TrainingTrack } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { ApplicationReview } from "./ApplicationReview";
import { OrgLink } from "../../components/OrgLink";
import { SiteReviewCalendar } from "../../components/SiteReviewCalendar";
import { AdminPageHeader, Badge, Button, Card, DataTable, Empty, ErrorText, Field, Modal, Pager, SectionHeader, SelectInput, TextArea, TextInput, tableRowClass, NoticeText, failNotice, type Notice } from "../../components/ui";
import { PermissionsPage, SiteReviewBody } from "./InfoAdminPages";
import { formatTaipei } from "../../lib/format";
import { invalidateWorkspaceDesk, useWorkspaceBadges } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";
import type { NavFromState } from "../../components/shell/Shell";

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

function ModBadge({ count, tone }: { count?: number; tone?: "r" | "a" | "g" }) {
  if (!count || count <= 0) return null;
  const toneClass = tone === "a" ? "is-amber" : tone === "g" ? "is-green" : "";
  return <span className={`mod-badge ${toneClass}`}>{count}</span>;
}

function ModTile({ label, to, count, tone }: { label: string; to: string; count?: number; tone?: "r" | "a" | "g" }) {
  const inProgress = Boolean(count && count > 0 && tone !== "g");
  const completed = Boolean(count && count > 0 && tone === "g");
  const stateClass = inProgress ? " is-active" : completed ? " is-done" : "";
  return (
    <Link to={to} className={`mod-tile${stateClass}`}>
      <span>{label}</span>
      <ModBadge count={count} tone={tone} />
    </Link>
  );
}

function ModCard({ title, items }: { title: string; items: Array<{ label: string; to: string; count?: number; tone?: "r" | "a" | "g" }> }) {
  if (!items.length) return null;
  return (
    <div className="mod-card">
      <div className="mod-card-head">{title}</div>
      <div className="mod-card-body">
        {items.map((item) => <ModTile key={item.label} {...item} />)}
      </div>
    </div>
  );
}

export function AdminHome() {
  const session = useSession();
  const services = useServices();
  const features = new Set(session.user?.featureKeys ?? []);
  const badges = useWorkspaceBadges("admin");
  const canReview = features.has("applications.initial_review") || features.has("applications.site_review") || features.has("applications.review") || features.has("applications.decide");
  const canInitial = features.has("applications.initial_review") || features.has("applications.review") || features.has("applications.decide");
  const canSite = features.has("applications.site_review") || features.has("applications.review") || features.has("applications.decide");
  const canDecide = features.has("applications.decide");
  const canQuote = features.has("payments.quote");
  const canReconcile = features.has("payments.reconcile");
  const canManagePay = features.has("payments.manage");
  const canContract = features.has("contracts.issue");
  const canTraining = features.has("training.manage");
  const canUsers = features.has("users.manage");
  const canCms = features.has("cms.edit");
  const canReports = features.has("reports.export");
  const canAudit = features.has("audit.view");
  const scheduledReviews = useQuery({
    queryKey: ["workspace-apps", "admin", "site-review-calendar"],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ status: "SECOND_REVIEW", page, pageSize })),
    enabled: canReview,
  });
  const badge = (to: string) => badges[to];
  const cases = [
    canReview || canDecide ? { label: "案件總覽", to: "/admin/cases", count: badge("/admin/cases")?.count, tone: badge("/admin/cases")?.tone ?? ("g" as const) } : null,
    canQuote ? { label: "未核案件", to: "/admin/cases?focus=quoted", count: badge("/admin/cases?focus=quoted")?.count } : null,
    canReconcile ? { label: "未核付款", to: "/admin/cases?focus=payment-review", count: badge("/admin/cases?focus=payment-review")?.count, tone: "a" as const } : null,
    canContract ? { label: "待確認合約", to: "/admin/contracts/issue", count: badge("/admin/contracts/issue")?.count, tone: "a" as const } : null,
    canContract ? { label: "待確認合約效期", to: "/admin/contracts?tab=prepared", count: badge("/admin/contracts?tab=prepared")?.count, tone: "a" as const } : null,
    canInitial ? { label: "未核申請", to: "/admin/cases?focus=submitted", count: badge("/admin/cases?focus=submitted")?.count, tone: "a" as const } : null,
    canReview ? { label: "未核補件", to: "/admin/cases?focus=supplement", count: badge("/admin/cases?focus=supplement")?.count } : null,
    canSite ? { label: "未核複審", to: "/admin/cases?focus=second-review", count: badge("/admin/cases?focus=second-review")?.count, tone: "a" as const } : null,
    canContract ? { label: "未核合約", to: "/admin/cases?focus=unsigned", count: badge("/admin/cases?focus=unsigned")?.count, tone: "a" as const } : null,
    canDecide ? { label: "未核證書", to: "/admin/cases?focus=certificate-review", count: badge("/admin/cases?focus=certificate-review")?.count, tone: "g" as const } : null,
    canContract ? { label: "續約提醒", to: "/admin/cases?focus=renewal", count: badge("/admin/cases?focus=renewal")?.count, tone: "r" as const } : null,
    canContract || canDecide || canManagePay
      ? {
          label: "範本管理",
          to: canDecide
            ? "/admin/application-forms"
            : canContract
              ? "/admin/contracts/templates"
              : "/admin/payments/plans",
        }
      : null,
    canDecide ? { label: "申請單管理", to: "/admin/application-forms" } : null,
    canContract ? { label: "合約範本", to: "/admin/contracts/templates" } : null,
    canContract ? { label: "大小章", to: "/admin/contracts/seals" } : null,
    canManagePay ? { label: "方案管理", to: "/admin/payments/plans" } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  const learning = canTraining ? [
    { label: "驗證須知", to: "/admin/training/basic" },
    { label: "課程安排", to: "/admin/courses" },
    { label: "測驗邀請", to: "/admin/training/quiz-mail" },
    { label: "專班申請", to: "/admin/training/company", count: badge("/admin/training/company-requests")?.count },
    { label: "資源下載", to: "/admin/training/resources/courses" },
    { label: "管理", to: "/admin/training/manage" },
  ] : [];
  const manage = [
    canReports ? { label: "營運報表", to: "/admin/reports" } : null,
    canReports ? { label: "問卷調查", to: "/admin/surveys" } : null,
    canReports ? { label: "追蹤成效", to: "/admin/tracking" } : null,
    canUsers ? { label: "會員管理", to: "/admin/organizations" } : null,
    canUsers ? { label: "權限管理", to: "/admin/permissions" } : null,
    canUsers ? { label: "訊息通知", to: "/admin/notifications" } : null,
    canCms ? { label: "一頁式主頁", to: "/admin/studio" } : null,
    canAudit ? { label: "歷程記錄", to: "/admin/audit-logs" } : null,
    canUsers || canManagePay ? { label: "全域設定", to: "/admin/settings" } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  return (
    <div className="space-y-4">
      {cases.length + learning.length + manage.length === 0 ? (
        <Empty title="這個帳號沒有工作總覽項目" body="請管理員在權限裡勾選要使用的功能。" />
      ) : (
        <div className="mod-grid">
          <ModCard title="１．申請驗證" items={cases} />
          <ModCard title="２．教育訓練" items={learning} />
          <ModCard title="３．營運管理" items={manage} />
        </div>
      )}
      {canReview ? (
        scheduledReviews.isLoading
          ? <p className="text-sm text-[var(--muted)]">載入複審行事曆…</p>
          : <SiteReviewCalendar apps={scheduledReviews.data ?? []} />
      ) : null}
    </div>
  );
}

const caseReviewStatuses = [
  ["SUBMITTED", "已送件", "業者剛送出，還沒開始審文件。", "/admin/applications"],
  ["INITIAL_REVIEW", "初審中", "承辦正在看文件。還沒到核定。", "/admin/applications/initial-review"],
  ["NEED_SUPPLEMENT", "待補件", "退回業者改指定欄位。改完送回當初要求補件的階段。", "/admin/applications/need-supplement"],
  ["SECOND_REVIEW", "複審中", "初審通過後，指定的複審人員在這裡做現場複審。通過後仍留在案件審查，進入待核定。", "/admin/applications/second-review"],
  ["FINAL_REVIEW", "待核定", "初審和現場複審都過了，由有「核定與發證」的承辦核定或退件；管理員可支援覆寫。", "/admin/applications/final-review"],
  ["APPROVED", "已核定", "管理員已核定。請先確認合約效期並完成簽約，再核發證書。", "/admin/applications/approved"],
  ["REJECTED", "已退件", "管理員已退件，案件結束。", "/admin/applications/rejected"],
] as const;

const caseReviewStatusByPath: Record<string, (typeof caseReviewStatuses)[number][0]> = {
  "/admin/applications": "SUBMITTED",
  "/admin/applications/initial-review": "INITIAL_REVIEW",
  "/admin/applications/need-supplement": "NEED_SUPPLEMENT",
  "/admin/applications/second-review": "SECOND_REVIEW",
  "/admin/applications/final-review": "FINAL_REVIEW",
  "/admin/applications/approved": "APPROVED",
  "/admin/applications/rejected": "REJECTED",
};

export function AdminApplicationList() {
  const services = useServices();
  const location = useLocation();
  const [params] = useSearchParams();
  const fromPath = caseReviewStatusByPath[location.pathname];
  const requested = params.get("status");
  const status =
    fromPath
    ?? (caseReviewStatuses.some(([id]) => id === requested) ? (requested as (typeof caseReviewStatuses)[number][0]) : "SUBMITTED");
  const stage = caseReviewStatuses.find(([id]) => id === status);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [status]);
  const query = useQuery({ queryKey: ["admin-applications", q, status, page], queryFn: () => services.applications({ q, status, page }) });
  const items = query.data?.items ?? [];
  const meta = query.data?.meta;
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="案件審查"
        description="業者送出的驗證申請依審查階段分開處理。點案件編號進入送件表審查。"
        actions={<Button variant="secondary" onClick={async () => downloadText("applications.csv", await services.exportApplications())}>匯出 CSV</Button>}
      />
      <SectionHeader
        title={`${stage?.[1] ?? "已送件"}案件`}
        hint={stage?.[2]}
        actions={<TextInput className="w-56" placeholder="搜尋編號或業者" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} aria-label="搜尋案件" />}
      />
      {query.isLoading ? <p>載入中…</p> : null}
      {!query.isLoading && items.length === 0 ? <Empty title="沒有符合的案件" body="這裡只看已送出的案件。草稿留在業者會員區。" /> : null}
      {items.length > 0 ? (
        <DataTable columns={["編號", "業者", "類別", "承辦", ...(status === "SECOND_REVIEW" ? ["複審人員", "複審時間"] : []), "送件時間", "狀態", "操作"]}>
          {items.map((item) => (
            <tr key={item.id} className={tableRowClass}>
              <td className="p-3 font-medium">{item.applicationNo}</td>
              <td className="p-3"><OrgLink name={item.organizationName} organizationId={item.organizationId} /></td>
              <td className="p-3">{item.categoryName}</td>
              <td className="p-3">{item.assignedToName ?? "未派案"}</td>
              {status === "SECOND_REVIEW" ? <td className="p-3">{item.siteReviewerName ?? "未指定"}</td> : null}
              {status === "SECOND_REVIEW" ? <td className="p-3 whitespace-nowrap">{formatSiteReviewSchedule(item.siteReviewScheduledAt)}</td> : null}
              <td className="p-3 whitespace-nowrap">{formatTaipei(item.submittedAt)}</td>
              <td className="p-3"><Badge tone={applicationStatusLabels[item.status].tone}>{applicationStatusLabels[item.status].label}</Badge></td>
              <td className="p-3"><Link className="text-[var(--link)] underline" to={`/admin/applications/${item.id}`} state={{ navFrom: location.pathname } satisfies NavFromState}>審查</Link></td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      {meta && items.length > 0 ? <Pager page={meta.page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} /> : null}
    </div>
  );
}

export function AdminCertificatesPage() {
  const services = useServices();
  const location = useLocation();
  const part: "pending" | "issued" = location.pathname.endsWith("/issued") ? "issued" : "pending";
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [part]);
  const query = useQuery({ queryKey: ["admin-applications", q, "APPROVED", part, page], queryFn: () => services.applications({ q, status: "APPROVED", certification: part, page }) });
  const mismatches = useQuery({ queryKey: ["contract-term-mismatches"], queryFn: () => services.contractTermMismatches(), enabled: part === "issued" });
  const items = query.data?.items ?? [];
  const meta = query.data?.meta;
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="電子證書"
        description="合約確認簽約後的案件在這裡發證。證書效期依已簽署合約自動帶入，儲存後移到「已發證」，業者即可下載 PDF。"
      />
      {part === "issued" && (mismatches.data?.length ?? 0) > 0 ? (
        <Card className="space-y-2 border-amber-300 bg-amber-50">
          <h2 className="font-semibold text-amber-950">歷史合約與證書效期不一致</h2>
          <p className="text-sm text-amber-950">以下資料只提示、不自動覆寫已簽署合約或已核發證書。請人工確認後再處理。</p>
          <DataTable columns={["業者", "案件", "合約", "合約效期", "證書", "證書效期", "到期差異"]}>
            {mismatches.data?.map((row) => (
              <tr key={`${row.contractId}-${row.certificateNo}`} className={tableRowClass}>
                <td className="p-3">{row.organizationName}</td>
                <td className="p-3"><Link className="text-[var(--link)] underline" to={`/admin/applications/${row.applicationId}`}>{row.applicationNo}</Link></td>
                <td className="p-3">{row.contractNo}</td>
                <td className="p-3 whitespace-nowrap">{row.contractStartsOn ?? "—"}～{row.contractExpiresOn ?? "—"}</td>
                <td className="p-3">{row.certificateNo}</td>
                <td className="p-3 whitespace-nowrap">{row.certificateStartsOn ?? "—"}～{row.certificateExpiresOn}</td>
                <td className="p-3">{row.endDiffDays == null ? "—" : `${row.endDiffDays} 天`}</td>
              </tr>
            ))}
          </DataTable>
        </Card>
      ) : null}
      <SectionHeader
        title={part === "pending" ? "待發證案件" : "已發證案件"}
        hint={meta ? `共 ${meta.total} 件` : undefined}
        actions={<TextInput className="w-56" placeholder="搜尋編號或業者" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} aria-label="搜尋證書案件" />}
      />
      {query.isLoading ? <p>載入中…</p> : null}
      {!query.isLoading && items.length === 0 ? (
        <Empty
          title={part === "pending" ? "沒有待發證案件" : "還沒有已發證案件"}
          body={part === "pending" ? "已確認簽約、尚未發證的案件會出現在這裡。" : "在待發證案件裡發證並儲存後會移到這裡。"}
        />
      ) : null}
      {items.length > 0 ? (
        <DataTable columns={["編號", "業者", "類別", "承辦", ...(part === "issued" ? ["證書編號", "核發日", "到期日"] : []), "案件最後更新", "操作"]}>
          {items.map((item) => (
            <tr key={item.id} className={tableRowClass}>
              <td className="p-3 font-medium whitespace-nowrap">{item.applicationNo}</td>
              <td className="p-3"><OrgLink name={item.organizationName} organizationId={item.organizationId} /></td>
              <td className="p-3">{item.categoryName}</td>
              <td className="p-3">{item.assignedToName ?? "—"}</td>
              {part === "issued" ? <td className="p-3 break-all">{item.certificateNo || "—"}</td> : null}
              {part === "issued" ? <td className="p-3 whitespace-nowrap">{item.issuedOnDate || "—"}</td> : null}
              {part === "issued" ? <td className="p-3 whitespace-nowrap">{item.validUntilDate || "—"}</td> : null}
              <td className="p-3 whitespace-nowrap">{formatTaipei(item.updatedAt)}</td>
              <td className="p-3 whitespace-nowrap"><Link className="text-[var(--link)] underline" to={`/admin/applications/${item.id}`} state={{ navFrom: location.pathname } satisfies NavFromState}>{part === "pending" ? "發證" : "查看／下載"}</Link></td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      {meta && items.length > 0 ? <Pager page={meta.page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} /> : null}
    </div>
  );
}

export function AdminApplicationDetail() {
  const { applicationId = "" } = useParams();
  const services = useServices();
  const client = useQueryClient();
  const navFrom = (useLocation().state as NavFromState | null)?.navFrom;
  const [flash, setFlash] = useState<Notice>(null);
  const application = useQuery({
    queryKey: ["application", applicationId],
    queryFn: () => services.application(applicationId),
  });
  if (!application.data) return application.isLoading || application.isFetching ? <p>載入中…</p> : <ErrorText message="找不到案件" />;
  const item = application.data;
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["application", applicationId] });
    await client.invalidateQueries({ queryKey: ["events", applicationId] });
    await client.invalidateQueries({ queryKey: ["admin-contract"] });
    await invalidateWorkspaceDesk(client);
  };
  const signed = item.contractStatus === "SIGNED" || item.contractStatus === "RENEWED";
  const leadMain = item.status === "APPROVED"
    ? (
      <>
        <Card id="case-contract"><CaseContractStage application={item} onChanged={refresh} /></Card>
        {signed && !item.certificateNo ? <Card id="case-certificate"><CertificationForm application={item} /></Card> : null}
        {item.certificateNo ? (
          <Card id="case-certificate-view" className="space-y-2">
            <h2 className="text-lg font-semibold">電子證書</h2>
            <p className="text-sm">已核發 <strong>{item.certificateNo}</strong>。生效 {item.startsOnDate ?? item.issuedOnDate ?? "—"}，到期 {item.validUntilDate ?? "—"}。</p>
            {item.termMismatch ? <p className="text-sm text-amber-800">歷史資料的合約與證書效期不一致。系統不會自動覆寫已簽署合約或已核發證書，請人工確認。</p> : null}
            {signed && !item.contractExpiresOn ? <p className="text-sm text-amber-800">這份已簽署合約缺少到期日，暫依歷史證書效期相容顯示。系統不會自動覆寫已簽署合約或已核發證書。</p> : null}
            <Link className="text-sm text-[var(--link)] underline" to="/admin/certificates/issued">查看已發證列表</Link>
          </Card>
        ) : null}
      </>
    )
    : null;
  const leadJumps = item.status === "APPROVED"
    ? [
      { id: "case-contract", label: "合約" },
      ...(signed && !item.certificateNo ? [{ id: "case-certificate", label: "核發證書" }] : []),
      ...(item.certificateNo ? [{ id: "case-certificate-view", label: "電子證書" }] : []),
    ]
    : [];
  const extraMain = <ApplicationHistory applicationId={applicationId} />;
  const extraJumps = [{ id: "case-history", label: "歷程" }];
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title={item.applicationNo}
        description={<><OrgLink name={item.organizationName} organizationId={item.organizationId} /> · {item.categoryName}</>}
        actions={
          <>
            <Badge tone={applicationStatusLabels[item.status].tone}>{applicationStatusLabels[item.status].label}</Badge>
            <Link className="text-sm text-[var(--link)] underline" to={navFrom ?? (item.status === "APPROVED" ? (item.certificateNo ? "/admin/certificates/issued" : "/admin/certificates") : caseReviewStatuses.find(([id]) => id === item.status)?.[3] ?? "/admin/applications")}>回到列表</Link>
          </>
        }
      />
      <NoticeText notice={flash} />
      {item.status === "SECOND_REVIEW" ? (
        <SiteReviewBody item={item} embedded onChanged={refresh} onFlash={setFlash} extraMain={extraMain} extraJumps={extraJumps} />
      ) : (
        <ApplicationReview item={item} onChanged={refresh} onFlash={setFlash} leadMain={leadMain} leadJumps={leadJumps} extraMain={extraMain} extraJumps={extraJumps} />
      )}
    </div>
  );
}

function ApplicationHistory({ applicationId }: { applicationId: string }) {
  const services = useServices();
  const events = useQuery({ queryKey: ["events", applicationId], queryFn: () => services.events(applicationId) });
  return (
      <section id="case-history" className="scroll-mt-4 space-y-3">
        <SectionHeader title="歷程" />
        {(events.data?.length ?? 0) === 0 ? <Empty title="還沒有歷程" body="送件、派案與審查動作會記在這裡。" /> : (
          <DataTable columns={["時間", "人員", "動作", "意見"]}>
            {events.data?.map((event) => (
              <tr key={event.id} className={tableRowClass}>
                <td className="p-3 whitespace-nowrap">{formatTaipei(event.createdAt)}</td>
                <td className="p-3">{event.actorName}</td>
                <td className="p-3">{event.action}</td>
                <td className="p-3">{event.publicComment ?? ""}{event.internalNote ? <span className="text-[var(--muted)]">（內部：{event.internalNote}）</span> : null}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
  );
}

function CaseContractStage({ application, onChanged }: { application: ApplicationDetail; onChanged: () => Promise<void> }) {
  const services = useServices();
  const client = useQueryClient();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const contract = useQuery({
    queryKey: ["admin-contract", application.contractId],
    queryFn: () => services.contract(application.contractId!),
    enabled: Boolean(application.contractId),
  });
  const months = setting.data?.certificateTermMonths ?? 12;
  const defaults = defaultContractDateFields({
    issuedOn: application.contractIssuedOn || taipeiDateString(),
    startsOn: application.contractStartsOn,
    expiresOn: application.contractExpiresOn,
  }, months);
  const [issuedOn, setIssuedOn] = useState(defaults.issuedOn);
  const [startsOn, setStartsOn] = useState(defaults.startsOn);
  const [expiresOn, setExpiresOn] = useState(defaults.expiresOn);
  const [expiresTouched, setExpiresTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Notice>(null);
  useEffect(() => {
    const next = defaultContractDateFields({
      issuedOn: application.contractIssuedOn || taipeiDateString(),
      startsOn: application.contractStartsOn,
      expiresOn: application.contractExpiresOn,
    }, months);
    setIssuedOn(next.issuedOn);
    setStartsOn(next.startsOn);
    setExpiresOn(next.expiresOn);
    setExpiresTouched(false);
  }, [application.contractIssuedOn, application.contractStartsOn, application.contractExpiresOn, months]);
  const days = contractTermInclusiveDays(startsOn, expiresOn);
  const status = application.contractStatus;
  const contractHref = application.contractId ? `/admin/contracts/issued/${application.contractId}` : "/admin/contracts";
  if (application.contractId && contract.isLoading) return <p>載入合約中…</p>;
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">合約</h2>
      {!application.contractId ? <p className="text-sm">這件已核定，但還沒有對應合約。請先到確認合約內容完成內部確認。</p> : null}
      {application.contractNo ? <p className="text-sm">合約編號 <strong>{application.contractNo}</strong>{application.contractContentRevision ? ` · 第 ${application.contractContentRevision} 版` : ""}</p> : null}
      {status === "PREPARED" ? (
        <>
          <p className="text-sm text-[var(--muted)]">申請已核定。請確認合約有效期間後再發出；發出前業者不能下載。</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="合約發出日期"><TextInput type="date" value={issuedOn} onChange={(event) => setIssuedOn(event.target.value)} /></Field>
            <Field label="合約生效日期">
              <TextInput type="date" value={startsOn} onChange={(event) => {
                const next = event.target.value;
                setStartsOn(next);
                if (!expiresTouched && next) setExpiresOn(certificateDefaultUntil(next, months));
              }} />
            </Field>
            <Field label="合約到期日期">
              <TextInput type="date" value={expiresOn} onChange={(event) => { setExpiresTouched(true); setExpiresOn(event.target.value); }} />
            </Field>
          </div>
          <p className="text-sm">有效期間 {startsOn || "—"}～{expiresOn || "—"}{days ? ` · 共 ${days} 天` : ""} · 預設 {months} 個月</p>
          <div className="flex flex-wrap gap-2">
            <Link className="text-sm text-[var(--link)] underline" to={contractHref}>預覽完整合約</Link>
            <Button
              type="button"
              disabled={busy || !contract.data}
              onClick={async () => {
                if (!contract.data) return;
                setBusy(true);
                setMessage(null);
                try {
                  await services.issuePreparedContract(contract.data.id, {
                    expectedVersion: contract.data.version,
                    issuedOn,
                    startsOn,
                    expiresOn,
                  });
                  await client.invalidateQueries({ queryKey: ["admin-contract", contract.data.id] });
                  await onChanged();
                  setMessage("已確認效期並發出合約。業者現在可以下載。");
                } catch (error) {
                  setMessage(failNotice(error instanceof ClientError ? error.message : "發出失敗"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              確認並發出合約
            </Button>
          </div>
        </>
      ) : null}
      {status === "ISSUED" ? <p className="text-sm">合約已發出，等待業者下載、用印並回傳。尚未簽約前可修改未簽約合約。</p> : null}
      {status === "PENDING_SEAL" ? <p className="text-sm">業者已上傳蓋章合約。請審核用印，確認簽約或退回重傳。若要改日期，請先退回或收回。</p> : null}
      {status === "SIGNED" || status === "RENEWED" ? <p className="text-sm">已確認簽約，合約效期已鎖定。生效 {application.contractStartsOn ?? "—"}，到期 {application.contractExpiresOn ?? "—"}。</p> : null}
      {application.contractId && status !== "PREPARED" ? <Link className="text-sm text-[var(--link)] underline" to={contractHref}>{status === "PENDING_SEAL" ? "審核合約" : "查看合約"}</Link> : null}
      <NoticeText notice={message} />
    </div>
  );
}

function CertificationForm({ application }: { application: ApplicationDetail }) {
  const services = useServices();
  const client = useQueryClient();
  const matched = matchCertificateTemplates({
    categoryCode: application.categoryCode,
    applyType: typeof application.formData.applyType === "string" ? application.formData.applyType : null,
    mealBreakfast: Boolean(application.formData.mealBreakfast),
    mealLunch: Boolean(application.formData.mealLunch),
    mealDinner: Boolean(application.formData.mealDinner),
    mealDrink: Boolean(application.formData.mealDrink),
    mealSnack: Boolean(application.formData.mealSnack),
  });
  const startsOnDate = application.contractStartsOn ?? application.startsOnDate ?? "";
  const validUntilDate = application.contractExpiresOn ?? application.validUntilDate ?? "";
  const [form, setForm] = useState({
    certificateNo: application.certificateNo ?? "",
    issuedOnDate: application.issuedOnDate || taipeiDateString(),
    templateKey: application.templateKey ?? matched[0]?.key ?? "",
  });
  const [message, setMessage] = useState<Notice>(null);
  const consecutive = application.consecutiveValidity;
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const days = contractTermInclusiveDays(startsOnDate, validUntilDate);
  return (
    <div className="space-y-2">
      <h2 className="text-lg font-semibold">核發證書</h2>
      <p className="text-sm text-[var(--muted)]">依申請類別／項目對應範本；儲存後業者可在電子證書預覽與下載 PDF。核發前須合約已確認簽約。產品證書下載會附上發證當時的產品清單。</p>
      <p className="text-sm">對應合約 {application.contractNo ?? "—"} · 已簽署版次 {application.contractContentRevision ?? "—"}</p>
      <p className="text-sm">合約生效 {startsOnDate || "—"} · 合約到期 {validUntilDate || "—"}</p>
      {consecutive && !application.certificateNo ? (
        <p className="text-sm text-[var(--muted)]">
          續約案效期：前案 {application.priorApplicationNo ?? "前案"} 到期 {consecutive.previousEndsOn} 的隔日起算。核發日須在前案效期之後；未到起算日會顯示「尚未生效」。
        </p>
      ) : null}
      {application.certificateNo ? <p className="text-sm">目前已發證：<strong>{application.certificateNo}</strong>。重新儲存只可更新編號、核發日與範本。</p> : null}
      {matched.length === 0 ? <p className="text-sm text-[var(--danger)]">找不到對應證書範本，請先確認申請項目。</p> : null}
      <Field label="證書範本">
        <SelectInput value={form.templateKey} onChange={(event) => setForm({ ...form, templateKey: event.target.value })}>
          {matched.map((item) => (
            <option key={item.key} value={item.key}>{item.titleZh}</option>
          ))}
        </SelectInput>
      </Field>
      <Field label="證書編號" required hint="必填。選好日期後仍須填編號才能發證。">
        <TextInput value={form.certificateNo} onChange={(event) => setForm({ ...form, certificateNo: event.target.value })} placeholder="例如 ICD2026MFTA001" autoComplete="off" />
      </Field>
      <Field label="證書核發日期" required>
        <TextInput type="date" value={form.issuedOnDate} onChange={(event) => setForm({ ...form, issuedOnDate: event.target.value })} />
      </Field>
      <Field label="證書生效日期" hint="證書有效期間依已簽署合約自動帶入。如需調整，請先處理合約效期變更。">
        <TextInput type="date" value={startsOnDate} readOnly />
      </Field>
      <Field label="證書到期日期" hint="證書有效期間依已簽署合約自動帶入。如需調整，請先處理合約效期變更。">
        <TextInput type="date" value={validUntilDate} readOnly />
      </Field>
      <p className="text-sm">證書有效期間 {startsOnDate || "—"}～{validUntilDate || "—"}{days ? ` · 共 ${days} 天` : ""}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy || !form.templateKey}
          onClick={async () => {
            if (!form.templateKey.trim()) {
              setMessage(failNotice("請選擇證書範本"));
              return;
            }
            if (!form.certificateNo.trim()) {
              setMessage(failNotice("請填證書編號"));
              return;
            }
            if (consecutive && form.issuedOnDate <= consecutive.previousEndsOn) {
              setMessage(failNotice(`續約證書核發日須在前案效期 ${consecutive.previousEndsOn} 之後`));
              return;
            }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(form.issuedOnDate)) {
              setMessage(failNotice("請選擇核發日"));
              return;
            }
            setBusy(true);
            setMessage(null);
            try {
              const saved = await services.saveCertification(application.id, {
                certificateNo: form.certificateNo.trim(),
                issuedOnDate: form.issuedOnDate,
                startsOnDate,
                validUntilDate,
                templateKey: form.templateKey.trim() || undefined,
              });
              await client.invalidateQueries({ queryKey: ["application", application.id] });
              await client.invalidateQueries({ queryKey: ["certifications"] });
              await client.invalidateQueries({ queryKey: ["renewals"] });
              await client.invalidateQueries({ queryKey: ["contracts"] });
              await invalidateWorkspaceDesk(client);
              setMessage(`已發證 ${saved.certificateNo}（${saved.templateTitle ?? "證書"}），已移到「已發證」。證書效期已繼承已簽署合約。`);
              setPreviewHtml(saved.bodyHtml ?? null);
            } catch (error) {
              setMessage(failNotice(error instanceof ClientError ? error.message : "登錄失敗"));
            } finally {
              setBusy(false);
            }
          }}
        >
          發證並儲存
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const file = await services.certificationDocument(application.id);
              const url = URL.createObjectURL(file.blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = file.name;
              link.click();
              URL.revokeObjectURL(url);
            } catch (error) {
              setMessage(failNotice(error instanceof ClientError ? error.message : "請先發證後再下載"));
            } finally {
              setBusy(false);
            }
          }}
        >
          下載 PDF
        </Button>
      </div>
      <NoticeText notice={message} />
      {previewHtml ? (
        <div className="mt-3">
          <h4 className="mb-2 font-medium">證書預覽</h4>
          <div className="certificate-sheet contract-body-view max-w-3xl border border-[var(--line)] bg-white text-sm" dangerouslySetInnerHTML={{ __html: layoutCertificateRowsHtml(previewHtml) }} />
        </div>
      ) : null}
    </div>
  );
}

export function CourseListPage() {
  const services = useServices();
  const courses = useQuery({ queryKey: ["courses", "manage"], queryFn: () => services.courses("manage") });
  const rows = courses.data ?? [];
  const published = rows.filter((course) => course.status === "PUBLISHED").length;
  const full = rows.filter((course) => course.status === "PUBLISHED" && course.remainingSeats === 0).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">梯次列表</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            共 {rows.length} 門 · 公開 {published} · 已額滿 {full}
          </p>
        </div>
        <Link className="btn btn-primary rounded-md px-3.5 py-2 text-sm no-underline" to="/admin/courses/new">＋ 新增課程</Link>
      </div>
      {courses.isLoading ? <p className="text-sm text-[var(--muted)]">載入課程…</p> : null}
      {!courses.isLoading && rows.length === 0 ? <Empty title="還沒有課程" body="按右上角新增第一個梯次。" /> : null}
      {rows.length > 0 ? (
        <div className="grid gap-4">
          {rows.map((course) => {
            const display = courseDisplayStatus(course);
            const unlimited = course.capacity <= 0;
            const seatPct = !unlimited && course.capacity > 0 ? Math.min(100, Math.round((course.confirmedCount / course.capacity) * 100)) : 0;
            return (
              <Card key={course.id} className="overflow-hidden p-0">
                <div className={`grid ${course.imageUrl ? "lg:grid-cols-[200px_1fr]" : ""}`}>
                  {course.imageUrl ? (
                    <div className="relative min-h-36 bg-[var(--panel)] lg:min-h-full">
                      <img src={course.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    </div>
                  ) : null}
                  <div className="space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={display.tone}>{display.label}</Badge>
                          <Badge tone="neutral">{trainingTrackLabels[course.track ?? "BASIC"].label}</Badge>
                          <Badge tone="neutral">{courseDeliveryLabels[course.delivery].label}</Badge>
                        </div>
                        <h3 className="text-xl leading-snug">{course.title}</h3>
                        {course.description ? (
                          <p className="line-clamp-2 text-sm leading-6 text-[var(--muted)]">{course.description}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          onClick={async () => {
                            const url = `${window.location.origin}/courses/${course.id}`;
                            try {
                              await navigator.clipboard.writeText(url);
                              window.alert(`已複製報名連結：\n${url}`);
                            } catch {
                              window.prompt("複製報名連結", url);
                            }
                          }}
                        >
                          複製分享連結
                        </Button>
                        <Link className="btn rounded-md px-3 py-2 text-sm no-underline" to={`/admin/courses/${course.id}/edit`}>編輯</Link>
                        <Link className="btn btn-primary rounded-md px-3 py-2 text-sm no-underline" to={`/admin/courses/${course.id}/enrollments`}>報名名單</Link>
                      </div>
                    </div>
                    <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
                      <div>
                        <dt className="text-[var(--muted)]">上課期間</dt>
                        <dd className="mt-0.5 font-medium">
                          {courseSessionModeLabel(course) ?? (
                            <>
                              {formatTaipei(course.startsAt)}
                              <span className="font-normal text-[var(--muted)]"> 至 </span>
                              {formatTaipei(course.endsAt)}
                            </>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">地點／方式</dt>
                        <dd className="mt-0.5 font-medium">{course.delivery === "ONLINE" ? "線上課程" : (course.location || "—")}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">認證時數</dt>
                        <dd className="mt-0.5 font-medium">{Math.round((course.durationMinutes / 60) * 10) / 10} 小時</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">報名概況</dt>
                        <dd className="mt-0.5 font-medium">{courseOccupancyLabel(course)}</dd>
                        {!unlimited ? (
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--panel)]" aria-hidden>
                            <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300" style={{ width: `${seatPct}%` }} />
                          </div>
                        ) : null}
                      </div>
                    </dl>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

type CourseFormState = {
  title: string;
  description: string;
  delivery: "ONLINE" | "OFFLINE";
  track: TrainingTrack;
  wizardCardId: string;
  youtubeUrl: string;
  location: string;
  /** 線上：隨到隨學（不綁固定上課時段）。 */
  selfPaced: boolean;
  /** true＝須登入才報名；false＝訪客一次報一人。 */
  requireLoginToEnroll: boolean;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  /** 線上：是否限制報名名額；false 時 capacity 存 0。 */
  limitCapacity: boolean;
  capacity: number;
  durationMinutes: number;
  requiredAttendanceMinutes: number;
  status: CourseStatus;
};

function courseFormErrorMessage(reason: unknown) {
  if (!(reason instanceof ClientError)) return reason instanceof Error ? reason.message : "儲存失敗";
  if (reason.fieldErrors?.length) {
    return reason.fieldErrors.map((item) => item.message).join("；");
  }
  return reason.message;
}

function localDateTimeToIso(value: string) {
  const date = new Date(value);
  if (!value.trim() || Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function CourseFormPage() {
  const { courseId } = useParams();
  const services = useServices();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const existing = useQuery({ queryKey: ["course", courseId], queryFn: () => services.course(courseId ?? "", "manage"), enabled: Boolean(courseId) });
  const [notice, setNotice] = useState<Notice>(() => {
    const flash = (location.state as { courseSavedNotice?: string } | null)?.courseSavedNotice;
    return flash ?? null;
  });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const flash = (location.state as { courseSavedNotice?: string } | null)?.courseSavedNotice;
    if (!flash) return;
    setNotice(flash);
    navigate(location.pathname, { replace: true, state: {} });
  }, [location.pathname, location.state, navigate]);
  const course = existing.data;
  const [form, setForm] = useState<CourseFormState>({
    title: "",
    description: "",
    delivery: "OFFLINE",
    track: "BASIC",
    wizardCardId: "general",
    youtubeUrl: "",
    location: "",
    selfPaced: true,
    requireLoginToEnroll: false,
    startsAt: "",
    endsAt: "",
    registrationOpensAt: "",
    registrationClosesAt: "",
    limitCapacity: true,
    capacity: 20,
    durationMinutes: 180,
    requiredAttendanceMinutes: 120,
    status: "DRAFT",
  });
  useEffect(() => {
    if (!course) return;
    const onlineUnlimited = course.delivery === "ONLINE" && course.capacity <= 0;
    setForm({
      title: course.title,
      description: course.description,
      delivery: course.delivery,
      track: course.track ?? "BASIC",
      wizardCardId: course.wizardCardId ?? "general",
      youtubeUrl: course.youtubeUrl ?? "",
      location: course.location,
      selfPaced: course.delivery === "ONLINE" ? Boolean(course.selfPaced) : false,
      requireLoginToEnroll: Boolean(course.requireLoginToEnroll),
      startsAt: toLocal(course.startsAt),
      endsAt: toLocal(course.endsAt),
      registrationOpensAt: toLocal(course.registrationOpensAt),
      registrationClosesAt: toLocal(course.registrationClosesAt),
      limitCapacity: course.delivery === "OFFLINE" ? true : !onlineUnlimited,
      capacity: onlineUnlimited ? 20 : Math.max(1, course.capacity),
      durationMinutes: course.durationMinutes,
      requiredAttendanceMinutes: course.requiredAttendanceMinutes,
      status: course.status,
    });
  }, [course]);
  const patchForm = (patch: Partial<CourseFormState>) => setForm((current) => ({ ...current, ...patch }));
  async function saveCourse() {
    if (saving) return;
    const registrationOpensAt = localDateTimeToIso(form.registrationOpensAt);
    const registrationClosesAt = localDateTimeToIso(form.registrationClosesAt);
    const selfPaced = form.delivery === "ONLINE" && form.selfPaced;
    // 隨到隨學：上課起迄沿用報名期間（資料庫欄位仍必填）。
    const startsAt = selfPaced
      ? (localDateTimeToIso(form.startsAt) ?? registrationOpensAt)
      : localDateTimeToIso(form.startsAt);
    const endsAt = selfPaced
      ? (localDateTimeToIso(form.endsAt) ?? registrationClosesAt)
      : localDateTimeToIso(form.endsAt);
    if (!form.title.trim()) {
      setNotice(failNotice("請填寫課程名稱"));
      return;
    }
    if (form.delivery === "OFFLINE" && !form.location.trim()) {
      setNotice(failNotice("線下課程請填寫地點"));
      return;
    }
    if (form.delivery === "ONLINE" && form.status === "PUBLISHED" && !form.youtubeUrl.trim()) {
      setNotice(failNotice("線上課程公開前請填課程連結（YouTube 或會議連結）"));
      return;
    }
    if (!registrationOpensAt || !registrationClosesAt) {
      setNotice(failNotice("請填寫報名起迄時間"));
      return;
    }
    if (!selfPaced && (!startsAt || !endsAt)) {
      setNotice(failNotice("請填寫上課開始與結束時間"));
      return;
    }
    if (!startsAt || !endsAt) {
      setNotice(failNotice("請填寫報名起迄時間"));
      return;
    }
    if (form.delivery === "ONLINE" && form.limitCapacity && form.capacity < 1) {
      setNotice(failNotice("若限制人數，名額至少為 1"));
      return;
    }
    const requiredAttendanceMinutes = form.delivery === "ONLINE"
      ? 0
      : Math.min(form.requiredAttendanceMinutes, form.durationMinutes);
    const capacity = form.delivery === "ONLINE" && !form.limitCapacity ? 0 : form.capacity;
    const payload = {
      title: form.title,
      description: form.description,
      delivery: form.delivery,
      track: form.track,
      wizardCardId: form.wizardCardId || "general",
      youtubeUrl: form.delivery === "ONLINE" ? form.youtubeUrl.trim() : "",
      location: form.delivery === "ONLINE" ? "" : form.location,
      selfPaced,
      requireLoginToEnroll: form.requireLoginToEnroll,
      startsAt,
      endsAt,
      registrationOpensAt,
      registrationClosesAt,
      capacity,
      durationMinutes: form.durationMinutes,
      requiredAttendanceMinutes,
      status: form.status,
      expectedVersion: course?.version,
    };
    setSaving(true);
    setNotice(null);
    try {
      const saved = await services.saveCourse(payload, courseId);
      client.setQueryData(["course", saved.id], saved);
      await client.invalidateQueries({ queryKey: ["courses"] });
      const savedNotice = courseId ? "課程已儲存" : "課程已建立並儲存";
      if (!courseId) {
        navigate(`/admin/courses/${saved.id}/edit`, { replace: true, state: { courseSavedNotice: savedNotice } });
      } else {
        setNotice(savedNotice);
      }
    } catch (reason) {
      setNotice(failNotice(courseFormErrorMessage(reason)));
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="space-y-5">
      <header className="overflow-hidden rounded-xl border border-[var(--line)] bg-[linear-gradient(135deg,var(--surface)_0%,var(--panel)_100%)] px-5 py-6 sm:px-7">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-[var(--muted)]">{form.delivery === "ONLINE" ? "線上課程" : "線下課程"} · {trainingTrackLabels[form.track].label}</p>
            <h1 className="text-3xl leading-tight">{courseId ? "編輯課程" : "新增課程"}</h1>
            <p className="max-w-2xl text-sm text-[var(--muted)]">公開後業者才看得到。實體課以學員名單佔位；線上可選擇是否限制報名人數。</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className="btn rounded-md px-3.5 py-2 text-sm no-underline" to="/admin/courses">回到列表</Link>
            {courseId ? <Link className="btn rounded-md px-3.5 py-2 text-sm no-underline" to={`/admin/courses/${courseId}/enrollments`}>報名名單</Link> : null}
            <Button disabled={saving} onClick={() => void saveCourse()}>{saving ? "儲存中…" : "儲存課程"}</Button>
          </div>
        </div>
      </header>

      <NoticeText notice={notice} />

      <Card className="space-y-4">
        <SectionHeader title="基本設定" hint="課程軌、驗證類別與上課方式。" />
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="課程名稱" required>
            <TextInput value={form.title} onChange={(event) => patchForm({ title: event.target.value })} />
          </Field>
          <Field label="狀態">
            <SelectInput value={form.status} onChange={(event) => patchForm({ status: event.target.value as CourseStatus })}>
              {Object.entries(courseStatusLabels).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </SelectInput>
          </Field>
          <Field label="課程軌">
            <SelectInput value={form.track} onChange={(event) => patchForm({ track: event.target.value as TrainingTrack })}>
              <option value="BASIC">{trainingTrackLabels.BASIC.label}</option>
              <option value="ADVANCED">{trainingTrackLabels.ADVANCED.label}</option>
            </SelectInput>
          </Field>
          <Field label="驗證類別" hint="通識類＝各類別皆適用。">
            <SelectInput value={form.wizardCardId} onChange={(event) => patchForm({ wizardCardId: event.target.value })}>
              {TRAINING_CATEGORY_OPTIONS.map((card) => (
                <option key={card.id} value={card.id}>{card.name}（{card.id}）</option>
              ))}
            </SelectInput>
          </Field>
          <Field label="上課方式">
            <SelectInput value={form.delivery} onChange={(event) => {
              const next = event.target.value as "ONLINE" | "OFFLINE";
              patchForm({
                delivery: next,
                location: next === "ONLINE" ? "" : form.location,
                selfPaced: next === "ONLINE" ? true : false,
                limitCapacity: next === "OFFLINE" ? true : false,
                capacity: next === "ONLINE" ? Math.max(1, form.capacity || 20) : Math.max(1, form.capacity || 20),
              });
            }}>
              <option value="OFFLINE">線下課程</option>
              <option value="ONLINE">線上課程</option>
            </SelectInput>
          </Field>
          {form.delivery === "OFFLINE" ? (
            <Field label="地點" required>
              <TextInput value={form.location} onChange={(event) => patchForm({ location: event.target.value })} />
            </Field>
          ) : (
            <Field label="課程連結" required={form.status === "PUBLISHED"} hint="YouTube 或會議連結；公開前必填。">
              <TextInput
                value={form.youtubeUrl}
                onChange={(event) => patchForm({ youtubeUrl: event.target.value })}
                placeholder="https://www.youtube.com/watch?v=… 或 https://meet.google.com/…"
              />
            </Field>
          )}
          {form.delivery === "ONLINE" ? (
            <Field label="上課時段" hint="隨到隨學＝業者隨時點連結即可；固定時段＝有開始／結束時間。">
              <SelectInput
                value={form.selfPaced ? "SELF_PACED" : "SCHEDULED"}
                onChange={(event) => patchForm({ selfPaced: event.target.value === "SELF_PACED" })}
              >
                <option value="SELF_PACED">隨到隨學（點連結即可，不限上課時段）</option>
                <option value="SCHEDULED">有固定上課時段</option>
              </SelectInput>
            </Field>
          ) : null}
          <Field label="報名方式" hint="分享頁皆可看課訊。免登入＝訪客一次填一人；需登入＝須業者帳號。">
            <SelectInput
              value={form.requireLoginToEnroll ? "LOGIN" : "GUEST"}
              onChange={(event) => patchForm({ requireLoginToEnroll: event.target.value === "LOGIN" })}
            >
              <option value="GUEST">免登入報名（一次一人）</option>
              <option value="LOGIN">需登入業者帳號才可報名</option>
            </SelectInput>
          </Field>
        </div>
        <Field label="介紹">
          <TextArea value={form.description} onChange={(event) => patchForm({ description: event.target.value })} />
        </Field>
      </Card>

      <Card className="space-y-4">
        <SectionHeader title="時間與名額" hint={form.delivery === "ONLINE" && form.selfPaced ? "隨到隨學只需設定報名期間；上課時間不必填。" : "上課期間、報名期間與學員名額。"} />
        <div className="grid gap-3 md:grid-cols-2">
          {form.delivery === "ONLINE" && form.selfPaced ? null : (
            <>
              <Field label="上課開始" required><TextInput type="datetime-local" value={form.startsAt} onChange={(event) => patchForm({ startsAt: event.target.value })} /></Field>
              <Field label="上課結束" required><TextInput type="datetime-local" value={form.endsAt} onChange={(event) => patchForm({ endsAt: event.target.value })} /></Field>
            </>
          )}
          <Field label="報名開始" required><TextInput type="datetime-local" value={form.registrationOpensAt} onChange={(event) => patchForm({ registrationOpensAt: event.target.value })} /></Field>
          <Field label="報名截止" required><TextInput type="datetime-local" value={form.registrationClosesAt} onChange={(event) => patchForm({ registrationClosesAt: event.target.value })} /></Field>
          {form.delivery === "ONLINE" ? (
            <Field label="報名名額" hint="線上預設可不限人數；勾選後才限制報名人數。">
              <label className="mb-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.limitCapacity}
                  onChange={(event) => patchForm({ limitCapacity: event.target.checked })}
                />
                限制報名人數
              </label>
              {form.limitCapacity ? (
                <TextInput type="number" min={1} value={form.capacity} onChange={(event) => patchForm({ capacity: Number(event.target.value) })} />
              ) : (
                <p className="text-sm text-[var(--muted)]">不限名額（業者報名不佔名額上限）。</p>
              )}
            </Field>
          ) : (
            <Field label="名額（學員人數）" hint="以學員名單人數佔位。">
              <TextInput type="number" min={1} value={form.capacity} onChange={(event) => patchForm({ capacity: Number(event.target.value) })} />
            </Field>
          )}
          <Field label="認證分鐘" hint="列表上的認證時數由此換算。">
            <TextInput type="number" value={form.durationMinutes} onChange={(event) => patchForm({ durationMinutes: Number(event.target.value) })} />
          </Field>
          {form.delivery === "OFFLINE" ? (
            <Field label="完課分鐘" hint="已有出席紀錄時，初版不允許改門檻。">
              <TextInput type="number" value={form.requiredAttendanceMinutes} onChange={(event) => patchForm({ requiredAttendanceMinutes: Number(event.target.value) })} />
            </Field>
          ) : null}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <SectionHeader title="講義" hint="PDF、JPEG 或 PNG。業者報名後可下載。" />
          {courseId ? (
            <label className="btn inline-block cursor-pointer rounded-md px-3 py-2 text-sm">選擇講義
              <input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  await services.uploadCourseMaterial(courseId, file);
                  await existing.refetch();
                  setNotice("講義已上傳");
                } catch (reason) {
                  setNotice(failNotice(courseFormErrorMessage(reason)));
                }
              }} />
            </label>
          ) : <p className="text-sm text-[var(--muted)]">先儲存課程，再上傳講義。</p>}
          {course?.materialName ? <p className="text-sm">目前：{course.materialName}</p> : null}
        </Card>
        <Card className="space-y-3">
          <SectionHeader title="封面圖片" hint="JPEG 或 PNG。" />
          {courseId ? (
            <>
              <label className="btn inline-block cursor-pointer rounded-md px-3 py-2 text-sm">上傳圖片
                <input className="sr-only" type="file" accept="image/jpeg,image/png" onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file || !courseId) return;
                  try {
                    await services.uploadCourseImage(courseId, file);
                    await existing.refetch();
                    setNotice("封面圖片已上傳");
                  } catch (reason) {
                    setNotice(failNotice(courseFormErrorMessage(reason)));
                  }
                }} />
              </label>
              {course?.imageUrl ? <img src={course.imageUrl} alt="" className="h-48 w-full rounded-md object-cover" /> : <p className="text-sm text-[var(--muted)]">還沒有圖片。</p>}
            </>
          ) : <p className="text-sm text-[var(--muted)]">先儲存課程，再上傳圖片。</p>}
        </Card>
      </div>
    </div>
  );
}

function toLocal(iso: string) {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

function formatRosterScore(row: { score: number | null; scoreTotal?: number | null }) {
  if (row.score == null || row.scoreTotal == null) return "—";
  return `${row.score}/${row.scoreTotal}`;
}

export function EnrollmentAdminPage() {
  const { courseId = "" } = useParams();
  const services = useServices();
  const client = useQueryClient();
  const course = useQuery({ queryKey: ["course", courseId, "roster-page"], queryFn: () => services.course(courseId, "manage"), enabled: Boolean(courseId) });
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const enrollments = useQuery({ queryKey: ["course-enrollments", courseId], queryFn: () => services.courseEnrollments(courseId), enabled: Boolean(courseId) });
  const roster = useQuery({ queryKey: ["course-roster", courseId], queryFn: () => services.courseRosterStats(courseId), enabled: Boolean(courseId) });
  const enrollmentRows = enrollments.data ?? [];
  const confirmedEnrollments = enrollmentRows.filter((row) => row.status === "CONFIRMED");
  const cancelledEnrollments = enrollmentRows.filter((row) => row.status !== "CONFIRMED");
  const pendingRosterCount = confirmedEnrollments.filter((row) => (row.rosterCount ?? 0) < 1).length;
  const enrollmentPageSize = 20;
  const [enrollmentPage, setEnrollmentPage] = useState(1);
  const enrollmentTotalPages = Math.max(1, Math.ceil(enrollmentRows.length / enrollmentPageSize));
  const enrollmentPageRows = enrollmentRows.slice((enrollmentPage - 1) * enrollmentPageSize, enrollmentPage * enrollmentPageSize);
  const rosterRows = roster.data ?? [];
  const vendorCount = new Set(rosterRows.map((row) => row.organizationId).filter(Boolean)).size;
  const publicCount = rosterRows.filter((row) => row.source === "PUBLIC").length;
  const [exportOpen, setExportOpen] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<Notice>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const track = course.data?.track ?? "BASIC";
  const wizardCardId = course.data?.wizardCardId ?? "general";
  const categoryName = planWizardCardById(wizardCardId)?.name ?? wizardCardId;

  function downloadRosterDataCsv() {
    const offline = rosterRows[0]?.delivery === "OFFLINE";
    const header = offline
      ? "編號,來源,報名廠商,姓名,單位,職稱,課程型式,出席,認可分鐘,分數,電話,E-MAIL"
      : "編號,來源,報名廠商,姓名,單位,職稱,課程型式,分數,電話,E-MAIL";
    const csv = [
      header,
      ...rosterRows.map((row) => {
        const sourceLabel = row.source === "PUBLIC" ? "公開報名" : "業者";
        const cells = offline
          ? [row.serial, sourceLabel, row.organizationName, row.nameZh, row.organizationUnit, row.jobTitle, "線下", row.attended ? "是" : "否", row.recognizedMinutes, formatRosterScore(row), row.phone, row.email]
          : [row.serial, sourceLabel, row.organizationName, row.nameZh, row.organizationUnit, row.jobTitle, "線上", formatRosterScore(row), row.phone, row.email];
        return cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",");
      }),
    ].join("\n");
    downloadText("course-roster.csv", `\uFEFF${csv}`);
  }

  function downloadQuizInviteCsv() {
    const emails = [...new Set(rosterRows.map((row) => row.email.trim().toLowerCase()).filter(Boolean))];
    downloadText("quiz-invite-emails.csv", buildQuizInviteEmailCsv(emails));
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="報名名單"
        description="上方是已按報名的業者（含尚未送學員者）；下方是已送出的學員與公開連結報名。線下可勾選出席。可下載資料或測驗邀請用 Email CSV。"
        actions={<>
          <Link className="text-sm text-[var(--link)] underline" to="/admin/courses">回到列表</Link>
          <Button
            variant="secondary"
            onClick={async () => {
              const url = `${window.location.origin}/courses/${courseId}`;
              try {
                await navigator.clipboard.writeText(url);
                window.alert(`已複製報名連結：\n${url}`);
              } catch {
                window.prompt("複製報名連結", url);
              }
            }}
          >
            複製分享連結
          </Button>
          <Button variant="secondary" disabled={!rosterRows.length} onClick={() => setExportOpen(true)}>下載 CSV</Button>
          <label className={`btn inline-flex cursor-pointer items-center rounded-md px-3.5 py-2 text-sm font-medium${uploadBusy ? " opacity-50" : ""}`}>
            上傳並發測驗邀請
            <input
              className="sr-only"
              type="file"
              accept=".csv,text/csv,text/plain"
              disabled={uploadBusy}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setUploadBusy(true);
                setUploadError(null);
                try {
                  const text = await file.text();
                  const parsed = parseQuizInviteEmailCsv(text);
                  if (parsed.error) {
                    setUploadError(parsed.error);
                    return;
                  }
                  const drawCount = policy.data?.courseQuizDrawCount ?? 10;
                  const passCount = policy.data?.courseQuizPassCount ?? Math.max(1, Math.ceil(drawCount * 0.8));
                  const result = await services.sendQuizMailInvites({
                    emails: parsed.emails,
                    drawCount,
                    passCount,
                    track,
                    wizardCardId,
                  });
                  setUploadNotice(`已寄出測驗邀請 ${result.sent} 封（${categoryName}／${trainingTrackLabels[track].label}）`);
                  await client.invalidateQueries({ queryKey: ["course-roster", courseId] });
                } catch (reason) {
                  setUploadError(reason instanceof ClientError ? reason.message : "上傳發信失敗");
                } finally {
                  setUploadBusy(false);
                }
              }}
            />
          </label>
        </>}
      />
      <NoticeText notice={uploadNotice} />
      {uploadError ? <ErrorText message={uploadError} /> : null}

      <SectionHeader
        title="報名業者"
        hint={`已確認報名 ${confirmedEnrollments.length} 家${pendingRosterCount > 0 ? `，其中 ${pendingRosterCount} 家尚未送學員名單` : ""}${cancelledEnrollments.length > 0 ? `；已取消 ${cancelledEnrollments.length} 家` : ""}。業者按「報名」後就會出現在這裡；學員資料要等對方送出名單才會進下方表格。`}
      />
      {enrollments.isLoading ? <p className="text-sm text-[var(--muted)]">載入報名…</p> : null}
      {enrollments.isError ? <ErrorText message="報名名單讀取失敗，請重新整理" /> : null}
      {!enrollments.isLoading && !enrollments.isError && enrollmentRows.length === 0 ? (
        <Empty title="還沒有業者報名" body="業者在會員區按「報名此課」後會列在這裡。" />
      ) : null}
      {enrollmentPageRows.length > 0 ? (
        <DataTable columns={["業者", "帳號", "報名時間", "狀態", "學員名單"]}>
          {enrollmentPageRows.map((row) => {
            const rosterCount = row.rosterCount ?? 0;
            const pending = row.status === "CONFIRMED" && rosterCount < 1;
            return (
              <tr key={row.id} className={tableRowClass}>
                <td className="p-3 font-medium">{row.organizationName || "—"}</td>
                <td className="p-3">
                  <div>{row.userName}</div>
                  <div className="text-sm text-[var(--muted)]">{row.userEmail}</div>
                </td>
                <td className="p-3">{formatTaipei(row.enrolledAt)}</td>
                <td className="p-3">
                  <Badge tone={row.status === "CONFIRMED" ? "success" : "neutral"}>
                    {row.status === "CONFIRMED" ? "已報名" : "已取消"}
                  </Badge>
                </td>
                <td className="p-3">
                  {pending ? <Badge tone="warning">待送學員</Badge> : row.status === "CONFIRMED" ? `${rosterCount} 人` : "—"}
                </td>
              </tr>
            );
          })}
        </DataTable>
      ) : null}
      {enrollmentRows.length > 0 ? <Pager page={Math.min(enrollmentPage, enrollmentTotalPages)} totalPages={enrollmentTotalPages} total={enrollmentRows.length} onChange={setEnrollmentPage} /> : null}

      <SectionHeader
        title="學員資料表"
        hint={rosterRows[0]?.delivery === "OFFLINE"
          ? `共 ${rosterRows.length} 人（業者學員 ${rosterRows.length - publicCount}、公開報名 ${publicCount}）、${vendorCount} 家廠商。線下勾選出席後會寫入認可時數；業者學員會寄完課證明／考題（依課程類別 ${categoryName}）。`
          : `共 ${rosterRows.length} 人（業者學員 ${rosterRows.length - publicCount}、公開報名 ${publicCount}）、${vendorCount} 家廠商。線上完課證明不附考題；測驗請下載邀請 CSV 後上傳發送。`}
      />
      {roster.isLoading ? <p>載入學員…</p> : null}
      {!roster.isLoading && rosterRows.length === 0 ? (
        <Empty
          title="還沒有學員資料"
          body={pendingRosterCount > 0
            ? `已有 ${pendingRosterCount} 家業者報名，但尚未送出學員名單。也可分享課程連結讓訪客直接報名。`
            : "業者送出學員名單，或訪客透過分享連結報名後，會出現在這裡。"}
        />
      ) : null}
      {rosterRows.length > 0 ? (
        <OfflineRosterTable
          courseId={courseId}
          rows={rosterRows}
          onChanged={() => {
            void client.invalidateQueries({ queryKey: ["course-roster", courseId] });
            void client.invalidateQueries({ queryKey: ["course-enrollments", courseId] });
          }}
        />
      ) : null}
      {exportOpen ? (
        <Modal title="下載 CSV" onClose={() => setExportOpen(false)}>
          <div className="space-y-3">
            <p className="text-sm text-[var(--muted)]">請選擇下載用途。測驗邀請格式僅含 Email，可直接再上傳發信。</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => { downloadRosterDataCsv(); setExportOpen(false); }}>下載學員資料</Button>
              <Button variant="secondary" onClick={() => { downloadQuizInviteCsv(); setExportOpen(false); }}>下載測驗邀請格式</Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function OfflineRosterTable({
  courseId,
  rows,
  onChanged,
}: {
  courseId: string;
  rows: import("@mf/contracts").CourseRosterStatsRow[];
  onChanged: () => void;
}) {
  const services = useServices();
  const offline = rows[0]?.delivery === "OFFLINE";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const columns = offline
    ? ["編號", "來源", "報名廠商", "姓名", "單位", "職稱", "課程型式", "勾選出席", "認可時數", "分數", "電話", "E-MAIL"]
    : ["編號", "來源", "報名廠商", "姓名", "單位", "職稱", "課程型式", "分數", "電話", "E-MAIL"];
  return (
    <div className="space-y-2">
      <NoticeText notice={message} />
      <DataTable columns={columns}>
        {rows.map((row) => (
          <tr key={`${row.source}-${row.id}`} className={tableRowClass}>
            <td className="p-3">{row.serial}</td>
            <td className="p-3">
              <Badge tone={row.source === "PUBLIC" ? "info" : "neutral"}>
                {row.source === "PUBLIC" ? "公開報名" : "業者"}
              </Badge>
            </td>
            <td className="p-3">
              {row.organizationId
                ? <OrgLink name={row.organizationName} organizationId={row.organizationId} />
                : row.organizationName}
            </td>
            <td className="p-3 font-medium">{row.nameZh}</td>
            <td className="p-3">{row.organizationUnit || "—"}</td>
            <td className="p-3">{row.jobTitle || "—"}</td>
            <td className="p-3">{row.delivery === "ONLINE" ? "線上" : "線下"}</td>
            {offline ? (
              <>
                <td className="p-3">
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={row.attended}
                      disabled={row.attended || busyId === row.id}
                      onChange={async () => {
                        if (row.attended) return;
                        setBusyId(row.id);
                        try {
                          await services.markCourseNomineeAttended(courseId, row.id);
                          setMessage(
                            row.source === "PUBLIC"
                              ? `已勾選 ${row.nameZh} 出席（公開報名，已寫入認可時數）`
                              : `已勾選 ${row.nameZh} 出席，認可時數已寫入並寄信至 ${row.email}`,
                          );
                          onChanged();
                        } catch (reason) {
                          setMessage(failNotice(reason instanceof ClientError ? reason.message : "勾選出席失敗"));
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    />
                    {row.attended ? "已出席" : "出席"}
                  </label>
                </td>
                <td className="p-3 whitespace-nowrap">{row.attended ? `${row.recognizedMinutes} 分鐘` : "—"}</td>
              </>
            ) : null}
            <td className="p-3">{formatRosterScore(row)}</td>
            <td className="p-3 whitespace-nowrap">{row.phone || "—"}</td>
            <td className="p-3">{row.email}</td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}

export function UsersPage() {
  return <PermissionsPage />;
}

export function OrganizationsPage() {
  const services = useServices();
  const [q, setQ] = useState("");
  const rows = useQuery({ queryKey: ["organizations", q], queryFn: () => services.organizations(q) });
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="會員管理"
        description="前台註冊的業者資料。點查看信件，可以看到寄給這一家的手動信和系統信。"
        actions={<Link to="/admin/imports" className="btn rounded-md px-3 py-2 text-sm no-underline">資料匯入</Link>}
      />
      <SectionHeader
        title="業者列表"
        hint={rows.data ? `共 ${rows.data.length} 家` : undefined}
        actions={<TextInput className="w-56" placeholder="搜尋名稱或統編" value={q} onChange={(event) => setQ(event.target.value)} aria-label="搜尋業者" />}
      />
      {(rows.data?.length ?? 0) === 0 && !rows.isLoading ? <Empty title="沒有符合的業者" body="換個關鍵字，或確認業者已在前台註冊。" /> : (
        <DataTable columns={["業者", "統編", "負責人", "電話", "信件"]}>
          {rows.data?.map((org) => (
            <tr key={org.id} className={tableRowClass}>
              <td className="p-3 font-medium"><OrgLink name={org.organizationName} organizationId={org.id} /></td>
              <td className="p-3">{org.taxId}</td>
              <td className="p-3">{org.contactName}</td>
              <td className="p-3">{org.contactPhone}</td>
              <td className="p-3"><Link className="text-[var(--link)]" to={`/admin/organizations/${org.id}`}>查看信件</Link></td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}

export function ImportsPage() {
  const services = useServices();
  const [type, setType] = useState<"ORGANIZATIONS" | "APPLICATION_DRAFTS">("ORGANIZATIONS");
  const [csv, setCsv] = useState("organizationName,taxId,contactName,contactPhone,contactEmail,address");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof services.importPreview>> | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="資料匯入"
        description="先預覽。有錯誤不會寫入；確認後整批成功或整批不匯入。不能用 CSV 直接建立已核定案件。"
        actions={<Button variant="secondary" onClick={async () => downloadText(`${type}.csv`, await services.importTemplate(type))}>下載範本</Button>}
      />
      <Card className="space-y-3">
        <Field label="匯入類型">
          <SelectInput value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="ORGANIZATIONS">業者資料</option><option value="APPLICATION_DRAFTS">驗證草稿</option></SelectInput>
        </Field>
        <Field label="CSV 內容"><TextArea value={csv} onChange={(event) => setCsv(event.target.value)} aria-label="CSV 內容" /></Field>
        <Button onClick={async () => setPreview(await services.importPreview(type, csv))}>預覽</Button>
      </Card>
      {preview ? (
        <section className="space-y-3">
          <SectionHeader
            title="預覽結果"
            hint={preview.errorCount > 0 ? `有 ${preview.errorCount} 列錯誤，修正後再預覽。` : "全部可匯入。"}
            actions={<Button disabled={preview.errorCount > 0} onClick={async () => { const result = await services.importCommit(preview.id, crypto.randomUUID()); setMessage(`已匯入 ${result.committed ?? 0} 筆`); }}>確認匯入</Button>}
          />
          <DataTable columns={["列", "結果", "說明"]}>
            {preview.rows.map((row) => (
              <tr key={row.rowNumber} className={tableRowClass}>
                <td className="p-3">第 {row.rowNumber} 列</td>
                <td className="p-3"><Badge tone={row.ok ? "success" : "danger"}>{row.ok ? "可匯入" : "錯誤"}</Badge></td>
                <td className="p-3">{row.ok ? "—" : row.messages.join("、")}</td>
              </tr>
            ))}
          </DataTable>
        </section>
      ) : null}
      <NoticeText notice={message} />
    </div>
  );
}

export function AuditPage() {
  const services = useServices();
  const [params, setParams] = useSearchParams();
  const category = AUDIT_CATEGORIES.some((item) => item.key === params.get("category")) ? params.get("category")! : "ALL";
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const rows = useQuery({ queryKey: ["audit", category, page], queryFn: () => services.audit({ page, category }) });
  const choose = (nextCategory: string) => {
    const next = new URLSearchParams(params);
    if (nextCategory === "ALL") next.delete("category");
    else next.set("category", nextCategory);
    next.delete("page");
    setParams(next);
  };
  const turn = (nextPage: number) => {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete("page");
    else next.set("page", String(nextPage));
    setParams(next);
  };
  const items = rows.data?.items ?? [];
  const meta = rows.data?.meta;
  return (
    <div className="space-y-4">
      <AdminPageHeader title="操作紀錄" description="只保留最近 30 天。一頁最多 100 筆。" />
      <SectionHeader
        title="紀錄列表"
        hint={auditCategoryDetail(category)}
        actions={
          <SelectInput className="w-48" aria-label="分類" value={category} onChange={(event) => choose(event.target.value)}>
            <option value="ALL">全部分類</option>
            {AUDIT_CATEGORIES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </SelectInput>
        }
      />
      {items.length === 0 ? <Empty title="尚無紀錄" body="這個分類在最近 30 天沒有操作。" /> : (
        <DataTable columns={["時間", "人員", "分類", "動作", "對象"]}>
          {items.map((row) => <tr key={row.id} className={tableRowClass}><td className="p-3 whitespace-nowrap">{formatTaipei(row.createdAt)}</td><td className="p-3">{row.actorName ?? "系統"}</td><td className="p-3">{AUDIT_CATEGORIES.find((item) => item.key === auditCategoryOf(row.action))?.label}</td><td className="p-3">{auditActionLabel(row.action)}</td><td className="p-3">{auditEntityLabel(row.entityType)}</td></tr>)}
        </DataTable>
      )}
      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center gap-2 text-sm">
          <Button variant="secondary" disabled={page <= 1} onClick={() => turn(page - 1)}>上一頁</Button>
          <span>第 {meta.page} / {meta.totalPages} 頁，共 {meta.total} 筆</span>
          <Button variant="secondary" disabled={page >= meta.totalPages} onClick={() => turn(page + 1)}>下一頁</Button>
        </div>
      ) : meta ? <p className="text-sm text-[var(--muted)]">共 {meta.total} 筆</p> : null}
    </div>
  );
}

function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
}
