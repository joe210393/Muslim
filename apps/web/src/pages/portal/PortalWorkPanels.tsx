/**
 * 業者各功能入口的專屬作業內容。
 * 驗證歷程仍用完整案件卡；這裡不重畫單位、費用、合約、申請表歷程。
 */
import {
  OrganizationDocumentKind,
  SECOND_REVIEW_FORMS,
  SECOND_REVIEW_META_KEYS,
  applicationStatusLabels,
  formatTwd,
  learningReportGapLines,
  paymentStatusLabels,
  portalContractStatusLabel,
  siteCheckAcknowledged,
  siteCheckItemSigned,
  siteItemEvidenceKey,
  siteResultPublishedToApplicant,
  applicantVisiblePublicComment,
  publishedReviewResultComments,
  applicantCaseProgressLabel,
  type ApplicationDetail,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { withReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { AttachmentImages } from "../../components/AttachmentImages";
import { Card, ErrorText } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { formatSiteReviewSchedule } from "@mf/contracts";
import { ClientError } from "../../services/types";
import type { PortalCaseBundle } from "./PortalCaseCard";
import { CourseQuizPage } from "./TrainingSections";
import { useCaseInfoCopy } from "./use-case-info-copy";

function inspectionDateOf(item: ApplicationDetail) {
  return item.siteChecks.find((check) => check.key === SECOND_REVIEW_META_KEYS.inspectionDate)?.note?.trim() || null;
}

function publishedPassLabel(item: ApplicationDetail) {
  if (item.status === "REJECTED") return "未通過";
  if (item.status === "APPROVED") return "通過";
  return "尚未公布";
}

export function PortalReviewResultPanel({ applicationId }: { applicationId: string }) {
  const services = useServices();
  const session = useSession();
  const copy = useCaseInfoCopy();
  const detail = useQuery({
    queryKey: ["application", applicationId, session.user?.id],
    queryFn: () => services.application(applicationId),
    refetchOnMount: "always",
  });
  const events = useQuery({
    queryKey: ["events", applicationId, session.user?.id],
    queryFn: () => services.events(applicationId),
    refetchOnMount: "always",
  });
  if (detail.isLoading || events.isLoading) return <p>載入中…</p>;
  if (detail.isError || !detail.data) {
    return <ErrorText message={detail.error instanceof ClientError ? detail.error.message : "無法載入查核結果"} />;
  }
  const item = detail.data;
  if (!siteResultPublishedToApplicant(item.status)) {
    return <p className="text-sm whitespace-pre-wrap">{copy.text("reviewResult.unpublished")}</p>;
  }
  const publicEvents = publishedReviewResultComments(events.data ?? []);
  const officialItems = SECOND_REVIEW_FORMS.flatMap((form) => form.items);
  const checks = (item.siteChecks ?? []).filter((check) => check.key !== SECOND_REVIEW_META_KEYS.inspectionDate && check.key !== SECOND_REVIEW_META_KEYS.operationIds);
  const signerNames = [...new Set(
    (item.siteChecks ?? [])
      .map((check) => check.acknowledgerName?.trim())
      .filter((name): name is string => Boolean(name)),
  )];
  return (
    <div className="space-y-3">
      <Card className="space-y-2">
        <h2 className="font-medium whitespace-pre-wrap">{copy.text("reviewResult.title")}</h2>
        <p className="text-sm">{copy.text("reviewResult.passLabel")}：{publishedPassLabel(item)}</p>
        <p className="text-sm">{copy.text("reviewResult.dateLabel")}：{inspectionDateOf(item) || (item.siteReviewScheduledAt ? formatTaipei(item.siteReviewScheduledAt) : "—")}</p>
        <p className="text-sm">{copy.text("reviewResult.reviewerLabel")}：{item.siteReviewerName?.trim() || copy.text("reviewResult.unassigned")}</p>
        {signerNames.length ? <p className="text-sm">{copy.text("reviewResult.signLabel")}：{signerNames.join("、")}</p> : null}
        {publicEvents.length ? publicEvents.map((event) => (
          <p key={event.id} className="text-sm whitespace-pre-wrap">{copy.text("reviewResult.commentLabel")}：{event.publicComment}</p>
        )) : <p className="text-sm text-[var(--muted)] whitespace-pre-wrap">{copy.text("reviewResult.noComment")}</p>}
      </Card>
      {checks.map((check) => {
        const official = officialItems.find((entry) => entry.id === check.key);
        const label = official?.label
          ?? (check.key === SECOND_REVIEW_META_KEYS.organizationSignature ? "受檢單位人員簽名"
            : check.key === SECOND_REVIEW_META_KEYS.inspectorSignature ? "執行單位人員簽名"
              : check.key);
        const photos = item.attachments.filter((file) => file.capturedOnSite && (
          file.requirementKey === siteItemEvidenceKey(check.key) || file.requirementKey === check.key
        ));
        const signer = check.acknowledgerName?.trim() ?? "";
        return (
          <Card key={check.key} className="space-y-2">
            <p className="text-sm font-medium">{label}</p>
            <p className="text-sm">
              {check.result === "pass" ? (official ? "合格" : "通過") : check.result === "fail" ? (official ? "不合格" : "沒通過") : "未填"}
              {check.note && official ? ` · ${check.note}` : ""}
              {official ? (siteCheckItemSigned(check) ? ` · 簽名人 ${signer}` : " · 尚未逐項簽名") : (siteCheckAcknowledged(check) ? ` · 簽名人 ${signer}` : "")}
            </p>
            {check.noteInkDataUrl ? (
              <img src={check.noteInkDataUrl} alt={`${label}手寫註記`} className="max-h-28 rounded border border-[var(--line)] bg-white" />
            ) : null}
            {check.signatureDataUrl ? (
              <img src={check.signatureDataUrl} alt={`${label}簽名`} className="max-h-28 rounded border border-[var(--line)] bg-white" />
            ) : null}
            {photos.length ? <AttachmentImages files={photos} /> : null}
          </Card>
        );
      })}
      {(() => {
        const wholeFiles = item.attachments.filter((file) => file.capturedOnSite && !file.requirementKey.startsWith("s:"));
        if (!wholeFiles.length) return null;
        return (
          <Card className="space-y-2">
            <p className="text-sm font-medium">整表現場照片／影片</p>
            <AttachmentImages files={wholeFiles} />
          </Card>
        );
      })()}
    </div>
  );
}

export function PortalLearningPanel({
  bundle,
  origin,
  onReportLearning,
  busyKey,
}: {
  bundle: PortalCaseBundle;
  origin: string;
  onReportLearning: (applicationId: string, version: number) => void;
  busyKey: string | null;
}) {
  const services = useServices();
  const session = useSession();
  const userId = session.user?.id;
  const application = bundle.application;
  const payment = bundle.payment;
  const courses = useQuery({ queryKey: ["courses", "public"], queryFn: () => services.courses("public"), refetchOnMount: "always" });
  const organization = useQuery({ queryKey: ["organization", userId], queryFn: () => services.organization(), refetchOnMount: "always" });
  const documents = useQuery({ queryKey: ["organization-documents", userId], queryFn: () => services.organizationDocuments(), refetchOnMount: "always" });
  const copy = useCaseInfoCopy();
  const invites = useQuery({
    queryKey: ["portal-quiz-mail", "BASIC", userId, application?.id, payment?.id],
    queryFn: () => services.listQuizMailInvites("BASIC"),
    refetchOnMount: "always",
  });
  const detail = useQuery({
    queryKey: ["application", application?.id, userId, application?.updatedAt],
    queryFn: () => services.application(application!.id),
    enabled: Boolean(application?.id),
    refetchOnMount: "always",
  });
  const [searchParams] = useSearchParams();
  const cardId = payment?.applicantSnapshot?.wizardCardId?.trim() || application?.wizardCardId?.trim() || "";
  useEffect(() => {
    if (!application?.id) return;
    const hash = window.location.hash;
    const requested = searchParams.get("applicationId");
    if (hash !== `#case-exam-${application.id}` && requested !== application.id) return;
    let cancelled = false;
    const locate = () => {
      if (cancelled) return;
      const node = document.getElementById(`case-exam-${application.id}`);
      if (!node) return;
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      node.focus({ preventScroll: true });
    };
    locate();
    const first = window.setTimeout(locate, 80);
    const second = window.setTimeout(locate, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [application?.id, payment?.id, searchParams]);
  if (!application || !payment) return <p className="text-sm whitespace-pre-wrap">{copy.text("learning.unmapped")}</p>;
  const applicationId = application.id;
  const live = detail.data ?? application;
  const boundCourses = (courses.data ?? []).filter((course) => {
    const courseCard = course.wizardCardId?.trim() || "";
    return Boolean(cardId) && courseCard === cardId && courseCard !== "general";
  });
  const showPassedGuide = live.status === "APPROVED" && live.certificateIssued !== true;
  const submitting = busyKey === `learn-${applicationId}`;
  const loadingFacts = organization.isLoading || documents.isLoading || invites.isLoading || detail.isLoading || detail.isFetching;
  const loadFailed = organization.isError || documents.isError || invites.isError || detail.isError;
  const promoPhotoCount = documents.isSuccess
    ? (documents.data ?? []).filter((row) => row.kind === OrganizationDocumentKind.PROMO_PHOTO && Boolean(row.fileId)).length
    : null;
  const gapLines = learningReportGapLines({
    loading: loadingFacts,
    loadFailed,
    roster: payment.applicantSnapshot?.examRoster ?? [],
    invites: (invites.data ?? [])
      .filter((row) => row.applicationId === applicationId || (!row.applicationId && row.paymentId === payment.id))
      .map((row) => ({
        rosterMemberId: row.rosterMemberId,
        email: row.recipientEmail,
        roleKey: row.roleKey,
        nameZh: row.nameZh,
        submittedAt: row.submittedAt,
        passed: row.passed,
        expiresAt: row.expiresAt,
      })),
    examRequired: live.examRequired,
    examPassed: live.examPassed,
    cardId,
    promoPhotoCount,
    promoIntroZh: organization.data?.promoIntroZh,
    promoIntroEn: organization.data?.promoIntroEn,
    copy: copy.copies,
  });
  const extraBlockers = loadingFacts || loadFailed
    ? []
    : (live.learningBlockers ?? []).filter((item) => (
      item !== "尚未回報學習完成"
      && item !== "本案合約尚未核定用印"
      && !item.includes("宣傳照片")
      && !item.includes("簡介")
      && !item.includes("必考")
      && !item.includes("考試")
    ));
  const reportGaps = [...gapLines, ...extraBlockers.filter((item) => !gapLines.includes(item))];
  const canReport = live.learningComplete === true && !loadingFacts && !loadFailed && !submitting && reportGaps.length === 0;
  function hintMissing() {
    const first = document.getElementById(`learn-gap-${applicationId}`);
    first?.focus();
    first?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  return (
    <div className="space-y-3" id={`case-exam-${applicationId}`} tabIndex={-1}>
      {showPassedGuide ? (
        <p className="text-sm leading-6 whitespace-pre-wrap">{copy.text("learning.guidance")}</p>
      ) : null}
      {courses.isError ? <p className="text-sm">無法載入本案課程</p> : null}
      {courses.isSuccess && boundCourses.length > 0 ? (
        <div className="space-y-1">
          {boundCourses.map((course) => (
            <p key={course.id} className="text-sm">
              {course.title}
              {" · "}
              <Link className="text-[var(--link)] underline" to={withReturnTo(`/courses/${course.id}`, origin)}>進入課程</Link>
            </p>
          ))}
        </div>
      ) : null}
      <p className="text-sm">
        <Link className="text-[var(--link)] underline" to={withReturnTo("/portal/profile", origin)}>單位資料</Link>
      </p>
      <CourseQuizPage
        track="BASIC"
        embedded
        lockedPaymentId={payment.id}
        lockedApplicationId={applicationId}
        returnTo={origin}
      />
      <div className="space-y-2">
        <h2 className="font-medium whitespace-pre-wrap">{copy.text("learning.reportHeading")}</h2>
        {!canReport && live.certificateIssued !== true && !live.learningReportedAt ? (
          <div id={`learn-gap-${applicationId}`} tabIndex={-1} className="space-y-1">
            <p className="text-sm font-medium whitespace-pre-wrap">{copy.text("learning.cannotReport")}</p>
            {reportGaps.map((line) => <p key={line} className="text-sm whitespace-pre-wrap">{line}</p>)}
          </div>
        ) : null}
        {live.certificateIssued !== true && !live.learningReportedAt ? (
          <div
            role="group"
            onClick={() => { if (!canReport) hintMissing(); }}
            onKeyDown={(event) => {
              if (!canReport && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                hintMissing();
              }
            }}
          >
            <button
              type="button"
              className={`btn rounded-md px-3 py-2 text-sm ${canReport ? "btn-primary" : "btn-report-blocked"}`}
              aria-disabled={!canReport}
              onClick={(event) => {
                if (!canReport) {
                  event.preventDefault();
                  hintMissing();
                  return;
                }
                onReportLearning(applicationId, live.version);
              }}
            >
              {submitting ? "回報中…" : "回報完成"}
            </button>
          </div>
        ) : null}
        {live.learningReportedAt ? <p className="text-sm whitespace-pre-wrap">{copy.text("learning.reported")}</p> : null}
      </div>
    </div>
  );
}

export function PortalSecondReviewPanel({ applicationId }: { applicationId: string }) {
  const services = useServices();
  const session = useSession();
  const copy = useCaseInfoCopy();
  const detail = useQuery({
    queryKey: ["application", applicationId, session.user?.id],
    queryFn: () => services.application(applicationId),
    refetchOnMount: "always",
  });
  const events = useQuery({
    queryKey: ["events", applicationId, session.user?.id],
    queryFn: () => services.events(applicationId),
    refetchOnMount: "always",
  });
  if (detail.isLoading || events.isLoading) return <p>載入中…</p>;
  if (!detail.data) return <ErrorText message="找不到本案複審通知" />;
  const item = detail.data;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("secondReview.title")}</h2>
      <p className="text-sm">{copy.text("secondReview.scheduleLabel")}：{item.siteReviewScheduledAt ? formatSiteReviewSchedule(item.siteReviewScheduledAt) : copy.text("secondReview.unscheduled")}</p>
      <p className="text-sm">{copy.text("secondReview.reviewerLabel")}：{item.siteReviewerName?.trim() || copy.text("secondReview.unassigned")}</p>
      {(events.data ?? []).filter((event) => event.action === "PASS_INITIAL" || (event.publicComment ?? "").includes("預約") || (event.publicComment ?? "").includes("取消")).length > 0 ? (
        <div className="space-y-1">
          <p className="text-sm text-[var(--muted)] whitespace-pre-wrap">{copy.text("secondReview.history")}</p>
          {(events.data ?? [])
            .filter((event) => event.action === "PASS_INITIAL" || (event.publicComment ?? "").includes("預約") || (event.publicComment ?? "").includes("取消"))
            .map((event) => (
              <p key={event.id} className="text-sm text-[var(--muted)]">{formatTaipei(event.createdAt)} {applicantVisiblePublicComment(event.publicComment)}</p>
            ))}
        </div>
      ) : null}
    </Card>
  );
}

export function PortalUnpaidPanel({ bundle }: { bundle: PortalCaseBundle }) {
  const copy = useCaseInfoCopy();
  const payment = bundle.payment;
  if (!payment) return <p className="text-sm whitespace-pre-wrap">{copy.text("unpaid.missing")}</p>;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("unpaid.title")}</h2>
      <p className="text-sm">{copy.text("unpaid.amountLabel")}：{payment.amount === 0 ? copy.text("unpaid.free") : formatTwd(payment.amount)}</p>
      <p className="text-sm">{copy.text("unpaid.statusLabel")}：{paymentStatusLabels[payment.status]?.label ?? payment.status}</p>
      {payment.dueAt ? <p className="text-sm">{copy.text("unpaid.dueLabel")}：{formatTaipei(payment.dueAt)}</p> : null}
    </Card>
  );
}

export function PortalDraftPanel({ bundle }: { bundle: PortalCaseBundle }) {
  const copy = useCaseInfoCopy();
  const application = bundle.application;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("draft.title")}</h2>
      <p className="text-sm whitespace-pre-wrap">{application ? (application.status === "DRAFT" ? copy.text("draft.draftProgress") : copy.text("draft.progress", { progress: applicantCaseProgressLabel(application) ?? applicationStatusLabels[application.status]?.label ?? "審查中" })) : copy.text("draft.notCreated")}</p>
    </Card>
  );
}

export function PortalUnsignedPanel({ bundle }: { bundle: PortalCaseBundle }) {
  const copy = useCaseInfoCopy();
  const contract = bundle.contract;
  if (!contract) return <p className="text-sm whitespace-pre-wrap">{copy.text("unsigned.missing")}</p>;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("unsigned.title")}</h2>
      <p className="text-sm">{contract.contractNo} · {portalContractStatusLabel(contract.status)}</p>
      {contract.status === "ISSUED" && contract.downloadedContentRevision !== contract.contentRevision ? (
        <p className="text-sm whitespace-pre-wrap">{copy.text("unsigned.downloadFirst")}</p>
      ) : null}
    </Card>
  );
}

export function PortalSupplementPanel({ applicationId }: { applicationId: string }) {
  const services = useServices();
  const session = useSession();
  const copy = useCaseInfoCopy();
  const detail = useQuery({ queryKey: ["application", applicationId, session.user?.id], queryFn: () => services.application(applicationId), refetchOnMount: "always" });
  const events = useQuery({ queryKey: ["events", applicationId, session.user?.id], queryFn: () => services.events(applicationId), refetchOnMount: "always" });
  if (detail.isLoading || events.isLoading) return <p>載入中…</p>;
  if (!detail.data) return <ErrorText message="找不到本案補件" />;
  if (events.isError) return <ErrorText message="無法載入本案公開意見" />;
  const reviews = (detail.data.fieldReviews ?? []).filter((item) => item.needsSupplement);
  const siteRoundNow = detail.data.resumeStatus === "SECOND_REVIEW" || detail.data.resumeStatus === "FINAL_REVIEW";
  const latestSupplement = [...(events.data ?? [])]
    .filter((event) => event.action === "REQUEST_SUPPLEMENT")
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
  const thisRoundFromSite = latestSupplement?.fromStatus === "SECOND_REVIEW"
    || latestSupplement?.fromStatus === "FINAL_REVIEW"
    || (latestSupplement?.fromStatus === "SUPPLEMENT_REVIEW" && siteRoundNow);
  const siteComment = siteRoundNow && thisRoundFromSite ? applicantVisiblePublicComment(latestSupplement?.publicComment) : "";
  const reviewLabel = (key: string) => detail.data?.definition.fields.find((field) => field.key === key)?.label
    ?? detail.data?.definition.attachmentRequirements.find((item) => item.key === key || `attachment:${item.key}` === key)?.label
    ?? key;
  const visibleReviews = reviews.filter((item) => {
    const comment = applicantVisiblePublicComment(item.publicComment);
    if (!siteComment || !comment) return true;
    const label = reviewLabel(item.key);
    return !siteComment.split("\n").some((line) => line.includes(label) && line.includes(comment));
  });
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("supplement.title")}</h2>
      {siteComment ? <p className="text-sm whitespace-pre-wrap">{siteComment}</p> : null}
      {visibleReviews.length === 0 && !siteComment ? <p className="text-sm whitespace-pre-wrap">{copy.text("supplement.guidance")}</p> : visibleReviews.map((item) => (
        <p key={item.key} className="text-sm whitespace-pre-wrap">{applicantVisiblePublicComment(item.publicComment) || item.key}</p>
      ))}
    </Card>
  );
}

export function PortalCertifiedPanel({ bundle }: { bundle: PortalCaseBundle }) {
  const copy = useCaseInfoCopy();
  const issued = bundle.application?.certificateIssued === true || Boolean(bundle.application?.certificateNo);
  if (!issued) return <p className="text-sm whitespace-pre-wrap">{copy.text("certified.notIssued")}</p>;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("certified.title")}</h2>
      <p className="text-sm whitespace-pre-wrap">{copy.text("certified.mailed")}</p>
    </Card>
  );
}

export function PortalVoidPanel({ bundle }: { bundle: PortalCaseBundle }) {
  const copy = useCaseInfoCopy();
  const payment = bundle.payment;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium whitespace-pre-wrap">{copy.text("void.title")}</h2>
      <p className="text-sm whitespace-pre-wrap">{payment?.voidReason?.trim() || copy.text("void.missing")}</p>
    </Card>
  );
}