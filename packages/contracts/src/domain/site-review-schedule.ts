import { isValidDateOnly } from "./certification";

export const siteReviewSlots = ["MORNING", "AFTERNOON"] as const;
export type SiteReviewSlot = (typeof siteReviewSlots)[number];

export const siteReviewSlotLabels: Record<SiteReviewSlot, string> = {
  MORNING: "上午",
  AFTERNOON: "下午",
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function taipeiParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export function isSiteReviewTime(value: string | null | undefined): value is string {
  return Boolean(value && TIME_RE.test(value));
}

/** 日期＋上午／下午 → 存庫用 ISO（上午 09:00、下午 14:00 台北時間）。舊資料相容。 */
export function siteReviewAtFromDateSlot(date: string, slot: SiteReviewSlot): string {
  if (!isValidDateOnly(date)) throw new Error("複審日期不是有效的日曆日期");
  if (slot !== "MORNING" && slot !== "AFTERNOON") throw new Error("請選擇上午或下午");
  const hour = slot === "MORNING" ? "09" : "14";
  return siteReviewAtFromDateTime(date, `${hour}:00`);
}

/** 日期＋時分 → 存庫用 ISO（台北時間）。 */
export function siteReviewAtFromDateTime(date: string, time: string): string {
  if (!isValidDateOnly(date)) throw new Error("複審日期不是有效的日曆日期");
  if (!isSiteReviewTime(time)) throw new Error("請選擇複審時間");
  const iso = new Date(`${date}T${time}:00+08:00`).toISOString();
  if (Number.isNaN(Date.parse(iso))) throw new Error("複審時間格式不正確");
  return iso;
}

export function normalizeSiteReviewTime(value: string | null | undefined): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const hhmm = raw.length >= 5 ? raw.slice(0, 5) : raw;
  return isSiteReviewTime(hhmm) ? hhmm : null;
}

export function resolveSiteReviewAt(date: string, time?: string | null, slot?: SiteReviewSlot | null): string {
  const normalized = normalizeSiteReviewTime(time);
  if (normalized) return siteReviewAtFromDateTime(date, normalized);
  if (time?.trim()) throw new Error("請選擇複審時間");
  if (slot === "MORNING" || slot === "AFTERNOON") return siteReviewAtFromDateSlot(date, slot);
  throw new Error("請選擇複審時間");
}

export function siteReviewDateSlotFromAt(iso: string | null | undefined): { date: string; slot: SiteReviewSlot } | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const { date, hour } = taipeiParts(iso);
  return { date, slot: hour < 12 ? "MORNING" : "AFTERNOON" };
}

export function siteReviewDateTimeFromAt(iso: string | null | undefined): { date: string; time: string } | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const { date, hour, minute } = taipeiParts(iso);
  return { date, time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` };
}

/** 舊資料只有 09:00／14:00 時仍顯示上午／下午，不捏造其他分鐘。 */
export function formatSiteReviewSchedule(iso: string | null | undefined): string {
  const parsed = siteReviewDateTimeFromAt(iso);
  if (!parsed) return "—";
  if (parsed.time === "09:00") return `${parsed.date} 上午`;
  if (parsed.time === "14:00") return `${parsed.date} 下午`;
  return `${parsed.date} ${parsed.time}`;
}
