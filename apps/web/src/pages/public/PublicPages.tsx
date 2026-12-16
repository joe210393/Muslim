import { loginRequestSchema, registerRequestSchema, courseDeliveryLabels, courseDisplayStatus, courseOccupancyLabel, courseSessionModeLabel, trainingTrackLabels } from "@mf/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { CourseCalendar } from "../../components/CourseCalendar";
import { Badge, Button, Card, ErrorText, Field, NoticeText, PageMedia, PasswordInput, TextInput, failNotice, type Notice } from "../../components/ui";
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
                    <Badge tone={courseDisplayStatus(course).tone}>{courseDisplayStatus(course).label}</Badge>
                  </div>
                  <p className="line-clamp-3 text-sm leading-6 text-[var(--muted)]">{course.description}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {courseSessionModeLabel(course) ?? formatTaipei(course.startsAt)}
                    {" · "}
                    {course.delivery === "ONLINE" ? "線上課程" : course.location}
                  </p>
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
  const [notice, setNotice] = useState<Notice>(null);
  const [guestForm, setGuestForm] = useState({
    nameZh: "",
    organizationUnit: "",
    jobTitle: "",
    phone: "",
    email: "",
  });
  const [guestBusy, setGuestBusy] = useState(false);
  if (course.isLoading) return <p>載入中…</p>;
  if (course.isError || !course.data) return <ErrorText message="找不到課程" />;
  const item = course.data;
  const display = courseDisplayStatus(item);
  const full = item.remainingSeats === 0;
  const now = Date.now();
  const inRegistrationWindow = now >= Date.parse(item.registrationOpensAt) && now <= Date.parse(item.registrationClosesAt);
  const guestAllowed = !item.requireLoginToEnroll;
  const canGuestRegister = guestAllowed && item.status === "PUBLISHED" && !full && inRegistrationWindow;

  async function submitGuest() {
    if (guestBusy) return;
    if (!guestForm.nameZh.trim() || !guestForm.organizationUnit.trim() || !guestForm.jobTitle.trim() || !guestForm.phone.trim() || !guestForm.email.trim()) {
      setNotice(failNotice("請完整填寫姓名、單位、職稱、電話與 Email"));
      return;
    }
    setGuestBusy(true);
    setNotice(null);
    try {
      await services.registerPublicCourse(item.id, guestForm);
      setNotice("報名成功！我們已收到您的資料。");
      setGuestForm({ nameZh: "", organizationUnit: "", jobTitle: "", phone: "", email: "" });
      await course.refetch();
    } catch (error) {
      setNotice(failNotice(error instanceof ClientError ? error.message : "報名失敗"));
    } finally {
      setGuestBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-xl border border-[var(--line)] bg-[linear-gradient(135deg,var(--surface)_0%,var(--panel)_100%)]">
        <div className={`grid ${item.imageUrl ? "lg:grid-cols-[280px_1fr]" : ""}`}>
          {item.imageUrl ? (
            <div className="relative min-h-48 bg-[var(--panel)] lg:min-h-full">
              <img src={item.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ) : null}
          <div className="space-y-4 px-5 py-6 sm:px-7">
            <div className="flex flex-wrap gap-2">
              {item.isDemo ? <Badge tone="warning">示範課程</Badge> : null}
              <Badge tone={display.tone}>{display.label}</Badge>
              <Badge tone="neutral">{trainingTrackLabels[item.track ?? "BASIC"].label}</Badge>
              <Badge tone="neutral">{courseDeliveryLabels[item.delivery].label}</Badge>
            </div>
            <h1 className="text-3xl leading-tight sm:text-4xl">{item.title}</h1>
            {item.description ? <p className="max-w-2xl whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{item.description}</p> : null}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[var(--muted)]">上課期間</dt>
                <dd className="mt-0.5 font-medium">{courseSessionModeLabel(item) ?? `${formatTaipei(item.startsAt)} 至 ${formatTaipei(item.endsAt)}`}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">{item.delivery === "ONLINE" ? "上課方式" : "地點"}</dt>
                <dd className="mt-0.5 font-medium">{item.delivery === "ONLINE" ? (item.selfPaced ? "線上隨到隨學" : "線上課程") : (item.location || "—")}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">認證時數</dt>
                <dd className="mt-0.5 font-medium">{Math.round((item.durationMinutes / 60) * 10) / 10} 小時</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">報名概況</dt>
                <dd className="mt-0.5 font-medium">{courseOccupancyLabel(item)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--muted)]">報名期間</dt>
                <dd className="mt-0.5 font-medium">{formatTaipei(item.registrationOpensAt)} 至 {formatTaipei(item.registrationClosesAt)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      {item.youtubeUrl && item.delivery === "ONLINE" ? (
        <Card className="space-y-2">
          <p className="font-medium">課程連結預覽</p>
          <PageMedia imageUrl={null} youtubeUrl={item.youtubeUrl} />
          <p className="text-sm text-[var(--muted)]">報名後可取得完整上課資訊；隨到隨學課程可直接開啟連結。</p>
        </Card>
      ) : null}

      <Card className="space-y-4">
        <div>
          <h2 className="text-xl font-medium">報名此課程</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {guestAllowed
              ? "不必先有帳號。一次報名一人；送出後管理員會在名單看到您。"
              : "本課程須登入業者帳號後才能報名。課訊可自由分享。"}
          </p>
        </div>
        <NoticeText notice={notice} />
        {full ? (
          <p className="text-sm text-[var(--muted)]">已額滿，初版不提供候補。</p>
        ) : !inRegistrationWindow ? (
          <p className="text-sm text-[var(--muted)]">目前不在報名期間。</p>
        ) : canGuestRegister ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="姓名" required>
                <TextInput value={guestForm.nameZh} onChange={(event) => setGuestForm((current) => ({ ...current, nameZh: event.target.value }))} />
              </Field>
              <Field label="單位" required>
                <TextInput value={guestForm.organizationUnit} onChange={(event) => setGuestForm((current) => ({ ...current, organizationUnit: event.target.value }))} />
              </Field>
              <Field label="職稱" required>
                <TextInput value={guestForm.jobTitle} onChange={(event) => setGuestForm((current) => ({ ...current, jobTitle: event.target.value }))} />
              </Field>
              <Field label="電話" required>
                <TextInput value={guestForm.phone} onChange={(event) => setGuestForm((current) => ({ ...current, phone: event.target.value }))} />
              </Field>
              <Field label="E-MAIL" required>
                <TextInput type="email" value={guestForm.email} onChange={(event) => setGuestForm((current) => ({ ...current, email: event.target.value }))} />
              </Field>
            </div>
            <Button disabled={guestBusy} onClick={() => void submitGuest()}>{guestBusy ? "送出中…" : "送出報名"}</Button>
          </div>
        ) : !guestAllowed && item.status === "PUBLISHED" && inRegistrationWindow && !full ? (
          <div className="space-y-3">
            {session.user?.role === "APPLICANT" ? (
              <Button
                onClick={async () => {
                  try {
                    await services.enroll(item.id);
                    setNotice("已用業者帳號報名，請到會員區教育訓練填寫學員名單。");
                    await course.refetch();
                  } catch (error) {
                    setNotice(failNotice(error instanceof ClientError ? error.message : "報名失敗"));
                  }
                }}
              >
                登入帳號報名
              </Button>
            ) : (
              <Link className="btn btn-primary inline-flex rounded-md px-3.5 py-2 text-sm no-underline" to={`/login?next=${encodeURIComponent(`/courses/${item.id}`)}`}>
                登入後報名
              </Link>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">目前無法報名。</p>
        )}
        {guestAllowed && session.user?.role === "APPLICANT" ? (
          <div className="border-t border-[var(--line)] pt-4">
            <p className="mb-2 text-sm text-[var(--muted)]">已是業者會員？也可在會員區報名後填領證明名單。</p>
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await services.enroll(item.id);
                  setNotice("已用業者帳號報名，請到會員區教育訓練填寫學員名單。");
                  await course.refetch();
                } catch (error) {
                  setNotice(failNotice(error instanceof ClientError ? error.message : "報名失敗"));
                }
              }}
            >
              以業者帳號報名
            </Button>
          </div>
        ) : guestAllowed && !session.user ? (
          <p className="text-sm text-[var(--muted)]">
            驗證業者若要領完課證明，請先 <Link className="underline" to={`/login?next=${encodeURIComponent(`/courses/${item.id}`)}`}>登入</Link> 後以業者帳號報名。
          </p>
        ) : null}
      </Card>
    </div>
  );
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
