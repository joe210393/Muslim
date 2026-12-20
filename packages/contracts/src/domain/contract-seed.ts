/** Halal 產品用產品合約、旅行社用旅行社合約，其餘類別用場域合約。 */
export function contractTemplateCodeForCategory(categoryCode: string | null | undefined): string {
  if (categoryCode === "CAT_02") return "HALAL_PRODUCT_CONTRACT_V1";
  if (categoryCode === "CAT_05") return "HALAL_TRAVEL_CONTRACT_V1";
  return "HALAL_SERVICE_V1";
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
