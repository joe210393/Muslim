import { OrganizationDocumentKind } from "@mf/db/enums";
import { z } from "zod";
import { baseVerificationCategoryCode } from "../domain/application-category-cards";
import { applicationStatusSchema, nullableText } from "./common";
import { staffFeatureKeySchema } from "./platform";

export { OrganizationDocumentKind };

function enumSchema<T extends Record<string, string>>(source: T) {
  return z.enum(Object.values(source) as [T[keyof T], ...T[keyof T][]]);
}

export const organizationDocumentKindSchema = enumSchema(OrganizationDocumentKind);

/** 註冊必填的單位檔案種類與顯示名稱。 */
export const ORGANIZATION_REQUIRED_DOCUMENT_KINDS = [
  OrganizationDocumentKind.BUSINESS_REGISTRATION,
  OrganizationDocumentKind.INDUSTRY_LICENSE,
] as const;

export const ORGANIZATION_DOCUMENT_KIND_LABELS: Record<OrganizationDocumentKind, string> = {
  BUSINESS_REGISTRATION: "公司營業登記",
  INDUSTRY_LICENSE: "行業許可證",
  OTHER: "其他單位文件",
  PROMO_PHOTO: "單位宣傳照片",
};

/** 穆斯林小組單人基本資料（示範欄位：正式欄名待甲方確認）。 */
export const muslimTeamMemberSchema = z.object({
  name: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(1).max(30),
  email: z.string().trim().email().max(320),
});

/** 儲存／讀取時固定五位；未填齊時姓名等可為空字串（僅讀取）。 */
export const muslimTeamMemberDraftSchema = z.object({
  name: z.string().max(100),
  title: z.string().max(100),
  phone: z.string().max(30),
  email: z.string().max(320),
});

export const muslimTeamSchema = z.array(muslimTeamMemberSchema).length(5);
export const muslimTeamDraftSchema = z.array(muslimTeamMemberDraftSchema).length(5);

export function emptyMuslimTeam(): Array<z.infer<typeof muslimTeamMemberDraftSchema>> {
  return Array.from({ length: 5 }, () => ({ name: "", title: "", phone: "", email: "" }));
}

export function normalizeMuslimTeam(value: unknown): Array<z.infer<typeof muslimTeamMemberDraftSchema>> {
  const fallback = emptyMuslimTeam();
  if (!Array.isArray(value)) return fallback;
  return fallback.map((slot, index) => {
    const row = value[index];
    if (!row || typeof row !== "object") return slot;
    const item = row as Record<string, unknown>;
    return {
      name: typeof item.name === "string" ? item.name.slice(0, 100) : "",
      title: typeof item.title === "string" ? item.title.slice(0, 100) : "",
      phone: typeof item.phone === "string" ? item.phone.slice(0, 30) : "",
      email: typeof item.email === "string" ? item.email.slice(0, 320) : "",
    };
  });
}

const phoneText = z.string().trim().min(1).max(30).regex(/^[0-9+\-()\s]{8,30}$/, "電話格式不正確");
const optionalPhoneText = z.union([z.literal(""), phoneText]);
const emailText = z.string().trim().email().max(320);

/** 單一驗證類別的人員／窗口資料（存 units.category_staff[categoryCode]）。 */
export const categoryStaffProfileSchema = z.object({
  companyScale: z.string().trim().min(1).max(100),
  supervisorName: z.string().trim().min(1).max(100),
  supervisorTitle: z.string().trim().min(1).max(100),
  supervisorPhone: phoneText,
  supervisorEmail: emailText,
  liaisonName: z.string().trim().min(1).max(100),
  liaisonTitle: z.string().trim().min(1).max(100),
  liaisonPhone: phoneText,
  liaisonEmail: emailText,
  managerName: z.string().trim().max(100).optional().default(""),
  managerTitle: z.string().trim().max(100).optional().default(""),
  managerPhone: optionalPhoneText.optional().default(""),
  managerEmail: z.union([z.literal(""), emailText]).optional().default(""),
  chefName: z.string().trim().max(100).optional().default(""),
  chefTitle: z.string().trim().max(100).optional().default(""),
  chefPhone: optionalPhoneText.optional().default(""),
  chefEmail: z.union([z.literal(""), emailText]).optional().default(""),
  roomManagerName: z.string().trim().max(100).optional().default(""),
  roomManagerTitle: z.string().trim().max(100).optional().default(""),
  roomManagerPhone: optionalPhoneText.optional().default(""),
  roomManagerEmail: z.union([z.literal(""), emailText]).optional().default(""),
});

export const categoryStaffMapSchema = z.record(z.string(), categoryStaffProfileSchema);

export function emptyCategoryStaffProfile(): z.infer<typeof categoryStaffProfileSchema> {
  return {
    companyScale: "",
    supervisorName: "",
    supervisorTitle: "",
    supervisorPhone: "",
    supervisorEmail: "",
    liaisonName: "",
    liaisonTitle: "",
    liaisonPhone: "",
    liaisonEmail: "",
    managerName: "",
    managerTitle: "",
    managerPhone: "",
    managerEmail: "",
    chefName: "",
    chefTitle: "",
    chefPhone: "",
    chefEmail: "",
    roomManagerName: "",
    roomManagerTitle: "",
    roomManagerPhone: "",
    roomManagerEmail: "",
  };
}

export function normalizeCategoryStaffMap(value: unknown): Record<string, z.infer<typeof categoryStaffProfileSchema>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, z.infer<typeof categoryStaffProfileSchema>> = {};
  for (const [code, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const str = (key: string, max: number) => (typeof row[key] === "string" ? String(row[key]).slice(0, max) : "");
    out[code] = {
      ...emptyCategoryStaffProfile(),
      companyScale: str("companyScale", 100),
      supervisorName: str("supervisorName", 100),
      supervisorTitle: str("supervisorTitle", 100),
      supervisorPhone: str("supervisorPhone", 30),
      supervisorEmail: str("supervisorEmail", 320),
      liaisonName: str("liaisonName", 100),
      liaisonTitle: str("liaisonTitle", 100),
      liaisonPhone: str("liaisonPhone", 30),
      liaisonEmail: str("liaisonEmail", 320),
      managerName: str("managerName", 100),
      managerTitle: str("managerTitle", 100),
      managerPhone: str("managerPhone", 30),
      managerEmail: str("managerEmail", 320),
      chefName: str("chefName", 100),
      chefTitle: str("chefTitle", 100),
      chefPhone: str("chefPhone", 30),
      chefEmail: str("chefEmail", 320),
      roomManagerName: str("roomManagerName", 100),
      roomManagerTitle: str("roomManagerTitle", 100),
      roomManagerPhone: str("roomManagerPhone", 30),
      roomManagerEmail: str("roomManagerEmail", 320),
    };
  }
  return out;
}

/** 廚房／餐廳類別需餐廳主管與廚師聯絡資料。 */
export function categoryRequiresRestaurantContacts(code: string) {
  return baseVerificationCategoryCode(code) === "CAT_01";
}

/** 旅宿類別需客房主管聯絡資料。 */
export function categoryRequiresLodgingContacts(code: string) {
  return baseVerificationCategoryCode(code) === "CAT_03";
}

function normalizeStaffEmail(value: string | undefined) {
  return (value ?? "").trim().toLowerCase();
}

export function validateCategoryStaffForCode(
  code: string,
  staff: z.infer<typeof categoryStaffProfileSchema>,
  extras?: { requireKitchen?: boolean; requireLodging?: boolean; kitchen?: boolean },
) {
  const issues: Array<{ path: string; message: string }> = [];
  const requireText = (value: string | undefined, path: string, label: string) => {
    if (!value?.trim()) issues.push({ path, message: `請填寫${label}` });
  };
  requireText(staff.companyScale, "companyScale", "員工規模");
  requireText(staff.supervisorName, "supervisorName", "驗證監督主管姓名");
  requireText(staff.supervisorTitle, "supervisorTitle", "驗證監督主管職稱");
  requireText(staff.supervisorPhone, "supervisorPhone", "驗證監督主管電話");
  requireText(staff.supervisorEmail, "supervisorEmail", "驗證監督主管信箱");
  requireText(staff.liaisonName, "liaisonName", "驗證業務窗口姓名");
  requireText(staff.liaisonTitle, "liaisonTitle", "驗證業務窗口職稱");
  requireText(staff.liaisonPhone, "liaisonPhone", "驗證業務窗口電話");
  requireText(staff.liaisonEmail, "liaisonEmail", "驗證業務窗口信箱");
  const needKitchen = extras?.requireKitchen ?? categoryRequiresRestaurantContacts(code);
  const needLodging = extras?.requireLodging ?? categoryRequiresLodgingContacts(code);
  const kitchenTitles = extras?.kitchen ?? code === "CAT_01K";
  const managerLabel = kitchenTitles ? "廚房主管" : "餐廳主管";
  const chefLabel = kitchenTitles ? "廚房廚師" : "餐廳廚師";
  if (needKitchen) {
    requireText(staff.managerName, "managerName", `${managerLabel}姓名`);
    requireText(staff.managerPhone, "managerPhone", `${managerLabel}電話`);
    requireText(staff.managerEmail, "managerEmail", `${managerLabel}信箱`);
    requireText(staff.chefName, "chefName", `${chefLabel}姓名`);
    requireText(staff.chefPhone, "chefPhone", `${chefLabel}電話`);
    requireText(staff.chefEmail, "chefEmail", `${chefLabel}信箱`);
  }
  if (needLodging) {
    requireText(staff.roomManagerName, "roomManagerName", "客房主管姓名");
    requireText(staff.roomManagerPhone, "roomManagerPhone", "客房主管電話");
    requireText(staff.roomManagerEmail, "roomManagerEmail", "客房主管信箱");
  }
  const emailRows: Array<{ path: string; email: string; label: string }> = [
    { path: "supervisorEmail", email: normalizeStaffEmail(staff.supervisorEmail), label: "驗證監督主管" },
    { path: "liaisonEmail", email: normalizeStaffEmail(staff.liaisonEmail), label: "驗證業務窗口" },
  ];
  if (needKitchen) {
    emailRows.push(
      { path: "managerEmail", email: normalizeStaffEmail(staff.managerEmail), label: managerLabel },
      { path: "chefEmail", email: normalizeStaffEmail(staff.chefEmail), label: chefLabel },
    );
  }
  if (needLodging) {
    emailRows.push({ path: "roomManagerEmail", email: normalizeStaffEmail(staff.roomManagerEmail), label: "客房主管" });
  }
  const seen = new Map<string, string>();
  for (const row of emailRows) {
    if (!row.email) continue;
    const prior = seen.get(row.email);
    if (prior) issues.push({ path: row.path, message: `此信箱已用於${prior}，請填寫不同的信箱。` });
    else seen.set(row.email, row.label);
  }
  return issues;
}

/** 把類別人員資料寫進申請 formData（只寫定義有的 key）。 */
export function categoryStaffToFormData(
  staff: z.infer<typeof categoryStaffProfileSchema>,
  allowedKeys: Set<string>,
): Record<string, string> {
  const entries: Array<[string, string]> = [
    ["companyScale", staff.companyScale],
    ["supervisorName", staff.supervisorName],
    ["supervisorTitle", staff.supervisorTitle],
    ["supervisorPhone", staff.supervisorPhone],
    ["supervisorEmail", staff.supervisorEmail],
    ["liaisonName", staff.liaisonName],
    ["liaisonTitle", staff.liaisonTitle],
    ["liaisonPhone", staff.liaisonPhone],
    ["liaisonEmail", staff.liaisonEmail],
    ["managerName", staff.managerName ?? ""],
    ["managerTitle", staff.managerTitle ?? ""],
    ["managerPhone", staff.managerPhone ?? ""],
    ["managerEmail", staff.managerEmail ?? ""],
    ["chefName", staff.chefName ?? ""],
    ["chefTitle", staff.chefTitle ?? ""],
    ["chefPhone", staff.chefPhone ?? ""],
    ["chefEmail", staff.chefEmail ?? ""],
    ["roomManagerName", staff.roomManagerName ?? ""],
    ["roomManagerTitle", staff.roomManagerTitle ?? ""],
    ["roomManagerPhone", staff.roomManagerPhone ?? ""],
    ["roomManagerEmail", staff.roomManagerEmail ?? ""],
  ];
  return Object.fromEntries(entries.filter(([key, value]) => allowedKeys.has(key) && value.trim() !== ""));
}

type OrganizationFormSeed = {
  organizationNameEn?: string | null;
  addressEn?: string | null;
  contactPhone?: string | null;
  contactName?: string | null;
  businessRegistrationName?: string | null;
  businessRegistrationAddress?: string | null;
};

/**
 * 新建／補齊申請 formData：單位英文名址、證書電話、負責人、營業登記名稱／地址。
 * 已有非空值不覆蓋（方便既有草稿補洞）。
 */
export function formDataFromOrganization(
  definition: { fields: Array<{ key: string }> },
  organization: OrganizationFormSeed,
  base: Record<string, string | number | boolean | null | Array<Record<string, string>>> = {},
): Record<string, string | number | boolean | null | Array<Record<string, string>>> {
  const allowed = new Set(definition.fields.map((field) => field.key));
  const next = { ...base };
  const put = (key: string, value: string | null | undefined) => {
    if (!allowed.has(key)) return;
    const trimmed = value?.trim();
    if (!trimmed) return;
    const existing = next[key];
    if (existing != null && String(existing).trim() !== "") return;
    next[key] = trimmed;
  };
  put("certificateNameEn", organization.organizationNameEn);
  put("certificateAddressEn", organization.addressEn);
  put("certificatePhone", organization.contactPhone);
  put("ownerName", organization.contactName);
  put("registeredName", organization.businessRegistrationName);
  put("registeredAddress", organization.businessRegistrationAddress);
  return next;
}

export const organizationSchema = z.object({
  id: z.string().uuid(),
  organizationName: z.string(),
  organizationNameEn: z.string().nullable(),
  taxId: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  address: z.string().nullable(),
  addressEn: z.string().nullable(),
  businessRegistrationName: z.string().nullable(),
  businessRegistrationAddress: z.string().nullable(),
  companyScale: z.string().nullable(),
  muslimTeam: muslimTeamDraftSchema,
  categoryStaff: categoryStaffMapSchema,
  promoIntroZh: z.string().nullable(),
  promoIntroEn: z.string().nullable(),
  updatedAt: z.string().datetime(),
});

export const organizationPatchSchema = z
  .object({
    organizationName: z.string().trim().min(1).max(200).optional(),
    organizationNameEn: nullableText(200).optional(),
    taxId: z.union([z.literal(""), z.string().trim().regex(/^\d{8}$/, "統一編號為 8 碼數字"), z.null()]).optional(),
    contactName: nullableText(100).optional(),
    contactPhone: nullableText(30).optional(),
    contactEmail: z.union([z.string().trim().email().max(320), z.null()]).optional(),
    address: nullableText(300).optional(),
    addressEn: nullableText(300).optional(),
    businessRegistrationName: nullableText(200).optional(),
    businessRegistrationAddress: nullableText(300).optional(),
    companyScale: nullableText(100).optional(),
    muslimTeam: muslimTeamSchema.optional(),
    categoryStaff: categoryStaffMapSchema.optional(),
    promoIntroZh: nullableText(300).optional(),
    promoIntroEn: nullableText(300).optional(),
  })
  .strict();

export const adminUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string(),
  role: z.string(),
  organizationId: z.string().uuid().nullable(),
  organizationName: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});

export const createStaffUserSchema = z.object({
  email: z.string().trim().email().max(320),
  displayName: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(72),
  role: z.enum(["CASE_OFFICER", "ADMIN"]).default("CASE_OFFICER"),
  features: z.array(staffFeatureKeySchema),
});

export const updateStaffUserSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100).optional(),
    role: z.enum(["CASE_OFFICER", "ADMIN"]).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

/** 後台點業者名稱時的查詢：三擇一，業者、帳號或申請案件。 */
export const organizationLookupSchema = z
  .object({
    organizationId: z.string().uuid().optional(),
    userId: z.string().uuid().optional(),
    applicationId: z.string().uuid().optional(),
  })
  .strict()
  .refine((value) => [value.organizationId, value.userId, value.applicationId].filter(Boolean).length === 1, "請指定一個業者、帳號或案件");

export const organizationProfileSchema = z.object({
  organization: organizationSchema.extend({ createdAt: z.string().datetime() }),
  accounts: z.array(z.object({
    id: z.string().uuid(),
    email: z.string(),
    displayName: z.string(),
    isActive: z.boolean(),
    createdAt: z.string().datetime(),
  })),
  applications: z.array(z.object({
    id: z.string().uuid(),
    applicationNo: z.string(),
    categoryName: z.string(),
    status: applicationStatusSchema,
    updatedAt: z.string().datetime(),
  })),
  payments: z.array(z.object({
    id: z.string().uuid(),
    planName: z.string(),
    amount: z.number().int(),
    status: z.enum(["QUOTED", "PENDING", "PAID_PENDING", "RECEIPT_RETURNED", "PAID", "VOID"]),
    createdAt: z.string().datetime(),
  })),
  contracts: z.array(z.object({
    id: z.string().uuid(),
    contractNo: z.string(),
    title: z.string(),
    status: z.enum(["PREPARED", "ISSUED", "PENDING_SEAL", "SIGNED", "RENEWED", "NOT_RENEWED", "VOID"]),
    hasPdf: z.boolean(),
  })),
  /** 驗證證書（依可見案件過濾）。 */
  certifications: z.array(z.object({
    id: z.string().uuid(),
    applicationId: z.string().uuid(),
    applicationNo: z.string(),
    categoryName: z.string(),
    certificateNo: z.string(),
    issuedOnDate: z.string(),
    startsOnDate: z.string().nullable().optional(),
    validUntilDate: z.string(),
  })),
  /** 單位上傳的工商登記／許可證等檔案。 */
  documents: z.array(z.object({
    id: z.string().uuid(),
    fileId: z.string().uuid(),
    label: z.string(),
    kind: organizationDocumentKindSchema,
    originalName: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int().nonnegative(),
    createdAt: z.string().datetime(),
  })),
  /** 承辦只看得到自己可見的案件時為 true，案件清單已經過濾。 */
  applicationsLimited: z.boolean(),
});

/** 單位資料檔案建議名稱。 */
export const ORGANIZATION_DOCUMENT_LABEL_OPTIONS = [
  ORGANIZATION_DOCUMENT_KIND_LABELS.BUSINESS_REGISTRATION,
  ORGANIZATION_DOCUMENT_KIND_LABELS.INDUSTRY_LICENSE,
  "工廠登記證影本",
  ORGANIZATION_DOCUMENT_KIND_LABELS.OTHER,
] as const;

export const organizationDocumentSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  fileId: z.string().uuid(),
  label: z.string(),
  kind: organizationDocumentKindSchema,
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});

export const organizationDocumentLabelSchema = z.string().trim().min(1).max(120);

export function labelForOrganizationDocumentKind(kind: OrganizationDocumentKind): string {
  return ORGANIZATION_DOCUMENT_KIND_LABELS[kind];
}

export function kindFromOrganizationDocumentLabel(label: string): OrganizationDocumentKind {
  const trimmed = label.trim();
  if (trimmed === ORGANIZATION_DOCUMENT_KIND_LABELS.BUSINESS_REGISTRATION || trimmed === "營業／公司設立登記影本") {
    return OrganizationDocumentKind.BUSINESS_REGISTRATION;
  }
  if (trimmed === ORGANIZATION_DOCUMENT_KIND_LABELS.INDUSTRY_LICENSE || trimmed === "行業許可執照影本") {
    return OrganizationDocumentKind.INDUSTRY_LICENSE;
  }
  if (trimmed === ORGANIZATION_DOCUMENT_KIND_LABELS.PROMO_PHOTO || trimmed.startsWith("宣傳照片")) {
    return OrganizationDocumentKind.PROMO_PHOTO;
  }
  return OrganizationDocumentKind.OTHER;
}

export type Organization = z.infer<typeof organizationSchema>;
export type OrganizationPatch = z.infer<typeof organizationPatchSchema>;
export type OrganizationLookup = z.infer<typeof organizationLookupSchema>;
export type OrganizationProfile = z.infer<typeof organizationProfileSchema>;
export type OrganizationDocument = z.infer<typeof organizationDocumentSchema>;
export type CategoryStaffProfile = z.infer<typeof categoryStaffProfileSchema>;
export type CategoryStaffMap = z.infer<typeof categoryStaffMapSchema>;
