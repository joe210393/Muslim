import { isValidDateOnly } from "./certification";

export const siteReviewSlots = ["MORNING", "AFTERNOON"] as const;
export type SiteReviewSlot = (typeof siteReviewSlots)[number];

export const siteReviewSlotLabels: Record<SiteReviewSlot, string> = {
  MORNING: "上午",
  AFTERNOON: "下午",
};

function taipeiParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
  };
}

/** 日期＋上午／下午 → 存庫用 ISO（上午 09:00、下午 14:00 台北時間）。 */
export function siteReviewAtFromDateSlot(date: string, slot: SiteReviewSlot): string {
  if (!isValidDateOnly(date)) throw new Error("複審日期不是有效的日曆日期");
  if (slot !== "MORNING" && slot !== "AFTERNOON") throw new Error("請選擇上午或下午");
  const hour = slot === "MORNING" ? "09" : "14";
  const iso = new Date(`${date}T${hour}:00:00+08:00`).toISOString();
  if (Number.isNaN(Date.parse(iso))) throw new Error("複審時間格式不正確");
  return iso;
}

export function siteReviewDateSlotFromAt(iso: string | null | undefined): { date: string; slot: SiteReviewSlot } | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const { date, hour } = taipeiParts(iso);
  return { date, slot: hour < 12 ? "MORNING" : "AFTERNOON" };
}

export function formatSiteReviewSchedule(iso: string | null | undefined): string {
  const parsed = siteReviewDateSlotFromAt(iso);
  if (!parsed) return "—";
  return `${parsed.date} ${siteReviewSlotLabels[parsed.slot]}`;
}
