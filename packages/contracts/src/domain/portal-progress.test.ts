import { describe, expect, it } from "vitest";
import { applicantCaseProgressLabel, CERTIFICATE_MAILING_NOTICE } from "./portal-progress";
import { learningReportGapLines } from "./learning-report-gaps";

describe("applicantCaseProgressLabel", () => {
  it("複審中顯示未複審", () => {
    expect(applicantCaseProgressLabel({ status: "SECOND_REVIEW" })).toBe("未複審");
    expect(applicantCaseProgressLabel({ status: "FINAL_REVIEW" })).toBe("未複審");
  });

  it("正式通過尚未回報顯示已複審", () => {
    expect(applicantCaseProgressLabel({ status: "APPROVED" })).toBe("已複審");
  });

  it("回報後尚未核發顯示已學習", () => {
    expect(applicantCaseProgressLabel({ status: "APPROVED", learningReportedAt: "2026-12-23T01:00:00.000Z" })).toBe("已學習");
  });

  it("核發後顯示已核證", () => {
    expect(applicantCaseProgressLabel({ status: "APPROVED", learningReportedAt: "2026-12-23T01:00:00.000Z", certificateIssued: true })).toBe("已核證");
  });
});

describe("learningReportGapLines", () => {
  const roster = [
    { id: "1", nameZh: "主管甲", email: "a@example.test", roleKey: "supervisor", required: true },
    { id: "2", nameZh: "窗口乙", email: "b@example.test", roleKey: "liaison", required: true },
    { id: "3", nameZh: "主管丙", email: "c@example.test", roleKey: "kitchenManager", required: true },
    { id: "4", nameZh: "廚師32", email: "d@example.test", roleKey: "chef", required: true },
  ];

  it("讀取失敗不寫成缺照片", () => {
    expect(learningReportGapLines({ loadFailed: true, promoPhotoCount: 0 })).toEqual(["無法讀取本案回報條件，請稍後再試"]);
  });

  it("3／4 未通過列出補考", () => {
    const lines = learningReportGapLines({
      roster,
      cardId: "halal-rest",
      examRequired: 4,
      invites: [
        { rosterMemberId: "1", passed: true, submittedAt: "2026-12-23T01:00:00.000Z" },
        { rosterMemberId: "2", passed: true, submittedAt: "2026-12-23T01:00:00.000Z" },
        { rosterMemberId: "3", passed: true, submittedAt: "2026-12-23T01:00:00.000Z" },
        { rosterMemberId: "4", passed: false, submittedAt: "2026-12-23T01:00:00.000Z" },
      ],
      promoPhotoCount: 4,
      promoIntroZh: "中文簡介",
      promoIntroEn: "English intro",
    });
    expect(lines[0]).toContain("必考已通過 3／4");
    expect(lines[0]).toContain("餐廳廚師 廚師32 未通過");
  });

  it("宣傳缺項各一行", () => {
    const lines = learningReportGapLines({
      roster: roster.slice(0, 2),
      invites: [
        { rosterMemberId: "1", passed: true, submittedAt: "2026-12-23T01:00:00.000Z" },
        { rosterMemberId: "2", passed: true, submittedAt: "2026-12-23T01:00:00.000Z" },
      ],
      promoPhotoCount: 1,
      promoIntroZh: "",
      promoIntroEn: "  ",
    });
    expect(lines).toEqual([
      "宣傳照片已上傳 1／4，還差 3 張",
      "尚未填寫中文簡介",
      "尚未填寫英文簡介",
    ]);
  });

  it("寄送通知原文固定", () => {
    expect(CERTIFICATE_MAILING_NOTICE).toBe("本案已核發驗證證書，近期將寄送至貴單位地址，請留意查收。");
  });
});
