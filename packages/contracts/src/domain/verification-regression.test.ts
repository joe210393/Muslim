import { describe, expect, it } from "vitest";
import {
  computeRenewalDiff,
  contractTemplateCodeForCategory,
  daysUntilDateOnly,
  isExpiryDateRenewalDue,
  productFormNamesFromItems,
  refillContractBodyFields,
} from "../index";

describe("續約與合約回歸", () => {
  it("非產品類的空白列不構成方案變更", () => {
    expect(computeRenewalDiff({
      priorCardId: "travel",
      nextCardId: "travel",
      priorDetails: {},
      nextDetails: { products: [{ zh: "", en: "" }] },
    })).toEqual([]);
  });

  it("忽略欄位順序但判別品名及項數的變動", () => {
    const product = { en: "Tea", zh: "茶" };
    const compare = (products: typeof product[]) => computeRenewalDiff({
      priorCardId: "prod",
      nextCardId: "prod",
      priorDetails: { products: [{ zh: "茶", en: "Tea" }] },
      nextDetails: { products },
    });
    expect(compare([product])).toEqual([]);
    expect(compare([{ ...product, zh: "紅茶" }])[0]?.isPlanChange).toBe(true);
    expect(compare([])[0]?.isPlanChange).toBe(true);
  });

  it("台北時間整天適用同一續約門檻", () => {
    for (const time of ["00:00:00", "23:59:59.999"]) {
      const now = new Date("2026-12-20T" + time + "+08:00");
      for (const [date, days] of [["2026-12-19", -1], ["2026-12-20", 0], ["2027-01-19", 30], ["2027-02-18", 60], ["2027-02-19", 61]] as const) {
        expect(daysUntilDateOnly(date, now)).toBe(days);
        expect(isExpiryDateRenewalDue(date, now, 60)).toBe(days >= 0 && days <= 60);
      }
    }
  });

  it("舊版快照重複補值只出現一次發出日期，並寫入合約編號", () => {
    const values = { organizationName: "測試", taxId: "00000000", contractNo: "CT-TEST", issuedOn: "2026-12-21" };
    const first = refillContractBodyFields("<p>合約編號：（確認後產生）</p><p>發出日期：</p>", values);
    const second = refillContractBodyFields(first, values);
    expect(second).toContain("CT-TEST");
    expect(second).not.toContain("確認後產生");
    expect(second.match(/2026-12-21/g)).toHaveLength(1);
  });

  it("依申請類別對到產品、旅行社或場域合約", () => {
    expect(contractTemplateCodeForCategory("CAT_02")).toBe("HALAL_PRODUCT_CONTRACT_V1");
    expect(contractTemplateCodeForCategory("CAT_05")).toBe("HALAL_TRAVEL_CONTRACT_V1");
    expect(contractTemplateCodeForCategory("CAT_01")).toBe("HALAL_SERVICE_V1");
    expect(contractTemplateCodeForCategory("CAT_03")).toBe("HALAL_SERVICE_V1");
    expect(contractTemplateCodeForCategory("CAT_04")).toBe("HALAL_SERVICE_V1");
  });

  it("選方案產品名稱可寫進申請表欄位", () => {
    expect(productFormNamesFromItems(
      [{ zh: "茶葉", en: "Tea" }, { zh: " ", en: "" }],
      ["productNameZh1", "productNameEn1", "productNameZh2", "productNameEn2"],
    )).toEqual({ productNameZh1: "茶葉", productNameEn1: "Tea" });
  });
});
