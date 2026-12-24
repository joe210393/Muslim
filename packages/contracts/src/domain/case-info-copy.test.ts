import { describe, expect, it } from "vitest";
import { CERTIFICATE_MAILING_NOTICE, LEARNING_GUIDANCE } from "./portal-progress";
import {
  CASE_INFO_COPY_DEFAULTS,
  renderCaseInfoCopy,
  resolveCaseInfoCopies,
  validateCaseInfoCopyText,
} from "./case-info-copy";

describe("case info copy", () => {
  it("預設沿用現行原文", () => {
    expect(CASE_INFO_COPY_DEFAULTS["draft.notCreated"]).toBe("尚未建立申請");
    expect(CASE_INFO_COPY_DEFAULTS["draft.draftProgress"]).toBe("目前進度：草稿，尚未送件");
    expect(CASE_INFO_COPY_DEFAULTS["learning.guidance"]).toBe(LEARNING_GUIDANCE);
    expect(CASE_INFO_COPY_DEFAULTS["certified.mailed"]).toBe(CERTIFICATE_MAILING_NOTICE);
    expect(CASE_INFO_COPY_DEFAULTS["learning.reportHeading"]).toBe("回報完成");
  });

  it("未設定或損壞覆寫沿用預設", () => {
    expect(resolveCaseInfoCopies(null)["draft.notCreated"]).toBe("尚未建立申請");
    expect(resolveCaseInfoCopies({ "draft.notCreated": "" })["draft.notCreated"]).toBe("尚未建立申請");
    expect(resolveCaseInfoCopies({ "draft.progress": "目前進度：審查中" })["draft.progress"]).toBe("目前進度：{progress}");
  });

  it("只改指定情境，進度變數仍由系統帶入", () => {
    const copies = resolveCaseInfoCopies({ "draft.notCreated": "尚未開立申請" });
    expect(renderCaseInfoCopy(copies, "draft.notCreated")).toBe("尚未開立申請");
    expect(renderCaseInfoCopy(copies, "draft.draftProgress")).toBe("目前進度：草稿，尚未送件");
    expect(renderCaseInfoCopy(copies, "draft.progress", { progress: "已送件" })).toBe("目前進度：已送件");
  });

  it("拒絕漏填或未知變數", () => {
    expect(validateCaseInfoCopyText("draft.progress", "目前進度：已送件")).toMatch(/保留變數/);
    expect(validateCaseInfoCopyText("draft.notCreated", "尚未建立申請 {progress}")).toMatch(/未知變數/);
    expect(validateCaseInfoCopyText("learning.gapPhotos", "宣傳照片已上傳 {uploaded}／4，還差 {missing} 張")).toMatch(/保留變數/);
    expect(validateCaseInfoCopyText("certified.mailed", "請留意查收。")).toBeNull();
  });
});
