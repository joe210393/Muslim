import { z } from "zod";
import { isValidDateOnly } from "../domain/certification";
import { examRosterSchema, planWizardCategoryItemSchema, planWizardConfigSchema } from "../domain/plan-selection-wizard";
import { categoryStaffProfileSchema } from "./organization";

const paymentUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === "" || /^https?:\/\//.test(value), "付款連結須為 http 或 https 網址");

export const paymentStatusSchema = z.enum(["QUOTED", "PENDING", "PAID_PENDING", "RECEIPT_RETURNED", "PAID", "VOID"]);
export const planKindSchema = z.enum(["VERIFICATION", "TRAINING"]);
export const verificationCategoryCodeSchema = z.enum([
  "CAT_01",
  "CAT_02",
  "CAT_03",
  "CAT_04",
  "CAT_05",
  "CAT_06",
  "CAT_07",
]);

export const servicePlanImageSchema = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  caption: z.string(),
  sortOrder: z.number().int(),
  imageUrl: z.string().nullable(),
});

export const servicePlanViewerSchema = z.object({
  userId: z.string().uuid(),
  displayName: z.string(),
  email: z.string(),
  organizationName: z.string().nullable(),
});

const servicePlanWriteObjectSchema = z.object({
  name: z.string().trim().min(1, "請填方案名稱").max(80),
  amount: z.coerce.number().int().min(0, "金額不可為負").max(9_999_999),
  description: z.string().trim().max(4000).default(""),
  paymentUrl: paymentUrl.default(""),
  isActive: z.boolean().default(true),
  kind: planKindSchema.default("VERIFICATION"),
  /** 驗證方案必填對應類別；訓練方案留空。 */
  categoryCode: verificationCategoryCodeSchema.nullable().optional().default(null),
  /** 選方案示意卡（kitchen／rest…）；自訂類別可用自訂 slug。 */
  wizardCardId: z.string().trim().min(1).max(40).nullable().optional().default(null),
  /** 細項對應（40人以上／8間以下等）；無則空字串。 */
  sizeMatch: z.string().trim().max(40).nullable().optional().default(null),
  /** 選方案類別顯示名／細項／人員區塊（自訂類別必填設定；預設九卡可省略）。 */
  wizardConfig: planWizardConfigSchema.nullable().optional().default(null),
  /** 空陣列＝全體可見；有值＝僅這些使用者可見。 */
  visibleUserIds: z.array(z.string().uuid()).default([]),
});

function refineServicePlanWrite(
  value: z.infer<typeof servicePlanWriteObjectSchema>,
  ctx: z.RefinementCtx,
) {
  if (value.kind === "VERIFICATION" && !value.categoryCode) {
    ctx.addIssue({ code: "custom", message: "驗證方案請選擇對應申請類別", path: ["categoryCode"] });
  }
  if (value.kind === "VERIFICATION" && !value.wizardCardId) {
    ctx.addIssue({ code: "custom", message: "請選擇選方案類別卡", path: ["wizardCardId"] });
  }
  if (value.kind === "TRAINING" && value.categoryCode) {
    ctx.addIssue({ code: "custom", message: "教育訓練方案不需對應申請類別", path: ["categoryCode"] });
  }
  if (value.kind === "TRAINING" && value.wizardCardId) {
    ctx.addIssue({ code: "custom", message: "教育訓練方案不需選方案類別卡", path: ["wizardCardId"] });
  }
}

export const servicePlanWriteSchema = servicePlanWriteObjectSchema.superRefine(refineServicePlanWrite);

export const issueTrainingPaymentSchema = z.object({
  organizationId: z.string().uuid(),
  planId: z.string().uuid(),
  note: z.string().trim().max(200).default(""),
});

export const servicePlanUpdateSchema = servicePlanWriteObjectSchema
  .extend({
    expectedVersion: z.number().int().positive(),
  })
  .superRefine(refineServicePlanWrite);

export const paymentRecordWriteSchema = z.object({
  organizationId: z.string().uuid(),
  planId: z.string().uuid(),
  note: z.string().trim().max(200).default(""),
});

/** 業者選方案時勾選的驗證類別／項目（與合約勾選同一組 key）。 */
export const verificationChecksSchema = z.record(z.string(), z.boolean());

export const selectPlanSchema = z.object({
  planId: z.string().uuid(),
  /** 選此方案時填寫的人員／窗口，寫入單位人員資料。 */
  staff: categoryStaffProfileSchema,
  /** 選方案時勾選的驗證類別／項目。 */
  verificationChecks: verificationChecksSchema.default({}),
});

/** 一次複選多個方案；每個方案各自產生一筆未核案件，並各自填寫人員資料。 */
export const selectPlansSchema = z.object({
  planIds: z
    .array(z.string().uuid())
    .min(1, "請至少選擇一個方案")
    .superRefine((ids, ctx) => {
      if (new Set(ids).size !== ids.length) {
        ctx.addIssue({ code: "custom", message: "請勿重複選擇同一方案" });
      }
    }),
  /** key＝planId；每個已選方案都要有一組人員資料。 */
  staffByPlanId: z.record(z.string().uuid(), categoryStaffProfileSchema),
  /** 全頁勾選的驗證類別／項目；寫入各付款快照時依方案類別裁切。 */
  verificationChecks: verificationChecksSchema.default({}),
}).superRefine((value, ctx) => {
  for (const planId of value.planIds) {
    if (!value.staffByPlanId[planId]) {
      ctx.addIssue({ code: "custom", message: "請填寫此方案的人員資料", path: ["staffByPlanId", planId] });
    }
  }
});

export const paymentActionSchema = z.object({
  paymentId: z.string().uuid(),
  expectedStatus: paymentStatusSchema.optional(),
  /** 核帳時選填的匯款備註。 */
  note: z.string().trim().max(200).optional(),
});

/** 管理員對報價與單據的處理。APPROVE_QUOTE 產生匯款單；REJECT_QUOTE／VOID 改未成立；RETURN_RECEIPT 退回重傳。 */
export const paymentDecisionSchema = z.enum(["APPROVE_QUOTE", "REJECT_QUOTE", "RETURN_RECEIPT", "VOID"]);

export const paymentReviewSchema = z.object({
  paymentId: z.string().uuid(),
  expectedStatus: paymentStatusSchema,
  decision: paymentDecisionSchema,
  note: z.string().trim().max(200, "備註最多 200 字").default(""),
  /** 核准報價時必填；寫入 PaymentRecord.amount，匯款單依此金額。0＝免費開通。 */
  amount: z.coerce.number().int().min(0, "金額不可為負").max(9_999_999).optional(),
}).superRefine((value, ctx) => {
  if (value.decision === "APPROVE_QUOTE") {
    if (value.amount === undefined) {
      ctx.addIssue({ code: "custom", message: "請填寫實際報價金額", path: ["amount"] });
    }
    return;
  }
  if (value.note.length === 0) {
    ctx.addIssue({ code: "custom", message: "請填寫原因，業者會看到", path: ["note"] });
  }
});

/** 未付款或待補繳費證明的匯款單手動展延繳費期限（台北日曆日）。 */
export const paymentExtendDueSchema = z.object({
  paymentId: z.string().uuid(),
  expectedStatus: z.enum(["PENDING", "RECEIPT_RETURNED"]),
  /** 展延後的截止日（YYYY-MM-DD，台北）；當日 23:59:59 前仍可上傳。 */
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "請選擇展延後的繳費期限").refine(isValidDateOnly, "繳費期限不是有效的日曆日期"),
  note: z.string().trim().max(200, "備註最多 200 字").default(""),
});

export type PaymentExtendDue = z.infer<typeof paymentExtendDueSchema>;

export const remittanceInfoSchema = z.object({
  bankName: z.string(),
  branchName: z.string().optional().default(""),
  bankCode: z.string().optional().default(""),
  accountNo: z.string(),
  accountName: z.string(),
  dueDays: z.number().int(),
});

export const remittanceSnapshotSchema = remittanceInfoSchema.omit({ dueDays: true });

/** 業者選方案時寫入付款紀錄的申請／人員快照（未核案件核定用）。 */
export const paymentApplicantSnapshotSchema = z.object({
  categoryCode: verificationCategoryCodeSchema,
  organizationName: z.string(),
  organizationNameEn: z.string().nullable(),
  taxId: z.string().nullable(),
  contactName: z.string(),
  contactPhone: z.string(),
  contactEmail: z.string(),
  address: z.string(),
  addressEn: z.string().nullable(),
  businessRegistrationName: z.string().nullable(),
  businessRegistrationAddress: z.string().nullable(),
  companyScale: z.string(),
  staff: categoryStaffProfileSchema,
  /** 選方案時勾的驗證類別／項目；舊單可能缺。 */
  verificationChecks: verificationChecksSchema.default({}),
  /** 示意選方案精靈欄位（舊單可缺）。 */
  wizardCardId: z.string().optional(),
  planSummaryLabel: z.string().optional(),
  venueName: z.string().optional(),
  /** 本案應考名單。新案由方案角色產生；舊單可缺或仍是選方案時另填名單。 */
  examRoster: examRosterSchema.optional(),
  /** staff-roles＝新案由角色建立；legacy＝舊案另填名單。 */
  examRosterSource: z.enum(["staff-roles", "legacy"]).optional(),
  /** 選方案重試代碼。 */
  clientRequestId: z.string().uuid().optional(),
  meals: z.array(z.string()).optional(),
  sizeLabel: z.string().optional(),
  /** 客房數／座位數等規模；舊單可能只寫在 sizeLabel。 */
  size: z.string().optional(),
  /** 旅宿含早餐／不含早餐；舊單可從 verificationChecks 回推。 */
  bf: z.string().optional(),
  /** 體驗活動含／不含食用品；舊單可從 sizeLabel 或 verificationChecks 回推。 */
  food: z.string().optional(),
  productItems: z.array(z.object({ zh: z.string(), en: z.string() })).optional(),
  /** 自訂類別細項。 */
  wizardExtras: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional(),
  identityKind: z.enum(["group", "renew", "normal"]).optional(),
  identityLabel: z.string().optional(),
  identityExtras: z.record(z.string(), z.string()).optional(),
  /** 續約旅程：對應 RenewalCase.id。 */
  renewalCaseId: z.string().uuid().optional(),
  /** 與上期方案細項是否完全相同（不含場域名稱純文字修改時仍視為可折扣）。 */
  renewalUnchanged: z.boolean().optional(),
  /** 無方案異動時標註適用續約折扣（折扣％見 OperationSetting.renewalDiscountPercent）。 */
  renewalDiscountEligible: z.boolean().optional(),
  renewalDiffSummary: z.array(z.string()).optional(),
});

export const servicePlanSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  amount: z.number().int(),
  description: z.string(),
  paymentUrl: z.string(),
  isActive: z.boolean(),
  kind: planKindSchema,
  categoryCode: verificationCategoryCodeSchema.nullable(),
  wizardCardId: z.string().nullable().default(null),
  sizeMatch: z.string().nullable().default(null),
  wizardConfig: planWizardConfigSchema.nullable().default(null),
  version: z.number().int(),
  updatedAt: z.string().datetime(),
  images: z.array(servicePlanImageSchema).default([]),
  visibleUserIds: z.array(z.string().uuid()).default([]),
  viewers: z.array(servicePlanViewerSchema).default([]),
  visibilityLabel: z.string(),
});

export const paymentItemSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  planId: z.string().uuid(),
  planName: z.string(),
  amount: z.number().int(),
  status: paymentStatusSchema,
  kind: planKindSchema,
  paymentMethod: z.string(),
  paidAt: z.string().datetime().nullable(),
  quoteConfirmedAt: z.string().datetime().nullable(),
  accountingConfirmedAt: z.string().datetime().nullable(),
  note: z.string(),
  /** 匯款單號；管理員核准方案後產生。 */
  slipNo: z.string().nullable(),
  dueAt: z.string().datetime().nullable(),
  receiptUploaded: z.boolean(),
  receiptName: z.string().nullable(),
  voidedAt: z.string().datetime().nullable(),
  voidReason: z.string(),
  createdAt: z.string().datetime(),
  /** 選方案時的單位／人員快照；舊單可能為 null。 */
  applicantSnapshot: paymentApplicantSnapshotSchema.nullable().default(null),
  /** 開立匯款單當下的收款資料；舊單沒有快照時為 null。 */
  remittance: remittanceSnapshotSchema.nullable().default(null),
  /** 會計核帳後分派的承辦。 */
  assignedOfficerId: z.string().uuid().nullable().default(null),
  assignedOfficerName: z.string().nullable().default(null),
  /**
   * 承辦已確認合約內容（PREPARED）。業者合約列表不回傳 PREPARED 全文，
   * 故以此旗標讓未申請／建立草稿／驗證歷程能判斷可申請。
   */
  contractPrepared: z.boolean().default(false),
  /**
   * 此筆付款對應合約已綁定的申請（含 PREPARED）。
   * 業者看不到 PREPARED 合約全文時，仍靠此欄避免全部歷程把付款與草稿算成兩筆。
   */
  linkedApplicationId: z.string().uuid().nullable().default(null),
  /** 選方案送出時產生的案件編號；舊單可能尚未補號。 */
  caseNo: z.string().nullable().default(null),
  /** 本案非 VOID 合約狀態；沒有合約時為 null。舊回應可缺。 */
  contractStatus: z.string().nullable().optional(),
  /** 核帳、確認合約且第三步通知發送成功後，04／06／驗證須知才開通。舊回應可缺。 */
  pipelineUnlocked: z.boolean().optional(),
  /** 本案核帳發約通知狀態；尚未建立工作時為 null。舊回應可缺。 */
  noticeStatus: z.enum(["PENDING", "SENT", "FAILED", "MOCKED"]).nullable().optional(),
  /** 本案已走 03 確認合約，通知步驟尚未完成。歷史案可缺。 */
  noticeRequired: z.boolean().optional(),
  /** 已送出或待重試的本案通知內文；尚未寄出可為 null。舊回應可缺。 */
  noticeBody: z.string().nullable().optional(),
});

export const paymentAccountingConfirmContractSchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  bodySnapshot: z.string().trim().max(200_000).optional(),
});

export const paymentAccountingDraftSchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  bodySnapshot: z.string().trim().min(1, "請填合約內容").max(200_000),
});

export const paymentAccountingNoticeSchema = z.object({
  subject: z.string().trim().min(1, "請填主旨").max(200).optional(),
  body: z.string().trim().min(1, "請填內文").max(8000),
});

export const ecpayCheckoutSchema = z.object({
  action: z.string().url(),
  fields: z.record(z.string(), z.string()),
});

export const paymentDeskSchema = z.object({
  monthLabel: z.string(),
  dealCount: z.number().int(),
  paidAmount: z.number().int(),
  payments: z.array(paymentItemSchema),
  awaitingQuote: z.array(paymentItemSchema),
  awaitingPayment: z.array(paymentItemSchema),
  awaitingReconciliation: z.array(paymentItemSchema),
  recentVoid: z.array(paymentItemSchema),
  plans: z.array(servicePlanSchema),
  wizardCategories: z.array(planWizardCategoryItemSchema).default([]),
  organizations: z.array(z.object({ id: z.string().uuid(), organizationName: z.string() })),
  /** 已核帳開通、可發出合約的業者 */
  unlockedOrganizations: z.array(z.object({
    id: z.string().uuid(),
    organizationName: z.string(),
    taxId: z.string().nullable(),
    address: z.string().nullable(),
    contactName: z.string().nullable(),
  })).default([]),
  applicantUsers: z.array(z.object({
    id: z.string().uuid(),
    displayName: z.string(),
    email: z.string(),
    organizationName: z.string().nullable(),
  })),
});

export const myPaymentsSchema = z.object({
  payments: z.array(paymentItemSchema),
  plans: z.array(servicePlanSchema),
  wizardCategories: z.array(planWizardCategoryItemSchema).default([]),
  serviceUnlocked: z.boolean(),
  activeOrder: paymentItemSchema.nullable(),
  remittance: remittanceInfoSchema,
});

export type ServicePlanWrite = z.infer<typeof servicePlanWriteSchema>;
export type ServicePlanUpdate = z.infer<typeof servicePlanUpdateSchema>;
export type PaymentRecordWrite = z.infer<typeof paymentRecordWriteSchema>;
export type ServicePlanItem = z.infer<typeof servicePlanSchema>;
export type ServicePlanImageItem = z.infer<typeof servicePlanImageSchema>;
export type PaymentItem = z.infer<typeof paymentItemSchema>;
export type PaymentAccountingConfirmContract = z.infer<typeof paymentAccountingConfirmContractSchema>;
export type PaymentAccountingDraft = z.infer<typeof paymentAccountingDraftSchema>;
export type PaymentAccountingNotice = z.infer<typeof paymentAccountingNoticeSchema>;
export type PaymentApplicantSnapshot = z.infer<typeof paymentApplicantSnapshotSchema>;
export type PaymentStatusValue = z.infer<typeof paymentStatusSchema>;
export type EcpayCheckout = z.infer<typeof ecpayCheckoutSchema>;
export type PaymentDesk = z.infer<typeof paymentDeskSchema>;
export type MyPayments = z.infer<typeof myPaymentsSchema>;
export type PaymentReview = z.input<typeof paymentReviewSchema>;
export type PaymentDecision = z.infer<typeof paymentDecisionSchema>;
export type PlanKindValue = z.infer<typeof planKindSchema>;
export type VerificationCategoryCode = z.infer<typeof verificationCategoryCodeSchema>;
export type RemittanceInfo = z.infer<typeof remittanceInfoSchema>;
export type RemittanceSnapshot = z.infer<typeof remittanceSnapshotSchema>;
export type SelectPlanInput = z.infer<typeof selectPlanSchema>;
export type SelectPlansInput = z.infer<typeof selectPlansSchema>;

// 示意精靈 schema 由 domain/plan-selection-wizard 匯出；此處補 payments 模組常用 re-export 型別別名無需重複。
