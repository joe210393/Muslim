export const OFFICIAL_CONTRACT_TEMPLATE_CODES = [
  "HALAL_SERVICE_V1",
  "HALAL_PRODUCT_CONTRACT_V1",
  "HALAL_TRAVEL_CONTRACT_V1",
] as const;

export type OfficialContractTemplateCode = (typeof OFFICIAL_CONTRACT_TEMPLATE_CODES)[number];

export const OFFICIAL_CONTRACT_TEMPLATE_META: Record<OfficialContractTemplateCode, { title: string; appliesTo: string }> = {
  HALAL_SERVICE_V1: {
    title: "穆斯林友善場域驗證合約書",
    appliesTo: "適用餐廳、廚房、旅宿、環境、體驗及商店",
  },
  HALAL_PRODUCT_CONTRACT_V1: {
    title: "Halal 產品驗證及商標授權使用合約書",
    appliesTo: "適用 Halal 產品驗證",
  },
  HALAL_TRAVEL_CONTRACT_V1: {
    title: "穆斯林友善旅行社驗證合約書",
    appliesTo: "適用旅行社驗證",
  },
};

export function isOfficialContractTemplateCode(code: string | null | undefined): code is OfficialContractTemplateCode {
  return Boolean(code && (OFFICIAL_CONTRACT_TEMPLATE_CODES as readonly string[]).includes(code));
}

/** Halal 產品用產品合約、旅行社用旅行社合約，其餘類別用場域合約。 */
export function contractTemplateCodeForCategory(categoryCode: string | null | undefined): string {
  const raw = (categoryCode ?? "").trim();
  const code = raw.startsWith("CAT_01") ? "CAT_01" : raw;
  if (code === "CAT_02") return "HALAL_PRODUCT_CONTRACT_V1";
  if (code === "CAT_05") return "HALAL_TRAVEL_CONTRACT_V1";
  return "HALAL_SERVICE_V1";
}

/** 前後端同一套：快照類別 → 申請類別 → 方案類別。 */
export function resolveContractCategoryCode(input: {
  snapshotCategoryCode?: string | null;
  applicationCategoryCode?: string | null;
  planCategoryCode?: string | null;
}): string | null {
  for (const value of [input.snapshotCategoryCode, input.applicationCategoryCode, input.planCategoryCode]) {
    const code = value?.trim() ?? "";
    if (code) return code;
  }
  return null;
}

/** 只依案件 ID 或付款 ID 配對，不拿同業者其他未綁定合約。 */
export function matchContractForExactLink<T extends { applicationId?: string | null; paymentId?: string | null }>(
  rows: T[],
  opts: { applicationId: string; paymentId?: string | null },
): T | undefined {
  const byApplication = rows.find((row) => row.applicationId === opts.applicationId);
  if (byApplication) return byApplication;
  if (!opts.paymentId) return undefined;
  return rows.find((row) => row.paymentId === opts.paymentId && (!row.applicationId || row.applicationId === opts.applicationId));
}

/** 把選方案填的產品中英名寫進申請表 productNameZh／En 欄。 */
export function productFormNamesFromItems(
  items: Array<{ zh?: string | null; en?: string | null }> | null | undefined,
  allowed: Iterable<string>,
): Record<string, string> {
  const keys = allowed instanceof Set ? allowed : new Set(allowed);
  const out: Record<string, string> = {};
  (items ?? []).slice(0, 7).forEach((item, index) => {
    const zh = `productNameZh${index + 1}`;
    const en = `productNameEn${index + 1}`;
    const zhValue = item.zh?.trim() ?? "";
    const enValue = item.en?.trim() ?? "";
    if (zhValue && keys.has(zh)) out[zh] = zhValue;
    if (enValue && keys.has(en)) out[en] = enValue;
  });
  return out;
}
