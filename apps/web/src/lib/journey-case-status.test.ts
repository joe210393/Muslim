import { describe, expect, it } from "vitest";
import { journeyExpandedCaseStatus } from "./journey-case-status";

describe("journeyExpandedCaseStatus", () => {
  it("複審中沿用未複審，不提早已複審", () => {
    expect(journeyExpandedCaseStatus({ status: "SECOND_REVIEW" }, "已初審（進行現場查核中）")).toBe("未複審");
    expect(journeyExpandedCaseStatus({ status: "FINAL_REVIEW" }, "已初審（進行現場查核中）")).toBe("未複審");
  });

  it("正式核定未回報顯示已複審", () => {
    expect(journeyExpandedCaseStatus({ status: "APPROVED" }, "已通過")).toBe("已複審");
  });

  it("已回報未核發顯示已學習，預填證號不算已核證", () => {
    expect(journeyExpandedCaseStatus({
      status: "APPROVED",
      learningReportedAt: "2026-12-23T01:00:00.000Z",
    }, "已通過")).toBe("已學習");
    expect(journeyExpandedCaseStatus({
      status: "APPROVED",
      learningReportedAt: "2026-12-23T01:00:00.000Z",
      certificateIssued: false,
    }, "已通過")).toBe("已學習");
  });

  it("正式核發才顯示已核證", () => {
    expect(journeyExpandedCaseStatus({
      status: "APPROVED",
      learningReportedAt: "2026-12-23T01:00:00.000Z",
      certificateIssued: true,
    }, "已通過")).toBe("已核證");
  });

  it("續約進行中保留既有字樣", () => {
    expect(journeyExpandedCaseStatus({
      status: "APPROVED",
      certificateIssued: true,
      renewalOutcome: "IN_PROGRESS",
    }, "待續約（續約進行中）")).toBe("待續約（續約進行中）");
  });

  it("補件與未成立沿用既有顯示", () => {
    expect(journeyExpandedCaseStatus({ status: "NEED_SUPPLEMENT" }, "未補件（現場查核退回，請修正後重送）"))
      .toBe("未補件（現場查核退回，請修正後重送）");
    expect(journeyExpandedCaseStatus({ status: "REJECTED" }, "未成立")).toBe("未成立");
  });
});
