import { describe, expect, it } from "vitest";
import { ApplicationAction } from "@mf/db/enums";
import {
  checkFieldReviews,
  isSiteReviewSupplementRound,
  publishedReviewResultComments,
  siteReviewSupplementPublicComment,
  supplementPublicComment,
} from "./field-reviews";

describe("現場複審補件公開意見", () => {
  it("只收給業者的說明與不合格項公開註記，不含內部註記", () => {
    const comment = siteReviewSupplementPublicComment(
      "請補現場照片",
      [
        { key: "environment_01", result: "fail", note: "地面未清潔" },
        { key: "environment_02", result: "pass", note: "內部才看的備註" },
        { key: "environment_03", result: "fail", note: "" },
      ],
      (key) => (key === "environment_01" ? "環境衛生" : key),
    );
    expect(comment).toBe("請補現場照片\n環境衛生：地面未清潔");
    expect(comment).not.toContain("內部");
  });

  it("只有第一輪現場複審走檢查表公開意見，未核補件再次要求補件不算", () => {
    expect(isSiteReviewSupplementRound("SECOND_REVIEW")).toBe(true);
    expect(isSiteReviewSupplementRound("SUPPLEMENT_REVIEW", "SECOND_REVIEW")).toBe(false);
    expect(isSiteReviewSupplementRound("INITIAL_REVIEW")).toBe(false);
    expect(isSiteReviewSupplementRound("SUPPLEMENT_REVIEW", "INITIAL_REVIEW")).toBe(false);
  });

  it("未核補件再次要求補件記錄本輪勾選與公開意見，不沿用上一輪現場註記", () => {
    const targets = [{ key: "itineraryDetail", label: "中英文旅遊行程路線兩條", section: "申請內容" }];
    const reviews = [
      {
        key: "itineraryDetail",
        needsSupplement: true,
        publicComment: "V2第二輪請補列清真午餐。",
        internalNote: "QA42-PRIVATE",
      },
    ];
    const checked = checkFieldReviews(ApplicationAction.REQUEST_SUPPLEMENT, targets, reviews);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.publicComment).toBe("中英文旅遊行程路線兩條：V2第二輪請補列清真午餐。");
    expect(checked.publicComment).not.toContain("QA42-PRIVATE");
    expect(checked.publicComment).not.toContain("V2第一輪");
    expect(supplementPublicComment(targets, reviews)).toBe(checked.publicComment);
  });
});

describe("查核結果公開意見", () => {
  it("只取複審通過、核定與退件的公開文字，不用改期或空白補位", () => {
    expect(publishedReviewResultComments([
      { action: "PASS_INITIAL", publicComment: "初審通過" },
      { action: "SITE_REVIEW_SCHEDULE_UPDATE", publicComment: "預約改為 2026-12-23 18:15" },
      { action: "REQUEST_SUPPLEMENT", publicComment: "請補照片" },
      { action: "PASS_SECOND", publicComment: "   " },
      { action: "APPROVE", publicComment: "V3-2 核定通過，請定期檢查標示。" },
    ])).toEqual([
      { action: "APPROVE", publicComment: "V3-2 核定通過，請定期檢查標示。" },
    ]);
  });
});
