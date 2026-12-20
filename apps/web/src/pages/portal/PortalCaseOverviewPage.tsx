/**
 * 業者「驗證歷程」主頁（原進度總覽試用內容）。
 * 手機／平板對齊膠囊示意；電腦版對齊寬版雙欄示意，並可收合。
 * 申請類別顯示具體方案文案（Halal廚房／Halal餐廳分開），不再合併成「餐廳／廚房」。
 */
import {
  certificationValidity,
  courseDeliveryLabels,
  formatTwd,
  normalizeCategoryStaffMap,
  paymentAwaitsReceipt,
  paymentStatusLabels,
  planWizardCardById,
  planWizardIdentityLabel,
  planWizardSummaryLabel,
  trainingTrackLabels,
  type ApplicationDetail,
  type ApplicationListItem,
  type Course,
  type LearningRecord,
  type Organization,
  type PaymentItem,
  type PlanWizardCardId,
  type VerificationCategoryCode,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useServices } from "../../app/session";
import { Empty, ErrorText, Modal, PageHeader } from "../../components/ui";
import { resolveApplicationForPayment } from "../../lib/desk-counts";
import { formatTaipei } from "../../lib/format";
import { ClientError, type ContractItem } from "../../services/types";
import { ApplicationPreview, PortalSiteCheckRecord } from "./PortalPages";
import "../../styles/case-overview.css";

type PdfPreview = { title: string; url: string; name: string };
type HtmlPreview =
  | { kind: "application"; title: string; detail: ApplicationDetail }
  | { kind: "site-review"; title: string; detail: ApplicationDetail };

function triggerBlobDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

const SHORT_STATUS = ["確認中", "已付款", "已送件", "已初審", "已通過", "待續約"] as const;
const FULL_STATUS = [
  "確認中（未核案 / 待付款）",
  "已付款（待申請）",
  "已送件（初審審查中）",
  "已初審（進行現場查核中）",
  "已通過（簽約／核發證書）",
  "待續約（證書即將到期）",
] as const;

type OverviewBundle = {
  key: string;
  payment: PaymentItem | null;
  contract: ContractItem | null;
  application: ApplicationListItem | null;
};

function paymentRank(status: PaymentItem["status"]) {
  if (paymentAwaitsReceipt(status) || status === "PAID_PENDING") return 100;
  if (status === "QUOTED") return 90;
  if (status === "PAID") return 50;
  return 0;
}

function slashDate(value: string | null | undefined) {
  if (!value) return "—";
  const raw = formatTaipei(value);
  const match = raw.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!match?.[1] || !match[2] || !match[3]) return raw;
  return `${match[1]}/${match[2].padStart(2, "0")}/${match[3].padStart(2, "0")}`;
}

function dashDate(value: string | null | undefined) {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const s = slashDate(value);
  return s === "—" ? "—" : s.replace(/\//g, "-");
}

function buildBundles(
  payments: PaymentItem[],
  contracts: ContractItem[],
  apps: ApplicationListItem[],
): OverviewBundle[] {
  const usedAppIds = new Set<string>();
  const usedContractIds = new Set<string>();
  const bundles: OverviewBundle[] = [];

  const verification = [...payments]
    .filter((row) => row.kind === "VERIFICATION" && row.status !== "VOID")
    .sort((left, right) => {
      const byRank = paymentRank(right.status) - paymentRank(left.status);
      if (byRank !== 0) return byRank;
      return String(right.createdAt).localeCompare(String(left.createdAt));
    });

  for (const payment of verification) {
    const contract = contracts.find((item) => item.paymentId === payment.id && item.status !== "VOID") ?? null;
    if (contract) usedContractIds.add(contract.id);

    // 與 desk-counts 同一套綁定（明確連結優先，否則同類別 FIFO；續約 DRAFT 不佔）。
    const application = resolveApplicationForPayment(
      payment,
      payment.organizationId,
      contracts,
      apps,
      payments,
    );
    if (application) usedAppIds.add(application.id);
    bundles.push({ key: `pay-${payment.id}`, payment, contract, application });
  }

  for (const application of apps) {
    if (usedAppIds.has(application.id)) continue;
    const contract = contracts.find((item) => {
      if (item.applicationId !== application.id || item.status === "VOID") return false;
      if (application.status === "REJECTED") return true;
      return !usedContractIds.has(item.id);
    }) ?? null;
    const payment = contract?.paymentId
      ? verification.find((item) => item.id === contract.paymentId) ?? null
      : null;
    if (contract && application.status !== "REJECTED") usedContractIds.add(contract.id);
    usedAppIds.add(application.id);
    bundles.push({
      key: `app-${application.id}`,
      payment: application.status === "REJECTED" ? payment : null,
      contract,
      application,
    });
  }

  // 進行中（未過關）優先，再依建立時間新到舊，避免舊「已通過」蓋住剛選方案。
  return bundles.sort((left, right) => {
    const leftDone = stageIndex(left) >= 4 ? 1 : 0;
    const rightDone = stageIndex(right) >= 4 ? 1 : 0;
    if (leftDone !== rightDone) return leftDone - rightDone;
    const leftAt = left.payment?.createdAt ?? left.application?.createdAt ?? left.contract?.createdAt ?? "";
    const rightAt = right.payment?.createdAt ?? right.application?.createdAt ?? right.contract?.createdAt ?? "";
    return String(rightAt).localeCompare(String(leftAt));
  });
}

function resolveWizardCardId(payment: PaymentItem | null): PlanWizardCardId | null {
  const snap = payment?.applicantSnapshot;
  if (!snap) return null;
  const fromSnap = snap.wizardCardId as PlanWizardCardId | undefined;
  if (fromSnap && planWizardCardById(fromSnap)) return fromSnap;
  const checks = snap.verificationChecks ?? {};
  if (checks.checkHalalKitchen && !checks.checkHalalRestaurant && !checks.checkMuslimFriendlyRestaurant) return "kitchen";
  if (checks.checkHalalRestaurant) return "rest";
  if (checks.checkMuslimFriendlyRestaurant) return "frest";
  if (checks.lodgingWithBreakfast || checks.lodgingWithoutBreakfast || checks.itemGuestRoom) return "hotel";
  if (checks.checkEnvironment) return "env";
  if (checks.checkExperience || checks.checkExperienceWithFood || checks.checkExperienceWithoutFood) return "exp";
  if (checks.checkShop) return "shop";
  if (snap.categoryCode === "CAT_05") return "travel";
  if (snap.categoryCode === "CAT_02" || Object.keys(checks).some((key) => key.startsWith("product"))) return "prod";
  return null;
}

function resolveCategoryDisplay(payment: PaymentItem | null, application: ApplicationListItem | null): string {
  const snap = payment?.applicantSnapshot;
  if (snap?.planSummaryLabel) return snap.planSummaryLabel;
  const cardId = resolveWizardCardId(payment);
  if (cardId) {
    return planWizardSummaryLabel(cardId, {
      venue: snap?.venueName ?? "",
      meals: snap?.meals ?? [],
      size: snap?.sizeLabel ?? "",
      bf: snap?.sizeLabel ?? "",
      food: snap?.sizeLabel ?? "",
      products: snap?.productItems ?? [],
      extras: {},
    });
  }
  if (application?.categoryName) return application.categoryName;
  if (payment?.planName) return payment.planName;
  return "尚未選擇類別";
}

function resolveCategoryShort(payment: PaymentItem | null, application: ApplicationListItem | null): string {
  const cardId = resolveWizardCardId(payment);
  if (cardId) return planWizardCardById(cardId)?.name ?? resolveCategoryDisplay(payment, application);
  const full = resolveCategoryDisplay(payment, application);
  return full.split("（")[0] || full;
}

/** 對齊示意膠囊：0 確認中…5 待續約；續約結束後 6 已完成續約／未完成續約 */
function stageIndex(bundle: OverviewBundle): number {
  const { payment, application } = bundle;
  if (application?.certificateNo) {
    if (application.renewalOutcome === "COMPLETED" || application.renewalOutcome === "DECLINED") return 6;
    if (application.renewalOutcome === "IN_PROGRESS") return 5;
    if (application.validUntilDate) {
      const until = new Date(`${application.validUntilDate}T00:00:00+08:00`).getTime();
      const days = (until - Date.now()) / 86400000;
      if (days <= 60) return 5;
    }
    return 4;
  }
  if (application?.status === "APPROVED") return 4;
  // 複審／核定退回補件：膠囊仍停在「已初審／現場查核」，文案另標未補件。
  if (application?.status === "NEED_SUPPLEMENT") {
    if (application.resumeStatus === "SECOND_REVIEW" || application.resumeStatus === "FINAL_REVIEW") return 3;
    return 2;
  }
  if (application?.status === "SECOND_REVIEW" || application?.status === "FINAL_REVIEW") return 3;
  if (application?.status === "SUBMITTED" || application?.status === "INITIAL_REVIEW") return 2;
  if (payment?.status === "PAID") return 1;
  if (payment?.status === "PAID_PENDING" || (payment && paymentAwaitsReceipt(payment.status)) || payment?.status === "QUOTED") return 0;
  if (application?.status === "DRAFT") return 0;
  return 0;
}

function statusHeadline(bundle: OverviewBundle, step: number): string {
  const { application } = bundle;
  if (application?.status === "NEED_SUPPLEMENT") {
    if (application.resumeStatus === "SECOND_REVIEW") return "未補件（現場查核退回，請修正後重送）";
    if (application.resumeStatus === "FINAL_REVIEW") return "未補件（核定前退回，請修正後重送）";
    return "未補件（初審退回，請修正後重送）";
  }
  if (application?.status === "REJECTED") return "未成立";
  if (application?.renewalOutcome === "COMPLETED") {
    return application.successorApplicationNo
      ? `已完成續約（後續案件 ${application.successorApplicationNo}）`
      : "已完成續約";
  }
  if (application?.renewalOutcome === "DECLINED") return "未完成續約";
  if (application?.renewalOutcome === "IN_PROGRESS") return "待續約（續約進行中）";
  return FULL_STATUS[step] ?? SHORT_STATUS[step] ?? "確認中";
}

function shortStatusLabel(bundle: OverviewBundle, step: number): string {
  if (bundle.application?.status === "NEED_SUPPLEMENT") return "未補件";
  if (bundle.application?.status === "REJECTED") return "未成立";
  if (bundle.application?.renewalOutcome === "COMPLETED") return "已完成續約";
  if (bundle.application?.renewalOutcome === "DECLINED") return "未完成續約";
  if (bundle.application?.renewalOutcome === "IN_PROGRESS") return "待續約";
  return SHORT_STATUS[step] ?? "確認中";
}

function capsuleLabels(application: ApplicationListItem | null): string[] {
  if (application?.renewalOutcome === "COMPLETED") return [...SHORT_STATUS, "已完成續約"];
  if (application?.renewalOutcome === "DECLINED") return [...SHORT_STATUS, "未完成續約"];
  return [...SHORT_STATUS];
}

function MiniBtn({
  to,
  onClick,
  children,
  primary,
  renew,
  disabled,
}: {
  to?: string;
  onClick?: () => void;
  children: string;
  primary?: boolean;
  renew?: boolean;
  disabled?: boolean;
}) {
  const className = `co-btn${primary ? " is-primary" : ""}${renew ? " is-renew" : ""}${disabled ? " is-disabled" : ""}`;
  if (disabled) {
    return (
      <span className={className} aria-disabled="true">
        {children}
      </span>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick}>
        {children}
      </button>
    );
  }
  if (!to) {
    return (
      <span className={className} aria-disabled="true">
        {children}
      </span>
    );
  }
  return (
    <Link className={className} to={to}>
      {children}
    </Link>
  );
}

function trainingCourseHref(course: { track?: string | null; delivery: "ONLINE" | "OFFLINE" }) {
  const advanced = (course.track ?? "BASIC") === "ADVANCED";
  if (course.delivery === "ONLINE") return advanced ? "/portal/training/advanced-online" : "/portal/training/foundation-online";
  return advanced ? "/portal/training/advanced-offline" : "/portal/training/foundation-offline";
}

function CaseOverviewCard({
  bundle,
  org,
  basicPassed,
  courses,
  learning,
  defaultOpen,
  busyKey,
  onPreviewApplication,
  onDownloadApplication,
  onPreviewSiteReview,
  onDownloadSiteReview,
  onPreviewContract,
  onDownloadContract,
  onPreviewCertificate,
  onDownloadCertificate,
}: {
  bundle: OverviewBundle;
  org: Organization | undefined;
  basicPassed: boolean | null;
  courses: Course[];
  learning: LearningRecord[];
  defaultOpen: boolean;
  busyKey: string | null;
  onPreviewApplication: (applicationId: string) => void;
  onDownloadApplication: (applicationId: string) => void;
  onPreviewSiteReview: (applicationId: string) => void;
  onDownloadSiteReview: (applicationId: string) => void;
  onPreviewContract: (contractId: string, label: string) => void;
  onDownloadContract: (contractId: string, label: string) => void;
  onPreviewCertificate: (applicationId: string, certificateNo: string | null) => void;
  onDownloadCertificate: (applicationId: string, certificateNo: string | null) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { payment, contract, application } = bundle;
  const step = stageIndex(bundle);
  const headline = statusHeadline(bundle, step);
  const shortLabel = shortStatusLabel(bundle, step);
  const needsSupplement = application?.status === "NEED_SUPPLEMENT";
  const siteSupplement = needsSupplement && application?.resumeStatus === "SECOND_REVIEW";
  const initialSupplement = needsSupplement && (application?.resumeStatus === "INITIAL_REVIEW" || !application?.resumeStatus);
  const categoryCode = (payment?.applicantSnapshot?.categoryCode
    ?? application?.categoryCode
    ?? null) as VerificationCategoryCode | null;
  const staff = categoryCode ? normalizeCategoryStaffMap(org?.categoryStaff)[categoryCode] : undefined;
  const categoryDisplay = resolveCategoryDisplay(payment, application);
  const categoryShort = resolveCategoryShort(payment, application);
  const identityKind = payment?.applicantSnapshot?.identityKind;
  const identityLabel = payment?.applicantSnapshot?.identityLabel
    ?? (identityKind ? planWizardIdentityLabel(identityKind) : null)
    ?? "一般案件";
  const orgName = org?.organizationName || payment?.organizationName || "進行中案件";
  const caseNo = application?.applicationNo ?? (payment ? payment.id.slice(0, 8).toUpperCase() : "—");
  const paid = payment?.status === "PAID";
  const unpaid = Boolean(payment && (paymentAwaitsReceipt(payment.status) || payment.status === "PAID_PENDING"));
  const quoted = payment?.status === "QUOTED";
  const signed = contract?.status === "SIGNED" || contract?.status === "RENEWED";
  const pendingSeal = contract?.status === "PENDING_SEAL";
  const hasContract = Boolean(contract);
  // PREPARED 不在業者合約列表；認付款列 contractPrepared。
  const contractPrepared = Boolean(payment?.contractPrepared || contract?.status === "PREPARED");
  const canStartOrEditApp = Boolean(application) || Boolean(paid && contractPrepared);
  const appInReview = Boolean(
    application && ["INITIAL_REVIEW", "SECOND_REVIEW", "FINAL_REVIEW", "APPROVED"].includes(application.status),
  );
  const auditPassed = application?.status === "APPROVED" || Boolean(application?.certificateNo);
  const certified = Boolean(application?.certificateNo);
  const validity = application?.issuedOnDate && application?.validUntilDate
    ? certificationValidity({ issuedOnDate: application.issuedOnDate, validUntilDate: application.validUntilDate })
    : null;
  const validityRange = application?.issuedOnDate && application?.validUntilDate
    ? `${dashDate(application.issuedOnDate)} ～ ${dashDate(application.validUntilDate)}${validity && !validity.isCurrent ? `（${validity.label}）` : ""}`
    : application?.validUntilDate
      ? dashDate(application.validUntilDate)
      : "—";
  const bannerValidity = application?.issuedOnDate && application?.validUntilDate
    ? (
      <>
        {slashDate(application.issuedOnDate)}
        <br />
        ~{slashDate(application.validUntilDate)}
      </>
    )
    : application?.validUntilDate
      ? slashDate(application.validUntilDate)
      : "—";

  let expiryNotice: string | null = null;
  if (application?.validUntilDate) {
    const until = new Date(`${application.validUntilDate}T00:00:00+08:00`).getTime();
    const days = Math.ceil((until - Date.now()) / 86400000);
    if (days <= 0) expiryNotice = "證書效期已屆滿";
    else if (days <= 60) expiryNotice = `效期將於 ${days} 天後屆滿`;
  }

  const appHref = application
    ? (application.status === "DRAFT" || application.status === "NEED_SUPPLEMENT"
      ? `/portal/applications/${application.id}/edit`
      : `/portal/applications/${application.id}`)
    : "/portal/applications/new";

  const contractHref = hasContract ? `/portal/contracts/${contract!.id}` : undefined;
  const feeText = !payment
    ? "尚未選方案"
    : quoted
      ? `等候管理員報價｜${payment.planName}`
      : payment.amount > 0
        ? `${formatTwd(payment.amount)}（未含稅）｜${paymentStatusLabels[payment.status]?.label ?? payment.status}`
        : `${payment.planName}｜${paymentStatusLabels[payment.status]?.label ?? payment.status}`;

  const enrolledByCourse = new Map(
    learning.filter((row) => row.status === "CONFIRMED").map((row) => [row.courseId, row]),
  );
  const nowMs = Date.now();
  const trainingCourseRows = courses
    .filter((course) => course.status === "PUBLISHED")
    .map((course) => {
      const enrolled = enrolledByCourse.get(course.id);
      const open =
        !enrolled
        && course.remainingSeats !== 0
        && Date.parse(course.registrationOpensAt) <= nowMs
        && Date.parse(course.registrationClosesAt) >= nowMs;
      if (!enrolled && !open) return null;
      return { course, enrolled, open };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 8);

  return (
    <article className="co-outer">
      <div className="co-banner">
        <div className="co-banner-top">
          <div className="co-brand">
            <span className="co-shield">✓</span>
            <span className="co-store">{orgName}</span>
          </div>
          <div className="co-actions">
            {identityKind === "group" ? <span className="co-pill">{identityLabel}</span> : null}
            <Link className="co-bell" to="/portal/cases" title="系統通知" aria-label="前往驗證歷程">🔔</Link>
          </div>
        </div>
        <div className="co-summary">
          <div className="co-cell">
            <div className="co-sum-val">{categoryShort}</div>
            <div className="co-sum-lbl">案件類別</div>
          </div>
          <div className="co-cell">
            <div className="co-sum-val">{application?.submittedAt ? slashDate(application.submittedAt) : "—"}</div>
            <div className="co-sum-lbl">申請日期</div>
          </div>
          <div className="co-cell">
            <div className="co-sum-val is-date">{bannerValidity}</div>
            <div className="co-sum-lbl">驗證效期</div>
          </div>
          <div className="co-cell">
            <div className={`co-sum-val${needsSupplement ? " is-warn" : " is-mint"}`}>{shortLabel}</div>
            <div className="co-sum-lbl">目前狀態</div>
          </div>
        </div>
      </div>

      <div className="co-card">
        <div className="co-heading-row">
          <div className="co-heading">案件資訊</div>
          <button type="button" className="co-toggle co-toggle-inline" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <span>{open ? "收合" : "展開"}</span>
            <span>{open ? "▲" : "▼"}</span>
          </button>
        </div>

        <div className="co-row">
          <span className="co-label">案件日期</span>
          <span className="co-value">{dashDate(payment?.createdAt ?? application?.createdAt ?? contract?.createdAt)}</span>
        </div>
        <div className="co-row">
          <span className="co-label">案件編號</span>
          <span className="co-value"><span className="co-code">{caseNo}</span></span>
        </div>
        <div className="co-row">
          <span className="co-label">申請類別</span>
          <span className="co-value">{categoryDisplay}</span>
        </div>
        <div className="co-row">
          <span className="co-label">案件型式</span>
          <span className="co-value">{identityLabel}</span>
        </div>
        {application?.priorApplicationNo ? (
          <div className="co-row">
            <span className="co-label">續約前案件</span>
            <span className="co-value">
              <Link className="text-[var(--link)] underline" to={`/portal/applications/${application.priorApplicationId}`}>
                {application.priorApplicationNo}
              </Link>
            </span>
          </div>
        ) : null}
        {application?.successorApplicationNo ? (
          <div className="co-row">
            <span className="co-label">續約後案件</span>
            <span className="co-value">
              <Link className="text-[var(--link)] underline" to={`/portal/applications/${application.successorApplicationId}`}>
                {application.successorApplicationNo}
              </Link>
            </span>
          </div>
        ) : null}
        <div className="co-row">
          <span className="co-label">申請日期</span>
          <span className="co-value">{application?.submittedAt ? dashDate(application.submittedAt) : "尚未送件"}</span>
        </div>
        <div className="co-row">
          <span className="co-label">驗證效期</span>
          <span className="co-value">{certified || application?.validUntilDate ? validityRange : "發證後顯示"}</span>
        </div>

        <div className="co-status">
          <div className="co-status-hdr">
            <span className="co-label">案件狀態</span>
            <span className={`co-status-text${needsSupplement ? " is-warn" : ""}`}>{headline}</span>
          </div>
          <div className={`co-capsules${capsuleLabels(application).length > 6 ? " is-seven" : ""}`} aria-label="案件階段">
            {capsuleLabels(application).map((label, index) => {
              const done = index <= step;
              const declined = application?.renewalOutcome === "DECLINED" && index === 6;
              return (
                <div key={label} className={`co-cap s${index}${done ? " is-done" : ""}${declined ? " is-declined" : ""}${needsSupplement && index === step ? " is-warn" : ""}`}>
                  {done ? `✓${label}` : label}
                </div>
              );
            })}
          </div>
          <div className="co-hint">
            {needsSupplement
              ? "承辦已要求補件：請到申請表修正後重新送件，案件會回到原審查階段。"
              : "階段依實際案件進度顯示；按鍵連回原功能"}
          </div>
        </div>

        <div className={`co-details${open ? "" : " is-collapsed"}`}>
          <div className="co-pair">
          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">單位資訊</span>
              <Link className="co-tag" to="/portal/profile">單位管理</Link>
            </div>
            <div className="co-row">
              <span className="co-label">單位名稱</span>
              <span className="co-value">
                {org?.organizationName || orgName}
                {org?.organizationNameEn ? (
                  <>
                    <br />
                    <span className="sub">{org.organizationNameEn}</span>
                  </>
                ) : null}
              </span>
            </div>
            <div className="co-row">
              <span className="co-label">單位地址</span>
              <span className="co-value">{org?.address || "—"}</span>
            </div>
            <div className="co-row">
              <span className="co-label">單位電話</span>
              <span className="co-value">{org?.contactPhone || "—"}</span>
            </div>
          </div>

          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">人員資訊（驗證監督窗口）</span>
              <Link className="co-tag" to="/portal/account">人員管理</Link>
            </div>
            <div className="co-row">
              <span className="co-label">姓名</span>
              <span className="co-value">{staff?.supervisorName || "—"}</span>
            </div>
            <div className="co-row">
              <span className="co-label">職稱</span>
              <span className="co-value">{staff?.supervisorTitle || "—"}</span>
            </div>
            <div className="co-row">
              <span className="co-label">連絡電話</span>
              <span className="co-value">{staff?.supervisorPhone || "—"}</span>
            </div>
            <div className="co-row">
              <span className="co-label">電子信箱</span>
              <span className="co-value">{staff?.supervisorEmail || "—"}</span>
            </div>
          </div>
          </div>

          <div className="co-pair">
          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">驗證費用</span>
            </div>
            <div className="co-row">
              <span className="co-label">總費用</span>
              <span className="co-value">{feeText}</span>
            </div>
            {unpaid ? (
              <div className="co-btns">
                <MiniBtn to="/portal/payments/unpaid" primary>立即繳款</MiniBtn>
              </div>
            ) : null}
          </div>

          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">合約</span>
            </div>
            <div className="co-row">
              <span className="co-label">簽約日期</span>
              <span className="co-value">
                {signed
                  ? dashDate(contract!.signedAt)
                  : pendingSeal
                    ? "待承辦確認用印"
                    : auditPassed
                      ? (hasContract ? "待簽約" : "等候發約")
                      : "申請通過後辦理"}
              </span>
            </div>
            <div className="co-btns">
              <MiniBtn to={contractHref} disabled={!auditPassed || signed || !hasContract}>
                {pendingSeal ? "查看合約" : hasContract && !signed ? "立即簽約" : "編輯"}
              </MiniBtn>
              <MiniBtn
                disabled={!signed || !contract || busyKey === `contract-preview-${contract?.id}`}
                onClick={() => contract && onPreviewContract(contract.id, contract.contractNo)}
              >
                {busyKey === `contract-preview-${contract?.id}` ? "開啟中…" : "預覽"}
              </MiniBtn>
              <MiniBtn
                primary
                disabled={!signed || !contract || busyKey === `contract-dl-${contract?.id}`}
                onClick={() => contract && onDownloadContract(contract.id, contract.contractNo)}
              >
                {busyKey === `contract-dl-${contract?.id}` ? "下載中…" : "下載"}
              </MiniBtn>
            </div>
          </div>
          </div>

          <div className="co-pair">
          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">申請表</span>
              {needsSupplement ? <span className="co-tag is-warn">需補件</span> : null}
            </div>
            <div className="co-row">
              <span className="co-label">申請日期</span>
              <span className="co-value">{application?.submittedAt ? dashDate(application.submittedAt) : "尚未送件"}</span>
            </div>
            <div className="co-row">
              <span className="co-label">目前進度</span>
              <span className={`co-value${needsSupplement ? " is-warn" : ""}`}>
                {needsSupplement
                  ? (initialSupplement || siteSupplement ? "需補件，請修正後重送" : "需補件")
                  : appInReview
                    ? (application?.status === "APPROVED" ? dashDate(application?.updatedAt) : "審查中")
                    : application
                      ? (application.status === "DRAFT" ? "草稿" : "審查中")
                      : "尚未送件"}
              </span>
            </div>
            <div className="co-btns">
              <MiniBtn
                to={canStartOrEditApp ? appHref : undefined}
                disabled={(!needsSupplement && appInReview) || !canStartOrEditApp}
                primary={needsSupplement || (!application && canStartOrEditApp)}
              >
                {needsSupplement ? "前往補件" : application ? "編輯" : "填寫申請"}
              </MiniBtn>
              <MiniBtn
                disabled={!application || busyKey === `app-preview-${application?.id}`}
                onClick={() => application && onPreviewApplication(application.id)}
              >
                {busyKey === `app-preview-${application?.id}` ? "開啟中…" : "預覽"}
              </MiniBtn>
              <MiniBtn
                primary
                disabled={!application || application.status === "DRAFT" || busyKey === `app-dl-${application?.id}`}
                onClick={() => application && onDownloadApplication(application.id)}
              >
                {busyKey === `app-dl-${application?.id}` ? "下載中…" : "下載"}
              </MiniBtn>
            </div>
          </div>

          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">現場查核</span>
              {siteSupplement ? <span className="co-tag is-warn">退回補件</span> : null}
            </div>
            <div className="co-row">
              <span className="co-label">查核日期</span>
              <span className="co-value">
                {application?.siteReviewScheduledAt
                  ? dashDate(application.siteReviewScheduledAt)
                  : step >= 3
                    ? "進行中"
                    : "—"}
              </span>
            </div>
            <div className="co-row">
              <span className="co-label">查核結果</span>
              <span className={`co-value${siteSupplement || auditPassed ? "" : " co-muted"}`}>
                {auditPassed
                  ? dashDate(application?.updatedAt)
                  : siteSupplement
                    ? "現場查核未通過，請依說明補件"
                    : application?.status === "SECOND_REVIEW" || application?.status === "FINAL_REVIEW"
                      ? "查核中"
                      : "尚未核定"}
              </span>
            </div>
            <div className="co-btns">
              <MiniBtn
                disabled={!application || (!siteSupplement && step < 3) || busyKey === `site-preview-${application?.id}`}
                primary={siteSupplement}
                onClick={() => application && onPreviewSiteReview(application.id)}
              >
                {busyKey === `site-preview-${application?.id}` ? "開啟中…" : siteSupplement ? "查看結果" : "預覽"}
              </MiniBtn>
              <MiniBtn
                to={siteSupplement && application ? `/portal/applications/${application.id}/edit` : undefined}
                disabled={!siteSupplement}
                primary={siteSupplement}
              >
                前往補件
              </MiniBtn>
              <MiniBtn
                primary
                disabled={!application || !auditPassed || busyKey === `site-dl-${application?.id}`}
                onClick={() => application && onDownloadSiteReview(application.id)}
              >
                {busyKey === `site-dl-${application?.id}` ? "下載中…" : "下載"}
              </MiniBtn>
            </div>
          </div>
          </div>

          <div className="co-pair">
          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">教育訓練</span>
            </div>
            <div className="co-row">
              <span className="co-label">驗證須知</span>
              <span className={`co-value${basicPassed ? "" : " co-muted"}`}>
                {basicPassed == null ? "—" : basicPassed ? "已通過" : "未通過"}
              </span>
            </div>
            {trainingCourseRows.length === 0 ? (
              <p className="co-muted">目前沒有可上課或已報名的課程。</p>
            ) : (
              trainingCourseRows.map(({ course, enrolled }) => (
                <div className="co-trainee" key={course.id}>
                  <div className="co-trainee-main">
                    {course.title}
                    <span className="co-pass">
                      {courseDeliveryLabels[course.delivery].label}
                      {" · "}
                      {trainingTrackLabels[course.track ?? "BASIC"].label}
                      {" · "}
                      {enrolled
                        ? enrolled.completion === "COMPLETED"
                          ? "已完課"
                          : (enrolled.rosterCount ?? 0) > 0
                            ? `已報名 ${enrolled.rosterCount} 人`
                            : "已報名（待填學員）"
                        : "可報名"}
                    </span>
                  </div>
                  <Link className="co-dl" to={trainingCourseHref(course)}>
                    {enrolled ? "前往課程" : "前往報名"}
                  </Link>
                </div>
              ))
            )}
            <div className="co-btns">
              <MiniBtn to="/portal/training/notice">驗證須知</MiniBtn>
              <MiniBtn to="/portal/training/foundation-online">線上課程</MiniBtn>
              <MiniBtn to="/portal/training/foundation-offline" primary>實體課程</MiniBtn>
            </div>
          </div>

          <div className="co-sub">
            <div className="co-sub-hdr">
              <span className="co-sub-title">證書資訊</span>
            </div>
            <div className="co-row">
              <span className="co-label">證書效期</span>
              <span className="co-value">{certified ? validityRange : "等候核發"}</span>
            </div>
            {expiryNotice ? (
              <div className="co-row">
                <span className="co-label">逾期通知</span>
                <span className="co-value co-warn">{expiryNotice}</span>
              </div>
            ) : null}
            <div className="co-btns">
              <MiniBtn to="/portal/renewals" renew disabled={!certified || application?.renewalOutcome !== "NONE" || step !== 5}>前往續約</MiniBtn>
              <MiniBtn
                disabled={!certified || !application?.id || busyKey === `cert-preview-${application?.id}`}
                onClick={() => application && onPreviewCertificate(application.id, application.certificateNo)}
              >
                {busyKey === `cert-preview-${application?.id}` ? "開啟中…" : "預覽"}
              </MiniBtn>
              <MiniBtn
                primary
                disabled={!certified || !application?.id || busyKey === `cert-dl-${application?.id}`}
                onClick={() => application && onDownloadCertificate(application.id, application.certificateNo)}
              >
                {busyKey === `cert-dl-${application?.id}` ? "下載中…" : "下載"}
              </MiniBtn>
            </div>
          </div>
          </div>
        </div>

        <div className="co-toggle-box">
          <button type="button" className="co-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <span>{open ? "收合" : "詳情"}</span>
            <span>{open ? "▲" : "▼"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function PortalCaseOverviewPage() {
  const services = useServices();
  const payments = useQuery({ queryKey: ["my-payments"], queryFn: () => services.myPayments() });
  const contracts = useQuery({ queryKey: ["contracts", "mine"], queryFn: () => services.myContracts() });
  const applications = useQuery({
    queryKey: ["applications", "overview"],
    queryFn: () => services.applications({ page: 1, pageSize: 50 }),
  });
  const organization = useQuery({ queryKey: ["organization"], queryFn: () => services.organization() });
  const basic = useQuery({ queryKey: ["basic-training"], queryFn: () => services.basicTrainingStatus() });
  const courses = useQuery({ queryKey: ["courses", "public", "overview"], queryFn: () => services.courses("public") });
  const learning = useQuery({ queryKey: ["learning", "overview"], queryFn: () => services.learning() });
  const [pdfPreview, setPdfPreview] = useState<PdfPreview | null>(null);
  const [htmlPreview, setHtmlPreview] = useState<HtmlPreview | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  useEffect(() => () => {
    if (pdfPreview?.url) URL.revokeObjectURL(pdfPreview.url);
  }, [pdfPreview]);

  async function withBusy<T>(key: string, run: () => Promise<T>) {
    setDocError(null);
    setBusyKey(key);
    try {
      return await run();
    } catch (error) {
      setDocError(error instanceof ClientError ? error.message : "無法開啟文件");
      return null;
    } finally {
      setBusyKey(null);
    }
  }

  async function showPdf(title: string, file: { blob: Blob; name: string }, fallbackName: string) {
    if (pdfPreview?.url) URL.revokeObjectURL(pdfPreview.url);
    const url = URL.createObjectURL(file.blob);
    setPdfPreview({ title, url, name: file.name || fallbackName });
  }

  async function previewApplication(applicationId: string) {
    const detail = await withBusy(`app-preview-${applicationId}`, () => services.application(applicationId));
    if (!detail) return;
    setHtmlPreview({ kind: "application", title: `申請表 ${detail.applicationNo}`, detail });
  }

  async function downloadApplication(applicationId: string) {
    const file = await withBusy(`app-dl-${applicationId}`, () => services.applicationDocument(applicationId, "application"));
    if (!file) return;
    triggerBlobDownload(file.blob, file.name || "application.pdf");
  }

  async function previewSiteReview(applicationId: string) {
    const detail = await withBusy(`site-preview-${applicationId}`, () => services.application(applicationId));
    if (!detail) return;
    setHtmlPreview({ kind: "site-review", title: `查核結果 ${detail.applicationNo}`, detail });
  }

  async function downloadSiteReview(applicationId: string) {
    const file = await withBusy(`site-dl-${applicationId}`, () => services.applicationDocument(applicationId, "site-review"));
    if (!file) return;
    triggerBlobDownload(file.blob, file.name || "site-review.pdf");
  }

  async function previewContract(contractId: string, label: string) {
    const file = await withBusy(`contract-preview-${contractId}`, () => services.contractDocument(contractId));
    if (!file) return;
    await showPdf(`合約 ${label}`, file, `${label || "contract"}.pdf`);
  }

  async function downloadContract(contractId: string, label: string) {
    const file = await withBusy(`contract-dl-${contractId}`, () => services.contractDocument(contractId));
    if (!file) return;
    triggerBlobDownload(file.blob, file.name || `${label || "contract"}.pdf`);
  }

  async function previewCertificate(applicationId: string, certificateNo: string | null) {
    const file = await withBusy(`cert-preview-${applicationId}`, () => services.certificationDocument(applicationId));
    if (!file) return;
    await showPdf(certificateNo ? `證書 ${certificateNo}` : "電子證書", file, `${certificateNo || "certificate"}.pdf`);
  }

  async function downloadCertificate(applicationId: string, certificateNo: string | null) {
    const file = await withBusy(`cert-dl-${applicationId}`, () => services.certificationDocument(applicationId));
    if (!file) return;
    triggerBlobDownload(file.blob, file.name || `${certificateNo || "certificate"}.pdf`);
  }

  const loading = payments.isLoading || contracts.isLoading || applications.isLoading || organization.isLoading;
  const bundles = useMemo(
    () => buildBundles(payments.data?.payments ?? [], contracts.data ?? [], applications.data?.items ?? []),
    [payments.data, contracts.data, applications.data],
  );

  if (loading) return <p>載入中…</p>;
  if (payments.isError || contracts.isError || applications.isError || organization.isError) {
    return <p>無法載入驗證歷程，請稍後再試。</p>;
  }

  return (
    <div className="co-page space-y-4">
      <PageHeader eyebrow="業者會員區" title="驗證歷程" />
      {payments.isFetching || contracts.isFetching || applications.isFetching ? <p className="text-sm text-[var(--muted)]">資料正在重新整理…</p> : null}

      {bundles.length === 0 ? (
        <Empty title="還沒有進行中的案件" body="請先到選方案送出方案。" />
      ) : (
        <div className="co-list">
          {bundles.map((bundle) => (
            <CaseOverviewCard
              key={bundle.key}
              bundle={bundle}
              org={organization.data}
              basicPassed={basic.data ? Boolean(basic.data.passed || basic.data.requiredComplete) : null}
              courses={courses.data ?? []}
              learning={learning.data ?? []}
              defaultOpen={false}
              busyKey={busyKey}
              onPreviewApplication={(id) => { void previewApplication(id); }}
              onDownloadApplication={(id) => { void downloadApplication(id); }}
              onPreviewSiteReview={(id) => { void previewSiteReview(id); }}
              onDownloadSiteReview={(id) => { void downloadSiteReview(id); }}
              onPreviewContract={(id, label) => { void previewContract(id, label); }}
              onDownloadContract={(id, label) => { void downloadContract(id, label); }}
              onPreviewCertificate={(id, no) => { void previewCertificate(id, no); }}
              onDownloadCertificate={(id, no) => { void downloadCertificate(id, no); }}
            />
          ))}
        </div>
      )}

      {docError ? <ErrorText message={docError} /> : null}
      {pdfPreview ? (
        <Modal
          title={pdfPreview.title}
          wide
          onClose={() => {
            URL.revokeObjectURL(pdfPreview.url);
            setPdfPreview(null);
          }}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <a className="inline-flex items-center justify-center rounded-md bg-[var(--pri)] px-3 py-2 text-sm font-medium text-white no-underline" href={pdfPreview.url} download={pdfPreview.name}>
                下載 PDF
              </a>
              <a className="inline-flex items-center justify-center rounded-md border border-[var(--line)] px-3 py-2 text-sm no-underline" href={pdfPreview.url} target="_blank" rel="noopener noreferrer">
                另開視窗
              </a>
            </div>
            <iframe title={pdfPreview.title} src={pdfPreview.url} className="h-[70vh] w-full rounded-md border border-[var(--line)] bg-white" />
          </div>
        </Modal>
      ) : null}
      {htmlPreview ? (
        <Modal title={htmlPreview.title} wide onClose={() => setHtmlPreview(null)}>
          <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            {htmlPreview.kind === "application" ? (
              <ApplicationPreview item={htmlPreview.detail} categoryName={htmlPreview.detail.categoryName} />
            ) : (
              <PortalSiteCheckRecord item={htmlPreview.detail} />
            )}
          </div>
        </Modal>
      ) : null}

      <p className="text-sm text-[var(--muted)] text-center">
        <Link className="text-[var(--link)] underline" to="/portal/payments">選方案</Link>
        {" · "}
        <Link className="text-[var(--link)] underline" to="/portal/payments/unpaid">未付款</Link>
      </p>
    </div>
  );
}
