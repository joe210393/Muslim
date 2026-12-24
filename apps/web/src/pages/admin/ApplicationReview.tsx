import { adminApplicationStatusLabel, attachmentIsVisible, fieldIsVisible, formatSiteReviewSchedule, formatTableFieldValue, isOfficialSecondReviewItemKey, reviewTargets, SECOND_REVIEW_FORMS, SECOND_REVIEW_META_KEYS, siteCheckAcknowledged, siteCheckItemSigned, siteItemEvidenceKey, type ApplicationDetail, type FieldReview } from "@mf/contracts";
import { AttachmentImages } from "../../components/AttachmentImages";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { safeReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { Badge, Button, Card, ErrorText, Field, SelectInput, SuccessText, TextArea, TextInput } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { ClientError } from "../../services/types";
import { CaseFacts, CaseLayout, type CaseJump } from "./CaseLayout";

type Mark = { needsSupplement: boolean; publicComment: string; internalNote: string };

function displayValue(item: ApplicationDetail, key: string) {
  if (key === "category") return item.categoryName;
  if (key === "declarationAccepted") return item.declarationAccepted ? "已確認以上資料可作為本次送件內容" : "未勾選";
  if (key.startsWith("attachment:")) {
    const files = item.attachments.filter((attachment) => attachment.requirementKey === key.slice("attachment:".length) && !attachment.capturedOnSite);
    return files.length ? files.map((file) => file.originalName).join("、") : "尚未上傳";
  }
  const extra = item.definition.fields.find((field) => field.key === key);
  if (extra) {
    const raw = item.formData[key];
    if (raw === undefined || raw === null || raw === "") return "未填";
    if (extra.inputType === "table") return formatTableFieldValue(raw, extra.columns) || "未填";
    if (extra.inputType === "select") return extra.options?.find((option) => option.value === String(raw))?.label ?? String(raw);
    if (extra.inputType === "checkbox") return raw ? "是" : "否";
    return String(raw);
  }
  const value = item[key as keyof ApplicationDetail];
  return typeof value === "string" && value ? value : "未填";
}

function marksFrom(item: ApplicationDetail): Record<string, Mark> {
  const marks: Record<string, Mark> = {};
  for (const row of item.fieldReviews) marks[row.key] = { needsSupplement: row.needsSupplement, publicComment: row.publicComment, internalNote: row.internalNote };
  return marks;
}

export function ApplicationReview({ item, onChanged, onFlash, leadMain, leadJumps = [], extraMain, extraJumps = [] }: { item: ApplicationDetail; onChanged: () => Promise<void>; onFlash?: (message: string) => void; leadMain?: ReactNode; leadJumps?: CaseJump[]; extraMain?: ReactNode; extraJumps?: CaseJump[] }) {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [reviewParams] = useSearchParams();
  const reviewReturnTo = safeReturnTo(reviewParams.get("returnTo"), "");
  const canDecide = session.user?.featureKeys?.includes("applications.decide") ?? false;
  const [siteReviewDate, setSiteReviewDate] = useState("");
  const [siteReviewTime, setSiteReviewTime] = useState("");
  const [marks, setMarks] = useState<Record<string, Mark>>(() => marksFrom(item));
  const [note, setNote] = useState("");
  const [decisionComment, setDecisionComment] = useState("");
  const [assignee, setAssignee] = useState("");
  const [reassign, setReassign] = useState(false);
  // 改派用 staff-options，勿打 /admin/users（需 users.manage，核定承辦常會 403）。
  const staff = useQuery({ queryKey: ["staff-options"], queryFn: () => services.staffOptions(), enabled: canDecide && reassign });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>(() => {
    const open: Record<string, boolean> = {};
    for (const row of item.fieldReviews) if (row.publicComment || row.internalNote) open[row.key] = true;
    return open;
  });
  const [openActionNote, setOpenActionNote] = useState(false);
  useEffect(() => { setMarks(marksFrom(item)); }, [item.id, item.version]);
  const targets = reviewTargets(item.definition).filter((target) => {
    const field = item.definition.fields.find((entry) => entry.key === target.key);
    if (field) return fieldIsVisible(field, item.formData);
    if (target.key.startsWith("attachment:")) {
      const requirement = item.definition.attachmentRequirements.find((entry) => `attachment:${entry.key}` === target.key);
      return requirement ? attachmentIsVisible(requirement, item.formData) : true;
    }
    return true;
  });
  const isAssignee = item.assignedToId === session.user?.id;
  const canSiteReview = session.user?.role === "ADMIN"
    || Boolean(session.user?.featureKeys?.includes("applications.site_review") || session.user?.featureKeys?.includes("applications.review") || session.user?.featureKeys?.includes("applications.decide"));
  const canInitialReview = session.user?.role === "ADMIN"
    || Boolean(session.user?.featureKeys?.includes("applications.initial_review") || session.user?.featureKeys?.includes("applications.review") || session.user?.featureKeys?.includes("applications.decide"));
  // 初審由承接人處理；複審由具複審權限者共同處理；核定另需核定權限。
  const canActOnCase = (session.user?.role === "ADMIN"
    || isAssignee
    || ((item.status === "SECOND_REVIEW" || item.status === "FINAL_REVIEW" || item.resumeStatus === "SECOND_REVIEW") && canSiteReview)
    || (item.status === "FINAL_REVIEW" && canDecide)
    || (item.status === "SUPPLEMENT_REVIEW" && (
      (item.resumeStatus === "INITIAL_REVIEW" && isAssignee)
      || (item.resumeStatus === "SECOND_REVIEW" && canSiteReview)
      || (item.resumeStatus === "FINAL_REVIEW" && canDecide)
    )));
  const canMark = canActOnCase
    && (item.status === "INITIAL_REVIEW" || item.status === "SECOND_REVIEW" || item.status === "SUPPLEMENT_REVIEW" || (item.status === "FINAL_REVIEW" && canDecide));
  const sections = [...new Set(targets.map((target) => target.section))];
  function currentReviews(): FieldReview[] {
    return targets.map((target) => ({
      key: target.key,
      needsSupplement: target.key === "category" ? false : (marks[target.key]?.needsSupplement ?? false),
      publicComment: marks[target.key]?.publicComment ?? "",
      internalNote: marks[target.key]?.internalNote ?? "",
    }));
  }
  function update(key: string, patch: Partial<Mark>) {
    setMarks((current) => ({ ...current, [key]: { needsSupplement: false, publicComment: "", internalNote: "", ...current[key], ...patch } }));
  }
  async function assignTo(userId: string) {
    if (!userId) {
      setError("請選擇承辦");
      return;
    }
    try {
      await services.assign(item.id, userId, item.version, crypto.randomUUID());
      setReassign(false);
      setError(null);
      const done = item.assignedToId ? "已改派，之後仍由這位承辦續審" : "已指派承辦";
      if (onFlash) onFlash(done);
      else setMessage(done);
      await onChanged();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "派案失敗");
    }
  }
  async function saveMarks() {
    try {
      await services.saveFieldReviews(item.id, item.version, currentReviews());
      setError(null);
      setMessage("已儲存補件勾選與意見");
      await onChanged();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "儲存失敗");
    }
  }
  async function run(action: string) {
    if (action === "PASS_INITIAL") {
      if (!siteReviewDate.trim()) {
        setError("請選擇複審日期");
        return;
      }
      if (!siteReviewTime) {
        setError("請選擇複審時間");
        return;
      }
    }
    try {
      await services.review(item.id, {
        action,
        expectedVersion: item.version,
        requestId: crypto.randomUUID(),
        publicComment: action === "APPROVE" || action === "REJECT" ? decisionComment : undefined,
        internalNote: note.trim() || (action === "PASS_INITIAL" ? "初審通過" : action === "ACCEPT_SUPPLEMENT" ? "補件核可" : note),
        fieldReviews: currentReviews(),
        siteReviewDate: action === "PASS_INITIAL" ? siteReviewDate : undefined,
        siteReviewTime: action === "PASS_INITIAL" ? siteReviewTime || undefined : undefined,
      });
      setError(null);
      const done = `${availableActions(item.status, true, item.resumeStatus).find((entry) => entry.code === action)?.label ?? "開始初審"}：已完成`;
      if (onFlash) onFlash(done);
      else setMessage(done);
      await client.invalidateQueries({ queryKey: ["events", item.id] });
      await onChanged();
      if (reviewReturnTo && action !== "START_REVIEW" && action !== "PASS_SECOND") navigate(reviewReturnTo);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "動作失敗");
      if (action === "START_REVIEW") {
        await onChanged();
      }
    }
  }
  const actions = availableActions(item.status, canDecide, item.resumeStatus).filter(() => canActOnCase);
  const canStart = item.status === "SUBMITTED" && (session.user?.role === "ADMIN" || isAssignee || (!item.assignedToId && canInitialReview));
  const claimedByOther = (item.status === "SUBMITTED" || item.status === "INITIAL_REVIEW") && Boolean(item.assignedToId) && !isAssignee && session.user?.role !== "ADMIN";
  const panel = (
    <>
      <CaseFacts rows={caseFactRows(item)} />
      <Card className="space-y-3 p-4">
        <h2 className="text-base font-semibold">承辦</h2>
        {item.assignedToId ? (
          <p className="text-sm">{item.assignedToName} 負責初審。補件重送仍回這位承辦。管理員可改派並留下原因。</p>
        ) : canStart ? (
          <p className="text-sm">尚未承接。有初審權限者可查看本案；按「開始審查」才接案。看案不會占案。</p>
        ) : (
          <p className="text-sm">尚未派案。</p>
        )}
        {claimedByOther ? <p className="text-sm">本案已由 {item.assignedToName ?? "其他承辦"} 承接，你只能查看。</p> : null}
        {canDecide ? (
          <div>
            <Button variant="secondary" onClick={() => setReassign((current) => !current)}>{reassign ? "取消改派" : item.assignedToId ? "其他狀況才改派" : "手動分派"}</Button>
            {reassign ? (
              <div className="mt-3">
                <AssignFields
                  users={(staff.data ?? []).map((row) => ({ ...row, isActive: true }))}
                  value={assignee}
                  onChange={setAssignee}
                  onSubmit={() => void assignTo(assignee)}
                  label="確認分派"
                />
              </div>
            ) : null}
          </div>
        ) : null}
        {canStart ? <Button className="w-full" onClick={() => void run("START_REVIEW")}>{item.assignedToId ? "繼續審查" : "開始審查"}</Button> : null}
      </Card>
      {canMark ? (
        <Card className="space-y-3 p-4">
          <h2 className="text-base font-semibold">審查動作</h2>
          <Button className="w-full" variant="secondary" onClick={() => void saveMarks()}>儲存補件勾選</Button>
          <Button className="w-full" variant="secondary" onClick={() => setOpenActionNote((current) => !current)}>{openActionNote ? "收合這次動作的意見" : "填寫這次動作的意見"}</Button>
          {openActionNote ? (
            <>
              <Field label="這次動作的內部註記" hint="業者看不到。初審或複審通過時，至少要有公開意見或內部註記。"><TextArea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
              {actions.some((action) => action.code === "APPROVE" || action.code === "REJECT") ? <Field label="核定或退件的公開意見"><TextArea value={decisionComment} onChange={(event) => setDecisionComment(event.target.value)} /></Field> : null}
            </>
          ) : null}
          {actions.some((action) => action.code === "PASS_INITIAL") ? (
            <div className="space-y-3 rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
              <p className="text-sm font-medium">初審通過時請指定複審日期與時間。</p>
              <Field label="複審日期" required>
                <TextInput type="date" value={siteReviewDate} onChange={(event) => setSiteReviewDate(event.target.value)} required />
              </Field>
              <Field label="複審時間" required>
                <TextInput type="time" value={siteReviewTime} onChange={(event) => setSiteReviewTime(event.target.value)} required />
              </Field>
            </div>
          ) : null}
          <div className="grid gap-2">
            {actions.map((action) => (
              <Button
                key={action.code}
                variant={action.code === "REJECT" ? "danger" : action.code === "REQUEST_SUPPLEMENT" ? "secondary" : "primary"}
                onClick={() => {
                  if (action.code === "REJECT" && !window.confirm("確定退件？退件後案件會結束。")) return;
                  void run(action.code);
                }}
              >
                {action.label}
              </Button>
            ))}
          </div>
        </Card>
      ) : null}
      {message ? <SuccessText message={message} /> : null}
      {error ? <ErrorText message={error} /> : null}
    </>
  );
  const officialChecks = item.siteChecks.filter((row) => isOfficialSecondReviewItemKey(row.key));
  const officialLabels = new Map(SECOND_REVIEW_FORMS.flatMap((form) => form.items.map((entry) => [entry.id, `${form.title}／${entry.label}`] as const)));
  const siteCheckRows = officialChecks.length > 0
    ? officialChecks.map((check) => ({ requirement: { key: check.key, label: officialLabels.get(check.key) ?? check.key }, check }))
    : item.definition.attachmentRequirements
    .filter((requirement) => requirement.group !== "checklist" && attachmentIsVisible(requirement, item.formData))
    .map((requirement) => {
      const check = item.siteChecks.find((row) => row.key === requirement.key);
      return { requirement, check };
    })
    .filter((row) => row.check);
  const main = (
    <>
      {leadMain}
      {sections.map((section, index) => (
        <Card key={section} id={`review-section-${index}`} className="space-y-4">
          <h2 className="text-lg font-semibold">{section}</h2>
          {targets.filter((target) => target.section === section).map((target) => {
            const mark = marks[target.key] ?? { needsSupplement: false, publicComment: "", internalNote: "" };
            const files = target.key.startsWith("attachment:") ? item.attachments.filter((attachment) => attachment.requirementKey === target.key.slice("attachment:".length) && !attachment.capturedOnSite) : [];
            return (
              <div key={target.key} className="space-y-2 border-t border-[var(--line)] pt-3">
                <p className="text-sm text-[var(--muted)]">{target.label}</p>
                <p>{displayValue(item, target.key)}</p>
                <AttachmentImages files={files} />
                {files.map((file) => <button key={file.id} className="block text-sm text-[var(--link)]" type="button" onClick={async () => { const downloaded = await services.download(file.fileId); const url = URL.createObjectURL(downloaded.blob); const link = document.createElement("a"); link.href = url; link.download = downloaded.name; link.click(); }}>下載 {file.originalName}</button>)}
                {canMark ? (
                  <>
                    {target.key === "category" ? null : (
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mark.needsSupplement} onChange={(event) => { update(target.key, { needsSupplement: event.target.checked }); if (event.target.checked) setOpenNotes((current) => ({ ...current, [target.key]: true })); }} />要求補件</label>
                    )}
                    <Button variant="secondary" onClick={() => setOpenNotes((current) => ({ ...current, [target.key]: !current[target.key] }))}>{openNotes[target.key] ? "收合意見" : "填寫公開意見與內部註記"}</Button>
                    {openNotes[target.key] ? (
                      <>
                        <Field label="公開意見"><TextArea value={mark.publicComment} onChange={(event) => update(target.key, { publicComment: event.target.value })} /></Field>
                        <Field label="內部註記" hint="只有員工看得到"><TextArea value={mark.internalNote} onChange={(event) => update(target.key, { internalNote: event.target.value })} /></Field>
                      </>
                    ) : mark.publicComment || mark.internalNote ? <p className="text-sm text-[var(--muted)]">已填意見</p> : null}
                  </>
                ) : mark.needsSupplement || mark.publicComment || mark.internalNote ? (
                  <div className="text-sm">
                    {mark.needsSupplement ? <p>已勾選補件</p> : null}
                    {mark.publicComment ? <p>公開意見：{mark.publicComment}</p> : null}
                    {mark.internalNote ? <p>內部註記：{mark.internalNote}</p> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </Card>
      ))}
      {officialChecks.length > 0 ? (
        <Card id="site-check-record" className="space-y-4">
          <h2 className="text-lg font-semibold">穆斯林友善驗證檢查表</h2>
          <p className="text-sm">案件編號 {item.applicationNo}</p>
          <p className="text-sm">檢查日期：{item.siteChecks.find((row) => row.key === SECOND_REVIEW_META_KEYS.inspectionDate)?.note || "未填"}</p>
          <p className="text-sm">受檢單位：{item.organizationName ?? "—"}</p>
          {siteCheckRows.map(({ requirement, check }) => {
            const itemFiles = item.attachments.filter((file) => file.capturedOnSite && (file.requirementKey === siteItemEvidenceKey(requirement.key) || file.requirementKey === requirement.key));
            return (
            <div key={requirement.key} className="space-y-1 border-t border-[var(--line)] pt-3">
              <p className="text-sm font-medium">{requirement.label}</p>
              <p className="text-sm">
                {check?.result === "pass" ? "合格" : check?.result === "fail" ? "不合格" : "未填"}
                {check?.note ? ` · ${check.note}` : ""}
                {siteCheckItemSigned(check) ? ` · 簽名人 ${check?.acknowledgerName}` : " · 尚未逐項簽名"}
              </p>
              {check?.noteInkDataUrl ? <img src={check.noteInkDataUrl} alt={`${requirement.label}手寫註記`} className="max-h-28 rounded border border-[var(--line)] bg-white" /> : null}
              {check?.signatureDataUrl ? <img src={check.signatureDataUrl} alt={`${requirement.label}逐項簽名`} className="max-h-28 rounded border border-[var(--line)] bg-white" /> : null}
              {itemFiles.length === 0 ? <p className="text-xs text-[var(--muted)]">本題尚未上傳現場佐證</p> : (
                <>
                  <AttachmentImages files={itemFiles} />
                  {itemFiles.map((file) => (
                    <button key={file.id} className="block text-sm text-[var(--link)]" type="button" onClick={async () => { const downloaded = await services.download(file.fileId); const url = URL.createObjectURL(downloaded.blob); const link = document.createElement("a"); link.href = url; link.download = downloaded.name; link.click(); }}>
                      下載 {file.originalName}
                    </button>
                  ))}
                </>
              )}
            </div>
            );
          })}
          {(() => {
            const wholeFiles = item.attachments.filter((file) => file.capturedOnSite && !file.requirementKey.startsWith("s:"));
            return (
              <div className="space-y-2 border-t border-[var(--line)] pt-3">
                <p className="text-sm font-medium">整表現場照片／影片</p>
                {wholeFiles.length === 0 ? <p className="text-xs text-[var(--muted)]">尚未上傳整表佐證</p> : (
                  <>
                    <AttachmentImages files={wholeFiles} />
                    {wholeFiles.map((file) => (
                      <button key={file.id} className="block text-sm text-[var(--link)]" type="button" onClick={async () => { const downloaded = await services.download(file.fileId); const url = URL.createObjectURL(downloaded.blob); const link = document.createElement("a"); link.href = url; link.download = downloaded.name; link.click(); }}>
                        下載 {file.originalName}
                      </button>
                    ))}
                  </>
                )}
              </div>
            );
          })()}
          {([SECOND_REVIEW_META_KEYS.organizationSignature, SECOND_REVIEW_META_KEYS.inspectorSignature] as const).map((key) => {
            const check = item.siteChecks.find((row) => row.key === key);
            const title = key === SECOND_REVIEW_META_KEYS.organizationSignature ? "受檢單位人員簽名" : "執行單位人員簽名";
            return (
              <div key={key} className="space-y-2 border-t border-[var(--line)] pt-3">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-sm">{siteCheckAcknowledged(check) ? check?.acknowledgerName : "尚未簽名"}</p>
                {check?.signatureDataUrl ? <img src={check.signatureDataUrl} alt={title} className="max-h-28 rounded border border-[var(--line)] bg-white" /> : null}
              </div>
            );
          })}
        </Card>
      ) : siteCheckRows.length > 0 ? (
        <Card id="site-check-record" className="space-y-4">
          <h2 className="text-lg font-semibold">複審檢查與簽名告知</h2>
          <p className="text-sm text-[var(--muted)]">現場複審時業者對每項結果的簽名紀錄。業者在案件詳情也可查看自己的簽名告知。</p>
          {siteCheckRows.map(({ requirement, check }) => (
            <div key={requirement.key} className="space-y-2 border-t border-[var(--line)] pt-3">
              <p className="text-sm font-medium">{requirement.label}</p>
              <p className="text-sm">
                結果：{check?.result === "pass" ? "通過" : check?.result === "fail" ? "沒通過" : "未填"}
                {check?.note ? ` · ${check.note}` : ""}
                {siteCheckAcknowledged(check) ? ` · 簽名人 ${check?.acknowledgerName}` : " · 尚未簽名告知"}
                {check?.acknowledgedAt ? ` · ${formatTaipei(check.acknowledgedAt)}` : ""}
              </p>
              {check?.signatureDataUrl ? (
                <img src={check.signatureDataUrl} alt={`${requirement.label}業者簽名`} className="max-h-28 rounded border border-[var(--line)] bg-white" />
              ) : null}
            </div>
          ))}
        </Card>
      ) : null}
      {extraMain}
    </>
  );
  return (
    <CaseLayout
      main={main}
      panel={panel}
      jumps={[
        ...leadJumps,
        ...sections.map((section, index) => ({ id: `review-section-${index}`, label: section })),
        ...(siteCheckRows.length > 0 ? [{ id: "site-check-record", label: "複審簽名" }] : []),
        ...extraJumps,
      ]}
    />
  );
}

export function caseFactRows(item: ApplicationDetail): Array<[string, ReactNode]> {
  return [
    ["狀態", <Badge key="status" tone={adminApplicationStatusLabel(item.status).tone}>{adminApplicationStatusLabel(item.status).label}</Badge>],
    ["承辦", item.assignedToName ?? "未派案"],
    ...(item.siteReviewerName ? [["複審人員", item.siteReviewerName] as [string, ReactNode]] : []),
    ...(item.siteReviewScheduledAt ? [["複審時間", formatSiteReviewSchedule(item.siteReviewScheduledAt)] as [string, ReactNode]] : []),
    ["送件時間", item.submittedAt ? formatTaipei(item.submittedAt) : "—"],
    ...(item.priorApplicationNo ? [["續約前案件", item.priorApplicationNo] as [string, ReactNode]] : []),
    ...(item.certificateNo ? [["證書編號", item.certificateNo] as [string, ReactNode]] : []),
    ...(item.issuedOnDate ? [["核發日", item.issuedOnDate] as [string, ReactNode]] : []),
    ...(item.validUntilDate ? [["到期日", item.validUntilDate] as [string, ReactNode]] : []),
  ];
}

function AssignFields({ users, value, onChange, onSubmit, label }: { users: Array<{ id: string; displayName: string; role: string; isActive: boolean }>; value: string; onChange: (value: string) => void; onSubmit: () => void; label: string }) {
  return (
    <div className="space-y-2">
      <Field label="初審承辦" hint="僅承辦人；請選有「初審」權限者。"><SelectInput value={value} onChange={(event) => onChange(event.target.value)}><option value="">選擇</option>{users.filter((user) => user.role === "CASE_OFFICER" && user.isActive).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}</SelectInput></Field>
      <Button variant="secondary" onClick={onSubmit}>{label}</Button>
    </div>
  );
}

function availableActions(status: string, canDecide: boolean, resumeStatus?: string | null) {
  const decideOnly = new Set(["APPROVE", "REJECT"]);
  const actions = status === "INITIAL_REVIEW" ? [{ code: "PASS_INITIAL", label: "初審通過" }, { code: "REQUEST_SUPPLEMENT", label: "要求補件" }, { code: "REJECT", label: "退件" }]
    : status === "SECOND_REVIEW" ? [{ code: "PASS_SECOND", label: "複審通過" }, { code: "REQUEST_SUPPLEMENT", label: "要求補件" }, { code: "REJECT", label: "退件" }]
    : status === "FINAL_REVIEW" ? [{ code: "APPROVE", label: "核定" }, { code: "REQUEST_SUPPLEMENT", label: "要求補件" }, { code: "REJECT", label: "退件" }]
    : status === "SUPPLEMENT_REVIEW" ? [{ code: "ACCEPT_SUPPLEMENT", label: "補件核可" }, { code: "REQUEST_SUPPLEMENT", label: "再次要求補件" }, { code: "REJECT", label: "退件" }]
    : [];
  if (canDecide) return actions;
  return actions.filter((action) => !decideOnly.has(action.code) && status !== "FINAL_REVIEW" && !(status === "SUPPLEMENT_REVIEW" && resumeStatus === "FINAL_REVIEW"));
}
