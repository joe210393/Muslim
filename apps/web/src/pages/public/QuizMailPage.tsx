import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useServices } from "../../app/session";
import { Button, Card, ErrorText, Field, TextInput } from "../../components/ui";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";

type Step = "load" | "email" | "profile" | "quiz" | "done";

export function QuizMailPage() {
  const { token = "" } = useParams();
  const services = useServices();
  const client = useQueryClient();
  const [step, setStep] = useState<Step>("load");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    status: string;
    drawCount: number;
    passCount: number;
    expiresAt: string;
    maskedEmail: string;
    passed: boolean;
  } | null>(null);
  const [email, setEmail] = useState("");
  const [nameZh, setNameZh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [passCount, setPassCount] = useState(0);
  const [questions, setQuestions] = useState<Array<{ id: string; prompt: string; options: string[] }>>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ passed: boolean; correctCount: number; drawCount: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await services.quizMailPreview(token);
        if (cancelled) return;
        setPreview(data);
        if (data.status === "SUBMITTED") {
          setResult({ passed: data.passed, correctCount: 0, drawCount: data.drawCount });
          setStep("done");
        } else if (data.status === "EXPIRED") {
          setError("測驗連結已過期");
          setStep("email");
        } else {
          setStep("email");
        }
      } catch (reason) {
        if (!cancelled) {
          setError(reason instanceof ClientError ? reason.message : "無法開啟測驗連結");
          setStep("email");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [services, token]);

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold">線上測驗</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">輸入邀請信的 Email，確認後填寫中英文姓名即可作答，不必註冊。</p>
      </div>
      {preview ? (
        <Card className="space-y-1 text-sm">
          <p>邀請信箱：{preview.maskedEmail}</p>
          <p>題數 {preview.drawCount}／及格 {preview.passCount}</p>
          <p>有效至 {new Date(preview.expiresAt).toLocaleString("zh-TW")}</p>
        </Card>
      ) : null}
      {error ? <ErrorText message={error} /> : null}

      {step === "load" ? <p>載入中…</p> : null}

      {step === "email" ? (
        <Card className="space-y-3">
          <Field label="收到測驗信的 Email" required>
            <TextInput type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
          </Field>
          <Button onClick={async () => {
            try {
              const entered = await services.quizMailEnter(token, { email });
              setError(null);
              setPassCount(entered.passCount);
              if (entered.submitted) {
                setResult({ passed: entered.passed, correctCount: 0, drawCount: preview?.drawCount ?? 0 });
                setStep("done");
                return;
              }
              if (entered.nameZh) setNameZh(entered.nameZh);
              if (entered.nameEn) setNameEn(entered.nameEn);
              if (entered.hasStarted) {
                const session = await services.quizMailStart(token, {
                  email,
                  nameZh: entered.nameZh || nameZh || "未填",
                  nameEn: entered.nameEn || nameEn || "N/A",
                });
                setQuestions(session.questions);
                setPassCount(session.passCount);
                setStep("quiz");
                return;
              }
              setStep("profile");
            } catch (reason) {
              setError(reason instanceof ClientError ? reason.message : "無法驗證 Email");
            }
          }}>確認 Email</Button>
        </Card>
      ) : null}

      {step === "profile" ? (
        <Card className="space-y-3">
          <Field label="中文姓名" required><TextInput value={nameZh} onChange={(event) => setNameZh(event.target.value)} /></Field>
          <Field label="英文姓名" required><TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} /></Field>
          <p className="text-sm text-[var(--muted)]">日後核發證書會使用這組姓名。</p>
          <Button onClick={async () => {
            try {
              const session = await services.quizMailStart(token, { email, nameZh, nameEn });
              setQuestions(session.questions);
              setPassCount(session.passCount);
              setAnswers({});
              setError(null);
              setStep("quiz");
            } catch (reason) {
              setError(reason instanceof ClientError ? reason.message : "無法開始測驗");
            }
          }}>開始測驗</Button>
        </Card>
      ) : null}

      {step === "quiz" ? (
        <Card className="space-y-4">
          <h2 className="font-medium">作答（答對 {passCount} 題及格）</h2>
          {questions.map((question, index) => (
            <fieldset key={question.id} className="space-y-1">
              <legend className="text-sm font-medium">{index + 1}. {question.prompt}</legend>
              {question.options.map((option, optionIndex) => (
                <label key={option} className="flex gap-2 text-sm">
                  <input type="radio" name={question.id} checked={answers[question.id] === optionIndex} onChange={() => setAnswers({ ...answers, [question.id]: optionIndex })} />
                  {option}
                </label>
              ))}
            </fieldset>
          ))}
          <Button onClick={async () => {
            if (questions.some((question) => answers[question.id] == null)) {
              setError("請答完全部題目");
              return;
            }
            try {
              const submitted = await services.quizMailSubmit(token, {
                email,
                answers: questions.map((question) => ({ questionId: question.id, selectedIndex: answers[question.id] ?? 0 })),
              });
              setResult(submitted);
              setError(null);
              setStep("done");
              await invalidateWorkspaceDesk(client);
            } catch (reason) {
              setError(reason instanceof ClientError ? reason.message : "交卷失敗");
            }
          }}>交卷</Button>
        </Card>
      ) : null}

      {step === "done" && result ? (
        <Card className="space-y-2">
          <p className={result.passed ? "text-emerald-800" : ""}>
            {result.passed ? "測驗通過" : "尚未及格"}
            {result.correctCount > 0 ? `（答對 ${result.correctCount}/${result.drawCount}）` : ""}
          </p>
          <Link className="text-sm text-[var(--link)]" to="/">回首頁</Link>
        </Card>
      ) : null}
    </div>
  );
}
