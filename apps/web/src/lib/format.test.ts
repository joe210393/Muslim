import { describe, expect, it } from "vitest";
import { formatTaipeiDate } from "./format";

describe("formatTaipeiDate", () => {
  it("純日期原樣顯示", () => {
    expect(formatTaipeiDate("2026-12-21")).toBe("2026-12-21");
  });

  it("台北跨日事件取台北日曆日", () => {
    expect(formatTaipeiDate("2026-12-21T16:00:00.000Z")).toBe("2026-12-22");
    expect(formatTaipeiDate("2026-12-21T16:26:31.000Z")).toBe("2026-12-22");
    expect(formatTaipeiDate("2026-12-21T23:59:00.000Z")).toBe("2026-12-22");
    expect(formatTaipeiDate("2026-12-22T00:00:00.000Z")).toBe("2026-12-22");
  });
});
