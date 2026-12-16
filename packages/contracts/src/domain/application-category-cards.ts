/**
 * 申請表身分＝選方案類別卡。
 * CAT_01 拆成廚房／餐廳／友善三張申請表；合約／證書／人員仍對回基礎 CAT_01～07。
 */
import { PLAN_WIZARD_CATEGORY_CARDS } from "./plan-selection-wizard";

/** 申請類別 code（一卡一列；廚房家族用 CAT_01K／R／F）。 */
export type ApplicationCategoryCode =
  | "CAT_01K"
  | "CAT_01R"
  | "CAT_01F"
  | "CAT_02"
  | "CAT_03"
  | "CAT_04"
  | "CAT_05"
  | "CAT_06"
  | "CAT_07";

export type VerificationBaseCategoryCode =
  | "CAT_01"
  | "CAT_02"
  | "CAT_03"
  | "CAT_04"
  | "CAT_05"
  | "CAT_06"
  | "CAT_07";

export const APPLICATION_CATEGORY_CARD_SPECS = [
  {
    code: "CAT_01K" as const,
    wizardCardId: "kitchen" as const,
    name: "Halal廚房",
    description: "如麵包店或中央廚房或工作間，無餐飲內用座位。",
    displayOrder: 1,
    baseCode: "CAT_01" as const,
    applyType: "halal_kitchen" as const,
  },
  {
    code: "CAT_01R" as const,
    wizardCardId: "rest" as const,
    name: "Halal餐廳",
    description: "全菜單僅供穆斯林可食用，廚務為全 Halal。",
    displayOrder: 2,
    baseCode: "CAT_01" as const,
    applyType: "halal_restaurant" as const,
  },
  {
    code: "CAT_01F" as const,
    wizardCardId: "frest" as const,
    name: "穆斯林友善餐廳",
    description: "部分菜單為 Halal，廚具設備與 Halal 備餐有區隔。",
    displayOrder: 3,
    baseCode: "CAT_01" as const,
    applyType: "friendly_restaurant" as const,
  },
  {
    code: "CAT_03" as const,
    wizardCardId: "hotel" as const,
    name: "穆斯林友善旅宿",
    description: "朝拜方向、淨下設施、友善早餐或祈禱空間等服務。",
    displayOrder: 4,
    baseCode: "CAT_03" as const,
    applyType: null,
  },
  {
    code: "CAT_06" as const,
    wizardCardId: "env" as const,
    name: "穆斯林友善環境",
    description: "祈禱室、洗手間與中英文指引標示。",
    displayOrder: 5,
    baseCode: "CAT_06" as const,
    applyType: null,
  },
  {
    code: "CAT_07" as const,
    wizardCardId: "exp" as const,
    name: "穆斯林友善體驗活動",
    description: "中英文活動清單、價格與合規材料。",
    displayOrder: 6,
    baseCode: "CAT_07" as const,
    applyType: null,
  },
  {
    code: "CAT_04" as const,
    wizardCardId: "shop" as const,
    name: "穆斯林友善商店",
    description: "Halal 商品專區與至少五樣商品清單。",
    displayOrder: 7,
    baseCode: "CAT_04" as const,
    applyType: null,
  },
  {
    code: "CAT_05" as const,
    wizardCardId: "travel" as const,
    name: "穆斯林友善旅行社",
    description: "中英文穆斯林遊程與驗證場域安排。",
    displayOrder: 8,
    baseCode: "CAT_05" as const,
    applyType: null,
  },
  {
    code: "CAT_02" as const,
    wizardCardId: "prod" as const,
    name: "穆斯林友善產品",
    description: "Halal 產品：配方原料、製程管控與包裝標示。",
    displayOrder: 9,
    baseCode: "CAT_02" as const,
    applyType: null,
  },
] as const;

type CategoryCardSpec = (typeof APPLICATION_CATEGORY_CARD_SPECS)[number];
const byWizardCard = new Map<string, CategoryCardSpec>(
  APPLICATION_CATEGORY_CARD_SPECS.map((item) => [item.wizardCardId, item]),
);
const byCode = new Map<string, CategoryCardSpec>(
  APPLICATION_CATEGORY_CARD_SPECS.map((item) => [item.code, item]),
);

/** 合約／證書／人員資料用的基礎 CAT（CAT_01K → CAT_01）。舊碼 CAT_01 亦回 CAT_01。 */
export function baseVerificationCategoryCode(code: string | null | undefined): VerificationBaseCategoryCode | string {
  const raw = (code ?? "").trim();
  if (!raw) return raw;
  if (raw === "CAT_01") return "CAT_01";
  const spec = byCode.get(raw);
  if (spec) return spec.baseCode;
  if (/^CAT_0[1-7]$/.test(raw)) return raw as VerificationBaseCategoryCode;
  return raw;
}

export function applicationCategorySpecForWizardCard(wizardCardId: string | null | undefined) {
  if (!wizardCardId) return null;
  return byWizardCard.get(wizardCardId) ?? null;
}

export function applicationCategorySpecForCode(code: string | null | undefined) {
  if (!code) return null;
  if (code === "CAT_01") return byWizardCard.get("frest") ?? null;
  return byCode.get(code) ?? null;
}

export function wizardCardIdForApplicationCategory(code: string | null | undefined): string | null {
  return applicationCategorySpecForCode(code)?.wizardCardId ?? null;
}

export function applyTypeForWizardCard(wizardCardId: string | null | undefined): string | null {
  return applicationCategorySpecForWizardCard(wizardCardId)?.applyType ?? null;
}

/** 表單定義仍用基礎 CAT（三張餐廳表共用 CAT_01 欄位骨架）。 */
export function formDefinitionCategoryCode(code: string | null | undefined): string {
  return baseVerificationCategoryCode(code);
}

/** 舊 CAT_01 案件依 applyType／勾選對回卡。 */
export function resolveWizardCardIdFromLegacy(input: {
  categoryCode?: string | null;
  wizardCardId?: string | null;
  applyType?: string | null;
  verificationChecks?: Record<string, boolean | undefined> | null;
}): string | null {
  const fromSnap = (input.wizardCardId ?? "").trim();
  if (fromSnap && byWizardCard.has(fromSnap)) return fromSnap;
  const applyType = (input.applyType ?? "").trim();
  if (applyType === "halal_kitchen") return "kitchen";
  if (applyType === "halal_restaurant") return "rest";
  if (applyType === "friendly_restaurant") return "frest";
  if (applyType === "with_breakfast" || applyType === "without_breakfast") return "hotel";
  if (applyType === "food" || applyType === "non_food") return "prod";
  const checks = input.verificationChecks ?? {};
  if (checks.checkHalalKitchen && !checks.checkHalalRestaurant && !checks.checkMuslimFriendlyRestaurant) return "kitchen";
  if (checks.checkHalalRestaurant) return "rest";
  if (checks.checkMuslimFriendlyRestaurant) return "frest";
  if (checks.lodgingWithBreakfast || checks.lodgingWithoutBreakfast) return "hotel";
  if (checks.checkEnvironment) return "env";
  if (checks.checkExperience || checks.checkExperienceWithFood || checks.checkExperienceWithoutFood) return "exp";
  if (checks.checkShop) return "shop";
  const fromCode = applicationCategorySpecForCode(input.categoryCode);
  if (fromCode) return fromCode.wizardCardId;
  const base = baseVerificationCategoryCode(input.categoryCode);
  const fromBase = APPLICATION_CATEGORY_CARD_SPECS.find((item) => item.baseCode === base && item.code === base);
  if (fromBase) return fromBase.wizardCardId;
  if (base === "CAT_01") return "frest";
  const card = PLAN_WIZARD_CATEGORY_CARDS.find((item) => item.categoryCode === base);
  return card?.id ?? null;
}

/** 付款／方案 → 申請表 code（一卡一碼；無卡時回傳原 categoryCode）。 */
export function resolveApplicationCategoryCode(input: {
  categoryCode?: string | null;
  wizardCardId?: string | null;
  applyType?: string | null;
  verificationChecks?: Record<string, boolean | undefined> | null;
}): string | null {
  const cardId = resolveWizardCardIdFromLegacy(input);
  if (cardId) {
    const spec = applicationCategorySpecForWizardCard(cardId);
    if (spec) return spec.code;
  }
  const raw = (input.categoryCode ?? "").trim();
  return raw || null;
}

/** 人員資料 map 鍵：廚房家族仍共用基礎 CAT_01（選方案寫入）。 */
export function categoryStaffLookupKeys(code: string): string[] {
  const base = baseVerificationCategoryCode(code);
  if (code === base) return [code];
  return [code, base];
}
