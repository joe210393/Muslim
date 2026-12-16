/** 依《2026內部報價》與各類驗證規範整理的方案目錄（金額未稅、效期一年）。 */
export type OfficialServicePlanSeed = {
  name: string;
  amount: number;
  description: string;
  /** 對應申請類別；選方案時依此填寫人員資料。 */
  categoryCode: "CAT_01" | "CAT_02" | "CAT_03" | "CAT_04" | "CAT_05" | "CAT_06" | "CAT_07";
  /** 選方案示意卡；廚房／餐廳分開。 */
  wizardCardId: string;
  /** 細項對應（座位數／房數）；無則 null。 */
  sizeMatch: string | null;
};

/**
 * 已下架、不再種子重建的方案名稱。
 * 啟動時若資料庫仍有同名列，改為停用（isActive=false），不硬刪付款紀錄。
 */
/** 產品方案固定名稱：一案；食品／非食品與項數改在細項勾選。 */
export const PRODUCT_SERVICE_PLAN_NAME = "Halal產線／食用品";

export const RETIRED_OFFICIAL_SERVICE_PLAN_NAMES = [
  "印尼友善商店",
  "印尼友善餐廳",
  "印尼穆斯林友善攤販",
  "印尼Halal餐廳",
  "Halal食用品／產線（七項）",
  "Halal食用品／產線（三項）",
  "Halal食用品／產線（五項）",
  "Halal食用品／產線（六項）",
  "Halal食用品／產線（四項）",
  "Halal食用品／產線（兩項）",
  "Halal食用品／產線（單項）",
  "食品",
  "非食品",
  "Halal 產品（食品）",
  "Halal 產品（非食品）",
] as const;

/** 選方案時先勾的驗證大類（對應方案 categoryCode）。 */
export const PLAN_SELECTION_CATEGORY_OPTIONS = [
  { code: "CAT_01" as const, label: "餐廳／廚房" },
  { code: "CAT_03" as const, label: "穆斯林友善旅宿" },
  { code: "CAT_06" as const, label: "穆斯林友善環境" },
  { code: "CAT_07" as const, label: "穆斯林友善體驗活動" },
  { code: "CAT_04" as const, label: "穆斯林友善商店" },
  { code: "CAT_05" as const, label: "穆斯林友善旅行社" },
  { code: "CAT_02" as const, label: "Halal 產品" },
];

export const OFFICIAL_SERVICE_PLANS_2026: OfficialServicePlanSeed[] = [
  {
    name: "穆斯林友善環境",
    amount: 15000,
    categoryCode: "CAT_06",
    wizardCardId: "env",
    sizeMatch: null,
    description: `如風景區、遊客中心、交通站點、醫院、主題樂園等友善公共場所。`,
  },
  {
    name: "穆斯林友善旅宿（民宿）",
    amount: 10000,
    categoryCode: "CAT_03",
    wizardCardId: "hotel",
    sizeMatch: "8間以下",
    description: `提供穆斯林友善的住宿服務（民宿／8 間以下）。`,
  },
  {
    name: "穆斯林友善旅宿（旅館 50 間以下）",
    amount: 12000,
    categoryCode: "CAT_03",
    wizardCardId: "hotel",
    sizeMatch: "50間以下",
    description: `提供穆斯林友善的住宿服務（旅館 50 間以下）。`,
  },
  {
    name: "穆斯林友善旅宿（旅館 50 間以上）",
    amount: 16000,
    categoryCode: "CAT_03",
    wizardCardId: "hotel",
    sizeMatch: "50間以上",
    description: `提供穆斯林友善的住宿服務（旅館 50 間以上）。`,
  },
  {
    name: "Halal餐廳（容納量 40 人以下）",
    amount: 12000,
    categoryCode: "CAT_01",
    wizardCardId: "rest",
    sizeMatch: "40人以下",
    description: `全菜單僅專穆斯林可以吃的,廚務為全Halal應用。`,
  },
  {
    name: "Halal餐廳（容納量 40 人以上）",
    amount: 16000,
    categoryCode: "CAT_01",
    wizardCardId: "rest",
    sizeMatch: "40人以上",
    description: `全菜單僅專穆斯林可以吃的,廚務為全Halal應用。`,
  },
  {
    name: "穆斯林友善餐廳（容納量 40 人以下）",
    amount: 12000,
    categoryCode: "CAT_01",
    wizardCardId: "frest",
    sizeMatch: "40人以下",
    description: `部分菜單為Halal餐點,廚具設備與Halal餐點備餐有區隔。`,
  },
  {
    name: "穆斯林友善餐廳（容納量 40 人以上）",
    amount: 16000,
    categoryCode: "CAT_01",
    wizardCardId: "frest",
    sizeMatch: "40人以上",
    description: `部分菜單為Halal餐點,廚具設備與Halal餐點備餐有區隔。`,
  },
  {
    name: "Halal廚房",
    amount: 15000,
    categoryCode: "CAT_01",
    wizardCardId: "kitchen",
    sizeMatch: null,
    description: `如麵包店或中央廚房或工作間,無餐飲內用座位。`,
  },
  {
    name: "穆斯林友善商店",
    amount: 8000,
    categoryCode: "CAT_04",
    wizardCardId: "shop",
    sizeMatch: null,
    description: `至少販售5項Halal產品。`,
  },
  {
    name: "穆斯林友善體驗活動",
    amount: 10000,
    categoryCode: "CAT_07",
    wizardCardId: "exp",
    sizeMatch: null,
    description: `穆斯林友善觀光體驗、手作或文化體驗。`,
  },
  {
    name: "穆斯林友善旅行社",
    amount: 15000,
    categoryCode: "CAT_05",
    wizardCardId: "travel",
    sizeMatch: null,
    description: `提供穆斯林友善相關行程與接駁服務。`,
  },
  {
    name: PRODUCT_SERVICE_PLAN_NAME,
    amount: 0,
    categoryCode: "CAT_02",
    wizardCardId: "prod",
    sizeMatch: null,
    description: `依產品項數填寫中英文名稱。`,
  },
];

/** 舊產品相關方案名稱 → 單一方案「Halal產線／食用品」。 */
export const PRODUCT_PLAN_RENAMES = [
  { from: "食品", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "非食品", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal 產品（食品）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal 產品（非食品）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（單項）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（兩項）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（三項）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（四項）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（五項）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（六項）", to: PRODUCT_SERVICE_PLAN_NAME },
  { from: "Halal食用品／產線（七項）", to: PRODUCT_SERVICE_PLAN_NAME },
] as const;
