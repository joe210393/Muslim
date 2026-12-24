import {
  applyContractCheckToggle,
  CONTRACT_CHECKBOX_GROUPS,
  CONTRACT_RENEWAL_WINDOW_DAYS,
  contractTemplateCodeForCategory,
  isOfficialContractTemplateCode,
  OFFICIAL_CONTRACT_TEMPLATE_CODES,
  OFFICIAL_CONTRACT_TEMPLATE_META,
  resolveContractCategoryCode,
  contractChecksFromRecord,
  mealChecksFromLabels,
  productCountFromChecks,
  REPORT_SOURCES,
  STAFF_FEATURES,
  adminApplicationStatusLabel,
  attachmentIsVisible,
  adminContractStatusLabel,
  contractAdminTabs,
  contractStatusLabels,
  consecutiveContractTerm,
  ensureContractHtml,
  formatSiteReviewSchedule,
  formatTwd,
  contractNeedsRenewalReminder,
  isExpiryDateRenewalDue,
  daysUntilDateOnly,
  renderContractBody,
  applyContractTermDatesToBody,
  applyContractRemittanceToBody,
  contractPrepareRemittanceIssue,
  defaultContractDateFields,
  contractTermDateIssue,
  contractTermInclusiveDays,
  taipeiDateString,
  certificateDefaultUntil,
  CONTRACT_SEAL_RETURN_REASONS,
  reportFieldId,
  siteCheckAcknowledged,
  siteReviewDateTimeFromAt,
  reportFieldsFor,
  sourceLabel,
  type ApplicationDetail,
  type ContractStatus,
  type PaymentItem,
  type ReportPreview,
  type ReportSource,
  type SavedReport,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { safeReturnTo } from "../../lib/return-to";
import { caseFactRows } from "./ApplicationReview";
import { CaseFacts, CaseLayout, type CaseJump } from "./CaseLayout";
import { useServices, useSession } from "../../app/session";
import { AttachmentImages } from "../../components/AttachmentImages";
import { OrgLink } from "../../components/OrgLink";
import { ContractRichEditor } from "../../components/ContractRichEditor";
import { ReceiptPreview } from "../../components/ReceiptPreview";
import { SignaturePad } from "../../components/SignaturePad";
import { officialFailedItems, officialSecondReviewFirstMissingId, officialSecondReviewMissing, officialSecondReviewReady, SecondReviewChecklistForm, secondReviewUsesOfficialForm } from "./SecondReviewChecklistForm";
import { browserIsOffline, readSiteReviewOffline } from "../../lib/site-review-offline";
import { standardReports } from "../../content/site-content";
import { FileChooser, OpenPdfButton } from "../portal/PortalPages";
import { ContractBodyView, ContractBodyViewWithSeals, ContractPdfViewer, formatSignedDate } from "../portal/ContractFlow";
import { TemplateShortcutBar } from "./TemplateShortcutBar";

function ownerSealsVisible(status: string | null | undefined) {
  return status === "SIGNED" || status === "RENEWED";
}

function ContractPreviewBody({ body, status }: { body: string; status?: string | null }) {
  return ownerSealsVisible(status) ? <ContractBodyViewWithSeals body={body} /> : <ContractBodyView body={body} />;
}
import { AdminPageHeader, Badge, Button, Card, DataTable, Empty, ErrorText, Field, Modal, PasswordInput, SectionHeader, SectionNav, SelectInput, StatCard, TextArea, TextInput, confirmDelete, tableRowClass, NoticeText, failNotice, type Notice } from "../../components/ui";
import { ClientError, type ContractTemplateItem, type Services } from "../../services/types";
import { formatTaipei } from "../../lib/format";
import { paymentHasOpenContract } from "../../lib/desk-counts";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";

function remittanceFromSetting(setting?: {
  remitBankName: string;
  remitBranchName?: string;
  remitBankCode?: string;
  remitAccountNo: string;
  remitAccountName: string;
} | null) {
  return {
    bankName: setting?.remitBankName ?? "",
    branchName: setting?.remitBranchName ?? "",
    bankCode: setting?.remitBankCode ?? "",
    accountNo: setting?.remitAccountNo ?? "",
    accountName: setting?.remitAccountName ?? "",
  };
}

export function SiteReviewBody({ item, onChanged, onFlash, embedded = false, extraMain, extraJumps = [] }: { item: ApplicationDetail; onChanged: () => Promise<void>; onFlash?: (message: string) => void; embedded?: boolean; extraMain?: ReactNode; extraJumps?: CaseJump[] }) {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [siteParams] = useSearchParams();
  const [note, setNote] = useState("");
  const [openNote, setOpenNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [pendingCheck, setPendingCheck] = useState<{ key: string; label: string; result: "pass" | "fail" } | null>(null);
  const [acknowledgerName, setAcknowledgerName] = useState("");
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signingBusy, setSigningBusy] = useState(false);
  /** 簽名視窗關閉後短暫忽略再開，避免平板 touch 殘留 click 誤觸「通過」。 */
  const signCooldownUntilRef = useRef(0);
  const signSessionRef = useRef(0);
  const signOpenedAtRef = useRef(0);
  const initialSchedule = siteReviewDateTimeFromAt(item.siteReviewScheduledAt);
  const [scheduleDate, setScheduleDate] = useState(initialSchedule?.date ?? "");
  const [scheduleTime, setScheduleTime] = useState(initialSchedule?.time ?? "");
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const canSiteReview = session.user?.role === "ADMIN"
    || Boolean(session.user?.featureKeys?.includes("applications.site_review") || session.user?.featureKeys?.includes("applications.review") || session.user?.featureKeys?.includes("applications.decide"));
  const canDecide = session.user?.role === "ADMIN" || Boolean(session.user?.featureKeys?.includes("applications.decide"));
  const awaitingDecision = item.status === "FINAL_REVIEW";
  const canAct = awaitingDecision ? canDecide : canSiteReview;
  const canReject = canDecide;
  const applicationFiles = item.definition.attachmentRequirements.filter((requirement) => requirement.group !== "checklist" && attachmentIsVisible(requirement, item.formData));
  // 只有 fieldReviews.needsSupplement（複審按過「要求補件」後才會寫入）才算補件送回。
  // 現場剛標「沒通過」不會寫這個旗標，不可顯示「業者已補件送回」。
  const supplementNotes = useMemo(() => {
    const map = new Map<string, string>();
    for (const review of item.fieldReviews ?? []) {
      if (!review.needsSupplement || !review.key.startsWith("attachment:")) continue;
      map.set(review.key.slice("attachment:".length), review.publicComment.trim());
    }
    return map;
  }, [item.fieldReviews]);
  const returnedSupplementKeys = useMemo(() => new Set(supplementNotes.keys()), [supplementNotes]);
  const orderedFiles = useMemo(() => {
    return [...applicationFiles].sort((left, right) => {
      const leftFocus = returnedSupplementKeys.has(left.key) ? 0 : 1;
      const rightFocus = returnedSupplementKeys.has(right.key) ? 0 : 1;
      if (leftFocus !== rightFocus) return leftFocus - rightFocus;
      return 0;
    });
  }, [applicationFiles, returnedSupplementKeys]);
  useEffect(() => {
    const next = siteReviewDateTimeFromAt(item.siteReviewScheduledAt);
    setScheduleDate(next?.date ?? "");
    setScheduleTime(next?.time ?? "");
  }, [item.id, item.version, item.siteReviewScheduledAt]);
  async function saveSchedule() {
    if (!scheduleDate.trim()) {
      setError("請選擇複審日期");
      return;
    }
    if (!scheduleTime) {
      setError("請選擇複審時間");
      return;
    }
    setScheduleBusy(true);
    try {
      await services.updateSiteReviewSchedule(item.id, {
        expectedVersion: item.version,
        siteReviewDate: scheduleDate,
        siteReviewTime: scheduleTime,
      });
      setError(null);
      setMessage("已更新複審時間");
      await onChanged();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法更新複審時間");
    } finally {
      setScheduleBusy(false);
    }
  }
  function openSign(requirementKey: string, label: string, result: "pass" | "fail") {
    if (Date.now() < signCooldownUntilRef.current) return;
    signSessionRef.current += 1;
    signOpenedAtRef.current = Date.now();
    setPendingCheck({ key: requirementKey, label, result });
    setAcknowledgerName(item.organizationName || "");
    setSignatureDataUrl(null);
    setError(null);
  }
  function closeSign() {
    if (signingBusy) return;
    if (Date.now() - signOpenedAtRef.current < 800) return;
    signSessionRef.current += 1;
    signCooldownUntilRef.current = Date.now() + 700;
    setPendingCheck(null);
    setSignatureDataUrl(null);
  }
  async function confirmSign() {
    if (!pendingCheck || signingBusy) return;
    const session = signSessionRef.current;
    const outcome = pendingCheck.result;
    const requirementKey = pendingCheck.key;
    const name = acknowledgerName.trim();
    if (!name) {
      setError("請填業者簽名姓名");
      return;
    }
    if (!signatureDataUrl) {
      setError("請業者完成手寫簽名");
      return;
    }
    const signature = signatureDataUrl;
    setSigningBusy(true);
    try {
      const saved = await services.saveSiteCheck(item.id, {
        expectedVersion: item.version,
        requirementKey,
        result: outcome,
        acknowledgerName: name,
        signatureDataUrl: signature,
      });
      client.setQueryData(["application", item.id], saved);
      setError(null);
      setMessage(outcome === "pass" ? "已登錄通過，業者已簽名告知" : "已登錄沒通過，業者已簽名告知");
      // 先寫入最新案件再關本筆視窗；之後的刷新不得關掉下一筆已開啟的簽名視窗。
      if (signSessionRef.current === session) {
        signCooldownUntilRef.current = Date.now() + 700;
        setPendingCheck(null);
        setSignatureDataUrl(null);
      }
      await onChanged();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "沒有登錄現場結果");
    } finally {
      setSigningBusy(false);
    }
  }
  async function addPhoto(requirementKey: string, files: File[]) {
    try {
      for (const file of files) await services.uploadSitePhoto(item.id, requirementKey, file);
      setError(null);
      setMessage("已加上現場拍攝的照片");
      await onChanged();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "照片沒有上傳");
    }
  }
  async function act(action: "PASS_SECOND" | "APPROVE" | "REQUEST_SUPPLEMENT" | "REJECT") {
    if (browserIsOffline()) {
      setError("離線時不能做正式審查操作。請先恢復連線並完成同步。");
      return;
    }
    const written = note.trim();
    let publicComment: string | undefined;
    let internalNote: string | undefined;
    let fieldReviews = item.fieldReviews;
    if (action === "REQUEST_SUPPLEMENT") {
      if (secondReviewUsesOfficialForm(item)) {
        if (officialFailedItems(item).length === 0) {
          setError("請先把不合格的檢查項目標出來");
          return;
        }
        if (!written) {
          setError("請填寫給業者的補件說明");
          return;
        }
        publicComment = written;
      } else {
      const failed = applicationFiles.filter((requirement) => {
        const check = item.siteChecks.find((row) => row.key === requirement.key);
        return check?.result === "fail";
      });
      if (failed.length === 0) {
        setError("請先把沒通過的附件標出來");
        return;
      }
      if (failed.some((requirement) => !siteCheckAcknowledged(item.siteChecks.find((row) => row.key === requirement.key)))) {
        setError("沒通過的項目都要請業者簽名，表示已告知結果");
        return;
      }
      if (!written) {
        setError("請填寫給業者的補件說明");
        return;
      }
      publicComment = written;
      fieldReviews = failed.map((requirement) => ({ key: `attachment:${requirement.key}`, needsSupplement: true, publicComment: written, internalNote: "" }));
      }
    } else if (action === "REJECT") {
      if (!written) {
        setError("請填寫退件的公開意見");
        return;
      }
      publicComment = written;
    } else if (action === "APPROVE") {
      publicComment = written || undefined;
      internalNote = written || "核定";
    } else {
      if (secondReviewUsesOfficialForm(item)) {
        if (browserIsOffline()) {
          setError("離線時不能正式複審通過。請先恢復連線並完成同步。");
          return;
        }
        const pending = session.user?.id ? await readSiteReviewOffline(session.user.id, item.id).catch(() => null) : null;
        if (pending && ((pending.pendingOps?.length ?? 0) > 0 || (pending.pendingFiles ?? []).some((file) => !file.synced))) {
          setError("還有尚未同步的本機資料，不能正式複審通過。");
          return;
        }
        const latest = await services.application(item.id);
        const missing = officialSecondReviewMissing(latest);
        if (missing.length > 0 || !officialSecondReviewReady(latest)) {
          setError(`複審通過前，請完成：${missing.join("、")}`);
          const missingId = officialSecondReviewFirstMissingId(latest);
          const target = missingId ? document.getElementById(`site-item-${missingId}`) : document.getElementById("site-checks");
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      } else {
      const incomplete = applicationFiles.filter((requirement) => {
        const check = item.siteChecks.find((row) => row.key === requirement.key);
        return !check || check.result !== "pass" || !siteCheckAcknowledged(check);
      });
      if (incomplete.length > 0) {
        setError("複審通過前，每項附件都要標通過，並請業者簽名表示已告知");
        return;
      }
      }
      publicComment = written || undefined;
      internalNote = written ? undefined : "現場複審完成";
    }
    try {
      await services.review(item.id, {
        action,
        expectedVersion: item.version,
        requestId: crypto.randomUUID(),
        publicComment,
        internalNote,
        fieldReviews,
      });
      setError(null);
      const done = `${{ PASS_SECOND: "複審通過", APPROVE: "核定", REQUEST_SUPPLEMENT: "要求補件", REJECT: "退件" }[action]}：已完成`;
      if (onFlash) onFlash(done);
      else setMessage(done);
      await onChanged();
      const backTo = safeReturnTo(siteParams.get("returnTo"), "");
      if (backTo && action !== "PASS_SECOND") navigate(backTo);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "動作失敗");
    }
  }
  const main = (
    <>
      {embedded ? null : (
        <AdminPageHeader
          title={item.applicationNo}
          description={<><OrgLink name={item.organizationName} organizationId={item.organizationId} /> · {item.categoryName}</>}
          actions={
            <>
              <Badge tone={adminApplicationStatusLabel(item.status).tone}>{adminApplicationStatusLabel(item.status).label}</Badge>
              <Link className="text-sm text-[var(--link)] underline" to={safeReturnTo(siteParams.get("returnTo"), "/admin/applications/second-review")}>{siteParams.get("returnTo") ? "取消" : "回到現場複審"}</Link>
            </>
          }
        />
      )}
      <p className="text-sm text-[var(--muted)]">
        現場複審人員：{item.siteReviewerName ?? "未指定"}
        {item.siteReviewScheduledAt ? ` · 預約 ${formatSiteReviewSchedule(item.siteReviewScheduledAt)}` : ""}
      </p>
      {!canAct ? <p className="text-sm">你可以查看現場結果。登錄與通過需要複審權限。</p> : (
        <p className="text-sm text-[var(--muted)]">複審聯絡人：{item.siteReviewerName ?? "未指定"}</p>
      )}
      {returnedSupplementKeys.size > 0 ? (
        <Card id="supplement-focus" className="space-y-2 border-[var(--warn)] bg-[color-mix(in_srgb,var(--warn)_12%,white)] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning">業者已補件送回</Badge>
            <p className="text-sm font-medium">請優先重看下列 {returnedSupplementKeys.size} 項（已排在附件檢查最上方）</p>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {orderedFiles.filter((requirement) => returnedSupplementKeys.has(requirement.key)).map((requirement) => {
              const note = supplementNotes.get(requirement.key);
              return (
                <li key={requirement.key}>
                  <a className="text-[var(--link)] underline" href={`#site-check-${requirement.key}`}>{requirement.label}</a>
                  {note ? <span className="text-[var(--muted)]"> — {note}</span> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
      {secondReviewUsesOfficialForm(item) ? (
        <SecondReviewChecklistForm item={item} canAct={canAct && !awaitingDecision} onSaved={onChanged} />
      ) : (
      <Card id="site-checks" className="space-y-4">
        <h2 className="text-lg font-semibold">附件檢查</h2>
        <p className="text-sm text-[var(--muted)]">
          核對業者送件附件。標通過或沒通過時，都要請業者簽名表示已告知。有需要再拍現場存證，不取代業者原照。
          {returnedSupplementKeys.size > 0 ? " 標「本次補件重看」的項目請先核對新上傳內容，再重新登錄結果。" : null}
        </p>
        {orderedFiles.length === 0 ? <p className="text-sm text-[var(--muted)]">這件沒有可見的送件附件項目。</p> : null}
        {orderedFiles.map((requirement) => {
          const files = item.attachments.filter((file) => file.requirementKey === requirement.key && !file.capturedOnSite);
          const taken = item.attachments.filter((file) => file.requirementKey === requirement.key && file.capturedOnSite);
          const check = item.siteChecks.find((row) => row.key === requirement.key);
          const current = check?.result;
          const acknowledged = siteCheckAcknowledged(check);
          const isFocus = returnedSupplementKeys.has(requirement.key);
          const supplementNote = supplementNotes.get(requirement.key);
          return (
            <div
              key={requirement.key}
              id={`site-check-${requirement.key}`}
              className={`scroll-mt-4 space-y-2 border-t pt-3 ${isFocus ? "rounded-md border border-[var(--warn)] bg-[color-mix(in_srgb,var(--warn)_8%,white)] px-3 pb-3" : "border-[var(--line)]"}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{requirement.label}{files.length === 0 ? "：尚未上傳" : ""}</p>
                {isFocus ? <Badge tone="warning">本次補件重看</Badge> : null}
                {current === "fail" ? <Badge tone="danger">未通過</Badge> : null}
                {current === "pass" ? <Badge tone="success">已通過</Badge> : null}
              </div>
              {supplementNote ? <p className="text-sm text-[var(--muted)]">補件說明：{supplementNote}</p> : null}
              {files.filter((file) => file.mimeType === "application/pdf").map((file) => <OpenPdfButton key={file.id} fileId={file.fileId} name={file.originalName} />)}
              <AttachmentImages files={files} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant={current === "pass" ? "primary" : "secondary"} aria-pressed={current === "pass"} disabled={!canAct || awaitingDecision || signingBusy || Boolean(pendingCheck)} onClick={() => openSign(requirement.key, requirement.label, "pass")}>通過</Button>
                <Button type="button" variant={current === "fail" ? "danger" : "secondary"} aria-pressed={current === "fail"} disabled={!canAct || awaitingDecision || signingBusy || Boolean(pendingCheck)} onClick={() => openSign(requirement.key, requirement.label, "fail")}>沒通過</Button>
              </div>
              {check ? (
                <div className="space-y-2 rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
                  <p className="text-sm">
                    結果：{current === "pass" ? "通過" : "沒通過"}
                    {acknowledged ? ` · 已告知簽名（${check.acknowledgerName}）` : " · 尚未簽名告知"}
                  </p>
                  {check.signatureDataUrl ? (
                    <img src={check.signatureDataUrl} alt={`${requirement.label}業者簽名`} className="max-h-24 rounded border border-[var(--line)] bg-white" />
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-[var(--muted)]">尚未登錄結果。點通過或沒通過後，請業者簽名。</p>
              )}
              <p className="text-sm text-[var(--muted)]">現場拍攝（可選）</p>
              {taken.length === 0 ? <p className="text-sm">尚未拍攝</p> : <AttachmentImages files={taken} />}
              {canAct && !awaitingDecision ? <FileChooser label="上傳現場拍攝" accept="image/jpeg,image/png" multiple ariaLabel={`${requirement.label}現場拍攝`} onFiles={(files) => addPhoto(requirement.key, files)} /> : null}
            </div>
          );
        })}
      </Card>
      )}
      {pendingCheck ? (
        <Modal title={`${pendingCheck.result === "pass" ? "通過" : "沒通過"}：請業者簽名告知`} onClose={closeSign} wide>
          <div className="space-y-3">
            <p className="text-sm text-[var(--muted)]">項目：{pendingCheck.label}。無論通過或沒通過，都要請業者簽名，表示已被告知此項檢查結果。平板、手機可用手指或觸控筆直接簽。</p>
            <Field label="簽名人姓名">
              <TextInput value={acknowledgerName} onChange={(event) => setAcknowledgerName(event.target.value)} placeholder="業者現場負責人姓名" autoComplete="name" />
            </Field>
            <Field label="手寫簽名" group>
              <SignaturePad onChange={setSignatureDataUrl} height={260} />
            </Field>
            {error ? <ErrorText message={error} /> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" disabled={signingBusy} onClick={closeSign}>取消</Button>
              <Button type="button" disabled={signingBusy} onClick={() => void confirmSign()}>
                {signingBusy ? "儲存中…" : "確認並儲存"}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
      {embedded ? extraMain : null}
    </>
  );
  const panel = (
    <>
      {embedded ? <CaseFacts rows={caseFactRows(item)} /> : null}
      {canAct && !awaitingDecision ? (
        <Card className="space-y-3 p-4">
          <h2 className="text-base font-semibold">複審時間</h2>
          <Field label="複審日期">
            <TextInput type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} />
          </Field>
          <Field label="複審時間">
            <TextInput type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} />
          </Field>
          <Button className="w-full" variant="secondary" disabled={scheduleBusy} onClick={() => void saveSchedule()}>
            {scheduleBusy ? "儲存中…" : "更新複審時間"}
          </Button>
        </Card>
      ) : null}
      {canAct ? (
        <Card className="space-y-3 p-4">
          <h2 className="text-base font-semibold">{awaitingDecision ? "核定動作" : "複審動作"}</h2>
          <Button className="w-full" variant="secondary" onClick={() => setOpenNote((current) => !current)}>{openNote ? "收合這次動作的意見" : "填寫這次動作的意見"}</Button>
          {openNote ? <Field label="給業者的說明" hint={awaitingDecision ? "要求補件或退件時必填。核定可以不填。" : "要求補件或退件時必填。複審通過可以不填。"}><TextArea value={note} onChange={(event) => setNote(event.target.value)} /></Field> : null}
          <div className="grid gap-2">
            {awaitingDecision ? <Button onClick={() => void act("APPROVE")}>核定</Button> : <Button onClick={() => void act("PASS_SECOND")}>複審通過</Button>}
            <Button variant="secondary" onClick={() => void act("REQUEST_SUPPLEMENT")}>要求補件</Button>
            {canReject ? <Button variant="danger" onClick={() => { if (window.confirm("確定退件？退件後案件會結束。")) void act("REJECT"); }}>退件</Button> : null}
          </div>
        </Card>
      ) : null}
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
    </>
  );
  if (embedded) {
    return (
      <CaseLayout
        main={main}
        panel={panel}
        jumps={[
          ...(returnedSupplementKeys.size > 0 ? [{ id: "supplement-focus", label: `補件重看（${returnedSupplementKeys.size}）` }] : []),
          { id: "site-checks", label: secondReviewUsesOfficialForm(item) ? "檢查表" : "附件檢查" },
          ...extraJumps,
        ]}
      />
    );
  }
  return (
    <div className="space-y-4">
      {main}
      {panel}
      <Link to={safeReturnTo(typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("returnTo") : null, "/admin/applications/second-review")}>取消</Link>
    </div>
  );
}

type AdminContractTab = (typeof contractAdminTabs)[number]["id"];

function RenewalReminderEditor() {
  const services = useServices();
  const client = useQueryClient();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const [days, setDays] = useState("");
  const [message, setMessage] = useState<Notice>(null);
  useEffect(() => {
    if (setting.data) setDays(String(setting.data.renewalReminderDays));
  }, [setting.data]);
  if (!setting.data) return null;
  const version = setting.data.version;
  return (
    <Card>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const parsed = Number(days);
          if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
            setMessage(failNotice("續約提醒請填 1 到 365 天"));
            return;
          }
          try {
            await services.saveOperationSetting({ renewalReminderDays: parsed, expectedVersion: version });
            setMessage("已儲存。只影響可續約清單，已簽署的合約沒有改。");
            await client.invalidateQueries({ queryKey: ["operation-setting"] });
          } catch (error) {
            setMessage(failNotice(error instanceof ClientError ? error.message : "無法儲存"));
          }
        }}
      >
        <Field label="續約提醒天數" hint="已發證、證書尚未過期，而且剩餘天數在這個範圍內，才會出現在續約提醒。缺少證書效期不會用合約日期填補。">
          <TextInput inputMode="numeric" className="w-28" value={days} onChange={(event) => setDays(event.target.value)} />
        </Field>
        <Button type="submit">儲存</Button>
        <NoticeText notice={message} />
      </form>
    </Card>
  );
}

function ContractTermMonthsEditor() {
  const services = useServices();
  const client = useQueryClient();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const [months, setMonths] = useState("12");
  const [message, setMessage] = useState<Notice>(null);
  useEffect(() => {
    if (setting.data) setMonths(String(setting.data.certificateTermMonths));
  }, [setting.data]);
  if (!setting.data) return null;
  return (
    <Card>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const parsed = Number(months);
          if (!Number.isInteger(parsed) || parsed < 1 || parsed > 36) {
            setMessage(failNotice("合約效期請填 1 到 36 個月"));
            return;
          }
          try {
            await services.saveOperationSetting({ certificateTermMonths: parsed, expectedVersion: setting.data.version });
            setMessage("已儲存。只影響之後確認合約效期的預設到期日，已簽署合約與已核發證書沒有改。");
            await client.invalidateQueries({ queryKey: ["operation-setting"] });
          } catch (error) {
            setMessage(failNotice(error instanceof ClientError ? error.message : "無法儲存"));
          }
        }}
      >
        <Field label="合約預設有效月數" hint="確認合約效期時，到期日預設為生效日往後這個月數的前一天。">
          <TextInput inputMode="numeric" className="w-28" value={months} onChange={(event) => setMonths(event.target.value)} />
        </Field>
        <Button type="submit">儲存</Button>
        <NoticeText notice={message} />
      </form>
    </Card>
  );
}

export function IssuedContractsPage() {
  const services = useServices();
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const reminderDays = setting.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const requested = params.get("tab");
  const tab: AdminContractTab = contractAdminTabs.some((item) => item.id === requested) ? (requested as AdminContractTab) : "pending";
  const [previewId, setPreviewId] = useState<string | null>(null);
  const contracts = useQuery({ queryKey: ["admin-contracts", "all", session.user?.id], queryFn: () => services.adminContracts(), refetchOnMount: "always" });
  const renewals = useQuery({ queryKey: ["renewals", "admin", session.user?.id], queryFn: () => services.adminRenewals(), refetchOnMount: "always" });
  const all = contracts.data ?? [];
  const renewalCases = renewals.data ?? [];
  const renewable = (item: { id: string; status: string; signedAt: string | null; certificateValidUntil?: string | null }) =>
    contractNeedsRenewalReminder(item, renewalCases, new Date(), reminderDays);
  const counts = {
    prepared: all.filter((item) => item.status === "PREPARED").length,
    pending: all.filter((item) => item.status === "ISSUED").length,
    pending_seal: all.filter((item) => item.status === "PENDING_SEAL").length,
    signed: all.filter((item) => item.status === "SIGNED" || item.status === "RENEWED").length,
    renewable: all.filter((item) => renewable(item)).length,
    not_renewed: all.filter((item) => item.status === "NOT_RENEWED").length,
    recalled: all.filter((item) => item.status === "VOID").length,
  };
  const rows = tab
    ? all.filter((item) => {
        if (tab === "prepared") return item.status === "PREPARED";
        if (tab === "pending") return item.status === "ISSUED";
        if (tab === "pending_seal") return item.status === "PENDING_SEAL";
        if (tab === "signed") return item.status === "SIGNED" || item.status === "RENEWED";
        if (tab === "renewable") return renewable(item);
        if (tab === "not_renewed") return item.status === "NOT_RENEWED";
        if (tab === "recalled") return item.status === "VOID";
        return false;
      })
    : [];
  const tabLabel = contractAdminTabs.find((item) => item.id === tab)?.label ?? "合約";
  const selectTab = (id: string) => {
    setPreviewId(null);
    setParams({ tab: id });
  };
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title={tab === "pending_seal" ? "未核合約" : "合約管理"}
        actions={<Link to="/admin/contracts/issue" className="btn btn-primary rounded-md px-3 py-2 text-sm no-underline">補產空白合約</Link>}
      />
      {tab === "pending_seal" ? null : (
        <>
          <RenewalReminderEditor />
          <ContractTermMonthsEditor />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
            {contractAdminTabs.map((item) => (
              <StatCard key={item.id} label={item.label} value={counts[item.id]} active={tab === item.id} onClick={() => selectTab(item.id)} />
            ))}
          </div>
        </>
      )}
      {tab ? (
        <>
          <SectionHeader
            title={`${tabLabel}列表`}
          />
          {contracts.isLoading ? <p>載入中…</p> : null}
          {rows.length === 0 && !contracts.isLoading ? (
            <Empty
              title={tab === "pending_seal" ? "目前沒有待核定用印的合約。" : `沒有${tabLabel}的合約`}
              body={tab === "renewable" ? `目前沒有剩餘 ${reminderDays} 天內到期的已簽約合約。` : undefined}
            />
          ) : null}
          {rows.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                  <tr>
                    <th className="p-3 font-medium">合約編號</th>
                    <th className="p-3 font-medium">業者</th>
                    <th className="p-3 font-medium">標題</th>
                    <th className="p-3 font-medium">狀態</th>
                    <th className="p-3 font-medium">{tab === "pending" || tab === "recalled" ? "發出時間" : "簽約日期"}</th>
                    {tab === "renewable" ? <th className="p-3 font-medium">剩餘天數</th> : null}
                    <th className="p-3 font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <tr key={item.id} className="border-t border-[var(--line)]">
                      <td className="p-3 font-medium">{item.contractNo}</td>
                      <td className="p-3"><OrgLink name={item.organizationName} organizationId={item.organizationId} /></td>
                      <td className="p-3">{item.title}</td>
                      <td className="p-3">
                        <Badge tone={contractStatusLabels[item.status].tone}>{adminContractStatusLabel(item.status)}</Badge>
                      </td>
                      <td className="p-3">
                        {tab === "pending" || tab === "recalled"
                          ? formatTaipei(item.createdAt)
                          : item.signedAt
                            ? formatSignedDate(item.signedAt)
                            : "—"}
                      </td>
                      {tab === "renewable" ? (
                        <td className="p-3">{item.expiresOn ? `${item.expiresOn}（剩 ${daysUntilDateOnly(item.expiresOn)} 天）` : "—"}</td>
                      ) : null}
                      <td className="p-3">
                        <button type="button" className="text-[var(--link)] underline" onClick={() => setPreviewId(item.id)}>
                          預覽
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
      {previewId ? <ContractPreviewModal contractId={previewId} onClose={() => setPreviewId(null)} /> : null}
    </div>
  );
}

function ContractPreviewModal({ contractId, onClose }: { contractId: string; onClose: () => void }) {
  const services = useServices();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Notice>(null);
  const detail = useQuery({
    queryKey: ["admin-contract", contractId],
    queryFn: () => services.contract(contractId),
  });
  const item = detail.data;
  return (
    <Modal title={item ? `預覽 ${item.contractNo}` : "預覽合約"} onClose={onClose} wide>
      {detail.isLoading ? <p>載入中…</p> : null}
      {detail.error ? <ErrorText message={detail.error instanceof ClientError ? detail.error.message : "找不到合約"} /> : null}
      {item ? (
        <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-xl">{item.title}</h3>
            <Badge tone={contractStatusLabels[item.status].tone}>{adminContractStatusLabel(item.status)}</Badge>
          </div>
          <p className="text-sm text-[var(--muted)]"><OrgLink name={item.organizationName} organizationId={item.organizationId} /></p>
          <p className="text-sm leading-7">{statusNote(item.status)}</p>
          {item.signedAt ? <p className="text-sm font-medium">簽約日期（上傳 PDF）：{formatSignedDate(item.signedAt)}</p> : null}
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMessage("");
                try {
                  await downloadBlob(await services.contractDocument(item.id));
                  setMessage(item.status === "ISSUED" ? "已下載待蓋章 PDF。" : "已下載合約 PDF。");
                } catch (error) {
                  setMessage(failNotice(error instanceof ClientError ? error.message : "無法下載"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {item.status === "ISSUED" ? "下載待蓋章 PDF" : "下載合約 PDF"}
            </Button>
            <Link to={`/admin/contracts/issued/${item.id}?edit=1`} className="btn rounded-md px-3 py-2 text-sm no-underline" onClick={onClose}>
              {item.status === "ISSUED" ? "修改合約" : "開啟完整頁"}
            </Link>
          </div>
          <NoticeText notice={message} />
          {item.hasPdf ? (
            <>
              <p className="text-sm text-[var(--muted)]">{item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED" ? "以下為確認用印後的正式合約 PDF。" : "以下為業者上傳的蓋章 PDF 原檔。"}</p>
              <ContractPdfViewer contractId={item.id} />
            </>
          ) : (
            <ContractPreviewBody body={item.body} status={item.status} />
          )}
        </div>
      ) : null}
    </Modal>
  );
}

function ContractIssueTermForm({
  item,
  onIssued,
  onDatesChange,
}: {
  item: NonNullable<Awaited<ReturnType<ReturnType<typeof useServices>["contract"]>>>;
  onIssued: (text: string) => void;
  onDatesChange?: (dates: { issuedOn: string; startsOn: string; expiresOn: string }) => void;
}) {
  const services = useServices();
  const client = useQueryClient();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const application = useQuery({
    queryKey: ["application", item.applicationId],
    queryFn: () => services.application(item.applicationId!),
    enabled: Boolean(item.applicationId),
  });
  const months = setting.data?.certificateTermMonths ?? 12;
  const defaults = defaultContractDateFields({
    issuedOn: item.fill?.issuedOn || taipeiDateString(),
    startsOn: item.fill?.startsOn,
    expiresOn: item.fill?.expiresOn,
  }, months);
  const [issuedOn, setIssuedOn] = useState(defaults.issuedOn);
  const [startsOn, setStartsOn] = useState(defaults.startsOn);
  const [expiresOn, setExpiresOn] = useState(defaults.expiresOn);
  const [expiresTouched, setExpiresTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Notice>(null);
  const days = contractTermInclusiveDays(startsOn, expiresOn);
  const approved = application.data?.status === "APPROVED";
  useEffect(() => {
    onDatesChange?.({ issuedOn, startsOn, expiresOn });
  }, [issuedOn, startsOn, expiresOn, onDatesChange]);
  return (
    <div className="mt-4 space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3">
      <p className="text-sm font-medium text-amber-950">確認合約效期並發出</p>
      {!item.applicationId ? <p className="text-sm">這份合約尚未對應申請，核定後才能發出。</p> : null}
      {item.applicationId && application.isLoading ? <p className="text-sm">載入案件中…</p> : null}
      {item.applicationId && application.data && !approved ? <p className="text-sm">申請尚未核定，目前還不能發出給業者。</p> : null}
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
      <p className="text-sm">有效期間 {startsOn || "—"}～{expiresOn || "—"}{days ? ` · 共 ${days} 天` : ""} · 預設 {months} 個月。可先預覽下方完整合約。</p>
      <Button
        type="button"
        disabled={busy || !approved}
        onClick={async () => {
          setBusy(true);
          setMessage(null);
          try {
            await services.issuePreparedContract(item.id, { expectedVersion: item.version, issuedOn, startsOn, expiresOn });
            await client.invalidateQueries({ queryKey: ["admin-contract", item.id] });
            await client.invalidateQueries({ queryKey: ["admin-contracts"] });
            await invalidateWorkspaceDesk(client);
            onIssued("已確認效期並發出合約。業者現在可以下載。");
          } catch (error) {
            setMessage(failNotice(error instanceof ClientError ? error.message : "發出失敗"));
          } finally {
            setBusy(false);
          }
        }}
      >
        確認並發出合約
      </Button>
      <NoticeText notice={message} />
    </div>
  );
}

export function IssuedContractDetailPage() {
  const { contractId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const services = useServices();
  const client = useQueryClient();
  const detail = useQuery({ queryKey: ["admin-contract", contractId], queryFn: () => services.contract(contractId), enabled: Boolean(contractId) });
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const item = detail.data;
  const reminderDays = setting.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const [editing, setEditing] = useState(params.get("edit") === "1");
  const [notice, setNotice] = useState<Notice>(null);
  const [recalling, setRecalling] = useState(false);
  const [sealing, setSealing] = useState(false);
  const contractIdRef = useRef(contractId);
  contractIdRef.current = contractId;
  const [previewDates, setPreviewDates] = useState<{ issuedOn: string; startsOn: string; expiresOn: string } | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<(typeof CONTRACT_SEAL_RETURN_REASONS)[number]["code"]>("MISSING_COMPANY_SEAL");
  const [reasonNote, setReasonNote] = useState("");
  useEffect(() => {
    if (item && item.status !== "ISSUED" && item.status !== "PREPARED") setEditing(false);
  }, [item]);
  useEffect(() => {
    setSealing(false);
    setNotice(null);
    setReturnOpen(false);
  }, [contractId]);
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title={item?.contractNo ?? "合約"}
        description={
          item?.status === "PREPARED"
            ? "此份為尚未發出的合約草稿，業者尚不可見。"
            : undefined
        }
        actions={<Link className="text-sm text-[var(--link)] underline" to={safeReturnTo(params.get("returnTo"), "/admin/contracts")}>{params.get("returnTo") ? "取消" : "回到合約管理"}</Link>}
      />
      {detail.isLoading ? <p>載入中…</p> : null}
      {detail.error ? <ErrorText message={detail.error instanceof ClientError ? detail.error.message : "找不到合約"} /> : null}
      {item ? (
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl">{item.title}</h2>
            <Badge tone={contractStatusLabels[item.status].tone}>{adminContractStatusLabel(item.status)}</Badge>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]"><OrgLink name={item.organizationName} organizationId={item.organizationId} /></p>
          <p className="mt-3 text-sm leading-7">{statusNote(item.status)}</p>
          <p className="mt-2 text-sm text-[var(--muted)]">目前應簽署文件：第 {item.contentRevision} 版{item.status === "ISSUED" && item.downloadedContentRevision !== item.contentRevision ? "（業者尚未下載這一版）" : ""}</p>
          {item.signedAt ? <p className="mt-3 text-sm font-medium">{item.status === "PENDING_SEAL" ? "上傳日期" : "簽約日期（上傳 PDF）"}：{formatSignedDate(item.signedAt)}</p> : null}
          {item.signerName ? <p className="mt-1 text-sm text-[var(--muted)]">上傳人 {item.signerName}</p> : null}
          {item.fill?.issuedOn || item.fill?.startsOn || item.fill?.expiresOn ? (
            <p className="mt-2 text-sm">
              {item.fill?.issuedOn ? `發出日期 ${item.fill.issuedOn}` : null}
              {item.fill?.startsOn ? `${item.fill?.issuedOn ? " · " : ""}生效日期 ${item.fill.startsOn}` : null}
              {item.fill?.expiresOn ? `${item.fill?.issuedOn || item.fill?.startsOn ? " · " : ""}合約到期日 ${item.fill.expiresOn}` : null}
            </p>
          ) : null}
          {(item.status === "SIGNED" || item.status === "RENEWED") && item.expiresOn ? (
            <p className="mt-2 text-sm font-medium">
              到期日 {item.expiresOn}
              {item.fill?.expiresOn ? "" : "（缺少合約日期，暫依歷史資料相容顯示）"}
            </p>
          ) : null}
          {item.certificateValidUntil && item.expiresOn && item.certificateValidUntil !== item.expiresOn ? (
            <p className="mt-2 text-sm text-amber-800">歷史資料的證書到期日與合約到期日不一致。系統不會自動覆寫已簽署合約或已核發證書。</p>
          ) : null}
          {item.status === "PREPARED" ? (
            <p className="mt-3 text-sm text-[var(--muted)]">這份合約尚未發給業者。核帳成功後會依方案自動產生空白約。正式效期於確認用印後寫入。</p>
          ) : null}
          {item.status === "SIGNED" && item.certificateValidUntil && isExpiryDateRenewalDue(item.certificateValidUntil, new Date(), reminderDays) ? (
            <p className="mt-2 text-sm text-amber-800">證書剩餘約 {daysUntilDateOnly(item.certificateValidUntil)} 天到期，列在「續約提醒」。續約付款方式尚未定。</p>
          ) : null}
          {item.status === "RENEWED" && item.signedAt ? (() => {
            const term = consecutiveContractTerm(item.signedAt, item.expiresOn);
            return term ? (
              <p className="mt-2 text-sm text-[var(--muted)]">
                接續效期建議自舊約到期 {term.previousEndsOn} 隔日：{term.startsOn}～{term.endsOn}（審查可提早完成；新約／新證未到起算日前不算生效）。
              </p>
            ) : null;
          })() : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={async () => downloadBlob(await services.contractDocument(item.id))}>
              {item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED" ? "下載合約 PDF" : item.hasPdf ? "下載業者上傳 PDF" : "下載待蓋章 PDF"}
            </Button>
            {item.status === "ISSUED" || item.status === "PREPARED" ? (
              <Button type="button" onClick={() => { setEditing((open) => !open); setParams(editing ? {} : { edit: "1" }, { replace: true }); }}>
                {editing ? "關閉修改" : "修改合約"}
              </Button>
            ) : null}
            {item.status === "PENDING_SEAL" ? (
              <>
                <Button
                  type="button"
                  disabled={sealing}
                  onClick={async () => {
                    const startedId = item.id;
                    setSealing(true);
                    setNotice(null);
                    try {
                      await services.confirmContractSeal(item.id, { expectedVersion: item.version });
                      await client.invalidateQueries({ queryKey: ["admin-contract", startedId] });
                      await client.invalidateQueries({ queryKey: ["admin-contracts"] });
                      await invalidateWorkspaceDesk(client);
                      await client.invalidateQueries({ queryKey: ["application"] });
                      if (contractIdRef.current === startedId) setNotice("已確認用印，合約改為已簽約。");
                    } catch (error) {
                      if (contractIdRef.current === startedId) setNotice(failNotice(error instanceof ClientError ? error.message : "確認失敗"));
                    } finally {
                      if (contractIdRef.current === startedId) setSealing(false);
                    }
                  }}
                >
                  {sealing ? "處理中…" : "確認用印並簽約"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setReasonCode("MISSING_COMPANY_SEAL");
                    setReasonNote("");
                    setReturnOpen(true);
                  }}
                >
                  退回重傳
                </Button>
              </>
            ) : null}
            {item.status !== "VOID" ? (
              <Button
                type="button"
                variant="danger"
                disabled={recalling}
                onClick={async () => {
                  if (!window.confirm(`確定收回「${item.contractNo}」？廠商將看不到這份合約，也不能再上傳。之後可以重新發送正確的合約。`)) return;
                  setRecalling(true);
                  setNotice(null);
                  try {
                    await services.recallContract(item.id, { expectedVersion: item.version });
                    await client.invalidateQueries({ queryKey: ["admin-contract", item.id] });
                    await client.invalidateQueries({ queryKey: ["admin-contracts"] });
                    await client.invalidateQueries({ queryKey: ["issuable-organizations"] });
                    await invalidateWorkspaceDesk(client);
                    setEditing(false);
                    setParams({}, { replace: true });
                    setNotice("已收回。可以到發送合約再發一份。");
                  } catch (error) {
                    setNotice(failNotice(error instanceof ClientError ? error.message : "收回失敗"));
                  } finally {
                    setRecalling(false);
                  }
                }}
              >
                收回合約
              </Button>
            ) : null}
          </div>
          <NoticeText notice={notice} />
          {editing && (item.status === "ISSUED" || item.status === "PREPARED") ? (
            <ContractReviseForm
              item={item}
              onClose={() => { setEditing(false); setParams({}, { replace: true }); }}
              onSaved={(text) => { setEditing(false); setParams({}, { replace: true }); setNotice(text); }}
            />
          ) : null}
          {item.hasPdf ? (
            <>
              {item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED" ? (
                <p className="mt-3 text-sm text-[var(--muted)]">以下為確認用印後的正式合約 PDF。</p>
              ) : (
                <p className="mt-3 text-sm text-[var(--muted)]">請核對業者上傳的 PDF 用印。</p>
              )}
              <div className="mt-3">
                <ContractPdfViewer contractId={item.id} />
              </div>
            </>
          ) : (
            <ContractPreviewBody body={item.status === "PREPARED" && previewDates ? applyContractTermDatesToBody(item.body, previewDates) : item.body} status={item.status} />
          )}
          {(item.sealReturns ?? []).length > 0 ? (
            <div className="mt-4 space-y-2">
              <h3 className="font-medium">退回歷程</h3>
              {(item.sealReturns ?? []).map((row) => (
                <div key={row.id} className="space-y-1">
                  <p className="text-sm text-[var(--muted)]">
                    {formatTaipei(row.returnedAt)} · {row.returnedByName} · 第 {row.contentRevision} 版
                    {row.uploadedAt ? ` · 原上傳 ${formatTaipei(row.uploadedAt)}` : ""}
                    · {CONTRACT_SEAL_RETURN_REASONS.find((reason) => reason.code === row.reasonCode)?.label ?? row.reasonCode}
                    {row.reasonNote ? `：${row.reasonNote}` : ""}
                  </p>
                  {row.pdfFileId ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            const file = await services.contractSealReturnDocument(item.id, row.id);
                            const url = URL.createObjectURL(file.blob);
                            window.open(url, "_blank", "noopener,noreferrer");
                          } catch (error) {
                            setNotice(failNotice(error instanceof ClientError ? error.message : "無法查看退回檔"));
                          }
                        }}
                      >
                        查看當次回傳 PDF
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await downloadBlob(await services.contractSealReturnDocument(item.id, row.id));
                          } catch (error) {
                            setNotice(failNotice(error instanceof ClientError ? error.message : "無法下載退回檔"));
                          }
                        }}
                      >
                        下載當次回傳 PDF
                      </Button>
                    </div>
                  ) : <p className="text-sm text-[var(--muted)]">這次退回沒有保留原始檔。</p>}
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      ) : null}
      {returnOpen && item ? (
        <Modal title="退回重傳" onClose={() => setReturnOpen(false)}>
          <div className="space-y-3">
            <Field label="退回原因" required>
              <SelectInput value={reasonCode} onChange={(event) => setReasonCode(event.target.value as typeof reasonCode)}>
                {CONTRACT_SEAL_RETURN_REASONS.map((reason) => (
                  <option key={reason.code} value={reason.code}>{reason.label}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label="補充說明" hint="選擇其他原因時必填。">
              <TextArea value={reasonNote} onChange={(event) => setReasonNote(event.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button
                type="button"
                onClick={async () => {
                  setNotice(null);
                  try {
                    await services.returnContractSeal(item.id, { expectedVersion: item.version, reasonCode, reasonNote });
                    await client.invalidateQueries({ queryKey: ["admin-contract", item.id] });
                    await client.invalidateQueries({ queryKey: ["admin-contracts"] });
                    await client.invalidateQueries({ queryKey: ["contracts"] });
                    await invalidateWorkspaceDesk(client);
                    setReturnOpen(false);
                    setNotice("已退回，業者須重新下載並上傳。");
                  } catch (error) {
                    setNotice(failNotice(error instanceof ClientError ? error.message : "退回失敗"));
                  }
                }}
              >
                確認退回
              </Button>
              <Button type="button" variant="ghost" onClick={() => setReturnOpen(false)}>取消</Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function ContractReviseForm({
  item,
  onClose,
  onSaved,
}: {
  item: Awaited<ReturnType<Services["contract"]>>;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const services = useServices();
  const client = useQueryClient();
  const templates = useQuery({ queryKey: ["contract-templates"], queryFn: () => services.contractTemplates() });
  const paymentDesk = useQuery({ queryKey: ["payment-desk"], queryFn: () => services.paymentDesk() });
  const fill = item.fill;
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const termMonths = setting.data?.certificateTermMonths ?? 12;
  const initialDates = defaultContractDateFields({
    issuedOn: fill?.issuedOn,
    startsOn: fill?.startsOn,
    expiresOn: fill?.expiresOn,
  }, termMonths);
  const [templateId, setTemplateId] = useState(item.templateId ?? "");
  const [siteName, setSiteName] = useState(fill?.siteName ?? "");
  const [feeAmount, setFeeAmount] = useState(fill?.feeAmount ?? "");
  const [issuedOn, setIssuedOn] = useState(initialDates.issuedOn);
  const [startsOn, setStartsOn] = useState(initialDates.startsOn);
  const [expiresOn, setExpiresOn] = useState(initialDates.expiresOn);
  const [expiresTouched, setExpiresTouched] = useState(false);
  const [partyBName, setPartyBName] = useState(fill?.partyBName ?? "");
  const [partyBAddress, setPartyBAddress] = useState(fill?.partyBAddress ?? "");
  const [partyBOwner, setPartyBOwner] = useState(fill?.partyBOwner ?? "");
  const [partyBTaxId, setPartyBTaxId] = useState(fill?.partyBTaxId ?? "");
  const [checks, setChecks] = useState<Record<string, boolean>>(() => {
    const next: Record<string, boolean> = {};
    for (const group of CONTRACT_CHECKBOX_GROUPS) {
      for (const box of group.items) next[box.key] = Boolean(fill?.[box.key as keyof NonNullable<typeof fill>]);
    }
    return next;
  });
  const [productNames, setProductNames] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (let slot = 1; slot <= 7; slot += 1) {
      next[`productNameZh${slot}`] = String(fill?.[`productNameZh${slot}` as keyof NonNullable<typeof fill>] ?? "");
      next[`productNameEn${slot}`] = String(fill?.[`productNameEn${slot}` as keyof NonNullable<typeof fill>] ?? "");
    }
    return next;
  });
  const [bodySnapshot, setBodySnapshot] = useState(() => ensureContractHtml(item.body));
  const [bodyDirty, setBodyDirty] = useState(true);
  const [bodyEditorKey, setBodyEditorKey] = useState(0);
  const [message, setMessage] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const revisePayment = paymentDesk.data?.payments.find((row) => row.id === item.paymentId);
  const reviseRemittance = revisePayment?.remittance ?? remittanceFromSetting(setting.data);
  const reviseCategoryCode = resolveContractCategoryCode({
    snapshotCategoryCode: revisePayment?.applicantSnapshot?.categoryCode,
    planCategoryCode: paymentDesk.data?.plans.find((row) => row.id === revisePayment?.planId)?.categoryCode,
  });
  const currentTemplateCode = templates.data?.find((row) => row.id === item.templateId)?.code ?? null;
  const reviseTemplateCode = reviseCategoryCode ? contractTemplateCodeForCategory(reviseCategoryCode) : currentTemplateCode;
  const reviseTemplates = useMemo(
    () => templates.data?.filter((row) => !reviseTemplateCode || row.code === reviseTemplateCode) ?? [],
    [templates.data, reviseTemplateCode],
  );
  useEffect(() => {
    if (!templateId && reviseTemplates[0]) setTemplateId(reviseTemplates[0].id);
  }, [templateId, reviseTemplates]);
  const checkValue = (key: string) => Boolean(checks[key]);
  const setCheck = (key: string, checked: boolean) => setChecks((current) => applyContractCheckToggle(current, key, checked));
  const productCount = productCountFromChecks(checks);
  const selectedTemplate = reviseTemplates.find((row) => row.id === templateId) ?? templates.data?.find((row) => row.id === templateId) ?? null;
  const autoRenderedBody = useMemo(() => {
    if (!selectedTemplate) return "";
    return applyContractTermDatesToBody(applyContractRemittanceToBody(renderContractBody(selectedTemplate.body, {
      organizationName: item.organizationName,
      taxId: partyBTaxId || "",
      contractNo: item.contractNo,
      issuedOn,
      siteName,
      feeAmount,
      checkHalalKitchen: checkValue("checkHalalKitchen"),
      checkHalalRestaurant: checkValue("checkHalalRestaurant"),
      checkMuslimFriendlyRestaurant: checkValue("checkMuslimFriendlyRestaurant"),
      checkMealBreakfast: checkValue("checkMealBreakfast"),
      checkMealLunch: checkValue("checkMealLunch"),
      checkMealDinner: checkValue("checkMealDinner"),
      checkMealDrink: checkValue("checkMealDrink"),
      checkMealSnack: checkValue("checkMealSnack"),
      checkFullHalalKitchen: checkValue("checkFullHalalKitchen"),
      checkPartialKitchen: checkValue("checkPartialKitchen"),
      checkRestaurantRestroom: checkValue("checkRestaurantRestroom"),
      lodgingWithBreakfast: checkValue("lodgingWithBreakfast"),
      lodgingWithoutBreakfast: checkValue("lodgingWithoutBreakfast"),
      itemBreakfast: checkValue("itemBreakfast"),
      itemGuestRoom: checkValue("itemGuestRoom"),
      checkExperience: checkValue("checkExperience"),
      checkExperienceWithFood: checkValue("checkExperienceWithFood"),
      checkExperienceWithoutFood: checkValue("checkExperienceWithoutFood"),
      checkEnvironment: checkValue("checkEnvironment"),
      checkShop: checkValue("checkShop"),
      productFood: checkValue("productFood"),
      productNonFood: checkValue("productNonFood"),
      productCount1: checkValue("productCount1"),
      productCount2: checkValue("productCount2"),
      productCount3: checkValue("productCount3"),
      productCount4: checkValue("productCount4"),
      productCount5: checkValue("productCount5"),
      productCount6: checkValue("productCount6"),
      productCount7: checkValue("productCount7"),
      productNameZh1: productNames.productNameZh1,
      productNameEn1: productNames.productNameEn1,
      productNameZh2: productNames.productNameZh2,
      productNameEn2: productNames.productNameEn2,
      productNameZh3: productNames.productNameZh3,
      productNameEn3: productNames.productNameEn3,
      productNameZh4: productNames.productNameZh4,
      productNameEn4: productNames.productNameEn4,
      productNameZh5: productNames.productNameZh5,
      productNameEn5: productNames.productNameEn5,
      productNameZh6: productNames.productNameZh6,
      productNameEn6: productNames.productNameEn6,
      productNameZh7: productNames.productNameZh7,
      productNameEn7: productNames.productNameEn7,
      partyBName,
      partyBAddress,
      partyBOwner,
      partyBTaxId,
    }), reviseRemittance), { issuedOn, startsOn, expiresOn });
  }, [
    selectedTemplate,
    item.organizationName,
    item.contractNo,
    issuedOn,
    siteName,
    feeAmount,
    checks,
    productNames,
    partyBName,
    partyBAddress,
    partyBOwner,
    partyBTaxId,
    reviseRemittance,
  ]);
  useEffect(() => {
    if (!autoRenderedBody || bodyDirty) return;
    setBodySnapshot(autoRenderedBody);
  }, [autoRenderedBody, bodyDirty]);
  useEffect(() => {
    if (!issuedOn && !startsOn && !expiresOn) return;
    setBodySnapshot((current) => applyContractTermDatesToBody(current, { issuedOn, startsOn, expiresOn }));
    setBodyEditorKey((key) => key + 1);
  }, [issuedOn, startsOn, expiresOn]);
  const reviseRemittanceIssue = bodySnapshot.trim()
    ? contractPrepareRemittanceIssue(bodySnapshot, reviseRemittance)
    : null;
  return (
    <form
      className="mt-4 space-y-4 rounded-md border border-amber-200 bg-amber-50 p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
          const dateIssue = contractTermDateIssue({
            issuedOn,
            startsOn,
            expiresOn,
            required: item.status === "ISSUED",
          });
          if (dateIssue) {
            setMessage(failNotice(dateIssue));
            return;
          }
          const remittanceIssue = contractPrepareRemittanceIssue(bodySnapshot, reviseRemittance);
          if (remittanceIssue) {
            setMessage(failNotice(remittanceIssue));
            return;
          }
          await services.reviseContract(item.id, {
            templateId,
            expectedVersion: item.version,
            siteName,
            feeAmount,
            issuedOn,
            startsOn,
            expiresOn,
            partyBName,
            partyBAddress,
            partyBOwner,
            partyBTaxId,
            bodySnapshot: ensureContractHtml(bodySnapshot),
            checkHalalKitchen: checkValue("checkHalalKitchen"),
            checkHalalRestaurant: checkValue("checkHalalRestaurant"),
            checkMuslimFriendlyRestaurant: checkValue("checkMuslimFriendlyRestaurant"),
            checkMealBreakfast: checkValue("checkMealBreakfast"),
            checkMealLunch: checkValue("checkMealLunch"),
            checkMealDinner: checkValue("checkMealDinner"),
            checkMealDrink: checkValue("checkMealDrink"),
            checkMealSnack: checkValue("checkMealSnack"),
            checkFullHalalKitchen: checkValue("checkFullHalalKitchen"),
            checkPartialKitchen: checkValue("checkPartialKitchen"),
            checkRestaurantRestroom: checkValue("checkRestaurantRestroom"),
            lodgingWithBreakfast: checkValue("lodgingWithBreakfast"),
            lodgingWithoutBreakfast: checkValue("lodgingWithoutBreakfast"),
            itemBreakfast: checkValue("itemBreakfast"),
            itemGuestRoom: checkValue("itemGuestRoom"),
            checkExperience: checkValue("checkExperience"),
            checkExperienceWithFood: checkValue("checkExperienceWithFood"),
            checkExperienceWithoutFood: checkValue("checkExperienceWithoutFood"),
            checkEnvironment: checkValue("checkEnvironment"),
            checkShop: checkValue("checkShop"),
            productFood: checkValue("productFood"),
            productNonFood: checkValue("productNonFood"),
            productCount1: checkValue("productCount1"),
            productCount2: checkValue("productCount2"),
            productCount3: checkValue("productCount3"),
            productCount4: checkValue("productCount4"),
            productCount5: checkValue("productCount5"),
            productCount6: checkValue("productCount6"),
            productCount7: checkValue("productCount7"),
            productNameZh1: productNames.productNameZh1,
            productNameEn1: productNames.productNameEn1,
            productNameZh2: productNames.productNameZh2,
            productNameEn2: productNames.productNameEn2,
            productNameZh3: productNames.productNameZh3,
            productNameEn3: productNames.productNameEn3,
            productNameZh4: productNames.productNameZh4,
            productNameEn4: productNames.productNameEn4,
            productNameZh5: productNames.productNameZh5,
            productNameEn5: productNames.productNameEn5,
            productNameZh6: productNames.productNameZh6,
            productNameEn6: productNames.productNameEn6,
            productNameZh7: productNames.productNameZh7,
            productNameEn7: productNames.productNameEn7,
          });
          await client.invalidateQueries({ queryKey: ["admin-contract", item.id] });
          await client.invalidateQueries({ queryKey: ["admin-contracts"] });
          await invalidateWorkspaceDesk(client);
          onSaved(item.status === "ISSUED"
            ? `已更新這份合約。若業者已下載舊版，請重新下載第 ${item.contentRevision + 1} 版後再蓋章上傳。`
            : "已更新這份合約。業者下次看到的是修改後的內容。");
        } catch (error) {
          setMessage(failNotice(error instanceof ClientError ? error.message : "修改失敗"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="text-sm font-medium text-amber-950">修改這份合約</p>
      {fill ? null : <p className="text-sm">這份是較早發出的合約，沒有留下當初填的欄位。請再填一次後儲存，合約編號不會變。</p>}
      <Field label="範本版本">
        <select className="rounded-md border border-[var(--line)] bg-white px-3 py-2" value={templateId} onChange={(event) => setTemplateId(event.target.value)} required>
          <option value="">選擇版本</option>
          {reviseTemplates.map((template) => <option key={template.id} value={template.id}>{template.title} · 第 {template.revision} 版</option>)}
        </select>
      </Field>
      <Field label="驗證場域名稱"><TextInput value={siteName} onChange={(event) => setSiteName(event.target.value)} required /></Field>
      <Field label="費用總金額（新臺幣元，稅外加）"><TextInput value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} required /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="合約發出日期">
          <TextInput type="date" value={issuedOn} onChange={(event) => setIssuedOn(event.target.value)} />
        </Field>
        <Field label="合約生效日期">
          <TextInput type="date" value={startsOn} onChange={(event) => {
            const next = event.target.value;
            setStartsOn(next);
            if (!expiresTouched && next) setExpiresOn(certificateDefaultUntil(next, termMonths));
          }} />
        </Field>
        <Field label="合約到期日期">
          <TextInput type="date" value={expiresOn} onChange={(event) => { setExpiresTouched(true); setExpiresOn(event.target.value); }} />
        </Field>
      </div>
      <p className="text-sm">有效期間 {startsOn || "—"}～{expiresOn || "—"}{contractTermInclusiveDays(startsOn, expiresOn) ? ` · 共 ${contractTermInclusiveDays(startsOn, expiresOn)} 天` : ""}</p>
      <p className="text-sm text-[var(--muted)]">
        空白約階段正式起迄日可留空。確認用印後才寫入核定日與一年效期。
        {item.status === "ISSUED" ? " 若業者已下載舊版，修改後須重新下載最新版。" : ""}
      </p>
      <div className="space-y-4 text-sm">
        {CONTRACT_CHECKBOX_GROUPS.map((group) => (
          <div key={group.id} className="space-y-2 rounded-md border border-amber-100 bg-white/70 p-3">
            <p className="font-medium text-amber-950">{group.title}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {group.items.map((box) => (
                <label key={box.key} className="flex items-center gap-2">
                  <input type="checkbox" checked={checkValue(box.key)} onChange={(event) => setCheck(box.key, event.target.checked)} />
                  {box.label}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      {productCount > 0 ? (
        <div className="space-y-3 rounded-md border border-amber-100 bg-white/70 p-3">
          <p className="font-medium text-amber-950">契約產品品項（分開填寫，共 {productCount} 項）</p>
          {Array.from({ length: productCount }, (_, index) => {
            const slot = index + 1;
            return (
              <div key={slot} className="grid gap-2 sm:grid-cols-2">
                <Field label={`商品 ${slot} 中文`}>
                  <TextInput
                    value={productNames[`productNameZh${slot}`] ?? ""}
                    onChange={(event) => setProductNames((current) => ({ ...current, [`productNameZh${slot}`]: event.target.value }))}
                  />
                </Field>
                <Field label={`商品 ${slot} 英文`}>
                  <TextInput
                    value={productNames[`productNameEn${slot}`] ?? ""}
                    onChange={(event) => setProductNames((current) => ({ ...current, [`productNameEn${slot}`]: event.target.value }))}
                  />
                </Field>
              </div>
            );
          })}
        </div>
      ) : null}
      <Field label="乙方名稱"><TextInput value={partyBName} onChange={(event) => setPartyBName(event.target.value)} /></Field>
      <Field label="乙方地址"><TextInput value={partyBAddress} onChange={(event) => setPartyBAddress(event.target.value)} /></Field>
      <Field label="乙方負責人"><TextInput value={partyBOwner} onChange={(event) => setPartyBOwner(event.target.value)} /></Field>
      <Field label="乙方統一編號"><TextInput value={partyBTaxId} onChange={(event) => setPartyBTaxId(event.target.value)} /></Field>
      <div className="space-y-3 rounded-md border border-amber-100 bg-white/80 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-amber-950">完整合約全文</p>
            <p className="text-sm text-[var(--muted)]">
              微調只寫入本合約快照，不會改範本原檔。
              {bodyDirty ? "（已手動微調）" : null}
            </p>
          </div>
          <Button
            type="button"
            disabled={!autoRenderedBody}
            onClick={() => {
              setBodyDirty(false);
              setBodySnapshot(autoRenderedBody);
              setBodyEditorKey((key) => key + 1);
            }}
          >
            依欄位重新產生全文
          </Button>
        </div>
        <ContractRichEditor
          contentKey={`revise:${item.id}:${templateId}:${bodyEditorKey}`}
          value={bodySnapshot}
          onChange={(html) => {
            setBodyDirty(true);
            setBodySnapshot(html);
          }}
        />
      </div>
      {reviseRemittanceIssue ? <p className="text-sm text-[var(--danger)]">{reviseRemittanceIssue}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || !templateId || bodySnapshot.trim().length < 20 || Boolean(reviseRemittanceIssue)}>儲存修改</Button>
        <Button type="button" onClick={onClose}>取消</Button>
      </div>
      <NoticeText notice={message} />
    </form>
  );
}

function statusNote(status: ContractStatus) {
  if (status === "PREPARED") return "承辦已確認內容，業者尚不可見。核帳成功後才開放下載；此時仍可修改。";
  if (status === "ISSUED") return "這份合約已發給業者，還在等下載 PDF、蓋章後上傳。用錯範本或欄位可以直接修改；若要讓業者看不到，請收回。";
  if (status === "PENDING_SEAL") return "業者已上傳蓋章 PDF，等待確認用印。系統不會自動判定簽名或印章是否齊全，請人工核對後再確認簽約。";
  if (status === "SIGNED") return "承辦已確認用印。這份不能直接改內文；若發錯，請收回後重新發送。";
  if (status === "RENEWED") return "業者已把這份合約登記為已續約。續約費用與是否重新現場複審仍待確認。發錯可以收回後重發。";
  if (status === "NOT_RENEWED") return "業者已把這份合約登記為未續約。發錯可以收回後重發。";
  return "這份合約已從廠商端收回。廠商看不到，也不能再上傳。可以重新發送正確的合約。";
}

type IssuableOrg = Awaited<ReturnType<Services["issuableOrganizations"]>>[number];

export function IssueContractPage() {
  const services = useServices();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetOrgId = searchParams.get("organizationId") ?? "";
  const presetPaymentId = searchParams.get("paymentId") ?? "";
  const paymentIdRef = useRef(presetPaymentId);
  paymentIdRef.current = presetPaymentId;
  const fromPayment = Boolean(presetPaymentId);
  const templates = useQuery({ queryKey: ["contract-templates"], queryFn: () => services.contractTemplates() });
  const paymentDesk = useQuery({
    queryKey: ["payment-desk"],
    queryFn: () => services.paymentDesk(),
  });
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const adminContracts = useQuery({
    queryKey: ["admin-contracts", "issue-prepare"],
    queryFn: () => services.adminContracts(),
  });
  const [issueTemplateId, setIssueTemplateId] = useState("");
  const [organizationId, setOrganizationId] = useState(presetOrgId);
  const [siteName, setSiteName] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [categoryChecks, setCategoryChecks] = useState<Record<string, boolean>>({});
  const [productNames, setProductNames] = useState<Record<string, string>>({});
  const [partyBName, setPartyBName] = useState("");
  const [partyBAddress, setPartyBAddress] = useState("");
  const [partyBOwner, setPartyBOwner] = useState("");
  const [partyBTaxId, setPartyBTaxId] = useState("");
  const [bodySnapshot, setBodySnapshot] = useState("");
  const [bodyDirty, setBodyDirty] = useState(false);
  const [bodyEditorKey, setBodyEditorKey] = useState(0);
  const [message, setMessage] = useState<Notice>(null);
  const [submitting, setSubmitting] = useState(false);
  const pendingPreparePayments = useMemo(() => {
    const contracts = adminContracts.data ?? [];
    return [...(paymentDesk.data?.awaitingReconciliation ?? []), ...(paymentDesk.data?.payments ?? [])].filter((item) => {
      if (item.status !== "PAID" || (item.kind ?? "VERIFICATION") !== "VERIFICATION") return false;
      return !paymentHasOpenContract(item.id, contracts, item);
    });
  }, [paymentDesk.data?.payments, adminContracts.data]);
  // 確認合約：只認已核帳（PAID）且尚未有有效合約的付款。
  const pendingPayment = useMemo(() => {
    if (!presetPaymentId) return null;
    return pendingPreparePayments.find((item) => item.id === presetPaymentId)
      ?? [...(paymentDesk.data?.payments ?? [])].find((item) => item.id === presetPaymentId && item.status === "PAID")
      ?? null;
  }, [presetPaymentId, pendingPreparePayments, paymentDesk.data?.payments]);
  // 承辦確認合約不必打會員列表（users.manage）；單位資料以付款快照為準。
  const paymentOrg = useMemo<IssuableOrg | null>(() => {
    if (!fromPayment || !pendingPayment) return null;
    const snap = pendingPayment.applicantSnapshot;
    return {
      id: pendingPayment.organizationId,
      organizationName: snap?.organizationName ?? pendingPayment.organizationName,
      taxId: snap?.taxId ?? null,
      address: snap?.address ?? null,
      contactName: snap?.contactName ?? null,
      pendingApplications: [],
    };
  }, [fromPayment, pendingPayment]);
  const selectedOrg = paymentOrg;
  const resolvedPaymentId = pendingPayment?.id ?? "";
  useEffect(() => {
    if (presetOrgId) setOrganizationId(presetOrgId);
  }, [presetOrgId]);
  const issueCategoryCode = resolveContractCategoryCode({
    snapshotCategoryCode: pendingPayment?.applicantSnapshot?.categoryCode,
    planCategoryCode: paymentDesk.data?.plans.find((row) => row.id === pendingPayment?.planId)?.categoryCode,
  });
  const isProductIssue = issueCategoryCode === "CAT_02";
  const isTravelIssue = issueCategoryCode === "CAT_05";
  const issueCode = contractTemplateCodeForCategory(issueCategoryCode);
  const issueTemplates = useMemo(
    () => templates.data?.filter((item) => item.code === issueCode) ?? [],
    [templates.data, issueCode],
  );
  useEffect(() => {
    setIssueTemplateId(issueTemplates.find((item) => item.isActive)?.id ?? issueTemplates[0]?.id ?? "");
  }, [pendingPayment?.id, issueTemplates]);
  useEffect(() => {
    if (!pendingPayment) return;
    const snap = pendingPayment.applicantSnapshot;
    setOrganizationId(pendingPayment.organizationId);
    setFeeAmount(String(pendingPayment.amount));
    const fromSnapshot = {
      ...contractChecksFromRecord(snap?.verificationChecks),
      ...mealChecksFromLabels(snap?.meals),
    };
    setCategoryChecks(Object.values(fromSnapshot).some(Boolean) ? fromSnapshot : {});
    const venue = snap?.venueName?.trim();
    if (venue) setSiteName(venue);
    else if (isProductIssue || isTravelIssue) setSiteName(snap?.organizationName ?? pendingPayment.organizationName);
    else setSiteName(snap?.organizationName ?? "");
    setPartyBName(snap?.organizationName ?? pendingPayment.organizationName);
    setPartyBAddress(snap?.address ?? "");
    setPartyBOwner(snap?.contactName ?? "");
    setPartyBTaxId(snap?.taxId ?? "");
    const names: Record<string, string> = {};
    (snap?.productItems ?? []).forEach((item, index) => {
      const slot = index + 1;
      names[`productNameZh${slot}`] = item.zh;
      names[`productNameEn${slot}`] = item.en;
    });
    setProductNames(names);
  }, [pendingPayment?.id, isProductIssue, isTravelIssue]);
  const checkValue = (key: string) => Boolean(categoryChecks[key]);
  const setCheck = (key: string, checked: boolean) => setCategoryChecks((current) => applyContractCheckToggle(current, key, checked));
  const productCount = productCountFromChecks(categoryChecks);
  const checksFromApplicant = Object.values(categoryChecks).some(Boolean);
  const selectedTemplate = issueTemplates.find((item) => item.id === issueTemplateId) ?? null;
  const issueRemittance = pendingPayment?.remittance ?? remittanceFromSetting(setting.data);
  const autoRenderedBody = useMemo(() => {
    if (!selectedTemplate || !selectedOrg) return "";
    return applyContractTermDatesToBody(applyContractRemittanceToBody(renderContractBody(selectedTemplate.body, {
      organizationName: selectedOrg.organizationName,
      taxId: selectedOrg.taxId ?? "",
      contractNo: "（確認後產生）",
      // 確認內容階段起算日留空；複審通過隔日才寫入。
      issuedOn: "",
      siteName,
      feeAmount,
      checkHalalKitchen: checkValue("checkHalalKitchen"),
      checkHalalRestaurant: checkValue("checkHalalRestaurant"),
      checkMuslimFriendlyRestaurant: checkValue("checkMuslimFriendlyRestaurant"),
      checkMealBreakfast: checkValue("checkMealBreakfast"),
      checkMealLunch: checkValue("checkMealLunch"),
      checkMealDinner: checkValue("checkMealDinner"),
      checkMealDrink: checkValue("checkMealDrink"),
      checkMealSnack: checkValue("checkMealSnack"),
      checkFullHalalKitchen: checkValue("checkFullHalalKitchen"),
      checkPartialKitchen: checkValue("checkPartialKitchen"),
      checkRestaurantRestroom: checkValue("checkRestaurantRestroom"),
      lodgingWithBreakfast: checkValue("lodgingWithBreakfast"),
      lodgingWithoutBreakfast: checkValue("lodgingWithoutBreakfast"),
      itemBreakfast: checkValue("itemBreakfast"),
      itemGuestRoom: checkValue("itemGuestRoom"),
      checkExperience: checkValue("checkExperience"),
      checkExperienceWithFood: checkValue("checkExperienceWithFood"),
      checkExperienceWithoutFood: checkValue("checkExperienceWithoutFood"),
      checkEnvironment: checkValue("checkEnvironment"),
      checkShop: checkValue("checkShop"),
      productFood: checkValue("productFood"),
      productNonFood: checkValue("productNonFood"),
      productCount1: checkValue("productCount1"),
      productCount2: checkValue("productCount2"),
      productCount3: checkValue("productCount3"),
      productCount4: checkValue("productCount4"),
      productCount5: checkValue("productCount5"),
      productCount6: checkValue("productCount6"),
      productCount7: checkValue("productCount7"),
      productNameZh1: productNames.productNameZh1,
      productNameEn1: productNames.productNameEn1,
      productNameZh2: productNames.productNameZh2,
      productNameEn2: productNames.productNameEn2,
      productNameZh3: productNames.productNameZh3,
      productNameEn3: productNames.productNameEn3,
      productNameZh4: productNames.productNameZh4,
      productNameEn4: productNames.productNameEn4,
      productNameZh5: productNames.productNameZh5,
      productNameEn5: productNames.productNameEn5,
      productNameZh6: productNames.productNameZh6,
      productNameEn6: productNames.productNameEn6,
      productNameZh7: productNames.productNameZh7,
      productNameEn7: productNames.productNameEn7,
      partyBName: partyBName || selectedOrg.organizationName,
      partyBAddress: partyBAddress || selectedOrg.address || "",
      partyBOwner: partyBOwner || selectedOrg.contactName || "",
      partyBTaxId: partyBTaxId || selectedOrg.taxId || "",
    }), issueRemittance), { issuedOn: "", startsOn: "", expiresOn: "" });
  }, [
    selectedTemplate,
    selectedOrg,
    siteName,
    feeAmount,
    categoryChecks,
    productNames,
    partyBName,
    partyBAddress,
    partyBOwner,
    partyBTaxId,
    issueRemittance,
  ]);
  useEffect(() => {
    // 換付款／範本時重開全文；微調過則保留，直到按「依欄位重新產生」。
    setBodyDirty(false);
    setBodyEditorKey((key) => key + 1);
  }, [pendingPayment?.id, issueTemplateId]);
  useEffect(() => {
    if (!autoRenderedBody || bodyDirty) return;
    setBodySnapshot(autoRenderedBody);
  }, [autoRenderedBody, bodyDirty]);
  const issueRemittanceIssue = (bodySnapshot || autoRenderedBody).trim()
    ? contractPrepareRemittanceIssue(bodySnapshot || autoRenderedBody, issueRemittance)
    : null;
  const loading = paymentDesk.isLoading || adminContracts.isLoading;
  const loadError = paymentDesk.error ?? adminContracts.error;
  const prepareAlreadyDone = fromPayment
    && paymentDesk.isFetched
    && adminContracts.isFetched
    && Boolean(presetPaymentId)
    && !pendingPreparePayments.some((item) => item.id === presetPaymentId)
    && Boolean([...(paymentDesk.data?.awaitingReconciliation ?? []), ...(paymentDesk.data?.payments ?? [])].some((item) => item.id === presetPaymentId && (item.status === "PAID" || item.status === "PAID_PENDING")));
  const prepareMissing = fromPayment && paymentDesk.isFetched && !pendingPayment && !prepareAlreadyDone;

  if (!fromPayment) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="補產空白合約"
        />
        {loading ? <p>載入中…</p> : null}
        {!loading && loadError ? (
          <ErrorText message={loadError instanceof ClientError ? loadError.message : "無法載入待補產合約，請重新整理。"} />
        ) : null}
        {!loading && !loadError && pendingPreparePayments.length === 0 ? (
          <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
            <p className="font-medium text-[var(--ink)]">目前沒有需要補產空白合約的案件</p>
            <p className="leading-6 text-[var(--muted)]">核帳成功後會依方案自動產生空白約。這裡只處理產檔失敗的案件。</p>
            <Link className="btn btn-primary inline-block rounded-md px-3 py-2 no-underline" to="/admin/contracts">回合約管理</Link>
          </div>
        ) : null}
        {!loading && !loadError && pendingPreparePayments.length > 0 ? (
          <Card>
            <DataTable columns={["業者", "方案／類別", "金額", "核帳時間", "承辦", "操作"]}>
              {pendingPreparePayments.map((row) => (
                <PreparePaymentRow key={row.id} row={row} />
              ))}
            </DataTable>
          </Card>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="補產空白合約"
        description="正式發出日與起迄日留空，待確認用印後再寫入。"
        actions={<Link to={safeReturnTo(searchParams.get("returnTo"), "/admin/contracts")} className="btn rounded-md px-3 py-2 text-sm no-underline">{searchParams.get("returnTo") ? "取消" : "回合約管理"}</Link>}
      />
      {prepareMissing ? (
        <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
          <p className="font-medium text-[var(--ink)]">這筆付款不存在或尚未核帳</p>
          <Link className="btn btn-primary inline-block rounded-md px-3 py-2 no-underline" to="/admin/contracts/issue">回補產清單</Link>
        </div>
      ) : null}
      {prepareAlreadyDone ? (
        <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
          <p className="font-medium text-[var(--ink)]">這筆付款已有空白合約</p>
          <Link className="btn btn-primary inline-block rounded-md px-3 py-2 no-underline" to="/admin/contracts">回合約管理</Link>
        </div>
      ) : null}
      {loading ? <p>載入中…</p> : null}
      {!loading && loadError ? (
          <ErrorText message={loadError instanceof ClientError ? loadError.message : "無法載入待補產合約，請重新整理。"} />
      ) : null}
      {!loading && !loadError && pendingPayment && selectedOrg ? (
      <>
      <Card>
        <SectionHeader
          title="方案摘要"
          hint={`${pendingPayment.planName} · ${pendingPayment.amount === 0 ? "免費" : formatTwd(pendingPayment.amount)}${pendingPayment.applicantSnapshot?.planSummaryLabel ? ` · ${pendingPayment.applicantSnapshot.planSummaryLabel}` : ""}${issueCategoryCode ? ` · ${issueCategoryCode}` : ""}${pendingPayment.assignedOfficerName ? ` · 承辦 ${pendingPayment.assignedOfficerName}` : ""}`}
        />
        <form className="mt-4 space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          setSubmitting(true);
          const startedPaymentId = presetPaymentId;
          try {
            const remittanceIssue = contractPrepareRemittanceIssue(bodySnapshot || autoRenderedBody, issueRemittance);
            if (remittanceIssue) {
              setMessage(failNotice(remittanceIssue));
              return;
            }
            const created = await services.issueContract({
              organizationId,
              templateId: issueTemplateId,
              applicationId: null,
              paymentId: resolvedPaymentId || null,
              siteName,
              feeAmount,
              checkHalalKitchen: checkValue("checkHalalKitchen"),
              checkHalalRestaurant: checkValue("checkHalalRestaurant"),
              checkMuslimFriendlyRestaurant: checkValue("checkMuslimFriendlyRestaurant"),
              checkMealBreakfast: checkValue("checkMealBreakfast"),
              checkMealLunch: checkValue("checkMealLunch"),
              checkMealDinner: checkValue("checkMealDinner"),
              checkMealDrink: checkValue("checkMealDrink"),
              checkMealSnack: checkValue("checkMealSnack"),
              checkFullHalalKitchen: checkValue("checkFullHalalKitchen"),
              checkPartialKitchen: checkValue("checkPartialKitchen"),
              checkRestaurantRestroom: checkValue("checkRestaurantRestroom"),
              lodgingWithBreakfast: checkValue("lodgingWithBreakfast"),
              lodgingWithoutBreakfast: checkValue("lodgingWithoutBreakfast"),
              itemBreakfast: checkValue("itemBreakfast"),
              itemGuestRoom: checkValue("itemGuestRoom"),
              checkExperience: checkValue("checkExperience"),
              checkExperienceWithFood: checkValue("checkExperienceWithFood"),
              checkExperienceWithoutFood: checkValue("checkExperienceWithoutFood"),
              checkEnvironment: checkValue("checkEnvironment"),
              checkShop: checkValue("checkShop"),
              productFood: checkValue("productFood"),
              productNonFood: checkValue("productNonFood"),
              productCount1: checkValue("productCount1"),
              productCount2: checkValue("productCount2"),
              productCount3: checkValue("productCount3"),
              productCount4: checkValue("productCount4"),
              productCount5: checkValue("productCount5"),
              productCount6: checkValue("productCount6"),
              productCount7: checkValue("productCount7"),
              productNameZh1: productNames.productNameZh1,
              productNameEn1: productNames.productNameEn1,
              productNameZh2: productNames.productNameZh2,
              productNameEn2: productNames.productNameEn2,
              productNameZh3: productNames.productNameZh3,
              productNameEn3: productNames.productNameEn3,
              productNameZh4: productNames.productNameZh4,
              productNameEn4: productNames.productNameEn4,
              productNameZh5: productNames.productNameZh5,
              productNameEn5: productNames.productNameEn5,
              productNameZh6: productNames.productNameZh6,
              productNameEn6: productNames.productNameEn6,
              productNameZh7: productNames.productNameZh7,
              productNameEn7: productNames.productNameEn7,
              partyBName,
              partyBAddress,
              partyBOwner,
              partyBTaxId,
              bodySnapshot: ensureContractHtml(bodySnapshot),
            });
            await client.invalidateQueries({ queryKey: ["admin-contracts"] });
            await client.invalidateQueries({ queryKey: ["issuable-organizations"] });
            await client.invalidateQueries({ queryKey: ["payment-desk"] });
            await invalidateWorkspaceDesk(client);
            setMessage("空白合約已產生，業者可下載後用印。");
            if (paymentIdRef.current === startedPaymentId) {
              navigate("/admin/contracts");
            }
          } catch (error) {
            setMessage(failNotice(error instanceof ClientError ? error.message : "確認失敗"));
          } finally {
            setSubmitting(false);
          }
        }}>
          <div className="flex flex-wrap items-end gap-3">
            <Field group label="業者（已核帳待確認）">
              <div className="min-w-[16rem] rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm">
                <OrgLink name={selectedOrg.organizationName} organizationId={selectedOrg.id} />
                {selectedOrg.taxId ? ` · ${selectedOrg.taxId}` : ""}
              </div>
            </Field>
            <Field label="範本版本">
              <select className="rounded-md border border-[var(--line)] bg-white px-3 py-2" value={issueTemplateId} onChange={(event) => setIssueTemplateId(event.target.value)} required>
                <option value="">選擇版本</option>
                {issueTemplates.map((item) => <option key={item.id} value={item.id}>{item.title} · 第 {item.revision} 版</option>)}
              </select>
              {templates.isSuccess && !issueTemplates.length ? <ErrorText message="找不到此類別的合約範本，請先確認範本設定。" /> : null}
            </Field>
          </div>
          <p className="text-sm text-[var(--muted)]">
            類別、方案金額、驗證勾選與單位資料已依選方案快照帶入，可再調整。下方會帶出完整合約；微調只影響本合約，不會改範本原檔。
          </p>
          <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-medium text-amber-950">黃底欄位（承辦確認／可改）</p>
            <Field
              label={isTravelIssue ? "旅行社名稱" : "驗證場域名稱"}
              hint={isTravelIssue ? "公版合約「名稱」欄；已依單位／選方案帶入，可再改。" : "已依選方案場域名稱帶入，可再改。"}
            >
              <TextInput value={siteName} onChange={(event) => setSiteName(event.target.value)} required />
            </Field>
            <Field label="費用總金額（新臺幣元，稅外加）" hint="已依此筆方案金額帶入，可再修改。">
              <TextInput value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} required />
            </Field>
            {isTravelIssue ? (
              <p className="rounded-md border border-amber-100 bg-white/70 p-3 text-sm text-amber-950">
                旅行社公版合約項目固定為「從業人員所開立之穆斯林旅遊行程產品」，無需另勾場域細項。
              </p>
            ) : (
            <div className="space-y-4 text-sm">
              <p className="font-medium">
                {checksFromApplicant
                  ? "驗證類別／項目勾選（已由業者選方案／申請時勾選，可再調整）"
                  : "驗證類別／項目勾選（業者尚未勾選時請自行勾選）"}
              </p>
              {CONTRACT_CHECKBOX_GROUPS.map((group) => (
                <div key={group.id} className="space-y-2 rounded-md border border-amber-100 bg-white/70 p-3">
                  <p className="font-medium text-amber-950">{group.title}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {group.items.map((item) => (
                      <label key={item.key} className="flex items-center gap-2">
                        <input type="checkbox" checked={checkValue(item.key)} onChange={(event) => setCheck(item.key, event.target.checked)} />
                        {item.label}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            )}
            {productCount > 0 ? (
              <div className="space-y-3 rounded-md border border-amber-100 bg-white/70 p-3">
                <p className="font-medium text-amber-950">契約產品品項（分開填寫，共 {productCount} 項）</p>
                {Array.from({ length: productCount }, (_, index) => {
                  const slot = index + 1;
                  return (
                    <div key={slot} className="grid gap-2 sm:grid-cols-2">
                      <Field label={`商品 ${slot} 中文`}>
                        <TextInput
                          value={productNames[`productNameZh${slot}`] ?? ""}
                          onChange={(event) => setProductNames((current) => ({ ...current, [`productNameZh${slot}`]: event.target.value }))}
                        />
                      </Field>
                      <Field label={`商品 ${slot} 英文`}>
                        <TextInput
                          value={productNames[`productNameEn${slot}`] ?? ""}
                          onChange={(event) => setProductNames((current) => ({ ...current, [`productNameEn${slot}`]: event.target.value }))}
                        />
                      </Field>
                    </div>
                  );
                })}
              </div>
            ) : null}
            <Field label="乙方名稱"><TextInput value={partyBName} onChange={(event) => setPartyBName(event.target.value)} /></Field>
            <Field label="乙方地址"><TextInput value={partyBAddress} onChange={(event) => setPartyBAddress(event.target.value)} /></Field>
            <Field label="乙方負責人"><TextInput value={partyBOwner} onChange={(event) => setPartyBOwner(event.target.value)} /></Field>
            <Field label="乙方統一編號"><TextInput value={partyBTaxId} onChange={(event) => setPartyBTaxId(event.target.value)} /></Field>
          </div>
          <div className="space-y-3 rounded-md border border-[var(--line)] bg-[var(--panel)] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-[var(--ink)]">完整合約全文</p>
                <p className="text-sm text-[var(--muted)]">
                  已依範本與上方欄位帶出。可直接改文字後確認；不會寫回合約範本原檔。
                  {bodyDirty ? "（已手動微調；改黃底欄位不會自動覆寫，除非按重新產生）" : null}
                </p>
              </div>
              <Button
                type="button"
                disabled={!autoRenderedBody}
                onClick={() => {
                  setBodyDirty(false);
                  setBodySnapshot(autoRenderedBody);
                  setBodyEditorKey((key) => key + 1);
                }}
              >
                依欄位重新產生全文
              </Button>
            </div>
            {bodySnapshot ? (
              <ContractRichEditor
                contentKey={`issue:${pendingPayment.id}:${issueTemplateId}:${bodyEditorKey}`}
                value={bodySnapshot}
                onChange={(html) => {
                  setBodyDirty(true);
                  setBodySnapshot(html);
                }}
                placeholder="完整合約內容會顯示於此，可微調後確認。"
              />
            ) : (
              <p className="text-sm text-[var(--muted)]">請選擇範本並確認黃底欄位後，完整合約會出現於此。</p>
            )}
            <div>
              <p className="mb-2 text-sm text-[var(--muted)]">預覽（確認用印前不含業主大小章）</p>
              <ContractBodyView body={bodySnapshot || autoRenderedBody} />
            </div>
          </div>
          {issueRemittanceIssue ? <p className="text-sm text-[var(--danger)]">{issueRemittanceIssue}</p> : null}
          <p className="text-sm text-[var(--muted)]">
            產生後業者即可下載空白約用印。正式發出日與起迄日於確認用印後寫入。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={submitting || !organizationId || !selectedTemplate || !siteName.trim() || !feeAmount.trim() || !resolvedPaymentId || bodySnapshot.trim().length < 20 || Boolean(issueRemittanceIssue)}>
              {submitting ? "處理中…" : "產生空白合約"}
            </Button>
            <Link className="btn rounded-md px-3 py-2 text-sm no-underline" to={safeReturnTo(searchParams.get("returnTo"), "/admin/contracts")}>取消</Link>
          </div>
        </form>
        <NoticeText notice={message} />
      </Card>
      </>
      ) : null}
    </div>
  );
}

function PreparePaymentRow({ row }: { row: PaymentItem }) {
  const snap = row.applicantSnapshot;
  const category = snap?.planSummaryLabel
    || [snap?.categoryCode, snap?.identityLabel, snap?.sizeLabel].filter(Boolean).join(" · ")
    || "—";
  return (
    <tr className={tableRowClass}>
      <td className="min-w-[10rem] p-3 font-medium">
        <OrgLink name={row.organizationName} organizationId={row.organizationId} />
      </td>
      <td className="min-w-[12rem] p-3">
        <div>{row.planName}</div>
        <div className="text-sm text-[var(--muted)]">{category}</div>
      </td>
      <td className="p-3 whitespace-nowrap">{row.amount === 0 ? "免費" : formatTwd(row.amount)}</td>
      <td className="p-3 whitespace-nowrap">{formatTaipei(row.accountingConfirmedAt ?? row.paidAt)}</td>
      <td className="p-3 whitespace-nowrap">{row.assignedOfficerName ?? "—"}</td>
      <td className="p-3">
        <Link
          className="btn btn-primary inline-block rounded-md px-3 py-1.5 text-sm no-underline"
          to={`/admin/contracts/issue?organizationId=${row.organizationId}&paymentId=${row.id}`}
        >
          補產空白合約
        </Link>
      </td>
    </tr>
  );
}

function ContractSealUploadCard({ onMessage }: { onMessage?: (message: Notice) => void }) {
  const services = useServices();
  const client = useQueryClient();
  const seals = useQuery({ queryKey: ["contract-seals"], queryFn: () => services.contractSeals() });
  const [message, setMessage] = useState<Notice>(null);
  const upload = async (kind: "company" | "person", file: File | undefined) => {
    if (!file) return;
    try {
      await services.uploadContractSeal(kind, file);
      const next = kind === "company" ? "公司大章已儲存" : "負責人小章已儲存";
      setMessage(next);
      onMessage?.(next);
      await client.invalidateQueries({ queryKey: ["contract-seals"] });
    } catch (error) {
      const next = failNotice(error instanceof ClientError ? error.message : "上傳失敗");
      setMessage(next);
      onMessage?.(next);
    }
  };
  return (
    <Card>
      <p className="mb-4 text-sm text-[var(--muted)]">只接受 JPEG／PNG。</p>
      {seals.isLoading ? <p>載入中…</p> : null}
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="text-lg font-medium">公司大章</h2>
          {seals.data?.companySealUrl ? (
            <img src={seals.data.companySealUrl} alt="公司大章" className="mt-3 h-36 w-36 object-contain" />
          ) : (
            <p className="mt-3 text-sm text-[var(--muted)]">尚未上傳</p>
          )}
          <label className="btn mt-3 inline-flex cursor-pointer rounded-md px-3.5 py-2 text-sm font-medium">
            上傳大章
            <input
              className="hidden"
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void upload("company", file);
              }}
            />
          </label>
        </div>
        <div>
          <h2 className="text-lg font-medium">負責人小章</h2>
          {seals.data?.personSealUrl ? (
            <img src={seals.data.personSealUrl} alt="負責人小章" className="mt-3 h-28 w-28 object-contain" />
          ) : (
            <p className="mt-3 text-sm text-[var(--muted)]">尚未上傳</p>
          )}
          <label className="btn mt-3 inline-flex cursor-pointer rounded-md px-3.5 py-2 text-sm font-medium">
            上傳小章
            <input
              className="hidden"
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void upload("person", file);
              }}
            />
          </label>
        </div>
      </div>
      <NoticeText notice={message} />
    </Card>
  );
}

export function ContractSealsPage() {
  return (
    <div className="space-y-4">
      <TemplateShortcutBar />
      <AdminPageHeader title="大小章" />
      <ContractSealUploadCard />
    </div>
  );
}

export function ContractTemplatesPage() {
  const services = useServices();
  const client = useQueryClient();
  const templates = useQuery({ queryKey: ["contract-templates"], queryFn: () => services.contractTemplates() });
  const [editor, setEditor] = useState<ContractTemplateItem | null>(null);
  const [historyCode, setHistoryCode] = useState<string | null>(null);
  const [sealsOpen, setSealsOpen] = useState(false);
  const [message, setMessage] = useState<Notice>(null);
  const rows = [...(templates.data ?? [])].sort((left, right) => left.title.localeCompare(right.title, "zh-Hant") || right.revision - left.revision);
  useEffect(() => {
    if (!editor) return;
    const fresh = templates.data?.find((item) => item.id === editor.id);
    if (fresh && fresh !== editor) setEditor(fresh);
  }, [templates.data, editor]);
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["contract-templates"] });
  };
  return (
    <div className="space-y-4">
      <TemplateShortcutBar />
      <AdminPageHeader title="合約範本" />
      <NoticeText notice={message} />
      {sealsOpen ? <ContractSealUploadCard onMessage={setMessage} /> : null}
      <div>
        <h2 className="text-lg font-medium">範本管理</h2>
      </div>
      {templates.isLoading ? <p>載入中…</p> : null}
      <div className="grid gap-4">
        {OFFICIAL_CONTRACT_TEMPLATE_CODES.map((code) => {
          const versions = rows.filter((item) => item.code === code);
          const active = versions.find((item) => item.isActive) ?? versions[0] ?? null;
          const meta = OFFICIAL_CONTRACT_TEMPLATE_META[code];
          return (
            <Card key={code}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-medium">{active?.title ?? meta.title}</h3>
                  <p className="mt-1 text-sm text-[var(--muted)]">{meta.appliesTo}</p>
                  <p className="mt-1 text-sm">{active ? `使用中：第 ${active.revision} 版` : "尚未建立範本"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={!active} onClick={() => active && setEditor(active)}>預覽範本</Button>
                  <Button type="button" disabled={!active} onClick={() => active && setEditor(active)}>新增版本</Button>
                  <Button type="button" disabled={versions.length === 0} onClick={() => setHistoryCode(historyCode === code ? null : code)}>歷史版本</Button>
                  <Button type="button" onClick={() => setSealsOpen((open) => !open)}>{sealsOpen ? "收起大小章" : "大小章上傳"}</Button>
                </div>
              </div>
              {historyCode === code ? (
                <ul className="mt-4 space-y-2 text-sm">
                  {versions.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-3">
                      <span>第 {item.revision} 版{item.isActive ? "（使用中）" : ""} · {formatTaipei(item.updatedAt)}</span>
                      <button type="button" className="text-[var(--link)] underline" onClick={() => setEditor(item)}>預覽</button>
                      {!item.isActive ? (
                        <button
                          type="button"
                          className="text-[var(--link)] underline"
                          onClick={async () => {
                            try {
                              await services.activateContractTemplate(item.id);
                              setMessage(`已改用第 ${item.revision} 版`);
                              await refresh();
                            } catch (error) {
                              setMessage(failNotice(error instanceof ClientError ? error.message : "無法啟用這一版"));
                            }
                          }}
                        >
                          設為使用中
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          );
        })}
      </div>
      {rows.some((item) => !isOfficialContractTemplateCode(item.code)) ? (
        <Card>
          <h3 className="text-lg font-medium">舊的非正式範本</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">這些範本不能用於發約。已發出的合約仍保留當時快照。</p>
          <ul className="mt-3 space-y-2 text-sm">
            {rows.filter((item) => !isOfficialContractTemplateCode(item.code)).map((item) => (
              <li key={item.id}>{item.title} · {item.code} · 第 {item.revision} 版</li>
            ))}
          </ul>
        </Card>
      ) : null}
      {editor ? (
        <ContractTemplateEditorModal
          template={editor}
          onClose={() => setEditor(null)}
          onMessage={setMessage}
          onSaved={async () => {
            await refresh();
            setEditor(null);
          }}
          onVersionSaved={async (created) => {
            setMessage(`已新增第 ${created.revision} 版`);
            await refresh();
            setEditor(created);
          }}
        />
      ) : null}
    </div>
  );
}

function ContractTemplateEditorModal({
  template,
  onClose,
  onMessage,
  onSaved,
  onVersionSaved,
}: {
  template: ContractTemplateItem;
  onClose: () => void;
  onMessage: (message: Notice) => void;
  onSaved: () => Promise<void>;
  onVersionSaved: (created: ContractTemplateItem) => Promise<void>;
}) {
  const services = useServices();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const [title, setTitle] = useState(template.title);
  const [body, setBody] = useState(ensureContractHtml(template.body));
  const [expectedVersion, setExpectedVersion] = useState(template.version);
  const [busy, setBusy] = useState(false);
  const previewRemittance = remittanceFromSetting(setting.data);
  const previewBody = applyContractRemittanceToBody(body, previewRemittance);
  const previewIssue = setting.data ? contractPrepareRemittanceIssue(body, previewRemittance) : null;
  useEffect(() => {
    setTitle(template.title);
    setBody(ensureContractHtml(template.body));
    setExpectedVersion(template.version);
  }, [template]);
  return (
    <Modal title="編輯範本" onClose={onClose} wide>
      <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
        <p className="text-sm text-[var(--muted)]">收款資料請插入 {"{{bankName}}"}、{"{{branchName}}"}、{"{{bankCode}}"}、{"{{accountNo}}"}、{"{{accountName}}"}。</p>
        <Field label="標題"><TextInput value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
        <Field group label="內文排版">
          <ContractRichEditor
            contentKey={`${template.id}:${template.revision}:${template.version}`}
            value={body}
            onChange={setBody}
            showSealPositioning
          />
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={busy || !title.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                const html = ensureContractHtml(body);
                await services.saveContractTemplate(template.id, { title, body: html, expectedVersion });
                onMessage("這一版已儲存");
                await onSaved();
              } catch (error) {
                onMessage(failNotice(error instanceof ClientError ? error.message : "儲存失敗"));
              } finally {
                setBusy(false);
              }
            }}
          >
            儲存這一版
          </Button>
          <Button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const created = await services.createContractTemplateVersion(template.id, { title, body: ensureContractHtml(body) });
                  await onVersionSaved(created);
                } catch (error) {
                  onMessage(failNotice(error instanceof ClientError ? error.message : "新增版本失敗"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              另存新版
            </Button>
        </div>
        <div className="border-t border-[var(--line)] pt-4">
          <h3 className="text-lg font-medium">預覽</h3>
          <p className="mb-2 text-sm text-[var(--muted)]">預覽會帶入目前全域設定的收款資料。正式案件合約優先使用該案繳費單快照。大小章位置請在上方內文排版調整。</p>
          {previewIssue ? <p className="mb-2 text-sm text-[var(--danger)]">{previewIssue}</p> : null}
          <ContractBodyViewWithSeals body={previewBody} />
        </div>
      </div>
    </Modal>
  );
}

export function ReportsPage() {
  const services = useServices();
  const [part, setPart] = useState("built");
  return (
    <div className="space-y-6">
      <AdminPageHeader title="報表" />
      <SectionNav items={[{ id: "built", label: "既有報表" }, { id: "custom", label: "自訂報表" }]} value={part} onChange={setPart} />
      {part === "built" ? (
        <>
          <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] text-[var(--muted)]"><tr><th className="p-3 font-medium">報表</th><th className="p-3 font-medium">欄位</th><th className="p-3 font-medium">狀態</th></tr></thead>
              <tbody>
                {standardReports.map((report) => (
                  <tr key={report.name} className="border-t border-[var(--line)]">
                    <td className="p-3">{report.name}</td>
                    <td className="p-3">{report.fields}</td>
                    <td className="p-3">{report.ready ? "可匯出現有資料" : "待資料齊全"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={async () => downloadText("applications.csv", await services.exportApplications())}>下載案件進度 CSV</Button>
            <Link to="/admin/imports">資料匯入</Link>
          </div>
        </>
      ) : <CustomReports />}
    </div>
  );
}

function emptyPicked(): Record<ReportSource, string[]> {
  return { APPLICATION: [], ORGANIZATION: [], ENROLLMENT: [], CONTRACT: [] };
}

function pickedFrom(report: SavedReport | null) {
  const picked = emptyPicked();
  for (const selection of report?.selections ?? []) picked[selection.source] = [...selection.fieldKeys];
  return picked;
}

function selectionsFrom(picked: Record<ReportSource, string[]>) {
  return REPORT_SOURCES.map((item) => ({ source: item.key, fieldKeys: picked[item.key] })).filter((item) => item.fieldKeys.length > 0);
}

function CustomReports() {
  const services = useServices();
  const queryClient = useQueryClient();
  const reports = useQuery({ queryKey: ["saved-reports"], queryFn: () => services.savedReports() });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [source, setSource] = useState<ReportSource>("APPLICATION");
  const [picked, setPicked] = useState(emptyPicked);
  const [chartKind, setChartKind] = useState<SavedReport["chartKind"]>("table");
  const [chartField, setChartField] = useState("");
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [saved, setSaved] = useState<SavedReport | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState("");
  const selections = selectionsFrom(picked);
  const preview = useQuery({
    queryKey: ["report-preview", selections],
    queryFn: () => services.previewReport({ selections }),
    enabled: selections.length > 0,
  });
  const fields = reportFieldsFor(source);
  const fieldOptions = selections.flatMap((selection) => selection.fieldKeys.map((key) => {
    const field = reportFieldsFor(selection.source).find((item) => item.key === key);
    return { id: reportFieldId(selection.source, key), label: `${sourceLabel(selection.source)}／${field?.label ?? key}` };
  }));

  function load(report: SavedReport | null) {
    setSelectedId(report?.id ?? null);
    setName(report?.name ?? "");
    setPicked(pickedFrom(report));
    setChartKind(report?.chartKind ?? "table");
    setChartField(report?.chartField ?? "");
    setVersion(report?.version);
    setSaved(report);
    setMessage("");
    setError("");
  }

  async function save() {
    setError("");
    setMessage("");
    if (!name.trim() || selections.length === 0) {
      setError("請填名稱，並至少在一個來源勾選欄位");
      return;
    }
    const field = fieldOptions.some((option) => option.id === chartField) ? chartField : (fieldOptions[0]?.id ?? "");
    try {
      const next = await services.saveReport({ name, selections, chartKind, chartField: field, expectedVersion: version }, selectedId ?? undefined);
      setSelectedId(next.id);
      setVersion(next.version);
      setChartField(next.chartField);
      setSaved(next);
      setMessage("已儲存。離開這一頁再回來，欄位和圖表還在。");
      await queryClient.invalidateQueries({ queryKey: ["saved-reports"] });
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "儲存失敗");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div className="space-y-2">
        <Button onClick={() => load(null)}>＋ 新增報表</Button>
        {(reports.data ?? []).map((report) => (
          <button key={report.id} className={`btn block w-full rounded-md px-3 py-2 text-left text-sm ${selectedId === report.id ? "is-selected" : ""}`} type="button" onClick={() => load(report)}>
            {report.name}
          </button>
        ))}
        {reports.data?.length === 0 ? <p className="text-sm text-[var(--muted)]">還沒有自訂報表。</p> : null}
      </div>
      <div className="space-y-4">
        <Card className="space-y-4">
          <Field label="報表名稱"><TextInput value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <SectionNav
            items={REPORT_SOURCES.map((item) => ({ id: item.key, label: picked[item.key].length ? `${item.label}（${picked[item.key].length}）` : item.label }))}
            value={source}
            onChange={(next) => setSource(next as ReportSource)}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked[source].includes(field.key)}
                  onChange={(event) => setPicked((current) => ({
                    ...current,
                    [source]: event.target.checked ? [...current[source], field.key] : current[source].filter((key) => key !== field.key),
                  }))}
                />
                {field.label}
              </label>
            ))}
          </div>
          <p className="text-sm text-[var(--muted)]">換到下一個來源時，前面勾過的欄位會留著。密碼、登入憑證、簽名圖檔與合約全文不能選。案件只包含這個帳號看得到的案件。</p>
          {error ? <ErrorText message={error} /> : null}
          <NoticeText notice={message} />
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void save()}>儲存</Button>
            <Button disabled={!saved} onClick={async () => { if (!saved) return; downloadText(`${saved.name}.csv`, await services.exportReport(saved.id)); }}>下載 CSV</Button>
            <Button variant="danger" disabled={!saved} onClick={async () => {
              if (!saved || !confirmDelete(saved.name)) return;
              await services.deleteReport(saved.id);
              load(null);
              await queryClient.invalidateQueries({ queryKey: ["saved-reports"] });
            }}>刪除</Button>
          </div>
        </Card>
        <ReportView
          preview={selections.length ? preview.data : undefined}
          loading={preview.isFetching}
          failed={preview.error instanceof ClientError ? preview.error.message : preview.error ? "無法顯示報表" : ""}
          chartKind={chartKind}
          chartField={fieldOptions.some((option) => option.id === chartField) ? chartField : (fieldOptions[0]?.id ?? "")}
          fieldOptions={fieldOptions}
          onChartKind={setChartKind}
          onChartField={setChartField}
        />
      </div>
    </div>
  );
}

const CHART_COLORS = ["#0e6b3a", "#b8893a", "#08351e", "#2f7d6d", "#a56b2a", "#6b4c9a", "#9a4d55", "#efe4d2"];

function compactPoints(points: Array<{ label: string; count: number }>, limit: number) {
  if (points.length <= limit) return points;
  const rest = points.slice(limit).reduce((sum, point) => sum + point.count, 0);
  return [...points.slice(0, limit), { label: "其他", count: rest }];
}

function ReportView({
  preview,
  loading,
  failed,
  chartKind,
  chartField,
  fieldOptions,
  onChartKind,
  onChartField,
}: {
  preview?: ReportPreview;
  loading: boolean;
  failed: string;
  chartKind: SavedReport["chartKind"];
  chartField: string;
  fieldOptions: Array<{ id: string; label: string }>;
  onChartKind: (kind: SavedReport["chartKind"]) => void;
  onChartField: (field: string) => void;
}) {
  const [source, fieldKey] = chartField.split(".");
  const section = preview?.sections.find((item) => item.source === source);
  const group = section?.groups.find((item) => item.fieldKey === fieldKey);
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionNav items={[{ id: "table", label: "表格" }, { id: "bar", label: "長條圖" }, { id: "pie", label: "圓餅圖" }]} value={chartKind} onChange={(next) => onChartKind(next as SavedReport["chartKind"])} />
        {chartKind === "table" ? null : (
          <Field label="統計欄位">
            <SelectInput value={chartField} onChange={(event) => onChartField(event.target.value)}>
              {fieldOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </SelectInput>
          </Field>
        )}
      </div>
      {failed ? <ErrorText message={failed} /> : null}
      {loading && !preview ? <p className="text-sm">載入報表…</p> : null}
      {!preview && !loading ? <p className="text-sm text-[var(--muted)]">勾選欄位後，這裡會顯示現有資料。</p> : null}
      {preview && chartKind === "table" ? preview.sections.map((item) => (
        <div key={item.source} className="space-y-2">
          <h2 className="text-base font-medium">{item.label}</h2>
          <p className="text-sm text-[var(--muted)]">共 {item.total} 筆{item.total > item.rows.length ? `，畫面顯示前 ${item.rows.length} 筆` : ""}。</p>
          <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                <tr>{item.columns.map((column) => <th key={column.key} className="p-3 font-medium">{column.label}</th>)}</tr>
              </thead>
              <tbody>
                {item.rows.map((row, index) => (
                  <tr key={`${item.source}-${index}`} className="border-t border-[var(--line)]">
                    {item.columns.map((column) => <td key={column.key} className="p-3">{row[column.key]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )) : null}
      {preview && chartKind !== "table" && group ? <CountChart kind={chartKind} title={fieldOptions.find((option) => option.id === chartField)?.label ?? group.label} points={group.points} /> : null}
    </Card>
  );
}

function CountChart({ kind, title, points }: { kind: "bar" | "pie"; title: string; points: Array<{ label: string; count: number }> }) {
  const shown = compactPoints(points, kind === "pie" ? 8 : 12);
  const total = shown.reduce((sum, point) => sum + point.count, 0);
  if (!total) return <p className="text-sm text-[var(--muted)]">這個欄位目前沒有資料。</p>;
  if (kind === "bar") {
    const max = Math.max(...shown.map((point) => point.count));
    return (
      <div className="space-y-3">
        <h2 className="text-base font-medium">{title}</h2>
        {shown.map((point) => (
          <div key={point.label} className="grid items-center gap-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_3rem]">
            <span className="truncate">{point.label}</span>
            <div className="h-3 rounded-full bg-[var(--panel)]">
              <div className="h-3 rounded-full bg-[var(--accent-deep)]" style={{ width: `${(point.count / max) * 100}%` }} />
            </div>
            <span>{point.count}</span>
          </div>
        ))}
      </div>
    );
  }
  let cursor = 0;
  const stops = shown.map((point, index) => {
    const start = cursor;
    cursor += (point.count / total) * 100;
    return `${CHART_COLORS[index % CHART_COLORS.length]} ${start}% ${cursor}%`;
  });
  return (
    <div className="space-y-4">
      <h2 className="text-base font-medium">{title}</h2>
      <div className="flex flex-wrap items-center gap-6">
        <div className="h-48 w-48 rounded-full border border-[var(--line)]" style={{ background: `conic-gradient(${stops.join(",")})` }} />
        <ul className="space-y-2 text-sm">
          {shown.map((point, index) => (
            <li key={point.label} className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
              <span>{point.label}</span>
              <span className="text-[var(--muted)]">{point.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const STAFF_FEATURE_META = Object.fromEntries(STAFF_FEATURES.map((item) => [item.key, item]));

function FeatureChecks({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-[var(--muted)]">請逐項勾選要開通的功能；未勾選的選單與 API 都會擋住。</p>
      <ul className="divide-y divide-[var(--line)] rounded-[12px] border border-[var(--line)]">
        {STAFF_FEATURES.map((feature) => {
          const checked = selected.includes(feature.key);
          return (
            <li key={feature.key}>
              <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => onChange(event.target.checked ? [...selected, feature.key] : selected.filter((key) => key !== feature.key))}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[var(--ink)]">{feature.label}</span>
                  <span className="mt-0.5 block text-sm text-[var(--muted)]">{feature.description}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StaffFeatureToggles({
  features,
  email,
  onToggle,
}: {
  features: Array<{ featureKey: string; label: string; enabled: boolean }>;
  email: string;
  onToggle: (featureKey: string, enabled: boolean) => Promise<void>;
}) {
  const visible = features.filter((feature) => feature.featureKey in STAFF_FEATURE_META);
  return (
    <div className="space-y-2">
      <p className="text-sm text-[var(--muted)]">可逐項開／關。串接改在「全域設定」，這裡不再列出。</p>
      <ul className="divide-y divide-[var(--line)] rounded-[12px] border border-[var(--line)]">
        {visible.map((feature) => {
          const meta = STAFF_FEATURE_META[feature.featureKey];
          return (
            <li key={feature.featureKey}>
              <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={feature.enabled}
                  aria-label={`${email} ${feature.label}`}
                  onChange={(event) => void onToggle(feature.featureKey, event.target.checked)}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[var(--ink)]">{meta?.label ?? feature.label}</span>
                  <span className="mt-0.5 block text-sm text-[var(--muted)]">{meta?.description ?? ""}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PermissionsPage() {
  const services = useServices();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["access"], queryFn: () => services.accessSettings() });
  const [message, setMessage] = useState<Notice>(null);
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState({ email: "", displayName: "", password: "", role: "CASE_OFFICER" as "CASE_OFFICER" | "ADMIN", features: [] as string[] });
  const [busy, setBusy] = useState(false);
  const accounts = (query.data?.accounts ?? []).filter((account) => `${account.displayName} ${account.email}`.toLowerCase().includes(keyword.trim().toLowerCase()));
  const selected = accounts.find((account) => account.id === selectedId) ?? query.data?.accounts.find((account) => account.id === selectedId);
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="權限管理"
      />
      {selectedId ? null : <NoticeText notice={message} />}
      {query.isLoading ? <p>載入中…</p> : null}
      {query.error ? <ErrorText message={query.error instanceof ClientError ? query.error.message : "無法載入設定"} /> : null}
      {query.data ? (
        <Card>
          <SectionHeader
            title="員工列表"
            hint={`共 ${accounts.length} 位`}
            actions={<>
              <TextInput className="w-56" placeholder="搜尋姓名或 Email" value={keyword} onChange={(event) => setKeyword(event.target.value)} aria-label="搜尋員工" />
              <Button onClick={() => { setMessage(null); setSelectedId("new"); }}>＋ 新增員工</Button>
            </>}
          />
          {accounts.length === 0 ? <Empty title="沒有符合的員工" body="換個關鍵字，或按「＋ 新增員工」。" /> : (
            <div className="mt-4">
              <DataTable columns={["名稱", "Email", "身分", "狀態", "已開通功能", "操作"]}>
                {accounts.map((account) => (
                  <tr key={account.id} className={tableRowClass}>
                    <td className="p-3 font-medium">{account.displayName}</td>
                    <td className="p-3 break-all">{account.email}</td>
                    <td className="p-3"><Badge tone={account.role === "ADMIN" ? "info" : "neutral"}>{account.role === "ADMIN" ? "管理員" : "承辦人"}</Badge></td>
                    <td className="p-3"><Badge tone={account.isActive ? "success" : "neutral"}>{account.isActive ? "啟用" : "停用"}</Badge></td>
                    <td className="p-3">{account.features.filter((feature) => feature.enabled && feature.featureKey in STAFF_FEATURE_META).length} 項</td>
                    <td className="p-3"><button type="button" className="table-action" onClick={() => { setMessage(null); setSelectedId(account.id); }}>管理</button></td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}
        </Card>
      ) : null}
      {selectedId === "new" ? (
        <Modal title="新增員工" wide onClose={() => setSelectedId(null)}>
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted)]">先選身分，再勾功能。管理員預設開通全部員工功能，且不會被自動派案。</p>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Email" required><TextInput value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="off" /></Field>
              <Field label="名稱" required><TextInput value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} /></Field>
              <Field label="密碼" required hint="至少 8 字"><PasswordInput value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} autoComplete="new-password" /></Field>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-[var(--line)] px-4 py-3">
              <input
                className="mt-1"
                type="checkbox"
                checked={form.role === "ADMIN"}
                onChange={(event) => setForm({
                  ...form,
                  role: event.target.checked ? "ADMIN" : "CASE_OFFICER",
                  features: event.target.checked ? STAFF_FEATURES.map((item) => item.key) : form.features.filter((key) => key !== "users.manage" && key !== "applications.decide"),
                })}
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--ink)]">管理員</span>
                <span className="mt-0.5 block text-sm text-[var(--muted)]">可覆寫任何案件與設定。出問題時由管理員介入。</span>
              </span>
            </label>
            {form.role === "ADMIN" ? (
              <p className="text-sm text-[var(--muted)]">已勾選管理員：將開通全部員工功能。</p>
            ) : (
              <FeatureChecks selected={form.features} onChange={(features) => setForm({ ...form, features })} />
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                  await services.createUser(form);
                  setForm({ email: "", displayName: "", password: "", role: "CASE_OFFICER", features: [] });
                  setMessage(form.role === "ADMIN" ? "已建立管理員帳號" : "已建立承辦帳號，並套用勾選的功能");
                  setSelectedId(null);
                  await client.invalidateQueries({ queryKey: ["access"] });
                  await client.invalidateQueries({ queryKey: ["users"] });
                } catch (error) {
                  setMessage(failNotice(error instanceof ClientError ? error.message : "建立失敗"));
                } finally {
                  setBusy(false);
                }
              }}>{busy ? "建立中…" : "建立帳號"}</Button>
              <Button variant="secondary" disabled={busy} onClick={() => setSelectedId(null)}>取消</Button>
            </div>
            <NoticeText notice={message} />
          </div>
        </Modal>
      ) : selected ? (
        <Modal title={selected.displayName} wide onClose={() => setSelectedId(null)}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm text-[var(--muted)]">{selected.email} · {selected.isActive ? "啟用" : "停用"}</p>
                <Badge tone={selected.role === "ADMIN" ? "info" : "neutral"}>{selected.role === "ADMIN" ? "管理員" : "承辦人"}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={async () => {
                  try {
                    const nextRole = selected.role === "ADMIN" ? "CASE_OFFICER" : "ADMIN";
                    await services.updateUser(selected.id, { role: nextRole });
                    setMessage(nextRole === "ADMIN" ? "已設為管理員（開通全部員工功能，不進自動派案）" : "已改為承辦人（請再核對下方功能）");
                    await client.invalidateQueries({ queryKey: ["access"] });
                    await client.invalidateQueries({ queryKey: ["users"] });
                    await client.invalidateQueries({ queryKey: ["me"] });
                  } catch (error) {
                    setMessage(failNotice(error instanceof ClientError ? error.message : "更新身分失敗"));
                  }
                }}>{selected.role === "ADMIN" ? "改為承辦人" : "設為管理員"}</Button>
                <Button variant="secondary" onClick={async () => {
                  try {
                    await services.updateUser(selected.id, { isActive: !selected.isActive });
                    setMessage(selected.isActive ? "已停用這個員工" : "已重新啟用");
                    await client.invalidateQueries({ queryKey: ["access"] });
                    await client.invalidateQueries({ queryKey: ["users"] });
                  } catch (error) {
                    setMessage(failNotice(error instanceof ClientError ? error.message : "更新失敗"));
                  }
                }}>{selected.isActive ? "停用" : "啟用"}</Button>
              </div>
            </div>
            <p className="text-sm text-[var(--muted)]">
              {selected.role === "ADMIN"
                ? "管理員可覆寫任一案件；初審改由承辦自行承接。"
                : "承辦人依下方功能進出未核佇列；有「審查申請」才會進入自動派案。"}
            </p>
            <StaffFeatureToggles
              features={selected.features}
              email={selected.email}
              onToggle={async (featureKey, enabled) => {
                try {
                  await services.updateFeature({ userId: selected.id, featureKey, enabled });
                  setMessage(`已更新 ${selected.email} 的功能`);
                  await client.invalidateQueries({ queryKey: ["access"] });
                  await client.invalidateQueries({ queryKey: ["me"] });
                } catch (error) {
                  setMessage(failNotice(error instanceof ClientError ? error.message : "更新失敗"));
                }
              }}
            />
            <NoticeText notice={message} />
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

async function downloadBlob(file: { blob: Blob; name: string }) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
