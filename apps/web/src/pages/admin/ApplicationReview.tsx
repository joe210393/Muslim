import { applicationStatusLabels, attachmentIsVisible, fieldIsVisible, formatSiteReviewSchedule, reviewTargets, siteCheckAcknowledged, type ApplicationDetail, type FieldReview, type SiteReviewSlot } from "@mf/contracts";
import { AttachmentImages } from "../../components/AttachmentImages";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  const canDecide = session.user?.featureKeys?.includes("applications.decide") ?? false;
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => services.users(), enabled: canDecide });
  const [siteReviewerId, setSiteReviewerId] = useState("");
  const [siteReviewDate, setSiteReviewDate] = useState("");
  const [siteReviewSlot, setSiteReviewSlot] = useState<SiteReviewSlot | "">("");
  const [marks, setMarks] = useState<Record<string, Mark>>(() => marksFrom(item));
  const [note, setNote] = useState("");
  const [decisionComment, setDecisionComment] = useState("");
  const [assignee, setAssignee] = useState("");
  const [reassign, setReassign] = useState(false);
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
  const canMark = (session.user?.role === "ADMIN" || isAssignee)
    && (item.status === "INITIAL_REVIEW" || item.status === "SECOND_REVIEW" || (item.status === "FINAL_REVIEW" && canDecide));
  const reviewers = useQuery({ queryKey: ["staff-options"], queryFn: () => services.staffOptions(), enabled: canMark && item.status === "INITIAL_REVIEW" });
  const sections = [...new Set(targets.map((target) => target.section))];
  function currentReviews(): FieldReview[] {
    return targets.map((target) => ({
      key: target.key,
      needsSupplement: marks[target.key]?.needsSupplement ?? false,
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
    if (action === "PASS_INITIAL" && !siteReviewerId) {
      setError("請指定複審人員");
      return;
    }
    if (action === "PASS_INITIAL") {
      if (!siteReviewDate.trim()) {
        setError("請選擇複審日期");
        return;
      }
      if (!siteReviewSlot) {
        setError("請選擇上午或下午");
        return;
      }
    }
    try {
      await services.review(item.id, {
        action,
        expectedVersion: item.version,
        requestId: crypto.randomUUID(),
        publicComment: action === "APPROVE" || action === "REJECT" ? decisionComment : undefined,
        internalNote: note.trim() || (action === "PASS_INITIAL" ? "初審通過" : note),
        fieldReviews: currentReviews(),
        siteReviewerId: action === "PASS_INITIAL" ? siteReviewerId : undefined,
        siteReviewDate: action === "PASS_INITIAL" ? siteReviewDate : undefined,
        siteReviewSlot: action === "PASS_INITIAL" ? siteReviewSlot || undefined : undefined,
      });
      setError(null);
      const done = `${availableActions(item.status, true).find((entry) => entry.code === action)?.label ?? "開始初審"}：已完成`;
      if (onFlash) onFlash(done);
      else setMessage(done);
      await client.invalidateQueries({ queryKey: ["events", item.id] });
      await onChanged();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "動作失敗");
    }
  }
  const actions = availableActions(item.status, canDecide).filter(() => session.user?.role === "ADMIN" || isAssignee);
  const canStart = item.status === "SUBMITTED" && Boolean(item.assignedToId) && (session.user?.role === "ADMIN" || isAssignee);
  const panel = (
    <>
      <CaseFacts rows={caseFactRows(item)} />
      <Card className="space-y-3 p-4">
        <h2 className="text-base font-semibold">承辦</h2>
        {item.assignedToId ? <p className="text-sm">{item.assignedToName} 負責初審。初審通過時另外指定現場複審人員，承辦不變。</p> : <p className="text-sm">這件還沒有承辦。請管理員先指派。</p>}
        {!item.assignedToId && session.user?.role === "CASE_OFFICER" ? <p className="text-sm text-[var(--muted)]">承辦不能自己接案。請管理員指派後再開始審查。</p> : null}
        {canDecide && !item.assignedToId ? <AssignFields users={users.data ?? []} value={assignee} onChange={setAssignee} onSubmit={() => void assignTo(assignee)} label="指派承辦" /> : null}
        {canDecide && item.assignedToId ? (
          <div>
            <Button variant="secondary" onClick={() => setReassign((current) => !current)}>{reassign ? "取消改派" : "其他狀況才改派"}</Button>
            {reassign ? <div className="mt-3"><AssignFields users={users.data ?? []} value={assignee} onChange={setAssignee} onSubmit={() => void assignTo(assignee)} label="確認改派" /></div> : null}
          </div>
        ) : null}
        {canStart ? <Button className="w-full" onClick={() => void run("START_REVIEW")}>開始初審</Button> : null}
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
              <p className="text-sm font-medium">初審通過時請同時指定複審人員與時間</p>
              <Field label="複審人員" required>
                <SelectInput value={siteReviewerId} onChange={(event) => setSiteReviewerId(event.target.value)}>
                  <option value="">選擇現場複審人員</option>
                  {(reviewers.data ?? []).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}
                </SelectInput>
              </Field>
              <Field label="複審日期" required hint="之後在複審頁仍可調整。">
                <TextInput type="date" value={siteReviewDate} onChange={(event) => setSiteReviewDate(event.target.value)} required />
              </Field>
              <Field label="時段" required>
                <SelectInput value={siteReviewSlot} onChange={(event) => setSiteReviewSlot(event.target.value as SiteReviewSlot | "")} required>
                  <option value="">選擇上午或下午</option>
                  <option value="MORNING">上午</option>
                  <option value="AFTERNOON">下午</option>
                </SelectInput>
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
  const siteCheckRows = item.definition.attachmentRequirements
    .filter((requirement) => requirement.group !== "checklist" && attachmentIsVisible(requirement, item.formData))
    .map((requirement) => {
      const check = item.siteChecks.find((row) => row.key === requirement.key);
      return { requirement, check };
    })
    .filter((row) => row.check);
  const main = (
    <>
      {leadMain}
      <p className="text-sm text-[var(--muted)]">下面是業者送件的同一份表。要補的項目在該欄後面勾選，並寫給業者看的公開意見。內部註記只有員工看得到。</p>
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
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mark.needsSupplement} onChange={(event) => { update(target.key, { needsSupplement: event.target.checked }); if (event.target.checked) setOpenNotes((current) => ({ ...current, [target.key]: true })); }} />要求補件</label>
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
      {siteCheckRows.length > 0 ? (
        <Card id="site-check-record" className="space-y-4">
          <h2 className="text-lg font-semibold">複審檢查與簽名告知</h2>
          <p className="text-sm text-[var(--muted)]">現場複審時業者對每項結果的簽名紀錄。僅內部可見。</p>
          {siteCheckRows.map(({ requirement, check }) => (
            <div key={requirement.key} className="space-y-2 border-t border-[var(--line)] pt-3">
              <p className="text-sm font-medium">{requirement.label}</p>
              <p className="text-sm">
                結果：{check?.result === "pass" ? "通過" : "沒通過"}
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
    ["狀態", <Badge key="status" tone={applicationStatusLabels[item.status].tone}>{applicationStatusLabels[item.status].label}</Badge>],
    ["承辦", item.assignedToName ?? "未派案"],
    ...(item.siteReviewerName ? [["複審人員", item.siteReviewerName] as [string, ReactNode]] : []),
    ...(item.siteReviewScheduledAt ? [["複審時間", formatSiteReviewSchedule(item.siteReviewScheduledAt)] as [string, ReactNode]] : []),
    ["送件時間", item.submittedAt ? formatTaipei(item.submittedAt) : "—"],
    ...(item.certificateNo ? [["證書編號", item.certificateNo] as [string, ReactNode]] : []),
    ...(item.issuedOnDate ? [["核發日", item.issuedOnDate] as [string, ReactNode]] : []),
    ...(item.validUntilDate ? [["到期日", item.validUntilDate] as [string, ReactNode]] : []),
  ];
}

function AssignFields({ users, value, onChange, onSubmit, label }: { users: Array<{ id: string; displayName: string; role: string; isActive: boolean }>; value: string; onChange: (value: string) => void; onSubmit: () => void; label: string }) {
  return (
    <div className="space-y-2">
      <Field label="承辦"><SelectInput value={value} onChange={(event) => onChange(event.target.value)}><option value="">選擇</option>{users.filter((user) => user.role !== "APPLICANT" && user.isActive).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}</SelectInput></Field>
      <Button variant="secondary" onClick={onSubmit}>{label}</Button>
    </div>
  );
}

function availableActions(status: string, canDecide: boolean) {
  const decideOnly = new Set(["APPROVE", "REJECT"]);
  const actions = status === "INITIAL_REVIEW" ? [{ code: "PASS_INITIAL", label: "初審通過" }, { code: "REQUEST_SUPPLEMENT", label: "要求補件" }, { code: "REJECT", label: "退件" }]
    : status === "SECOND_REVIEW" ? [{ code: "PASS_SECOND", label: "複審通過" }, { code: "REQUEST_SUPPLEMENT", label: "要求補件" }, { code: "REJECT", label: "退件" }]
    : status === "FINAL_REVIEW" ? [{ code: "APPROVE", label: "核定" }, { code: "REQUEST_SUPPLEMENT", label: "要求補件" }, { code: "REJECT", label: "退件" }]
    : [];
  return canDecide ? actions : actions.filter((action) => !decideOnly.has(action.code) && status !== "FINAL_REVIEW");
}
