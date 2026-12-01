import { courseDeliveryLabels, minutesToHourLabel, type Course, type LearningRecord } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { Button, Card, DataTable, Empty, ErrorText, Field, PendingNote, SelectInput, TextArea, tableRowClass, NoticeText, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";
import { authorizedResources, brand } from "../../content/site-content";
import { BasicTrainingHubPage, BasicTrainingQuizPage, BasicTrainingVideosPage, CompanyTrainingPanel } from "./TrainingPanels";

function taipeiDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

function hourText(minutes: number) {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

export function TrainingSectionPage() {
  const { section } = useParams();
  if (section === "basic") return <BasicTrainingHubPage />;
  if (section === "basic-videos") return <BasicTrainingVideosPage />;
  if (section === "basic-quiz") return <BasicTrainingQuizPage />;
  if (section === "offline") return <CourseSplit delivery="OFFLINE" />;
  if (section === "quiz") return <CourseQuizPage />;
  if (section === "hours") return <HoursProofPage />;
  if (section === "materials") return <MaterialsHubPage />;
  if (section === "course-materials") return <CourseMaterialsPage />;
  if (section === "authorized-resources") return <AuthorizedResourcesPage />;
  if (section === "company") return <CompanyTrainingPanel />;
  return <CourseSplit delivery="ONLINE" />;
}

function CourseSplit({ delivery }: { delivery: "ONLINE" | "OFFLINE" }) {
  const services = useServices();
  const client = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "public"], queryFn: () => services.courses("public") });
  const learning = useQuery({ queryKey: ["learning"], queryFn: () => services.learning() });
  const [error, setError] = useState<string | null>(null);
  const visible = (courses.data ?? []).filter((course) => course.delivery === delivery && course.status === "PUBLISHED");
  const mine = new Map((learning.data ?? []).filter((row) => row.status === "CONFIRMED").map((row) => [row.courseId, row]));
  const title = delivery === "ONLINE" ? "線上學習" : "實體課程報名";
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{delivery === "ONLINE" ? "線上" : "線下"}課程 {visible.length} 門。</p>
      </div>
      {delivery === "ONLINE" ? null : <p className="text-sm"><Link className="text-[var(--link)]" to="/portal/training/company">需要單獨開班</Link></p>}
      {courses.isLoading ? <p>載入中…</p> : null}
      {!courses.isLoading && visible.length === 0 ? <Empty title={delivery === "ONLINE" ? "目前沒有線上課程" : "目前沒有線下課程"} body="公開後會出現在這裡。" /> : null}
      {error ? <ErrorText message={error} /> : null}
      <div className="grid gap-3">
        {visible.map((course) => {
          const row = mine.get(course.id);
          return (
            <Card key={course.id} className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{course.title}</p>
                  <p className="text-sm text-[var(--muted)]">{courseDeliveryLabels[course.delivery].label} · {hourText(course.durationMinutes)} 小時 · {taipeiDate(course.startsAt)} 至 {taipeiDate(course.endsAt)}</p>
                </div>
                {row ? <span className="text-sm">已報名</span> : (
                  <Button onClick={async () => {
                    try {
                      await services.enroll(course.id);
                      setError(null);
                      await client.invalidateQueries({ queryKey: ["learning"] });
                      await client.invalidateQueries({ queryKey: ["courses", "public"] });
                    } catch (reason) {
                      setError(reason instanceof ClientError ? reason.message : "報名失敗");
                    }
                  }}>報名</Button>
                )}
              </div>
              {course.description ? <p className="whitespace-pre-wrap text-sm">{course.description}</p> : null}
              {course.location ? <p className="text-sm">地點：{course.location}</p> : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function CourseQuizPage() {
  const services = useServices();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ["portal-quiz-mail"], queryFn: () => services.listQuizMailInvites() });
  const [emails, setEmails] = useState("");
  const [drawCount, setDrawCount] = useState<10 | 20>(10);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">線上測驗</h1>
      </div>
      <Card className="space-y-3">
        <Field label="收件 Email（每行一個）" required>
          <TextArea rows={6} value={emails} onChange={(event) => setEmails(event.target.value)} placeholder={"staff1@company.com\nstaff2@company.com"} />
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
            await client.invalidateQueries({ queryKey: ["portal-quiz-mail"] });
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

function HoursProofPage() {
  const services = useServices();
  const session = useSession();
  const organization = useQuery({ queryKey: ["organization"], queryFn: () => services.organization() });
  const learning = useQuery({ queryKey: ["learning"], queryFn: () => services.learning() });
  const courses = useQuery({ queryKey: ["courses", "public"], queryFn: () => services.courses("public") });
  const passed = (learning.data ?? []).filter((row) => row.quizPassed && row.recognizedMinutes > 0);
  const total = passed.reduce((sum, row) => sum + row.recognizedMinutes, 0);
  const byId = new Map((courses.data ?? []).map((course) => [course.id, course]));
  const name = session.user?.displayName ?? "學員";
  const today = taipeiDate(new Date().toISOString());
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold">時數證明</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">學習時數證明。</p>
        </div>
        <Button variant="secondary" onClick={() => window.print()}>列印</Button>
      </div>
      {learning.isLoading ? <p>載入中…</p> : null}
      {!learning.isLoading && passed.length === 0 ? <Empty title="還沒有可列入的時數" body="獨立考試與時數的銜接之後再做。基礎教育訓練不計入這份時數。" /> : null}
      {passed.length > 0 ? (
        <article className="mx-auto max-w-3xl space-y-8 border border-[var(--line)] bg-white p-8">
          <header className="space-y-3 text-center">
            <p className="text-sm tracking-widest">{brand.shortName}</p>
            <h2 className="text-2xl font-semibold">學習時數證明</h2>
            <p className="text-xl">{name}</p>
            <p className="text-sm text-[var(--muted)]">{organization.data?.organizationName ?? ""}</p>
          </header>
          <p className="text-center text-lg leading-8">{name} 於 {brand.shortName} 完成課程，時數達 {hourText(total)} 小時。</p>
          <p className="text-center">特頒此證，以資證明</p>
          <p className="text-center text-sm">{today}</p>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y text-left">
                {["序號", "類別", "課程", "通過的內容", "通過時間", "認可時數"].map((label) => <th key={label} className="px-2 py-2 font-medium">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {passed.map((row, index) => <HoursRow key={row.id} index={index} row={row} course={byId.get(row.courseId)} />)}
            </tbody>
          </table>
        </article>
      ) : null}
    </div>
  );
}

function HoursRow({ index, row, course }: { index: number; row: LearningRecord; course?: Course }) {
  return (
    <tr className="border-b align-top">
      <td className="px-2 py-2">{String(index + 1).padStart(2, "0")}</td>
      <td className="px-2 py-2">{courseDeliveryLabels[row.delivery].label}</td>
      <td className="px-2 py-2">{row.courseTitle}</td>
      <td className="px-2 py-2">{course?.description || "—"}</td>
      <td className="px-2 py-2 whitespace-nowrap">{row.quizPassedAt ? taipeiDate(row.quizPassedAt) : "—"}</td>
      <td className="px-2 py-2 whitespace-nowrap">{row.recognizedMinutes} 分鐘</td>
    </tr>
  );
}

function MaterialsHubPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">資源下載</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">課程教材與給客戶使用的授權檔案分開存放。</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Link className="mod-tile" to="/portal/training/course-materials">
          <span>課程資源下載</span>
          <span className="text-sm text-[var(--muted)]">基礎課與一般課上課資料</span>
        </Link>
        <Link className="mod-tile" to="/portal/training/authorized-resources">
          <span>授權資源下載</span>
          <span className="text-sm text-[var(--muted)]">菜單、規範、標章等客戶用檔</span>
        </Link>
      </div>
    </div>
  );
}

function AuthorizedResourcesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">授權資源下載</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">給客戶使用的授權檔案。正式標章圖檔須確認授權後才會開放。</p>
      </div>
      <PendingNote />
      {authorizedResources.map((item) => (
        <Card key={item.title} className="flex flex-wrap items-center justify-between gap-3">
          <p>{item.title}</p>
          <span className="text-sm text-[var(--muted)]">{item.status}</span>
        </Card>
      ))}
    </div>
  );
}

function CourseMaterialsPage() {
  const services = useServices();
  const courses = useQuery({ queryKey: ["courses", "public"], queryFn: () => services.courses("public") });
  const learning = useQuery({ queryKey: ["learning"], queryFn: () => services.learning() });
  const basic = useQuery({ queryKey: ["basic-training"], queryFn: () => services.basicTrainingStatus() });
  const [error, setError] = useState<string | null>(null);
  const enrolled = new Set((learning.data ?? []).filter((row) => row.status === "CONFIRMED").map((row) => row.courseId));
  const visible = (courses.data ?? []).filter((course) => course.status === "PUBLISHED");
  async function download(courseId: string, name: string) {
    try {
      const file = await services.downloadCourseMaterial(courseId);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name || name;
      link.click();
      URL.revokeObjectURL(url);
      setError(null);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法下載");
    }
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">課程資源下載</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">所有課程上課資料集中在這裡。報名後才能下載一般課檔案。</p>
      </div>
      {error ? <ErrorText message={error} /> : null}
      <section className="space-y-2">
        <h2 className="font-medium">基礎教育訓練</h2>
        {(basic.data?.modules ?? []).map((module) => (
          <Card key={module.id} className="flex flex-wrap items-center justify-between gap-3">
            <p>{module.title}</p>
            {module.hasMaterial ? <Button variant="secondary" onClick={async () => {
              try {
                const file = await services.downloadBasicModuleMaterial(module.id);
                const url = URL.createObjectURL(file.blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = file.name || module.materialName || module.title;
                link.click();
                URL.revokeObjectURL(url);
              } catch (reason) {
                setError(reason instanceof ClientError ? reason.message : "無法下載");
              }
            }}>下載{module.materialName ? ` ${module.materialName}` : ""}</Button> : <span className="text-sm text-[var(--muted)]">這門課還沒有上課資料</span>}
          </Card>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">一般課程</h2>
        {visible.length === 0 ? <Empty title="目前沒有公開課程" body="有課程並上傳上課資料後，會出現在這裡。" /> : null}
        {visible.map((course) => (
          <Card key={course.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{course.title}</p>
              <p className="text-sm text-[var(--muted)]">{courseDeliveryLabels[course.delivery].label}</p>
            </div>
            {!course.hasMaterial ? <span className="text-sm text-[var(--muted)]">這門課還沒有上課資料</span> : enrolled.has(course.id) ? <Button variant="secondary" onClick={() => download(course.id, course.materialName ?? course.title)}>下載{course.materialName ? ` ${course.materialName}` : ""}</Button> : <span className="text-sm text-[var(--muted)]">報名後可下載</span>}
          </Card>
        ))}
      </section>
    </div>
  );
}
