import { loginRequestSchema, registerRequestSchema, courseStatusLabels } from "@mf/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { CourseCalendar } from "../../components/CourseCalendar";
import { Badge, Button, Card, ErrorText, Field, PageHeader, PageMedia, PasswordInput, TextInput } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { ClientError } from "../../services/types";
import { useState } from "react";

/** 前台「教育訓練」頁的課程清單小區塊。 */
export function CourseCatalog() {
  const services = useServices();
  const [q, setQ] = useState("");
  const [view, setView] = useState<"list" | "calendar">("list");
  const courses = useQuery({ queryKey: ["courses", "public"], queryFn: () => services.courses("public") });
  const filtered = (courses.data ?? []).filter((course) => course.title.includes(q) || course.location.includes(q) || course.description.includes(q));
  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        <button type="button" className={`btn rounded-md px-3 py-2 text-sm ${view === "list" ? "is-selected" : ""}`} aria-pressed={view === "list"} onClick={() => setView("list")}>列表</button>
        <button type="button" className={`btn rounded-md px-3 py-2 text-sm ${view === "calendar" ? "is-selected" : ""}`} aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>月曆</button>
      </div>
      <TextInput placeholder="搜尋課程、介紹或地點" value={q} onChange={(event) => setQ(event.target.value)} aria-label="搜尋課程" />
      {courses.isLoading ? <p>載入中…</p> : null}
      {filtered.length === 0 && !courses.isLoading ? <p className="text-sm text-[var(--muted)]">沒有符合的課程。</p> : null}
      {view === "calendar" ? <CourseCalendar courses={filtered} /> : (
        <div className="grid gap-6 md:grid-cols-2">
          {filtered.map((course) => (
            <article key={course.id} className="overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)]">
              <Link to={`/courses/${course.id}`} className="block text-[var(--ink)] no-underline">
                {course.imageUrl ? <img src={course.imageUrl} alt="" className="h-48 w-full object-cover" /> : <div className="h-24 bg-[var(--panel)]" />}
                <div className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl">{course.title}</h2>
                    <Badge tone={courseStatusLabels[course.status].tone}>{courseStatusLabels[course.status].label}</Badge>
                  </div>
                  <p className="line-clamp-3 text-sm leading-6 text-[var(--muted)]">{course.description}</p>
                  <p className="text-sm text-[var(--muted)]">{formatTaipei(course.startsAt)} · {course.delivery === "ONLINE" ? "線上課程" : course.location}</p>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function CourseDetailPage() {
  const { courseId = "" } = useParams();
  const services = useServices();
  const session = useSession();
  const course = useQuery({ queryKey: ["course", courseId], queryFn: () => services.course(courseId) });
  const [message, setMessage] = useState<string | null>(null);
  if (course.isLoading) return <p>載入中…</p>;
  if (course.isError || !course.data) return <ErrorText message="找不到課程" />;
  const item = course.data;
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="教育訓練" title={item.title} lede={item.description} />
      <PageMedia imageUrl={item.imageUrl} youtubeUrl={item.youtubeUrl} />
      {item.isDemo ? <Badge tone="warning">示範課程</Badge> : null}
      <Card>
        <p>時間：{formatTaipei(item.startsAt)} 至 {formatTaipei(item.endsAt)}</p>
        <p>{item.delivery === "ONLINE" ? "線上課程。報名後在教育訓練觀看影片，看完時間的三分之二才算通過。" : `地點：${item.location}`}</p>
        <p>課程 {item.durationMinutes} 分鐘{item.delivery === "OFFLINE" ? `，完課門檻 ${item.requiredAttendanceMinutes} 分鐘（示範規則，不作為申請資格的硬性阻擋）` : ""}</p>
        <p>名額 {item.capacity}，剩餘 {item.remainingSeats}。額滿時不提供候補。</p>
        <p>報名期間：{formatTaipei(item.registrationOpensAt)} 至 {formatTaipei(item.registrationClosesAt)}</p>
      </Card>
      {message ? <ErrorText message={message} /> : null}
      {session.user?.role === "APPLICANT" ? (
        <Button onClick={async () => {
          try {
            await services.enroll(item.id);
            setMessage(null);
            await course.refetch();
            alertCompleted("已完成報名，可在課程報名頁查看。");
          } catch (error) {
            setMessage(error instanceof ClientError ? error.message : "報名失敗");
          }
        }}>報名此梯次</Button>
      ) : <Link to="/login" className="text-sm text-[var(--link)]">登入後報名</Link>}
    </div>
  );
}

function alertCompleted(message: string) {
  const node = document.getElementById("flash");
  if (node) node.textContent = message;
}

function AuthSwitchLink({ to, label }: { to: string; label: string }) {
  return (
    <p className="auth-switch">
      <Link to={to}>{label}</Link>
    </p>
  );
}

export function LoginPage() {
  const services = useServices();
  const session = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const entry = params.get("entry") === "admin" ? "admin" : "portal";
  const tab = entry === "portal" && params.get("tab") === "register" ? "register" : "login";
  const nextPath = (() => {
    const raw = params.get("next");
    if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
    return raw;
  })();
  const loginForm = useForm({ resolver: zodResolver(loginRequestSchema) });
  const registerForm = useForm({ resolver: zodResolver(registerRequestSchema) });
  const [error, setError] = useState<string | null>(null);

  const setTab = (next: "login" | "register") => {
    setError(null);
    if (next === "register") setParams({ tab: "register" });
    else setParams(nextPath ? { next: nextPath } : {});
  };

  if (entry === "admin") {
    return (
      <div className="auth-card space-y-3">
        <h1 className="auth-title">內部後臺登入</h1>
        <p className="auth-sub">限本公司同仁使用</p>
        <form className="space-y-3" onSubmit={loginForm.handleSubmit(async (values) => {
          try {
            const user = await services.login(values.email, values.password);
            await session.setUser(user);
            if (user.role === "APPLICANT") {
              setError("這個帳號是業者，請改用一般業者登入。");
              return;
            }
            navigate("/admin");
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "登入失敗");
          }
        })}>
          <Field label="員工帳號（Email）" error={loginForm.formState.errors.email?.message}><TextInput type="email" autoComplete="username" {...loginForm.register("email")} /></Field>
          <Field label="密碼" error={loginForm.formState.errors.password?.message}><PasswordInput autoComplete="current-password" {...loginForm.register("password")} /></Field>
          <p className="auth-sub" style={{ textAlign: "left" }}>連續登入失敗 5 次將鎖定 15 分鐘。</p>
          {error ? <ErrorText message={error} /> : null}
          <Button type="submit" className="auth-submit">登入內部後臺</Button>
        </form>
        <p className="auth-links"><Link to="/forgot-password">忘記帳號、密碼？</Link></p>
        <AuthSwitchLink to="/login" label="切換為一般業者登入" />
        {services.mode === "mock" ? <p className="text-xs text-[var(--muted)]">展示：officer.lin@example.test、admin@example.test，密碼 Demo1234!。</p> : null}
      </div>
    );
  }

  return (
    <div className="auth-card space-y-3">
      <h1 className="auth-title">一般業者登入／註冊</h1>
      <div className="auth-chips" role="tablist" aria-label="業者登入或註冊">
        <button type="button" className={`auth-chip ${tab === "login" ? "is-on" : ""}`} aria-pressed={tab === "login"} onClick={() => setTab("login")}>業者登入</button>
        <button type="button" className={`auth-chip ${tab === "register" ? "is-on" : ""}`} aria-pressed={tab === "register"} onClick={() => setTab("register")}>新業者註冊</button>
      </div>

      {tab === "login" ? (
        <form className="space-y-3" onSubmit={loginForm.handleSubmit(async (values) => {
          try {
            const user = await services.login(values.email, values.password);
            await session.setUser(user);
            if (user.role !== "APPLICANT") {
              setError("內部帳號請改用內部後臺登入。");
              return;
            }
            navigate(nextPath ?? "/portal");
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "登入失敗");
          }
        })}>
          <Field label="Email" error={loginForm.formState.errors.email?.message}><TextInput type="email" autoComplete="username" {...loginForm.register("email")} /></Field>
          <Field label="密碼" error={loginForm.formState.errors.password?.message}><PasswordInput autoComplete="current-password" {...loginForm.register("password")} /></Field>
          <p className="auth-sub" style={{ textAlign: "left" }}>連續登入失敗 5 次將鎖定 15 分鐘。</p>
          {error ? <ErrorText message={error} /> : null}
          <Button type="submit" className="auth-submit">登入業者專區</Button>
        </form>
      ) : (
        <form className="space-y-3" onSubmit={registerForm.handleSubmit(async (values) => {
          try {
            const user = await services.register(values);
            await session.setUser(user);
            navigate(nextPath ?? "/portal");
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "註冊失敗");
          }
        })}>
          <Field label="公司／單位名稱" error={registerForm.formState.errors.organizationName?.message}><TextInput {...registerForm.register("organizationName")} /></Field>
          <Field label="統一編號（8 碼）" hint="暫定 8 位數字，海外規則待確認" error={registerForm.formState.errors.taxId?.message}><TextInput {...registerForm.register("taxId")} /></Field>
          <Field label="聯絡人" error={registerForm.formState.errors.displayName?.message}><TextInput {...registerForm.register("displayName")} /></Field>
          <Field label="電子信箱" error={registerForm.formState.errors.email?.message}><TextInput type="email" {...registerForm.register("email")} /></Field>
          <Field label="設定密碼" error={registerForm.formState.errors.password?.message}><PasswordInput {...registerForm.register("password")} /></Field>
          <Field label="確認密碼" error={registerForm.formState.errors.confirmPassword?.message}><PasswordInput {...registerForm.register("confirmPassword")} /></Field>
          {error ? <ErrorText message={error} /> : null}
          <Button type="submit" className="auth-submit">送出註冊</Button>
        </form>
      )}

      {tab === "login" ? <p className="auth-links"><Link to="/forgot-password">忘記帳號、密碼？</Link></p> : null}
      <AuthSwitchLink to="/login?entry=admin" label="切換為內部後臺登入" />
      {services.mode === "mock" ? <p className="text-xs text-[var(--muted)]">展示：applicant01@example.test，密碼 Demo1234!。</p> : null}
    </div>
  );
}

export function RegisterPage() {
  // 示意為登入同頁切換「新業者註冊」；保留 /register 舊連結
  return <Navigate to="/login?tab=register" replace />;
}

export function ForgotPage() {
  const services = useServices();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [demoUrl, setDemoUrl] = useState<string | null>(null);
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <h1 className="text-xl font-semibold">忘記密碼</h1>
      <Field label="Email"><TextInput type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
      <Button onClick={async () => {
        const result = await services.forgot(email);
        setMessage(result.message);
        setDemoUrl(result.demoResetUrl ?? null);
      }}>送出</Button>
      {message ? <p className="text-sm">{message}</p> : null}
      {demoUrl ? <Link className="block text-sm text-[var(--link)]" to={demoUrl}>展示模式重設連結（正式環境不會出現）</Link> : null}
    </Card>
  );
}

export function ResetPage() {
  const services = useServices();
  const [params] = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <h1 className="text-xl font-semibold">重設密碼</h1>
      <Field label="新密碼"><PasswordInput value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
      <Field label="確認密碼"><PasswordInput value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></Field>
      <Button onClick={async () => {
        try {
          const result = await services.reset(params.get("token") ?? "", password, confirmPassword);
          setMessage(result.message);
        } catch (error) {
          setMessage(error instanceof ClientError ? error.message : "重設失敗");
        }
      }}>更新密碼</Button>
      {message ? <p className="text-sm">{message}</p> : null}
      <Link to="/login" className="text-sm text-[var(--link)]">返回登入</Link>
    </Card>
  );
}
