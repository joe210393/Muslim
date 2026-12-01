import { z } from "zod";
import { applicationStatusSchema, nullableText } from "./common";
import { paymentStatusSchema } from "./payments";
import { staffFeatureKeySchema } from "./platform";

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

export const organizationSchema = z.object({
  id: z.string().uuid(),
  organizationName: z.string(),
  taxId: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  address: z.string().nullable(),
  muslimTeam: muslimTeamDraftSchema,
  updatedAt: z.string().datetime(),
});

export const organizationPatchSchema = z
  .object({
    organizationName: z.string().trim().min(1).max(200).optional(),
    contactName: nullableText(100).optional(),
    contactPhone: nullableText(30).optional(),
    contactEmail: z.union([z.string().trim().email().max(320), z.null()]).optional(),
    address: nullableText(300).optional(),
    muslimTeam: muslimTeamSchema.optional(),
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
    status: paymentStatusSchema,
    createdAt: z.string().datetime(),
  })),
  contracts: z.array(z.object({
    id: z.string().uuid(),
    contractNo: z.string(),
    title: z.string(),
    status: z.enum(["ISSUED", "SIGNED", "RENEWED", "NOT_RENEWED", "VOID"]),
  })),
  /** 承辦只看得到自己可見的案件時為 true，案件清單已經過濾。 */
  applicationsLimited: z.boolean(),
});

/** 單位資料可選檔案建議名稱（示範；正式清單待確認）。 */
export const ORGANIZATION_DOCUMENT_LABEL_OPTIONS = [
  "營業／公司設立登記影本",
  "工廠登記證影本",
  "行業許可執照影本",
  "其他單位文件",
] as const;

export const organizationDocumentSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  fileId: z.string().uuid(),
  label: z.string(),
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});

export const organizationDocumentLabelSchema = z.string().trim().min(1).max(120);

export type Organization = z.infer<typeof organizationSchema>;
export type OrganizationPatch = z.infer<typeof organizationPatchSchema>;
export type OrganizationLookup = z.infer<typeof organizationLookupSchema>;
export type OrganizationProfile = z.infer<typeof organizationProfileSchema>;
export type OrganizationDocument = z.infer<typeof organizationDocumentSchema>;
