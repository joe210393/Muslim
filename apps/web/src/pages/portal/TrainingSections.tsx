import {
  TRAINING_CATEGORY_OPTIONS,
  TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY,
  caseReadyForOfficialExam,
  officialExamBlockReason,
  TRAINING_ROSTER_IMPORT_HINT_AT,
  examRosterRoleLabel,
  extraInviteQuota,
  extraRosterMembers,
  findInvitesForMember,
  quizCopyLinkAction,
  requiredRosterMembers,
  courseDeliveryLabels,
  courseDisplayStatus,
  courseOccupancyLabel,
  courseSessionModeLabel,
  isCourseSessionEnded,
  maxCompletionNomineesForDelivery,
  parseCourseRosterCsv,
  planWizardCardById,
  quizMailInviteStatusLabel,
  trainingCategoryLabel,
  trainingTrackLabels,
  type TrainingTrack,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { Badge, Button, Card, DataTable, Empty, ErrorText, Field, PendingNote, SelectInput, TextInput, tableRowClass, NoticeText, type Notice } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { ClientError } from "../../services/types";
import { safeReturnTo } from "../../lib/return-to";
import { loadAllApplications } from "../../lib/load-applications";
import { BasicTrainingVideosPage, CompanyTrainingPanel } from "./TrainingPanels";

function QuizHubPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">邀請考試</h1>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-2 p-4">
          <h2 className="font-medium">基礎測驗</h2>
          <Link className="text-sm text-[var(--link)] underline" to="/portal/training/foundation-quiz">進入基礎測驗</Link>
        </Card>
        <Card className="space-y-2 p-4">
          <h2 className="font-medium">進階測驗</h2>
          <Link className="text-sm text-[var(--link)] underline" to="/portal/training/advanced-quiz">進入進階測驗</Link>
        </Card>
      </div>
    </div>
  );
}

function hourText(minutes: number) {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

export function TrainingSectionPage() {
  const { section } = useParams();
  if (section === "notice" || section === "basic" || section === "basic-videos") return <BasicTrainingVideosPage />;
  if (section === "basic-quiz") return <Navigate to="/portal/training/notice" replace />;
  if (section === "foundation-online") return <CourseSplit track="BASIC" delivery="ONLINE" />;
  if (section === "foundation-offline") return <CourseSplit track="BASIC" delivery="OFFLINE" />;
  if (section === "foundation-quiz") return <CourseQuizPage track="BASIC" />;
  if (section === "advanced-online") return <CourseSplit track="ADVANCED" delivery="ONLINE" />;
  if (section === "advanced-offline") return <CourseSplit track="ADVANCED" delivery="OFFLINE" />;
  if (section === "advanced-quiz") return <CourseQuizPage track="ADVANCED" />;
  if (section === "online") return <Navigate to="/portal/training/foundation-online" replace />;
  if (section === "offline") return <Navigate to="/portal/training/foundation-offline" replace />;
  if (section === "quiz") return <QuizHubPage />;
  if (section === "certificates" || section === "hours") return <HourProofsPage showCourse />;
  if (section === "materials") return <MaterialsHubPage />;
  if (section === "course-materials") return <CourseMaterialsPage />;
  if (section === "authorized-resources") return <AuthorizedResourcesPage />;
  if (section === "company") return <CompanyTrainingPanel />;
  return <Navigate to="/portal/training/notice" replace />;
}

type RosterDraft = {
  id?: string;
  nameZh: string;
  organizationUnit: string;
  jobTitle: string;
  phone: string;
  email: string;
  /** 已寄出完課證明：不可刪除／改 Email。 */
  certificateIssuedAt?: string | null;
};

function emptyRosterRow(): RosterDraft {
  return { nameZh: "", organizationUnit: "", jobTitle: "", phone: "", email: "", certificateIssuedAt: null };
}

function draftFilledCount(rows: RosterDraft[]) {
  return rows.filter((row) =>
    [row.nameZh, row.organizationUnit, row.jobTitle, row.phone, row.email].some((value) => value.trim()),
  ).length;
}

function CourseSplit({ track, delivery }: { track: TrainingTrack; delivery: "ONLINE" | "OFFLINE" }) {
  const services = useServices();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const courses = useQuery({ queryKey: ["courses", "public"], queryFn: () => services.courses("public") });
  const learning = useQuery({ queryKey: ["learning"], queryFn: () => services.learning() });
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [rosterEnrollmentId, setRosterEnrollmentId] = useState<string | null>(null);
  const [rosterRows, setRosterRows] = useState<RosterDraft[]>([emptyRosterRow()]);
  const [rosterNotice, setRosterNotice] = useState<{ enrollmentId: string; notice: Notice } | null>(null);
  const trackLabel = trainingTrackLabels[track].label;
  const now = Date.now();
  const maxNominees = maxCompletionNomineesForDelivery(delivery);
  const allowCsvImport = delivery === "OFFLINE";
  const visible = (courses.data ?? []).filter((course) => {
    if ((course.track ?? "BASIC") !== track || course.delivery !== delivery || course.status !== "PUBLISHED") return false;
    if (categoryFilter === "all") return true;
    return course.wizardCardId === categoryFilter;
  });
  const mine = new Map((learning.data ?? []).filter((row) => row.status === "CONFIRMED").map((row) => [row.courseId, row]));
  const title = `${trackLabel}｜${delivery === "ONLINE" ? "線上課程" : "實體課程"}`;

  async function openRosterEditor(enrollmentId: string) {
    setRosterEnrollmentId(enrollmentId);
    setRosterRows([emptyRosterRow()]);
    setRosterNotice((current) => (current?.enrollmentId === enrollmentId ? current : null));
    try {
      const existing = await services.listCourseCompletionNominees(enrollmentId);
      if (existing.length) {
        setRosterRows(existing.map((item) => ({
          id: item.id,
          nameZh: item.nameZh,
          organizationUnit: item.organizationUnit,
          jobTitle: item.jobTitle,
          phone: item.phone,
          email: item.email,
          certificateIssuedAt: item.certificateIssuedAt,
        })));
      } else {
        const enrollment = (learning.data ?? []).find((row) => row.id === enrollmentId);
        if (enrollment) {
          const prefill = await services.completionRosterPrefill(enrollment.courseId, params.get("applicationId") ?? undefined);
          if (prefill.members.length) {
            setRosterRows(prefill.members.map((item) => ({ ...item, certificateIssuedAt: null })));
          }
        }
      }
    } catch {
      // 新建名單即可
    }
  }

  useEffect(() => {
    // 實體課：報名後自動展開學員名單。線上可只觀看，領證明名單為選填。
    if (delivery !== "OFFLINE") return;
    if (!learning.data?.length || !courses.data?.length) return;
    const pending = learning.data.find((row) => {
      if (row.status !== "CONFIRMED" || (row.rosterCount ?? 0) > 0) return false;
      const course = courses.data.find((item) => item.id === row.courseId);
      return Boolean(course && (course.track ?? "BASIC") === track && course.delivery === delivery && course.status === "PUBLISHED");
    });
    if (pending && rosterEnrollmentId !== pending.id) {
      void openRosterEditor(pending.id);
    }
  }, [learning.data, courses.data, track, delivery, rosterEnrollmentId]);

  const enrolledCount = visible.filter((course) => mine.has(course.id)).length;
  const openCount = visible.filter((course) => !mine.has(course.id) && course.remainingSeats !== 0).length;

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-xl border border-[var(--line)] bg-[linear-gradient(135deg,var(--surface)_0%,var(--panel)_100%)]">
        <div className="space-y-3 px-5 py-6 sm:px-7">
          <p className="text-xs font-medium tracking-wide text-[var(--muted)]">{delivery === "ONLINE" ? "線上課程" : "實體課程"} · {trackLabel}</p>
          <h1 className="text-3xl leading-tight sm:text-4xl">{title}</h1>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--muted)]">
            <span>可報名 <strong className="text-[var(--ink)]">{openCount}</strong> 門</span>
            <span>已報名 <strong className="text-[var(--ink)]">{enrolledCount}</strong> 門</span>
            <span>目前列出 <strong className="text-[var(--ink)]">{visible.length}</strong> 門</span>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Field label="驗證類別">
          <SelectInput className="sm:min-w-56" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="all">全部類別</option>
            {TRAINING_CATEGORY_OPTIONS.map((card) => (
              <option key={card.id} value={card.id}>{card.name}</option>
            ))}
          </SelectInput>
        </Field>
      </div>

      {courses.isLoading ? <p className="text-sm text-[var(--muted)]">載入課程…</p> : null}
      {!courses.isLoading && visible.length === 0 ? (
        <Empty title={delivery === "ONLINE" ? "目前沒有線上課程" : "目前沒有實體課程"} />
      ) : null}
      {error ? <ErrorText message={error} /> : null}

      <div className="grid gap-4">
        {visible.map((course) => {
          const row = mine.get(course.id);
          const completed = row?.completion === "COMPLETED";
          const courseEnded = isCourseSessionEnded({
            delivery,
            selfPaced: course.selfPaced,
            endsAt: course.endsAt,
            nowIso: new Date(now).toISOString(),
          });
          const sessionLabel = courseSessionModeLabel({ delivery, selfPaced: course.selfPaced });
          const rosterCount = row?.rosterCount ?? 0;
          // 實體課必須送學員；線上可只觀看，領證明名單為選填。
          const rosterPending = delivery === "OFFLINE" && Boolean(row) && rosterCount < 1;
          const editing = rosterEnrollmentId === row?.id;
          const categoryName = trainingCategoryLabel(course.wizardCardId);
          const display = courseDisplayStatus(course);
          const unlimited = course.capacity <= 0;
          const seatPct = !unlimited && course.capacity > 0 ? Math.min(100, Math.round((course.confirmedCount / course.capacity) * 100)) : 0;
          const statusBadge = completed
            ? { label: "已完課", tone: "success" as const }
            : rosterPending
              ? { label: "待送學員", tone: "warning" as const }
              : row
                ? { label: `已報名 · ${rosterCount} 人`, tone: "info" as const }
                : display;

          const editingFilled = editing ? draftFilledCount(rosterRows) : rosterCount;
          return (
            <Card key={course.id} className={`overflow-hidden p-0 ${rosterPending ? "ring-1 ring-[var(--accent)]/30" : ""}`}>
              <div className={`grid ${course.imageUrl ? "lg:grid-cols-[168px_1fr]" : ""}`}>
                {course.imageUrl ? (
                  <div className="bg-[var(--panel)] p-4">
                    <div className="relative mx-auto aspect-square w-full max-w-[160px] overflow-hidden rounded-md">
                      <img src={course.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    </div>
                  </div>
                ) : null}
                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                        <Badge tone="neutral">{categoryName}</Badge>
                        <Badge tone="neutral">{courseDeliveryLabels[course.delivery].label}</Badge>
                      </div>
                      <h2 className="text-2xl leading-snug">{course.title}</h2>
                      {course.description ? (
                        <p className="line-clamp-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{course.description}</p>
                      ) : null}
                    </div>
                    <div className="shrink-0">
                      {row ? null : !unlimited && course.remainingSeats <= 0 ? (
                        <Badge tone="warning">已額滿</Badge>
                      ) : (
                        <Button onClick={async () => {
                          try {
                            const enrolled = await services.enroll(course.id);
                            setError(null);
                            await client.invalidateQueries({ queryKey: ["learning"] });
                            await client.invalidateQueries({ queryKey: ["courses", "public"] });
                            if (delivery === "OFFLINE") {
                              await openRosterEditor(enrolled.id);
                              setRosterNotice({ enrollmentId: enrolled.id, notice: "報名成功，請接著送出學員名單" });
                            } else {
                              setRosterNotice({ enrollmentId: enrolled.id, notice: "報名成功。可先觀看；若要領證明再填名單。" });
                            }
                          } catch (reason) {
                            setError(reason instanceof ClientError ? reason.message : "報名失敗");
                          }
                        }}>報名此課</Button>
                      )}
                    </div>
                  </div>

                  <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <dt className="text-[var(--muted)]">上課期間</dt>
                      <dd className="mt-0.5 font-medium">
                        {sessionLabel ?? (
                          <>
                            {formatTaipei(course.startsAt)}
                            <span className="font-normal text-[var(--muted)]"> 至 </span>
                            {formatTaipei(course.endsAt)}
                          </>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--muted)]">認證時數</dt>
                      <dd className="mt-0.5 font-medium">{hourText(course.durationMinutes)} 小時</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--muted)]">{delivery === "ONLINE" ? "上課方式" : "地點"}</dt>
                      <dd className="mt-0.5 font-medium">{delivery === "ONLINE" ? "線上課程" : (course.location || "—")}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--muted)]">報名概況</dt>
                      <dd className="mt-0.5 font-medium">{courseOccupancyLabel(course)}</dd>
                      {!unlimited ? (
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--panel)]" aria-hidden>
                          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300" style={{ width: `${seatPct}%` }} />
                        </div>
                      ) : null}
                    </div>
                  </dl>

                  {delivery === "ONLINE" && row && course.youtubeUrl ? (
                    <p className="text-sm">
                      課程連結：{" "}
                      <a className="underline" href={course.youtubeUrl} target="_blank" rel="noreferrer">
                        開啟線上課程／會議
                      </a>
                    </p>
                  ) : null}
                  {row && course.hasMaterial ? (
                    <p className="text-sm text-[var(--muted)]">本課有講義，請至「資源下載」取得。</p>
                  ) : null}

                  {row ? (
                    <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--bg)]/60 p-4">
                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <p className="font-medium">{delivery === "ONLINE" ? "領證明名單" : "學員名單"}</p>
                          <p className="mt-0.5 text-sm text-[var(--muted)]">
                            {delivery === "ONLINE"
                              ? `每個帳號最多 ${maxNominees} 人，可分次新增；已發證者保留。完課後由管理端依個人認列才寄證明。考試請另到「邀請考試」邀請`
                              : `實體最多 ${maxNominees} 人，可匯入 CSV`}
                            {" · "}已填 {editingFilled} 人
                            {delivery === "ONLINE" && editing
                              ? ` · 還可新增 ${Math.max(0, maxNominees - rosterRows.length)} 人`
                              : null}
                          </p>
                        </div>
                        {!editing ? (
                          <Button
                            variant="secondary"
                            disabled={delivery === "ONLINE" && rosterCount >= maxNominees}
                            onClick={() => void openRosterEditor(row.id)}
                          >
                            {rosterPending
                              ? "填寫學員名單"
                              : delivery === "ONLINE" && rosterCount >= maxNominees
                                ? "已滿五人"
                                : rosterCount > 0
                                  ? (delivery === "ONLINE" ? "繼續加人／修改" : "修改學員名單")
                                  : "填寫領證明名單"}
                          </Button>
                        ) : null}
                      </div>
                      {rosterPending ? (
                        <p className="rounded-md border border-[var(--line)] bg-[var(--warn-bg)] px-3 py-2 text-sm text-[var(--warn)]">
                          報名已成立。請填寫並送出學員名單，名額才會佔用。
                        </p>
                      ) : delivery === "ONLINE" && rosterCount < 1 ? (
                        <p className="text-sm text-[var(--muted)]">
                          可先觀看課程。領證明可分次加人（本帳號最多 {maxNominees} 人）；考試請到「邀請考試」邀請。
                        </p>
                      ) : (
                        <p className="text-sm text-[var(--muted)]">
                          {courseEnded
                            ? delivery === "ONLINE"
                              ? course.selfPaced
                                ? "隨到隨學：送出只保存名單。完課後由管理端依個人認列才寄證明。滿五人後不可再新增。"
                                : "課程時段已結束：送出只保存名單。完課後由管理端依個人認列才寄證明。滿五人後不可再新增。"
                              : "課程已結束：送出名單後，須由管理端登錄出席。達完課門檻後才認列時數並寄證明與考題。"
                            : delivery === "ONLINE"
                              ? "上課結束前可先存名單。完課後由管理端依個人認列才寄證明。可分次加人至五人。"
                              : "已送出名單後，開課後由管理端登錄出席；課程結束且達完課門檻後才寄證明與考題。"}
                        </p>
                      )}
                      {editing ? (
                        <div className="space-y-3">
                          {rosterRows.map((person, index) => {
                            const locked = Boolean(person.certificateIssuedAt);
                            return (
                            <div key={index} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <p className="text-sm font-medium">
                                  學員 {index + 1}
                                  {locked ? <span className="ml-2 text-[var(--muted)]">（已發證明）</span> : null}
                                </p>
                                {!locked && rosterRows.length > 1 ? (
                                  <button
                                    type="button"
                                    className="text-sm text-[var(--muted)] underline hover:text-[var(--danger)]"
                                    onClick={() => setRosterRows((current) => current.filter((_, i) => i !== index))}
                                  >
                                    移除
                                  </button>
                                ) : null}
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                                <TextInput aria-label="姓名" placeholder="姓名" disabled={locked} value={person.nameZh} onChange={(event) => setRosterRows((current) => current.map((item, i) => i === index ? { ...item, nameZh: event.target.value } : item))} />
                                <TextInput aria-label="單位" placeholder="單位" disabled={locked} value={person.organizationUnit} onChange={(event) => setRosterRows((current) => current.map((item, i) => i === index ? { ...item, organizationUnit: event.target.value } : item))} />
                                <TextInput aria-label="職稱" placeholder="職稱" disabled={locked} value={person.jobTitle} onChange={(event) => setRosterRows((current) => current.map((item, i) => i === index ? { ...item, jobTitle: event.target.value } : item))} />
                                <TextInput aria-label="電話" placeholder="電話" disabled={locked} value={person.phone} onChange={(event) => setRosterRows((current) => current.map((item, i) => i === index ? { ...item, phone: event.target.value } : item))} />
                                <TextInput aria-label="E-MAIL" placeholder="E-MAIL" disabled={locked} value={person.email} onChange={(event) => setRosterRows((current) => current.map((item, i) => i === index ? { ...item, email: event.target.value } : item))} />
                              </div>
                            </div>
                            );
                          })}
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="secondary"
                              disabled={rosterRows.length >= maxNominees}
                              onClick={() => setRosterRows((current) => [...current, emptyRosterRow()])}
                            >加一人</Button>
                            {allowCsvImport ? (
                              <label className="btn inline-flex cursor-pointer items-center rounded-md px-3.5 py-2 text-sm font-medium">
                                匯入 CSV
                                <input
                                  className="sr-only"
                                  type="file"
                                  accept=".csv,text/csv,text/plain"
                                  onChange={async (event) => {
                                    const file = event.target.files?.[0];
                                    event.target.value = "";
                                    if (!file) return;
                                    try {
                                      const text = await file.text();
                                      const parsed = parseCourseRosterCsv(text, maxNominees);
                                      if (parsed.error) {
                                        setError(parsed.error);
                                        return;
                                      }
                                      const locked = rosterRows.filter((item) => item.certificateIssuedAt);
                                      const lockedEmails = new Set(locked.map((item) => item.email.trim().toLowerCase()));
                                      const imported = parsed.rows
                                        .filter((item) => !lockedEmails.has(item.email.trim().toLowerCase()))
                                        .map((item) => ({
                                          nameZh: item.nameZh,
                                          organizationUnit: item.organizationUnit,
                                          jobTitle: item.jobTitle,
                                          phone: item.phone,
                                          email: item.email,
                                          certificateIssuedAt: null as string | null,
                                        }));
                                      setRosterRows([...locked, ...imported].slice(0, maxNominees));
                                      setError(null);
                                      setRosterNotice({ enrollmentId: row.id, notice: `已匯入 ${parsed.rows.length} 人` });
                                    } catch {
                                      setError("讀取 CSV 失敗");
                                    }
                                  }}
                                />
                              </label>
                            ) : null}
                            <Button onClick={async () => {
                              try {
                                const filled = rosterRows.filter((person) =>
                                  person.nameZh.trim() && person.organizationUnit.trim() && person.jobTitle.trim() && person.phone.trim() && person.email.trim(),
                                );
                                if (filled.length === 0) {
                                  setError("請至少完整填寫一位學員");
                                  return;
                                }
                                await services.submitCourseCompletionNominees(row.id, { nominees: filled.map((person) => ({ id: person.id, nameZh: person.nameZh, organizationUnit: person.organizationUnit, jobTitle: person.jobTitle, phone: person.phone, email: person.email })) });
                                setRosterNotice({
                                  enrollmentId: row.id,
                                  notice: "已送出學員名單",
                                });
                                setRosterEnrollmentId(null);
                                setError(null);
                                await client.invalidateQueries({ queryKey: ["learning"] });
                                await client.invalidateQueries({ queryKey: ["courses", "public"] });
                              } catch (reason) {
                                setError(reason instanceof ClientError ? reason.message : "提交失敗");
                              }
                            }}>送出學員名單</Button>
                            <Button variant="ghost" onClick={() => setRosterEnrollmentId(null)}>收合</Button>
                          </div>
                          {allowCsvImport ? (
                            <p className="text-xs text-[var(--muted)]">CSV 欄位：姓名,單位,職稱,電話,Email（超過 {TRAINING_ROSTER_IMPORT_HINT_AT} 人建議匯入）</p>
                          ) : (
                            <p className="text-xs text-[var(--muted)]">每個帳號最多 {maxNominees} 人，可分次加人；已發證不可刪除。正式驗證考試請到基礎測驗，依本案名單發送邀請。</p>
                          )}
                        </div>
                      ) : null}
                      <NoticeText notice={rosterNotice?.enrollmentId === row.id ? rosterNotice.notice : null} />
                    </div>
                  ) : null}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function paidExamCases(
  payments: Array<{ id: string; status?: string; kind?: string; planId: string; caseNo?: string | null; linkedApplicationId?: string | null; applicantSnapshot?: { wizardCardId?: string } | null }>,
  plans: Array<{ id: string; wizardCardId?: string | null }>,
) {
  const cases: Array<{ paymentId: string; applicationId: string | null; wizardCardId: string; caseNo: string | null }> = [];
  for (const payment of payments) {
    if ((payment.kind ?? "VERIFICATION") !== "VERIFICATION" || payment.status !== "PAID") continue;
    const plan = plans.find((item) => item.id === payment.planId);
    const card = payment.applicantSnapshot?.wizardCardId?.trim() || plan?.wizardCardId?.trim() || "";
    if (!card || card === "general") continue;
    cases.push({
      paymentId: payment.id,
      applicationId: payment.linkedApplicationId ?? null,
      wizardCardId: card,
      caseNo: payment.caseNo ?? null,
    });
  }
  return cases;
}

export function CourseQuizPage({
  track,
  embedded = false,
  lockedPaymentId = "",
  lockedApplicationId = "",
  returnTo = "",
}: {
  track: TrainingTrack;
  embedded?: boolean;
  lockedPaymentId?: string;
  lockedApplicationId?: string;
  returnTo?: string;
}) {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const [params, setSearchParams] = useSearchParams();
  const requestedPaymentId = lockedPaymentId || params.get("paymentId") || "";
  const requestedApplicationId = lockedApplicationId || params.get("applicationId") || "";
  const initializedFromQuery = useRef(false);
  const trackLabel = trainingTrackLabels[track].label;
  const proofLabel = track === "ADVANCED" ? "證書" : "證明";
  const queryKey = ["portal-quiz-mail", track, session.user?.id, requestedPaymentId, requestedApplicationId] as const;
  const rows = useQuery({ queryKey, queryFn: () => services.listQuizMailInvites(track), refetchOnMount: "always" });
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const applications = useQuery({
    queryKey: ["workspace-apps", "portal", "quiz", session.user?.id],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    refetchOnMount: "always",
  });
  const examCaseRows = useMemo(
    () => paidExamCases(payments.data?.payments ?? [], payments.data?.plans ?? []).map((item) => {
      const application = (applications.data ?? []).find((row) => row.id === item.applicationId || row.applicationNo === item.caseNo);
      return { ...item, application };
    }),
    [applications.data, payments.data],
  );
  const paidCases = useMemo(
    () => examCaseRows.filter((item) => caseReadyForOfficialExam({
      applicationStatus: item.application?.status,
      contractStatus: item.application?.contractStatus,
    })),
    [examCaseRows],
  );
  const [paymentId, setPaymentId] = useState<string>("");
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [extraName, setExtraName] = useState("");
  const [extraEmail, setExtraEmail] = useState("");
  const [extraContact, setExtraContact] = useState("");
  const [manualCopyUrl, setManualCopyUrl] = useState<string | null>(null);
  useEffect(() => {
    setManualCopyUrl(null);
  }, [paymentId, session.user?.id, track, requestedPaymentId, requestedApplicationId]);
  useEffect(() => () => setManualCopyUrl(null), []);
  useEffect(() => {
    if (!initializedFromQuery.current) {
      const fromQuery = paidCases.find((item) => item.paymentId === requestedPaymentId)
        ?? paidCases.find((item) => item.applicationId && item.applicationId === requestedApplicationId);
      if (fromQuery) {
        initializedFromQuery.current = true;
        setPaymentId(fromQuery.paymentId);
        return;
      }
      if (paidCases.length === 1) {
        initializedFromQuery.current = true;
        setPaymentId(paidCases[0]!.paymentId);
        return;
      }
      if (paidCases.length > 0) initializedFromQuery.current = true;
    }
    if (paymentId && !paidCases.some((item) => item.paymentId === paymentId)) setPaymentId("");
  }, [paidCases, paymentId, requestedApplicationId, requestedPaymentId]);
  const selectedCase = paidCases.find((item) => item.paymentId === paymentId) ?? (paidCases.length === 1 ? paidCases[0] : undefined);
  const casesReady = payments.isSuccess && applications.isSuccess;
  const loadingSelection = !casesReady || rows.isLoading;
  const lockedCardId = selectedCase?.wizardCardId ?? "";
  const requestedApplication = casesReady
    ? (applications.data ?? []).find((row) => row.id === requestedApplicationId || (requestedPaymentId && examCaseRows.some((item) => item.paymentId === requestedPaymentId && (item.applicationId === row.id || item.caseNo === row.applicationNo))))
    : undefined;
  const requestedBlock = requestedApplication
    ? officialExamBlockReason({ applicationStatus: requestedApplication.status, contractStatus: requestedApplication.contractStatus })
    : null;
  const onlyBlockedCase = casesReady && !requestedBlock && paidCases.length === 0 && examCaseRows.length === 1 ? examCaseRows[0] : null;
  const onlyBlockedReason = onlyBlockedCase
    ? officialExamBlockReason({
      applicationStatus: onlyBlockedCase.application?.status,
      contractStatus: onlyBlockedCase.application?.contractStatus,
    })
    : null;
  const lockedCardLabel = !casesReady
    ? "正在載入本案應考名單…"
    : lockedCardId
      ? (planWizardCardById(lockedCardId)?.name ?? lockedCardId)
      : (paidCases.length > 1 ? "請選擇本案" : (requestedBlock ?? onlyBlockedReason ?? (examCaseRows.length ? "本案尚未達到正式考試條件" : "尚未對應已核帳方案")));
  const effectiveDraw = policy.data?.courseQuizDrawCount ?? 10;
  const effectivePass = policy.data?.courseQuizPassCount ?? Math.max(1, Math.ceil(effectiveDraw * 0.8));
  const visibleRows = (rows.data ?? []).filter((row) => !selectedCase || row.paymentId === selectedCase.paymentId);
  const selectedPayment = (payments.data?.payments ?? []).find((item) => item.id === selectedCase?.paymentId);
  const selectedRoster = selectedPayment?.applicantSnapshot?.examRoster ?? [];
  const requiredRoster = requiredRosterMembers(selectedRoster);
  const extraRoster = extraRosterMembers(selectedRoster);
  const allowExtras = selectedPayment?.applicantSnapshot?.examRosterSource === "staff-roles" || selectedRoster.some((member) => Boolean(member.id || member.roleKey));
  const remainingExtra = allowExtras ? Math.max(0, extraInviteQuota(requiredRoster.length) - extraRoster.length) : 0;
  const usedForCategory = selectedRoster.filter((member) => findInvitesForMember(visibleRows, member, selectedRoster).length > 0).length;
  const pendingInviteCount = selectedRoster.filter((member) => {
    const invites = findInvitesForMember(visibleRows, member, selectedRoster);
    if (invites.some((row) => row.passed)) return false;
    if (invites.some((row) => row.submittedAt)) return false;
    return !invites.some((row) => !row.submittedAt && new Date(row.expiresAt).getTime() >= Date.now());
  }).length;
  const failedMembers = selectedRoster.filter((member) => {
    const invites = findInvitesForMember(visibleRows, member, selectedRoster);
    const latest = [...invites].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
    return Boolean(latest?.submittedAt && !latest.passed && !invites.some((row) => row.passed) && !invites.some((row) => !row.submittedAt && new Date(row.expiresAt).getTime() >= Date.now()));
  });
  const selectedApplication = (applications.data ?? []).find((row) => row.id === selectedCase?.applicationId || row.applicationNo === selectedCase?.caseNo);
  return (
    <div className="space-y-4">
      {embedded ? null : (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">{trackLabel}｜邀請考試</h1>
          {(returnTo || params.get("returnTo")) ? <Link className="text-sm text-[var(--link)] underline" to={safeReturnTo(returnTo || params.get("returnTo"), "/portal/work/learning")}>取消</Link> : null}
        </div>
      </div>
      )}
      <Card className="space-y-3">
        <Field label="案件方案" required hint={loadingSelection ? "正在載入本案應考名單…" : `本案應考名單 ${selectedRoster.length} 人，已邀請 ${usedForCategory} 人`}>
          {paidCases.length > 1 && !embedded ? (
            <SelectInput value={selectedCase?.paymentId ?? ""} disabled={loadingSelection || busyId === "send"} onChange={(event) => {
              const nextId = event.target.value;
              setPaymentId(nextId);
              const next = new URLSearchParams(params);
              if (nextId) next.set("paymentId", nextId);
              else next.delete("paymentId");
              next.delete("applicationId");
              setSearchParams(next, { replace: true });
            }}>
              <option value="">請選擇本案</option>
              {paidCases.map((item) => (
                <option key={item.paymentId} value={item.paymentId}>
                  {(item.caseNo || "未編號")} · {planWizardCardById(item.wizardCardId)?.name ?? item.wizardCardId}
                </option>
              ))}
            </SelectInput>
          ) : (
            <TextInput value={selectedCase ? `${selectedCase.caseNo || "本案"} · ${lockedCardLabel}` : lockedCardLabel} readOnly disabled />
          )}
        </Field>
        {loadingSelection ? <p className="text-sm text-[var(--muted)]">正在載入邀請與成績…</p> : (
        <p className="text-sm text-[var(--muted)]">必考 {requiredRoster.length} 人，加邀 {extraRoster.length} 人，已邀請 {usedForCategory} 人，待邀請 {pendingInviteCount} 人，剩餘加邀名額 {remainingExtra} 人。每一案件最多 {TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人。</p>
        )}
        {!loadingSelection && selectedCase && selectedRoster.length === 0 ? (
          <p className="text-sm text-[var(--danger)]">本案尚未指定應考名單，請人工核對後再邀請，不能以空名單視為全部通過。</p>
        ) : null}
        {!loadingSelection && selectedRoster.length > 0 ? (
          <DataTable columns={["角色", "姓名", "Email", "必考", "邀請狀態", "成績", "測驗連結", "補考"]}>
            {selectedRoster.map((member) => {
              const invites = findInvitesForMember(visibleRows, member, selectedRoster);
              const invite = [...invites].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
              const status = !invite ? "未邀請" : invite.submittedAt ? (invite.passed ? "已通過" : "未通過") : "已邀請";
              const canRetake = failedMembers.some((row) => (row.id && row.id === member.id) || (!row.id && row.email === member.email && row.name === member.name));
              const copyAction = quizCopyLinkAction(invites);
              const copyBusyKey = `copy-${member.id ?? invite?.id ?? member.email}`;
              return (
                <tr key={member.id ?? `${member.roleKey ?? "legacy"}-${member.name}-${member.email}`} className={tableRowClass}>
                  <td className="p-3">{examRosterRoleLabel(member.roleKey, selectedCase?.wizardCardId)}</td>
                  <td className="p-3">{member.name}</td>
                  <td className="p-3">{member.email}</td>
                  <td className="p-3">{member.required === false || member.roleKey === "extra" ? "加邀" : "必考"}</td>
                  <td className="p-3">{status}{invite?.attemptNo && invite.attemptNo > 1 ? `（第 ${invite.attemptNo} 次）` : ""}</td>
                  <td className="p-3">{invite?.submittedAt ? `${invite.correctCount}` : "—"}</td>
                  <td className="p-3">
                    {copyAction.kind === "blocked" || !selectedCase ? "—" : (
                      <Button
                        disabled={busyId === copyBusyKey || loadingSelection}
                        aria-label={`複製 ${member.name} 的測驗連結`}
                        onClick={async () => {
                          if (!selectedCase) return;
                          setBusyId(copyBusyKey);
                          try {
                            const result = await services.copyQuizMailLink({
                              paymentId: selectedCase.paymentId,
                              applicationId: selectedCase.applicationId ?? selectedApplication?.id,
                              track,
                              rosterMemberId: member.id,
                              inviteId: !member.id ? invite?.id : undefined,
                              rosterEmail: !member.id ? member.email : undefined,
                            });
                            setError(null);
                            try {
                              await navigator.clipboard.writeText(result.inviteUrl);
                              setManualCopyUrl(null);
                              setMessage("已複製測驗連結");
                            } catch {
                              setManualCopyUrl(result.inviteUrl);
                              setMessage("請手動選取這次測驗連結");
                            }
                            await invalidateWorkspaceDesk(client);
                          } catch (reason) {
                            setManualCopyUrl(null);
                            setError(reason instanceof ClientError ? reason.message : "無法複製測驗連結");
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        複製測驗連結
                      </Button>
                    )}
                  </td>
                  <td className="p-3">
                    {canRetake ? (
                      <Button
                        disabled={busyId === "retake" || !selectedCase}
                        onClick={async () => {
                          if (!selectedCase) return;
                          setBusyId("retake");
                          try {
                            const result = await services.sendQuizMailRetakes({
                              paymentId: selectedCase.paymentId,
                              applicationId: selectedCase.applicationId ?? selectedApplication?.id,
                              track,
                              rosterMemberIds: member.id ? [member.id] : [],
                              inviteIds: !member.id && invite ? [invite.id] : [],
                            });
                            setError(null);
                            setMessage(result.sent === 0 ? "這位應考人已有未完成的補考邀請，沒有重寄。" : `已寄出 ${member.name} 的補考邀請`);
                            await invalidateWorkspaceDesk(client);
                          } catch (reason) {
                            setError(reason instanceof ClientError ? reason.message : "補考邀請失敗");
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        發送補考邀請
                      </Button>
                    ) : "—"}
                  </td>
                </tr>
              );
            })}
          </DataTable>
        ) : null}
        {selectedCase && remainingExtra > 0 ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="加邀姓名"><TextInput value={extraName} onChange={(event) => setExtraName(event.target.value)} /></Field>
            <Field label="加邀聯絡方式"><TextInput value={extraContact} onChange={(event) => setExtraContact(event.target.value)} /></Field>
            <Field label="加邀 Email"><TextInput value={extraEmail} onChange={(event) => setExtraEmail(event.target.value)} /></Field>
          </div>
        ) : null}
        {selectedCase && selectedRoster.length > 0 ? (
          <Button
            disabled={!selectedCase || selectedRoster.length === 0 || busyId === "send" || loadingSelection || (pendingInviteCount === 0 && !(extraName.trim() && extraEmail.trim()))}
            onClick={async () => {
              setBusyId("send");
              try {
                const extraInvitees = extraName.trim() && extraEmail.trim()
                  ? [{ name: extraName.trim(), contact: extraContact.trim(), email: extraEmail.trim() }]
                  : [];
                if (extraInvitees[0]) {
                  const extraEmailKey = extraInvitees[0].email.trim().toLowerCase();
                  const conflict = selectedRoster.find((member) => member.email.trim().toLowerCase() === extraEmailKey);
                  if (conflict) {
                    throw new ClientError(`此信箱已用於${examRosterRoleLabel(conflict.roleKey, selectedCase.wizardCardId)}，請填寫不同的信箱。`);
                  }
                }
                const result = await services.sendQuizMailInvites({
                  extraInvitees,
                  track,
                  paymentId: selectedCase.paymentId,
                  applicationId: selectedCase.applicationId ?? selectedApplication?.id,
                });
                if (extraInvitees.length) {
                  setExtraName("");
                  setExtraEmail("");
                  setExtraContact("");
                }
                if (result.failed) {
                  setError(`${result.failed} 封寄送失敗，可再按發送重試。已成功寄出 ${result.sent} 封。`);
                  setMessage(null);
                } else {
                  setError(null);
                  setMessage(result.sent === 0 ? "這些應考人員已邀請或已通過，沒有重寄。" : `已寄出 ${result.sent} 封本案測驗邀請`);
                }
                await invalidateWorkspaceDesk(client);
              } catch (reason) {
                setError(reason instanceof ClientError ? reason.message : "寄送失敗");
              } finally {
                setBusyId(null);
              }
            }}
          >
            發送測驗邀請
          </Button>
        ) : null}
        <Field label="抽題數">
          <TextInput type="number" value={effectiveDraw} readOnly disabled />
        </Field>
        <Field label="及格需答對題數">
          <TextInput type="number" value={effectivePass} readOnly disabled />
        </Field>
        <NoticeText notice={message} />
        {manualCopyUrl ? (
          <Field label="請手動選取這次測驗連結">
            <TextInput value={manualCopyUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
          </Field>
        ) : null}
        {error ? <ErrorText message={error} /> : null}
        {casesReady && paidCases.length === 0 ? <p className="text-sm text-[var(--muted)]">{requestedBlock ?? onlyBlockedReason ?? "現場查核正式通過後，才會開放本案正式驗證考試。"}</p> : null}
      </Card>
      {loadingSelection ? null : visibleRows.length === 0 ? <Empty title="還沒有邀請" /> : (
        <DataTable columns={["類別", "Email", "姓名", "題數／及格", "狀態", "結果", "是否集合", "建立時間", proofLabel]}>
          {visibleRows.map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.wizardCardId ? (planWizardCardById(row.wizardCardId)?.name ?? row.wizardCardId) : "—"}</td>
              <td className="p-3">{row.recipientEmail}</td>
              <td className="p-3">{(() => {
                const rosterName = (row.rosterMemberId ? selectedRoster.find((member) => member.id === row.rosterMemberId)?.name : undefined)
                  ?? (!selectedRoster.some((member) => member.id) ? selectedRoster.find((member) => member.email.toLowerCase() === row.recipientEmail.toLowerCase())?.name : undefined);
                const examName = row.nameZh || row.nameEn ? `${row.nameZh || "—"} / ${row.nameEn || "—"}` : "";
                if (rosterName && examName) return `${rosterName}（應試填寫：${examName}）`;
                return rosterName || examName || "—";
              })()}</td>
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
                        await invalidateWorkspaceDesk(client);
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
              <td className="p-3 whitespace-nowrap">{new Date(row.createdAt).toLocaleString("zh-TW")}</td>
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
                        await invalidateWorkspaceDesk(client);
                      } catch (reason) {
                        setError(reason instanceof ClientError ? reason.message : "核發失敗");
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >補發{proofLabel}</Button>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}

export function PortalHourProofsPage() {
  return <QuizProofsPage />;
}

function QuizProofsPage() {
  const services = useServices();
  const rows = useQuery({ queryKey: ["portal-quiz-proofs"], queryFn: () => services.listQuizProofs() });
  const [error, setError] = useState<string | null>(null);
  const groups = new Map<string, { name: string; rows: NonNullable<typeof rows.data> }>();
  for (const row of rows.data ?? []) {
    const current = groups.get(row.categoryId) ?? { name: row.categoryName, rows: [] };
    current.rows.push(row);
    groups.set(row.categoryId, current);
  }
  async function openProof(id: string) {
    try {
      setError(null);
      const file = await services.quizProofDocument(id);
      const url = URL.createObjectURL(file.blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法開啟證明");
    }
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">核發證書</h1>
      </div>
      {error ? <ErrorText message={error} /> : null}
      {rows.isLoading ? <p>載入中…</p> : null}
      {rows.isError ? <ErrorText message="無法載入核發證明" /> : null}
      {!rows.isLoading && !rows.isError && (rows.data ?? []).length === 0 ? <Empty title="還沒有核發證明" /> : null}
      {[...groups.entries()].map(([categoryId, group]) => (
        <section key={categoryId} className="space-y-2">
          <h2 className="text-xl font-semibold">{group.name}</h2>
          <DataTable columns={["姓名", "證書"]}>
            {group.rows.map((row) => (
              <tr key={row.id} className={tableRowClass}>
                <td className="p-3">{row.nameZh}</td>
                <td className="p-3">
                  <button type="button" className="text-[var(--link)] underline" onClick={() => void openProof(row.id)}>
                    {row.originalName}
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      ))}
    </div>
  );
}

function HourProofsPage({ showCourse }: { showCourse: boolean }) {
  const services = useServices();
  const rows = useQuery({ queryKey: ["portal-hour-proofs"], queryFn: () => services.listHourProofs() });
  const [error, setError] = useState<string | null>(null);
  async function openProof(id: string, name: string) {
    try {
      setError(null);
      const file = await services.hourProofDocument(id);
      const url = URL.createObjectURL(file.blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      void name;
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法開啟證明");
    }
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{showCourse ? "時數證明" : "核發證書"}</h1>
      </div>
      {error ? <ErrorText message={error} /> : null}
      {rows.isLoading ? <p>載入中…</p> : null}
      {!rows.isLoading && (rows.data ?? []).length === 0 ? <Empty title="還沒有時數證明" /> : null}
      {(rows.data ?? []).length > 0 ? (
        <DataTable columns={["姓名", "課程", "證書"]}>
          {(rows.data ?? []).map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.nameZh}</td>
              <td className="p-3">{row.courseTitle}</td>
              <td className="p-3">
                <button type="button" className="text-[var(--link)] underline" onClick={() => void openProof(row.id, row.originalName)}>
                  {row.originalName}
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : null}
    </div>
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
          <span className="text-sm text-[var(--muted)]">驗證須知與課程上課資料</span>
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
  const services = useServices();
  const rows = useQuery({ queryKey: ["authorized-resources"], queryFn: () => services.listAuthorizedResources("portal") });
  const [error, setError] = useState<string | null>(null);
  async function download(id: string, name: string) {
    try {
      setError(null);
      const file = await services.downloadAuthorizedResource(id);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name || name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "下載失敗");
    }
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">授權資源下載</h1>
      </div>
      {error ? <ErrorText message={error} /> : null}
      {rows.isLoading ? <p>載入中…</p> : null}
      {!rows.isLoading && (rows.data ?? []).length === 0 ? (
        <Empty title="目前沒有可下載的檔案" />
      ) : null}
      {(rows.data ?? []).map((item) => (
        <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">{item.title}</p>
            <p className="text-sm text-[var(--muted)]">{item.fileName}{item.description ? ` · ${item.description}` : ""}</p>
          </div>
          <Button variant="secondary" onClick={() => void download(item.id, item.fileName)}>下載</Button>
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
        <p className="mt-1 text-sm text-[var(--muted)]">報名後才能下載一般課檔案。</p>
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
        {visible.length === 0 ? <Empty title="目前沒有公開課程" /> : null}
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
