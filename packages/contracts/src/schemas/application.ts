import { z } from "zod";
import { categoryDefinitionSchema } from "../domain/category-definition";
import { fieldReviewsSchema } from "../domain/field-reviews";
import {
  applicationActionSchema,
  applicationStatusSchema,
  configurationStatusSchema,
  nullableText,
} from "./common";
import { siteReviewSlots } from "../domain/site-review-schedule";

export const categorySummarySchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  displayOrder: z.number().int(),
  latestVersion: z.object({
    id: z.string().uuid(),
    version: z.number().int(),
    configurationStatus: configurationStatusSchema,
    definition: categoryDefinitionSchema,
  }),
});

export const applicationListItemSchema = z.object({
  id: z.string().uuid(),
  applicationNo: z.string(),
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  /** 業者統編；列表「業者名稱／編號」用。 */
  taxId: z.string().nullable(),
  categoryId: z.string().uuid(),
  categoryCode: z.string(),
  categoryName: z.string(),
  status: applicationStatusSchema,
  assignedToId: z.string().uuid().nullable(),
  assignedToName: z.string().nullable(),
  siteReviewerId: z.string().uuid().nullable(),
  siteReviewerName: z.string().nullable(),
  /** 預約現場複審時間；初審通過時指定，之後可調整。業者端不回傳。 */
  siteReviewScheduledAt: z.string().datetime().nullable(),
  /** 由 certifications 關聯帶出；尚未發證為 null。 */
  certificateNo: z.string().nullable(),
  issuedOnDate: z.string().nullable(),
  validUntilDate: z.string().nullable(),
  templateKey: z.string().nullable(),
  version: z.number().int(),
  submittedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});

export const attachmentSchema = z.object({
  id: z.string().uuid(),
  requirementKey: z.string(),
  fileId: z.string().uuid(),
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  capturedOnSite: z.boolean(),
  createdAt: z.string().datetime(),
});

export const siteCheckSchema = z.object({
  key: z.string().min(1).max(64),
  result: z.enum(["pass", "fail"]),
  /** 業者已簽名表示知悉通過／未通過結果。 */
  acknowledgedAt: z.string().datetime().optional(),
  acknowledgerName: z.string().trim().min(1).max(100).optional(),
  /** 手寫簽名 PNG data URL；現場告知用。 */
  signatureDataUrl: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).max(600_000).optional(),
});

export const siteChecksSchema = z.array(siteCheckSchema).max(80);

export function parseSiteChecks(value: unknown) {
  const parsed = siteChecksSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function siteCheckAcknowledged(check: z.infer<typeof siteCheckSchema> | undefined) {
  return Boolean(check?.acknowledgedAt && check.acknowledgerName?.trim() && check.signatureDataUrl?.startsWith("data:image/png;base64,"));
}

export const applicationContentSchema = z.object({
  organizationName: z.string().nullable(),
  taxId: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  organizationAddress: z.string().nullable(),
  siteName: z.string().nullable(),
  siteAddress: z.string().nullable(),
  applicationDescription: z.string().nullable(),
  declarationAccepted: z.boolean(),
  formData: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
});

export const applicationDetailSchema = applicationListItemSchema.merge(applicationContentSchema).extend({
  categoryFormVersionId: z.string().uuid(),
  formVersion: z.number().int(),
  configurationStatus: configurationStatusSchema,
  definition: categoryDefinitionSchema,
  resumeStatus: applicationStatusSchema.nullable(),
  createdById: z.string().uuid(),
  sourceSystem: z.string().nullable(),
  sourceRecordKey: z.string().nullable(),
  decidedAt: z.string().datetime().nullable(),
  attachments: z.array(attachmentSchema),
  fieldReviews: fieldReviewsSchema,
  siteChecks: siteChecksSchema,
});

export const applicationEventSchema = z.object({
  id: z.string().uuid(),
  action: applicationActionSchema,
  fromStatus: applicationStatusSchema.nullable(),
  toStatus: applicationStatusSchema.nullable(),
  publicComment: z.string().nullable(),
  internalNote: z.string().nullable(),
  actorId: z.string().uuid(),
  actorName: z.string(),
  createdAt: z.string().datetime(),
});

export const submissionSchema = z.object({
  id: z.string().uuid(),
  revision: z.number().int(),
  submittedAt: z.string().datetime(),
  formVersionId: z.string().uuid(),
  payloadSnapshot: z.record(z.string(), z.unknown()),
  attachmentIdsSnapshot: z.array(z.string().uuid()),
});

export const createApplicationSchema = z.object({
  categoryId: z.string().uuid(),
});

export const applicationPatchSchema = z
  .object({
    expectedVersion: z.number().int(),
    categoryId: z.string().uuid().optional(),
    organizationName: nullableText(200).optional(),
    taxId: nullableText(32).optional(),
    contactName: nullableText(100).optional(),
    contactPhone: nullableText(30).optional(),
    contactEmail: nullableText(320).optional(),
    organizationAddress: nullableText(300).optional(),
    siteName: nullableText(200).optional(),
    siteAddress: nullableText(300).optional(),
    applicationDescription: nullableText(4000).optional(),
    declarationAccepted: z.boolean().optional(),
    formData: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  })
  .strict();

export const submitApplicationSchema = z.object({
  expectedVersion: z.number().int(),
  requestId: z.string().uuid(),
});

export const reviewActionSchema = z.object({
  action: z.enum(["START_REVIEW", "PASS_INITIAL", "PASS_SECOND", "APPROVE", "REQUEST_SUPPLEMENT", "REJECT"]),
  expectedVersion: z.number().int(),
  requestId: z.string().uuid(),
  publicComment: z.string().trim().max(2000).optional(),
  internalNote: z.string().trim().max(2000).optional(),
  fieldReviews: fieldReviewsSchema.optional(),
  siteReviewerId: z.string().uuid().optional(),
  /** 初審通過時必填：預約複審日期（YYYY-MM-DD，台北日）。 */
  siteReviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** 初審通過時必填：上午或下午。 */
  siteReviewSlot: z.enum(siteReviewSlots).optional(),
});

export const updateSiteReviewScheduleSchema = z.object({
  expectedVersion: z.number().int(),
  siteReviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  siteReviewSlot: z.enum(siteReviewSlots),
});

export const saveSiteCheckSchema = z.object({
  expectedVersion: z.number().int(),
  requirementKey: z.string().trim().min(1).max(64),
  result: z.enum(["pass", "fail"]),
  acknowledgerName: z.string().trim().min(1).max(100),
  signatureDataUrl: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).max(600_000),
});

export const saveFieldReviewsSchema = z.object({
  expectedVersion: z.number().int(),
  fieldReviews: fieldReviewsSchema,
});

export const assignApplicationSchema = z.object({
  assignedToId: z.string().uuid(),
  expectedVersion: z.number().int(),
  requestId: z.string().uuid(),
});

export const applicationListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: applicationStatusSchema.optional(),
  categoryId: z.string().uuid().optional(),
  assignedToId: z.string().uuid().optional(),
  certification: z.enum(["pending", "issued"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export const certificationSchema = z.object({
  id: z.string().uuid(),
  applicationId: z.string().uuid(),
  applicationNo: z.string(),
  organizationName: z.string(),
  certificateNo: z.string(),
  issuedOnDate: z.string(),
  validUntilDate: z.string(),
  templateKey: z.string().nullable().optional(),
  templateTitle: z.string().nullable().optional(),
  bodyHtml: z.string().nullable().optional(),
  isCurrent: z.boolean(),
  validityLabel: z.string(),
  registeredAt: z.string().datetime(),
  hasDocument: z.boolean().optional(),
});

export const certificationWriteSchema = z.object({
  certificateNo: z.string().trim().min(1).max(64),
  issuedOnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  templateKey: z.string().trim().min(1).max(64).optional(),
});

export const categoryFormViewSchema = z.object({
  categoryId: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  publishedVersion: z.number().int(),
  publishedDefinition: categoryDefinitionSchema,
  draftDefinition: categoryDefinitionSchema.nullable(),
});

export type ApplicationListItem = z.infer<typeof applicationListItemSchema>;
export type ApplicationDetail = z.infer<typeof applicationDetailSchema>;
export type ApplicationPatch = z.infer<typeof applicationPatchSchema>;
export type CategorySummary = z.infer<typeof categorySummarySchema>;
export type CategoryFormView = z.infer<typeof categoryFormViewSchema>;
export type Certification = z.infer<typeof certificationSchema>;
