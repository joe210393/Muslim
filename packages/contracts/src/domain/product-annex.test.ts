import { describe, expect, it } from "vitest";
import { needsProductAnnex, parseProductAnnex, productAnnexFromFormData } from "./product-annex";

describe("產品證書附件", () => {
  it("只取已填寫的產品中英文名稱", () => {
    expect(productAnnexFromFormData({
      productNameZh1: "測試米餅甲",
      productNameEn1: "QA198 Rice A",
      productNameZh2: "測試米餅乙",
      productNameEn2: "QA198 Rice B",
      productNameZh3: "  ",
      productNameEn3: "",
    })).toEqual({
      items: [
        { index: 1, nameZh: "測試米餅甲", nameEn: "QA198 Rice A" },
        { index: 2, nameZh: "測試米餅乙", nameEn: "QA198 Rice B" },
      ],
    });
  });

  it("產品證書才附加清單", () => {
    expect(needsProductAnnex("HALAL_PRODUCT", "CAT_01")).toBe(true);
    expect(needsProductAnnex("HALAL_LODGING", "CAT_02")).toBe(true);
    expect(needsProductAnnex("HALAL_LODGING", "CAT_03")).toBe(false);
  });

  it("保存快照後略過空白列並重編項次", () => {
    expect(parseProductAnnex({
      items: [
        { nameZh: "甲", nameEn: "A" },
        { nameZh: "", nameEn: "" },
        { nameZh: "乙", nameEn: "B" },
      ],
    })).toEqual({
      items: [
        { index: 1, nameZh: "甲", nameEn: "A" },
        { index: 2, nameZh: "乙", nameEn: "B" },
      ],
    });
  });
});
