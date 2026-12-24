import { describe, expect, it } from "vitest";
import { ADMIN_WORK_ENTRIES, PORTAL_WORK_ENTRIES, applicantMayAccessVerificationCertificate, contractTermFromConfirmDate } from "./case-workflow";

describe("案件作業入口與合約核定效期", () => {
  it("後台驗證申請入口依會議紀錄排列，且不回到案件總覽", () => {
    expect(ADMIN_WORK_ENTRIES.map((item) => item.label)).toEqual([
      "未核案件",
      "未核付款",
      "未核申請",
      "未核合約",
      "未核補件",
      "未核複審",
      "未核證書",
      "續約提醒",
      "範本管理",
    ]);
    for (const item of ADMIN_WORK_ENTRIES) {
      expect(item.href.startsWith("/admin/cases")).toBe(false);
    }
  });

  it("業者可下載自己已核發的驗證證書", () => {
    expect(PORTAL_WORK_ENTRIES.some((item) => item.href === "/portal/work/certified")).toBe(true);
    expect(PORTAL_WORK_ENTRIES.map((item) => item.label as string).includes("未核簽約")).toBe(false);
    expect(applicantMayAccessVerificationCertificate()).toBe(true);
  });

  it("合約核定日 2026-12-21 起算一年至 2027-12-20", () => {
    expect(contractTermFromConfirmDate("2026-12-21")).toEqual({
      issuedOn: "2026-12-21",
      startsOn: "2026-12-21",
      expiresOn: "2027-12-20",
    });
  });

  it("閏日核定的次年無同日時落到 2/28", () => {
    expect(contractTermFromConfirmDate("2028-02-29")?.expiresOn).toBe("2029-02-27");
  });
});
