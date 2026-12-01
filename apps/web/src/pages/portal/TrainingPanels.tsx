import { companyTrainingRequestStatusLabels, courseDeliveryLabels, type BasicTrainingStatus } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useServices } from "../../app/session";
import { YoutubeWatchPlayer } from "../../components/YoutubeWatchPlayer";
import { Button, Card, Empty, ErrorText, Field, SelectInput, TextArea, TextInput } from "../../components/ui";
import { ClientError } from "../../services/types";

function clock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function BasicTrainingGate({ children }: { children: (data: BasicTrainingStatus) => ReactNode }) {
  const services = useServices();
  const payments = useQuery({ queryKey: ["my-payments"], queryFn: () => services.myPayments() });
  const unlocked = payments.data?.serviceUnlocked === true;
  const status = useQuery({
    queryKey: ["basic-training"],
    queryFn: () => services.basicTrainingStatus(),
    enabled: unlocked,
  });
  if (payments.isLoading || (unlocked && status.isLoading)) return <p>載入中…</p>;
  if (payments.isSuccess && !unlocked) {
    return (
      <Card className="space-y-2 text-sm">
        <p className="font-medium">請先完成方案付款與核帳</p>
        <p className="text-[var(--muted)]">核帳完成後才能使用基礎課與基礎測驗；通過測驗後才能建立驗證申請。</p>
        <Link className="text-[var(--link)]" to="/portal/payments">前往方案與付款</Link>
      </Card>
    );
  }
  if (!status.data) return <ErrorText message="無法載入基礎教育訓練" />;
  return <>{children(status.data)}</>;
}

/** 基礎課程入口（與資源下載相同：兩個子連結）。 */
export function BasicTrainingHubPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">基礎課程</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">先看影片，再參加測驗。與一般線上課程分開。</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Link className="mod-tile" to="/portal/training/basic-videos">
          <span>基礎課程影片</span>
          <span className="text-sm text-[var(--muted)]">必做內容需觀看達標</span>
        </Link>
        <Link className="mod-tile" to="/portal/training/basic-quiz">
          <span>基礎課程測驗</span>
          <span className="text-sm text-[var(--muted)]">達標後隨機抽題作答</span>
        </Link>
      </div>
    </div>
  );
}

export function BasicTrainingVideosPage() {
  const services = useServices();
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">基礎課程影片</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">必做影片達標後，再到「基礎課程測驗」作答。</p>
      </div>
      <BasicTrainingGate>
        {(data) => (
          <>
            <Card className="space-y-2 text-sm">
              <p>{data.policy.requireBasicBeforeApply ? "完成基礎課程影片與測驗後，才能建立驗證申請。" : "目前後台未強制基礎課程才可申請；仍建議先完成。"}</p>
              <p>
                狀態：
                {data.passed
                  ? "已完成"
                  : data.requiredComplete
                    ? "內容已達標，可前往基礎課程測驗"
                    : "請先觀看必做影片至系統標示完成"}
              </p>
              {data.passed ? (
                <p className="text-emerald-800">基礎課程已完成。此區塊不發放證書。</p>
              ) : data.requiredComplete ? (
                <p><Link className="text-[var(--link)]" to="/portal/training/basic-quiz">前往基礎課程測驗</Link></p>
              ) : null}
            </Card>
            {data.modules.length === 0 ? <Empty title="尚無基礎課程" body="管理員建立後會出現在這裡。" /> : null}
            {data.modules.map((module) => {
              const watchedSeconds = module.watchedSeconds ?? 0;
              const durationSeconds = module.videoDurationSeconds ?? 0;
              const watchedPercent = durationSeconds > 0 ? Math.min(100, Math.round((watchedSeconds / durationSeconds) * 100)) : 0;
              const passPercent = module.requiredWatchPercent;
              return (
                <Card key={module.id} className="space-y-2">
                  <h2 className="font-medium">{module.title}{module.isRequired ? "（必做）" : ""}</h2>
                  {module.description ? <p className="whitespace-pre-wrap text-sm">{module.description}</p> : null}
                  {module.youtubeUrl ? (
                    <YoutubeWatchPlayer
                      youtubeUrl={module.youtubeUrl}
                      title={module.title}
                      trackProgress={!module.completed && !data.passed}
                      onProgress={(seconds, videoDurationSeconds) => {
                        if (module.completed || data.passed || (seconds <= watchedSeconds && videoDurationSeconds <= durationSeconds)) return;
                        void services.recordBasicModuleWatch(module.id, { watchedSeconds: seconds, videoDurationSeconds }).then((next) => {
                          const updated = next.modules.find((item) => item.id === module.id);
                          if (updated?.completed && !module.completed) {
                            setMessage(`系統已標示完成：${module.title}`);
                            setError(null);
                          }
                          client.setQueryData(["basic-training"], next);
                        }).catch((reason) => setError(reason instanceof ClientError ? reason.message : "觀看進度沒有寫入"));
                      }}
                    />
                  ) : (
                    <p className="text-sm text-[var(--muted)]">此課尚未設定影片，請聯絡管理員。</p>
                  )}
                  <p className="text-sm text-[var(--muted)]">
                    需觀看至少 {passPercent}%；目前 {watchedPercent}%（{clock(watchedSeconds)}{durationSeconds ? `／${clock(durationSeconds)}` : ""}）。
                    {module.completed ? " 系統已標示完成。" : " 達標後由系統自動標示，無需自行點選。"}
                  </p>
                  {module.hasMaterial ? (
                    <Button variant="secondary" onClick={async () => {
                      const file = await services.downloadBasicModuleMaterial(module.id);
                      const url = URL.createObjectURL(file.blob);
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = file.name;
                      link.click();
                    }}>下載教材{module.materialName ? `（${module.materialName}）` : ""}</Button>
                  ) : null}
                  {module.completed ? <p className="text-sm text-emerald-800">系統已標示完成</p> : null}
                </Card>
              );
            })}
            {message ? <p className="text-sm text-emerald-800">{message}</p> : null}
            {error ? <ErrorText message={error} /> : null}
          </>
        )}
      </BasicTrainingGate>
    </div>
  );
}

export function BasicTrainingQuizPage() {
  const services = useServices();
  const client = useQueryClient();
  const status = useQuery({ queryKey: ["basic-training"], queryFn: () => services.basicTrainingStatus() });
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quiz, setQuiz] = useState<NonNullable<Awaited<ReturnType<typeof services.startBasicQuiz>>> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function refresh() {
    await client.invalidateQueries({ queryKey: ["basic-training"] });
  }
  useEffect(() => {
    if (status.data?.activeAttempt) {
      setQuiz(status.data.activeAttempt);
      setAnswers({});
    }
  }, [status.data?.activeAttempt?.attemptId]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">基礎課程測驗</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">必做影片達標後在此測驗。與會員區「線上測驗」（獨立 Email 考試）完全分開。</p>
      </div>
      <BasicTrainingGate>
        {(data) => {
          const activeQuiz = quiz ?? data.activeAttempt;
          return (
            <>
              <Card className="space-y-2 text-sm">
                <p>抽 {data.policy.quizDrawCount} 題，答對 {data.policy.quizPassCount} 題及格。</p>
                <p>
                  狀態：
                  {data.passed
                    ? "已通過"
                    : data.requiredComplete
                      ? (data.canTakeQuiz || activeQuiz ? "可參加測驗" : "題庫不足，請聯絡管理員")
                      : "請先完成基礎課程影片"}
                </p>
                {data.lastCorrectCount != null && data.lastDrawCount != null ? (
                  <p>最近一次測驗：答對 {data.lastCorrectCount}/{data.lastDrawCount}</p>
                ) : null}
                {data.passed ? (
                  <p className="text-emerald-800">基礎課程已完成。此區塊不發放證書。</p>
                ) : !data.requiredComplete ? (
                  <p><Link className="text-[var(--link)]" to="/portal/training/basic-videos">前往基礎課程影片</Link></p>
                ) : null}
              </Card>
              {!data.passed && data.canTakeQuiz && !activeQuiz ? (
                <Card className="space-y-3">
                  <p className="text-sm text-[var(--muted)]">系統會從基礎題庫隨機抽出 {data.policy.quizDrawCount} 題，答對 {data.policy.quizPassCount} 題即通過。</p>
                  <Button onClick={async () => {
                    try {
                      const session = await services.startBasicQuiz();
                      setQuiz(session);
                      setAnswers({});
                      setError(null);
                      await refresh();
                    } catch (reason) {
                      setError(reason instanceof ClientError ? reason.message : "無法開始測驗");
                    }
                  }}>開始測驗</Button>
                </Card>
              ) : null}
              {activeQuiz ? (
                <Card className="space-y-3">
                  <h2 className="font-medium">基礎課程測驗（抽 {activeQuiz.drawCount} 題，答對 {activeQuiz.passCount} 題及格）</h2>
                  {activeQuiz.questions.map((question) => (
                    <div key={question.id} className="space-y-2 border-t border-[var(--line)] pt-3">
                      <p className="text-sm">{question.prompt}</p>
                      {question.options.map((option, index) => (
                        <label key={`${question.id}-${index}`} className="flex items-center gap-2 text-sm">
                          <input type="radio" name={question.id} checked={answers[question.id] === index} onChange={() => setAnswers((current) => ({ ...current, [question.id]: index }))} />
                          {option}
                        </label>
                      ))}
                    </div>
                  ))}
                  <Button onClick={async () => {
                    try {
                      const payload = activeQuiz.questions.map((question) => ({ questionId: question.id, selectedIndex: answers[question.id] ?? -1 }));
                      if (payload.some((item) => item.selectedIndex < 0)) {
                        setError("請答完所有題目");
                        return;
                      }
                      const result = await services.submitBasicQuiz({ attemptId: activeQuiz.attemptId, answers: payload });
                      setQuiz(null);
                      setAnswers({});
                      setError(null);
                      setMessage(result.justPassed
                        ? `測驗通過（答對 ${result.correctCount}/${result.drawCount}），基礎課程已完成。`
                        : `尚未及格（答對 ${result.correctCount}/${result.drawCount}），可再考一次。`);
                      await refresh();
                    } catch (reason) {
                      setError(reason instanceof ClientError ? reason.message : "交卷失敗");
                    }
                  }}>交卷</Button>
                </Card>
              ) : null}
              {message ? <p className="text-sm text-emerald-800">{message}</p> : null}
              {error ? <ErrorText message={error} /> : null}
              {data.passed ? <p className="text-sm"><Link className="text-[var(--link)]" to="/portal/applications">前往驗證申請</Link></p> : null}
            </>
          );
        }}
      </BasicTrainingGate>
    </div>
  );
}

export function CompanyTrainingPanel() {
  const services = useServices();
  const client = useQueryClient();
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const rows = useQuery({ queryKey: ["company-training"], queryFn: () => services.myCompanyTrainingRequests() });
  const [form, setForm] = useState({ headcount: 20, preferredStartsOn: "", preferredEndsOn: "", delivery: "OFFLINE" as "ONLINE" | "OFFLINE", location: "", note: "" });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const min = policy.data?.privateRequestMinHeadcount ?? 20;
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="font-medium">申請單獨開班</h2>
        <p className="text-sm text-[var(--muted)]">人數至少 {min} 人才能送出，由管理員評估是否為貴公司單獨開立。初版核准後不會自動建課。</p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="預計人數" required><TextInput type="number" value={form.headcount} onChange={(event) => setForm({ ...form, headcount: Number(event.target.value) })} /></Field>
          <Field label="上課方式" required>
            <SelectInput value={form.delivery} onChange={(event) => setForm({ ...form, delivery: event.target.value as "ONLINE" | "OFFLINE" })}>
              <option value="OFFLINE">線下</option>
              <option value="ONLINE">線上</option>
            </SelectInput>
          </Field>
          <Field label="希望開始日" required><TextInput type="date" value={form.preferredStartsOn} onChange={(event) => setForm({ ...form, preferredStartsOn: event.target.value })} /></Field>
          <Field label="希望結束日" required><TextInput type="date" value={form.preferredEndsOn} onChange={(event) => setForm({ ...form, preferredEndsOn: event.target.value })} /></Field>
          {form.delivery === "OFFLINE" ? <Field label="希望地點" required><TextInput value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></Field> : null}
          <Field label="說明"><TextArea value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} /></Field>
        </div>
        <Button onClick={async () => {
          try {
            if (form.headcount < min) {
              setError(`專班申請至少需要 ${min} 人`);
              setMessage(null);
              return;
            }
            const saved = await services.saveCompanyTrainingRequest(form);
            await services.submitCompanyTrainingRequest(saved.id, saved.version);
            setError(null);
            setMessage("已送出專班申請");
            await client.invalidateQueries({ queryKey: ["company-training"] });
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "送出失敗");
          }
        }}>儲存並送出</Button>
        {message ? <p className="text-sm text-emerald-800">{message}</p> : null}
        {error ? <ErrorText message={error} /> : null}
      </Card>
      <div className="space-y-2">
        <h2 className="font-medium">我的專班申請</h2>
        {rows.isLoading ? <p>載入中…</p> : null}
        {(rows.data ?? []).length === 0 ? <Empty title="還沒有專班申請" body="上方填寫後即可送出。" /> : null}
        {(rows.data ?? []).map((item) => (
          <Card key={item.id} className="space-y-1 text-sm">
            <p className="font-medium">{companyTrainingRequestStatusLabels[item.status].label} · {item.headcount} 人</p>
            <p>{item.preferredStartsOn} 至 {item.preferredEndsOn} · {courseDeliveryLabels[item.delivery].label}{item.location ? ` · ${item.location}` : ""}</p>
            {item.adminNote ? <p>管理員意見：{item.adminNote}</p> : null}
          </Card>
        ))}
      </div>
    </div>
  );
}
