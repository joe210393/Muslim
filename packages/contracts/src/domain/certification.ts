const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** 真正的日曆日期：格式正確，且不是 2 月 30 日這類不存在的日子。 */
export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  return addDaysDateOnly(value, 0) === value;
}

export function taipeiDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** 以台北日曆計算日差，今天為 0，昨天為 -1。日期無效時回傳 NaN。 */
export function taipeiDaysUntil(date: string, now = new Date()): number {
  if (!isValidDateOnly(date) || !Number.isFinite(now.getTime())) return Number.NaN;
  return (Date.parse(date) - Date.parse(taipeiDateString(now))) / 86_400_000;
}

/** date-only（YYYY-MM-DD）加減整日；用 UTC 日曆避免時區位移。 */
export function addDaysDateOnly(date: string, days: number): string {
  if (!DATE_ONLY.test(date) || !Number.isInteger(days)) return "";
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const cursor = new Date(Date.UTC(year, month - 1, day + days));
  const y = cursor.getUTCFullYear();
  const m = String(cursor.getUTCMonth() + 1).padStart(2, "0");
  const d = String(cursor.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dayAfterDateOnly(date: string): string {
  return addDaysDateOnly(date, 1);
}

/**
 * 續約接續效期：新證／新約起算日＝舊到期日隔日；到期日沿用「起算往後 N 個月的前一天」。
 * 審查可在舊約到期前完成；未到起算日時 `certificationValidity` 會顯示「尚未生效」。
 */
export function consecutiveValidityFromEnd(
  previousEndsOn: string,
  months: number,
): { issuedOnDate: string; validUntilDate: string } | null {
  if (!DATE_ONLY.test(previousEndsOn) || !Number.isInteger(months) || months < 1) return null;
  const issuedOnDate = dayAfterDateOnly(previousEndsOn);
  const validUntilDate = certificateDefaultUntil(issuedOnDate, months);
  if (!issuedOnDate || !validUntilDate) return null;
  return { issuedOnDate, validUntilDate };
}

/** 新發證書的建議到期日：核發日往後 N 個月的前一天。不改已核發證書。 */
export function certificateDefaultUntil(issuedOnDate: string, months: number): string {
  if (!DATE_ONLY.test(issuedOnDate) || !Number.isInteger(months) || months < 1) return "";
  const year = Number(issuedOnDate.slice(0, 4));
  const month = Number(issuedOnDate.slice(5, 7));
  const day = Number(issuedOnDate.slice(8, 10));
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate();
  cursor.setUTCDate(Math.min(day, last));
  cursor.setUTCDate(cursor.getUTCDate() - 1);
  const y = cursor.getUTCFullYear();
  const m = String(cursor.getUTCMonth() + 1).padStart(2, "0");
  const d = String(cursor.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function validateCertificationDates(
  issuedOnDate: string,
  validUntilDate: string,
  startsOnDate?: string | null,
): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (!isValidDateOnly(issuedOnDate)) issues.push({ path: "issuedOnDate", message: "核發日需為有效的 YYYY-MM-DD" });
  if (!isValidDateOnly(validUntilDate)) issues.push({ path: "validUntilDate", message: "到期日需為有效的 YYYY-MM-DD" });
  const startsOn = typeof startsOnDate === "string" ? startsOnDate.trim() : "";
  if (startsOn && !isValidDateOnly(startsOn)) {
    issues.push({ path: "startsOnDate", message: "生效日需為有效的 YYYY-MM-DD" });
  }
  if (isValidDateOnly(issuedOnDate) && isValidDateOnly(validUntilDate) && issuedOnDate > validUntilDate) {
    issues.push({ path: "validUntilDate", message: "到期日不可早於核發日" });
  }
  if (startsOn && isValidDateOnly(startsOn) && isValidDateOnly(validUntilDate) && startsOn > validUntilDate) {
    issues.push({ path: "validUntilDate", message: "到期日不可早於生效日" });
  }
  return issues;
}

export function certificationValidity(input: {
  issuedOnDate: string;
  validUntilDate: string;
  startsOnDate?: string | null;
  today?: string;
}): { isCurrent: boolean; label: string } {
  const today = input.today ?? taipeiDateString();
  const startsOn = (input.startsOnDate && DATE_ONLY.test(input.startsOnDate) ? input.startsOnDate : input.issuedOnDate);
  if (today < startsOn) return { isCurrent: false, label: "尚未生效" };
  if (today > input.validUntilDate) return { isCurrent: false, label: "已逾效期" };
  return { isCurrent: true, label: "效期內" };
}

/** 續約證書起算須在前案效期之後；通過時回傳 null。 */
export function renewalCertificateStartIssue(issuedOnDate: string, previousEndsOn: string): string | null {
  if (!DATE_ONLY.test(issuedOnDate) || !DATE_ONLY.test(previousEndsOn)) return null;
  if (issuedOnDate <= previousEndsOn) {
    return `續約證書核發日須在前案效期 ${previousEndsOn} 之後`;
  }
  return null;
}
