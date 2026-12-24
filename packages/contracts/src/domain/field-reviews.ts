import { z } from "zod";
import { ApplicationAction } from "@mf/db/enums";
import type { CategoryDefinition, CategoryField } from "./category-definition";

export const fieldReviewSchema = z.object({
  key: z.string().trim().min(1).max(80),
  needsSupplement: z.boolean(),
  publicComment: z.string().trim().max(500).default(""),
  internalNote: z.string().trim().max(500).default(""),
});

export type FieldReview = z.infer<typeof fieldReviewSchema>;

/** 業者可見公開意見：排除內部共編提示，保留真正審查內容。 */
export function applicantVisiblePublicComment(comment: string | null | undefined): string {
  return String(comment ?? "")
    .replace(/有複審權限者可共同處理。?/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** 查核結果只取本輪正式公開的複審／核定／退件意見，不用改期、補件、初審或內部註記補位。 */
export function publishedReviewResultComments<T extends { action: string; publicComment?: string | null }>(events: T[]): Array<T & { publicComment: string }> {
  return events.flatMap((event) => {
    if (event.action !== "PASS_SECOND" && event.action !== "APPROVE" && event.action !== "REJECT") return [];
    const publicComment = applicantVisiblePublicComment(event.publicComment);
    return publicComment ? [{ ...event, publicComment }] : [];
  });
}

export const fieldReviewsSchema = z.array(fieldReviewSchema).max(80);

const CONTACT_FIELDS = [
  { key: "organizationName", label: "單位名稱（中文）" },
  { key: "taxId", label: "統一編號" },
  { key: "contactName", label: "負責人" },
  { key: "contactPhone", label: "單位電話" },
  { key: "contactEmail", label: "Email" },
  { key: "organizationAddress", label: "單位地址（中文）" },
  { key: "businessRegistrationName", label: "營業登記名稱" },
  { key: "businessRegistrationAddress", label: "營業登記地址" },
] as const;

const CERTIFICATE_NAME_EN = "certificateNameEn";
const CERTIFICATE_ADDRESS_EN = "certificateAddressEn";

export function splitCertificateFields(fields: CategoryField[]) {
  return {
    nameEn: fields.find((field) => field.key === CERTIFICATE_NAME_EN),
    addressEn: fields.find((field) => field.key === CERTIFICATE_ADDRESS_EN),
    rest: fields.filter((field) => field.key !== CERTIFICATE_NAME_EN && field.key !== CERTIFICATE_ADDRESS_EN),
  };
}

export function attachmentReviewKey(requirementKey: string) {
  return `attachment:${requirementKey}`;
}

export type ReviewTarget = { key: string; label: string; section: string };

/** 申請表已拿掉、但歷史審查紀錄仍可能留下的鍵。審查清單不再列出，送審仍承認。 */
export const HISTORICAL_FIELD_REVIEW_KEYS = ["applicationDescription"] as const;

export function isHistoricalFieldReviewKey(key: string) {
  return (HISTORICAL_FIELD_REVIEW_KEYS as readonly string[]).includes(key);
}

export function reviewTargets(definition: CategoryDefinition): ReviewTarget[] {
  const certificate = splitCertificateFields(definition.fields);
  return [
    { key: "category", label: "申請類別", section: "申請類別" },
    ...CONTACT_FIELDS.map((field) => ({ ...field, section: "業者與聯絡資料" })),
    { key: "siteName", label: "單位名稱（中文）", section: "申請內容" },
    ...(certificate.nameEn ? [{ key: certificate.nameEn.key, label: certificate.nameEn.label, section: "申請內容" }] : []),
    { key: "siteAddress", label: "單位地址（中文）", section: "申請內容" },
    ...(certificate.addressEn ? [{ key: certificate.addressEn.key, label: certificate.addressEn.label, section: "申請內容" }] : []),
    ...certificate.rest.map((field) => ({ key: field.key, label: field.label, section: "申請內容" })),
    ...definition.attachmentRequirements
      .filter((item) => item.group !== "checklist")
      .map((item) => ({ key: attachmentReviewKey(item.key), label: item.label, section: "附件資料" })),
    { key: "declarationAccepted", label: "資料聲明", section: "確認送件" },
  ];
}

export function supplementPublicComment(targets: ReviewTarget[], reviews: FieldReview[]) {
  const labels = new Map(targets.map((item) => [item.key, item.label]));
  return reviews
    .filter((item) => item.needsSupplement && labels.has(item.key))
    .map((item) => `${labels.get(item.key) ?? item.key}：${item.publicComment}`)
    .join("\n")
    .slice(0, 2000);
}

export function checkFieldReviews(
  action: ApplicationAction,
  targets: ReviewTarget[],
  reviews: FieldReview[],
  options?: { siteReviewSupplement?: boolean },
): { ok: true; publicComment: string | null } | { ok: false; message: string } {
  const allowed = new Set(targets.map((item) => item.key));
  if (reviews.some((item) => !allowed.has(item.key) && !isHistoricalFieldReviewKey(item.key))) {
    return { ok: false, message: "有不屬於這份表單的審查項目" };
  }
  if (reviews.some((item) => item.key === "category" && item.needsSupplement)) {
    return { ok: false, message: "申請類別不能要求補件" };
  }
  if (action !== ApplicationAction.REQUEST_SUPPLEMENT) return { ok: true, publicComment: null };
  // 現場複審要求補件走檢查表與「給業者的說明」，不要求申請表勾選補件項目。
  if (options?.siteReviewSupplement) return { ok: true, publicComment: null };
  const picked = reviews.filter((item) => item.needsSupplement && allowed.has(item.key));
  if (picked.length === 0) return { ok: false, message: "請勾選要補件的項目" };
  if (picked.some((item) => !item.publicComment)) return { ok: false, message: "勾選補件的項目都要填公開意見" };
  return { ok: true, publicComment: supplementPublicComment(targets, reviews) };
}

/** 只有第一輪現場複審用檢查表與給業者的說明；未核補件再次要求補件改記本輪欄位審查。 */
export function isSiteReviewSupplementRound(status: string, _resumeStatus?: string | null) {
  return status === "SECOND_REVIEW";
}

/** 本輪現場複審公開補件說明：只收公開文字，不含內部註記。 */
export function siteReviewSupplementPublicComment(
  written: string | null | undefined,
  checks: Array<{ key: string; result?: string | null; note?: string | null }>,
  labelOf: (key: string) => string,
) {
  const lines = [String(written ?? "").trim()].filter(Boolean);
  for (const check of checks) {
    if (check.result !== "fail") continue;
    const note = String(check.note ?? "").trim();
    if (!note) continue;
    lines.push(`${labelOf(check.key)}：${note}`);
  }
  return lines.join("\n").slice(0, 2000);
}
