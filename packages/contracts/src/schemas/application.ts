import { z } from "zod";
import { isValidDateOnly } from "../domain/certification";
import { categoryDefinitionSchema } from "../domain/category-definition";
import { renewalOutcomeSchema } from "../domain/renewal-journey";
import { fieldReviewsSchema } from "../domain/field-reviews";
import {
  applicationActionSchema,
  applicationStatusSchema,
  configurationStatusSchema,
  nullableText,
} from "./common";
import { categoryStaffProfileSchema } from "./organization";
import { siteReviewSlots } from "../domain/site-review-schedule";

export const categorySummarySchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  displayOrder: z.number().int(),
  /** 選方案類別卡；申請表分類以此為準（Halal廚房／Halal餐廳分開）。 */
  wizardCardId: z.string().nullable().optional(),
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
  /** 選方案卡；列表／分類顯示用。舊案可能為 null。 */
  wizardCardId: z.string().nullable().optional(),
  status: applicationStatusSchema,
  /** 補件時寫入原審查階段；列表用來區分初審／複審退回補件。 */
  resumeStatus: applicationStatusSchema.nullable(),
  assignedToId: z.string().uuid().nullable(),
  assignedToName: z.string().nullable(),
  siteReviewerId: z.string().uuid().nullable(),
  siteReviewerName: z.string().nullable(),
  /** 預約現場複審時間；初審通過時指定，之後可調整。業者亦可見自己的預約。 */
  siteReviewScheduledAt: z.string().datetime().nullable(),
  /** 由 certifications 關聯帶出；尚未發證為 null。業者端不回傳證號。 */
  certificateNo: z.string().nullable(),
  /** 是否已核發驗證證書。業者端可知道已發證與效期，但不回傳證號。 */
  certificateIssued: z.boolean().optional(),
  issuedOnDate: z.string().nullable(),
  /** 證書生效日；舊資料可能等於核發日。 */
  startsOnDate: z.string().nullable().optional(),
  validUntilDate: z.string().nullable(),
  /** 本案正式核准時間。沒有 APPROVE 紀錄時為 null，不以生效日或更新日代填。 */
  officialPassedAt: z.string().datetime().nullable().optional(),
  templateKey: z.string().nullable(),
  /** 對應合約；尚未確認內容或已收回為 null。業者看不到 PREPARED。 */
  contractId: z.string().uuid().nullable().optional(),
  contractNo: z.string().nullable().optional(),
  contractStatus: z.enum(["PREPARED", "ISSUED", "PENDING_SEAL", "SIGNED", "RENEWED", "NOT_RENEWED", "VOID"]).nullable().optional(),
  contractIssuedOn: z.string().nullable().optional(),
  contractStartsOn: z.string().nullable().optional(),
  contractExpiresOn: z.string().nullable().optional(),
  contractContentRevision: z.number().int().nullable().optional(),
  /** 已簽署合約與已核發證書效期不一致時為 true；不自動覆寫歷史文件。 */
  termMismatch: z.boolean().optional(),
  version: z.number().int(),
  submittedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  /** 匯入／續約來源；列表需帶出以便 desk 排除續約 DRAFT 佔名額。 */
  sourceSystem: z.string().nullable(),
  /** 續約前案件；一般新案為 null。 */
  priorApplicationId: z.string().uuid().nullable(),
  priorApplicationNo: z.string().nullable(),
  /** 這張舊案已開出的續約案件；尚未開案為 null。 */
  successorApplicationId: z.string().uuid().nullable(),
  successorApplicationNo: z.string().nullable(),
  /** 已送出續約方案、已開後續案或續約完成後，舊案不再列入續約提醒。問卷送出後仍可繼續選方案。 */
  renewalClosed: z.boolean(),
  /** 舊案續約結果；完成後驗證歷程在待續約後顯示已完成續約或未完成續約。 */
  renewalOutcome: renewalOutcomeSchema,
  /** 11 正式通過後，考試與單位資料是否都已完成。未完成留在未學習。 */
  learningComplete: z.boolean().optional(),
  /** 業者回報完成時間。未回報前即使資料齊全仍留在未學習。 */
  learningReportedAt: z.string().datetime().nullable().optional(),
  /** 回報、考試、單位資料、核定與簽約都齊，才可核發。 */
  certificateEligible: z.boolean().optional(),
  /** 發證或缺項說明，前後台共用。 */
  learningBlockers: z.array(z.string()).optional(),
  examRequired: z.number().int().optional(),
  examPassed: z.number().int().optional(),
  examPassedNames: z.array(z.string()).optional(),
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

const siteCheckSignatureRegex = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
/** 平板高 DPI 簽名可能偏大；超過時讀取仍保留通過／未通過，只丟掉壞圖。 */
const siteCheckSignatureMaxChars = 1_200_000;

export const siteCheckSchema = z.object({
  key: z.string().min(1).max(64),
  /** 舊附件檢查必填；新複審表草稿可先空白。 */
  result: z.enum(["pass", "fail"]).nullable().optional(),
  /** 複審檢查表註記，或檢查日期等表頭資料。 */
  note: z.string().max(1000).optional(),
  /** 業者已簽名表示知悉通過／未通過結果。 */
  acknowledgedAt: z.string().datetime().optional(),
  acknowledgerName: z.string().trim().min(1).max(100).optional(),
  /** 手寫簽名 PNG data URL；現場告知用。 */
  signatureDataUrl: z.string().regex(siteCheckSignatureRegex).max(siteCheckSignatureMaxChars).optional(),
  /** 逐項手寫註記 PNG data URL；可與打字註記同時存在。 */
  noteInkDataUrl: z.string().regex(siteCheckSignatureRegex).max(siteCheckSignatureMaxChars).optional(),
  /** 逐項簽名所綁定的該項內容版本。 */
  signedItemVersion: z.number().int().nonnegative().optional(),
  /** 逐項儲存版本；同項目衝突時比對。 */
  itemVersion: z.number().int().nonnegative().optional(),
  updatedAt: z.string().datetime().optional(),
  updatedById: z.string().uuid().optional(),
  updatedByName: z.string().trim().max(100).optional(),
  previousSignatures: z.array(z.object({
    acknowledgerName: z.string().trim().max(100).optional(),
    signatureDataUrl: z.string().max(siteCheckSignatureMaxChars).optional(),
    acknowledgedAt: z.string().datetime().optional(),
    invalidatedAt: z.string().datetime(),
  })).max(20).optional(),
});

export const siteChecksSchema = z.array(siteCheckSchema).max(80);

export function parseSiteChecks(value: unknown) {
  if (!Array.isArray(value)) return [];
  const rows: z.infer<typeof siteCheckSchema>[] = [];
  for (const item of value) {
    const full = siteCheckSchema.safeParse(item);
    if (full.success) {
      rows.push(full.data);
      continue;
    }
    // 單筆簽名壞掉時不可整包清空，否則複審結果會「消失」或看起來像被蓋掉。
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.key !== "string") continue;
    if (row.result != null && row.result !== "pass" && row.result !== "fail") continue;
    const soft = siteCheckSchema.safeParse({
      key: row.key,
      result: row.result === "pass" || row.result === "fail" ? row.result : null,
      note: typeof row.note === "string" ? row.note : undefined,
      noteInkDataUrl: typeof row.noteInkDataUrl === "string" ? row.noteInkDataUrl : undefined,
      acknowledgerName: typeof row.acknowledgerName === "string" ? row.acknowledgerName : undefined,
      acknowledgedAt: typeof row.acknowledgedAt === "string" ? row.acknowledgedAt : undefined,
      signedItemVersion: typeof row.signedItemVersion === "number" ? row.signedItemVersion : undefined,
    });
    if (soft.success) rows.push(soft.data);
  }
  return rows.slice(0, 80);
}

export function siteCheckAcknowledged(check: z.infer<typeof siteCheckSchema> | undefined) {
  return Boolean(check?.acknowledgedAt && check.acknowledgerName?.trim() && check.signatureDataUrl?.startsWith("data:image/png;base64,"));
}

/** 逐項簽名須已留下簽名圖，且綁定目前該項內容版本。空白、已清除或過期簽名不算。單點誤觸由存檔與複審通過時另檢筆跡範圍。 */
export function siteCheckItemSigned(check: z.infer<typeof siteCheckSchema> | undefined) {
  return siteCheckAcknowledged(check) && check?.signedItemVersion === (check?.itemVersion ?? 0);
}

export const applicationContentSchema = z.object({
  organizationName: z.string().nullable(),
  taxId: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  organizationAddress: z.string().nullable(),
  businessRegistrationName: z.string().nullable(),
  businessRegistrationAddress: z.string().nullable(),
  siteName: z.string().nullable(),
  siteAddress: z.string().nullable(),
  applicationDescription: z.string().nullable(),
  declarationAccepted: z.boolean(),
  /** 值可為純量，或表格列陣列（inputType=table）。 */
  formData: z.record(
    z.string(),
    z.union([
      z.string(),
      z.number(),
      z.boolean(),
      z.null(),
      z.array(z.record(z.string(), z.string())),
    ]),
  ),
});

export const applicationDetailSchema = applicationListItemSchema.merge(applicationContentSchema).extend({
  categoryFormVersionId: z.string().uuid(),
  formVersion: z.number().int(),
  configurationStatus: configurationStatusSchema,
  definition: categoryDefinitionSchema,
  createdById: z.string().uuid(),
  sourceRecordKey: z.string().nullable(),
  decidedAt: z.string().datetime().nullable(),
  /**
   * 續約案建議效期（前案到期隔日接一年）。非續約或找不到前案為 null。
   * 核發日須在前案效期之後；到期日仍可依月數調整。
   */
  consecutiveValidity: z
    .object({
      previousEndsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "日期不是有效的日曆日期"),
      issuedOnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "核發日不是有效的日曆日期"),
      validUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "到期日不是有效的日曆日期"),
    })
    .nullable(),
  attachments: z.array(attachmentSchema),
  fieldReviews: fieldReviewsSchema,
  siteChecks: siteChecksSchema,
  /** 選方案時的驗證勾選快照。複審依此組合檢查表，不寫回申請表。 */
  verificationChecks: z.record(z.string(), z.boolean()).nullable().optional(),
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
  /**
   * 可選。未傳時使用單位已存的類別人員資料（選方案時寫入）。
   * 有傳則覆寫並帶入本案。
   */
  staff: categoryStaffProfileSchema.optional(),
  /** 可選。從本案未申請入口帶入，避免猜到其他付款。 */
  paymentId: z.string().uuid().optional(),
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
    businessRegistrationName: nullableText(200).optional(),
    businessRegistrationAddress: nullableText(300).optional(),
    siteName: nullableText(200).optional(),
    siteAddress: nullableText(300).optional(),
    applicationDescription: nullableText(4000).optional(),
    declarationAccepted: z.boolean().optional(),
    formData: z.record(
      z.string(),
      z.union([
        z.string(),
        z.number(),
        z.boolean(),
        z.null(),
        z.array(z.record(z.string(), z.string())),
      ]),
    ).optional(),
  })
  .strict();

export const submitApplicationSchema = z.object({
  expectedVersion: z.number().int(),
  requestId: z.string().uuid(),
});

export const reviewActionSchema = z.object({
  action: z.enum(["START_REVIEW", "PASS_INITIAL", "PASS_SECOND", "APPROVE", "REQUEST_SUPPLEMENT", "ACCEPT_SUPPLEMENT", "REJECT"]),
  expectedVersion: z.number().int(),
  requestId: z.string().uuid(),
  publicComment: z.string().trim().max(2000).optional(),
  internalNote: z.string().trim().max(2000).optional(),
  fieldReviews: fieldReviewsSchema.optional(),
  siteReviewerId: z.string().uuid().optional(),
  /** 初審通過時必填：預約複審日期（YYYY-MM-DD，台北日）。 */
  siteReviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "複審日期不是有效的日曆日期").optional(),
  /** 初審通過時可填：上午或下午。舊客戶端仍可用；有 siteReviewTime 時以時分為準。 */
  siteReviewSlot: z.enum(siteReviewSlots).optional(),
  /** 初審通過時可填：台北時間 HH:mm。 */
  siteReviewTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "請選擇複審時間").optional(),
}).superRefine((value, ctx) => {
  if (value.action === "PASS_INITIAL" && !value.siteReviewTime && !value.siteReviewSlot) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["siteReviewTime"], message: "請選擇複審時間" });
  }
});

export const updateSiteReviewScheduleSchema = z.object({
  expectedVersion: z.number().int(),
  siteReviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "複審日期不是有效的日曆日期"),
  siteReviewSlot: z.enum(siteReviewSlots).optional(),
  siteReviewTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "請選擇複審時間").optional(),
}).superRefine((value, ctx) => {
  if (!value.siteReviewTime && !value.siteReviewSlot) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["siteReviewTime"], message: "請選擇複審時間" });
  }
});

export const saveSiteCheckSchema = z.object({
  expectedVersion: z.number().int(),
  requirementKey: z.string().trim().min(1).max(64),
  result: z.enum(["pass", "fail"]),
  acknowledgerName: z.string().trim().min(1).max(100),
  signatureDataUrl: z.string().regex(siteCheckSignatureRegex).max(siteCheckSignatureMaxChars),
});

const siteReviewSignatureSchema = z.object({
  acknowledgerName: z.string().trim().min(1).max(100),
  signatureDataUrl: z.string().regex(siteCheckSignatureRegex).max(siteCheckSignatureMaxChars),
});

export const saveSiteReviewFormSchema = z.object({
  expectedVersion: z.number().int(),
  inspectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  items: z.array(z.object({
    key: z.string().trim().min(1).max(64),
    result: z.enum(["pass", "fail"]).nullable(),
    note: z.string().max(1000).optional(),
    noteInkDataUrl: z.string().regex(siteCheckSignatureRegex).max(siteCheckSignatureMaxChars).nullable().optional(),
    itemSignatureDataUrl: z.string().regex(siteCheckSignatureRegex).max(siteCheckSignatureMaxChars).nullable().optional(),
    clearItemSignature: z.boolean().optional(),
    expectedItemVersion: z.number().int().nonnegative().optional(),
    operationId: z.string().uuid().optional(),
  })).max(50),
  operationId: z.string().uuid().optional(),
  organizationSignature: siteReviewSignatureSchema.optional(),
  inspectorSignature: siteReviewSignatureSchema.optional(),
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
  /** 單頁上限 50；要全量請前端分頁拉完（見 loadAllApplications）。 */
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export const certificationSchema = z.object({
  id: z.string().uuid(),
  applicationId: z.string().uuid(),
  applicationNo: z.string(),
  organizationName: z.string(),
  certificateNo: z.string(),
  issuedOnDate: z.string(),
  startsOnDate: z.string().nullable().optional(),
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
  certificateNo: z.string().trim().min(1, "請填證書編號").max(64, "證書編號過長"),
  issuedOnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "請選擇核發日").refine(isValidDateOnly, "核發日不是有效的日曆日期"),
  /** 證書日期由承辦自行設定，不與合約效期強制同步。 */
  startsOnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "請選擇生效日").refine(isValidDateOnly, "生效日不是有效的日曆日期").optional(),
  validUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "請選擇到期日").refine(isValidDateOnly, "到期日不是有效的日曆日期").optional(),
  templateKey: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().min(1, "請選擇證書範本").max(64).optional(),
  ),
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
