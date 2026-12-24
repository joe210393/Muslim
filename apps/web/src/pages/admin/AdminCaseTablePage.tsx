import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
  adminApplicationStatusLabel,
  certificationValidity,
  adminContractStatusLabel,
  contractStatusLabels,
  formatSiteReviewSchedule,
  formatTwd,
  normalizeCategoryStaffMap,
  accountingQueueActionLabel,
  adminAccountingHoldsCurrentStage,
  paymentAwaitsReceipt,
  paymentStaysInAccountingQueue,
  paymentDeskTabLabels,
  paymentStatusLabels,
  verificationSubtypeLabel,
  type ApplicationListItem,
  type OrganizationProfile,
  type PaymentItem,
  type VerificationCategoryCode,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { currentReturnTo, safeReturnTo, withReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { officerReviewActionLabel } from "../../lib/desk-rows";
import type { NavFromState } from "../../components/shell/Shell";
import { AdminPageHeader, Empty, ErrorText } from "../../components/ui";
import { resolveBoundApplicationForPayment } from "../../lib/desk-counts";
import { businessStage, type StageContext } from "../../lib/desk-rows";
import { loadAllApplications } from "../../lib/load-applications";
import { formatTaipeiDate } from "../../lib/format";
import { ClientError, type ContractItem } from "../../services/types";
import "../../styles/case-overview.css";

const ADMIN_STAGE_CTX: StageContext = { basicPassed: null, requireBasic: true };

type CaseBundle = {
  payment: PaymentItem | null;
  application: ApplicationListItem | null;
  contract: ContractItem | null;
};

type ActionLink = { label: string; to: string; primary?: boolean };

function findCase(input: {
  caseId: string;
  payments: PaymentItem[];
  applications: ApplicationListItem[];
  contracts: ContractItem[];
}): CaseBundle | null {
  const payment = input.payments.find((item) => item.id === input.caseId || item.caseNo === input.caseId) ?? null;
  const application = input.applications.find((item) => item.id === input.caseId || item.applicationNo === input.caseId) ?? null;
  if (payment) {
    const contract = input.contracts.find((item) => item.paymentId === payment.id && item.status !== "VOID") ?? null;
    const linked = resolveBoundApplicationForPayment(payment, payment.organizationId, input.contracts, input.applications, input.payments);
    return { payment, application: linked ?? application, contract };
  }
  if (application) {
    const contract = input.contracts.find((item) => item.applicationId === application.id && item.status !== "VOID") ?? null;
    const linkedPayment = (contract?.paymentId ? input.payments.find((item) => item.id === contract.paymentId) : null)
      ?? input.payments.find((item) => item.linkedApplicationId === application.id)
      ?? null;
    return { payment: linkedPayment, application, contract };
  }
  const contract = input.contracts.find((item) => item.id === input.caseId || item.contractNo === input.caseId) ?? null;
  if (!contract) return null;
  const linkedPayment = contract.paymentId ? input.payments.find((item) => item.id === contract.paymentId) ?? null : null;
  const linkedApp = contract.applicationId ? input.applications.find((item) => item.id === contract.applicationId) ?? null : null;
  return { payment: linkedPayment, application: linkedApp, contract };
}

function dashDate(value: string | null | undefined) {
  return formatTaipeiDate(value);
}

function paymentLabel(payment: PaymentItem | null) {
  if (!payment) return "尚無付款單";
  if (payment.status === "QUOTED") return paymentDeskTabLabels.QUOTED;
  if (payment.status === "PAID_PENDING") return paymentDeskTabLabels.PAID_PENDING;
  return paymentStatusLabels[payment.status]?.label ?? "—";
}

function contractLabel(contract: ContractItem | null) {
  if (!contract) return "尚未備妥";
  return adminContractStatusLabel(contract.status);
}

function applicationLabel(application: ApplicationListItem | null) {
  if (!application) return "尚未送件";
  return adminApplicationStatusLabel(application.status).label;
}

function categoryLabel(payment: PaymentItem | null, application: ApplicationListItem | null) {
  return verificationSubtypeLabel({
    categoryCode: application?.categoryCode ?? payment?.applicantSnapshot?.categoryCode,
    categoryName: application?.categoryName,
    wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? application?.wizardCardId,
    planSummaryLabel: payment?.applicantSnapshot?.planSummaryLabel,
    planName: payment?.planName,
    verificationChecks: payment?.applicantSnapshot?.verificationChecks,
  });
}

function certificateIssued(application: ApplicationListItem | null) {
  return Boolean(application?.certificateNo || application?.certificateIssued);
}

function DeskLink({
  to,
  backTo,
  primary,
  children,
}: {
  to: string;
  backTo: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      className={`co-btn${primary ? " is-primary" : ""}`}
      to={withReturnTo(to, backTo)}
      state={{ navFrom: backTo } satisfies NavFromState}
    >
      {children}
    </Link>
  );
}

function DeskRow({ label, value, warn }: { label: string; value: ReactNode; warn?: boolean }) {
  return (
    <div className="co-row">
      <span className="co-label">{label}</span>
      <span className={`co-value${warn ? " is-warn" : ""}`}>{value}</span>
    </div>
  );
}

function ActionRow({ items, backTo }: { items: ActionLink[]; backTo: string }) {
  if (items.length === 0) return null;
  return (
    <div className="co-btns">
      {items.map((item) => (
        <DeskLink key={`${item.label}-${item.to}`} to={item.to} backTo={backTo} primary={item.primary}>
          {item.label}
        </DeskLink>
      ))}
    </div>
  );
}

function accountingHref(paymentId: string) {
  return `/admin/payments/accounting?paymentId=${encodeURIComponent(paymentId)}`;
}

function unpaidHref(paymentId: string) {
  return `/admin/payments/unpaid?paymentId=${encodeURIComponent(paymentId)}`;
}

function quotedHref(paymentId: string) {
  return `/admin/payments/quoted?quotePaymentId=${encodeURIComponent(paymentId)}`;
}

function buildQuickActions(bundle: CaseBundle, viewer?: { role?: string | null; id?: string | null; canReconcile?: boolean }): ActionLink[] {
  const { payment, application, contract } = bundle;
  const paid = payment?.status === "PAID";
  const issued = contract?.status === "ISSUED";
  const pendingSeal = contract?.status === "PENDING_SEAL";
  const hasCertificate = certificateIssued(application);
  const actions: ActionLink[] = [];

  if (payment?.status === "QUOTED") {
    actions.push({ label: "查看申請並報價", to: quotedHref(payment.id) });
  }
  if (payment && paymentAwaitsReceipt(payment.status)) {
    actions.push({ label: "展延期限／未成立", to: unpaidHref(payment.id) });
  }
  const heldByAccounting = Boolean(payment && adminAccountingHoldsCurrentStage({
    paymentStatus: payment.status,
    contractStatus: contract?.status ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
    applicationStatus: application?.status ?? null,
  }));
  if (payment && application?.status !== "REJECTED" && viewer?.canReconcile && paymentStaysInAccountingQueue({
    paymentStatus: payment.status,
    contractStatus: contract?.status ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
  })) {
    actions.push({
      label: accountingQueueActionLabel({
        paymentStatus: payment.status,
        contractStatus: contract?.status ?? payment.contractStatus ?? null,
        noticeStatus: payment.noticeStatus ?? null,
        noticeRequired: payment.noticeRequired === true,
      }),
      to: accountingHref(payment.id),
    });
  }
  if (heldByAccounting) return actions;
  if (paid && (!application || application.status === "DRAFT")) {
    actions.push({
      label: "查看申請進度",
      to: application ? `/admin/applications/${application.id}` : (payment ? `/admin/cases/${payment.id}` : "/admin/work/unapplied"),
    });
  }
  if (issued && contract) {
    actions.push({ label: "查看合約", to: `/admin/contracts/issued/${contract.id}` });
  }
  if (pendingSeal && contract) {
    actions.push({ label: "審核合約", to: `/admin/contracts/issued/${contract.id}` });
  }
  if (application && (application.status === "SUBMITTED" || application.status === "INITIAL_REVIEW")) {
    actions.push({
      label: officerReviewActionLabel({
        role: viewer?.role,
        userId: viewer?.id,
        assignedToId: application.assignedToId,
        defaultLabel: "審查申請",
      }),
      to: `/admin/applications/${application.id}`,
    });
  }
  if (application?.status === "SUPPLEMENT_REVIEW") {
    actions.push({
      label: officerReviewActionLabel({
        role: viewer?.role,
        userId: viewer?.id,
        assignedToId: application.assignedToId,
        defaultLabel: "審核補件",
      }),
      to: `/admin/applications/${application.id}`,
    });
  }
  if (application?.status === "NEED_SUPPLEMENT") {
    actions.push({
      label: "查看案件",
      to: `/admin/applications/${application.id}`,
    });
  }
  if (application?.status === "SECOND_REVIEW") {
    actions.push({ label: "安排查核", to: `/admin/applications/${application.id}` });
  }
  if (application?.status === "FINAL_REVIEW") {
    actions.push({ label: "審核查核結果", to: `/admin/applications/${application.id}` });
  }
  if (application?.status === "APPROVED" && !hasCertificate && application.learningReportedAt && application.learningComplete === true) {
    actions.push({ label: "核發證書", to: `/admin/certificates/${application.id}` });
  }
  if (hasCertificate && application) {
    actions.push({ label: "查看證書", to: `/admin/certificates/${application.id}` });
  }
  return actions;
}

function profileStaff(profile: OrganizationProfile | undefined, categoryCode: string | null) {
  if (!profile || !categoryCode) return null;
  const map = normalizeCategoryStaffMap(profile.organization.categoryStaff);
  return map[categoryCode] ?? null;
}

export function AdminCaseTablePage() {
  const { caseId = "" } = useParams();
  const location = useLocation();
  const [caseParams] = useSearchParams();
  const services = useServices();
  const session = useSession();
  const origin = currentReturnTo(location.pathname, location.search);
  const listReturnTo = safeReturnTo(caseParams.get("returnTo"), "/admin/cases");
  const backTo = origin;
  const [open, setOpen] = useState(true);

  const paymentsQuery = useQuery({ queryKey: ["payment-desk", session.user?.id], queryFn: () => services.paymentDesk(), refetchOnMount: "always" });
  const contractsQuery = useQuery({ queryKey: ["admin-contracts", "all", session.user?.id], queryFn: () => services.adminContracts(), refetchOnMount: "always" });
  const applicationsQuery = useQuery({
    queryKey: ["workspace-apps", "admin", "case-table", session.user?.id],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    refetchOnMount: "always",
  });
  const operationQuery = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });

  const payments = [
    ...(paymentsQuery.data?.awaitingQuote ?? []),
    ...(paymentsQuery.data?.awaitingPayment ?? []),
    ...(paymentsQuery.data?.awaitingReconciliation ?? []),
    ...(paymentsQuery.data?.recentVoid ?? []),
    ...(paymentsQuery.data?.payments ?? []),
  ];
  const uniquePayments = [...new Map(payments.map((item) => [item.id, item])).values()];
  const found = findCase({
    caseId,
    payments: uniquePayments,
    applications: applicationsQuery.data ?? [],
    contracts: contractsQuery.data ?? [],
  });
  const organizationId = found?.payment?.organizationId ?? found?.application?.organizationId ?? found?.contract?.organizationId ?? null;
  const profile = useQuery({
    queryKey: ["organization-profile", organizationId],
    queryFn: () => services.organizationProfile({ organizationId: organizationId! }),
    enabled: Boolean(organizationId),
  });

  const loading = paymentsQuery.isLoading || contractsQuery.isLoading || applicationsQuery.isLoading;
  if (loading) return <p>載入中…</p>;
  if (paymentsQuery.error || contractsQuery.error || applicationsQuery.error) {
    return <ErrorText message="無法載入案件表" />;
  }
  if (!found) {
    return <Empty title="找不到這個案件" body="請從案件總覽點案件編號進入。" />;
  }

  const { payment, application, contract } = found;
  const org = profile.data?.organization;
  const snapshot = payment?.applicantSnapshot ?? null;
  const caseNo = application?.applicationNo ?? payment?.caseNo ?? "—";
  const paid = payment?.status === "PAID";
  const signed = contract?.status === "SIGNED" || contract?.status === "RENEWED";
  const pendingSeal = contract?.status === "PENDING_SEAL";
  const hasCertificate = certificateIssued(application);
  const heldByAccounting = Boolean(payment && adminAccountingHoldsCurrentStage({
    paymentStatus: payment.status,
    contractStatus: contract?.status ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
    applicationStatus: application?.status ?? null,
  }));
  const reminderDays = operationQuery.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const stage = businessStage("admin", application, payment, contract, reminderDays, ADMIN_STAGE_CTX);
  const categoryCode = (application?.categoryCode
    ?? payment?.applicantSnapshot?.categoryCode
    ?? null) as VerificationCategoryCode | null;
  const staff = snapshot?.staff ?? profileStaff(profile.data, categoryCode);
  const orgName = org?.organizationName ?? snapshot?.organizationName ?? payment?.organizationName ?? application?.organizationName ?? "案件";
  const applyDate = application?.submittedAt ? dashDate(application.submittedAt) : "尚未送件";
  const certStart = application?.startsOnDate ?? application?.issuedOnDate ?? null;
  const certUntil = application?.validUntilDate ?? null;
  const certValidity = certStart && certUntil
    ? certificationValidity({ issuedOnDate: application?.issuedOnDate ?? certStart, validUntilDate: certUntil, startsOnDate: application?.startsOnDate })
    : null;
  const certRange = certStart && certUntil
    ? `${dashDate(certStart)} ～ ${dashDate(certUntil)}${certValidity ? `（${certValidity.label}）` : ""}`
    : certUntil
      ? dashDate(certUntil)
      : "尚未發證";
  const bannerValidity = certStart && certUntil
    ? `${dashDate(certStart)} ～ ${dashDate(certUntil)}`
    : certUntil
      ? dashDate(certUntil)
      : "—";
  const actions = buildQuickActions(found, {
    role: session.user?.role,
    id: session.user?.id,
    canReconcile: (session.user?.featureKeys ?? []).includes("payments.reconcile"),
  });
  const needsSupplement = application?.status === "NEED_SUPPLEMENT";

  const paymentActions: ActionLink[] = [];
  if (payment?.status === "QUOTED") paymentActions.push({ label: "查看申請並報價", to: quotedHref(payment.id), primary: true });
  if (payment && paymentAwaitsReceipt(payment.status)) paymentActions.push({ label: "展延期限／未成立", to: unpaidHref(payment.id), primary: true });
  if (payment && application?.status !== "REJECTED" && (session.user?.featureKeys ?? []).includes("payments.reconcile") && paymentStaysInAccountingQueue({
    paymentStatus: payment.status,
    contractStatus: contract?.status ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
  })) {
    paymentActions.push({
      label: accountingQueueActionLabel({
        paymentStatus: payment.status,
        contractStatus: contract?.status ?? payment.contractStatus ?? null,
        noticeStatus: payment.noticeStatus ?? null,
        noticeRequired: payment.noticeRequired === true,
      }),
      to: accountingHref(payment.id),
      primary: true,
    });
  }

  const contractActions: ActionLink[] = [];
  if (contract && !heldByAccounting) {
    contractActions.push({
      label: pendingSeal ? "核對用印" : contract.status === "ISSUED" ? "預覽合約" : "打開合約",
      to: `/admin/contracts/issued/${contract.id}`,
      primary: pendingSeal || contract.status === "ISSUED",
    });
  }

  const applicationActions: ActionLink[] = [];
  if (!heldByAccounting && paid && (!application || application.status === "DRAFT")) {
    applicationActions.push({
      label: "查看申請進度",
      to: application ? `/admin/applications/${application.id}` : "/admin/work/unapplied",
      primary: true,
    });
  }
  if (application && application.status !== "DRAFT") {
    applicationActions.push({
      label: officerReviewActionLabel({
        role: session.user?.role,
        userId: session.user?.id,
        assignedToId: application.assignedToId,
        defaultLabel: application.status === "SUPPLEMENT_REVIEW" ? "審核補件" : application.status === "NEED_SUPPLEMENT" ? "查看案件" : application.status === "SUBMITTED" || application.status === "INITIAL_REVIEW" ? "審查申請" : "打開送件表",
      }),
      to: `/admin/applications/${application.id}`,
      primary: application.status === "SUPPLEMENT_REVIEW" || application.status === "SUBMITTED" || application.status === "INITIAL_REVIEW",
    });
  }

  const siteActions: ActionLink[] = [];
  if (application && (application.status === "SECOND_REVIEW" || application.status === "FINAL_REVIEW" || application.resumeStatus === "SECOND_REVIEW")) {
    siteActions.push({
      label: application.status === "SECOND_REVIEW" ? "安排查核" : "審核查核結果",
      to: `/admin/applications/${application.id}`,
      primary: application.status === "SECOND_REVIEW",
    });
  }
  const trainingActions: ActionLink[] = [];
  if (application?.status === "APPROVED" && !hasCertificate) {
    trainingActions.push({ label: "查看考試結果", to: payment ? `/admin/training/quiz-mail?paymentId=${encodeURIComponent(payment.id)}` : "/admin/training/quiz-mail", primary: true });
  }

  const certificateActions: ActionLink[] = [];
  if (application && hasCertificate) {
    certificateActions.push({
      label: "查看證書",
      to: `/admin/certificates/${application.id}`,
    });
  } else if (application?.status === "APPROVED" && application.learningReportedAt && application.learningComplete === true) {
    certificateActions.push({
      label: "核發證書",
      to: `/admin/certificates/${application.id}`,
      primary: signed,
    });
  }

  const renewalActions: ActionLink[] = [];
  if (signed || hasCertificate) {
    renewalActions.push({ label: "續約提醒", to: "/admin/work/renewal" });
  }

  const feeText = !payment
    ? "尚未選方案"
    : payment.status === "QUOTED"
      ? "等候報價"
      : payment.amount === 0
        ? "免費"
        : formatTwd(payment.amount);

  return (
    <div className="co-page space-y-4">
      <AdminPageHeader
        title="單案案件表"
        actions={<Link className="btn btn-secondary rounded-md px-3 py-2 text-sm no-underline" to={listReturnTo}>取消</Link>}
      />
      <div className="co-list">
        <article className="co-outer">
          <div className="co-banner">
            <div className="co-banner-top">
              <div className="co-brand">
                <span className="co-shield">✓</span>
                <span className="co-store">{orgName}</span>
              </div>
              <div className="co-actions">
                <div className="co-quick">
                  {actions.map((item) => (
                    <Link
                      key={`${item.label}-${item.to}`}
                      className="co-quick-btn"
                      to={withReturnTo(item.to, origin)}
                      state={{ navFrom: backTo } satisfies NavFromState}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <div className="co-summary">
              <div className="co-cell">
                <div className="co-sum-val">{categoryLabel(payment, application)}</div>
                <div className="co-sum-lbl">驗證類別</div>
              </div>
              <div className="co-cell">
                <div className="co-sum-val">{applyDate}</div>
                <div className="co-sum-lbl">申請日期</div>
              </div>
              <div className="co-cell">
                <div className="co-sum-val is-date">{bannerValidity}</div>
                <div className="co-sum-lbl">證書效期</div>
              </div>
              <div className="co-cell">
                <div className={`co-sum-val${needsSupplement ? " is-warn" : " is-mint"}`}>{stage}</div>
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

            <DeskRow label="案件編號" value={<span className="co-code">{caseNo}</span>} />
            <DeskRow label="業者" value={`${orgName}${org?.taxId || application?.taxId || snapshot?.taxId ? `／${org?.taxId ?? application?.taxId ?? snapshot?.taxId}` : ""}`} />
            <DeskRow label="方案" value={payment?.planName ?? "—"} />
            <DeskRow label="申請日期" value={applyDate} />
            <DeskRow label="付款" value={paymentLabel(payment)} />
            <DeskRow label="合約" value={contract ? `${contract.contractNo} · ${contractLabel(contract)}` : "尚未備妥"} />
            <DeskRow label="申請" value={applicationLabel(application)} warn={needsSupplement} />
            <DeskRow label="證書效期" value={certRange} />

            <div className={`co-details${open ? "" : " is-collapsed"}`}>
              <div className="co-pair">
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">單位資訊</span>
                    {organizationId ? (
                      <Link className="co-tag" to={`/admin/organizations/${organizationId}`} state={{ navFrom: backTo } satisfies NavFromState}>
                        查看業者
                      </Link>
                    ) : null}
                  </div>
                  <DeskRow label="單位名稱" value={orgName} />
                  <DeskRow label="統一編號" value={org?.taxId || snapshot?.taxId || application?.taxId || "—"} />
                  <DeskRow label="單位地址" value={org?.address || snapshot?.address || "—"} />
                  <DeskRow label="單位電話" value={org?.contactPhone || snapshot?.contactPhone || "—"} />
                  <DeskRow label="聯絡人" value={org?.contactName || snapshot?.contactName || "—"} />
                </div>
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">人員資訊（驗證監督窗口）</span>
                  </div>
                  <DeskRow label="姓名" value={staff?.supervisorName || "—"} />
                  <DeskRow label="職稱" value={staff?.supervisorTitle || "—"} />
                  <DeskRow label="連絡電話" value={staff?.supervisorPhone || "—"} />
                  <DeskRow label="電子信箱" value={staff?.supervisorEmail || "—"} />
                  <DeskRow label="聯絡窗口" value={staff?.liaisonName || "—"} />
                </div>
              </div>

              <div className="co-pair">
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">付款及核帳</span>
                  </div>
                  <DeskRow label="申請方案" value={payment?.planName ?? "尚未選方案"} />
                  <DeskRow label="總費用" value={feeText} />
                  <DeskRow label="付款狀態" value={paymentLabel(payment)} />
                  <DeskRow label="匯款單號" value={payment?.slipNo || "—"} />
                  <DeskRow label="繳費期限" value={payment?.dueAt ? dashDate(payment.dueAt) : "—"} />
                  <DeskRow label="單據" value={payment ? (payment.receiptUploaded ? "已上傳" : "尚未上傳") : "—"} />
                  <DeskRow label="承辦" value={payment?.assignedOfficerName || application?.assignedToName || "未派案"} />
                  <ActionRow items={paymentActions} backTo={backTo} />
                </div>
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">合約及用印</span>
                  </div>
                  <DeskRow label="合約編號" value={contract?.contractNo ?? "—"} />
                  <DeskRow label="合約狀態" value={contractLabel(contract)} />
                  <DeskRow
                    label="簽約日期"
                    value={
                      signed
                        ? dashDate(contract?.signedAt)
                        : pendingSeal
                          ? "待核對用印"
                          : contract
                            ? "待簽約"
                            : paid
                              ? "等候空白約"
                              : "通知成功發送後開放"
                    }
                  />
                  <DeskRow label="合約到期" value={contract?.expiresOn ? dashDate(contract.expiresOn) : "確認用印後起算"} />
                  <ActionRow items={contractActions} backTo={backTo} />
                </div>
              </div>

              <div className="co-pair">
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">申請及補件</span>
                    {needsSupplement ? <span className="co-tag is-warn">需補件</span> : null}
                  </div>
                  <DeskRow label="申請日期" value={applyDate} />
                  <DeskRow label="目前進度" value={applicationLabel(application)} warn={needsSupplement} />
                  <DeskRow label="承辦" value={application?.assignedToName || "未派案"} />
                  {application?.priorApplicationNo ? (
                    <DeskRow
                      label="續約前案件"
                      value={
                        application.priorApplicationId
                          ? <Link className="text-[var(--link)] underline" to={`/admin/cases/${application.priorApplicationId}`}>{application.priorApplicationNo}</Link>
                          : application.priorApplicationNo
                      }
                    />
                  ) : null}
                  <ActionRow items={applicationActions} backTo={backTo} />
                </div>
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">現場查核</span>
                    {needsSupplement && application?.resumeStatus === "SECOND_REVIEW" ? <span className="co-tag is-warn">退回補件</span> : null}
                  </div>
                  <DeskRow
                    label="查核日期"
                    value={application?.siteReviewScheduledAt ? formatSiteReviewSchedule(application.siteReviewScheduledAt) : "尚未排程"}
                  />
                  <DeskRow label="複審人員" value={application?.siteReviewerName || "未指定"} />
                  <DeskRow
                    label="查核結果"
                    value={
                      application?.status === "APPROVED"
                        ? "審核通過"
                        : application?.status === "FINAL_REVIEW"
                          ? "待核定"
                          : application?.status === "SECOND_REVIEW"
                            ? (application.siteReviewScheduledAt ? "查核中" : "尚未核定")
                            : needsSupplement && application?.resumeStatus === "SECOND_REVIEW"
                              ? "現場查核退回補件"
                              : "尚未進入查核"
                    }
                  />
                  <ActionRow items={siteActions} backTo={backTo} />
                </div>
              </div>

              <div className="co-pair">
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">教育訓練／考試</span>
                  </div>
                  <DeskRow label="本案考試" value={application?.examRequired ? `${application.examPassed ?? 0}／${application.examRequired}` : "尚未進入考試"} />
                  {(application?.examPassedNames ?? []).length ? <DeskRow label="已通過人員" value={application!.examPassedNames!.join("、")} /> : null}
                  <ActionRow items={trainingActions} backTo={backTo} />
                </div>
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">證書管理</span>
                    {hasCertificate ? <span className="co-tag">已發證</span> : null}
                  </div>
                  <DeskRow label="發證狀態" value={hasCertificate ? "已發證" : application?.status === "APPROVED" && application.learningReportedAt && application.learningComplete === true ? "待發證" : application?.status === "APPROVED" ? "未學習尚未完成" : "尚未進入發證"} />
                  <DeskRow label="證書核發日" value={application?.issuedOnDate ? dashDate(application.issuedOnDate) : "—"} />
                  <DeskRow label="證書效期" value={certRange} />
                  {hasCertificate && application?.certificateNo ? (
                    <DeskRow label="證書編號" value={application.certificateNo} />
                  ) : null}
                  <ActionRow items={certificateActions} backTo={backTo} />
                </div>
              </div>

              <div className="co-pair">
                <div className="co-sub">
                  <div className="co-sub-hdr">
                    <span className="co-sub-title">續約管理</span>
                  </div>
                  <DeskRow label="合約到期" value={contract?.expiresOn ? dashDate(contract.expiresOn) : "確認用印後起算"} />
                  <DeskRow label="續約狀態" value={contract?.status === "RENEWED" ? "已續約" : contract?.status === "NOT_RENEWED" ? "未續約" : signed ? "已簽約，可追蹤到期" : "尚未進入續約"} />
                  <ActionRow items={renewalActions} backTo={backTo} />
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
      </div>
      {profile.error ? <ErrorText message={profile.error instanceof ClientError ? profile.error.message : "無法載入單位資料"} /> : null}
    </div>
  );
}
