import { describe, expect, it } from "vitest";
import {
  computeRenewalDiff,
  restoreWizardDetailsFromSnapshot,
  contractTemplateCodeForCategory,
  daysUntilDateOnly,
  isExpiryDateRenewalDue,
  productFormNamesFromItems,
  refillContractBodyFields,
  applyContractIssuedOnToBody,
  applyContractRemittanceToBody,
  ensureIssuedContractRemittance,
  applyContractTermDatesToBody,
  basicGateModuleIds,
  contractOfficialBodyIssue,
  contractPrepareRemittanceIssue,
  contractTermDateIssue,
  isContractHtml,
  OFFICIAL_CONTRACT_BODY,
  OFFICIAL_PRODUCT_CONTRACT_BODY,
  OFFICIAL_TRAVEL_CONTRACT_BODY,
  renderContractBody,
  upgradeOfficialContractRemittance,
  defaultContractDateFields,
  isValidDateOnly,
  renewalApplicantCanContinue,
  renewalCaseListedOnReminder,
  resolveContractExpiresOn,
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

  it("已寫入的發出日期可改成新日期，且只留一筆", () => {
    const values = { organizationName: "測試", taxId: "00000000", contractNo: "CT-TEST", issuedOn: "2026-12-21" };
    const filled = refillContractBodyFields("<p>合約編號：CT-TEST</p><p>發出日期：2026-12-21</p><p class=\"contract-parties-date\">中華民國 115 年 12 月 21 日</p>", values);
    const revised = applyContractIssuedOnToBody(filled, "2026-12-20");
    expect(revised).toContain("發出日期：2026-12-20");
    expect(revised).not.toContain("2026-12-21");
    expect(revised).toContain("中華民國 115 年 12 月 20 日");
    expect(revised.match(/2026-12-20/g)).toHaveLength(1);
  });

  it("修改頁預設生效日沿用發出日，到期日為往後一年的前一天", () => {
    expect(defaultContractDateFields({ issuedOn: "2026-12-21" })).toEqual({
      issuedOn: "2026-12-21",
      startsOn: "2026-12-21",
      expiresOn: "2027-12-20",
    });
    expect(contractTermDateIssue({ issuedOn: "2026-12-21", startsOn: "2026-12-20", expiresOn: "2027-12-20", required: true })).toBe("生效日期不可早於發出日期");
  });

  it("合約到期日優先於證書到期日；缺少合約日期才相容讀證書", () => {
    expect(resolveContractExpiresOn({
      signedAt: "2026-01-01T00:00:00.000Z",
      certificateValidUntil: "2027-01-29",
      plannedExpiresOn: "2027-12-20",
    })).toBe("2027-12-20");
    expect(resolveContractExpiresOn({
      signedAt: null,
      certificateValidUntil: null,
      plannedExpiresOn: "2027-12-20",
    })).toBe("2027-12-20");
    expect(resolveContractExpiresOn({
      signedAt: "2026-01-01T00:00:00.000Z",
      certificateValidUntil: "2027-01-29",
    })).toBe("2027-01-29");
  });

  it("依申請類別對到產品、旅行社或場域合約", () => {
    expect(contractTemplateCodeForCategory("CAT_02")).toBe("HALAL_PRODUCT_CONTRACT_V1");
    expect(contractTemplateCodeForCategory("CAT_05")).toBe("HALAL_TRAVEL_CONTRACT_V1");
    expect(contractTemplateCodeForCategory("CAT_01")).toBe("HALAL_SERVICE_V1");
    expect(contractTemplateCodeForCategory("CAT_03")).toBe("HALAL_SERVICE_V1");
    expect(contractTemplateCodeForCategory("CAT_04")).toBe("HALAL_SERVICE_V1");
  });

  it("合約三個日期會寫進有效期間，且拒絕不合法日曆日", () => {
    const body = applyContractTermDatesToBody(
      "<p>發出日期：</p><p>本合約有效期間自中華民國　年　月　日起，至中華民國　年　月　日止。</p>",
      { issuedOn: "2026-12-21", startsOn: "2026-12-21", expiresOn: "2027-02-19" },
    );
    expect(body).toContain("發出日期：2026-12-21");
    expect(body).toContain("本合約有效期間自中華民國 115 年 12 月 21 日起，至中華民國 116 年 2 月 19 日止。");
    expect(body).not.toContain("期間為1年");
    expect(contractTermDateIssue({ issuedOn: "2026-12-21", startsOn: "2026-12-20", expiresOn: "2027-02-19", required: true })).toBe("生效日期不可早於發出日期");
    expect(contractTermDateIssue({ issuedOn: "2026-12-21", startsOn: "2026-12-21", expiresOn: "2026-12-20", required: true })).toBe("到期日期不可早於生效日期");
    expect(isValidDateOnly("2027-02-28")).toBe(true);
    expect(isValidDateOnly("2027-02-29")).toBe(false);
    expect(isValidDateOnly("2028-02-29")).toBe(true);
    expect(isValidDateOnly("2027-02-30")).toBe(false);
    expect(isValidDateOnly("2027-04-31")).toBe(false);
    expect(isValidDateOnly("2027-13-01")).toBe(false);
    expect(isValidDateOnly("2027-00-01")).toBe(false);
  });

  it("未簽署合約可帶入收款快照，不沿用範本寫死帳號", () => {
    const body = applyContractRemittanceToBody(
      "<p>銀行：中國信託羅東分行 822<br>戶名：伊斯蘭商務發展有限公司<br>帳號：164-540260259</p>",
      { bankName: "土地銀行", branchName: "", bankCode: "", accountNo: "123", accountName: "測試戶名" },
    );
    expect(body).toContain("銀行：土地銀行");
    expect(body).toContain("戶名：測試戶名");
    expect(body).toContain("帳號：123");
    expect(body).not.toContain("中國信託羅東分行");
  });

  it("正式範本用收款變數帶入，不靠固定銀行文字取代", () => {
    expect(isContractHtml(OFFICIAL_CONTRACT_BODY)).toBe(true);
    expect(OFFICIAL_CONTRACT_BODY).toContain("{{bankName}}");
    expect(OFFICIAL_PRODUCT_CONTRACT_BODY).toContain("{{accountNo}}");
    expect(OFFICIAL_TRAVEL_CONTRACT_BODY).toContain("{{accountName}}");
    expect(OFFICIAL_CONTRACT_BODY).not.toContain("中國信託羅東分行");
    const remittance = { bankName: "土地銀行", branchName: "", bankCode: "", accountNo: "123", accountName: "測試戶名" };
    const rendered = applyContractRemittanceToBody(
      renderContractBody(OFFICIAL_CONTRACT_BODY, {
        organizationName: "示範單位",
        taxId: "12345678",
        contractNo: "CT-TEST",
        issuedOn: "",
        siteName: "示範場域",
        feeAmount: "1000",
        partyBName: "示範單位",
        partyBAddress: "",
        partyBOwner: "",
        partyBTaxId: "12345678",
      }),
      remittance,
    );
    expect(rendered).toContain("銀行：土地銀行");
    expect(rendered).toContain("戶名：測試戶名");
    expect(rendered).toContain("帳號：123");
    expect(rendered).not.toContain("{{bankName}}");
    expect(rendered.replace(/<[^>]+>/g, "")).not.toMatch(/\bissuedOn\b/);
    expect(rendered).toContain("確認用印日起算一年");
    expect(contractPrepareRemittanceIssue(OFFICIAL_CONTRACT_BODY, remittance)).toBeNull();
    expect(contractOfficialBodyIssue(OFFICIAL_CONTRACT_BODY)).toBeNull();
    expect(contractOfficialBodyIssue(OFFICIAL_TRAVEL_CONTRACT_BODY)).toBeNull();
    expect(contractOfficialBodyIssue(OFFICIAL_PRODUCT_CONTRACT_BODY)).toBeNull();
    expect(contractOfficialBodyIssue("<p>產檔失敗後重試產生空白合約草稿內容。</p>")).toContain("缺少正式條文");
    expect(contractOfficialBodyIssue("<p>銀行：土地銀行<br>戶名：來就補多媒體行銷<br>帳號：000147887856456487</p>")).toContain("缺少正式條文");
    expect(contractOfficialBodyIssue("")).toContain("空白");
  });

  it("管理員改收款欄位名稱後，變數仍可帶入", () => {
    const body = "<p>匯款銀行名稱：{{bankName}}<br>收款帳號：{{accountNo}}<br>收款戶名：{{accountName}}</p>";
    const remittance = { bankName: "土地銀行", branchName: "宜蘭分行", bankCode: "005", accountNo: "123", accountName: "測試戶名" };
    const filled = applyContractRemittanceToBody(body, remittance);
    expect(filled).toContain("匯款銀行名稱：土地銀行");
    expect(filled).toContain("收款帳號：123");
    expect(filled).toContain("收款戶名：測試戶名");
    expect(filled).not.toContain("{{bankName}}");
    expect(contractPrepareRemittanceIssue(body, remittance)).toBeNull();
  });

  it("舊版寫死帳號的範本仍可相容代入", () => {
    const legacy = "<p>銀行：中國信託羅東分行 822<br>戶名：伊斯蘭商務發展有限公司<br>帳號：164-540260259</p>";
    expect(upgradeOfficialContractRemittance(legacy)).toContain("{{bankName}}");
    const filled = applyContractRemittanceToBody(legacy, {
      bankName: "土地銀行",
      branchName: "",
      bankCode: "",
      accountNo: "123",
      accountName: "測試戶名",
    });
    expect(filled).toContain("銀行：土地銀行");
    expect(filled).toContain("帳號：123");
    expect(filled).not.toContain("164-540260259");
  });

  it("舊旅行社空白約沒有收款段時，下載前補上當下收款資料", () => {
    const remittance = { bankName: "土地銀行", branchName: "", bankCode: "", accountNo: "000147887856456487", accountName: "來就補多媒體行銷" };
    const legacyTravel = "<p>二、輔導、驗證、續約費用：</p><p>（一）驗證費用由專案帳戶支付</p><p>（二）合約期間屆滿後，如雙方有意續約者，則另以書面議定之。</p><p>三、有效期限：</p><p>經甲方驗證合格或屆期續約，其合格效力自核發驗證許可證明書時起一年內有效。</p>";
    expect(contractPrepareRemittanceIssue(legacyTravel, remittance)).toContain("尚未帶入完整收款資料");
    const filled = ensureIssuedContractRemittance(legacyTravel, remittance);
    expect(filled).toContain("銀行：土地銀行");
    expect(filled).toContain("戶名：來就補多媒體行銷");
    expect(filled).toContain("帳號：000147887856456487");
    expect(contractPrepareRemittanceIssue(filled, remittance)).toBeNull();
  });

  it("收款資料缺漏或變數無法解析時阻擋正式發約", () => {
    expect(contractPrepareRemittanceIssue(OFFICIAL_CONTRACT_BODY, {
      bankName: "",
      branchName: "",
      bankCode: "",
      accountNo: "",
      accountName: "",
    })).toContain("收款資料尚未設定");
    expect(contractPrepareRemittanceIssue("<p>銀行：{{bankName}}</p>", {
      bankName: "土地銀行",
      branchName: "",
      bankCode: "",
      accountNo: "123",
      accountName: "測試戶名",
    })).toContain("尚未帶入完整收款資料");
    expect(contractPrepareRemittanceIssue("<p>{{unknownRemit}}</p>", {
      bankName: "土地銀行",
      branchName: "",
      bankCode: "",
      accountNo: "123",
      accountName: "測試戶名",
    })).toContain("尚未帶入完整收款資料");
  });

  it("舊旅宿與體驗快照可還原早餐與食用品，相同選項不算異動", () => {
    const hotel = restoreWizardDetailsFromSnapshot({
      wizardCardId: "hotel",
      sizeLabel: "8間以下",
      venueName: "QA197 宜蘭測試旅宿",
      verificationChecks: { lodgingWithoutBreakfast: true, itemGuestRoom: true },
    });
    expect(hotel.size).toBe("8間以下");
    expect(hotel.bf).toBe("不含早餐");
    expect(computeRenewalDiff({
      priorCardId: "hotel",
      nextCardId: "hotel",
      priorDetails: hotel,
      nextDetails: { venue: "QA197 宜蘭測試旅宿", size: "8間以下", bf: "不含早餐" },
    })).toEqual([]);
    const exp = restoreWizardDetailsFromSnapshot({
      wizardCardId: "exp",
      sizeLabel: "含食用品",
      venueName: "體驗場域",
    });
    expect(exp.food).toBe("含食用品");
    expect(computeRenewalDiff({
      priorCardId: "exp",
      nextCardId: "exp",
      priorDetails: exp,
      nextDetails: { venue: "體驗場域", food: "含食用品" },
    })).toEqual([]);
  });

  it("證書展延超出提醒窗後，尚未決定的續約不再列出", () => {
    const pending = {
      daysRemaining: 61,
      intentStatus: "PENDING_REMIND" as const,
      nextRemindOn: null,
      surveyStatus: "NONE" as const,
      resultingPaymentId: null,
      resultingApplicationId: null,
      completedAt: null,
    };
    expect(renewalCaseListedOnReminder(pending, new Date("2026-12-21T00:00:00+08:00"), 60)).toBe(false);
    expect(renewalCaseListedOnReminder({ ...pending, daysRemaining: 60 }, new Date("2026-12-21T00:00:00+08:00"), 60)).toBe(true);
    expect(renewalApplicantCanContinue({ ...pending, daysRemaining: 61, intentStatus: "WILL_RENEW" }, 60)).toBe(false);
  });

  it("沒有必做教材時不把選做影片當成申請門檻", () => {
    expect(basicGateModuleIds([
      { id: "a", isRequired: false, youtubeUrl: "https://youtu.be/x" },
      { id: "b", isRequired: true, youtubeUrl: "https://youtu.be/y" },
    ])).toEqual(["b"]);
    expect(basicGateModuleIds([
      { id: "a", isRequired: false, youtubeUrl: "https://youtu.be/x" },
    ])).toEqual([]);
  });

  it("選方案產品名稱可寫進申請表欄位", () => {
    expect(productFormNamesFromItems(
      [{ zh: "茶葉", en: "Tea" }, { zh: " ", en: "" }],
      ["productNameZh1", "productNameEn1", "productNameZh2", "productNameEn2"],
    )).toEqual({ productNameZh1: "茶葉", productNameEn1: "Tea" });
  });
});
