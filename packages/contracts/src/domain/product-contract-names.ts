/** 產品合約品名：從選方案快照帶到 fill.productNameZh／En 1～7。 */

import { isMeaningfulContractName } from "./meaningful-name";

export type ProductNameItem = { zh?: string | null; en?: string | null };

export type ProductNameFill = {
  productCount1?: boolean;
  productCount2?: boolean;
  productCount3?: boolean;
  productCount4?: boolean;
  productCount5?: boolean;
  productCount6?: boolean;
  productCount7?: boolean;
  productNameZh1?: string;
  productNameEn1?: string;
  productNameZh2?: string;
  productNameEn2?: string;
  productNameZh3?: string;
  productNameEn3?: string;
  productNameZh4?: string;
  productNameEn4?: string;
  productNameZh5?: string;
  productNameEn5?: string;
  productNameZh6?: string;
  productNameEn6?: string;
  productNameZh7?: string;
  productNameEn7?: string;
};

export function productCountFromFill(fill: ProductNameFill | null | undefined): number {
  if (!fill) return 0;
  for (let slot = 7; slot >= 1; slot -= 1) {
    if (fill[`productCount${slot}` as keyof ProductNameFill] === true) return slot;
  }
  return 0;
}

export function productFillFromItems(items: ProductNameItem[] | null | undefined): ProductNameFill {
  const out: ProductNameFill = {};
  const rows = (items ?? []).slice(0, 7);
  rows.forEach((item, index) => {
    const slot = index + 1;
    (out as Record<string, string | boolean>)[`productCount${slot}`] = true;
    const zh = item.zh?.trim() ?? "";
    const en = item.en?.trim() ?? "";
    if (zh) (out as Record<string, string>)[`productNameZh${slot}`] = zh;
    if (en) (out as Record<string, string>)[`productNameEn${slot}`] = en;
  });
  return out;
}

export function mergeProductNamesIntoFill<T extends ProductNameFill>(
  fill: T,
  items: ProductNameItem[] | null | undefined,
): T {
  const fromItems = productFillFromItems(items);
  const next = { ...fill, ...fromItems };
  const count = Math.max(productCountFromFill(fill), productCountFromFill(fromItems), items?.length ?? 0);
  for (let slot = 1; slot <= 7; slot += 1) {
    (next as Record<string, string | boolean | undefined>)[`productCount${slot}`] = slot <= count;
    const zhKey = `productNameZh${slot}` as keyof ProductNameFill;
    const enKey = `productNameEn${slot}` as keyof ProductNameFill;
    const zh = String(fill[zhKey] ?? fromItems[zhKey] ?? "").trim();
    const en = String(fill[enKey] ?? fromItems[enKey] ?? "").trim();
    if (zh) (next as Record<string, string | boolean | undefined>)[zhKey] = zh;
    if (en) (next as Record<string, string | boolean | undefined>)[enKey] = en;
  }
  return next;
}

export function missingProductNameIssues(fill: ProductNameFill | null | undefined, items?: ProductNameItem[] | null): string[] {
  const count = Math.max(productCountFromFill(fill), items?.length ?? 0);
  if (count <= 0) return ["產品合約缺少品項數量"];
  const issues: string[] = [];
  for (let slot = 1; slot <= count; slot += 1) {
    // 合約正文必須自己帶品名；選方案快照有品名不能當成合約已填。
    const zh = String(fill?.[`productNameZh${slot}` as keyof ProductNameFill] ?? "").trim();
    const en = String(fill?.[`productNameEn${slot}` as keyof ProductNameFill] ?? "").trim();
    if (!zh) issues.push(`第 ${slot} 項缺少中文品名`);
    else if (!isMeaningfulContractName(zh)) issues.push(`第 ${slot} 項中文品名不能只填標點`);
    if (!en) issues.push(`第 ${slot} 項缺少英文品名`);
    else if (!isMeaningfulContractName(en)) issues.push(`第 ${slot} 項英文品名不能只填標點`);
  }
  return issues;
}

export function productNamesIncomplete(fill: ProductNameFill | null | undefined, items?: ProductNameItem[] | null) {
  return missingProductNameIssues(fill, items).length > 0;
}
