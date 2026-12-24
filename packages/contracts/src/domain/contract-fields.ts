import { baseVerificationCategoryCode } from "./application-category-cards";

/** 範本編輯器可插入的黃底可填欄位（發出時由管理員表單帶入）。 */
export const CONTRACT_FIELD_DEFS = [
  { key: "siteName", label: "驗證場域名稱" },
  { key: "feeAmount", label: "費用總金額" },
  { key: "partyBName", label: "乙方名稱" },
  { key: "partyBAddress", label: "乙方地址" },
  { key: "partyBOwner", label: "乙方負責人" },
  { key: "partyBTaxId", label: "乙方統一編號" },
  { key: "contractNo", label: "合約編號" },
  { key: "issuedOn", label: "發出日期" },
  { key: "signYear", label: "簽約年" },
  { key: "signMonth", label: "簽約月" },
  { key: "signDay", label: "簽約日" },
  // 驗證類別勾選（對應合約表格左側框）
  { key: "checkHalalKitchen", label: "Halal廚房勾選", kind: "checkbox" as const },
  { key: "checkHalalRestaurant", label: "Halal餐廳勾選", kind: "checkbox" as const },
  { key: "checkMuslimFriendlyRestaurant", label: "穆斯林友善餐廳勾選", kind: "checkbox" as const },
  { key: "checkMealBreakfast", label: "早餐勾選", kind: "checkbox" as const },
  { key: "checkMealLunch", label: "午餐勾選", kind: "checkbox" as const },
  { key: "checkMealDinner", label: "晚餐勾選", kind: "checkbox" as const },
  { key: "checkMealDrink", label: "飲品勾選", kind: "checkbox" as const },
  { key: "checkMealSnack", label: "點心勾選", kind: "checkbox" as const },
  { key: "checkFullHalalKitchen", label: "全Halal廚房勾選", kind: "checkbox" as const },
  { key: "checkPartialKitchen", label: "部分專區廚房勾選", kind: "checkbox" as const },
  { key: "checkRestaurantRestroom", label: "餐廳洗手間勾選", kind: "checkbox" as const },
  { key: "lodgingWithBreakfast", label: "旅宿含早餐勾選", kind: "checkbox" as const },
  { key: "lodgingWithoutBreakfast", label: "旅宿不含早餐勾選", kind: "checkbox" as const },
  { key: "itemBreakfast", label: "旅宿早餐項目勾選", kind: "checkbox" as const },
  { key: "itemGuestRoom", label: "旅宿客房項目勾選", kind: "checkbox" as const },
  { key: "checkExperience", label: "體驗活動勾選", kind: "checkbox" as const },
  { key: "checkExperienceWithFood", label: "體驗含食用品勾選", kind: "checkbox" as const },
  { key: "checkExperienceWithoutFood", label: "體驗不含食用品勾選", kind: "checkbox" as const },
  { key: "checkEnvironment", label: "穆斯林友善環境勾選", kind: "checkbox" as const },
  { key: "checkShop", label: "穆斯林友善商店勾選", kind: "checkbox" as const },
  { key: "productFood", label: "產品食品勾選", kind: "checkbox" as const },
  { key: "productNonFood", label: "產品非食品勾選", kind: "checkbox" as const },
  { key: "productCount1", label: "產品一項勾選", kind: "checkbox" as const },
  { key: "productCount2", label: "產品二項勾選", kind: "checkbox" as const },
  { key: "productCount3", label: "產品三項勾選", kind: "checkbox" as const },
  { key: "productCount4", label: "產品四項勾選", kind: "checkbox" as const },
  { key: "productCount5", label: "產品五項勾選", kind: "checkbox" as const },
  { key: "productCount6", label: "產品六項勾選", kind: "checkbox" as const },
  { key: "productCount7", label: "產品七項勾選", kind: "checkbox" as const },
  { key: "productNameZh1", label: "契約產品1中文" },
  { key: "productNameEn1", label: "契約產品1英文" },
  { key: "productNameZh2", label: "契約產品2中文" },
  { key: "productNameEn2", label: "契約產品2英文" },
  { key: "productNameZh3", label: "契約產品3中文" },
  { key: "productNameEn3", label: "契約產品3英文" },
  { key: "productNameZh4", label: "契約產品4中文" },
  { key: "productNameEn4", label: "契約產品4英文" },
  { key: "productNameZh5", label: "契約產品5中文" },
  { key: "productNameEn5", label: "契約產品5英文" },
  { key: "productNameZh6", label: "契約產品6中文" },
  { key: "productNameEn6", label: "契約產品6英文" },
  { key: "productNameZh7", label: "契約產品7中文" },
  { key: "productNameEn7", label: "契約產品7英文" },
] as const;

export const PRODUCT_COUNT_KEYS = [
  "productCount1",
  "productCount2",
  "productCount3",
  "productCount4",
  "productCount5",
  "productCount6",
  "productCount7",
] as const;

export function productCountFromChecks(checks: Record<string, boolean | undefined>) {
  for (let n = 7; n >= 1; n -= 1) {
    if (checks[`productCount${n}`]) return n;
  }
  return 0;
}

/** 合約範本收款變數。編輯器插入 {{bankName}} 這類標記，發約時依繳費單快照或全域設定帶入。 */
export const CONTRACT_REMITTANCE_FIELD_DEFS = [
  { key: "bankName", label: "銀行名稱", token: "{{bankName}}" },
  { key: "branchName", label: "分行名稱", token: "{{branchName}}" },
  { key: "bankCode", label: "銀行代碼", token: "{{bankCode}}" },
  { key: "accountNo", label: "銀行帳號", token: "{{accountNo}}" },
  { key: "accountName", label: "收款戶名", token: "{{accountName}}" },
] as const;

export const CONTRACT_REMITTANCE_REQUIRED_KEYS = ["bankName", "accountNo", "accountName"] as const;

export type ContractFieldKey = (typeof CONTRACT_FIELD_DEFS)[number]["key"];
export type ContractRemittanceFieldKey = (typeof CONTRACT_REMITTANCE_FIELD_DEFS)[number]["key"];

export function contractFieldLabel(key: string): string {
  return CONTRACT_FIELD_DEFS.find((item) => item.key === key)?.label
    ?? CONTRACT_REMITTANCE_FIELD_DEFS.find((item) => item.key === key)?.label
    ?? key;
}

export function isContractRemittanceField(key: string): boolean {
  return CONTRACT_REMITTANCE_FIELD_DEFS.some((item) => item.key === key);
}

export function isContractCheckboxField(key: string): boolean {
  return CONTRACT_FIELD_DEFS.some((item) => item.key === key && "kind" in item && item.kind === "checkbox");
}

const CONTRACT_DATE_FIELD_KEYS = new Set(["issuedOn", "signYear", "signMonth", "signDay"]);

export function isContractDateField(key: string): boolean {
  return CONTRACT_DATE_FIELD_KEYS.has(key);
}

/** 黃底欄可見文字若只是英文 key 或 {{key}}，視為未填。 */
export function isUnresolvedContractFieldText(key: string, text: string | null | undefined): boolean {
  const value = (text ?? "").replace(/\u00a0/g, " ").trim();
  if (!value) return true;
  if (value === key) return true;
  if (value === `{{${key}}}`) return true;
  return false;
}

/**
 * 空白約未填欄的顯示文字。
 * 日期欄用全形空白占位，避免 PDF／預覽露出 issuedOn、signYear 這類 key。
 */
export function blankContractFieldDisplay(key: string): string {
  if (key === "signYear" || key === "signMonth" || key === "signDay") return "　";
  return "";
}

/** 發出合約表單上的驗證項目勾選（不含旅宿四項，旅宿另列）。 */
export const CONTRACT_CATEGORY_CHECKBOXES = [
  { key: "checkHalalKitchen", label: "Halal廚房" },
  { key: "checkHalalRestaurant", label: "Halal餐廳" },
  { key: "checkMuslimFriendlyRestaurant", label: "穆斯林友善餐廳" },
  { key: "checkMealBreakfast", label: "早餐" },
  { key: "checkMealLunch", label: "午餐" },
  { key: "checkMealDinner", label: "晚餐" },
  { key: "checkMealDrink", label: "飲品" },
  { key: "checkMealSnack", label: "點心" },
  { key: "checkFullHalalKitchen", label: "全Halal廚房" },
  { key: "checkPartialKitchen", label: "部分專區廚房" },
  { key: "checkRestaurantRestroom", label: "餐廳洗手間" },
  { key: "checkExperience", label: "穆斯林友善體驗活動" },
  { key: "checkExperienceWithFood", label: "體驗含食用品" },
  { key: "checkExperienceWithoutFood", label: "體驗不含食用品" },
  { key: "checkEnvironment", label: "穆斯林友善環境" },
  { key: "checkShop", label: "穆斯林友善商店" },
] as const;

/** 依合約表格分組：類別／細項分開勾選，避免全部混在一起。 */
export const CONTRACT_CHECKBOX_GROUPS = [
  {
    id: "restaurant",
    title: "餐廳／廚房",
    categoryCode: "CAT_01" as const,
    items: [
      { key: "checkHalalKitchen", label: "Halal廚房" },
      { key: "checkHalalRestaurant", label: "Halal餐廳" },
      { key: "checkMuslimFriendlyRestaurant", label: "穆斯林友善餐廳" },
      { key: "checkMealBreakfast", label: "早餐" },
      { key: "checkMealLunch", label: "午餐" },
      { key: "checkMealDinner", label: "晚餐" },
      { key: "checkMealDrink", label: "飲品" },
      { key: "checkMealSnack", label: "點心" },
      { key: "checkFullHalalKitchen", label: "全Halal廚房" },
      { key: "checkPartialKitchen", label: "部分專區廚房" },
      { key: "checkRestaurantRestroom", label: "餐廳洗手間" },
    ],
  },
  {
    id: "lodging",
    title: "穆斯林友善旅宿",
    categoryCode: "CAT_03" as const,
    items: [
      { key: "lodgingWithBreakfast", label: "含早餐" },
      { key: "lodgingWithoutBreakfast", label: "不含早餐" },
      { key: "itemBreakfast", label: "早餐項目" },
      { key: "itemGuestRoom", label: "客房項目" },
    ],
  },
  {
    id: "experience",
    title: "穆斯林友善體驗活動",
    categoryCode: "CAT_07" as const,
    items: [
      { key: "checkExperience", label: "體驗活動" },
      { key: "checkExperienceWithFood", label: "含食用品" },
      { key: "checkExperienceWithoutFood", label: "不含食用品" },
    ],
  },
  {
    id: "environment",
    title: "穆斯林友善環境",
    categoryCode: "CAT_06" as const,
    items: [{ key: "checkEnvironment", label: "友善環境" }],
  },
  {
    id: "shop",
    title: "穆斯林友善商店",
    categoryCode: "CAT_04" as const,
    items: [{ key: "checkShop", label: "友善商店" }],
  },
  {
    id: "productKind",
    title: "產品類型（擇一）",
    categoryCode: "CAT_02" as const,
    items: [
      { key: "productFood", label: "食品" },
      { key: "productNonFood", label: "非食品" },
    ],
  },
  {
    id: "product",
    title: "驗證項目（1～7 項擇一）",
    categoryCode: "CAT_02" as const,
    items: [
      { key: "productCount1", label: "驗證項目 1 項" },
      { key: "productCount2", label: "驗證項目 2 項" },
      { key: "productCount3", label: "驗證項目 3 項" },
      { key: "productCount4", label: "驗證項目 4 項" },
      { key: "productCount5", label: "驗證項目 5 項" },
      { key: "productCount6", label: "驗證項目 6 項" },
      { key: "productCount7", label: "驗證項目 7 項" },
    ],
  },
] as const;

/** 舊付款方案名稱後援：判斷產品類型。先比對非食品，避免「食品」子字串誤判。 */
export function productApplyTypeFromPlanName(planName: string | null | undefined): "food" | "non_food" | null {
  const name = (planName ?? "").trim();
  if (!name) return null;
  if (name === "非食品" || name.includes("非食品")) return "non_food";
  if (name === "食品" || name.includes("（食品）")) return "food";
  return null;
}

/** 合約勾選互斥：旅宿含／不含早餐；體驗含／不含食用品；產品食品／非食品；產品項數只能擇一。 */
export const CONTRACT_CHECK_EXCLUSIVE: ReadonlyArray<readonly [string, string]> = [
  ["lodgingWithBreakfast", "lodgingWithoutBreakfast"],
  ["checkExperienceWithFood", "checkExperienceWithoutFood"],
  ["productFood", "productNonFood"],
];

export const CONTRACT_CHECK_KEYS = CONTRACT_CHECKBOX_GROUPS.flatMap((group) => group.items.map((item) => item.key));

export function contractCheckboxGroupsForCategory(categoryCode: string) {
  return CONTRACT_CHECKBOX_GROUPS.filter((group) => group.categoryCode === categoryCode);
}

export function categoryCodesFromContractChecks(checks: Record<string, boolean | undefined>) {
  const codes = new Set<string>();
  for (const group of CONTRACT_CHECKBOX_GROUPS) {
    if (group.items.some((item) => checks[item.key])) codes.add(group.categoryCode);
  }
  return [...codes];
}

export function contractChecksForCategory(checks: Record<string, boolean | undefined>, categoryCode: string) {
  const out: Record<string, boolean> = {};
  for (const group of contractCheckboxGroupsForCategory(categoryCode)) {
    for (const item of group.items) out[item.key] = Boolean(checks[item.key]);
  }
  return out;
}

export function applyContractCheckToggle(
  checks: Record<string, boolean>,
  key: string,
  checked: boolean,
): Record<string, boolean> {
  const next = { ...checks, [key]: checked };
  if (checked) {
    for (const [left, right] of CONTRACT_CHECK_EXCLUSIVE) {
      if (key === left) next[right] = false;
      if (key === right) next[left] = false;
    }
    if ((PRODUCT_COUNT_KEYS as readonly string[]).includes(key)) {
      for (const other of PRODUCT_COUNT_KEYS) {
        if (other !== key) next[other] = false;
      }
    }
  }
  return next;
}

export function hasAnyContractCheck(checks: Record<string, boolean | undefined>, categoryCode?: string) {
  const groups = categoryCode ? contractCheckboxGroupsForCategory(categoryCode) : CONTRACT_CHECKBOX_GROUPS;
  return groups.some((group) => group.items.some((item) => checks[item.key]));
}

/** CAT_02：必須食品／非食品擇一，且驗證項目 1～7 擇一。 */
export function productVerificationIssues(
  checks: Record<string, boolean | undefined>,
  planName = "Halal產線／食用品",
): Array<{ path: string; message: string }> {
  const issues: Array<{ path: string; message: string }> = [];
  const food = Boolean(checks.productFood);
  const nonFood = Boolean(checks.productNonFood);
  if (food === nonFood) {
    issues.push({ path: "verificationChecks.productFood", message: `「${planName}」請勾選產品類型：食品或非食品（擇一）` });
  }
  if (productCountFromChecks(checks) < 1) {
    issues.push({ path: "verificationChecks.productCount1", message: `「${planName}」請勾選驗證項目 1～7 項（擇一）` });
  }
  return issues;
}

/** 從申請 formData 或付款快照讀取合約勾選。相容舊的「早/午/晚餐」「飲品/點心」合併鍵。 */
export function contractChecksFromRecord(source: Record<string, unknown> | null | undefined) {
  const out: Record<string, boolean> = {};
  if (!source) return out;
  for (const key of CONTRACT_CHECK_KEYS) out[key] = source[key] === true;
  // 舊快照：合併鍵拆成個別餐點。
  if (source.checkMealService === true) {
    if (source.checkMealBreakfast !== false) out.checkMealBreakfast = true;
    if (source.checkMealLunch !== false) out.checkMealLunch = true;
    if (source.checkMealDinner !== false) out.checkMealDinner = true;
  }
  if (source.checkDrinksSnacks === true) {
    if (source.checkMealDrink !== false) out.checkMealDrink = true;
    if (source.checkMealSnack !== false) out.checkMealSnack = true;
  }
  // 申請 formData 餐點細項 → 合約勾選。
  if (source.mealBreakfast === true) out.checkMealBreakfast = true;
  if (source.mealLunch === true) out.checkMealLunch = true;
  if (source.mealDinner === true) out.checkMealDinner = true;
  if (source.mealDrink === true) out.checkMealDrink = true;
  if (source.mealSnack === true) out.checkMealSnack = true;
  return out;
}

/** 選方案 meals 文案 → 合約／申請餐點勾選。 */
export function mealChecksFromLabels(meals: string[] | null | undefined): Record<string, boolean> {
  const set = new Set((meals ?? []).map((item) => item.trim()).filter(Boolean));
  if (!set.size) return {};
  return {
    ...(set.has("早餐") ? { checkMealBreakfast: true } : {}),
    ...(set.has("午餐") ? { checkMealLunch: true } : {}),
    ...(set.has("晚餐") ? { checkMealDinner: true } : {}),
    ...(set.has("飲品") ? { checkMealDrink: true } : {}),
    ...(set.has("點心") ? { checkMealSnack: true } : {}),
  };
}

/**
 * 把選方案時的驗證勾選寫進申請 formData（含申請項目 applyType）。
 * 合約勾選鍵不在類別定義 fields 裡，仍一併寫入供申請內容步驟顯示。
 * meals：選方案多選餐點；若 verificationChecks 仍是舊的 checkMealService，會一併展開。
 */
export function formDataFromVerificationChecks(
  categoryCode: string,
  checks: Record<string, boolean | undefined> | null | undefined,
  extras?: { meals?: string[] | null },
): Record<string, string | boolean> {
  const baseCode = baseVerificationCategoryCode(categoryCode);
  const normalized = {
    ...contractChecksFromRecord(checks as Record<string, unknown> | null | undefined),
    ...mealChecksFromLabels(extras?.meals),
  };
  const scoped = contractChecksForCategory(normalized, baseCode);
  const out: Record<string, string | boolean> = { ...scoped };
  if (baseCode === "CAT_01") {
    if (scoped.checkHalalKitchen) out.applyType = "halal_kitchen";
    else if (scoped.checkHalalRestaurant) out.applyType = "halal_restaurant";
    else if (scoped.checkMuslimFriendlyRestaurant) out.applyType = "friendly_restaurant";
    if (scoped.checkMealBreakfast) out.mealBreakfast = true;
    if (scoped.checkMealLunch) out.mealLunch = true;
    if (scoped.checkMealDinner) out.mealDinner = true;
    if (scoped.checkMealDrink) out.mealDrink = true;
    if (scoped.checkMealSnack) out.mealSnack = true;
  }
  if (baseCode === "CAT_03") {
    if (scoped.lodgingWithBreakfast) out.applyType = "with_breakfast";
    else if (scoped.lodgingWithoutBreakfast) out.applyType = "without_breakfast";
  }
  if (baseCode === "CAT_02") {
    if (scoped.productFood) out.applyType = "food";
    else if (scoped.productNonFood) out.applyType = "non_food";
    const count = productCountFromChecks(scoped);
    if (count > 0) {
      for (const key of PRODUCT_COUNT_KEYS) out[key] = false;
      out[`productCount${count}`] = true;
    }
  }
  return out;
}

/** 依申請類別帶出建議勾選（管理員仍可改）。 */
export function suggestedContractChecksForCategory(
  categoryCode: string,
  formData: Record<string, unknown> = {},
): Record<string, boolean> {
  const checks: Record<string, boolean> = {};
  const baseCode = baseVerificationCategoryCode(categoryCode);
  const applyType = String(formData.applyType ?? formData.kitchenType ?? formData.restaurantType ?? "");
  if (baseCode === "CAT_01") {
    if (applyType === "halal_kitchen" || applyType.includes("kitchen")) checks.checkHalalKitchen = true;
    else if (applyType === "halal_restaurant" || (applyType.includes("halal") && !applyType.includes("friendly"))) {
      checks.checkHalalRestaurant = true;
    } else if (applyType === "friendly_restaurant" || applyType.includes("friendly")) {
      checks.checkMuslimFriendlyRestaurant = true;
    } else {
      checks.checkMuslimFriendlyRestaurant = true;
    }
  }
  if (baseCode === "CAT_03") {
    const lodging = String(formData.lodgingType ?? formData.breakfastOption ?? "");
    if (lodging.includes("without") || lodging.includes("不含")) {
      checks.lodgingWithoutBreakfast = true;
      checks.itemGuestRoom = true;
    } else {
      checks.lodgingWithBreakfast = true;
      checks.itemBreakfast = true;
      checks.itemGuestRoom = true;
    }
  }
  if (baseCode === "CAT_02") {
    const productType = String(formData.applyType ?? "");
    if (productType === "non_food") checks.productNonFood = true;
    else checks.productFood = true;
    const count = productCountFromChecks(
      Object.fromEntries(Object.entries(formData).map(([key, value]) => [key, value === true])),
    );
    if (count > 0) checks[`productCount${count}`] = true;
    else checks.productCount1 = true;
  }
  if (baseCode === "CAT_04") checks.checkShop = true;
  if (baseCode === "CAT_06") checks.checkEnvironment = true;
  if (baseCode === "CAT_07") {
    checks.checkExperience = true;
    const food = String(formData.foodOption ?? formData.experienceFood ?? "");
    if (food.includes("without") || food.includes("不含")) checks.checkExperienceWithoutFood = true;
    else checks.checkExperienceWithFood = true;
  }
  return checks;
}
