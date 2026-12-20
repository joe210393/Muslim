import { describe, expect, it } from "vitest";
import { isExpiryDateRenewalDue, refillContractBodyFields } from "./official-contract";
import { computeRenewalDiff, daysUntilDateOnly } from "./renewal-journey";

describe("續約與合約回歸", () => {
  it("非產品類的空白列不構成方案變更", () => {
    expect(computeRenewalDiff({
      priorCardId: "travel", nextCardId: "travel",
      priorDetails: {}, nextDetails: { products: [{ zh: "", en: "" }] },
    })).toEqual([]);
  });

  it("忽略欄位順序但判別品名及項數的變動", () => {
    const product = { en: "Tea", zh: "茶" };
    const compare = (products: typeof product[]) => computeRenewalDiff({
      priorCardId: "prod", nextCardId: "prod",
      priorDetails: { products: [{ zh: "茶", en: "Tea" }] }, nextDetails: { products },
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

  it("舊版快照重複補值只出現一次發出日期", () => {
    const values = { organizationName: "測試", taxId: "00000000", contractNo: "CT-TEST", issuedOn: "2026-12-21" };
    const first = refillContractBodyFields("<p>合約編號：（確認後產生）</p><p>發出日期：</p>", values);
    const second = refillContractBodyFields(first, values);
    expect(second).toContain("CT-TEST");
    expect(second.match(/2026-12-21/g)).toHaveLength(1);
  });
});
