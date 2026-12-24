import { describe, expect, it } from "vitest";
import {
  formatSiteReviewSchedule,
  resolveSiteReviewAt,
  siteReviewAtFromDateSlot,
  siteReviewAtFromDateTime,
  siteReviewDateTimeFromAt,
} from "./site-review-schedule";

describe("複審時間", () => {
  it("日期加時分以台北時間存庫", () => {
    const iso = siteReviewAtFromDateTime("2026-12-24", "10:30");
    expect(iso).toBe("2026-12-24T02:30:00.000Z");
    expect(siteReviewDateTimeFromAt(iso)).toEqual({ date: "2026-12-24", time: "10:30" });
    expect(formatSiteReviewSchedule(iso)).toBe("2026-12-24 10:30");
  });

  it("舊上午下午仍寫 09:00／14:00，畫面維持上午下午", () => {
    const morning = siteReviewAtFromDateSlot("2026-12-24", "MORNING");
    const afternoon = siteReviewAtFromDateSlot("2026-12-24", "AFTERNOON");
    expect(siteReviewDateTimeFromAt(morning)?.time).toBe("09:00");
    expect(siteReviewDateTimeFromAt(afternoon)?.time).toBe("14:00");
    expect(formatSiteReviewSchedule(morning)).toBe("2026-12-24 上午");
    expect(formatSiteReviewSchedule(afternoon)).toBe("2026-12-24 下午");
  });

  it("有時分時不用上午下午；沒有時分才退回舊時段", () => {
    expect(resolveSiteReviewAt("2026-12-24", "09:15")).toBe(siteReviewAtFromDateTime("2026-12-24", "09:15"));
    expect(formatSiteReviewSchedule(resolveSiteReviewAt("2026-12-24", "09:15"))).toBe("2026-12-24 09:15");
    expect(resolveSiteReviewAt("2026-12-24", null, "AFTERNOON")).toBe(siteReviewAtFromDateSlot("2026-12-24", "AFTERNOON"));
    expect(resolveSiteReviewAt("2026-12-24", "10:30:00")).toBe(siteReviewAtFromDateTime("2026-12-24", "10:30"));
  });
});
