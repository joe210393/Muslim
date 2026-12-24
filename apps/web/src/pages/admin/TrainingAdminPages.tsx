import { TRAINING_CATEGORY_OPTIONS, companyTrainingRequestStatusLabels, courseDeliveryLabels, planWizardCardById, quizMailInviteStatusLabel, trainingCategoryLabel, trainingTrackLabels, verificationExamDeskVisible, examRosterRoleLabel, extraRosterMembers, findInvitesForMember, requiredRosterMembers, type ExamRosterMember } from "@mf/contracts";
import { loadAllApplications } from "../../lib/load-applications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { CourseListPage } from "./AdminPages";
import { OrgLink } from "../../components/OrgLink";
import { AdminPageHeader, Badge, Button, Card, DataTable, Empty, ErrorText, Field, Modal, SectionHeader, SelectInput, TextArea, TextInput, tableRowClass, NoticeText, confirmDelete, failNotice, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";
import { formatTaipei } from "../../lib/format";
import { safeReturnTo } from "../../lib/return-to";

const legacyTabRedirects: Record<string, string> = {
  basic: "/admin/training/basic",
  bank: "/admin/training/question-bank",
  policy: "/admin/training/basic-policy",
  company: "/admin/training/plans/catalog",
  certificates: "/admin/training/students",
};

export function CourseTrainingPage() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  if (tab && legacyTabRedirects[tab]) return <Navigate to={legacyTabRedirects[tab]} replace />;
  const title = params.get("track") === "ADVANCED" ? "進階課程" : "基礎課程";
  return (
    <div className="space-y-5">
      <header className="overflow-hidden rounded-xl border border-[var(--line)] bg-[linear-gradient(135deg,var(--surface)_0%,var(--panel)_100%)] px-5 py-6 sm:px-7">
        <h1 className="text-3xl leading-tight">{title}</h1>
      </header>
      <CourseListPage />
    </div>
  );
}

export function BasicCoursesAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="驗證須知設定" />
      <BasicCoursesPanel />
    </div>
  );
}

export function BasicQuestionsAdminPage() {
  return <Navigate to="/admin/training/question-bank" replace />;
}

export function QuestionBankAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="管理｜題庫管理" actions={<ManageTabs active="bank" />} />
      <CoursePolicyPanel />
      <QuestionBankPanel kind="course" />
    </div>
  );
}

export function TrainingPolicyAdminPage() {
  return <Navigate to="/admin/training/basic-policy" replace />;
}

export function BasicPolicyAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="驗證須知門檻" />
      <BasicPolicyPanel />
    </div>
  );
}

function ManageTabs({ active }: { active: "students" | "bank" }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "students" ? " is-primary" : ""}`} to="/admin/training/students">學員管理</Link>
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "bank" ? " is-primary" : ""}`} to="/admin/training/question-bank">題庫管理</Link>
    </div>
  );
}

export function CompanyHubTabs({ active }: { active: "requests" | "catalog" | "reconcile" }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "catalog" ? " is-primary" : ""}`} to="/admin/training/plans/catalog">方案</Link>
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "reconcile" ? " is-primary" : ""}`} to="/admin/training/plans/reconcile">核帳</Link>
    </div>
  );
}

export function TrainingManageHubPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="範本管理" />
      <div className="mod-grid">
        <Link className="mod-tile" to="/admin/training/students">
          <strong>學員管理</strong>
          <span>匯總線上／線下課程已報名學員資料。</span>
        </Link>
        <Link className="mod-tile" to="/admin/training/question-bank">
          <strong>題庫管理</strong>
          <span>依通識類／九大類別與基礎／進階維護題目。</span>
        </Link>
      </div>
    </div>
  );
}

export function CompanyTrainingHubPage() {
  return <Navigate to="/admin/training/plans/catalog" replace />;
}

export function CompanyTrainingAdminPage() {
  return <Navigate to="/admin/training/plans/catalog" replace />;
}

export function TrainingCertificatesAdminPage() {
  return <Navigate to="/admin/training/students" replace />;
}

export function TrainingStudentsAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="管理｜學員管理"
        actions={<ManageTabs active="students" />}
      />
      <StudentsPanel />
    </div>
  );
}

function BasicPolicyPanel() {
  const services = useServices();
  const client = useQueryClient();
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const [requireBasicBeforeApply, setRequireBasicBeforeApply] = useState<boolean | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const current = requireBasicBeforeApply ?? policy.data?.requireBasicBeforeApply;
  if (policy.isLoading || !policy.data || current == null) return <p>載入中…</p>;
  return (
    <Card className="space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={current} onChange={(event) => setRequireBasicBeforeApply(event.target.checked)} />未完成驗證須知不可建立／送出驗證申請</label>
      <Button onClick={async () => {
        try {
          await services.saveBasicTrainingPolicy({
            requireBasicBeforeApply: current,
            quizDrawCount: policy.data.quizDrawCount,
            quizPassCount: policy.data.quizPassCount,
            expectedVersion: policy.data.version,
          });
          setError(null);
          setMessage("已儲存");
          setRequireBasicBeforeApply(null);
          await client.invalidateQueries({ queryKey: ["training-policy"] });
        } catch (reason) {
          setError(reason instanceof ClientError ? reason.message : "儲存失敗");
        }
      }}>儲存</Button>
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
    </Card>
  );
}

function CoursePolicyPanel() {
  const services = useServices();
  const client = useQueryClient();
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const bank = useQuery({ queryKey: ["admin-course-question-bank"], queryFn: () => services.adminCourseQuestionBank() });
  const [form, setForm] = useState<{ courseQuizDrawCount: number; courseQuizPassCount: number } | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const current = form ?? (policy.data ? {
    courseQuizDrawCount: policy.data.courseQuizDrawCount,
    courseQuizPassCount: policy.data.courseQuizPassCount,
  } : null);
  if (policy.isLoading || !policy.data || !current) return <p>載入中…</p>;
  return (
    <Card className="space-y-3">
      <SectionHeader title="正式驗證與一般課門檻" hint={`一般課題庫 ${bank.data?.length ?? 0} 題。`} />
      <Field label="正式驗證抽題數" hint="正式案件依此抽題。一般課程邀請頁仍可再改預設值（1–100）。"><TextInput type="number" value={current.courseQuizDrawCount} onChange={(event) => setForm({ ...current, courseQuizDrawCount: Number(event.target.value) })} /></Field>
      <Field label="正式驗證及格需答對題數" hint="不可大於抽題數。"><TextInput type="number" value={current.courseQuizPassCount} onChange={(event) => setForm({ ...current, courseQuizPassCount: Number(event.target.value) })} /></Field>
      <Button onClick={async () => {
        try {
          await services.saveCourseTrainingPolicy({ ...current, expectedVersion: policy.data.version });
          setError(null);
          setMessage("已儲存獨立考試門檻");
          setForm(null);
          await client.invalidateQueries({ queryKey: ["training-policy"] });
        } catch (reason) {
          setError(reason instanceof ClientError ? reason.message : "儲存失敗");
        }
      }}>儲存門檻</Button>
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
    </Card>
  );
}

function BasicCoursesPanel() {
  const services = useServices();
  const client = useQueryClient();
  const modules = useQuery({ queryKey: ["admin-basic-modules"], queryFn: () => services.adminBasicModules() });
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [requiredWatchPercent, setRequiredWatchPercent] = useState(80);
  const [isRequired, setIsRequired] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [pendingMaterial, setPendingMaterial] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  function startNew() {
    setEditing("new");
    setTitle("");
    setDescription("");
    setYoutubeUrl("");
    setRequiredWatchPercent(80);
    setIsRequired(true);
    setIsActive(true);
    setPendingMaterial(null);
  }
  function startEdit(id: string) {
    const module = modules.data?.find((item) => item.id === id);
    if (!module) return;
    setEditing(id);
    setTitle(module.title);
    setDescription(module.description);
    setYoutubeUrl(module.youtubeUrl);
    setRequiredWatchPercent(module.requiredWatchPercent);
    setIsRequired(module.isRequired);
    setIsActive(module.isActive);
    setPendingMaterial(null);
  }
  return (
    <div className="space-y-4">
      <SectionHeader
        title="驗證須知列表"
        hint={undefined}
        actions={<Button onClick={startNew}>＋ 新增驗證須知</Button>}
      />
      {modules.isLoading ? <p>載入中…</p> : null}
      {!modules.isLoading && (modules.data ?? []).length === 0 ? <Empty title="尚無驗證須知" body="按右上角「＋ 新增驗證須知」建立第一門。" /> : null}
      {(modules.data ?? []).length > 0 ? (
        <DataTable columns={["標題", "影片", "需觀看", "教材", "類型", "狀態", "操作"]}>
          {(modules.data ?? []).map((module) => (
            <tr key={module.id} className={tableRowClass}>
              <td className="p-3 font-medium">{module.title}</td>
              <td className="p-3">{module.youtubeUrl ? "已設定" : <span className="text-[var(--muted)]">未設定</span>}</td>
              <td className="p-3">{module.requiredWatchPercent}%</td>
              <td className="p-3">{module.hasMaterial ? module.materialName ?? "已上傳" : <span className="text-[var(--muted)]">無</span>}</td>
              <td className="p-3">{module.isRequired ? "必做" : "選做"}</td>
              <td className="p-3"><Badge tone={module.isActive ? "success" : "neutral"}>{module.isActive ? "啟用" : "停用"}</Badge></td>
              <td className="p-3"><button type="button" className="text-[var(--link)] underline" onClick={() => startEdit(module.id)}>編輯</button></td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      {editing ? (
        <Modal title={editing === "new" ? "新增驗證須知" : "編輯驗證須知"} onClose={() => setEditing(null)}>
        <div className="max-h-[75vh] space-y-3 overflow-y-auto">
          <Field label="標題"><TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：驗證流程說明" /></Field>
          <Field label="說明"><TextArea value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          <Field label="YouTube 連結" hint="業者需播放至設定百分比後，由系統自動標示完成。"><TextInput value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=" /></Field>
          <Field label="需觀看百分比" hint="例如 80 表示看到影片 80% 後系統自動標示完成。"><TextInput type="number" value={requiredWatchPercent} onChange={(event) => setRequiredWatchPercent(Number(event.target.value))} /></Field>
          <div>
            <label className="btn inline-block cursor-pointer rounded-md px-3 py-2 text-sm">上傳教材
              <input className="sr-only" type="file" onChange={(event) => {
                setPendingMaterial(event.target.files?.[0] ?? null);
                event.target.value = "";
              }} />
            </label>
            {pendingMaterial ? <p className="mt-2 text-sm">已選擇 {pendingMaterial.name}。按下儲存驗證須知就會上傳。</p> : null}
            {!pendingMaterial && editing !== "new" && modules.data?.find((item) => item.id === editing)?.hasMaterial ? (
              <p className="mt-2 text-sm text-[var(--muted)]">目前：{modules.data.find((item) => item.id === editing)?.materialName}</p>
            ) : null}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isRequired} onChange={(event) => setIsRequired(event.target.checked)} />必做</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />啟用</label>
          <div className="flex gap-2">
            <Button onClick={async () => {
              try {
                const current = editing === "new" ? undefined : modules.data?.find((item) => item.id === editing);
                const saved = await services.saveBasicModule({
                  title,
                  description,
                  youtubeUrl,
                  requiredWatchPercent,
                  sortOrder: current?.sortOrder ?? ((modules.data?.length ?? 0) + 1),
                  isRequired,
                  isActive,
                  expectedVersion: current?.version,
                }, editing === "new" ? undefined : editing);
                if (pendingMaterial) await services.uploadBasicModuleMaterial(saved.id, pendingMaterial);
                setEditing(null);
                setPendingMaterial(null);
                setError(null);
                await client.invalidateQueries({ queryKey: ["admin-basic-modules"] });
              } catch (reason) {
                setError(reason instanceof ClientError ? reason.message : "儲存失敗");
              }
            }}>儲存驗證須知</Button>
            <Button variant="ghost" onClick={() => setEditing(null)}>取消</Button>
          </div>
          {error ? <ErrorText message={error} /> : null}
        </div>
        </Modal>
      ) : null}
    </div>
  );
}

const OPTION_LABELS = ["A", "B", "C", "D"] as const;

const QUESTION_BANK_CSV_TEMPLATE = [
  "題目,選項,正解索引,類別代碼,課程軌",
  "穆斯林友善服務中，酒精類飲料應如何處理？,可與 Halal 餐點並陳|應避免提供或以明確方式與 Halal 區隔|只可在大廳販售|沒有限制,1,general,BASIC",
  "肉品若要符合 Halal，通常需要什麼？,只要新鮮即可|Halal 證書與可追溯採購證明|進口即可|廚師口頭保證即可,1,kitchen,BASIC",
  "現場複審主要核對什麼？,只看合約金額|業者送件附件，必要時可加拍現場存證|只看社群貼文|只看統編,1,general,ADVANCED",
].join("\n");

const QUESTION_BANK_JSON_TEMPLATE = `${JSON.stringify([
  {
    prompt: "穆斯林友善服務中，酒精類飲料應如何處理？",
    options: ["可與 Halal 餐點並陳", "應避免提供或以明確方式與 Halal 區隔", "只可在大廳販售", "沒有限制"],
    correctIndex: 1,
    wizardCardId: "general",
    track: "BASIC",
  },
  {
    prompt: "肉品若要符合 Halal，通常需要什麼？",
    options: ["只要新鮮即可", "Halal 證書與可追溯採購證明", "進口即可", "廚師口頭保證即可"],
    correctIndex: 1,
    wizardCardId: "kitchen",
    track: "BASIC",
  },
], null, 2)}\n`;

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function emptyOptionDraft() {
  return { A: "", B: "", C: "", D: "" };
}

function optionsToDraft(options: string[]) {
  return {
    A: options[0] ?? "",
    B: options[1] ?? "",
    C: options[2] ?? "",
    D: options[3] ?? "",
  };
}

function draftToOptions(draft: Record<(typeof OPTION_LABELS)[number], string>) {
  return OPTION_LABELS.map((label) => draft[label].trim());
}

function QuestionBankPanel({ kind }: { kind: "basic" | "course" }) {
  const services = useServices();
  const client = useQueryClient();
  const queryKey = kind === "basic" ? ["admin-question-bank"] : ["admin-course-question-bank"];
  const bank = useQuery({
    queryKey,
    queryFn: () => (kind === "basic" ? services.adminQuestionBank() : services.adminCourseQuestionBank()),
  });
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [prompt, setPrompt] = useState("");
  const [optionDraft, setOptionDraft] = useState(emptyOptionDraft);
  const [correctLabel, setCorrectLabel] = useState<(typeof OPTION_LABELS)[number]>("A");
  const [wizardCardId, setWizardCardId] = useState("general");
  const [track, setTrack] = useState<"BASIC" | "ADVANCED">("BASIC");
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const label = kind === "basic" ? "基礎題庫" : "題庫";
  function startNew() {
    setEditing("new");
    setShowImport(false);
    setPrompt("");
    setOptionDraft(emptyOptionDraft());
    setCorrectLabel("A");
    setWizardCardId("general");
    setTrack("BASIC");
    setError(null);
  }
  function startEdit(id: string) {
    const question = bank.data?.find((item) => item.id === id);
    if (!question) return;
    setEditing(id);
    setPrompt(question.prompt);
    setOptionDraft(optionsToDraft(question.options));
    setCorrectLabel(OPTION_LABELS[question.correctIndex ?? 0] ?? "A");
    setWizardCardId((question as { wizardCardId?: string | null }).wizardCardId ?? "general");
    setTrack(((question as { track?: "BASIC" | "ADVANCED" }).track ?? "BASIC"));
    setError(null);
  }
  function cancelEdit() {
    setEditing(null);
    setError(null);
  }
  async function refreshBank() {
    await client.invalidateQueries({ queryKey });
    await client.invalidateQueries({ queryKey: ["training-policy"] });
  }
  async function saveCurrent() {
    if (!prompt.trim()) {
      setError("請填寫題目");
      return;
    }
    const options = draftToOptions(optionDraft);
    if (options.some((item) => !item)) {
      setError("請把選項 A、B、C、D 都填寫完成");
      return;
    }
    try {
      const payload = {
        prompt: prompt.trim(),
        options,
        correctIndex: OPTION_LABELS.indexOf(correctLabel),
        isActive: true,
        ...(kind === "course" ? { wizardCardId, track } : {}),
      };
      if (kind === "basic") {
        await services.saveQuestion(payload, editing === "new" ? undefined : editing ?? undefined);
      } else {
        await services.saveCourseQuestion(payload, editing === "new" ? undefined : editing ?? undefined);
      }
      setEditing(null);
      setError(null);
      setMessage(editing === "new" ? "已新增題目" : "已更新題目");
      await refreshBank();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "儲存失敗");
    }
  }
  function renderEditor(title: string) {
    return (
      <div className="space-y-3">
        {title ? <h2 className="font-medium">{title}</h2> : null}
        <Field label="題目"><TextInput value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="請輸入題目內容" /></Field>
        {OPTION_LABELS.map((label) => (
          <Field key={label} label={`選項 ${label}`}>
            <TextInput
              value={optionDraft[label]}
              onChange={(event) => setOptionDraft((current) => ({ ...current, [label]: event.target.value }))}
              placeholder={`請輸入選項 ${label}`}
            />
          </Field>
        ))}
        <Field label="正確答案" hint="請選擇 A、B、C 或 D。">
          <SelectInput value={correctLabel} onChange={(event) => setCorrectLabel(event.target.value as (typeof OPTION_LABELS)[number])}>
            {OPTION_LABELS.map((label) => (
              <option key={label} value={label}>
                {label}{optionDraft[label].trim() ? `：${optionDraft[label].trim()}` : ""}
              </option>
            ))}
          </SelectInput>
        </Field>
        {kind === "course" ? (
          <>
            <Field label="驗證類別" hint="通識類＝各類別考試皆可抽到。匯入時請用右側代碼。">
              <SelectInput value={wizardCardId} onChange={(event) => setWizardCardId(event.target.value)}>
                {TRAINING_CATEGORY_OPTIONS.map((card) => (
                  <option key={card.id} value={card.id}>{card.name}（{card.id}）</option>
                ))}
              </SelectInput>
            </Field>
            <Field label="課程軌">
              <SelectInput value={track} onChange={(event) => setTrack(event.target.value as "BASIC" | "ADVANCED")}>
                <option value="BASIC">{trainingTrackLabels.BASIC.label}</option>
                <option value="ADVANCED">{trainingTrackLabels.ADVANCED.label}</option>
              </SelectInput>
            </Field>
          </>
        ) : null}
        <div className="flex gap-2">
          <Button onClick={() => void saveCurrent()}>儲存題目</Button>
          <Button variant="ghost" onClick={cancelEdit}>取消</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <SectionHeader
        title={`${label}列表`}
        hint={`共 ${bank.data?.length ?? 0} 題。${kind === "basic" ? "基礎課" : "獨立 Email 考試"}依對應門檻隨機抽題。`}
        actions={
          <>
            <Button variant="secondary" onClick={() => {
              setShowImport((current) => !current);
              if (!showImport) setEditing(null);
            }}>{showImport ? "收合進階匯入" : "進階：檔案匯入"}</Button>
            <Button onClick={startNew} disabled={editing === "new"}>＋ 新增題目</Button>
          </>
        }
      />
      {showImport ? (
        <Card className="space-y-3">
          <p className="text-sm font-medium text-amber-900">注意：匯入會整批覆蓋目前{label}，不是追加。</p>
          <p className="text-sm text-[var(--muted)]">請先下載範例，依格式填寫後再上傳。一般單題請用「新增題目」。</p>
          <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-3 text-sm leading-6">
            <p className="font-medium">CSV 欄位</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[var(--muted)]">
              <li>題目：題幹文字</li>
              <li>選項：A～D 用 <code>|</code> 分隔，例如 <code>選項A|選項B|選項C|選項D</code></li>
              <li>正解索引：A=0、B=1、C=2、D=3</li>
              <li>類別代碼：請填下方「代碼」欄（不要填中文名稱）</li>
              <li>課程軌：<code>BASIC</code> 或 <code>ADVANCED</code></li>
            </ul>
            <p className="mt-3 font-medium">可用類別代碼一覽</p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-1 pr-3 font-medium">代碼</th>
                    <th className="py-1 font-medium">名稱</th>
                  </tr>
                </thead>
                <tbody>
                  {TRAINING_CATEGORY_OPTIONS.map((card) => (
                    <tr key={card.id} className="border-b border-[var(--line)] last:border-0">
                      <td className="py-1 pr-3"><code>{card.id}</code></td>
                      <td className="py-1">{card.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 font-medium">JSON 欄位</p>
            <p className="text-[var(--muted)]">陣列，每題含 <code>prompt</code>、<code>options</code>、<code>correctIndex</code>、<code>wizardCardId</code>（上表代碼）、<code>track</code>。</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => downloadTextFile("題庫範例.csv", `\uFEFF${QUESTION_BANK_CSV_TEMPLATE}\n`, "text/csv;charset=utf-8")}>下載 CSV 範例</Button>
            <Button variant="secondary" onClick={() => downloadTextFile("題庫範例.json", QUESTION_BANK_JSON_TEMPLATE, "application/json")}>下載 JSON 範例</Button>
            <label className="btn inline-block cursor-pointer rounded-md px-3 py-2 text-sm">上傳題庫檔
              <input className="sr-only" type="file" accept=".json,.csv,.txt,application/json,text/csv,text/plain" onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  const rows = kind === "basic"
                    ? await services.uploadQuestionBank(file)
                    : await services.uploadCourseQuestionBank(file);
                  setError(null);
                  setMessage(`已覆蓋${label}，目前共 ${rows.length} 題`);
                  setShowImport(false);
                  await refreshBank();
                } catch (reason) {
                  setError(reason instanceof ClientError ? reason.message : "上傳失敗");
                }
              }} />
            </label>
          </div>
        </Card>
      ) : null}
      {(bank.data ?? []).length > 0 ? (
        <DataTable columns={kind === "course" ? ["#", "類別", "軌", "題目", "選項", "正確答案", "操作"] : ["#", "題目", "選項", "正確答案", "操作"]}>
          {(bank.data ?? []).map((question, index) => (
            <tr key={question.id} className={`${tableRowClass} align-top`}>
              <td className="p-3">{index + 1}</td>
              {kind === "course" ? (
                <>
                  <td className="p-3 whitespace-nowrap">
                    {(() => {
                      const id = (question as { wizardCardId?: string | null }).wizardCardId?.trim() || "general";
                      return <>{trainingCategoryLabel(id)} <span className="text-[var(--muted)]">（{id}）</span></>;
                    })()}
                  </td>
                  <td className="p-3 whitespace-nowrap">{trainingTrackLabels[((question as { track?: "BASIC" | "ADVANCED" }).track ?? "BASIC")].label}</td>
                </>
              ) : null}
              <td className="p-3 font-medium">{question.prompt}</td>
              <td className="p-3 text-[var(--muted)]">
                {question.options.map((option, optionIndex) => <div key={`${question.id}-${optionIndex}`}>{OPTION_LABELS[optionIndex] ?? optionIndex + 1}. {option}</div>)}
              </td>
              <td className="p-3">{OPTION_LABELS[question.correctIndex ?? 0]}</td>
              <td className="p-3 whitespace-nowrap">
                <button type="button" className="text-[var(--link)] underline disabled:opacity-50" disabled={editing != null} onClick={() => startEdit(question.id)}>編輯</button>
                <button type="button" className="ml-3 text-[var(--danger)] underline disabled:opacity-50" disabled={editing != null} onClick={async () => {
                  if (!confirmDelete(question.prompt)) return;
                  try {
                    if (kind === "basic") await services.deleteQuestion(question.id);
                    else await services.deleteCourseQuestion(question.id);
                    setError(null);
                    setMessage("已刪除題目");
                    await refreshBank();
                  } catch (reason) {
                    setError(reason instanceof ClientError ? reason.message : "刪除失敗");
                  }
                }}>刪除</button>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      {editing ? (
        <Modal title={editing === "new" ? "新增題目" : `編輯第 ${(bank.data ?? []).findIndex((item) => item.id === editing) + 1} 題`} onClose={cancelEdit}>
          <div className="max-h-[75vh] overflow-y-auto">{renderEditor("")}</div>
          {error ? <div className="mt-3"><ErrorText message={error} /></div> : null}
        </Modal>
      ) : null}
      {(bank.data ?? []).length === 0 && editing !== "new" ? <Empty title="尚無題目" body="按「新增題目」，填寫題目與選項 A～D，再選正確答案即可。" /> : null}
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
    </div>
  );
}

function CompanyPanel() {
  const services = useServices();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ["admin-company-training"], queryFn: () => services.adminCompanyTrainingRequests() });
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = rows.data ?? [];
  const open = list.find((item) => item.id === openId) ?? null;
  const pending = list.filter((item) => item.status === "SUBMITTED").length;
  const review = async (action: "APPROVE" | "REJECT") => {
    if (!open) return;
    try {
      await services.reviewCompanyTrainingRequest(open.id, { action, adminNote: note, expectedVersion: open.version });
      setError(null);
      setOpenId(null);
      setNote("");
      await client.invalidateQueries({ queryKey: ["admin-company-training"] });
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : action === "APPROVE" ? "核准失敗" : "退回失敗");
    }
  };
  return (
    <div className="space-y-4">
      <SectionHeader title="申請列表" hint={list.length ? `共 ${list.length} 筆，待審 ${pending} 筆。` : undefined} />
      {rows.isLoading ? <p>載入中…</p> : null}
      {!rows.isLoading && list.length === 0 ? <Empty title="沒有專班申請" /> : null}
      {list.length > 0 ? (
        <DataTable columns={["業者", "人數", "希望期間", "方式", "申請人", "狀態", "操作"]}>
          {list.map((item) => (
            <tr key={item.id} className={tableRowClass}>
              <td className="p-3 font-medium"><OrgLink name={item.organizationName} organizationId={item.organizationId} /></td>
              <td className="p-3">{item.headcount} 人</td>
              <td className="p-3 whitespace-nowrap">{item.preferredStartsOn} 至 {item.preferredEndsOn}</td>
              <td className="p-3">{courseDeliveryLabels[item.delivery].label}{item.location ? ` · ${item.location}` : ""}</td>
              <td className="p-3">{item.requestedByName}</td>
              <td className="p-3"><Badge tone={companyTrainingRequestStatusLabels[item.status].tone}>{companyTrainingRequestStatusLabels[item.status].label}</Badge></td>
              <td className="p-3"><button type="button" className="text-[var(--link)] underline" onClick={() => { setOpenId(item.id); setNote(""); setError(null); }}>{item.status === "SUBMITTED" ? "審核" : "查看"}</button></td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      {open ? (
        <Modal title={`專班申請 · ${open.organizationName}`} onClose={() => setOpenId(null)}>
          <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-[var(--muted)]">人數</dt><dd>{open.headcount} 人</dd>
            <dt className="text-[var(--muted)]">希望期間</dt><dd>{open.preferredStartsOn} 至 {open.preferredEndsOn}</dd>
            <dt className="text-[var(--muted)]">方式</dt><dd>{courseDeliveryLabels[open.delivery].label}{open.location ? ` · ${open.location}` : ""}</dd>
            <dt className="text-[var(--muted)]">申請人</dt><dd>{open.requestedByName}</dd>
            <dt className="text-[var(--muted)]">說明</dt><dd>{open.note || "—"}</dd>
            {open.status !== "SUBMITTED" ? <><dt className="text-[var(--muted)]">管理員意見</dt><dd>{open.adminNote || "—"}</dd></> : null}
          </dl>
          {open.status === "SUBMITTED" ? (
            <div className="mt-4 space-y-3">
              <Field label="管理員意見"><TextArea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="danger" onClick={() => review("REJECT")}>退回</Button>
                <Button onClick={() => review("APPROVE")}>核准</Button>
              </div>
            </div>
          ) : null}
          {error ? <div className="mt-3"><ErrorText message={error} /></div> : null}
        </Modal>
      ) : null}
    </div>
  );
}

function formatStudentScore(row: { score: number | null; scoreTotal?: number | null }) {
  if (row.score == null || row.scoreTotal == null) return "—";
  return `${row.score}/${row.scoreTotal}`;
}

type StudentSortKey =
  | "courseTitle"
  | "delivery"
  | "organizationName"
  | "nameZh"
  | "organizationUnit"
  | "jobTitle"
  | "attended"
  | "recognizedMinutes"
  | "score"
  | "certificateNo"
  | "phone"
  | "email";

function compareStudentValues(a: string | number | boolean | null | undefined, b: string | number | boolean | null | undefined) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), "zh-Hant");
}

function StudentSortHeader({
  label,
  column,
  sortKey,
  sortDir,
  onSort,
}: {
  label: string;
  column?: StudentSortKey;
  sortKey: StudentSortKey | null;
  sortDir: "asc" | "desc";
  onSort: (key: StudentSortKey) => void;
}) {
  if (!column) return <>{label}</>;
  const active = sortKey === column;
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1 font-medium ${active ? "text-[var(--ink)]" : "text-[var(--muted)]"} hover:text-[var(--ink)]`}
      onClick={() => onSort(column)}
    >
      {label}
      <span className="text-xs" aria-hidden>{active ? (sortDir === "asc" ? "▲" : "▼") : "◇"}</span>
    </button>
  );
}

function StudentsPanel() {
  const services = useServices();
  const client = useQueryClient();
  const [delivery, setDelivery] = useState<"ALL" | "ONLINE" | "OFFLINE">("ALL");
  const [sortKey, setSortKey] = useState<StudentSortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const queryKey = ["admin-course-students"] as const;
  const rows = useQuery({ queryKey, queryFn: () => services.listCourseStudents() });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const filtered = (rows.data ?? []).filter((row) => delivery === "ALL" || row.delivery === delivery);
  const sorted = [...filtered].sort((a, b) => {
    if (!sortKey) return 0;
    let result = 0;
    if (sortKey === "score") {
      result = compareStudentValues(a.score, b.score);
      if (result === 0) result = compareStudentValues(a.scoreTotal, b.scoreTotal);
    } else if (sortKey === "attended") {
      result = compareStudentValues(a.delivery === "OFFLINE" ? a.attended : null, b.delivery === "OFFLINE" ? b.attended : null);
    } else if (sortKey === "recognizedMinutes") {
      result = compareStudentValues(
        a.delivery === "OFFLINE" && a.attended ? a.recognizedMinutes : null,
        b.delivery === "OFFLINE" && b.attended ? b.recognizedMinutes : null,
      );
    } else {
      result = compareStudentValues(a[sortKey], b[sortKey]);
    }
    return sortDir === "asc" ? result : -result;
  });
  const vendorCount = new Set(filtered.map((row) => row.organizationId).filter(Boolean)).size;
  const publicCount = filtered.filter((row) => row.source === "PUBLIC").length;
  function onSort(key: StudentSortKey) {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }
  const sortHeader = (label: string, column?: StudentSortKey) => (
    <StudentSortHeader label={label} column={column} sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant={delivery === "ALL" ? "primary" : "secondary"} onClick={() => setDelivery("ALL")}>全部</Button>
        <Button variant={delivery === "ONLINE" ? "primary" : "secondary"} onClick={() => setDelivery("ONLINE")}>線上</Button>
        <Button variant={delivery === "OFFLINE" ? "primary" : "secondary"} onClick={() => setDelivery("OFFLINE")}>線下</Button>
      </div>
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
      <SectionHeader
        title="報名學員"
        hint={filtered.length ? `共 ${filtered.length} 人（公開報名 ${publicCount}）、${vendorCount} 家廠商` : undefined}
      />
      {rows.isLoading ? <p>載入學員…</p> : null}
      {!rows.isLoading && filtered.length === 0 ? (
        <Empty title="還沒有學員資料" />
      ) : null}
      {sorted.length > 0 ? (
        <DataTable columns={[
          "編號",
          "來源",
          sortHeader("課程", "courseTitle"),
          sortHeader("型式", "delivery"),
          sortHeader("報名廠商", "organizationName"),
          sortHeader("姓名", "nameZh"),
          sortHeader("單位", "organizationUnit"),
          sortHeader("職稱", "jobTitle"),
          sortHeader("出席", "attended"),
          sortHeader("認可時數", "recognizedMinutes"),
          sortHeader("分數", "score"),
          sortHeader("證明編號", "certificateNo"),
          sortHeader("電話", "phone"),
          sortHeader("E-MAIL", "email"),
          "名單",
        ]}>
          {sorted.map((row, index) => (
            <tr key={`${row.source}-${row.id}`} className={tableRowClass}>
              <td className="p-3">{index + 1}</td>
              <td className="p-3">
                <Badge tone={row.source === "PUBLIC" ? "info" : "neutral"}>
                  {row.source === "PUBLIC" ? "公開報名" : "業者"}
                </Badge>
              </td>
              <td className="p-3 font-medium">{row.courseTitle}</td>
              <td className="p-3 whitespace-nowrap">{row.delivery === "ONLINE" ? "線上" : "線下"}</td>
              <td className="p-3">
                {row.organizationId
                  ? <OrgLink name={row.organizationName} organizationId={row.organizationId} />
                  : row.organizationName}
              </td>
              <td className="p-3 font-medium">{row.nameZh}</td>
              <td className="p-3">{row.organizationUnit || "—"}</td>
              <td className="p-3">{row.jobTitle || "—"}</td>
              <td className="p-3">
                {row.source === "VENDOR" ? (
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={row.attended}
                      disabled={row.attended || busyId === row.id}
                      onChange={async () => {
                        if (row.attended) return;
                        setBusyId(row.id);
                        try {
                          await services.markCourseNomineeAttended(row.courseId, row.id);
                          setError(null);
                          setMessage(
                            row.source === "PUBLIC"
                              ? `已勾選 ${row.nameZh} 出席（公開報名，已寫入認可時數）`
                              : `已勾選 ${row.nameZh} 出席，並寄信至 ${row.email}`,
                          );
                          await client.invalidateQueries({ queryKey });
                        } catch (reason) {
                          setError(reason instanceof ClientError ? reason.message : "勾選出席失敗");
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    />
                    {row.attended ? "已出席" : "出席"}
                  </label>
                ) : (
                  <span className="text-sm text-[var(--muted)]">—</span>
                )}
              </td>
              <td className="p-3 whitespace-nowrap">{row.attended ? `${row.recognizedMinutes} 分鐘` : "—"}</td>
              <td className="p-3">{formatStudentScore(row)}</td>
              <td className="p-3">{row.certificateNo ?? "—"}</td>
              <td className="p-3 whitespace-nowrap">{row.phone || "—"}</td>
              <td className="p-3">{row.email}</td>
              <td className="p-3 whitespace-nowrap">
                <Link className="text-sm text-[var(--link)] underline" to={`/admin/courses/${row.courseId}/enrollments`}>課程名單</Link>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : null}
    </div>
  );
}

function ResourceTabs({ active }: { active: "courses" | "authorized" }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "courses" ? " is-primary" : ""}`} to="/admin/training/resources/courses">課程資源下載</Link>
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "authorized" ? " is-primary" : ""}`} to="/admin/training/resources/authorized">授權資源下載</Link>
    </div>
  );
}

export function TrainingCourseResourcesAdminPage() {
  const services = useServices();
  const courses = useQuery({ queryKey: ["admin-courses", "resources"], queryFn: () => services.courses("manage") });
  const modules = useQuery({ queryKey: ["admin-basic-modules"], queryFn: () => services.adminBasicModules() });
  const rows = courses.data ?? [];
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="資源下載｜課程資源"
        actions={<ResourceTabs active="courses" />}
      />
      <section className="space-y-2">
        <h2 className="font-medium">基礎教育訓練</h2>
        {(modules.data ?? []).length === 0 ? <Empty title="還沒有基礎課" body="請到基礎課設定新增。" /> : null}
        {(modules.data ?? []).map((module) => (
          <Card key={module.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{module.title}</p>
              <p className="text-sm text-[var(--muted)]">{module.hasMaterial ? (module.materialName ?? "已上傳教材") : "尚未上傳教材"}</p>
            </div>
            <Link className="btn rounded-md px-3 py-2 text-sm no-underline" to="/admin/training/basic">前往基礎課設定</Link>
          </Card>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">一般課程</h2>
        {courses.isLoading ? <p>載入中…</p> : null}
        {!courses.isLoading && rows.length === 0 ? <Empty title="還沒有課程" body="請到課程管理新增並上傳上課資料。" /> : null}
        {rows.map((course) => (
          <Card key={course.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{course.title}</p>
              <p className="text-sm text-[var(--muted)]">
                {courseDeliveryLabels[course.delivery].label}
                {" · "}
                {course.hasMaterial ? (course.materialName ?? "已上傳教材") : "尚未上傳教材"}
              </p>
            </div>
            <Link className="btn rounded-md px-3 py-2 text-sm no-underline" to={`/admin/courses/${course.id}/edit`}>編輯課程</Link>
          </Card>
        ))}
      </section>
    </div>
  );
}

export function TrainingAuthorizedResourcesAdminPage() {
  const services = useServices();
  const client = useQueryClient();
  const queryKey = ["admin-authorized-resources"] as const;
  const rows = useQuery({ queryKey, queryFn: () => services.listAuthorizedResources("manage") });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function upload() {
    if (busy) return;
    if (!title.trim()) {
      setNotice(failNotice("請填標題"));
      return;
    }
    if (!file) {
      setNotice(failNotice("請選擇檔案（PDF、JPEG 或 PNG）"));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await services.uploadAuthorizedResource({ title: title.trim(), description: description.trim(), file });
      setTitle("");
      setDescription("");
      setFile(null);
      setNotice("已上傳");
      await client.invalidateQueries({ queryKey });
    } catch (reason) {
      setNotice(failNotice(reason instanceof ClientError ? reason.message : "上傳失敗"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="資源下載｜授權資源"
        actions={<ResourceTabs active="authorized" />}
      />
      <NoticeText notice={notice} />
      <Card className="space-y-3">
        <SectionHeader title="上傳檔案" hint="PDF、JPEG 或 PNG。" />
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="標題" required>
            <TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：公版菜單" />
          </Field>
          <Field label="說明">
            <TextInput value={description} onChange={(event) => setDescription(event.target.value)} placeholder="選填" />
          </Field>
        </div>
        <label className="btn inline-flex cursor-pointer items-center rounded-md px-3.5 py-2 text-sm">
          {file ? `已選：${file.name}` : "選擇檔案"}
          <input
            className="sr-only"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        <Button disabled={busy} onClick={() => void upload()}>{busy ? "上傳中…" : "上傳並發布"}</Button>
      </Card>
      {(rows.data ?? []).length === 0 && !rows.isLoading ? (
        <Empty title="還沒有授權資源" body="請上方上傳第一個檔案。" />
      ) : null}
      {(rows.data ?? []).map((item) => (
        <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">{item.title}</p>
            <p className="text-sm text-[var(--muted)]">
              {item.fileName}
              {item.description ? ` · ${item.description}` : ""}
              {" · "}
              {item.isPublished ? "已發布" : "未發布"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  const downloaded = await services.downloadAuthorizedResource(item.id);
                  const url = URL.createObjectURL(downloaded.blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = downloaded.name || item.fileName;
                  link.click();
                  URL.revokeObjectURL(url);
                } catch (reason) {
                  setNotice(failNotice(reason instanceof ClientError ? reason.message : "下載失敗"));
                }
              }}
            >
              下載
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await services.updateAuthorizedResource(item.id, {
                    title: item.title,
                    description: item.description,
                    sortOrder: item.sortOrder,
                    isPublished: !item.isPublished,
                  });
                  await client.invalidateQueries({ queryKey });
                  setNotice(item.isPublished ? "已取消發布" : "已發布");
                } catch (reason) {
                  setNotice(failNotice(reason instanceof ClientError ? reason.message : "更新失敗"));
                }
              }}
            >
              {item.isPublished ? "取消發布" : "發布"}
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                if (!confirmDelete(item.title)) return;
                try {
                  await services.deleteAuthorizedResource(item.id);
                  await client.invalidateQueries({ queryKey });
                  setNotice("已刪除");
                } catch (reason) {
                  setNotice(failNotice(reason instanceof ClientError ? reason.message : "刪除失敗"));
                }
              }}
            >
              刪除
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

type QuizInviteRow = Awaited<ReturnType<ReturnType<typeof useServices>["listQuizMailInvites"]>>[number];

function latestInviteForMember(rows: QuizInviteRow[], paymentId: string, member: ExamRosterMember, roster: ExamRosterMember[], track: "BASIC" | "ADVANCED") {
  const scoped = rows.filter((row) => row.paymentId === paymentId && row.track === track);
  return findInvitesForMember(scoped, member, roster).sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
}

function personExamStatus(invite?: QuizInviteRow) {
  if (!invite) return "未邀請";
  if (invite.submittedAt) return invite.passed ? "已通過" : "未通過";
  if (invite.status === "IN_PROGRESS" || invite.status === "ENTERED") return "未考";
  if (invite.status === "EXPIRED") return "已邀請（已過期）";
  return "已邀請";
}

export function QuizMailAdminPage() {
  const services = useServices();
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const requestedPaymentId = params.get("paymentId") ?? "";
  const backTo = params.get("returnTo") ? safeReturnTo(params.get("returnTo"), "/admin/work/learning") : "";
  const [track, setTrack] = useState<"BASIC" | "ADVANCED">("BASIC");
  const [paymentId, setPaymentId] = useState(requestedPaymentId);
  const [caseQuery, setCaseQuery] = useState("");
  const [orgQuery, setOrgQuery] = useState("");
  const [planQuery, setPlanQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "incomplete" | "passed" | "missing">("all");
  const queryKey = ["admin-quiz-mail", track] as const;
  const rows = useQuery({ queryKey, queryFn: () => services.listQuizMailInvites(track) });
  const paymentDesk = useQuery({ queryKey: ["payment-desk", session.user?.id], queryFn: () => services.paymentDesk(), refetchOnMount: "always" });
  const applications = useQuery({
    queryKey: ["workspace-apps", "admin", "quiz-mail", session.user?.id],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    refetchOnMount: "always",
  });
  const applicationByNo = new Map((applications.data ?? []).map((item) => [item.applicationNo, item]));
  const paidCases = (paymentDesk.data?.payments ?? []).filter((item) => {
    if (item.kind !== "VERIFICATION" || item.status !== "PAID") return false;
    const application = (item.caseNo ? applicationByNo.get(item.caseNo) : undefined)
      ?? (applications.data ?? []).find((row) => row.id === item.linkedApplicationId);
    return verificationExamDeskVisible(application?.status);
  });
  const caseSummaries = useMemo(() => paidCases.map((item) => {
    const roster = item.applicantSnapshot?.examRoster ?? [];
    const required = requiredRosterMembers(roster);
    const extras = extraRosterMembers(roster);
    const people = roster.map((member) => {
      const invite = latestInviteForMember(rows.data ?? [], item.id, member, roster, track);
      return { member, invite, status: personExamStatus(invite) };
    });
    const passedCount = people.filter((person) => required.some((row) => (row.id && row.id === person.member.id) || (!row.id && row.email === person.member.email && row.name === person.member.name)) && person.invite?.passed).length;
    const allPassed = required.length > 0 && required.every((member) => people.find((person) => (member.id && person.member.id === member.id) || (!member.id && person.member.email === member.email && person.member.name === member.name))?.invite?.passed);
    return { item, roster, required, extras, people, passedCount, allPassed };
  }), [paidCases, rows.data, track]);
  const visibleCases = caseSummaries.filter((summary) => {
    const caseNo = (summary.item.caseNo || "").toLowerCase();
    const org = (summary.item.organizationName || "").toLowerCase();
    const plan = (summary.item.planName || "").toLowerCase();
    if (caseQuery.trim() && !caseNo.includes(caseQuery.trim().toLowerCase())) return false;
    if (orgQuery.trim() && !org.includes(orgQuery.trim().toLowerCase())) return false;
    if (planQuery.trim() && !plan.includes(planQuery.trim().toLowerCase())) return false;
    if (statusFilter === "missing") return summary.roster.length === 0;
    if (statusFilter === "passed") return summary.allPassed;
    if (statusFilter === "incomplete") return !summary.allPassed;
    return true;
  });
  const selectedSummary = visibleCases.find((item) => item.item.id === paymentId)
    ?? visibleCases.find((item) => item.item.id === requestedPaymentId);
  const selectedCase = selectedSummary?.item;
  useEffect(() => {
    if (requestedPaymentId && paymentId !== requestedPaymentId && paidCases.some((item) => item.id === requestedPaymentId)) {
      setPaymentId(requestedPaymentId);
    }
  }, [paidCases, paymentId, requestedPaymentId]);
  useEffect(() => {
    if (!paymentId) return;
    if (visibleCases.some((item) => item.item.id === paymentId)) return;
    setPaymentId(visibleCases.length === 1 ? visibleCases[0]!.item.id : "");
  }, [paymentId, visibleCases]);
  return (
    <div className="space-y-4">
      <AdminPageHeader title="考試驗證" />
      {backTo ? <Link className="text-sm text-[var(--link)] underline" to={backTo}>返回來源頁</Link> : null}
      <div className="flex flex-wrap gap-2">
        <Button variant={track === "BASIC" ? "primary" : "secondary"} onClick={() => setTrack("BASIC")}>基礎課程</Button>
        <Button variant={track === "ADVANCED" ? "primary" : "secondary"} onClick={() => setTrack("ADVANCED")}>進階課程</Button>
      </div>
      <Card className="space-y-3">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="案號">
            <TextInput value={caseQuery} onChange={(event) => setCaseQuery(event.target.value)} placeholder="MF-2026-" />
          </Field>
          <Field label="業者">
            <TextInput value={orgQuery} onChange={(event) => setOrgQuery(event.target.value)} />
          </Field>
          <Field label="方案">
            <TextInput value={planQuery} onChange={(event) => setPlanQuery(event.target.value)} />
          </Field>
          <Field label="狀態">
            <SelectInput value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
              <option value="all">全部</option>
              <option value="incomplete">尚未全數通過</option>
              <option value="passed">應考人員全數通過</option>
              <option value="missing">缺應考名單</option>
            </SelectInput>
          </Field>
        </div>
      </Card>
      {visibleCases.length === 0 ? <Empty title="沒有符合的案件" /> : (
        <DataTable columns={["案號", "業者", "方案", "應考人數", "通過人數", "狀態"]}>
          {visibleCases.map((summary) => (
            <tr key={summary.item.id} className={tableRowClass}>
              <td className="p-3 whitespace-nowrap">
                <button type="button" className="text-[var(--link)] underline" onClick={() => {
                  setPaymentId(summary.item.id);
                  const next = new URLSearchParams(params);
                  next.set("paymentId", summary.item.id);
                  setParams(next, { replace: true });
                }}>
                  {summary.item.caseNo || "未編號"}
                </button>
              </td>
              <td className="p-3">{summary.item.organizationName}</td>
              <td className="p-3">{summary.item.planName}</td>
              <td className="p-3">{summary.required.length ? `必考 ${summary.required.length}${summary.extras.length ? `／加邀 ${summary.extras.length}` : ""}` : "—"}</td>
              <td className="p-3">{summary.required.length ? `${summary.passedCount}／${summary.required.length}` : "—"}</td>
              <td className="p-3">{(() => {
                const application = (summary.item.caseNo ? applicationByNo.get(summary.item.caseNo) : undefined)
                  ?? (applications.data ?? []).find((row) => row.id === summary.item.linkedApplicationId);
                return summary.roster.length === 0 ? "缺應考名單，請人工核對" : summary.allPassed ? "必考全數通過" : "尚未完成";
              })()}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {selectedCase && selectedSummary ? (
        <Card className="space-y-3">
          <p className="font-medium">{selectedCase.caseNo || "本案"} · {selectedCase.organizationName} · {selectedCase.planName}</p>
          {selectedSummary.roster.length === 0 ? (
            <p className="text-sm text-[var(--danger)]">本案尚未指定應考名單，請人工核對。不能以空名單視為全部通過。</p>
          ) : (
            <DataTable columns={["角色", "必考", "姓名", "Email", "狀態", "成績", "邀請時間", "作答時間"]}>
              {selectedSummary.people.map((person) => (
                <tr key={person.member.id ?? `${person.member.roleKey ?? "legacy"}-${person.member.name}-${person.member.email}`} className={tableRowClass}>
                  <td className="p-3">{examRosterRoleLabel(person.member.roleKey, selectedCase.applicantSnapshot?.wizardCardId)}</td>
                  <td className="p-3">{person.member.required === false || person.member.roleKey === "extra" ? "加邀" : "必考"}</td>
                  <td className="p-3">{person.member.name}{person.invite?.nameZh ? `（應試填寫：${person.invite.nameZh}${person.invite.nameEn ? ` / ${person.invite.nameEn}` : ""}）` : ""}</td>
                  <td className="p-3">{person.member.email}</td>
                  <td className="p-3">{person.status}</td>
                  <td className="p-3">{person.invite?.submittedAt ? String(person.invite.correctCount) : "—"}</td>
                  <td className="p-3 whitespace-nowrap">{person.invite ? formatTaipei(person.invite.createdAt) : "—"}</td>
                  <td className="p-3 whitespace-nowrap">{person.invite?.submittedAt ? formatTaipei(person.invite.submittedAt) : "—"}</td>
                </tr>
              ))}
            </DataTable>
          )}
          <p className="text-sm text-[var(--muted)]">必考通過 {selectedSummary.required.length ? `${selectedSummary.passedCount}／${selectedSummary.required.length}` : "0／0"}。加邀不取代必考。</p>
        </Card>
      ) : null}
    </div>
  );
}

export function CourseQuizInviteAdminPage() {
  const services = useServices();
  const client = useQueryClient();
  const [track, setTrack] = useState<"BASIC" | "ADVANCED">("BASIC");
  const [wizardCardId, setWizardCardId] = useState("general");
  const queryKey = ["admin-course-quiz-mail", track] as const;
  const rows = useQuery({ queryKey, queryFn: () => services.listQuizMailInvites(track) });
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const [emails, setEmails] = useState("");
  const [drawCount, setDrawCount] = useState<number | null>(null);
  const [passCount, setPassCount] = useState<number | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const policyDraw = policy.data?.courseQuizDrawCount ?? 10;
  const policyPass = policy.data?.courseQuizPassCount ?? Math.max(1, Math.ceil(policyDraw * 0.8));
  const effectiveDraw = drawCount ?? policyDraw;
  const effectivePass = passCount ?? policyPass;
  const trackLabel = track === "ADVANCED" ? "進階課程" : "基礎課程";
  const proofLabel = track === "ADVANCED" ? "證書" : "證明";
  const courseRows = (rows.data ?? []).filter((row) => !row.paymentId);
  return (
    <div className="space-y-4">
      <AdminPageHeader title="測驗邀請" />
      <div className="flex flex-wrap gap-2">
        <Button variant={track === "BASIC" ? "primary" : "secondary"} onClick={() => setTrack("BASIC")}>基礎課程</Button>
        <Button variant={track === "ADVANCED" ? "primary" : "secondary"} onClick={() => setTrack("ADVANCED")}>進階課程</Button>
      </div>
      <Card className="space-y-3">
        <p className="text-sm text-[var(--muted)]">目前：{trackLabel}。</p>
        <Field label="驗證類別" required>
          <SelectInput value={wizardCardId} onChange={(event) => setWizardCardId(event.target.value)}>
            {TRAINING_CATEGORY_OPTIONS.map((card) => (
              <option key={card.id} value={card.id}>{card.name}（{card.id}）</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="收件 Email（每行一個）" required>
          <TextArea rows={6} value={emails} onChange={(event) => setEmails(event.target.value)} placeholder={"student1@example.com\nstudent2@example.com"} />
        </Field>
        <Field label="抽題數" hint="1–100；預設為一般課門檻。">
          <TextInput type="number" min={1} max={100} value={effectiveDraw} onChange={(event) => setDrawCount(Number(event.target.value))} />
        </Field>
        <Field label="及格需答對題數" hint="不可大於抽題數。">
          <TextInput type="number" min={1} max={100} value={effectivePass} onChange={(event) => setPassCount(Number(event.target.value))} />
        </Field>
        <Button onClick={async () => {
          const list = [...new Set(emails.split(/[\n,;]+/).map((item) => item.trim().toLowerCase()).filter(Boolean))];
          if (list.length === 0) {
            setError("請至少填一個 Email");
            return;
          }
          if (!wizardCardId) {
            setError("請選擇驗證類別");
            return;
          }
          try {
            const result = await services.sendQuizMailInvites({
              emails: list,
              drawCount: effectiveDraw,
              passCount: effectivePass,
              track,
              wizardCardId,
            });
            setError(null);
            setMessage(`已寄出 ${result.sent} 封（${result.drawCount} 題／及格 ${result.passCount}）`);
            setEmails("");
            await client.invalidateQueries({ queryKey });
            await client.invalidateQueries({ queryKey: ["admin-quiz-mail", track] });
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "寄送失敗");
          }
        }}>寄出測驗連結</Button>
        <NoticeText notice={message} />
        {error ? <ErrorText message={error} /> : null}
      </Card>
      {courseRows.length === 0 ? <Empty title="還沒有一般課程邀請" /> : (
        <DataTable columns={["類別", "Email", "姓名", "題數／及格", "狀態", "結果", "是否集合", "建立時間", `核發${proofLabel}`]}>
          {courseRows.map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.wizardCardId ? (planWizardCardById(row.wizardCardId)?.name ?? row.wizardCardId) : "—"}</td>
              <td className="p-3">{row.recipientEmail}</td>
              <td className="p-3">{row.nameZh || row.nameEn ? `${row.nameZh} / ${row.nameEn}` : "—"}</td>
              <td className="p-3">{row.drawCount}／{row.passCount}</td>
              <td className="p-3">{quizMailInviteStatusLabel(row.status)}</td>
              <td className="p-3">{row.submittedAt ? (row.passed ? `通過 ${row.correctCount}` : `未過 ${row.correctCount}`) : "—"}</td>
              <td className="p-3">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(row.assembled)}
                    disabled={busyId === row.id}
                    onChange={async (event) => {
                      setBusyId(row.id);
                      try {
                        await services.setQuizMailAssembled(row.id, event.target.checked);
                        setError(null);
                        await client.invalidateQueries({ queryKey });
                      } catch (reason) {
                        setError(reason instanceof ClientError ? reason.message : "更新失敗");
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  />
                  {row.assembled ? "已集合" : "未集合"}
                </label>
              </td>
              <td className="p-3 whitespace-nowrap">{formatTaipei(row.createdAt)}</td>
              <td className="p-3 whitespace-nowrap">
                {row.certificateIssuedAt ? (
                  <span className="text-sm text-emerald-800">已核發 {row.certificateNo}</span>
                ) : (
                  <Button
                    disabled={!row.passed || busyId === row.id}
                    onClick={async () => {
                      setBusyId(row.id);
                      try {
                        const issued = await services.issueQuizMailCertificate(row.id);
                        setError(null);
                        setMessage(`已核發${proofLabel}並寄信：${issued.certificateNo}`);
                        await client.invalidateQueries({ queryKey });
                      } catch (reason) {
                        setError(reason instanceof ClientError ? reason.message : "核發失敗");
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >核發{proofLabel}</Button>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}


export function TrainingPlansHubPage() {
  return <Navigate to="/admin/training/company" replace />;
}

export function TrainingPlanCatalogPage() {
  const services = useServices();
  const client = useQueryClient();
  const desk = useQuery({ queryKey: ["admin-training-payments"], queryFn: () => services.trainingPaymentDesk() });
  const [planName, setPlanName] = useState("");
  const [planAmount, setPlanAmount] = useState(0);
  const [planDescription, setPlanDescription] = useState("");
  const [orgId, setOrgId] = useState("");
  const [planId, setPlanId] = useState("");
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const data = desk.data;
  return (
    <div className="space-y-4">
      <AdminPageHeader title="專班｜方案" actions={<CompanyHubTabs active="catalog" />} />
      <Card className="space-y-3">
        <SectionHeader title="建立訓練方案" />
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="方案名稱" required><TextInput value={planName} onChange={(event) => setPlanName(event.target.value)} /></Field>
          <Field label="金額（元）" required><TextInput type="number" value={planAmount} onChange={(event) => setPlanAmount(Number(event.target.value))} /></Field>
          <Field label="說明"><TextInput value={planDescription} onChange={(event) => setPlanDescription(event.target.value)} /></Field>
        </div>
        <Button onClick={async () => {
          try {
            await services.createTrainingPlan({ name: planName, amount: planAmount, description: planDescription, paymentUrl: "", isActive: true, kind: "TRAINING", categoryCode: null, wizardCardId: null, sizeMatch: null, wizardConfig: null, visibleUserIds: [] });
            setPlanName("");
            setPlanAmount(0);
            setPlanDescription("");
            setError(null);
            setMessage("已建立訓練方案");
            await client.invalidateQueries({ queryKey: ["admin-training-payments"] });
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "建立失敗");
          }
        }}>儲存方案</Button>
      </Card>
      <Card className="space-y-3">
        <SectionHeader title="發繳費單給業者" />
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="業者">
            <SelectInput value={orgId} onChange={(event) => setOrgId(event.target.value)}>
              <option value="">選擇業者</option>
              {(data?.organizations ?? []).map((org) => <option key={org.id} value={org.id}>{org.organizationName}</option>)}
            </SelectInput>
          </Field>
          <Field label="訓練方案">
            <SelectInput value={planId} onChange={(event) => setPlanId(event.target.value)}>
              <option value="">選擇方案</option>
              {(data?.plans ?? []).filter((plan) => plan.isActive).map((plan) => <option key={plan.id} value={plan.id}>{plan.name}（{plan.amount} 元）</option>)}
            </SelectInput>
          </Field>
        </div>
        <Button onClick={async () => {
          try {
            await services.issueTrainingPayment({ organizationId: orgId, planId });
            setError(null);
            setMessage("已發繳費單，業者未付款可見");
            await client.invalidateQueries({ queryKey: ["admin-training-payments"] });
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "開單失敗");
          }
        }}>發繳費單</Button>
      </Card>
      <SectionHeader title="訓練方案列表" hint={data ? `${data.plans.length} 筆` : undefined} />
      {(data?.plans.length ?? 0) === 0 ? <Empty title="尚無訓練方案" body="上方先建立方案。" /> : (
        <DataTable columns={["名稱", "金額", "狀態"]}>
          {(data?.plans ?? []).map((plan) => (
            <tr key={plan.id} className={tableRowClass}>
              <td className="p-3">{plan.name}</td>
              <td className="p-3">{plan.amount}</td>
              <td className="p-3">{plan.isActive ? "開放" : "關閉"}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <SectionHeader title="未付款（已發單）" />
      {(data?.awaitingPayment.length ?? 0) === 0 ? <Empty title="沒有未付款訓練單" /> : (
        <DataTable columns={["業者", "方案", "金額", "匯款單號"]}>
          {(data?.awaitingPayment ?? []).map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.organizationName}</td>
              <td className="p-3">{row.planName}</td>
              <td className="p-3">{row.amount}</td>
              <td className="p-3">{row.slipNo ?? "—"}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
    </div>
  );
}

export function TrainingPlanReconcilePage() {
  const services = useServices();
  const client = useQueryClient();
  const desk = useQuery({ queryKey: ["admin-training-payments"], queryFn: () => services.trainingPaymentDesk() });
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const data = desk.data;
  return (
    <div className="space-y-4">
      <AdminPageHeader title="專班｜核帳" actions={<CompanyHubTabs active="reconcile" />} />
      <SectionHeader title="待核帳（已上傳單據）" />
      {(data?.awaitingReconciliation.length ?? 0) === 0 ? <Empty title="沒有待核帳" /> : (
        <DataTable columns={["業者", "方案", "金額", ""]}>
          {(data?.awaitingReconciliation ?? []).map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.organizationName}</td>
              <td className="p-3">{row.planName}</td>
              <td className="p-3">{row.amount}</td>
              <td className="p-3">
                <Button variant="secondary" onClick={async () => {
                  try {
                    await services.confirmTrainingReconciliation({ paymentId: row.id });
                    setError(null);
                    setMessage(`已核帳：${row.planName}`);
                    await client.invalidateQueries({ queryKey: ["admin-training-payments"] });
                  } catch (reason) {
                    setError(reason instanceof ClientError ? reason.message : "核帳失敗");
                  }
                }}>核帳</Button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <SectionHeader title="最近已核帳" />
      {(data?.paid.length ?? 0) === 0 ? <Empty title="還沒有已核帳紀錄" /> : (
        <DataTable columns={["業者", "方案", "金額", "核帳時間"]}>
          {(data?.paid ?? []).map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.organizationName}</td>
              <td className="p-3">{row.planName}</td>
              <td className="p-3">{row.amount}</td>
              <td className="p-3 whitespace-nowrap">{row.accountingConfirmedAt ? new Date(row.accountingConfirmedAt).toLocaleString("zh-TW") : "—"}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <NoticeText notice={message} />
      {error ? <ErrorText message={error} /> : null}
    </div>
  );
}

/** @deprecated 改用 TrainingPlansHubPage／catalog／reconcile */
export function TrainingPaymentsAdminPage() {
  return <Navigate to="/admin/training/plans" replace />;
}
