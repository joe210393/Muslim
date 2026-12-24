import { describe, expect, it } from "vitest";
import { paintProductAnnex, productAnnexWrapsForIssue, type ContractPainter } from "../index";

function recordingPainter() {
  const texts: Array<{ text: string; x: number; y: number; size: number }> = [];
  const rows: Array<{ y: number; height: number }> = [];
  const painter: ContractPainter = {
    fillText(text, x, y, size) {
      texts.push({ text, x, y, size });
    },
    measureText(text, size) {
      return [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? size : size * 0.55), 0);
    },
    strokeRect(_x, y, _width, height) {
      rows.push({ y, height });
    },
    newPage() {},
  };
  return { painter, texts, rows };
}

describe("產品證書附表換行", () => {
  const longName = "QA Rice Cracker F with Roasted Sesame and Natural Sea Salt from Yilan Taiwan";

  it("長英文依字寬換成多行並撐高該列", () => {
    const { painter, texts, rows } = recordingPainter();
    paintProductAnnex(painter, {
      certificateNo: "V3-QA-2026-TEST",
      organizationName: "示範業者 9",
      items: [
        { index: 1, nameZh: "驗收米果甲", nameEn: "QA Rice Cracker A" },
        { index: 5, nameZh: "驗收米果己", nameEn: longName },
      ],
    });
    const english = texts.filter((row) => row.text.includes("QA Rice") || row.text.includes("Yilan") || row.text.includes("Sesame") || row.text.includes("Salt") || row.text.includes("Cracker F") || row.text.includes("Natural"));
    expect(english.map((row) => row.text).join(" ")).toContain("Yilan Taiwan");
    expect(english.length).toBeGreaterThan(2);
    const dataRows = rows.filter((row) => row.height > 52);
    expect(dataRows.length).toBeGreaterThan(0);
    const last = dataRows[dataRows.length - 1]!;
    const next = rows.find((row) => row.y > last.y);
    if (next) expect(next.y).toBeGreaterThanOrEqual(last.y + last.height);
  });

  it("歷史核發日仍走單行舊版面", () => {
    expect(productAnnexWrapsForIssue("2026-12-23")).toBe(false);
    expect(productAnnexWrapsForIssue("2026-12-24")).toBe(true);
    const { painter, texts } = recordingPainter();
    paintProductAnnex(painter, {
      certificateNo: "V3-QA-2026-00009",
      organizationName: "示範業者 9",
      items: [{ index: 5, nameZh: "驗收米果己", nameEn: longName }],
    }, { wrapCells: false });
    expect(texts.some((row) => row.text === longName)).toBe(true);
  });
});
