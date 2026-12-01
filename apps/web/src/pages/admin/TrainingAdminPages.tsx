import { companyTrainingRequestStatusLabels, courseDeliveryLabels } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useServices } from "../../app/session";
import { authorizedResources } from "../../content/site-content";
import { CourseListPage } from "./AdminPages";
import { OrgLink } from "../../components/OrgLink";
import { AdminPageHeader, Badge, Button, Card, DataTable, Empty, ErrorText, Field, Modal, PendingNote, SectionHeader, SelectInput, TextArea, TextInput, tableRowClass, NoticeText, confirmDelete, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";

const legacyTabRedirects: Record<string, string> = {
  basic: "/admin/training/basic",
  bank: "/admin/training/basic-questions",
  policy: "/admin/training/basic-policy",
  company: "/admin/training/company-requests",
  certificates: "/admin/training/certificates",
};

export function CourseTrainingPage() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  if (tab && legacyTabRedirects[tab]) return <Navigate to={legacyTabRedirects[tab]} replace />;
  return (
    <div className="space-y-4">
      <AdminPageHeader title="課程梯次" description="管理公開線上／線下課程梯次與報名。" />
      <CourseListPage />
    </div>
  );
}

export function BasicCoursesAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="基礎課設定" description="建立基礎課單元：標題、說明、YouTube、觀看百分比與教材。與一般課程梯次分開。" />
      <BasicCoursesPanel />
    </div>
  );
}

export function BasicQuestionsAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="基礎題目檢測" description="只供基礎課測驗使用。獨立 Email 考試題庫請到「一般課題庫」。" />
      <QuestionBankPanel kind="basic" />
    </div>
  );
}

export function QuestionBankAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="管理｜一般課題庫" description="供獨立 Email 考試抽題（管理員線下邀請／業者線上邀請）。與基礎課題目、課程報名完全分開。" actions={<ManageTabs active="bank" />} />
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
      <AdminPageHeader title="基礎課門檻" description="是否擋驗證申請、基礎課抽題數與及格題數。獨立考試門檻在一般課題庫頁設定。" />
      <BasicPolicyPanel />
    </div>
  );
}

function ManageTabs({ active }: { active: "company" | "certificates" | "bank" }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "company" ? " is-primary" : ""}`} to="/admin/training/company-requests">報名表管理</Link>
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "certificates" ? " is-primary" : ""}`} to="/admin/training/certificates">證明管理</Link>
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "bank" ? " is-primary" : ""}`} to="/admin/training/question-bank">一般課題庫</Link>
    </div>
  );
}

export function TrainingManageHubPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="管理" description="報名表、證明與一般課題庫集中在這裡。" />
      <div className="mod-grid">
        <Link className="mod-tile" to="/admin/training/company-requests">
          <strong>報名表管理</strong>
          <span>審核業者單獨開班申請。</span>
        </Link>
        <Link className="mod-tile" to="/admin/training/certificates">
          <strong>證明管理</strong>
          <span>登錄一般課完課學員的訓練證書。</span>
        </Link>
        <Link className="mod-tile" to="/admin/training/question-bank">
          <strong>一般課題庫</strong>
          <span>維護獨立 Email 考試題目與門檻。</span>
        </Link>
      </div>
    </div>
  );
}

export function CompanyTrainingAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="管理｜報名表" description="審核業者單獨開班申請。" actions={<ManageTabs active="company" />} />
      <CompanyPanel />
    </div>
  );
}

export function TrainingCertificatesAdminPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="管理｜證明" description="完課學員的訓練證書在這裡登錄。已登錄的證書會列出編號、核發日與到期日。" actions={<ManageTabs active="certificates" />} />
      <CertificatesPanel />
    </div>
  );
}

function BasicPolicyPanel() {
  const services = useServices();
  const client = useQueryClient();
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const bank = useQuery({ queryKey: ["admin-question-bank"], queryFn: () => services.adminQuestionBank() });
  const [form, setForm] = useState<{ requireBasicBeforeApply: boolean; quizDrawCount: number; quizPassCount: number } | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const current = form ?? (policy.data ? {
    requireBasicBeforeApply: policy.data.requireBasicBeforeApply,
    quizDrawCount: policy.data.quizDrawCount,
    quizPassCount: policy.data.quizPassCount,
  } : null);
  if (policy.isLoading || !policy.data || !current) return <p>載入中…</p>;
  return (
    <Card className="space-y-3">
      <p className="text-sm text-[var(--muted)]">基礎題庫目前 {bank.data?.length ?? "…"} 題。只影響基礎課測驗，不影響一般課。</p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={current.requireBasicBeforeApply} onChange={(event) => setForm({ ...current, requireBasicBeforeApply: event.target.checked })} />未完成基礎課不可建立／送出驗證申請</label>
      <Field label="基礎課隨機抽題數"><TextInput type="number" value={current.quizDrawCount} onChange={(event) => setForm({ ...current, quizDrawCount: Number(event.target.value) })} /></Field>
      <Field label="基礎課及格需答對題數"><TextInput type="number" value={current.quizPassCount} onChange={(event) => setForm({ ...current, quizPassCount: Number(event.target.value) })} /></Field>
      <Button onClick={async () => {
        try {
          await services.saveBasicTrainingPolicy({ ...current, expectedVersion: policy.data.version });
          setError(null);
          setMessage("已儲存基礎課門檻");
          setForm(null);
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
      <SectionHeader title="獨立考試門檻" hint={`一般課題庫 ${bank.data?.length ?? 0} 題。與基礎課、課程報名分開。`} />
      <Field label="預設隨機抽題數" hint="門檻預設；寄 Email 測驗另可勾選 10 或 20 題覆寫本次抽題。"><TextInput type="number" value={current.courseQuizDrawCount} onChange={(event) => setForm({ ...current, courseQuizDrawCount: Number(event.target.value) })} /></Field>
      <Field label="預設及格需答對題數"><TextInput type="number" value={current.courseQuizPassCount} onChange={(event) => setForm({ ...current, courseQuizPassCount: Number(event.target.value) })} /></Field>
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
        title="基礎課列表"
        hint="業者完成全部必做基礎課並通過測驗後，才能建立驗證申請。"
        actions={<Button onClick={startNew}>＋ 新增基礎課</Button>}
      />
      {modules.isLoading ? <p>載入中…</p> : null}
      {!modules.isLoading && (modules.data ?? []).length === 0 ? <Empty title="尚無基礎課" body="按右上角「＋ 新增基礎課」建立第一門。" /> : null}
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
        <Modal title={editing === "new" ? "新增基礎課" : "編輯基礎課"} onClose={() => setEditing(null)}>
        <div className="max-h-[75vh] space-y-3 overflow-y-auto">
          <Field label="標題"><TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：基礎課1" /></Field>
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
            {pendingMaterial ? <p className="mt-2 text-sm">已選擇 {pendingMaterial.name}。按下儲存基礎課就會上傳。</p> : null}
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
            }}>儲存基礎課</Button>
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
  "題目,選項,正解索引",
  "穆斯林友善服務中，酒精類飲料應如何處理？,可與 Halal 餐點並陳|應避免提供或以明確方式與 Halal 區隔|只可在大廳販售|沒有限制,1",
  "肉品若要符合 Halal，通常需要什麼？,只要新鮮即可|Halal 證書與可追溯採購證明|進口即可|廚師口頭保證即可,1",
  "現場複審主要核對什麼？,只看合約金額|業者送件附件，必要時可加拍現場存證|只看社群貼文|只看統編,1",
].join("\n");

const QUESTION_BANK_JSON_TEMPLATE = `${JSON.stringify([
  {
    prompt: "穆斯林友善服務中，酒精類飲料應如何處理？",
    options: ["可與 Halal 餐點並陳", "應避免提供或以明確方式與 Halal 區隔", "只可在大廳販售", "沒有限制"],
    correctIndex: 1,
  },
  {
    prompt: "肉品若要符合 Halal，通常需要什麼？",
    options: ["只要新鮮即可", "Halal 證書與可追溯採購證明", "進口即可", "廚師口頭保證即可"],
    correctIndex: 1,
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
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const label = kind === "basic" ? "基礎題庫" : "一般課題庫";
  function startNew() {
    setEditing("new");
    setShowImport(false);
    setPrompt("");
    setOptionDraft(emptyOptionDraft());
    setCorrectLabel("A");
    setError(null);
  }
  function startEdit(id: string) {
    const question = bank.data?.find((item) => item.id === id);
    if (!question) return;
    setEditing(id);
    setPrompt(question.prompt);
    setOptionDraft(optionsToDraft(question.options));
    setCorrectLabel(OPTION_LABELS[question.correctIndex ?? 0] ?? "A");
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
            </ul>
            <p className="mt-2 font-medium">JSON 欄位</p>
            <p className="text-[var(--muted)]">陣列，每題含 <code>prompt</code>、<code>options</code>（四個字串）、<code>correctIndex</code>（0～3）。</p>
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
        <DataTable columns={["#", "題目", "選項", "正確答案", "操作"]}>
          {(bank.data ?? []).map((question, index) => (
            <tr key={question.id} className={`${tableRowClass} align-top`}>
              <td className="p-3">{index + 1}</td>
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
      {!rows.isLoading && list.length === 0 ? <Empty title="沒有專班申請" body="業者送出後會出現在這裡。" /> : null}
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

function CertificatesPanel() {
  const services = useServices();
  const courses = useQuery({ queryKey: ["admin-courses"], queryFn: () => services.courses("manage") });
  const issued = useQuery({ queryKey: ["training-certificates"], queryFn: () => services.trainingCertificates() });
  const [courseId, setCourseId] = useState("");
  const enrollments = useQuery({ queryKey: ["admin-course-enrollments", courseId], queryFn: () => services.courseEnrollments(courseId), enabled: Boolean(courseId) });
  const [form, setForm] = useState({ enrollmentId: "", certificateNo: "", issuedOnDate: "", validUntilDate: "" });
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const completed = (enrollments.data ?? []).filter((item) => item.quizPassed);
  const editing = completed.find((item) => item.id === form.enrollmentId) ?? null;
  const issuedRows = issued.data ?? [];
  return (
    <div className="space-y-3">
      <SectionHeader title="已登錄證書" hint={issuedRows.length ? `共 ${issuedRows.length} 張` : undefined} />
      {issued.isLoading ? <p>載入中…</p> : null}
      {!issued.isLoading && issuedRows.length === 0 ? <Empty title="還沒有訓練證書" body="下方選擇課程，對已通過測驗的學員登錄編號、核發日與到期日。" /> : null}
      {issuedRows.length > 0 ? (
        <DataTable columns={["課程", "學員", "證書編號", "核發日", "到期日"]}>
          {issuedRows.map((item) => (
            <tr key={item.id} className={tableRowClass}>
              <td className="p-3">{item.courseTitle}</td>
              <td className="p-3 font-medium"><OrgLink name={item.userName} userId={item.userId} /></td>
              <td className="p-3">{item.certificateNo}</td>
              <td className="p-3 whitespace-nowrap">{item.issuedOnDate}</td>
              <td className="p-3 whitespace-nowrap">{item.validUntilDate}</td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      <SectionHeader
        title="通過測驗學員"
        hint="證明與獨立 Email 考試尚未串起來；此頁暫依舊有報名通過紀錄登錄，之後會重做。"
        actions={
          <SelectInput className="w-64" aria-label="課程" value={courseId} onChange={(event) => { setCourseId(event.target.value); setForm((current) => ({ ...current, enrollmentId: "" })); }}>
            <option value="">選擇課程</option>
            {(courses.data ?? []).map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </SelectInput>
        }
      />
      <NoticeText notice={editing ? null : message} />
      {!courseId ? <Empty title="先選課程" body="選擇課程後會列出通過測驗的學員，以及已登錄的編號、核發日、到期日。" /> : null}
      {courseId && enrollments.isLoading ? <p>載入中…</p> : null}
      {courseId && !enrollments.isLoading && completed.length === 0 ? <Empty title="這門課還沒有可登錄證明的學員" body="考試與課程報名已分開；證明／時數銜接之後再做。此頁暫看舊有報名通過紀錄。" /> : null}
      {completed.length > 0 ? (
        <DataTable columns={["學員", "證書編號", "核發日", "到期日", "操作"]}>
          {completed.map((item) => (
            <tr key={item.id} className={tableRowClass}>
              <td className="p-3 font-medium"><OrgLink name={item.userName} userId={item.userId} /></td>
              <td className="p-3">{item.trainingCertificateNo ?? <span className="text-[var(--muted)]">尚未登錄</span>}</td>
              <td className="p-3 whitespace-nowrap">{item.trainingCertificateIssuedOn ?? "—"}</td>
              <td className="p-3 whitespace-nowrap">{item.trainingCertificateValidUntil ?? "—"}</td>
              <td className="p-3">
                <button type="button" className="table-action" onClick={() => { setMessage(null); setError(null); setForm({ enrollmentId: item.id, certificateNo: item.trainingCertificateNo ?? "", issuedOnDate: item.trainingCertificateIssuedOn ?? "", validUntilDate: item.trainingCertificateValidUntil ?? "" }); }}>
                  {item.trainingCertificateNo ? "更新" : "登錄證書"}
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : null}
      {editing ? (
        <Modal title={`${editing.userName} 的訓練證書`} onClose={() => setForm({ ...form, enrollmentId: "" })}>
          <div className="space-y-3">
            <Field label="證書編號"><TextInput value={form.certificateNo} onChange={(event) => setForm({ ...form, certificateNo: event.target.value })} /></Field>
            <Field label="核發日"><TextInput type="date" value={form.issuedOnDate} onChange={(event) => setForm({ ...form, issuedOnDate: event.target.value })} /></Field>
            <Field label="到期日"><TextInput type="date" value={form.validUntilDate} onChange={(event) => setForm({ ...form, validUntilDate: event.target.value })} /></Field>
            <Button onClick={async () => {
              try {
                await services.registerTrainingCertificate(form);
                setError(null);
                setMessage(`已登錄 ${editing.userName} 的訓練證書`);
                setForm({ ...form, enrollmentId: "" });
                await enrollments.refetch();
                await issued.refetch();
              } catch (reason) {
                setError(reason instanceof ClientError ? reason.message : "登錄失敗");
              }
            }}>儲存證書</Button>
            {error ? <ErrorText message={error} /> : null}
          </div>
        </Modal>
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
        description="所有課程上課資料集中在這裡。實際上傳仍在基礎課設定或課程管理；業者報名後可在教育訓練「課程資源下載」取得。"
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
  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="資源下載｜授權資源"
        description="給客戶使用的授權檔案（菜單、規範、標章等）。正式檔案與授權規則待確認後才會上傳開放；這裡先對齊業者端清單。"
        actions={<ResourceTabs active="authorized" />}
      />
      <PendingNote />
      {authorizedResources.map((item) => (
        <Card key={item.title} className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-medium">{item.title}</p>
          <span className="text-sm text-[var(--muted)]">{item.status}</span>
        </Card>
      ))}
    </div>
  );
}

export function QuizMailAdminPage() {
  const services = useServices();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ["admin-quiz-mail"], queryFn: () => services.listQuizMailInvites() });
  const [emails, setEmails] = useState("");
  const [drawCount, setDrawCount] = useState<10 | 20>(10);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <AdminPageHeader title="線下測驗邀請" description="輸入學員 Email（每行一個），勾選 10 或 20 題後寄出。" />
      <Card className="space-y-3">
        <Field label="收件 Email（每行一個）" required>
          <TextArea rows={6} value={emails} onChange={(event) => setEmails(event.target.value)} placeholder={"student1@example.com\nstudent2@example.com"} />
        </Field>
        <Field label="抽題數">
          <SelectInput value={String(drawCount)} onChange={(event) => setDrawCount(Number(event.target.value) === 20 ? 20 : 10)}>
            <option value="10">10 題</option>
            <option value="20">20 題</option>
          </SelectInput>
        </Field>
        <Button onClick={async () => {
          const list = emails.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean);
          if (list.length === 0) {
            setError("請至少填一個 Email");
            return;
          }
          try {
            const result = await services.sendQuizMailInvites({ emails: list, drawCount });
            setError(null);
            const demo = result.items.find((item) => item.demoInviteUrl)?.demoInviteUrl;
            setMessage(demo ? `已寄出 ${result.sent} 封（展示連結：${demo}）` : `已寄出 ${result.sent} 封`);
            setEmails("");
            await client.invalidateQueries({ queryKey: ["admin-quiz-mail"] });
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "寄送失敗");
          }
        }}>寄出測驗連結</Button>
        <NoticeText notice={message} />
        {error ? <ErrorText message={error} /> : null}
      </Card>
      {(rows.data?.length ?? 0) === 0 ? <Empty title="還沒有邀請" body="上方寄出後會出現在這裡。" /> : (
        <DataTable columns={["Email", "姓名", "題數", "狀態", "結果", "建立時間"]}>
          {(rows.data ?? []).map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.recipientEmail}</td>
              <td className="p-3">{row.nameZh || row.nameEn ? `${row.nameZh} / ${row.nameEn}` : "—"}</td>
              <td className="p-3">{row.drawCount}</td>
              <td className="p-3">{row.status}</td>
              <td className="p-3">{row.submittedAt ? (row.passed ? `通過 ${row.correctCount}` : `未過 ${row.correctCount}`) : "—"}</td>
              <td className="p-3 whitespace-nowrap">{new Date(row.createdAt).toLocaleString("zh-TW")}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}

function TrainingPlanTabs({ active }: { active: "catalog" | "reconcile" }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "catalog" ? " is-primary" : ""}`} to="/admin/training/plans/catalog">方案</Link>
      <Link className={`btn rounded-md px-3 py-2 text-sm no-underline${active === "reconcile" ? " is-primary" : ""}`} to="/admin/training/plans/reconcile">核帳</Link>
    </div>
  );
}

export function TrainingPlansHubPage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="訓練方案" description="教育訓練收費：先建立方案並發繳費單，業者上傳單據後再核帳。不發約、不開通驗證服務。" />
      <div className="mod-grid">
        <Link className="mod-tile" to="/admin/training/plans/catalog">
          <strong>方案</strong>
          <span>建立訓練方案、發繳費單給業者（會出現在業者未付款）。</span>
        </Link>
        <Link className="mod-tile" to="/admin/training/plans/reconcile">
          <strong>核帳</strong>
          <span>業者上傳繳費單據後，在此核對並完成核帳。</span>
        </Link>
      </div>
    </div>
  );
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
      <AdminPageHeader title="訓練方案｜方案" description="建立教育訓練收費方案，並發繳費單給業者（會出現在業者未付款）。" actions={<TrainingPlanTabs active="catalog" />} />
      <Card className="space-y-3">
        <SectionHeader title="建立訓練方案" />
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="方案名稱" required><TextInput value={planName} onChange={(event) => setPlanName(event.target.value)} /></Field>
          <Field label="金額（元）" required><TextInput type="number" value={planAmount} onChange={(event) => setPlanAmount(Number(event.target.value))} /></Field>
          <Field label="說明"><TextInput value={planDescription} onChange={(event) => setPlanDescription(event.target.value)} /></Field>
        </div>
        <Button onClick={async () => {
          try {
            await services.createTrainingPlan({ name: planName, amount: planAmount, description: planDescription, paymentUrl: "", isActive: true, kind: "TRAINING", visibleUserIds: [] });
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
        <SectionHeader title="發繳費單給業者" hint="狀態會進未付款，業者依匯款單上傳單據。" />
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
      {(data?.awaitingPayment.length ?? 0) === 0 ? <Empty title="沒有未付款訓練單" body="發繳費單後會出現在這裡與業者未付款。" /> : (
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
      <AdminPageHeader title="訓練方案｜核帳" description="業者上傳繳費單據後，在此核帳。不發約、不開通驗證服務。" actions={<TrainingPlanTabs active="reconcile" />} />
      <SectionHeader title="待核帳（已上傳單據）" />
      {(data?.awaitingReconciliation.length ?? 0) === 0 ? <Empty title="沒有待核帳" body="業者上傳繳費單據後會出現在這裡。" /> : (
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
      {(data?.paid.length ?? 0) === 0 ? <Empty title="還沒有已核帳紀錄" body="完成核帳後會列在這裡。" /> : (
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
