import { describe, expect, it } from "vitest";
import { caseContractCheckboxGroups, caseContractFillFromPayment, caseContractTemplateCode } from "./case-contract-fill";
import { renderContractBody } from "./official-contract";
import { OFFICIAL_CONTRACT_BODY } from "./official-contract";
import { OFFICIAL_PRODUCT_CONTRACT_BODY } from "./official-product-contract";
import { OFFICIAL_TRAVEL_CONTRACT_BODY } from "./official-travel-contract";
import { contractIssueContentIssue, contractNamedFieldFromBody } from "./contract-content-issue";

describe("case contract fill", () => {
  it("maps travel, product, and other categories to the matching template", () => {
    expect(caseContractTemplateCode("CAT_05")).toBe("HALAL_TRAVEL_CONTRACT_V1");
    expect(caseContractTemplateCode("CAT_02")).toBe("HALAL_PRODUCT_CONTRACT_V1");
    expect(caseContractTemplateCode("CAT_01")).toBe("HALAL_SERVICE_V1");
    expect(caseContractTemplateCode("CAT_01K")).toBe("HALAL_SERVICE_V1");
    expect(caseContractTemplateCode("CAT_03")).toBe("HALAL_SERVICE_V1");
  });

  it("keeps only this category items and fills names from this case", () => {
    const fill = caseContractFillFromPayment({
      amount: 18000,
      snapshot: {
        categoryCode: "CAT_01",
        organizationName: "測試廚房有限公司",
        taxId: "12345678",
        contactName: "王小明",
        address: "宜蘭縣宜蘭市測試路1號",
        venueName: "測試廚房門市",
        verificationChecks: { checkHalalKitchen: true, checkShop: true, productFood: true },
        meals: ["午餐"],
      },
      organization: { organizationName: "測試廚房有限公司", taxId: "12345678", address: "宜蘭縣宜蘭市測試路1號", contactName: "王小明" },
    });
    expect(fill.siteName).toBe("測試廚房門市");
    expect(fill.partyBAddress).toBe("宜蘭縣宜蘭市測試路1號");
    expect(fill.feeAmount).toBe("18000");
    expect(fill.checkHalalKitchen).toBe(true);
    expect(fill.checkMealLunch).toBe(true);
    expect(fill.checkShop).toBeUndefined();
    expect(fill.productFood).toBeUndefined();
    expect(caseContractCheckboxGroups("CAT_01").every((group) => group.categoryCode === "CAT_01")).toBe(true);
  });

  it("renders this case names into official templates rather than demo placeholders", () => {
    const travel = caseContractFillFromPayment({
      amount: 12000,
      snapshot: {
        categoryCode: "CAT_05",
        organizationName: "測試旅行社",
        address: "台北市測試路2號",
        contactName: "林窗口",
        taxId: "87654321",
        venueName: "測試旅行社",
      },
      organization: { organizationName: "測試旅行社" },
    });
    const travelBody = renderContractBody(OFFICIAL_TRAVEL_CONTRACT_BODY, {
      organizationName: "測試旅行社",
      taxId: "87654321",
      contractNo: "CT-2026-00099",
      ...travel,
    });
    expect(travelBody).toContain("測試旅行社");
    expect(travelBody).toContain("12000");
    expect(travelBody).not.toContain("中國信託羅東分行");

    const product = caseContractFillFromPayment({
      amount: 25000,
      snapshot: {
        categoryCode: "CAT_02",
        organizationName: "測試產品廠",
        address: "宜蘭縣測試路3號",
        contactName: "陳廠長",
        taxId: "11223344",
        productItems: [{ zh: "鳳梨酥", en: "Pineapple Cake" }],
        verificationChecks: { productFood: true, productCount1: true },
      },
      organization: { organizationName: "測試產品廠" },
    });
    const productBody = renderContractBody(OFFICIAL_PRODUCT_CONTRACT_BODY, {
      organizationName: "測試產品廠",
      taxId: "11223344",
      contractNo: "CT-2026-00100",
      ...product,
    });
    expect(productBody).toContain("鳳梨酥");
    expect(productBody).toContain("Pineapple Cake");
    expect(productBody).toContain("25000");

    const venueBody = renderContractBody(OFFICIAL_CONTRACT_BODY, {
      organizationName: "測試廚房有限公司",
      taxId: "12345678",
      contractNo: "CT-2026-00101",
      siteName: "測試廚房門市",
      feeAmount: "18000",
      partyBName: "測試廚房有限公司",
      partyBAddress: "宜蘭縣宜蘭市測試路1號",
      issuedOn: "",
    });
    expect(venueBody).toContain("測試廚房門市");
    expect(venueBody).toContain("18000");
  });

  it("正文場域只剩句點時不能確認", () => {
    const body = renderContractBody(OFFICIAL_CONTRACT_BODY, {
      organizationName: "示範業者 70",
      taxId: "88000070",
      contractNo: "CT-2026-00045",
      siteName: "．",
      feeAmount: "10000",
      partyBName: "示範業者 70",
      partyBAddress: "宜蘭",
      issuedOn: "",
    });
    expect(contractNamedFieldFromBody(body)).toBe("．");
    expect(contractIssueContentIssue({
      templateCode: "HALAL_SERVICE_V1",
      bodyHtml: body,
      fill: { siteName: "．" },
    })).toContain("只填標點");
  });

  it("產品正文缺品名時不能確認", () => {
    const fill = { productCount1: true, productNameZh1: "", productNameEn1: "" };
    const body = renderContractBody(OFFICIAL_PRODUCT_CONTRACT_BODY, {
      organizationName: "示範業者 12",
      taxId: "88000012",
      contractNo: "CT-2026-00010",
      siteName: "示範業者 12",
      feeAmount: "15000",
      partyBName: "示範業者 12",
      partyBAddress: "宜蘭",
      issuedOn: "",
      ...fill,
    });
    expect(contractIssueContentIssue({
      templateCode: "HALAL_PRODUCT_CONTRACT_V1",
      bodyHtml: body,
      fill,
      items: [{ zh: "示範餅乾12", en: "Demo Biscuit 12" }],
    })).toContain("品名不完整");
  });
});
