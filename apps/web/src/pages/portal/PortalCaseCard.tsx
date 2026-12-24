/**
 * 業者共用案件卡：驗證歷程與各操作頁共用。
 * 只呈現本案實際資料；未核發證書不填假日期。
 */
import {
  applicantCaseProgressLabel,
  applicationStatusLabels,
  certificationValidity,
  formatSiteReviewSchedule,
  formatTwd,
  normalizeCategoryStaffMap,
  contractOpensApplicantPipeline,
  paymentAwaitsReceipt,
  paymentPipelineUnlocked,
  paymentPipelineUnlockInput,
  paymentStatusLabels,
  planWizardCardById,
  planWizardIdentityLabel,
  planWizardSummaryLabel,
  restoreWizardDetailsFromSnapshot,
  siteResultPublishedToApplicant,
  taipeiDateString,
  type ApplicationDetail,
  type ApplicationListItem,
  type Organization,
  type PaymentItem,
  type PlanWizardCardId,
  type VerificationCategoryCode,
} from "@mf/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { withReturnTo } from "../../lib/return-to";
import { useServices } from "../../app/session";
import { ErrorText, Modal } from "../../components/ui";
import { resolveApplicationForPayment } from "../../lib/desk-counts";
import type { DeskRow } from "../../lib/desk-rows";
import { formatTaipei } from "../../lib/format";
import { journeyExpandedCaseStatus } from "../../lib/journey-case-status";
import { journeyHistoryCapsuleDone, journeyHistoryCapsuleLabels } from "../../lib/journey-history-capsules";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError, type ContractItem } from "../../services/types";
import { ApplicationPreview } from "./PortalPages";
import { PortalReviewResultPanel } from "./PortalWorkPanels";
import { useCaseInfoCopy } from "./use-case-info-copy";
import "../../styles/case-overview.css";

const SHORT_STATUS = ["確認中", "已付款", "已送件", "已初審", "已通過", "待續約"] as const;
const FULL_STATUS = [
  "確認中（未核案 / 待付款）",
  "已付款（待申請）",
  "已送件（初審審查中）",
  "已初審（進行現場查核中）",
  "已通過",
  "待續約（合約即將到期）",
] as const;

export const PORTAL_CASE_OPEN_STORAGE_KEY = "mf-portal-case-open";

export type PortalCaseBundle = {
  key: string;
  payment: PaymentItem | null;
  contract: ContractItem | null;
  application: ApplicationListItem | null;
};

export type PortalCasePassedPerson = {
  id: string;
  nameZh: string;
  nameEn: string;
  submittedAt: string | null;
};

export type PortalCaseShortcut = {
  label: string;
  to: string;
  purpose?: "view" | "notice" | "act";
};

export type PortalCaseCardActions = {
  onPreviewApplication: (applicationId: string) => void;
  onDownloadApplication: (applicationId: string) => void;
  onPreviewSiteReview: (applicationId: string) => void;
  onDownloadSiteReview: (applicationId: string) => void;
  onPreviewContract: (contractId: string, label: string) => void;
  onDownloadContract: (contractId: string, label: string) => void;
  onReportLearning: (applicationId: string, version: number) => void;
  onDownloadCertificate: (applicationId: string) => void;
};

export type PortalCaseCardProps = {
  bundle: PortalCaseBundle;
  org: Organization | undefined;
  basicPassed: boolean | null;
  passedPeople: PortalCasePassedPerson[] | null;
  passedPeopleFailed?: boolean;
  origin: string;
  open: boolean;
  onToggle: () => void;
  busyKey: string | null;
  /** 卡片右上角快捷。驗證歷程可傳多個既有動作；操作頁由呼叫端指定唯一快捷。 */
  shortcuts: PortalCaseShortcut[];
  actions: PortalCaseCardActions;
  /** 驗證歷程重新整理申請清單期間，草稿／缺申請不可先顯示尚未送件。 */
  applicationRefreshing?: boolean;
  /** history＝驗證歷程完整案件卡；operation＝功能入口只留摘要與專屬作業。 */
  variant?: "history" | "operation";
  work?: ReactNode;
};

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

export function readPortalCaseOpenMap(): Record<string, boolean> {
  try {
    const raw = sessionStorage.getItem(PORTAL_CASE_OPEN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    );
  } catch {
    return {};
  }
}

export function writePortalCaseOpenMap(map: Record<string, boolean>) {
  try {
    sessionStorage.setItem(PORTAL_CASE_OPEN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* 無法寫入時仍保留本次畫面狀態 */
  }
}

export function resolvePortalCaseNo(bundle: PortalCaseBundle): string {
  const applicationNo = bundle.application?.applicationNo?.trim();
  if (applicationNo) return applicationNo;
  const caseNo = bundle.payment?.caseNo?.trim();
  if (caseNo) return caseNo;
  return "—";
}

export function isUnappliedPortalCase(bundle: PortalCaseBundle): boolean {
  if (bundle.application?.status === "REJECTED") return false;
  if (bundle.application && bundle.application.status !== "DRAFT") return false;
  if (bundle.application?.status === "DRAFT") {
    if (bundle.application.sourceSystem === "renewal") return true;
    return portalCasePipelineOpen(bundle);
  }
  const payment = bundle.payment;
  if (payment?.status !== "PAID" || bundle.application) return false;
  return payment.pipelineUnlocked === true || paymentPipelineUnlocked(
    paymentPipelineUnlockInput(payment, bundle.contract?.status ?? payment.contractStatus ?? null, null),
  );
}

function caseScopeQuery(bundle: PortalCaseBundle): string {
  const params = new URLSearchParams();
  if (bundle.payment?.id) params.set("paymentId", bundle.payment.id);
  if (bundle.application?.id) params.set("applicationId", bundle.application.id);
  if (bundle.contract?.id) params.set("contractId", bundle.contract.id);
  const query = params.toString();
  return query ? `?${query}` : "";
}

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
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return taipeiDateString(new Date(value));
  const s = slashDate(value);
  return s === "—" ? "—" : s.replace(/\//g, "-");
}

function certificateIssued(application: ApplicationListItem | null | undefined) {
  return application?.certificateIssued === true || Boolean(application?.certificateNo);
}

function certificatePassLabel(application: ApplicationListItem | null | undefined) {
  if (application?.status === "REJECTED") return "未通過";
  if (certificateIssued(application)) return "已通過";
  return "—";
}

export function certificateValiditySummary(application: ApplicationListItem | null | undefined): ReactNode {
  if (!certificateIssued(application)) return "—";
  const certUntil = application?.validUntilDate || null;
  const certStart = application?.startsOnDate || application?.issuedOnDate || null;
  if (certStart && certUntil) {
    return (
      <>
        {slashDate(certStart)}
        <br />
        ~{slashDate(certUntil)}
      </>
    );
  }
  if (certUntil) return slashDate(certUntil);
  if (certStart) return slashDate(certStart);
  return "—";
}

export function buildPortalCaseBundles(
  payments: PaymentItem[],
  contracts: ContractItem[],
  apps: ApplicationListItem[],
): PortalCaseBundle[] {
  const usedAppIds = new Set<string>();
  const usedContractIds = new Set<string>();
  const bundles: PortalCaseBundle[] = [];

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

  return bundles.sort((left, right) => {
    const leftDone = portalCaseStageIndex(left) >= 4 ? 1 : 0;
    const rightDone = portalCaseStageIndex(right) >= 4 ? 1 : 0;
    if (leftDone !== rightDone) return leftDone - rightDone;
    const leftAt = left.payment?.createdAt ?? left.application?.createdAt ?? left.contract?.createdAt ?? "";
    const rightAt = right.payment?.createdAt ?? right.application?.createdAt ?? right.contract?.createdAt ?? "";
    return String(rightAt).localeCompare(String(leftAt));
  });
}

export function bundleFromDeskRow(
  row: DeskRow,
  payments: PaymentItem[],
  contracts: ContractItem[],
  apps: ApplicationListItem[],
): PortalCaseBundle {
  const payment = row.paymentId ? payments.find((item) => item.id === row.paymentId) ?? null : null;
  const application = row.applicationId ? apps.find((item) => item.id === row.applicationId) ?? null : null;
  const contract = row.contractId ? contracts.find((item) => item.id === row.contractId) ?? null : null;
  return { key: row.key, payment, contract, application };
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
      ...restoreWizardDetailsFromSnapshot(snap),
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

function portalCasePipelineOpen(bundle: PortalCaseBundle): boolean {
  const payment = bundle.payment;
  if (payment?.status !== "PAID") return false;
  return payment.pipelineUnlocked === true || paymentPipelineUnlocked(
    paymentPipelineUnlockInput(payment, bundle.contract?.status ?? payment.contractStatus ?? null, bundle.application?.status ?? null),
  );
}

export function portalCaseStageIndex(bundle: PortalCaseBundle): number {
  const { payment, application } = bundle;
  if (application?.status === "APPROVED" && (bundle.contract?.status === "SIGNED" || bundle.contract?.status === "RENEWED")) {
    if (application.renewalOutcome === "COMPLETED" || application.renewalOutcome === "DECLINED") return 6;
    if (application.renewalOutcome === "IN_PROGRESS") return 5;
    const untilDate = application.validUntilDate;
    if (untilDate) {
      const until = new Date(`${untilDate}T00:00:00+08:00`).getTime();
      const days = (until - Date.now()) / 86400000;
      if (days <= 60) return 5;
    }
    return 4;
  }
  if (application?.status === "APPROVED") return 4;
  if (application?.status === "NEED_SUPPLEMENT" || application?.status === "SUPPLEMENT_REVIEW") {
    if (application.resumeStatus === "SECOND_REVIEW" || application.resumeStatus === "FINAL_REVIEW") return 3;
    return 2;
  }
  if (application?.status === "SECOND_REVIEW" || application?.status === "FINAL_REVIEW") return 3;
  if (application?.status === "SUBMITTED" || application?.status === "INITIAL_REVIEW") return 2;
  if (payment?.status === "PAID" || payment?.status === "PAID_PENDING") {
    // 憑證送達後業者顯示已付款；通知成功前不寫成待申請。
    return 1;
  }
  if ((payment && paymentAwaitsReceipt(payment.status)) || payment?.status === "QUOTED") return 0;
  if (application?.status === "DRAFT") return 0;
  return 0;
}

function statusHeadline(bundle: PortalCaseBundle, step: number): string {
  const { application } = bundle;
  if (application?.status === "NEED_SUPPLEMENT") {
    if (application.resumeStatus === "SECOND_REVIEW") return "未補件（現場查核退回，請修正後重送）";
    if (application.resumeStatus === "FINAL_REVIEW") return "未補件（核定前退回，請修正後重送）";
    return "未補件（初審退回，請修正後重送）";
  }
  if (application?.status === "SUPPLEMENT_REVIEW") return "補件已送出，等待承辦核對";
  if (application?.status === "REJECTED" || bundle.payment?.status === "VOID") return "未成立";
  if (application?.renewalOutcome === "COMPLETED") {
    return application.successorApplicationNo
      ? `已完成續約（後續案件 ${application.successorApplicationNo}）`
      : "已完成續約";
  }
  if (application?.renewalOutcome === "DECLINED") return "未完成續約";
  if (application?.renewalOutcome === "IN_PROGRESS") return "待續約（續約進行中）";
  if (step === 0) {
    const status = bundle.payment?.status;
    if (status === "QUOTED") return "確認中（未核案件）";
    if (status && paymentAwaitsReceipt(status)) return "未付款";
  }
  if ((bundle.payment?.status === "PAID_PENDING" || bundle.payment?.status === "PAID")
    && !portalCasePipelineOpen(bundle)
    && (!application || application.status === "DRAFT")) {
    return "已付款";
  }
  if (certificateIssued(application)) return "已核證";
  const progress = applicantCaseProgressLabel(application);
  if (progress) return progress;
  return FULL_STATUS[step] ?? SHORT_STATUS[step] ?? "確認中";
}

function shortStatusLabel(bundle: PortalCaseBundle, step: number): string {
  if (bundle.application?.status === "NEED_SUPPLEMENT") return "未補件";
  if (bundle.application?.status === "SUPPLEMENT_REVIEW") return "等待補件審核";
  if (bundle.application?.status === "REJECTED" || bundle.payment?.status === "VOID") return "未成立";
  if (bundle.application?.renewalOutcome === "COMPLETED") return "已完成續約";
  if (bundle.application?.renewalOutcome === "DECLINED") return "未完成續約";
  if (bundle.application?.renewalOutcome === "IN_PROGRESS") return "待續約（續約進行中）";
  if (step === 0) {
    const status = bundle.payment?.status;
    if (status && paymentAwaitsReceipt(status)) return "未付款";
  }
  if ((bundle.payment?.status === "PAID_PENDING" || bundle.payment?.status === "PAID")
    && !portalCasePipelineOpen(bundle)
    && (!bundle.application || bundle.application.status === "DRAFT")) {
    return "已付款";
  }
  const progress = applicantCaseProgressLabel(bundle.application);
  if (progress) return progress;
  return SHORT_STATUS[step] ?? "確認中";
}

/** 驗證歷程沿用既有案件動作；未指定唯一快捷，可能同時出現多個。 */
export function portalHistoryShortcuts(bundle: PortalCaseBundle, origin: string): PortalCaseShortcut[] {
  const { payment, contract, application } = bundle;
  const step = portalCaseStageIndex(bundle);
  const needsSupplement = application?.status === "NEED_SUPPLEMENT";
  const paid = payment?.status === "PAID";
  const pipelineReady = Boolean(
    paid && (payment?.pipelineUnlocked === true || paymentPipelineUnlocked(
      paymentPipelineUnlockInput(payment ?? {}, contract?.status ?? payment?.contractStatus ?? null, application?.status ?? null),
    )),
  );
  const unpaid = Boolean(payment && paymentAwaitsReceipt(payment.status));
  const scope = caseScopeQuery(bundle);
  const unpaidHref = withReturnTo(payment ? `/portal/payments/unpaid?paymentId=${encodeURIComponent(payment.id)}` : "/portal/payments/unpaid", origin);
  const applyHref = withReturnTo(application
    ? `/portal/applications/${application.id}/edit`
    : `/portal/applications/new${payment ? `?paymentId=${encodeURIComponent(payment.id)}` : ""}`, origin);
  const noticeHref = withReturnTo(`/portal/training/notice${scope}`, origin);
  const learningParams = new URLSearchParams();
  if (payment?.id) learningParams.set("paymentId", payment.id);
  if (application?.id) learningParams.set("applicationId", application.id);
  const learningQuery = learningParams.toString();
  const quizHref = withReturnTo(`/portal/work/learning${learningQuery ? `?${learningQuery}` : ""}`, origin);
  const shortcuts: PortalCaseShortcut[] = [];
  if (unpaid) shortcuts.push({ label: payment?.status === "RECEIPT_RETURNED" ? "重新上傳" : "立即繳費", to: unpaidHref, purpose: "act" });
  if (pipelineReady && (!application || application.status === "DRAFT")) shortcuts.push({ label: "提交申請", to: applyHref, purpose: "act" });
  if (pipelineReady && contract?.status === "ISSUED") shortcuts.push({ label: "立即簽約", to: withReturnTo(`/portal/contracts/${contract.id}`, origin), purpose: "act" });
  if (pipelineReady) shortcuts.push({ label: "驗證須知", to: noticeHref, purpose: "notice" });
  if (needsSupplement && application) shortcuts.push({ label: "立即補件", to: withReturnTo(`/portal/applications/${application.id}/edit`, origin), purpose: "act" });
  if (application?.status === "SECOND_REVIEW" || application?.status === "FINAL_REVIEW") shortcuts.push({ label: "查詢通知", to: withReturnTo(`/portal/work/second-review?applicationId=${encodeURIComponent(application.id)}`, origin), purpose: "view" });
  if (application?.status === "APPROVED") {
    shortcuts.push({ label: "查詢結果", to: withReturnTo(`/portal/work/review-result?applicationId=${encodeURIComponent(application.id)}`, origin), purpose: "view" });
  }
  if (application?.status === "APPROVED" && application.certificateIssued !== true) {
    shortcuts.push({ label: "參加測驗", to: quizHref, purpose: "act" });
  }
  if (application?.renewalOutcome === "NONE" && step === 5) {
    shortcuts.push({ label: "回復意願", to: `/portal/renewals${application ? `?applicationId=${encodeURIComponent(application.id)}` : ""}`, purpose: "act" });
  }
  if (application?.status === "REJECTED" || payment?.status === "VOID") {
    const params = new URLSearchParams();
    if (payment?.id) params.set("voidPaymentId", payment.id);
    if (application?.id) params.set("voidApplicationId", application.id);
    const query = params.toString();
    shortcuts.push({ label: "重選方案", to: withReturnTo(`/portal/payments${query ? `?${query}` : ""}`, origin), purpose: "act" });
  }
  return shortcuts;
}

/** 操作頁先沿用案件表现有動作；正式快捷名稱由呼叫端覆寫。 */
export function portalDeskShortcuts(row: DeskRow, origin: string): PortalCaseShortcut[] {
  const actions = row.actions?.length
    ? row.actions
    : (row.actionHref && row.actionLabel ? [{ href: row.actionHref, label: row.actionLabel }] : []);
  return actions
    .filter((action) => action.href && action.label)
    .map((action) => ({ label: action.label, to: withReturnTo(action.href, origin) }));
}

export function passedPeopleForPortalCase(
  invites: Array<{
    id: string;
    passed: boolean;
    paymentId?: string | null;
    applicationId?: string | null;
    rosterMemberId?: string | null;
    recipientEmail: string;
    nameZh: string;
    nameEn: string;
    submittedAt: string | null;
  }>,
  bundle: PortalCaseBundle,
): PortalCasePassedPerson[] {
  return invites.filter((row) => row.passed && (
    (bundle.payment?.id && row.paymentId === bundle.payment.id)
    || (bundle.application?.id && row.applicationId === bundle.application.id)
  )).map((row) => {
    const roster = bundle.payment?.applicantSnapshot?.examRoster ?? [];
    const rosterName = (row.rosterMemberId ? roster.find((member) => member.id === row.rosterMemberId)?.name : undefined)
      ?? (!roster.some((member) => member.id) ? roster.find((member) => member.email.toLowerCase() === row.recipientEmail.toLowerCase())?.name : undefined);
    return {
      id: row.id,
      nameZh: rosterName || row.nameZh,
      nameEn: row.nameEn,
      submittedAt: row.submittedAt,
    };
  });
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
  if (disabled || (!onClick && !to)) {
    return (
      <button type="button" className={className} disabled aria-disabled="true">
        {children}
      </button>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick}>
        {children}
      </button>
    );
  }
  return (
    <Link className={className} to={to!}>
      {children}
    </Link>
  );
}

export function PortalCaseCard({
  bundle,
  org,
  basicPassed,
  passedPeople,
  passedPeopleFailed = false,
  origin,
  open,
  onToggle,
  busyKey,
  shortcuts,
  actions,
  variant = "history",
  work,
  applicationRefreshing = false,
}: PortalCaseCardProps) {
  const { payment, contract, application } = bundle;
  const applicationUnknown = applicationRefreshing && (!application || application.status === "DRAFT");
  const submittedLabel = applicationUnknown ? "載入中…" : (application?.submittedAt ? dashDate(application.submittedAt) : "尚未送件");
  const submittedSlash = applicationUnknown ? "載入中…" : (application?.submittedAt ? slashDate(application.submittedAt) : "尚未送件");
  const step = portalCaseStageIndex(bundle);
  const headline = statusHeadline(bundle, step);
  const caseStatus = journeyExpandedCaseStatus(application, headline);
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
  const orgName = org?.organizationName || payment?.organizationName || application?.organizationName || "進行中案件";
  const caseNo = resolvePortalCaseNo(bundle);
  const scope = caseScopeQuery(bundle);
  const paid = payment?.status === "PAID";
  const unpaid = Boolean(payment && paymentAwaitsReceipt(payment.status));
  const quoted = payment?.status === "QUOTED";
  const signed = contract?.status === "SIGNED" || contract?.status === "RENEWED";
  const pendingSeal = contract?.status === "PENDING_SEAL";
  const hasContract = Boolean(contract);
  const pipelineReady = Boolean(
    paid && (payment?.pipelineUnlocked === true || paymentPipelineUnlocked(
      paymentPipelineUnlockInput(payment ?? {}, contract?.status ?? payment?.contractStatus ?? null, application?.status ?? null),
    )),
  );
  const canStartOrEditApp = pipelineReady;
  const auditPassed = application?.status === "APPROVED";
  const siteResultPublic = Boolean(application && siteResultPublishedToApplicant(application.status));
  const certified = certificateIssued(application);
  const contractSealed = contract?.status === "SIGNED" || contract?.status === "RENEWED";
  const contractUntil = contractSealed ? (application?.contractExpiresOn || contract?.expiresOn || null) : null;
  const contractStart = contractSealed ? (application?.contractStartsOn || null) : null;
  const contractValidity = contractStart && contractUntil
    ? certificationValidity({ issuedOnDate: contractStart, validUntilDate: contractUntil, startsOnDate: contractStart })
    : null;
  const contractRange = contractStart && contractUntil
    ? `${dashDate(contractStart)} ～ ${dashDate(contractUntil)}${contractValidity && !contractValidity.isCurrent ? `（${contractValidity.label}）` : ""}`
    : contractUntil
      ? dashDate(contractUntil)
      : "—";
  const bannerValidity = certificateValiditySummary(application);

  const appHref = withReturnTo(application
    ? (application.status === "DRAFT" || application.status === "NEED_SUPPLEMENT"
      ? `/portal/applications/${application.id}/edit`
      : `/portal/applications/${application.id}`)
    : `/portal/applications/new${payment ? `?paymentId=${encodeURIComponent(payment.id)}` : ""}`, origin);

  const contractHref = hasContract ? withReturnTo(`/portal/contracts/${contract!.id}`, origin) : undefined;
  const unpaidHref = withReturnTo(payment ? `/portal/payments/unpaid?paymentId=${encodeURIComponent(payment.id)}` : "/portal/payments/unpaid", origin);
  const noticeHref = withReturnTo(`/portal/training/notice${scope}`, origin);
  const learningParams = new URLSearchParams();
  if (payment?.id) learningParams.set("paymentId", payment.id);
  if (application?.id) learningParams.set("applicationId", application.id);
  const learningQuery = learningParams.toString();
  const quizHref = withReturnTo(`/portal/work/learning${learningQuery ? `?${learningQuery}` : ""}`, origin);
  const feeAmountText = !payment
    ? "尚未選方案"
    : quoted
      ? "等候管理員報價"
      : payment.amount === 0
        ? "免費"
        : formatTwd(payment.amount);
  const feeStatusText = !payment
    ? "—"
    : quoted
      ? "未核案件"
      : (paymentStatusLabels[payment.status]?.label ?? payment.status);

  return (
    <article className="co-outer" data-case-key={bundle.key} data-case-no={caseNo}>
      <div className="co-banner">
        <div className="co-banner-top">
          <div className="co-brand">
            <span className="co-shield">✓</span>
            <span className="co-store">{orgName}</span>
          </div>
          <div className="co-actions">
            {identityKind === "group" ? <span className="co-pill">{identityLabel}</span> : null}
            <div className="co-quick">
              {shortcuts.map((item) => (
                <Link key={`${item.label}-${item.to}`} className={`co-quick-btn${item.purpose === "view" ? " is-view" : item.purpose === "notice" ? " is-notice" : " is-act"}`} to={item.to}>{item.label}</Link>
              ))}
            </div>
          </div>
        </div>
        <div className="co-summary">
          <div className="co-cell">
            <div className="co-sum-val">{categoryShort}</div>
            <div className="co-sum-lbl">驗證類別</div>
          </div>
          <div className="co-cell">
            <div className="co-sum-val">{submittedSlash}</div>
            <div className="co-sum-lbl">申請日期</div>
          </div>
          <div className="co-cell">
            <div className="co-sum-val is-date">{bannerValidity}</div>
            <div className="co-sum-lbl">證書效期</div>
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
          {variant === "history" ? (
          <button type="button" className="co-toggle co-toggle-inline" aria-expanded={open} onClick={onToggle}>
            <span>{open ? "收合" : "展開"}</span>
            <span>{open ? "▲" : "▼"}</span>
          </button>
          ) : null}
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
          <span className="co-value">{submittedLabel}</span>
        </div>
        <div className="co-row">
          <span className="co-label">合約效期</span>
          <span className="co-value">{contractUntil ? contractRange : "確認用印後起算"}</span>
        </div>

        <div className="co-status">
          <div className="co-status-hdr">
            <span className="co-label">案件狀態</span>
            <span className={`co-status-text${needsSupplement ? " is-warn" : ""}`}>{caseStatus}</span>
          </div>
          {(() => {
            const labels = journeyHistoryCapsuleLabels(application?.renewalOutcome);
            const historyDone = journeyHistoryCapsuleDone({
              stageIndex: step,
              status: application?.status,
              learningReportedAt: application?.learningReportedAt,
              certificateIssued: application?.certificateIssued,
              renewalOutcome: application?.renewalOutcome,
            });
            return (
          <div className={`co-capsules${labels.length > 6 ? " is-seven" : ""} is-eight`} aria-label="案件階段">
            {labels.map((label, index) => {
              const done = Boolean(historyDone[index]);
              const declined = application?.renewalOutcome === "DECLINED" && index === labels.length - 1 && labels.length > 6;
              const warnIndex = Math.min(step, 3);
              return (
                <div key={`${bundle.key}-${label}`} className={`co-cap s${index}${done ? " is-done" : ""}${declined ? " is-declined" : ""}${needsSupplement && index === warnIndex ? " is-warn" : ""}`}>
                  {done ? `✓${label}` : label}
                </div>
              );
            })}
          </div>
            );
          })()}
          {needsSupplement ? (
            <div className="co-hint">承辦已要求補件：請到申請表修正後重新送件。</div>
          ) : null}
        </div>

        {variant === "operation" ? (
          <div className="co-work">{work}</div>
        ) : (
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
                <span className="co-label">申請方案</span>
                <span className="co-value">{payment?.planName ?? "尚未選方案"}</span>
              </div>
              <div className="co-row">
                <span className="co-label">總費用</span>
                <span className="co-value">{feeAmountText}</span>
              </div>
              <div className="co-row">
                <span className="co-label">付款狀態</span>
                <span className="co-value">{feeStatusText}</span>
              </div>
              {unpaid ? (
                <div className="co-btns">
                  <MiniBtn to={unpaidHref} primary>{payment?.status === "RECEIPT_RETURNED" ? "重新上傳" : "立即繳費"}</MiniBtn>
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
                      : hasContract
                        ? (pipelineReady ? "待簽約" : "通知成功發送後開放")
                        : paid && !pipelineReady && contractOpensApplicantPipeline(payment?.contractStatus)
                          ? "通知成功發送後開放"
                          : paid
                            ? "等候空白約"
                            : "通知成功發送後開放"}
                </span>
              </div>
              <div className="co-btns">
                {pipelineReady && hasContract && !signed ? (
                  <MiniBtn to={contractHref} primary={!pendingSeal}>
                    {pendingSeal ? "查看合約" : "立即簽約"}
                  </MiniBtn>
                ) : null}
                {pipelineReady && contract ? (
                  <MiniBtn
                    disabled={busyKey === `contract-preview-${contract.id}`}
                    onClick={() => actions.onPreviewContract(contract.id, contract.contractNo)}
                  >
                    {busyKey === `contract-preview-${contract.id}` ? "開啟中…" : "預覽"}
                  </MiniBtn>
                ) : null}
                {pipelineReady && contract ? (
                  <MiniBtn
                    primary
                    disabled={busyKey === `contract-dl-${contract.id}`}
                    onClick={() => actions.onDownloadContract(contract.id, contract.contractNo)}
                  >
                    {busyKey === `contract-dl-${contract.id}` ? "下載中…" : "下載"}
                  </MiniBtn>
                ) : null}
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
                <span className="co-value">{submittedLabel}</span>
              </div>
              <div className="co-row">
                <span className="co-label">目前進度</span>
                <span className={`co-value${needsSupplement ? " is-warn" : ""}`}>
                  {needsSupplement
                    ? (initialSupplement || siteSupplement ? "需補件，請修正後重送" : "需補件")
                    : applicationUnknown
                      ? "載入中…"
                      : application
                      ? (application.status === "DRAFT" ? "草稿" : (applicantCaseProgressLabel(application) ?? applicationStatusLabels[application.status]?.label ?? "審查中"))
                      : "尚未送件"}
                </span>
              </div>
              {application?.updatedAt ? (
                <div className="co-row">
                  <span className="co-label">案件更新時間</span>
                  <span className="co-value">{formatTaipei(application.updatedAt)}</span>
                </div>
              ) : null}
              <div className="co-btns">
                {needsSupplement && application ? (
                  <MiniBtn to={appHref} primary>立即補件</MiniBtn>
                ) : !applicationUnknown && pipelineReady && (!application || application.status === "DRAFT") ? (
                  <MiniBtn to={appHref} primary={!application}>
                    {application ? "編輯" : "填寫申請"}
                  </MiniBtn>
                ) : null}
                {application && (application.status !== "DRAFT" || pipelineReady) ? (
                  <MiniBtn
                    disabled={busyKey === `app-preview-${application.id}`}
                    onClick={() => actions.onPreviewApplication(application.id)}
                  >
                    {busyKey === `app-preview-${application.id}` ? "開啟中…" : "預覽"}
                  </MiniBtn>
                ) : null}
                {application && application.status !== "DRAFT" ? (
                  <MiniBtn
                    primary
                    disabled={busyKey === `app-dl-${application.id}`}
                    onClick={() => actions.onDownloadApplication(application.id)}
                  >
                    {busyKey === `app-dl-${application.id}` ? "下載中…" : "下載"}
                  </MiniBtn>
                ) : null}
              </div>
            </div>

            <div className="co-sub">
              <div className="co-sub-hdr">
                <span className="co-sub-title">現場查核</span>
                {siteSupplement ? <span className="co-tag is-warn">退回補件</span> : null}
              </div>
              <div className="co-row">
                <span className="co-label">預約查核日期</span>
                <span className="co-value">
                  {application?.siteReviewScheduledAt
                    ? formatSiteReviewSchedule(application.siteReviewScheduledAt)
                    : application && (application.status === "SECOND_REVIEW" || application.status === "FINAL_REVIEW" || step >= 3)
                      ? "尚未排程"
                      : "—"}
                </span>
              </div>
              <div className="co-row">
                <span className="co-label">查核結果</span>
                <span className={`co-value${siteSupplement || auditPassed ? "" : " co-muted"}`}>
                  {auditPassed
                    ? "複審通過"
                    : siteSupplement
                      ? "現場查核未通過，請依說明補件"
                      : application?.status === "SECOND_REVIEW"
                        ? (application.siteReviewScheduledAt ? "查核中" : "尚未核定")
                        : "尚未核定"}
                </span>
              </div>
              {auditPassed && application?.updatedAt ? (
                <div className="co-row">
                  <span className="co-label">案件更新時間</span>
                  <span className="co-value">{formatTaipei(application.updatedAt)}</span>
                </div>
              ) : null}
              <div className="co-btns">
                {siteResultPublic && application ? (
                  <MiniBtn
                    disabled={busyKey === `site-preview-${application.id}`}
                    onClick={() => actions.onPreviewSiteReview(application.id)}
                  >
                    {busyKey === `site-preview-${application.id}` ? "開啟中…" : "查看結果"}
                  </MiniBtn>
                ) : null}
                {siteSupplement && application ? (
                  <MiniBtn to={`/portal/applications/${application.id}/edit`} primary>前往補件</MiniBtn>
                ) : null}
                {application && auditPassed ? (
                  <MiniBtn
                    primary
                    disabled={busyKey === `site-dl-${application.id}`}
                    onClick={() => actions.onDownloadSiteReview(application.id)}
                  >
                    {busyKey === `site-dl-${application.id}` ? "下載中…" : "下載"}
                  </MiniBtn>
                ) : null}
              </div>
            </div>
          </div>

          <div className="co-pair">
            <div className="co-sub">
              <div className="co-sub-hdr">
                <span className="co-sub-title">教育訓練（通過測驗人員）</span>
              </div>
              <div className="co-row">
                <span className="co-label">驗證須知</span>
                <span className={`co-value${basicPassed ? "" : " co-muted"}`}>
                  {basicPassed == null ? "—" : basicPassed ? "已通過" : "未通過"}
                </span>
              </div>
              {passedPeopleFailed ? (
                <p className="co-muted">無法載入通過測驗人員</p>
              ) : passedPeople == null ? (
                <p className="co-muted">—</p>
              ) : passedPeople.length === 0 ? (
                <p className="co-muted">尚無通過測驗人員</p>
              ) : (
                passedPeople.map((person) => (
                  <div className="co-row" key={person.id}>
                    <span className="co-label">{person.nameZh || person.nameEn || "通過人員"}</span>
                    <span className="co-value">{person.submittedAt ? dashDate(person.submittedAt) : "—"}</span>
                  </div>
                ))
              )}
              <div className="co-row">
                <span className="co-label">已通過人數</span>
                <span className="co-value">{passedPeopleFailed || passedPeople == null ? "—" : `${passedPeople.length} 人`}</span>
              </div>
              <div className="co-btns">
                {pipelineReady ? <MiniBtn to={noticeHref}>驗證須知</MiniBtn> : null}
                {application?.status === "APPROVED" && application.certificateIssued !== true ? (
                  <MiniBtn to={quizHref} primary>參加測驗</MiniBtn>
                ) : null}
                {application?.status === "APPROVED" && application.certificateIssued !== true && !application.learningReportedAt ? (
                  <button
                    type="button"
                    className={`co-btn ${application.learningComplete === true && busyKey !== `learn-${application.id}` ? "is-primary" : "is-disabled"}`}
                    aria-disabled={busyKey === `learn-${application.id}` || application.learningComplete !== true}
                    onClick={() => {
                      if (busyKey === `learn-${application.id}` || application.learningComplete !== true) return;
                      actions.onReportLearning(application.id, application.version);
                    }}
                  >
                    回報完成
                  </button>
                ) : null}
                {application?.learningReportedAt ? <span className="co-muted">已回報學習完成</span> : null}
                {application?.status === "APPROVED" && application.learningComplete !== true ? (
                  <p className="co-muted">{(application.learningBlockers ?? []).filter((item) => item !== "尚未回報學習完成" && item !== "本案合約尚未核定用印").join("；") || "尚有未完成項目"}</p>
                ) : null}
              </div>
            </div>

            <div className="co-sub">
              <div className="co-sub-hdr">
                <span className="co-sub-title">證書資訊</span>
              </div>
              <div className="co-row">
                <span className="co-label">是否通過</span>
                <span className="co-value">{certificatePassLabel(application)}</span>
              </div>
              <div className="co-row">
                <span className="co-label">通過時間</span>
                <span className="co-value">{certified && application?.officialPassedAt ? slashDate(application.officialPassedAt) : "—"}</span>
              </div>
              <div className="co-row">
                <span className="co-label">到期時間</span>
                <span className="co-value">{application?.validUntilDate ? slashDate(application.validUntilDate) : "—"}</span>
              </div>
              {certified && application?.renewalOutcome === "NONE" && step === 5 ? (
                <div className="co-btns">
                  <MiniBtn to="/portal/renewals" renew>前往續約</MiniBtn>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        )}

        {variant === "history" ? (
        <div className="co-toggle-box">
          <button type="button" className="co-toggle" aria-expanded={open} onClick={onToggle}>
            <span>{open ? "收合" : "展開"}</span>
            <span>{open ? "▲" : "▼"}</span>
          </button>
        </div>
        ) : null}
      </div>
    </article>
  );
}

export function usePortalCaseDocuments() {
  const services = useServices();
  const queryClient = useQueryClient();
  const copy = useCaseInfoCopy();
  const [pdfPreview, setPdfPreview] = useState<PdfPreview | null>(null);
  const [htmlPreview, setHtmlPreview] = useState<HtmlPreview | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docNotice, setDocNotice] = useState<string | null>(null);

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

  const actions: PortalCaseCardActions = {
    onPreviewApplication: (applicationId) => {
      void (async () => {
        const detail = await withBusy(`app-preview-${applicationId}`, () => services.application(applicationId));
        if (!detail) return;
        setHtmlPreview({ kind: "application", title: `申請表 ${detail.applicationNo}`, detail });
      })();
    },
    onDownloadApplication: (applicationId) => {
      void (async () => {
        const file = await withBusy(`app-dl-${applicationId}`, () => services.applicationDocument(applicationId, "application"));
        if (!file) return;
        triggerBlobDownload(file.blob, file.name || "application.pdf");
      })();
    },
    onPreviewSiteReview: (applicationId) => {
      void (async () => {
        const detail = await withBusy(`site-preview-${applicationId}`, () => services.application(applicationId));
        if (!detail) return;
        setHtmlPreview({ kind: "site-review", title: `查核結果 ${detail.applicationNo}`, detail });
      })();
    },
    onDownloadSiteReview: (applicationId) => {
      void (async () => {
        const file = await withBusy(`site-dl-${applicationId}`, () => services.applicationDocument(applicationId, "site-review"));
        if (!file) return;
        triggerBlobDownload(file.blob, file.name || "site-review.pdf");
      })();
    },
    onPreviewContract: (contractId, label) => {
      void (async () => {
        const file = await withBusy(`contract-preview-${contractId}`, () => services.contractDocument(contractId));
        if (!file) return;
        await showPdf(`合約 ${label}`, file, `${label || "contract"}.pdf`);
      })();
    },
    onDownloadContract: (contractId, label) => {
      void (async () => {
        const file = await withBusy(`contract-dl-${contractId}`, () => services.contractDocument(contractId));
        if (!file) return;
        triggerBlobDownload(file.blob, file.name || `${label || "contract"}.pdf`);
      })();
    },
    onReportLearning: (applicationId, version) => {
      void (async () => {
        const saved = await withBusy(`learn-${applicationId}`, () => services.reportLearning(applicationId, version, crypto.randomUUID()));
        if (!saved) return;
        setDocError(null);
        setDocNotice("本案已回報完成");
        await invalidateWorkspaceDesk(queryClient);
      })();
    },
    onDownloadCertificate: (applicationId) => {
      void (async () => {
        const file = await withBusy(`cert-dl-${applicationId}`, () => services.certificationDocument(applicationId));
        if (!file) return;
        triggerBlobDownload(file.blob, file.name || "certificate.pdf");
      })();
    },
  };

  const layer = (
    <>
      {docError ? <ErrorText message={docError} /> : null}
      {docNotice ? <p className="text-sm">{docNotice}</p> : null}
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
            ) : siteResultPublishedToApplicant(htmlPreview.detail.status) ? (
              <PortalReviewResultPanel applicationId={htmlPreview.detail.id} />
            ) : (
              <p className="text-sm whitespace-pre-wrap">{copy.text("reviewResult.unpublished")}</p>
            )}
          </div>
        </Modal>
      ) : null}
    </>
  );

  return { busyKey, actions, layer };
}
