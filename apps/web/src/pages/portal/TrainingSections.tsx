import {
  PLAN_WIZARD_CATEGORY_CARDS,
  TRAINING_CATEGORY_OPTIONS,
  TRAINING_MAX_ONLINE_COMPLETION_NOMINEES,
  TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY,
  TRAINING_ROSTER_IMPORT_HINT_AT,
  courseDeliveryLabels,
  courseDisplayStatus,
  courseOccupancyLabel,
  courseSessionModeLabel,
  isCourseSessionEnded,
  maxCompletionNomineesForDelivery,
  parseCourseRosterCsv,
  planWizardCardById,
  trainingCategoryLabel,
  trainingTrackLabels,
  type TrainingTrack,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { useServices } from "../../app/session";
import { Badge, Button, Card, DataTable, Empty, ErrorText, Field, PendingNote, SelectInput, TextArea, TextInput, tableRowClass, NoticeText, type Notice } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { ClientError } from "../../services/types";
import { BasicTrainingVideosPage, CompanyTrainingPanel } from "./TrainingPanels";

function QuizHubPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">線上測驗</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          可自行邀請考試（每一驗證類別最多 {TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人）。線上完課證明不綁考試；每個帳號每課最多 {TRAINING_MAX_ONLINE_COMPLETION_NOMINEES} 人，可分次加人，滿額不可再增。
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-2 p-4">
          <h2 className="font-medium">基礎測驗</h2>
          <p className="text-sm text-[var(--muted)]">邀請基礎測驗並查看結果。</p>
          <Link className="text-sm text-[var(--link)] underline" to="/portal/training/foundation-quiz">進入基礎測驗</Link>
        </Card>
        <Card className="space-y-2 p-4">
          <h2 className="font-medium">進階測驗</h2>
          <p className="text-sm text-[var(--muted)]">邀請進階測驗並查看結果。</p>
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
  if (section === "certificates" || section === "hours") return <QuizCertificatesPage />;
  if (section === "materials") return <MaterialsHubPage />;
  if (section === "course-materials") return <CourseMaterialsPage />;
  if (section === "authorized-resources") return <AuthorizedResourcesPage />;
  if (section === "company") return <CompanyTrainingPanel />;
  return <Navigate to="/portal/training/notice" replace />;
}

type RosterDraft = {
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
          nameZh: item.nameZh,
          organizationUnit: item.organizationUnit,
          jobTitle: item.jobTitle,
          phone: item.phone,
          email: item.email,
          certificateIssuedAt: item.certificateIssuedAt,
        })));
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
          {delivery === "ONLINE" ? null : (
            <p className="text-sm">
              找不到合適梯次？<Link className="underline" to="/portal/training/company">申請單獨開班</Link>
            </p>
          )}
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
        <p className="text-sm text-[var(--muted)]">顯示廠商報名數與已送學員數；實體課名額以學員人數佔位</p>
      </div>

      {courses.isLoading ? <p className="text-sm text-[var(--muted)]">載入課程…</p> : null}
      {!courses.isLoading && visible.length === 0 ? (
        <Empty title={delivery === "ONLINE" ? "目前沒有線上課程" : "目前沒有實體課程"} body="管理員公開對應課程後會出現在這裡。" />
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
                              ? `每個帳號最多 ${maxNominees} 人，可分次新增；已發證者保留，只寄新學員。考試請另到「線上測驗」邀請`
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
                          可先觀看課程。領證明可分次加人（本帳號最多 {maxNominees} 人）；考試請到「線上測驗」邀請。
                        </p>
                      ) : (
                        <p className="text-sm text-[var(--muted)]">
                          {courseEnded
                            ? delivery === "ONLINE"
                              ? course.selfPaced
                                ? "隨到隨學：送出時只寄「新學員」證明；已發證者不動。滿五人後不可再新增。"
                                : "課程時段已結束：送出時只寄新學員證明。滿五人後不可再新增。"
                              : "課程已結束：再送出將寄完課證明，並附該科考題連結。"
                            : delivery === "ONLINE"
                              ? "上課結束前可先存名單；結束後送出才寄證明。可分次加人至五人。"
                              : "已送出名單後，課程結束前仍可修改再送；結束後送出才會寄證明與考題。"}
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
                                const beforeIssued = rosterRows.filter((person) => person.certificateIssuedAt).length;
                                await services.submitCourseCompletionNominees(row.id, { nominees: filled });
                                const newCount = Math.max(0, filled.length - beforeIssued);
                                setRosterNotice({
                                  enrollmentId: row.id,
                                  notice: courseEnded
                                    ? (delivery === "ONLINE"
                                      ? (newCount > 0 ? `已為 ${newCount} 位新學員寄出完課證明` : "名單已更新（沒有新學員需寄證明）")
                                      : "已寄出完課證明與考題")
                                    : "已送出學員名單",
                                });
                                setRosterEnrollmentId(null);
                                setError(null);
                                await client.invalidateQueries({ queryKey: ["learning"] });
                                await client.invalidateQueries({ queryKey: ["courses", "public"] });
                              } catch (reason) {
                                setError(reason instanceof ClientError ? reason.message : "提交失敗");
                              }
                            }}>{courseEnded ? (delivery === "ONLINE" ? "送出並寄證明（僅新學員）" : "送出並寄證明／考題") : "送出學員名單"}</Button>
                            <Button variant="ghost" onClick={() => setRosterEnrollmentId(null)}>收合</Button>
                          </div>
                          {allowCsvImport ? (
                            <p className="text-xs text-[var(--muted)]">CSV 欄位：姓名,單位,職稱,電話,Email（超過 {TRAINING_ROSTER_IMPORT_HINT_AT} 人建議匯入）</p>
                          ) : (
                            <p className="text-xs text-[var(--muted)]">每個帳號最多 {maxNominees} 人，可分次加人；已發證不可刪除。考試請到「線上測驗」自行邀請（每類最多 {TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人）。</p>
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

function CourseQuizPage({ track }: { track: TrainingTrack }) {
  const services = useServices();
  const client = useQueryClient();
  const trackLabel = trainingTrackLabels[track].label;
  const proofLabel = track === "ADVANCED" ? "證書" : "證明";
  const queryKey = ["portal-quiz-mail", track] as const;
  const rows = useQuery({ queryKey, queryFn: () => services.listQuizMailInvites(track) });
  const policy = useQuery({ queryKey: ["training-policy"], queryFn: () => services.trainingPolicy() });
  const [wizardCardId, setWizardCardId] = useState<string>(PLAN_WIZARD_CATEGORY_CARDS[0]?.id ?? "kitchen");
  const [emails, setEmails] = useState("");
  const [drawCount, setDrawCount] = useState<number | null>(null);
  const [passCount, setPassCount] = useState<number | null>(null);
  const [message, setMessage] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const effectiveDraw = drawCount ?? policy.data?.courseQuizDrawCount ?? 10;
  const effectivePass = passCount ?? policy.data?.courseQuizPassCount ?? Math.max(1, Math.ceil(effectiveDraw * 0.8));
  const usedForCategory = useMemo(
    () => (rows.data ?? []).filter((row) => row.wizardCardId === wizardCardId).length,
    [rows.data, wizardCardId],
  );
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{trackLabel}｜線上測驗</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          自行邀請考試（每一驗證類別最多 {TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人）。線上課程完課證明不綁考試；通過後可核發{proofLabel}。
        </p>
      </div>
      <Card className="space-y-3">
        <Field label="驗證類別" required hint={`此類已邀請 ${usedForCategory}／${TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人`}>
          <SelectInput value={wizardCardId} onChange={(event) => setWizardCardId(event.target.value)}>
            {PLAN_WIZARD_CATEGORY_CARDS.map((card) => (
              <option key={card.id} value={card.id}>{card.name}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="收件 Email（每行一個）" required hint={`本次最多再邀請 ${Math.max(0, TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY - usedForCategory)} 人`}>
          <TextArea rows={6} value={emails} onChange={(event) => setEmails(event.target.value)} placeholder={"staff1@company.com\nstaff2@company.com"} />
        </Field>
        <Field label="抽題數" hint="1–100；預設為一般課門檻。">
          <TextInput type="number" min={1} max={100} value={effectiveDraw} onChange={(event) => setDrawCount(Number(event.target.value))} />
        </Field>
        <Field label="及格需答對題數" hint="不可大於抽題數。">
          <TextInput type="number" min={1} max={100} value={effectivePass} onChange={(event) => setPassCount(Number(event.target.value))} />
        </Field>
        <Button onClick={async () => {
          const list = emails.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean);
          if (list.length === 0) {
            setError("請至少填一個 Email");
            return;
          }
          try {
            const result = await services.sendQuizMailInvites({ emails: list, drawCount: effectiveDraw, passCount: effectivePass, track, wizardCardId });
            setError(null);
            const demo = result.items.find((item) => item.demoInviteUrl)?.demoInviteUrl;
            setMessage(demo ? `已寄出 ${result.sent} 封（${result.drawCount} 題／及格 ${result.passCount}；展示連結：${demo}）` : `已寄出 ${result.sent} 封（${result.drawCount} 題／及格 ${result.passCount}）`);
            setEmails("");
            await client.invalidateQueries({ queryKey });
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "寄送失敗");
          }
        }}>寄出測驗連結</Button>
        <NoticeText notice={message} />
        {error ? <ErrorText message={error} /> : null}
      </Card>
      {(rows.data?.length ?? 0) === 0 ? <Empty title="還沒有邀請" body="上方寄出後會出現在這裡。" /> : (
        <DataTable columns={["類別", "Email", "姓名", "題數／及格", "狀態", "結果", "是否集合", "建立時間", proofLabel]}>
          {(rows.data ?? []).map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.wizardCardId ? (planWizardCardById(row.wizardCardId)?.name ?? row.wizardCardId) : "—"}</td>
              <td className="p-3">{row.recipientEmail}</td>
              <td className="p-3">{row.nameZh || row.nameEn ? `${row.nameZh} / ${row.nameEn}` : "—"}</td>
              <td className="p-3">{row.drawCount}／{row.passCount}</td>
              <td className="p-3">{row.status}</td>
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
                        await client.invalidateQueries({ queryKey });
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

function QuizCertificatesPage() {
  const services = useServices();
  const rows = useQuery({ queryKey: ["portal-quiz-mail", "all"], queryFn: () => services.listQuizMailInvites() });
  const passed = (rows.data ?? []).filter((row) => row.passed);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">測驗證書</h1>
      </div>
      {rows.isLoading ? <p>載入中…</p> : null}
      {!rows.isLoading && passed.length === 0 ? <Empty title="還沒有通過的測驗" body="線上測驗通過後會出現在這裡。" /> : null}
      {passed.length > 0 ? (
        <DataTable columns={["Email", "姓名", "課程軌", "成績", "證書編號", "核發時間", "交卷時間"]}>
          {passed.map((row) => (
            <tr key={row.id} className={tableRowClass}>
              <td className="p-3">{row.recipientEmail}</td>
              <td className="p-3">{row.nameZh || row.nameEn ? `${row.nameZh}${row.nameEn ? ` / ${row.nameEn}` : ""}` : "—"}</td>
              <td className="p-3">{trainingTrackLabels[row.track ?? "BASIC"].label}</td>
              <td className="p-3">通過 {row.correctCount}/{row.drawCount}</td>
              <td className="p-3">{row.certificateNo ?? "—"}</td>
              <td className="p-3 whitespace-nowrap">{row.certificateIssuedAt ? new Date(row.certificateIssuedAt).toLocaleString("zh-TW") : "尚未核發"}</td>
              <td className="p-3 whitespace-nowrap">{row.submittedAt ? new Date(row.submittedAt).toLocaleString("zh-TW") : "—"}</td>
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
        <p className="mt-1 text-sm text-[var(--muted)]">管理端發布的授權檔案（菜單、規範、標章等）可在此下載。</p>
      </div>
      {error ? <ErrorText message={error} /> : null}
      {rows.isLoading ? <p>載入中…</p> : null}
      {!rows.isLoading && (rows.data ?? []).length === 0 ? (
        <Empty title="目前沒有可下載的檔案" body="管理端上傳並發布後會出現在這裡。" />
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
