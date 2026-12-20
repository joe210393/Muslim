export type ProductAnnexItem = {
  index: number;
  nameZh: string;
  nameEn: string;
};

export type ProductAnnexSnapshot = {
  items: ProductAnnexItem[];
};

const PRODUCT_SLOTS = 7;

function textOf(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** 從申請表取出已填寫的產品中英文名稱，略過空白列。 */
export function productAnnexFromFormData(formData: Record<string, unknown> | null | undefined): ProductAnnexSnapshot {
  const items: ProductAnnexItem[] = [];
  const source = formData ?? {};
  for (let slot = 1; slot <= PRODUCT_SLOTS; slot += 1) {
    const nameZh = textOf(source[`productNameZh${slot}`]);
    const nameEn = textOf(source[`productNameEn${slot}`]);
    if (!nameZh && !nameEn) continue;
    items.push({ index: items.length + 1, nameZh, nameEn });
  }
  return { items };
}

export function needsProductAnnex(templateKey: string | null | undefined, categoryCode?: string | null) {
  return templateKey === "HALAL_PRODUCT" || categoryCode === "CAT_02";
}

export function parseProductAnnex(value: unknown): ProductAnnexSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const itemsRaw = (value as { items?: unknown }).items;
  if (!Array.isArray(itemsRaw)) return null;
  const items: ProductAnnexItem[] = [];
  for (const row of itemsRaw) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const nameZh = textOf((row as { nameZh?: unknown }).nameZh);
    const nameEn = textOf((row as { nameEn?: unknown }).nameEn);
    if (!nameZh && !nameEn) continue;
    items.push({ index: items.length + 1, nameZh, nameEn });
  }
  return { items };
}

export function productAnnexHasItems(annex: ProductAnnexSnapshot | null | undefined) {
  return Boolean(annex?.items.length);
}
