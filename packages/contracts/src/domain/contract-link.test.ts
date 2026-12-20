import { describe, expect, it } from "vitest";
import {
  isOfficialContractTemplateCode,
  matchContractForExactLink,
  resolveContractCategoryCode,
} from "../index";

describe("合約類別與精確配對", () => {
  it("類別優先用付款快照，缺漏時再用申請與方案", () => {
    expect(resolveContractCategoryCode({
      snapshotCategoryCode: "CAT_02",
      applicationCategoryCode: "CAT_01",
      planCategoryCode: "CAT_05",
    })).toBe("CAT_02");
    expect(resolveContractCategoryCode({
      snapshotCategoryCode: "",
      applicationCategoryCode: "CAT_05",
      planCategoryCode: "CAT_01",
    })).toBe("CAT_05");
    expect(resolveContractCategoryCode({
      snapshotCategoryCode: null,
      applicationCategoryCode: null,
      planCategoryCode: "CAT_02",
    })).toBe("CAT_02");
    expect(resolveContractCategoryCode({
      snapshotCategoryCode: "  ",
      applicationCategoryCode: "",
      planCategoryCode: null,
    })).toBeNull();
  });

  it("只接受三類正式範本代碼", () => {
    expect(isOfficialContractTemplateCode("HALAL_SERVICE_V1")).toBe(true);
    expect(isOfficialContractTemplateCode("HALAL_PRODUCT_CONTRACT_V1")).toBe(true);
    expect(isOfficialContractTemplateCode("HALAL_TRAVEL_CONTRACT_V1")).toBe(true);
    expect(isOfficialContractTemplateCode("TPL_abc123")).toBe(false);
  });

  it("複審寫入日期只配對同一案件或同一付款，不拿同業者其他合約", () => {
    const rows = [
      { id: "other-new", applicationId: null, paymentId: "pay-other" },
      { id: "this-app", applicationId: "app-1", paymentId: "pay-1" },
      { id: "this-pay", applicationId: null, paymentId: "pay-2" },
    ];
    expect(matchContractForExactLink(rows, { applicationId: "app-1", paymentId: "pay-1" })?.id).toBe("this-app");
    expect(matchContractForExactLink(rows, { applicationId: "app-2", paymentId: "pay-2" })?.id).toBe("this-pay");
    expect(matchContractForExactLink(rows, { applicationId: "app-2", paymentId: null })).toBeUndefined();
    expect(matchContractForExactLink(rows, { applicationId: "app-missing" })).toBeUndefined();
    expect(matchContractForExactLink(
      [{ id: "bound-other", applicationId: "app-other", paymentId: "pay-2" }],
      { applicationId: "app-2", paymentId: "pay-2" },
    )).toBeUndefined();
  });
});
