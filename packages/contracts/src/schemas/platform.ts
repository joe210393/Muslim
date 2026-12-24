import { ContentSlot, ContractStatus, EditorialKind } from "@mf/db/enums";
import { z } from "zod";
import { isValidDateOnly } from "../domain/certification";
import { isSafeHref, isSupportUrl, PLATFORM_FEATURES, STAFF_FEATURES, youtubeVideoId, type PlatformFeatureKey } from "../domain/platform-defaults";

const featureKeys = PLATFORM_FEATURES.map((item) => item.key) as [PlatformFeatureKey, ...PlatformFeatureKey[]];
const staffFeatureKeys = STAFF_FEATURES.map((item) => item.key) as [Exclude<PlatformFeatureKey, "applications.create" | "contracts.sign">, ...Array<Exclude<PlatformFeatureKey, "applications.create" | "contracts.sign">>];

const hrefSchema = z.string().max(200).refine(isSafeHref, "連結只能使用站內路徑");

export const siteContentWriteSchema = z.object({
  eyebrow: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().min(1).max(500),
  body: z.string().trim().min(1).max(4000),
  ctaLabel: z.string().trim().max(40),
  ctaHref: hrefSchema,
  secondaryCtaLabel: z.string().trim().max(40),
  secondaryCtaHref: hrefSchema,
  youtubeUrl: z.string().trim().max(200).refine((value) => value === "" || youtubeVideoId(value) !== null, "請貼 YouTube 影片連結"),
  isPublished: z.boolean(),
  expectedVersion: z.number().int().positive(),
});

export const contractTemplateCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(20).max(100000),
  /** 新增版本時指定三類正式代碼；不可再產生隨機代碼。 */
  code: z.enum(["HALAL_SERVICE_V1", "HALAL_PRODUCT_CONTRACT_V1", "HALAL_TRAVEL_CONTRACT_V1"]).optional(),
});

export const certificateTemplateWriteSchema = z.object({
  body: z.string().trim().min(20).max(100000),
  titleZh: z.string().trim().min(1).max(200).optional(),
  titleEn: z.string().trim().min(1).max(200).optional(),
  expectedVersion: z.number().int().positive(),
});

export const contractTemplateWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(20).max(100000),
  expectedVersion: z.number().int().positive(),
});

/** 立約方甲方欄位內大小章位置（百分比 0–100）。 */
export const contractSealPositionsSchema = z.object({
  companySealX: z.number().min(0).max(100),
  companySealY: z.number().min(0).max(100),
  personSealX: z.number().min(0).max(100),
  personSealY: z.number().min(0).max(100),
});

export const issueContractSchema = z.object({
  organizationId: z.string().uuid(),
  templateId: z.string().uuid(),
  /** 對應業者尚未完成合約的申請；有多筆時必選 */
  applicationId: z.string().uuid().optional().nullable(),
  /**
   * 對應已核帳方案付款。確認合約內容寫入 PREPARED（業者不可見）；
   * 申請已核定後仍停在 PREPARED，須承辦確認效期後才改 ISSUED 送出。不再夾帶核帳。
   */
  paymentId: z.string().uuid().optional().nullable(),
  /** @deprecated 核帳已獨立；保留相容舊客戶端，忽略。 */
  reconcileNote: z.string().trim().max(200).optional(),
  /** 黃底欄位：管理員發出前填寫 */
  siteName: z.string().trim().min(1, "請填驗證場域名稱").max(200),
  feeAmount: z.string().trim().min(1, "請填費用總金額").max(40),
  checkHalalKitchen: z.boolean().default(false),
  checkHalalRestaurant: z.boolean().default(false),
  checkMuslimFriendlyRestaurant: z.boolean().default(false),
  checkMealBreakfast: z.boolean().default(false),
  checkMealLunch: z.boolean().default(false),
  checkMealDinner: z.boolean().default(false),
  checkMealDrink: z.boolean().default(false),
  checkMealSnack: z.boolean().default(false),
  checkFullHalalKitchen: z.boolean().default(false),
  checkPartialKitchen: z.boolean().default(false),
  checkRestaurantRestroom: z.boolean().default(false),
  lodgingWithBreakfast: z.boolean().default(false),
  lodgingWithoutBreakfast: z.boolean().default(false),
  itemBreakfast: z.boolean().default(false),
  itemGuestRoom: z.boolean().default(false),
  checkExperience: z.boolean().default(false),
  checkExperienceWithFood: z.boolean().default(false),
  checkExperienceWithoutFood: z.boolean().default(false),
  checkEnvironment: z.boolean().default(false),
  checkShop: z.boolean().default(false),
  productFood: z.boolean().default(false),
  productNonFood: z.boolean().default(false),
  productCount1: z.boolean().default(false),
  productCount2: z.boolean().default(false),
  productCount3: z.boolean().default(false),
  productCount4: z.boolean().default(false),
  productCount5: z.boolean().default(false),
  productCount6: z.boolean().default(false),
  productCount7: z.boolean().default(false),
  productNameZh1: z.string().trim().max(200).optional(),
  productNameEn1: z.string().trim().max(200).optional(),
  productNameZh2: z.string().trim().max(200).optional(),
  productNameEn2: z.string().trim().max(200).optional(),
  productNameZh3: z.string().trim().max(200).optional(),
  productNameEn3: z.string().trim().max(200).optional(),
  productNameZh4: z.string().trim().max(200).optional(),
  productNameEn4: z.string().trim().max(200).optional(),
  productNameZh5: z.string().trim().max(200).optional(),
  productNameEn5: z.string().trim().max(200).optional(),
  productNameZh6: z.string().trim().max(200).optional(),
  productNameEn6: z.string().trim().max(200).optional(),
  productNameZh7: z.string().trim().max(200).optional(),
  productNameEn7: z.string().trim().max(200).optional(),
  partyBName: z.string().trim().max(200).optional(),
  partyBAddress: z.string().trim().max(300).optional(),
  partyBOwner: z.string().trim().max(100).optional(),
  partyBTaxId: z.string().trim().max(20).optional(),
  signYear: z.string().trim().max(4).optional(),
  signMonth: z.string().trim().max(2).optional(),
  signDay: z.string().trim().max(2).optional(),
  /**
   * 本合約全文快照（可於確認時微調）。有值時直接寫入 bodySnapshot，不改範本原檔；
   * 未傳則依範本＋黃底欄位代換產生。
   */
  bodySnapshot: z.string().trim().min(20).max(100000).optional(),
});

export const contractBodyWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(20).max(100000),
  expectedVersion: z.number().int().positive(),
});

export const voidContractSchema = z.object({
  expectedVersion: z.number().int().positive(),
});

/** 收回已發給廠商的合約。 */
export const recallContractSchema = voidContractSchema;

/** 承辦確認或退回業者上傳的蓋章 PDF。 */
export const sealReviewContractSchema = voidContractSchema;

export const CONTRACT_SEAL_RETURN_REASONS = [
  { code: "MISSING_COMPANY_SEAL", label: "公司大章缺漏" },
  { code: "MISSING_PERSON_SEAL", label: "負責人小章缺漏" },
  { code: "WRONG_VERSION", label: "使用錯誤版本合約" },
  { code: "INCOMPLETE", label: "合約內容不完整" },
  { code: "UNCLEAR_SCAN", label: "掃描不清楚" },
  { code: "MISSING_PAGES", label: "頁數缺漏" },
  { code: "WRONG_DATE", label: "日期錯誤" },
  { code: "OTHER", label: "其他原因" },
] as const;

export const returnContractSealSchema = z.object({
  expectedVersion: z.number().int().positive(),
  reasonCode: z.enum([
    "MISSING_COMPANY_SEAL",
    "MISSING_PERSON_SEAL",
    "WRONG_VERSION",
    "INCOMPLETE",
    "UNCLEAR_SCAN",
    "MISSING_PAGES",
    "WRONG_DATE",
    "OTHER",
  ]),
  reasonNote: z.string().trim().max(300).default(""),
}).refine((value) => value.reasonCode !== "OTHER" || value.reasonNote.length > 0, {
  message: "選擇其他原因時請填寫補充說明",
  path: ["reasonNote"],
});

const contractDateOnlySchema = z.string().trim().max(10).regex(/^$|^\d{4}-\d{2}-\d{2}$/, "日期需為 YYYY-MM-DD 或空白").refine((value) => value === "" || isValidDateOnly(value), "日期不是有效的日曆日期");

/** 待上傳合約改範本、黃底欄位或尚未簽約的日期。不改業者、申請與合約編號。 */
export const reviseContractSchema = issueContractSchema.omit({ organizationId: true, applicationId: true }).extend({
  expectedVersion: z.number().int().positive(),
  /** 合約發出日期。未傳則沿用原快照。 */
  issuedOn: contractDateOnlySchema.optional(),
  /** 合約生效日期。未傳則沿用原快照。 */
  startsOn: contractDateOnlySchema.optional(),
  /** 合約到期日期。未傳則沿用原快照。列表與續約到期日以合約為準。 */
  expiresOn: contractDateOnlySchema.optional(),
});

export const issuePreparedContractSchema = z.object({
  expectedVersion: z.number().int().positive(),
  issuedOn: contractDateOnlySchema,
  startsOn: contractDateOnlySchema,
  expiresOn: contractDateOnlySchema,
});

export const contractFillSnapshotSchema = issueContractSchema.omit({ organizationId: true, templateId: true, applicationId: true }).extend({
  /** 確認合約內容時可空白；複審通過隔日才寫入起算日。尚未簽約時承辦可改。 */
  issuedOn: contractDateOnlySchema,
  /** 合約生效日期。空白時畫面以發出日作為預設。正式條文寫法待業務方定案。 */
  startsOn: contractDateOnlySchema.default(""),
  /** 合約到期日期。空白時畫面以生效日起算建議效期。證書效期繼承此日。 */
  expiresOn: contractDateOnlySchema.default(""),
});

/** 03 個案合約草稿：只寫本約 bodySnapshot／fillSnapshot，不改全域範本。 */
export const caseContractDraftWriteSchema = contractFillSnapshotSchema.partial().extend({
  expectedVersion: z.number().int().positive().optional(),
  templateId: z.string().uuid().optional(),
  bodySnapshot: z.string().trim().min(20).max(100000).optional(),
  siteName: z.string().trim().min(1).max(200).optional(),
  feeAmount: z.string().trim().min(1).max(40).optional(),
});

/** 03 預覽：可帶未暫存全文；未帶則用本案已存草稿。 */
export const caseContractPreviewSchema = z.object({
  bodySnapshot: z.string().trim().min(20).max(100000).optional(),
});

/** 03 確認送出空白約給業者用印。與 07 核定蓋章上傳件不可互換。 */
export const caseContractConfirmSchema = z.object({
  expectedVersion: z.number().int().positive(),
  bodySnapshot: z.string().trim().min(20).max(100000).optional(),
});

export type CaseContractDraftWrite = z.infer<typeof caseContractDraftWriteSchema>;
export type CaseContractPreviewInput = z.infer<typeof caseContractPreviewSchema>;
export type CaseContractConfirmInput = z.infer<typeof caseContractConfirmSchema>;

export const contractRenewalSchema = z.object({
  decision: z.enum(["RENEWED", "NOT_RENEWED"]),
  expectedVersion: z.number().int().positive(),
});

export const signContractFieldsSchema = z.object({
  signerName: z.string().trim().min(1).max(100),
  signerTitle: z.string().trim().min(1).max(100),
  expectedVersion: z.coerce.number().int().positive(),
  consent: z.literal("true"),
});

export const platformFeatureKeySchema = z.enum(featureKeys);
export const staffFeatureKeySchema = z.enum(staffFeatureKeys);

export const featureToggleSchema = z.object({
  userId: z.string().uuid(),
  featureKey: staffFeatureKeySchema,
  enabled: z.boolean(),
});

export const operationSettingSchema = z.object({
  renewalReminderDays: z.number().int().min(1).max(365),
  renewalDiscountPercent: z.number().int().min(0).max(100),
  certificateTermMonths: z.number().int().min(1).max(36),
  attachmentMaxBytes: z.number().int().min(1024 * 1024).max(200 * 1024 * 1024),
  attachmentMaxMb: z.number().int().min(1).max(200),
  paymentDueDays: z.number().int().min(1).max(90),
  remitBankName: z.string(),
  remitBranchName: z.string(),
  remitBankCode: z.string(),
  remitAccountNo: z.string(),
  remitAccountName: z.string(),
  version: z.number().int().positive(),
});

export const operationSettingWriteSchema = z.object({
  renewalReminderDays: z.number().int().min(1, "續約提醒請填 1 到 365 天").max(365, "續約提醒請填 1 到 365 天").optional(),
  renewalDiscountPercent: z.number().int().min(0, "續約折扣請填 0 到 100").max(100, "續約折扣請填 0 到 100").optional(),
  certificateTermMonths: z.number().int().min(1, "合約效期請填 1 到 36 個月").max(36, "合約效期請填 1 到 36 個月").optional(),
  attachmentMaxMb: z.number().int().min(1, "附件大小請填 1 到 200 MB").max(200, "附件大小請填 1 到 200 MB").optional(),
  paymentDueDays: z.number().int().min(1, "繳費期限請填 1 到 90 天").max(90, "繳費期限請填 1 到 90 天").optional(),
  remitBankName: z.string().trim().max(120, "銀行名稱最多 120 字").optional(),
  remitBranchName: z.string().trim().max(80, "分行最多 80 字").optional(),
  remitBankCode: z.string().trim().max(16, "銀行代碼最多 16 字").optional(),
  remitAccountNo: z.string().trim().max(40, "帳號最多 40 字").regex(/^[0-9-]*$/, "帳號只能填數字與 -").optional(),
  remitAccountName: z.string().trim().max(120, "戶名最多 120 字").optional(),
  expectedVersion: z.number().int().positive(),
}).refine((value) => [
  value.renewalReminderDays,
  value.renewalDiscountPercent,
  value.certificateTermMonths,
  value.attachmentMaxMb,
  value.paymentDueDays,
  value.remitBankName,
  value.remitBranchName,
  value.remitBankCode,
  value.remitAccountNo,
  value.remitAccountName,
].some((item) => item !== undefined), { message: "請填要修改的項目" });

export const systemConnectionSchema = z.object({
  supportEnabled: z.boolean(),
  supportLabel: z.string(),
  supportUrl: z.string(),
  smtpHost: z.string(),
  smtpPort: z.number().int(),
  smtpUser: z.string(),
  smtpFrom: z.string(),
  smtpPasswordSet: z.boolean(),
  ecpayEnv: z.enum(["stage", "production"]),
  ecpayMerchantId: z.string(),
  ecpayHashKeySet: z.boolean(),
  ecpayHashIvSet: z.boolean(),
  version: z.number().int().positive(),
});

export const systemConnectionWriteSchema = z.object({
  supportEnabled: z.boolean().optional(),
  supportLabel: z.string().trim().min(1, "請填客服按鈕文字").max(40, "客服按鈕文字最多 40 字").optional(),
  supportUrl: z.string().trim().max(500).refine(isSupportUrl, "客服連結請填站內路徑，或 https 開頭的網址").optional(),
  smtpHost: z.string().trim().max(200).optional(),
  smtpPort: z.number().int().min(1, "SMTP 埠請填 1 到 65535").max(65535, "SMTP 埠請填 1 到 65535").optional(),
  smtpUser: z.string().trim().max(320).optional(),
  smtpFrom: z.string().trim().max(320).optional(),
  smtpPassword: z.string().max(200).optional(),
  ecpayEnv: z.enum(["stage", "production"]).optional(),
  ecpayMerchantId: z.string().trim().max(20).optional(),
  ecpayHashKey: z.string().max(64).optional(),
  ecpayHashIv: z.string().max(64).optional(),
  expectedVersion: z.number().int().positive(),
}).refine((value) => Object.entries(value).some(([key, item]) => key !== "expectedVersion" && item !== undefined), { message: "請填要修改的項目" });

export const integrationWriteSchema = z.object({
  key: z.enum(["email", "payment", "media", "signature"]),
  provider: z.string().trim().min(1).max(80),
  enabled: z.boolean(),
  note: z.string().trim().min(1).max(500),
});

const editorialSlugSchema = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "代碼只能使用小寫英文、數字與連字號").max(80);
const editorialDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式為 YYYY-MM-DD").refine(isValidDateOnly, "日期不是有效的日曆日期").nullable();

const editorialBodySchema = z.object({
  groupLabel: z.string().trim().max(40).default(""),
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(500).default(""),
  body: z.string().trim().min(1).max(4000),
  note: z.string().trim().max(200).default(""),
  youtubeUrl: z.string().trim().max(200).default("").refine((value) => value === "" || youtubeVideoId(value) !== null, "請貼 YouTube 影片連結"),
  publishedOn: editorialDateSchema,
  sortOrder: z.number().int().min(0).max(9999),
  isPublished: z.boolean(),
});

type EditorialBody = z.infer<typeof editorialBodySchema>;

function checkEditorial(kind: EditorialKind, value: EditorialBody, ctx: z.RefinementCtx) {
  if (kind === EditorialKind.NEWS) {
    if (!value.publishedOn) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["publishedOn"], message: "請填發布日期" });
    if (!value.summary) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["summary"], message: "請填摘要" });
  }
  if (kind === EditorialKind.FAQ && !value.groupLabel) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["groupLabel"], message: "請填分類" });
  if (kind === EditorialKind.FEE && !value.summary) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["summary"], message: "請填計費方式" });
  if (kind === EditorialKind.EMAIL_DRAFT && !value.summary) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["summary"], message: "請填寄送時機" });
}

export const editorialCreateSchema = editorialBodySchema.extend({
  kind: z.nativeEnum(EditorialKind),
  slug: editorialSlugSchema,
}).superRefine((value, ctx) => checkEditorial(value.kind, value, ctx));

export function editorialUpdateSchemaFor(kind: EditorialKind) {
  return editorialBodySchema.extend({ expectedVersion: z.number().int().positive() }).superRefine((value, ctx) => checkEditorial(kind, value, ctx));
}

export const contentSlotSchema = z.nativeEnum(ContentSlot);
export const editorialKindSchema = z.nativeEnum(EditorialKind);
export const contractStatusSchema = z.nativeEnum(ContractStatus);

export type SiteContentWrite = z.infer<typeof siteContentWriteSchema>;
export type EditorialCreate = z.infer<typeof editorialCreateSchema>;
export type EditorialUpdate = z.infer<ReturnType<typeof editorialUpdateSchemaFor>>;
export type ContractTemplateCreate = z.infer<typeof contractTemplateCreateSchema>;
export type ContractTemplateWrite = z.infer<typeof contractTemplateWriteSchema>;
export type ContractSealPositions = z.infer<typeof contractSealPositionsSchema>;
export type ContractBodyWrite = z.infer<typeof contractBodyWriteSchema>;
export type IssueContractInput = z.infer<typeof issueContractSchema>;
export type ReviseContractInput = z.infer<typeof reviseContractSchema>;
export type IssuePreparedContractInput = z.infer<typeof issuePreparedContractSchema>;
export type ContractFillSnapshot = z.infer<typeof contractFillSnapshotSchema>;
export type ContractRenewal = z.infer<typeof contractRenewalSchema>;
export type FeatureToggle = z.infer<typeof featureToggleSchema>;
export type IntegrationWrite = z.infer<typeof integrationWriteSchema>;
export type SystemConnection = z.infer<typeof systemConnectionSchema>;
export type SystemConnectionWrite = z.infer<typeof systemConnectionWriteSchema>;
export const caseInfoCopyWriteSchema = z.object({
  key: z.string().trim().min(1).max(80),
  text: z.string().max(2000),
  expectedVersion: z.number().int().positive(),
});

export type OperationSetting = z.infer<typeof operationSettingSchema>;
export type OperationSettingWrite = z.infer<typeof operationSettingWriteSchema>;
export type CaseInfoCopyWrite = z.infer<typeof caseInfoCopyWriteSchema>;
