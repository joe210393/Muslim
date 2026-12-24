import { companyTrainingRequestStatusLabels, courseDeliveryLabels, type BasicTrainingStatus } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { YoutubeWatchPlayer } from "../../components/YoutubeWatchPlayer";
import { Button, Card, Empty, ErrorText, Field, SelectInput, TextArea, TextInput } from "../../components/ui";
import { ClientError } from "../../services/types";

function clock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function publicTrainingDescription(text: string | null | undefined) {
  return String(text ?? "")
    .replaceAll("示範設定。", "")
    .replaceAll("正式教材待甲方提供後替換。", "")
    .replaceAll("正式流程說明待確認。", "")
    .replace(/\s+/g, " ")
    .trim();
}

function BasicTrainingGate({ children }: { children: (data: BasicTrainingStatus) => ReactNode }) {
  const services = useServices();
  const session = useSession();
  const [params] = useSearchParams();
  const requestedPaymentId = params.get("paymentId") ?? "";
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const requestedPayment = (payments.data?.payments ?? []).find((item) => item.id === requestedPaymentId);
  const caseLocked = Boolean(
    requestedPaymentId
    && payments.isSuccess
    && (!requestedPayment || requestedPayment.pipelineUnlocked !== true),
  );
  const unlocked = payments.data?.serviceUnlocked === true && !caseLocked;
  const status = useQuery({
    queryKey: ["basic-training"],
    queryFn: () => services.basicTrainingStatus(),
    enabled: unlocked,
  });
  if (payments.isLoading || (unlocked && status.isLoading)) return <p>載入中…</p>;
  if (payments.isSuccess && !unlocked) {
    return (
      <Card className="space-y-2 text-sm">
        <p className="font-medium">請先完成方案付款、核帳與通知</p>
        <p className="text-[var(--muted)]">通知發送成功後才能觀看驗證須知。</p>
        <Link className="text-[var(--link)]" to="/portal/cases">前往驗證歷程</Link>
      </Card>
    );
  }
  if (!status.data) return <ErrorText message="無法載入驗證須知" />;
  return <>{children(status.data)}</>;
}

export function BasicTrainingVideosPage() {
  const services = useServices();
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">驗證須知</h1>
      </div>
      <BasicTrainingGate>
        {(data) => (
          <>
            {data.modules.length === 0 ? <Empty title="尚無驗證須知影片" /> : null}
            {data.passed ? (
              <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                驗證須知已完成。
              </p>
            ) : null}
            {data.modules.map((module) => {
              const watchedSeconds = module.watchedSeconds ?? 0;
              const durationSeconds = module.videoDurationSeconds ?? 0;
              const watchedPercent = durationSeconds > 0 ? Math.min(100, Math.round((watchedSeconds / durationSeconds) * 100)) : 0;
              return (
                <Card key={module.id} className="space-y-2">
                  <h2 className="font-medium">{module.title}</h2>
                  {publicTrainingDescription(module.description) ? <p className="whitespace-pre-wrap text-sm">{publicTrainingDescription(module.description)}</p> : null}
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
                    目前 {watchedPercent}%（{clock(watchedSeconds)}{durationSeconds ? `／${clock(durationSeconds)}` : ""}）。
                    {module.completed ? " 系統已標示完成。" : ""}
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
