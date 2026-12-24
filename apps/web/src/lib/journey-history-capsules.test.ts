import { describe, expect, it } from "vitest";
import { journeyHistoryCapsuleDone, journeyHistoryCapsuleLabels } from "./journey-history-capsules";

describe("journeyHistoryCapsule", () => {
  it("尚未複審就列出八格，只亮前四格", () => {
    expect(journeyHistoryCapsuleLabels()).toEqual([
      "確認中",
      "已付款",
      "已送件",
      "已初審",
      "已複審",
      "已學習",
      "已核證",
      "待續約",
    ]);
    expect(journeyHistoryCapsuleDone({ stageIndex: 3, status: "SECOND_REVIEW" })).toEqual([
      true, true, true, true, false, false, false, false,
    ]);
  });

  it("正式核定未回報只亮到已複審", () => {
    expect(journeyHistoryCapsuleDone({ stageIndex: 4, status: "APPROVED" })).toEqual([
      true, true, true, true, true, false, false, false,
    ]);
  });

  it("已回報未核發亮已學習，不亮已核證", () => {
    expect(journeyHistoryCapsuleDone({
      stageIndex: 4,
      status: "APPROVED",
      learningReportedAt: "2026-12-23T01:00:00.000Z",
      certificateIssued: false,
    })).toEqual([true, true, true, true, true, true, false, false]);
  });

  it("正式核發才亮已核證，續約沿用原第六格", () => {
    expect(journeyHistoryCapsuleDone({
      stageIndex: 4,
      status: "APPROVED",
      learningReportedAt: "2026-12-23T01:00:00.000Z",
      certificateIssued: true,
    })).toEqual([true, true, true, true, true, true, true, false]);
    expect(journeyHistoryCapsuleDone({
      stageIndex: 5,
      status: "APPROVED",
      learningReportedAt: "2026-12-23T01:00:00.000Z",
      certificateIssued: true,
    })[7]).toBe(true);
  });

  it("現場通過但未核定不亮已複審", () => {
    expect(journeyHistoryCapsuleDone({ stageIndex: 3, status: "FINAL_REVIEW" })[4]).toBe(false);
  });
});
