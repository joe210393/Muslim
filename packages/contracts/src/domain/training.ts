import { AttendanceStatus, CourseStatus, EnrollmentStatus } from "@mf/db/enums";
import type { CompletionCode } from "./status-labels";

export type CourseDeliveryMode = "ONLINE" | "OFFLINE";

/** 線上課程學員名單上限（完課證明／考試皆限這批人）。 */
/** 線上領完課證明：每一報名帳號（業者）每課最多人數，不是整課共用。 */
export const TRAINING_MAX_ONLINE_COMPLETION_NOMINEES = 5;
/** 實體（線下）課程學員名單上限；超過建議用 CSV 匯入。 */
export const TRAINING_MAX_OFFLINE_COMPLETION_NOMINEES = 200;
/** @deprecated 請改用線上／線下分項；保留為線下上限相容別名。 */
export const TRAINING_MAX_COMPLETION_NOMINEES = TRAINING_MAX_OFFLINE_COMPLETION_NOMINEES;
/** 實體課建議改用匯入的人數門檻。 */
export const TRAINING_ROSTER_IMPORT_HINT_AT = 5;

export function maxCompletionNomineesForDelivery(delivery: CourseDeliveryMode): number {
  return delivery === "ONLINE" ? TRAINING_MAX_ONLINE_COMPLETION_NOMINEES : TRAINING_MAX_OFFLINE_COMPLETION_NOMINEES;
}

export type CourseRosterCsvRow = {
  nameZh: string;
  organizationUnit: string;
  jobTitle: string;
  phone: string;
  email: string;
  nameEn?: string;
};

/** 解析學員名單 CSV（表頭：姓名,單位,職稱,電話,Email）。 */
export function parseCourseRosterCsv(text: string, maxRows = TRAINING_MAX_OFFLINE_COMPLETION_NOMINEES): {
  rows: CourseRosterCsvRow[];
  error?: string;
} {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return { rows: [], error: "CSV 沒有內容" };
  const split = (line: string) => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else inQuotes = !inQuotes;
        continue;
      }
      if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
        continue;
      }
      current += ch;
    }
    cells.push(current.trim());
    return cells;
  };
  let start = 0;
  const header = split(lines[0]!).map((cell) => cell.toLowerCase());
  const looksHeader =
    header.some((cell) => cell.includes("email") || cell.includes("信箱") || cell.includes("郵件")) ||
    header.some((cell) => cell.includes("name") || cell.includes("姓名"));
  if (looksHeader) start = 1;
  const rows: CourseRosterCsvRow[] = [];
  for (let i = start; i < lines.length; i += 1) {
    const cells = split(lines[i]!);
    const nameZh = (cells[0] ?? "").trim();
    const organizationUnit = (cells[1] ?? "").trim();
    const jobTitle = (cells[2] ?? "").trim();
    const phone = (cells[3] ?? "").trim();
    const email = (cells[4] ?? "").trim();
    if (!nameZh && !organizationUnit && !jobTitle && !phone && !email) continue;
    if (!nameZh || !organizationUnit || !jobTitle || !phone || !email) {
      return { rows: [], error: `第 ${i + 1} 行請填姓名、單位、職稱、電話、Email` };
    }
    rows.push({ nameZh, organizationUnit, jobTitle, phone, email, nameEn: nameZh });
  }
  if (rows.length === 0) return { rows: [], error: "CSV 沒有有效學員列" };
  if (rows.length > maxRows) {
    return { rows: [], error: `學員名單最多 ${maxRows} 人` };
  }
  return { rows };
}

/** 測驗邀請上傳用 CSV：表頭 email（或 E-MAIL／信箱），其餘列為收件信箱。 */
export function parseQuizInviteEmailCsv(text: string): { emails: string[]; error?: string } {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return { emails: [], error: "CSV 沒有內容" };
  const split = (line: string) => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else inQuotes = !inQuotes;
        continue;
      }
      if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
        continue;
      }
      current += ch;
    }
    cells.push(current.trim());
    return cells;
  };
  let start = 0;
  const header = split(lines[0]!).map((cell) => cell.toLowerCase());
  const emailCol = header.findIndex((cell) => cell.includes("email") || cell.includes("e-mail") || cell.includes("信箱") || cell.includes("郵件"));
  if (emailCol >= 0) start = 1;
  const col = emailCol >= 0 ? emailCol : 0;
  const emails: string[] = [];
  for (let i = start; i < lines.length; i += 1) {
    const cells = split(lines[i]!);
    const email = (cells[col] ?? "").trim().toLowerCase();
    if (!email) continue;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { emails: [], error: `第 ${i + 1} 行 Email 格式不正確：${email}` };
    }
    emails.push(email);
  }
  if (emails.length === 0) return { emails: [], error: "CSV 沒有有效 Email" };
  return { emails: [...new Set(emails)] };
}

/** 產出可上傳發測驗的 CSV（僅 Email 欄）。 */
export function buildQuizInviteEmailCsv(emails: string[]): string {
  const rows = ["Email", ...emails.map((email) => `"${email.replaceAll('"', '""')}"`)];
  return `\uFEFF${rows.join("\n")}`;
}

/** 業者線上測驗：每一驗證類別（九大類卡片）最多邀請人數。 */
export const TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY = 5;

/** 正式驗證考試只在 11 正式通過後開放。FINAL_REVIEW 仍是查核待核定，不能邀請。合約未核定不阻擋考試。 */
export function verificationExamOpen(applicationStatus: string | null | undefined): boolean {
  return applicationStatus === "APPROVED";
}

/** 考試驗證唯讀清單：正式通過後可查；已送核的歷史邀請也要看得到，不代表可以新邀請。 */
export function verificationExamDeskVisible(applicationStatus: string | null | undefined): boolean {
  return applicationStatus === "APPROVED" || applicationStatus === "FINAL_REVIEW";
}
/** 訓練用「通識類」——不分驗證類別皆適用的課程／題目。 */
export const TRAINING_GENERAL_CATEGORY_ID = "general";

export function onlinePassSeconds(videoDurationSeconds: number): number {
  if (!Number.isInteger(videoDurationSeconds) || videoDurationSeconds < 1) return Number.POSITIVE_INFINITY;
  return Math.ceil((videoDurationSeconds * 2) / 3);
}

/** 只接受不超過實際經過時間的觀看進度，避免直接把播放頭拉到結尾就算看完。 */
export function acceptWatchProgress(input: {
  currentSeconds: number;
  reportedSeconds: number;
  videoDurationSeconds: number;
  lastReportedAt: string | null;
  nowIso: string;
}): number {
  const cap = Math.max(0, input.videoDurationSeconds);
  const current = Math.min(cap, Math.max(0, Math.floor(input.currentSeconds)));
  const reported = Math.min(cap, Math.max(0, Math.floor(input.reportedSeconds)));
  if (reported <= current) return current;
  const elapsed = input.lastReportedAt ? Math.floor((Date.parse(input.nowIso) - Date.parse(input.lastReportedAt)) / 1000) : 0;
  const allowance = Math.max(0, elapsed) + 2;
  return Math.min(reported, current + allowance);
}

/** 線上課程連結：YouTube 或會議／串流 http(s) 網址（不含帳密）。 */
export function isCourseSessionUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return false;
    return Boolean(url.hostname);
  } catch {
    return false;
  }
}

export type CourseDraftInput = {
  title: string;
  description: string;
  delivery: CourseDeliveryMode;
  /** 線上公開門檻：已填課程連結（或舊資料仍有上傳影片）。 */
  hasVideo: boolean;
  location: string;
  /** 線上隨到隨學；實體應為 false。 */
  selfPaced?: boolean;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  capacity: number;
  durationMinutes: number;
  requiredAttendanceMinutes: number;
  status: CourseStatus;
};

/** 線上 capacity＝0 表示不限報名名額；實體必須 ≥1。confirmedSeatCount＝已佔名額。 */
export function validateCourseDraft(input: CourseDraftInput, confirmedSeatCount = 0): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (!input.title.trim()) issues.push({ path: "title", message: "請填寫課程名稱" });
  if (input.delivery === "OFFLINE" && !input.location.trim()) issues.push({ path: "location", message: "線下課程請填寫地點" });
  if (input.delivery === "ONLINE" && input.status === CourseStatus.PUBLISHED && !input.hasVideo) {
    issues.push({ path: "youtubeUrl", message: "線上課程要先填課程連結（YouTube 或會議連結），才能公開" });
  }
  const starts = Date.parse(input.startsAt);
  const ends = Date.parse(input.endsAt);
  const opens = Date.parse(input.registrationOpensAt);
  const closes = Date.parse(input.registrationClosesAt);
  if (Number.isNaN(starts) || Number.isNaN(ends) || ends <= starts) {
    issues.push({ path: "endsAt", message: "結束時間必須晚於開始時間" });
  }
  if (Number.isNaN(opens) || Number.isNaN(closes) || closes < opens) {
    issues.push({ path: "registrationClosesAt", message: "報名截止必須不早於報名開始" });
  }
  const onlineUnlimited = input.delivery === "ONLINE" && input.capacity === 0;
  if (!Number.isInteger(input.capacity) || input.capacity < 0) {
    issues.push({ path: "capacity", message: "名額不可為負數" });
  } else if (input.delivery === "OFFLINE" && input.capacity < 1) {
    issues.push({ path: "capacity", message: "實體課程名額必須是正整數" });
  } else if (!onlineUnlimited && input.capacity < confirmedSeatCount) {
    issues.push({ path: "capacity", message: "名額不可小於目前已佔人數" });
  }
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 1) {
    issues.push({ path: "durationMinutes", message: "課程時數必須是正整數分鐘" });
  }
  if (
    !Number.isInteger(input.requiredAttendanceMinutes) ||
    input.requiredAttendanceMinutes < 0 ||
    input.requiredAttendanceMinutes > input.durationMinutes
  ) {
    issues.push({ path: "requiredAttendanceMinutes", message: "完課分鐘數需介於 0 與課程時數之間" });
  }
  return issues;
}

/** capacity≤0 表示不限名額；回傳 -1 供畫面顯示「不限」。 */
export function remainingSeats(capacity: number, confirmedCount: number): number {
  if (capacity <= 0) return -1;
  return Math.max(0, capacity - confirmedCount);
}

/** 名額摘要：廠商數＋學員數（含公開報名）；有上限時一併顯示剩餘。 */
export function courseOccupancyLabel(input: {
  delivery: "ONLINE" | "OFFLINE";
  capacity: number;
  remainingSeats: number;
  enrollmentCount: number;
  nomineeCount: number;
  publicRegistrationCount?: number;
}): string {
  const publicCount = input.publicRegistrationCount ?? 0;
  const studentTotal = input.nomineeCount + publicCount;
  const vendors = `${input.enrollmentCount} 家廠商`;
  const students = publicCount > 0
    ? `${studentTotal} 位學員（公開 ${publicCount}）`
    : `${input.nomineeCount} 位學員`;
  if (isUnlimitedCapacity(input.capacity)) {
    return `名額不限 · ${vendors} · ${students}`;
  }
  if (input.delivery === "ONLINE") {
    return `報名 ${input.enrollmentCount}/${input.capacity} 家（剩餘 ${input.remainingSeats}）· ${students}`;
  }
  return `學員 ${studentTotal}/${input.capacity}（剩餘 ${input.remainingSeats}）· ${vendors}`;
}

/** 線上隨到隨學：畫面顯示用；實體或有時段課回傳 null 由呼叫端格式化時間。 */
export function courseSessionModeLabel(input: {
  delivery: "ONLINE" | "OFFLINE";
  selfPaced?: boolean;
}): string | null {
  if (input.delivery === "ONLINE" && input.selfPaced) return "隨時可上課（點連結即可）";
  return null;
}

/**
 * 是否視為課程已結束（送名單後寄證明的時機）。
 * 線上隨到隨學：送名單即可寄證明。
 */
export function isCourseSessionEnded(input: {
  delivery: "ONLINE" | "OFFLINE";
  selfPaced?: boolean;
  endsAt: string;
  nowIso: string;
}): boolean {
  if (input.delivery === "ONLINE" && input.selfPaced) return true;
  return Date.parse(input.endsAt) <= Date.parse(input.nowIso);
}

/** 實體課：開課前不可出席；開課後可登記出席；結束後才認列時數與完課證明。 */
export function offlineAttendanceGate(input: {
  startsAt: string;
  endsAt: string;
  nowIso: string;
}): { canAttend: boolean; canRecognize: boolean; message: string | null } {
  const now = Date.parse(input.nowIso);
  if (now < Date.parse(input.startsAt)) {
    return { canAttend: false, canRecognize: false, message: "課程尚未開始，不能登錄出席" };
  }
  if (now < Date.parse(input.endsAt)) {
    return { canAttend: true, canRecognize: false, message: null };
  }
  return { canAttend: true, canRecognize: true, message: null };
}

export function isUnlimitedCapacity(capacity: number): boolean {
  return capacity <= 0;
}

export function canEnroll(input: {
  status: CourseStatus;
  registrationOpensAt: string;
  registrationClosesAt: string;
  capacity: number;
  confirmedCount: number;
  nowIso: string;
  existingStatus: EnrollmentStatus | null;
}): { ok: true } | { ok: false; code: "COURSE_FULL" | "VALIDATION_ERROR"; message: string } {
  if (input.status !== CourseStatus.PUBLISHED) {
    return { ok: false, code: "VALIDATION_ERROR", message: "此課程目前不開放報名" };
  }
  const now = Date.parse(input.nowIso);
  if (now < Date.parse(input.registrationOpensAt) || now > Date.parse(input.registrationClosesAt)) {
    return { ok: false, code: "VALIDATION_ERROR", message: "目前不在報名期間" };
  }
  if (input.existingStatus === EnrollmentStatus.CONFIRMED) {
    return { ok: false, code: "VALIDATION_ERROR", message: "您已報名此梯次" };
  }
  // capacity≤0＝不限；否則 confirmedCount 達上限不可再報
  if (!isUnlimitedCapacity(input.capacity) && input.confirmedCount >= input.capacity) {
    return { ok: false, code: "COURSE_FULL", message: "課程名額已滿，初版不提供候補" };
  }
  return { ok: true };
}

/** 送出學員名單時檢查：他人已佔＋本次人數不可超過 capacity（capacity≤0 不限）。 */
export function canOccupyNomineeSeats(input: {
  capacity: number;
  occupiedByOthers: number;
  incomingCount: number;
}): { ok: true } | { ok: false; code: "COURSE_FULL"; message: string } {
  if (isUnlimitedCapacity(input.capacity)) return { ok: true };
  const remaining = remainingSeats(input.capacity, input.occupiedByOthers);
  if (input.incomingCount > remaining) {
    return {
      ok: false,
      code: "COURSE_FULL",
      message: `學員名額不足（剩餘 ${remaining} 人，本次送出 ${input.incomingCount} 人）`,
    };
  }
  return { ok: true };
}

/** 取消報名截止條件為暫定：報名截止前可取消。正式規則待確認。 */
export const CANCEL_ENROLLMENT_POLICY_NOTE = "暫定可於報名截止前取消，此規則待確認";

export function canCancelEnrollment(input: {
  enrollmentStatus: EnrollmentStatus;
  registrationClosesAt: string;
  nowIso: string;
  completed?: boolean;
}): { ok: true } | { ok: false; message: string } {
  if (input.completed) return { ok: false, message: "已通過不可退選" };
  if (input.enrollmentStatus !== EnrollmentStatus.CONFIRMED) {
    return { ok: false, message: "此報名已取消" };
  }
  if (Date.parse(input.nowIso) > Date.parse(input.registrationClosesAt)) {
    return { ok: false, message: "已過報名截止時間，依暫定規則不能取消" };
  }
  return { ok: true };
}

export function validateAttendance(input: {
  attendanceStatus: AttendanceStatus;
  attendedMinutes: number;
  durationMinutes: number;
}): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (!Number.isInteger(input.attendedMinutes) || input.attendedMinutes < 0) {
    issues.push({ path: "attendedMinutes", message: "時數必須是 0 以上的整數分鐘" });
  }
  if (input.attendedMinutes > input.durationMinutes) {
    issues.push({ path: "attendedMinutes", message: "時數不可超過課程總分鐘數" });
  }
  if (input.attendanceStatus === AttendanceStatus.ABSENT && input.attendedMinutes > 0) {
    issues.push({ path: "attendedMinutes", message: "缺席不能登錄正分鐘數" });
  }
  if (input.attendanceStatus === AttendanceStatus.NOT_RECORDED && input.attendedMinutes !== 0) {
    issues.push({ path: "attendedMinutes", message: "尚未登錄出席時，分鐘數應為 0" });
  }
  return issues;
}

export function buildLearningRecord(input: {
  enrollmentStatus: EnrollmentStatus;
  attendanceStatus: AttendanceStatus;
  attendedMinutes: number;
  requiredAttendanceMinutesSnapshot: number;
  delivery?: CourseDeliveryMode;
  watchedSeconds?: number;
  videoDurationSeconds?: number;
}): { completion: CompletionCode; countsTowardTotal: boolean } {
  if (input.enrollmentStatus === EnrollmentStatus.CANCELLED) {
    return { completion: "CANCELLED", countsTowardTotal: false };
  }
  if (input.delivery === "ONLINE") {
    const needed = onlinePassSeconds(input.videoDurationSeconds ?? 0);
    if ((input.watchedSeconds ?? 0) >= needed) return { completion: "COMPLETED", countsTowardTotal: true };
    return { completion: "PENDING", countsTowardTotal: false };
  }
  if (input.attendanceStatus === AttendanceStatus.NOT_RECORDED) {
    return { completion: "PENDING", countsTowardTotal: false };
  }
  if (input.attendanceStatus === AttendanceStatus.ABSENT) {
    return { completion: "NOT_COMPLETED", countsTowardTotal: false };
  }
  if (input.attendedMinutes >= input.requiredAttendanceMinutesSnapshot) {
    return { completion: "COMPLETED", countsTowardTotal: true };
  }
  return { completion: "NOT_COMPLETED", countsTowardTotal: false };
}

/** 寄送畫面常用抽題預設（仍可輸入 1–100 任意值）。 */
export const COURSE_QUIZ_INVITE_DRAW_OPTIONS = [10, 20, 50] as const;
export type CourseQuizInviteDrawCount = number;

export function isCourseQuizInviteDrawCount(value: number): value is CourseQuizInviteDrawCount {
  return Number.isInteger(value) && value >= 1 && value <= 100;
}

/** 依邀請抽題數決定及格題數：若抽題數等於門檻預設則用門檻及格數；否則按比例推算。 */
export function courseQuizPassCountForDraw(drawCount: number, policyDraw: number, policyPass: number): number {
  if (!Number.isInteger(drawCount) || drawCount < 1) return 1;
  if (!Number.isInteger(policyDraw) || policyDraw < 1 || !Number.isInteger(policyPass) || policyPass < 1) {
    return Math.max(1, Math.ceil(drawCount * 0.8));
  }
  if (drawCount === policyDraw) return Math.max(1, Math.min(drawCount, policyPass));
  return Math.max(1, Math.min(drawCount, Math.round((drawCount * policyPass) / policyDraw)));
}

/** 寄送時若有明示及格題數則採用（不可超過抽題數），否則依門檻推算。 */
export function resolveInvitePassCount(
  drawCount: number,
  policyDraw: number,
  policyPass: number,
  explicitPass?: number | null,
): number {
  if (explicitPass != null && Number.isInteger(explicitPass) && explicitPass >= 1) {
    return Math.max(1, Math.min(drawCount, explicitPass));
  }
  return courseQuizPassCountForDraw(drawCount, policyDraw, policyPass);
}

/**
 * 一般線上課採信任制：已報名即可測驗，不強制觀看進度。
 * 線下課仍須課程結束且非缺席。通過後才把課程分鐘數計入時數證明。
 * 基礎課門檻不走此函式。
 */
export function courseQuizState(input: {
  enrollmentStatus: EnrollmentStatus;
  attendanceStatus: AttendanceStatus;
  delivery?: CourseDeliveryMode;
  watchedSeconds?: number;
  videoDurationSeconds?: number;
  endsAtIso: string;
  nowIso: string;
  quizPassedAt: string | null;
  recognizedMinutes: number;
}): { quizReady: boolean; quizBlockedReason: string; quizPassed: boolean; recognizedMinutes: number } {
  if (input.quizPassedAt) {
    return { quizReady: false, quizBlockedReason: "測驗已通過，時數已計入", quizPassed: true, recognizedMinutes: input.recognizedMinutes };
  }
  if (input.enrollmentStatus !== EnrollmentStatus.CONFIRMED) {
    return { quizReady: false, quizBlockedReason: "請先報名這門課", quizPassed: false, recognizedMinutes: 0 };
  }
  if (input.delivery === "ONLINE") {
    return { quizReady: true, quizBlockedReason: "", quizPassed: false, recognizedMinutes: 0 };
  }
  if (input.attendanceStatus === AttendanceStatus.ABSENT) {
    return { quizReady: false, quizBlockedReason: "缺席不能參加測驗", quizPassed: false, recognizedMinutes: 0 };
  }
  if (Date.parse(input.nowIso) < Date.parse(input.endsAtIso)) {
    return { quizReady: false, quizBlockedReason: "線下課程結束後才能測驗", quizPassed: false, recognizedMinutes: 0 };
  }
  return { quizReady: true, quizBlockedReason: "", quizPassed: false, recognizedMinutes: 0 };
}

export function withdrawState(input: {
  enrollmentStatus: EnrollmentStatus;
  completed: boolean;
  registrationClosesAt: string;
  nowIso: string;
}): { canCancel: boolean; label: string } {
  if (input.completed) return { canCancel: false, label: "已通過不可退選" };
  const decision = canCancelEnrollment(input);
  if (decision.ok) return { canCancel: true, label: "退選" };
  if (input.enrollmentStatus !== EnrollmentStatus.CONFIRMED) return { canCancel: false, label: "已取消" };
  return { canCancel: false, label: "不可退選" };
}

export function studyStatusLabel(completion: CompletionCode): { label: string; tone: "success" | "danger" | "neutral" } {
  if (completion === "COMPLETED") return { label: "通過", tone: "success" };
  if (completion === "CANCELLED") return { label: "已取消", tone: "neutral" };
  if (completion === "NOT_COMPLETED") return { label: "未完成", tone: "danger" };
  return { label: "進行中", tone: "danger" };
}

export function minutesToHourLabel(minutes: number): string {
  const hours = minutes / 60;
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded} 小時`;
}
