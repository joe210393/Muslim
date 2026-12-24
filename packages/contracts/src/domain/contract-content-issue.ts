import { isMeaningfulContractName } from "./meaningful-name";
import { ensureContractHtml } from "./official-contract";
import {
  missingProductNameIssues,
  productCountFromFill,
  type ProductNameFill,
  type ProductNameItem,
} from "./product-contract-names";

function contractPlainText(bodyHtml: string): string {
  return ensureContractHtml(bodyHtml)
    .replace(/<style[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/&#160;/giu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 從實際合約正文取出場域／旅行社名稱，不以選方案快照代替。 */
export function contractNamedFieldFromBody(bodyHtml: string): string | null {
  const text = contractPlainText(bodyHtml);
  const venue = text.match(/驗證場域名稱：\s*(.+?)(?=\s*（二）|$)/u);
  if (venue?.[1]) return venue[1].trim();
  const travel = text.match(/（一）名稱：\s*(.+?)(?=\s*（二）|$)/u);
  if (travel?.[1]) return travel[1].trim();
  return null;
}

export function contractIssueContentIssue(args: {
  templateCode?: string | null;
  bodyHtml: string;
  fill?: (ProductNameFill & { siteName?: string | null }) | null;
  items?: ProductNameItem[] | null;
}): string | null {
  if (args.templateCode === "HALAL_PRODUCT_CONTRACT_V1") {
    const issues = missingProductNameIssues(args.fill, args.items);
    if (issues.length) return `產品合約品名不完整，不能確認或寄送：${issues.join("；")}`;
    const text = contractPlainText(args.bodyHtml);
    const count = Math.max(productCountFromFill(args.fill), args.items?.length ?? 0);
    for (let slot = 1; slot <= count; slot += 1) {
      const zh = String(args.fill?.[`productNameZh${slot}` as keyof ProductNameFill] ?? "").trim();
      const en = String(args.fill?.[`productNameEn${slot}` as keyof ProductNameFill] ?? "").trim();
      if (zh && !text.includes(zh)) return `產品合約正文缺少第 ${slot} 項中文品名，不能確認或寄送。`;
      if (en && !text.includes(en)) return `產品合約正文缺少第 ${slot} 項英文品名，不能確認或寄送。`;
    }
    return null;
  }
  const bodyName = contractNamedFieldFromBody(args.bodyHtml);
  const fillName = args.fill?.siteName ?? "";
  if (bodyName !== null && !isMeaningfulContractName(bodyName)) {
    return "驗證場域名稱不能空白或只填標點，不能確認或寄送。";
  }
  if (!isMeaningfulContractName(bodyName || fillName)) {
    return "驗證場域名稱不能空白或只填標點，不能確認或寄送。";
  }
  if (fillName && !isMeaningfulContractName(fillName)) {
    return "驗證場域名稱不能空白或只填標點，不能確認或寄送。";
  }
  return null;
}
