/**
 * 選方案示意（115/12 會議／選方案.html）九類卡片與細項。
 * 申請端一次選一類；送出後等待專員報價。
 */
import { z } from "zod";
import { PRODUCT_SERVICE_PLAN_NAME } from "../fixtures/service-plans";
import type { VerificationCategoryCode } from "../schemas/payments";
import { categoryStaffProfileSchema } from "../schemas/organization";
import { contractNameIssue, isMeaningfulContractName } from "./meaningful-name";

export const PLAN_WIZARD_MEALS = ["早餐", "午餐", "晚餐", "飲品", "點心"] as const;
export const PLAN_WIZARD_PRODUCT_COUNTS = ["單項", "兩項", "三項", "四項", "五項", "六項", "七項"] as const;
export const PLAN_WIZARD_COMPANY_SCALES = ["小型(1–19 人)", "中型(20–99 人)", "大型(100 人以上)"] as const;

/** 預設九卡 id；後台亦可新增自訂 slug。 */
export const PLAN_WIZARD_PRESET_CARD_IDS = [
  "kitchen",
  "rest",
  "frest",
  "hotel",
  "env",
  "exp",
  "shop",
  "travel",
  "prod",
] as const;
export const planWizardCardIdSchema = z
  .string()
  .trim()
  .min(1, "請選擇驗證類別")
  .max(40)
  .regex(/^[a-zA-Z0-9_-]+$/, "類別代碼僅能英文、數字、底線或連字號");
export type PlanWizardCardId = z.infer<typeof planWizardCardIdSchema>;
export type PlanWizardPresetCardId = (typeof PLAN_WIZARD_PRESET_CARD_IDS)[number];

export const planWizardIdentityKindSchema = z.enum(["group", "renew", "normal"]);
export type PlanWizardIdentityKind = z.infer<typeof planWizardIdentityKindSchema>;

export const PLAN_WIZARD_IDENTITY_OPTIONS = [
  { id: "group" as const, label: "團體專案", fields: [["團體或專案名稱", "text"], ["統一編號", "text"]] as const },
  { id: "renew" as const, label: "續約案件", fields: [["原案件編號", "text"], ["原合約到期日", "date"]] as const },
  { id: "normal" as const, label: "一般案件", fields: [] as const },
];

/** 示意 HTML：僅廚房／Halal餐廳／友善餐廳需填主管與廚師。 */
export function planWizardCardNeedsKitchenStaff(cardId: string) {
  return cardId === "kitchen" || cardId === "rest" || cardId === "frest";
}

/** 旅宿卡需填客房主管（與 CAT_03 人員驗證一致）。 */
export function planWizardCardNeedsLodgingStaff(cardId: string) {
  return cardId === "hotel";
}

/** 團體專案：系統免繳、直接開通（專案方另付，不走業者上傳匯款）。 */
export function identitySkipsPayment(kind: PlanWizardIdentityKind) {
  return kind === "group";
}

/** 後台自訂類別可設定的業者細項鍵。 */
export const PLAN_WIZARD_DETAIL_KEYS = ["venue", "meals", "size", "bf", "food", "products"] as const;
export type PlanWizardDetailKey = (typeof PLAN_WIZARD_DETAIL_KEYS)[number];
export const PLAN_WIZARD_DETAIL_KEY_LABELS: Record<PlanWizardDetailKey, string> = {
  venue: "驗證場域名稱",
  meals: "申請餐點種類",
  size: "座位數／房數等單選細項",
  bf: "含早餐／不含早餐",
  food: "含食用品／不含食用品",
  products: "Halal 產品項數與中英文名",
};
export const PLAN_WIZARD_STAFF_EXTRAS = ["kitchen", "lodging"] as const;
export type PlanWizardStaffExtra = (typeof PLAN_WIZARD_STAFF_EXTRAS)[number];
export const PLAN_WIZARD_STAFF_EXTRA_LABELS: Record<PlanWizardStaffExtra, string> = {
  kitchen: "廚房／餐廳主管與廚師",
  lodging: "客房主管",
};

/** 方案上的選方案設定（自訂類別為主；預設九卡可覆寫顯示名／說明）。 */
export const planWizardConfigSchema = z.object({
  cardName: z.string().trim().max(80).optional().default(""),
  cardDescription: z.string().trim().max(500).optional().default(""),
  detailKeys: z.array(z.enum(PLAN_WIZARD_DETAIL_KEYS)).max(6).default(["venue"]),
  sizeLabel: z.string().trim().max(40).optional().default("細項"),
  sizeOptions: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  staffExtras: z.array(z.enum(PLAN_WIZARD_STAFF_EXTRAS)).max(2).default([]),
});
export type PlanWizardConfig = z.infer<typeof planWizardConfigSchema>;

export function normalizePlanWizardConfig(value: unknown): PlanWizardConfig | null {
  if (value == null) return null;
  const parsed = planWizardConfigSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export type PlanWizardField =
  | { k: "venue"; t: "text"; l: string; ph: string; h: string }
  | { k: "meals"; t: "multi"; l: string; o: readonly string[] }
  | { k: "size"; t: "radio"; l: string; o: readonly string[] }
  | { k: "bf"; t: "radio"; l: string; o: readonly string[] }
  | { k: "food"; t: "radio"; l: string; o: readonly string[] };

const VENUE: PlanWizardField = {
  k: "venue",
  t: "text",
  l: "驗證場域名稱",
  ph: "例如：示範旅宿一館",
  h: "※合約呈現場域名稱。請填名稱，不要填地址。",
};
const meals: PlanWizardField = { k: "meals", t: "multi", l: "申請餐點種類", o: PLAN_WIZARD_MEALS };
const seats: PlanWizardField = { k: "size", t: "radio", l: "座位數", o: ["40人以下", "40人以上"] };

export const PLAN_WIZARD_CATEGORY_CARDS = [
  {
    id: "kitchen" as const,
    name: "Halal廚房",
    description: "如麵包店或中央廚房或工作間,無餐飲內用座位。",
    categoryCode: "CAT_01" as VerificationCategoryCode,
    fields: [meals, VENUE] as PlanWizardField[],
    requiresKitchenStaff: true,
  },
  {
    id: "rest" as const,
    name: "Halal餐廳",
    description: "全菜單僅專穆斯林可以吃的,廚務為全Halal應用。",
    categoryCode: "CAT_01" as VerificationCategoryCode,
    fields: [seats, meals, VENUE] as PlanWizardField[],
    requiresKitchenStaff: true,
  },
  {
    id: "frest" as const,
    name: "穆斯林友善餐廳",
    description: "部分菜單為Halal餐點,廚具設備與Halal餐點備餐有區隔。",
    categoryCode: "CAT_01" as VerificationCategoryCode,
    fields: [seats, meals, VENUE] as PlanWizardField[],
    requiresKitchenStaff: true,
  },
  {
    id: "hotel" as const,
    name: "穆斯林友善旅宿",
    description: "提供穆斯林友善的住宿服務。",
    categoryCode: "CAT_03" as VerificationCategoryCode,
    fields: [
      { k: "size", t: "radio", l: "客房數", o: ["8間以下", "50間以下", "50間以上"] },
      { k: "bf", t: "radio", l: "申請餐點種類", o: ["含早餐", "不含早餐"] },
      VENUE,
    ] as PlanWizardField[],
    requiresKitchenStaff: false,
    requiresLodgingStaff: true,
  },
  {
    id: "env" as const,
    name: "穆斯林友善環境",
    description: "友善公共場所、場域、祈禱室等空間。",
    categoryCode: "CAT_06" as VerificationCategoryCode,
    fields: [VENUE] as PlanWizardField[],
    requiresKitchenStaff: false,
  },
  {
    id: "exp" as const,
    name: "穆斯林友善體驗活動",
    description: "穆斯林友善觀光體驗、手作或文化體驗。",
    categoryCode: "CAT_07" as VerificationCategoryCode,
    fields: [
      { k: "food", t: "radio", l: "申請體驗種類", o: ["含食用品", "不含食用品"] },
      VENUE,
    ] as PlanWizardField[],
    requiresKitchenStaff: false,
  },
  {
    id: "shop" as const,
    name: "穆斯林友善商店",
    description: "至少販售5項Halal產品。",
    categoryCode: "CAT_04" as VerificationCategoryCode,
    fields: [VENUE] as PlanWizardField[],
    requiresKitchenStaff: false,
  },
  {
    id: "travel" as const,
    name: "穆斯林友善旅行社",
    description: "提供穆斯林友善相關行程與接駁服務。",
    categoryCode: "CAT_05" as VerificationCategoryCode,
    fields: [VENUE] as PlanWizardField[],
    requiresKitchenStaff: false,
  },
  {
    id: "prod" as const,
    name: "Halal產品",
    description: "依產品項數填寫中英文名稱。",
    categoryCode: "CAT_02" as VerificationCategoryCode,
    fields: [] as PlanWizardField[],
    requiresKitchenStaff: false,
  },
] as const;

/** 訓練課程／題庫用類別：通識類＋九大驗證類。不通到選方案驗證卡。 */
export const TRAINING_CATEGORY_OPTIONS = [
  {
    id: "general" as const,
    name: "通識類",
    description: "不分驗證類別皆需；通用課程與通用題。",
  },
  ...PLAN_WIZARD_CATEGORY_CARDS.map((card) => ({
    id: card.id,
    name: card.name,
    description: card.description,
  })),
] as const;

export function trainingCategoryLabel(id: string | null | undefined) {
  /** 題庫／課程未填類別視為通識類。 */
  const key = id?.trim() || "general";
  return TRAINING_CATEGORY_OPTIONS.find((item) => item.id === key)?.name ?? key;
}

export function planWizardCardById(id: string) {
  if (id === "general") {
    return {
      id: "general" as const,
      name: "通識類",
      description: "不分驗證類別皆需；通用課程與通用題。",
      categoryCode: "CAT_01" as VerificationCategoryCode,
      fields: [] as PlanWizardField[],
      requiresKitchenStaff: false,
    };
  }
  return PLAN_WIZARD_CATEGORY_CARDS.find((item) => item.id === id) ?? null;
}

export function isPlanWizardPresetCardId(id: string): id is PlanWizardPresetCardId {
  return (PLAN_WIZARD_PRESET_CARD_IDS as readonly string[]).includes(id);
}

/** 自訂類別卡（後台新增）：依 wizardConfig 組細項與人員區塊。 */
export function customPlanWizardCard(input: {
  id: string;
  name: string;
  description: string;
  categoryCode: VerificationCategoryCode;
  config?: PlanWizardConfig | null;
}) {
  const cfg = input.config ?? null;
  const keys = cfg?.detailKeys?.length ? cfg.detailKeys : (["venue"] as PlanWizardDetailKey[]);
  const sizeOptions = cfg?.sizeOptions?.length ? cfg.sizeOptions : ["選項一", "選項二"];
  const sizeLabel = cfg?.sizeLabel?.trim() || "細項";
  const fields: PlanWizardField[] = [];
  for (const key of keys) {
    if (key === "venue") fields.push(VENUE);
    if (key === "meals") fields.push(meals);
    if (key === "size") fields.push({ k: "size", t: "radio", l: sizeLabel, o: sizeOptions });
    if (key === "bf") fields.push({ k: "bf", t: "radio", l: "申請餐點種類", o: ["含早餐", "不含早餐"] });
    if (key === "food") fields.push({ k: "food", t: "radio", l: "申請體驗種類", o: ["含食用品", "不含食用品"] });
  }
  const staffExtras = cfg?.staffExtras ?? [];
  const requiresKitchenStaff =
    staffExtras.includes("kitchen") || input.categoryCode === "CAT_01";
  const requiresLodgingStaff =
    staffExtras.includes("lodging") || input.categoryCode === "CAT_03";
  return {
    id: input.id,
    name: cfg?.cardName?.trim() || input.name,
    description: cfg?.cardDescription?.trim() || input.description,
    categoryCode: input.categoryCode,
    fields,
    requiresKitchenStaff,
    requiresLodgingStaff,
    detailKeys: keys,
    hasProducts: keys.includes("products"),
  };
}

export const planWizardProductItemSchema = z.object({
  zh: z.string().trim().min(1, "請填寫中文產品名").max(200).refine(isMeaningfulContractName, "中文產品名不能只填標點或看不見的字元"),
  en: z.string().trim().min(1, "請填寫英文產品名").max(200).refine(isMeaningfulContractName, "英文產品名不能只填標點或看不見的字元"),
});

/** 本案應考人員。新案由後端依方案角色寫入；舊案可只有姓名、聯絡方式、Email。同一案件信箱不可重複。 */
export const examRosterMemberSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "請填寫應考人員姓名").max(100),
  contact: z.string().trim().max(80).optional().default(""),
  email: z.string().trim().email("應考人員 Email 格式不正確").max(320),
  roleKey: z.enum(["supervisor", "liaison", "kitchenManager", "chef", "roomManager", "extra"]).optional(),
  required: z.boolean().optional(),
});
export type ExamRosterMember = z.infer<typeof examRosterMemberSchema>;

export const examRosterSchema = z.array(examRosterMemberSchema).max(5, "每一案件最多指定 5 名應考人員");

export const planWizardDetailsSchema = z.object({
  venue: z.string().trim().max(300).optional().default(""),
  meals: z.array(z.string()).default([]),
  size: z.string().trim().max(40).optional().default(""),
  bf: z.string().trim().max(40).optional().default(""),
  food: z.string().trim().max(40).optional().default(""),
  products: z.array(planWizardProductItemSchema).max(7).default([]),
  /** 後台自訂欄位值（key → 字串或複選陣列）。 */
  extras: z.record(z.string(), z.union([z.string(), z.array(z.string())])).default({}),
});

export const planWizardIdentitySchema = z.object({
  kind: planWizardIdentityKindSchema,
  groupName: z.string().trim().max(200).optional().default(""),
  groupTaxId: z.string().trim().max(20).optional().default(""),
  priorCertificateNo: z.string().trim().max(80).optional().default(""),
  priorCertificateExpiresOn: z.string().trim().max(40).optional().default(""),
});

export const planWizardOrganizationSchema = z.object({
  organizationName: z.string().trim().min(1, "請填寫單位名稱(中文)").max(200),
  organizationNameEn: z.string().trim().min(1, "請填寫單位名稱(英文)").max(200),
  address: z.string().trim().min(1, "請填寫單位地址(中文)").max(300),
  addressEn: z.string().trim().min(1, "請填寫單位地址(英文)").max(300),
  contactPhone: z.string().trim().min(8).max(30).regex(/^[0-9+\-()\s]{8,30}$/, "電話格式不正確"),
  taxId: z.union([z.literal(""), z.string().trim().regex(/^\d{8}$/, "統一編號為 8 碼數字")]).default(""),
  contactName: z.string().trim().min(1, "請填寫負責人姓名").max(100),
  businessRegistrationName: z.string().trim().max(200).optional().default(""),
  businessRegistrationAddress: z.string().trim().max(300).optional().default(""),
});

/** 示意選方案一次送出：類別卡＋細項＋身分＋單位＋人員。 */
export const selectPlanWizardSchema = z
  .object({
    cardId: planWizardCardIdSchema,
    details: planWizardDetailsSchema,
    identity: planWizardIdentitySchema,
    organization: planWizardOrganizationSchema,
    staff: categoryStaffProfileSchema,
    /** 舊客戶端可省略。新案由後端依方案角色建立必考清單，不採用前端縮減的陣列。 */
    examRoster: examRosterSchema.optional().default([]),
    /** 同一次選方案重試用。寫入後遺失回應時，重送同一代碼只回原案。 */
    clientRequestId: z.string().uuid().optional(),
    /** 兩份電子證明已上傳（前端用既有上傳 API；後端只驗旗標）。 */
    hasBusinessRegistrationDoc: z.boolean(),
    hasIndustryLicenseDoc: z.boolean(),
    /** 續約旅程送出時帶入；後端寫快照並更新 RenewalCase。 */
    renewalCaseId: z.string().uuid().optional(),
    /** 續約模式：單位／人員確認勾選。 */
    orgConfirmed: z.boolean().optional(),
    staffConfirmed: z.boolean().optional(),
    /** 前端計算的異動摘要（後端會再算一次覆寫）。 */
    renewalDiffSummary: z.array(z.string()).max(40).optional(),
  })
  .superRefine((value, ctx) => {
    const preset = planWizardCardById(value.cardId);
    const card = preset ?? (value.cardId
      ? customPlanWizardCard({
        id: value.cardId,
        name: value.cardId,
        description: "",
        categoryCode: "CAT_06",
      })
      : null);
    if (!card) {
      ctx.addIssue({ code: "custom", message: "請選擇驗證類別", path: ["cardId"] });
      return;
    }
    if (value.cardId === "prod") {
      if (value.details.products.length < 1 || value.details.products.length > 7) {
        ctx.addIssue({ code: "custom", message: "請選擇產品項數（1–7）", path: ["details", "products"] });
      }
    } else {
      for (const field of card.fields) {
        if (field.t === "text") {
          const issue = contractNameIssue(value.details.venue, field.l);
          if (issue) ctx.addIssue({ code: "custom", message: issue, path: ["details", "venue"] });
        }
        if (field.t === "multi" && field.k === "meals" && value.details.meals.length === 0) {
          ctx.addIssue({ code: "custom", message: `請選擇${field.l}`, path: ["details", "meals"] });
        }
        if (field.t === "radio" && field.k === "size" && !(value.details.size || "").trim()) {
          ctx.addIssue({ code: "custom", message: `請選擇${field.l}`, path: ["details", "size"] });
        }
        if (field.t === "radio" && field.k === "bf" && !(value.details.bf || "").trim()) {
          ctx.addIssue({ code: "custom", message: `請選擇${field.l}`, path: ["details", "bf"] });
        }
        if (field.t === "radio" && field.k === "food" && !(value.details.food || "").trim()) {
          ctx.addIssue({ code: "custom", message: `請選擇${field.l}`, path: ["details", "food"] });
        }
      }
    }
    const venue = (value.details.venue || "").trim();
    const address = value.organization.address.trim();
    if (venue && address && venue === address) {
      ctx.addIssue({ code: "custom", message: "驗證場域名稱不可與單位地址相同，請填場域名稱", path: ["details", "venue"] });
    }
    if (value.identity.kind === "group") {
      if (!value.identity.groupName.trim()) ctx.addIssue({ code: "custom", message: "請填寫團體或專案名稱", path: ["identity", "groupName"] });
      if (!value.identity.groupTaxId.trim()) ctx.addIssue({ code: "custom", message: "請填寫統一編號", path: ["identity", "groupTaxId"] });
    }
    if (value.identity.kind === "renew") {
      if (!value.renewalCaseId && !value.identity.priorCertificateNo.trim()) {
        ctx.addIssue({ code: "custom", message: "請填寫原案件編號", path: ["identity", "priorCertificateNo"] });
      }
      if (!value.identity.priorCertificateExpiresOn.trim()) {
        ctx.addIssue({ code: "custom", message: "請填寫原合約到期日", path: ["identity", "priorCertificateExpiresOn"] });
      }
      if (value.renewalCaseId) {
        if (!value.orgConfirmed) {
          ctx.addIssue({ code: "custom", message: "請勾選確認單位資料", path: ["orgConfirmed"] });
        }
        if (!value.staffConfirmed) {
          ctx.addIssue({ code: "custom", message: "請勾選確認人員資料", path: ["staffConfirmed"] });
        }
      }
    }
    if (!value.hasBusinessRegistrationDoc) {
      ctx.addIssue({ code: "custom", message: "請上傳公司／商業設立登記影本", path: ["hasBusinessRegistrationDoc"] });
    }
    if (!value.hasIndustryLicenseDoc) {
      ctx.addIssue({ code: "custom", message: "請上傳營業登記證／許可執照影本", path: ["hasIndustryLicenseDoc"] });
    }
  });

export type SelectPlanWizardInput = z.input<typeof selectPlanWizardSchema>;
export type PlanWizardDetails = z.infer<typeof planWizardDetailsSchema>;
export type PlanWizardIdentity = z.infer<typeof planWizardIdentitySchema>;

/** 依示意細項推 sizeMatch（座位數／房數）。 */
export function wizardSizeMatchFor(cardId: string, details: Pick<PlanWizardDetails, "size">): string | null {
  if (cardId === "rest" || cardId === "frest" || cardId === "hotel") {
    return (details.size || "").trim() || null;
  }
  return null;
}

/** 依示意細項對到後台方案名稱（舊資料／無 wizardCardId 時備援；申請端不顯示價目勾選）。 */
export function matchWizardServicePlanName(cardId: PlanWizardCardId | string, details: PlanWizardDetails): string {
  switch (cardId) {
    case "kitchen":
      return "Halal廚房";
    case "rest":
      if (details.size === "40人以上") return "Halal餐廳（容納量 40 人以上）";
      if (details.size === "40人以下") return "Halal餐廳（容納量 40 人以下）";
      return "";
    case "frest":
      if (details.size === "40人以上") return "穆斯林友善餐廳（容納量 40 人以上）";
      if (details.size === "40人以下") return "穆斯林友善餐廳（容納量 40 人以下）";
      return "";
    case "hotel":
      if (details.size === "8間以下") return "穆斯林友善旅宿（民宿）";
      if (details.size === "50間以上") return "穆斯林友善旅宿（旅館 50 間以上）";
      return "穆斯林友善旅宿（旅館 50 間以下）";
    case "env":
      return "穆斯林友善環境";
    case "exp":
      return "穆斯林友善體驗活動";
    case "shop":
      return "穆斯林友善商店";
    case "travel":
      return "穆斯林友善旅行社";
    case "prod":
      return PRODUCT_SERVICE_PLAN_NAME;
    default:
      return "";
  }
}

/** 從方案清單依 wizardCardId＋sizeMatch 對到方案；找不到再備援名稱。 */
export function pickWizardServicePlan<T extends { name: string; wizardCardId?: string | null; sizeMatch?: string | null; isActive?: boolean }>(
  plans: T[],
  cardId: string,
  details: PlanWizardDetails,
): T | null {
  const size = wizardSizeMatchFor(cardId, details);
  const active = plans.filter((item) => item.isActive !== false);
  const byCard = active.filter((item) => item.wizardCardId === cardId);
  if (byCard.length) {
    if (size) {
      const exact = byCard.find((item) => item.sizeMatch === size);
      if (exact) return exact;
      // 有級距但沒有對應方案時，不得改套其他級距或低價方案。
      return null;
    }
    const bare = byCard.find((item) => !item.sizeMatch);
    if (bare) return bare;
    if (byCard[0]) return byCard[0];
  }
  const fallbackName = matchWizardServicePlanName(cardId, details);
  if (!fallbackName) return null;
  return active.find((item) => item.name === fallbackName) ?? null;
}

/** 後台新增方案時，依類別卡建議預設名稱。 */
export function suggestedPlanNameForWizard(cardId: string, sizeMatch: string | null | undefined): string {
  return matchWizardServicePlanName(cardId, {
    venue: "",
    meals: [],
    size: sizeMatch ?? "",
    bf: "",
    food: "",
    products: [],
    extras: {},
  });
}

/** 把示意細項轉成合約勾選 key，供快照／發約帶入。 */
export function verificationChecksFromWizard(cardId: PlanWizardCardId, details: PlanWizardDetails): Record<string, boolean> {
  const checks: Record<string, boolean> = {};
  const mealSet = new Set(details.meals);
  const mealChecks = {
    checkMealBreakfast: mealSet.has("早餐"),
    checkMealLunch: mealSet.has("午餐"),
    checkMealDinner: mealSet.has("晚餐"),
    checkMealDrink: mealSet.has("飲品"),
    checkMealSnack: mealSet.has("點心"),
  };

  if (cardId === "kitchen") {
    checks.checkHalalKitchen = true;
    checks.checkFullHalalKitchen = true;
    Object.assign(checks, mealChecks);
  }
  if (cardId === "rest") {
    checks.checkHalalRestaurant = true;
    checks.checkFullHalalKitchen = true;
    checks.checkRestaurantRestroom = true;
    Object.assign(checks, mealChecks);
  }
  if (cardId === "frest") {
    checks.checkMuslimFriendlyRestaurant = true;
    checks.checkPartialKitchen = true;
    checks.checkRestaurantRestroom = true;
    Object.assign(checks, mealChecks);
  }
  if (cardId === "hotel") {
    if (details.bf === "含早餐") {
      checks.lodgingWithBreakfast = true;
      checks.itemBreakfast = true;
    } else {
      checks.lodgingWithoutBreakfast = true;
    }
    checks.itemGuestRoom = true;
  }
  if (cardId === "env") checks.checkEnvironment = true;
  if (cardId === "exp") {
    checks.checkExperience = true;
    if (details.food === "含食用品") checks.checkExperienceWithFood = true;
    else checks.checkExperienceWithoutFood = true;
  }
  if (cardId === "shop") checks.checkShop = true;
  if (cardId === "prod") {
    const n = Math.min(7, Math.max(1, details.products.length));
    checks[`productCount${n}`] = true;
    // 示意未分食品／非食品；預設食品，承辦可於後續調整。
    checks.productFood = true;
  }
  return checks;
}

export function planWizardSummaryLabel(cardId: PlanWizardCardId, details: PlanWizardDetails, displayName?: string): string {
  const card = planWizardCardById(cardId);
  const name = displayName?.trim() || card?.name || cardId;
  if (cardId === "prod" || (!card && details.products.length)) return `${name}(${details.products.length} 項)`;
  if (cardId === "hotel" && details.size) return `${name}(客房數 ${details.size})`;
  if ((cardId === "rest" || cardId === "frest") && details.size) return `${name}(座位數 ${details.size})`;
  if (details.size) return `${name}(${details.size})`;
  return name;
}

/**
 * 畫面顯示用驗證類別名稱。
 * CAT_01／CAT_03 等多卡共用同一官方類別時，優先用選方案卡／申請項目／付款快照，避免 Halal廚房被顯示成「穆斯林友善餐廳」。
 */
export function verificationSubtypeLabel(input: {
  categoryCode?: string | null;
  categoryName?: string | null;
  applyType?: string | null;
  wizardCardId?: string | null;
  planSummaryLabel?: string | null;
  planName?: string | null;
  verificationChecks?: Record<string, boolean | undefined> | null;
}): string {
  const summary = input.planSummaryLabel?.trim();
  if (summary) return summary;

  const cardId = (input.wizardCardId ?? "").trim();
  if (cardId) {
    const card = planWizardCardById(cardId);
    if (card?.name) return card.name;
  }

  const checks = input.verificationChecks ?? {};
  if (checks.checkHalalKitchen && !checks.checkHalalRestaurant && !checks.checkMuslimFriendlyRestaurant) {
    return "Halal廚房";
  }
  if (checks.checkHalalRestaurant) return "Halal餐廳";
  if (checks.checkMuslimFriendlyRestaurant) return "穆斯林友善餐廳";
  if (checks.lodgingWithBreakfast) return "穆斯林友善旅宿（含早餐）";
  if (checks.lodgingWithoutBreakfast) return "穆斯林友善旅宿（不含早餐）";

  const applyType = (input.applyType ?? "").trim();
  if (applyType === "halal_kitchen") return "Halal廚房";
  if (applyType === "halal_restaurant") return "Halal餐廳";
  if (applyType === "friendly_restaurant") return "穆斯林友善餐廳";
  if (applyType === "with_breakfast") return "穆斯林友善旅宿（含早餐）";
  if (applyType === "without_breakfast") return "穆斯林友善旅宿（不含早餐）";

  const planName = input.planName?.trim();
  if (planName) {
    if (planName === "Halal廚房" || planName.startsWith("Halal廚房")) return "Halal廚房";
    if (planName.startsWith("Halal餐廳")) return "Halal餐廳";
    if (planName.startsWith("穆斯林友善餐廳")) return "穆斯林友善餐廳";
    return planName;
  }

  return input.categoryName?.trim() || input.categoryCode || "—";
}

export function planWizardIdentityLabel(kind: PlanWizardIdentityKind): string {
  return PLAN_WIZARD_IDENTITY_OPTIONS.find((item) => item.id === kind)?.label ?? kind;
}

/** 後台可完整編輯的業者細項欄位（含選項格子）。 */
export const planWizardEditableFieldTypeSchema = z.enum(["text", "multi", "radio", "products"]);
export type PlanWizardEditableFieldType = z.infer<typeof planWizardEditableFieldTypeSchema>;

export const planWizardEditableFieldSchema = z.object({
  id: z.string().trim().min(1).max(40),
  key: z
    .string()
    .trim()
    .min(1, "請填欄位代碼")
    .max(40)
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "欄位代碼須英文字母開頭"),
  type: planWizardEditableFieldTypeSchema,
  label: z.string().trim().min(1, "請填欄位名稱").max(80),
  placeholder: z.string().trim().max(120).optional().default(""),
  hint: z.string().trim().max(200).optional().default(""),
  options: z.array(z.string().trim().min(1).max(40)).max(24).default([]),
});
export type PlanWizardEditableField = z.infer<typeof planWizardEditableFieldSchema>;

const planWizardCategoryObjectSchema = z.object({
  slug: planWizardCardIdSchema,
  name: z.string().trim().min(1, "請填類別名稱").max(80),
  description: z.string().trim().max(500).default(""),
  categoryCode: z.enum(["CAT_01", "CAT_02", "CAT_03", "CAT_04", "CAT_05", "CAT_06", "CAT_07"]),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
  fields: z.array(planWizardEditableFieldSchema).max(20).default([]),
  requireKitchenStaff: z.boolean().default(false),
  requireLodgingStaff: z.boolean().default(false),
});

function refineWizardCategoryFields(
  value: z.infer<typeof planWizardCategoryObjectSchema>,
  ctx: z.RefinementCtx,
) {
  const keys = new Set<string>();
  for (const [index, field] of value.fields.entries()) {
    if (keys.has(field.key)) {
      ctx.addIssue({ code: "custom", message: `欄位代碼重複：${field.key}`, path: ["fields", index, "key"] });
    }
    keys.add(field.key);
    if ((field.type === "multi" || field.type === "radio") && field.options.length < 1) {
      ctx.addIssue({ code: "custom", message: "單選／複選至少要有一個選項", path: ["fields", index, "options"] });
    }
    if (field.type === "products" && field.key !== "products") {
      ctx.addIssue({ code: "custom", message: "產品明細欄位代碼請用 products", path: ["fields", index, "key"] });
    }
  }
}

export const planWizardCategoryWriteSchema = planWizardCategoryObjectSchema.superRefine(refineWizardCategoryFields);

export const planWizardCategoryUpdateSchema = planWizardCategoryObjectSchema
  .extend({ expectedVersion: z.number().int().positive() })
  .superRefine(refineWizardCategoryFields);

export const planWizardCategoryItemSchema = planWizardCategoryObjectSchema.extend({
  id: z.string().uuid(),
  version: z.number().int(),
  updatedAt: z.string().datetime(),
});

export type PlanWizardCategoryWrite = z.infer<typeof planWizardCategoryWriteSchema>;
export type PlanWizardCategoryUpdate = z.infer<typeof planWizardCategoryUpdateSchema>;
export type PlanWizardCategoryItem = z.infer<typeof planWizardCategoryItemSchema>;

const KNOWN_DETAIL_KEYS = new Set(["venue", "meals", "size", "bf", "food", "products"]);

const PLAN_WIZARD_BREAKFAST = new Set(["含早餐", "不含早餐"]);
const PLAN_WIZARD_FOOD = new Set(["含食用品", "不含食用品"]);

/** 從付款快照還原上期選方案細項。舊單沒有獨立早餐／食用品欄時，依規模字串與驗證勾選回推。 */
export function restoreWizardDetailsFromSnapshot(snap: {
  wizardCardId?: string | null;
  sizeLabel?: string | null;
  size?: string | null;
  bf?: string | null;
  food?: string | null;
  meals?: string[] | null;
  venueName?: string | null;
  productItems?: Array<{ zh: string; en: string }> | null;
  extras?: Record<string, string | string[]> | null;
  wizardExtras?: Record<string, string | string[]> | null;
  verificationChecks?: Record<string, boolean | undefined> | null;
} | null | undefined): {
  venue: string;
  meals: string[];
  size: string;
  bf: string;
  food: string;
  products: Array<{ zh: string; en: string }>;
  extras: Record<string, string | string[]>;
} {
  const sizeLabel = String(snap?.sizeLabel ?? "").trim();
  const checks = snap?.verificationChecks ?? {};
  let size = String(snap?.size ?? "").trim();
  let bf = String(snap?.bf ?? "").trim();
  let food = String(snap?.food ?? "").trim();
  if (!size && sizeLabel && !PLAN_WIZARD_BREAKFAST.has(sizeLabel) && !PLAN_WIZARD_FOOD.has(sizeLabel)) {
    size = sizeLabel.split(/[／/]/)[0]?.trim() || "";
  }
  if (!bf) {
    if (PLAN_WIZARD_BREAKFAST.has(sizeLabel)) bf = sizeLabel;
    else if (checks.lodgingWithBreakfast) bf = "含早餐";
    else if (checks.lodgingWithoutBreakfast) bf = "不含早餐";
  }
  if (!food) {
    if (PLAN_WIZARD_FOOD.has(sizeLabel)) food = sizeLabel;
    else if (checks.checkExperienceWithFood) food = "含食用品";
    else if (checks.checkExperienceWithoutFood) food = "不含食用品";
  }
  const extras = snap?.wizardExtras ?? snap?.extras ?? {};
  return {
    venue: String(snap?.venueName ?? "").trim(),
    meals: snap?.meals ?? [],
    size,
    bf,
    food,
    products: snap?.productItems ?? [],
    extras: extras && typeof extras === "object" ? extras : {},
  };
}

/** 把示意九卡轉成可編輯欄位列（種子／後台初始用）。 */
export function seedPlanWizardEditableFields(
  card: (typeof PLAN_WIZARD_CATEGORY_CARDS)[number],
): PlanWizardEditableField[] {
  if (card.id === "prod") {
    return [{
      id: "fld-products",
      key: "products",
      type: "products",
      label: "Halal 產品驗證項目",
      placeholder: "",
      hint: "依產品項數填寫中英文名稱",
      options: [],
    }];
  }
  return card.fields.map((field, index) => {
    if (field.t === "text") {
      return {
        id: `fld-${card.id}-${index}`,
        key: field.k,
        type: "text" as const,
        label: field.l,
        placeholder: field.ph,
        hint: field.h,
        options: [],
      };
    }
    return {
      id: `fld-${card.id}-${index}`,
      key: field.k,
      type: field.t,
      label: field.l,
      placeholder: "",
      hint: "",
      options: [...field.o],
    };
  });
}

export function defaultPlanWizardCategorySeeds(): Array<Omit<PlanWizardCategoryItem, "id" | "version" | "updatedAt">> {
  return PLAN_WIZARD_CATEGORY_CARDS.map((card, index) => ({
    slug: card.id,
    name: card.name,
    description: card.description,
    categoryCode: card.categoryCode,
    sortOrder: index + 1,
    isActive: true,
    fields: seedPlanWizardEditableFields(card),
    requireKitchenStaff: planWizardCardNeedsKitchenStaff(card.id),
    requireLodgingStaff: planWizardCardNeedsLodgingStaff(card.id),
  }));
}

export function normalizePlanWizardEditableFields(value: unknown): PlanWizardEditableField[] {
  if (!Array.isArray(value)) return [];
  const out: PlanWizardEditableField[] = [];
  for (const raw of value) {
    const parsed = planWizardEditableFieldSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

/** 業者畫面／驗證：依可編輯欄位定義檢查 details。 */
export function validateDetailsAgainstEditableFields(
  fields: PlanWizardEditableField[],
  details: PlanWizardDetails,
): Array<{ path: string; message: string }> {
  const issues: Array<{ path: string; message: string }> = [];
  for (const field of fields) {
    if (field.type === "products") {
      if (!details.products.length || details.products.some((item) => !isMeaningfulContractName(item.zh) || !isMeaningfulContractName(item.en))) {
        issues.push({ path: "details.products", message: "每項產品的中英文名稱都需填寫，且不能只填標點" });
      }
      continue;
    }
    const known = KNOWN_DETAIL_KEYS.has(field.key);
    const raw = known
      ? (field.key === "meals" ? details.meals : (details as Record<string, unknown>)[field.key])
      : details.extras?.[field.key];
    if (field.type === "text") {
      if (!(typeof raw === "string" && isMeaningfulContractName(raw))) {
        issues.push({ path: `details.${field.key}`, message: contractNameIssue(typeof raw === "string" ? raw : "", field.label) ?? `請填寫${field.label}` });
      }
    } else if (field.type === "multi") {
      if (!Array.isArray(raw) || raw.length === 0) {
        issues.push({ path: `details.${field.key}`, message: `請選擇${field.label}` });
      }
    } else if (field.type === "radio") {
      if (!(typeof raw === "string" && raw.trim())) {
        issues.push({ path: `details.${field.key}`, message: `請選擇${field.label}` });
      }
    }
  }
  return issues;
}

const LEGACY_VENUE_PLACEHOLDER = "○○○○○(地址)";
const VENUE_NAME_PLACEHOLDER = "例如：示範旅宿一館";
const LEGACY_VENUE_HINT = "※合約呈現場域名稱";
const VENUE_NAME_HINT = "※合約呈現場域名稱。請填名稱，不要填地址。";

function venueDisplayPlaceholder(placeholder: string | undefined) {
  const value = (placeholder || "").trim();
  if (!value || value === LEGACY_VENUE_PLACEHOLDER || value.includes("地址")) return VENUE_NAME_PLACEHOLDER;
  return value;
}

function venueDisplayHint(hint: string | undefined) {
  const value = (hint || "").trim();
  if (!value || value === LEGACY_VENUE_HINT) return VENUE_NAME_HINT;
  return value;
}

/** 把可編輯欄位轉成業者精靈顯示用 fields。 */
export function editableFieldsToWizardView(fields: PlanWizardEditableField[]): Array<{
  k: string;
  t: "text" | "multi" | "radio" | "products";
  l: string;
  ph?: string;
  h?: string;
  o?: string[];
}> {
  return fields.map((field) => {
    if (field.type === "text") {
      const isVenue = field.key === "venue";
      return {
        k: field.key,
        t: "text" as const,
        l: field.label,
        ph: isVenue ? venueDisplayPlaceholder(field.placeholder) : (field.placeholder || ""),
        h: isVenue ? venueDisplayHint(field.hint) : (field.hint || ""),
      };
    }
    if (field.type === "products") {
      return { k: "products", t: "products" as const, l: field.label, h: field.hint || "" };
    }
    return { k: field.key, t: field.type, l: field.label, o: field.options };
  });
}

export function sizeOptionsFromEditableFields(fields: PlanWizardEditableField[]): string[] {
  const size = fields.find((field) => field.key === "size" && field.type === "radio");
  return size ? [...size.options] : [];
}
