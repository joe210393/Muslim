import { describe, expect, it } from "vitest";
import { signatureInkMetrics, signatureInkPasses } from "./signature-ink";

describe("簽名筆跡範圍", () => {
  it("空白與單點不算有效簽名", () => {
    expect(signatureInkPasses(0, 0)).toBe(false);
    expect(signatureInkPasses(4, 13)).toBe(false);
    const tap = signatureInkMetrics(8, 8, (x, y) => x >= 3 && x <= 5 && y >= 3 && y <= 5);
    expect(tap.passes).toBe(false);
  });

  it("連續筆畫通過", () => {
    expect(signatureInkPasses(154, 897)).toBe(true);
    const stroke = signatureInkMetrics(40, 20, (x, y) => y === 10 && x >= 4 && x <= 30);
    expect(stroke.span).toBe(27);
    expect(stroke.passes).toBe(true);
  });
});
