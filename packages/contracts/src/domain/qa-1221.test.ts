import { describe, expect, it } from "vitest";
import { evaluateCertificateEligibility } from "./certificate-eligibility";
import { mergeProductNamesIntoFill, missingProductNameIssues, productFillFromItems, type ProductNameFill } from "./product-contract-names";
import { isMeaningfulContractName } from "./meaningful-name";
import { adoptSiteReviewServerItem, applyInspectionDateWrite, applySiteReviewItemWrites, mergeSiteReviewDrafts, overwriteExpectedItemVersion, seenServerItemUnchanged, siteItemEvidenceKey, siteItemIdFromEvidenceKey } from "./site-review-collab";
import { canonicalApplicationContent, certificatePrintFieldIssues, validateSubmit } from "./application-validation";
import { offlineAttendanceGate } from "./training";
import { officialCategoryDefinition } from "../fixtures/categories";

describe("發證資格", () => {
  const orgOk = {
    organizationName: "示範業者",
    contactName: "窗口",
    contactPhone: "0911",
    contactEmail: "a@example.test",
    address: "台北",
    promoIntroZh: "中文簡介",
    promoIntroEn: "English intro",
  };

  it("兩項皆缺不能發證", () => {
    const result = evaluateCertificateEligibility({
      roster: [{ name: "甲", email: "a@example.test" }],
      records: [],
      paymentId: "11111111-1111-4111-8111-111111111111",
      applicationId: "22222222-2222-4222-8222-222222222222",
      organization: { ...orgOk, promoIntroZh: "", promoIntroEn: "" },
      promoPhotoCount: 0,
      hasBusinessRegistration: true,
      hasIndustryLicense: true,
    });
    expect(result.learningComplete).toBe(false);
    expect(result.blockers.length).toBeGreaterThan(0);
  });

  it("同人重考只算一次，跨案紀錄不算", () => {
    const paymentId = "11111111-1111-4111-8111-111111111111";
    const applicationId = "22222222-2222-4222-8222-222222222222";
    const result = evaluateCertificateEligibility({
      roster: [{ name: "甲", email: "a@example.test" }],
      records: [
        { email: "a@example.test", passed: true, paymentId, applicationId },
        { email: "a@example.test", passed: true, paymentId, applicationId },
        { email: "a@example.test", passed: true, paymentId: "33333333-3333-4333-8333-333333333333", applicationId: "44444444-4444-4444-8444-444444444444" },
      ],
      paymentId,
      applicationId,
      organization: orgOk,
      promoPhotoCount: 4,
      hasBusinessRegistration: true,
      hasIndustryLicense: true,
    });
    expect(result.examPassed).toBe(1);
    expect(result.learningComplete).toBe(true);
  });

  it("空名單轉人工核對", () => {
    const result = evaluateCertificateEligibility({
      roster: [],
      records: [],
      organization: orgOk,
      promoPhotoCount: 4,
      hasBusinessRegistration: true,
      hasIndustryLicense: true,
    });
    expect(result.examManualCheck).toBe(true);
    expect(result.learningComplete).toBe(false);
  });
});

describe("產品合約品名", () => {
  it("兩項品名會寫進七列欄位", () => {
    const fill = productFillFromItems([
      { zh: "驗收米餅甲", en: "QA Rice A" },
      { zh: "驗收茶餅乙", en: "QA Tea B" },
    ]);
    expect(fill.productNameZh1).toBe("驗收米餅甲");
    expect(fill.productNameEn2).toBe("QA Tea B");
    expect(missingProductNameIssues(fill)).toEqual([]);
  });

  it("缺英文品名會指出項次", () => {
    const fill = mergeProductNamesIntoFill({ productCount1: true }, [{ zh: "米餅", en: "" }]);
    expect(missingProductNameIssues(fill).some((item) => item.includes("第 1 項缺少英文"))).toBe(true);
  });

  it("合約空白時不能用選方案快照充當已填品名", () => {
    const items = [
      { zh: "驗收米餅甲", en: "QA Rice A" },
      { zh: "驗收茶餅乙", en: "QA Tea B" },
    ];
    const blank: ProductNameFill = { productCount2: true };
    expect(missingProductNameIssues(blank, items).length).toBe(4);
    const filled = mergeProductNamesIntoFill(blank, items);
    expect(filled.productNameZh1).toBe("驗收米餅甲");
    expect(filled.productNameEn2).toBe("QA Tea B");
    expect(missingProductNameIssues(filled, items)).toEqual([]);
  });

  it("純標點品名不能當成已填", () => {
    const fill = productFillFromItems([{ zh: "．", en: "..." }]);
    expect(missingProductNameIssues(fill).some((item) => item.includes("不能只填標點"))).toBe(true);
  });
});

describe("有效名稱", () => {
  it("保留數字空格與連字號，拒絕空白與純標點", () => {
    expect(isMeaningfulContractName("示範餅乾12")).toBe(true);
    expect(isMeaningfulContractName("QA-Rice A")).toBe(true);
    expect(isMeaningfulContractName("")).toBe(false);
    expect(isMeaningfulContractName("．")).toBe(false);
    expect(isMeaningfulContractName("...")).toBe(false);
    expect(isMeaningfulContractName("\u200b")).toBe(false);
  });
});

describe("逐項佐證鍵", () => {
  it("題目鍵可來回轉換", () => {
    expect(siteItemEvidenceKey("hotel_01")).toBe("s:hotel_01");
    expect(siteItemIdFromEvidenceKey("s:hotel_01")).toBe("hotel_01");
  });
});

describe("複審逐項合併", () => {
  const actor = { id: "u1", displayName: "甲" };
  const previous = [
    { key: "environment_01", result: "pass" as const, note: "畫面實填註記", itemVersion: 2 },
    { key: "environment_08", result: "pass" as const, note: "現場核對", itemVersion: 2 },
    { key: "environment_09", result: "pass" as const, note: "現場核對", itemVersion: 2 },
  ];

  it("整表送出時只升高有改的題", () => {
    const saved = applySiteReviewItemWrites(previous, [
      { key: "environment_01", result: "pass", note: "QA甲", expectedItemVersion: 2 },
      { key: "environment_08", result: "pass", note: "現場核對", expectedItemVersion: 2 },
      { key: "environment_09", result: "pass", note: "現場核對", expectedItemVersion: 2 },
    ], actor, "2026-12-21T14:00:00.000Z");
    expect(saved.conflicts).toEqual([]);
    expect(saved.changedKeys).toEqual(["environment_01"]);
    expect(saved.rows.find((row) => row.key === "environment_01")?.itemVersion).toBe(3);
    expect(saved.rows.find((row) => row.key === "environment_08")?.itemVersion).toBe(2);
    expect(saved.rows.find((row) => row.key === "environment_09")?.note).toBe("現場核對");
  });

  it("另一人只改不同題時，過期但未改的題不衝突", () => {
    const afterFirst = applySiteReviewItemWrites(previous, [
      { key: "environment_01", result: "pass", note: "QA甲", expectedItemVersion: 2 },
    ], actor, "2026-12-21T14:00:00.000Z").rows;
    const second = applySiteReviewItemWrites(afterFirst, [
      { key: "environment_01", result: "pass", note: "畫面實填註記", expectedItemVersion: 2 },
      { key: "environment_08", result: "pass", note: "QA乙", expectedItemVersion: 2 },
      { key: "environment_09", result: "pass", note: "現場核對", expectedItemVersion: 2 },
    ], { id: "u2", displayName: "乙" }, "2026-12-21T14:01:00.000Z");
    expect(second.conflicts).toEqual(["environment_01"]);
    expect(second.changedKeys).toEqual(["environment_08"]);
  });

  it("只送本機修改題時，不同題可以同時保存", () => {
    const afterFirst = applySiteReviewItemWrites(previous, [
      { key: "environment_01", result: "pass", note: "QA甲", expectedItemVersion: 2 },
    ], actor, "2026-12-21T14:00:00.000Z").rows;
    const second = applySiteReviewItemWrites(afterFirst, [
      { key: "environment_08", result: "pass", note: "QA乙", expectedItemVersion: 2 },
    ], { id: "u2", displayName: "乙" }, "2026-12-21T14:01:00.000Z");
    expect(second.conflicts).toEqual([]);
    expect(second.rows.find((row) => row.key === "environment_01")?.note).toBe("QA甲");
    expect(second.rows.find((row) => row.key === "environment_08")?.note).toBe("QA乙");
    expect(second.rows.find((row) => row.key === "environment_08")?.itemVersion).toBe(3);
  });

  it("檢查日期沒變不升版", () => {
    const dated = applyInspectionDateWrite(
      [{ key: "_inspection_date", note: "2026-12-23", itemVersion: 2 }],
      "2026-12-23",
      actor,
      "2026-12-21T14:00:00.000Z",
    );
    expect(dated.materialChanged).toBe(false);
    expect(dated.rows[0]?.itemVersion).toBe(2);
  });

  it("重載後以伺服器為底合併本機修改題", () => {
    const merged = mergeSiteReviewDrafts({
      server: {
        environment_01: { result: "pass", note: "QA甲", itemVersion: 3 },
        environment_08: { result: "pass", note: "現場核對", itemVersion: 2 },
      },
      local: {
        environment_01: { result: "pass", note: "畫面實填註記", itemVersion: 2 },
        environment_08: { result: "pass", note: "QA乙", itemVersion: 2 },
      },
      dirtyKeys: ["environment_08"],
      baseline: {
        environment_01: { result: "pass", note: "畫面實填註記", itemVersion: 2 },
        environment_08: { result: "pass", note: "現場核對", itemVersion: 2 },
      },
    });
    expect(merged.conflictKeys).toEqual([]);
    expect(merged.drafts.environment_01).toEqual({ result: "pass", note: "QA甲", itemVersion: 3 });
    expect(merged.drafts.environment_08).toEqual({ result: "pass", note: "QA乙", itemVersion: 2 });
  });

  it("已儲存後空的 dirtyKeys 不可把過期畫面誤判成衝突", () => {
    const merged = mergeSiteReviewDrafts({
      server: {
        environment_01: { result: "pass", note: "QA甲", itemVersion: 7 },
        environment_08: { result: "pass", note: "QA乙", itemVersion: 7 },
      },
      local: {
        environment_01: { result: "pass", note: "畫面實填註記", itemVersion: 6 },
        environment_08: { result: "pass", note: "QA乙", itemVersion: 7 },
      },
      dirtyKeys: [],
      baseline: {
        environment_01: { result: "pass", note: "畫面實填註記", itemVersion: 6 },
        environment_08: { result: "pass", note: "現場核對", itemVersion: 6 },
      },
    });
    expect(merged.conflictKeys).toEqual([]);
    expect(merged.drafts.environment_01?.note).toBe("QA甲");
    expect(merged.drafts.environment_08?.note).toBe("QA乙");
  });

  it("同題衝突後即使基準被換成伺服器，重載仍不可升級本機版本", () => {
    const first = mergeSiteReviewDrafts({
      server: {
        environment_01: { result: "pass", note: "QA同題先存二", itemVersion: 8 },
      },
      local: {
        environment_01: { result: "pass", note: "QA同題後存二", itemVersion: 7 },
      },
      dirtyKeys: ["environment_01"],
      baseline: {
        environment_01: { result: "pass", note: "畫面實填註記", itemVersion: 7 },
      },
    });
    expect(first.conflictKeys).toEqual(["environment_01"]);
    expect(first.drafts.environment_01).toEqual({ result: "pass", note: "QA同題後存二", itemVersion: 7 });

    const reloaded = mergeSiteReviewDrafts({
      server: {
        environment_01: { result: "pass", note: "QA同題先存二", itemVersion: 8 },
      },
      local: first.drafts,
      dirtyKeys: first.dirtyKeys,
      baseline: {
        environment_01: { result: "pass", note: "QA同題先存二", itemVersion: 8 },
      },
    });
    expect(reloaded.conflictKeys).toEqual(["environment_01"]);
    expect(reloaded.drafts.environment_01).toEqual({ result: "pass", note: "QA同題後存二", itemVersion: 7 });
  });

  it("確認覆蓋只能針對比較畫面看過的版本，甲再次儲存後不可寫入", () => {
    const actor = { id: "u1", displayName: "乙" };
    const seenVersion = overwriteExpectedItemVersion(4);
    expect(seenVersion).toBe(4);
    const afterJiaSecondSave = applySiteReviewItemWrites(
      [{ key: "environment_01", result: "pass", note: "QA複驗甲5", itemVersion: 5 }],
      [{ key: "environment_01", result: "pass", note: "QA複驗乙4", expectedItemVersion: seenVersion }],
      actor,
      "2026-12-21T15:00:00.000Z",
    );
    expect(afterJiaSecondSave.conflicts).toEqual(["environment_01"]);
    expect(afterJiaSecondSave.rows[0]?.note).toBe("QA複驗甲5");
    expect(seenServerItemUnchanged(
      { result: "pass", note: "QA複驗甲4", itemVersion: 4 },
      { result: "pass", note: "QA複驗甲5", itemVersion: 5 },
    )).toBe(false);
    const staleLatestWouldOverwrite = applySiteReviewItemWrites(
      [{ key: "environment_01", result: "pass", note: "QA複驗甲5", itemVersion: 5 }],
      [{ key: "environment_01", result: "pass", note: "QA複驗乙4", expectedItemVersion: 5 }],
      actor,
      "2026-12-21T15:00:00.000Z",
    );
    expect(staleLatestWouldOverwrite.conflicts).toEqual([]);
    expect(staleLatestWouldOverwrite.rows[0]?.note).toBe("QA複驗乙4");
  });

  it("採用最新資料只替換目標題，保留另一題剛輸入的內容", () => {
    const adopted = adoptSiteReviewServerItem({
      drafts: {
        travel_02: { result: "pass", note: "QA乙待比較", itemVersion: 1 },
        travel_03: { result: "pass", note: "QA第三題剛輸入的現場紀錄", itemVersion: 0 },
      },
      dirtyKeys: ["travel_02", "travel_03"],
      conflictKeys: ["travel_02"],
      baseline: {
        travel_02: { result: null, note: "", itemVersion: 1 },
        travel_03: { result: null, note: "", itemVersion: 0 },
      },
      seenServer: { travel_02: { result: "pass", note: "QA甲更新配套", itemVersion: 2 } },
      key: "travel_02",
      latest: { result: "pass", note: "QA甲更新配套", itemVersion: 2 },
    });
    expect(adopted.drafts.travel_02?.note).toBe("QA甲更新配套");
    expect(adopted.drafts.travel_03?.note).toBe("QA第三題剛輸入的現場紀錄");
    expect(adopted.dirtyKeys).toEqual(["travel_03"]);
    expect(adopted.conflictKeys).toEqual([]);
  });

  it("逐項簽名綁目前版本，內容異動後舊簽名失效", () => {
    const sig = "data:image/png;base64,aaa";
    const signed = applySiteReviewItemWrites(
      [{ key: "environment_01", result: "pass", note: "現場核對", itemVersion: 2 }],
      [{ key: "environment_01", result: "pass", note: "現場核對", itemSignatureDataUrl: sig, expectedItemVersion: 2 }],
      actor,
      "2026-12-22T09:00:00.000Z",
    );
    const signedRow = signed.rows.find((row) => row.key === "environment_01");
    expect(Boolean(signedRow?.signatureDataUrl && signedRow.acknowledgedAt && signedRow.signedItemVersion === signedRow.itemVersion)).toBe(true);
    expect(signedRow?.signedItemVersion).toBe(2);
    const changed = applySiteReviewItemWrites(
      signed.rows,
      [{ key: "environment_01", result: "fail", note: "現場核對", expectedItemVersion: 2 }],
      { id: "u2", displayName: "乙" },
      "2026-12-22T09:01:00.000Z",
    );
    const changedRow = changed.rows.find((row) => row.key === "environment_01");
    expect(changedRow?.itemVersion).toBe(3);
    expect(changedRow?.signatureDataUrl).toBeUndefined();
    expect(changedRow?.previousSignatures?.length).toBe(1);
    expect(Boolean(changedRow?.signatureDataUrl && changedRow.signedItemVersion === changedRow.itemVersion)).toBe(false);
  });

  it("過期版本不能覆寫同一題簽名", () => {
    const sig = "data:image/png;base64,aaa";
    const stale = applySiteReviewItemWrites(
      [{ key: "environment_01", result: "pass", note: "現場核對", itemVersion: 3, signatureDataUrl: sig, acknowledgedAt: "2026-12-22T09:00:00.000Z", acknowledgerName: "甲", signedItemVersion: 3 }],
      [{ key: "environment_01", result: "pass", note: "現場核對", itemSignatureDataUrl: "data:image/png;base64,bbb", expectedItemVersion: 2 }],
      { id: "u2", displayName: "乙" },
      "2026-12-22T09:03:00.000Z",
    );
    expect(stale.conflicts).toEqual(["environment_01"]);
    expect(stale.rows.find((row) => row.key === "environment_01")?.acknowledgerName).toBe("甲");
  });

  it("只改手寫註記也視為該題實質異動", () => {
    const saved = applySiteReviewItemWrites(
      [{ key: "environment_01", result: "pass", note: "現場核對", itemVersion: 2, signatureDataUrl: "data:image/png;base64,aaa", acknowledgedAt: "2026-12-22T09:00:00.000Z", acknowledgerName: "甲", signedItemVersion: 2 }],
      [{ key: "environment_01", result: "pass", note: "現場核對", noteInkDataUrl: "data:image/png;base64,bbb", expectedItemVersion: 2 }],
      actor,
      "2026-12-22T09:02:00.000Z",
    );
    expect(saved.rows.find((row) => row.key === "environment_01")?.noteInkDataUrl).toBe("data:image/png;base64,bbb");
    expect(saved.rows.find((row) => row.key === "environment_01")?.signatureDataUrl).toBeUndefined();
  });
});

describe("實體出席時點", () => {
  it("開課前不可出席，結束前不認列，結束後可認列", () => {
    expect(offlineAttendanceGate({
      startsAt: "2026-12-24T01:00:00.000Z",
      endsAt: "2026-12-24T04:00:00.000Z",
      nowIso: "2026-12-22T00:44:00.000Z",
    }).canAttend).toBe(false);
    const during = offlineAttendanceGate({
      startsAt: "2026-12-24T01:00:00.000Z",
      endsAt: "2026-12-24T04:00:00.000Z",
      nowIso: "2026-12-24T02:00:00.000Z",
    });
    expect(during.canAttend).toBe(true);
    expect(during.canRecognize).toBe(false);
    expect(offlineAttendanceGate({
      startsAt: "2026-12-24T01:00:00.000Z",
      endsAt: "2026-12-24T04:00:00.000Z",
      nowIso: "2026-12-24T04:00:00.000Z",
    }).canRecognize).toBe(true);
  });
});

describe("證書欄位格式", () => {
  it("描述文字不能當電話或英文名稱", () => {
    const issues = certificatePrintFieldIssues({
      certificateNameEn: "單位名稱（英文）的驗收內容。",
      certificateAddressEn: "單位地址（英文）的驗收內容。",
      certificatePhone: "單位電話的驗收內容。",
    });
    expect(issues.map((item) => item.path)).toEqual([
      "formData.certificateNameEn",
      "formData.certificateAddressEn",
      "formData.certificatePhone",
    ]);
  });

  it("申請內容電話與信箱格式不正確不能送件", () => {
    const definition = officialCategoryDefinition("CAT_06");
    const issues = validateSubmit({
      organizationName: "穆斯林友善旅行社",
      taxId: "12345640",
      contactName: "窗口",
      contactPhone: "0912000040",
      contactEmail: "org40@example.test",
      organizationAddress: "宜蘭",
      businessRegistrationName: "旅行社",
      businessRegistrationAddress: "宜蘭",
      siteName: "QA四十旅行社羅東館",
      siteAddress: "宜蘭",
      applicationDescription: "說明",
      declarationAccepted: true,
      formData: {
        certificateNameEn: "Muslim Friendly Travel",
        certificateAddressEn: "Yilan Taiwan",
        certificatePhone: "單位電話的驗收內容。",
        ownerName: "窗口",
        supervisorName: "主管",
        supervisorTitle: "經理",
        supervisorPhone: "0912000040",
        supervisorEmail: "lead@example.test",
        liaisonName: "窗口",
        liaisonTitle: "專員",
        liaisonPhone: "0912000041",
        liaisonEmail: "desk@example.test",
      },
    }, definition, []);
    expect(issues.some((item) => item.path === "formData.certificatePhone")).toBe(true);
  });

  it("欄位順序不同但內容相同不算內容變更", () => {
    expect(canonicalApplicationContent({
      organizationName: "旅行社",
      formData: { b: "2", a: "1" },
    })).toBe(canonicalApplicationContent({
      organizationName: "旅行社",
      formData: { a: "1", b: "2" },
    }));
  });

  it("廚房食材表欄位順序不同不算內容變更", () => {
    expect(canonicalApplicationContent({
      organizationName: "廚房",
      formData: {
        ingredientDetail: [{ note: "", dishName: "米飯套餐", mealType: "dinner", ingredients: "白米、水" }],
      },
    })).toBe(canonicalApplicationContent({
      organizationName: "廚房",
      formData: {
        ingredientDetail: [{ mealType: "dinner", dishName: "米飯套餐", ingredients: "白米、水", note: "" }],
      },
    }));
  });
});
