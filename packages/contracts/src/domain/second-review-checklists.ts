/** 客戶提供之現場複審檢查表。題目文字與識別碼不得改寫、刪減或合併。 */
export type SecondReviewFormKey = "hotel" | "meal_kitchen" | "environment" | "experience" | "shop" | "food" | "travel";

export type SecondReviewChecklistItem = { id: string; order: number; label: string };

export type SecondReviewChecklistForm = {
  key: SecondReviewFormKey;
  order: number;
  title: string;
  applicationItem: string | null;
  items: SecondReviewChecklistItem[];
};

export const SECOND_REVIEW_CHECKLIST_VERSION = "2026-12-21-v1";

export const SECOND_REVIEW_FORMS: SecondReviewChecklistForm[] = [
  {
    "key": "hotel",
    "order": 1,
    "title": "旅館及民宿",
    "applicationItem": null,
    "items": [
      {
        "id": "hotel_01",
        "order": 1,
        "label": "免治馬桶或沖洗噴頭"
      },
      {
        "id": "hotel_02",
        "order": 2,
        "label": "麥加方向指標之張貼"
      },
      {
        "id": "hotel_03",
        "order": 3,
        "label": "禱告毯子數量/時間表"
      },
      {
        "id": "hotel_04",
        "order": 4,
        "label": "人物或動物畫像及裝飾"
      },
      {
        "id": "hotel_05",
        "order": 5,
        "label": "酒精類飲料"
      },
      {
        "id": "hotel_06",
        "order": 6,
        "label": "Halal的點心/茶包/咖啡包"
      },
      {
        "id": "hotel_07",
        "order": 7,
        "label": "成人頻道管理"
      },
      {
        "id": "hotel_08",
        "order": 8,
        "label": "穆斯林友善客房之數量"
      }
    ]
  },
  {
    "key": "meal_kitchen",
    "order": 2,
    "title": "餐點及廚房",
    "applicationItem": null,
    "items": [
      {
        "id": "meal_kitchen_01",
        "order": 1,
        "label": "Halal菜單"
      },
      {
        "id": "meal_kitchen_02",
        "order": 2,
        "label": "食材及原物料"
      },
      {
        "id": "meal_kitchen_03",
        "order": 3,
        "label": "烹調設備"
      },
      {
        "id": "meal_kitchen_04",
        "order": 4,
        "label": "廚具與相關器具"
      },
      {
        "id": "meal_kitchen_05",
        "order": 5,
        "label": "清潔用具及洗劑"
      },
      {
        "id": "meal_kitchen_06",
        "order": 6,
        "label": "冷藏/凍冰箱及乾料倉庫"
      },
      {
        "id": "meal_kitchen_07",
        "order": 7,
        "label": "穆斯林專用餐具"
      },
      {
        "id": "meal_kitchen_08",
        "order": 8,
        "label": "用餐區"
      }
    ]
  },
  {
    "key": "environment",
    "order": 3,
    "title": "友善環境",
    "applicationItem": null,
    "items": [
      {
        "id": "environment_01",
        "order": 1,
        "label": "祈禱室空間清潔"
      },
      {
        "id": "environment_02",
        "order": 2,
        "label": "祈禱毯子數量"
      },
      {
        "id": "environment_03",
        "order": 3,
        "label": "麥加方向指標之張貼"
      },
      {
        "id": "environment_04",
        "order": 4,
        "label": "屏風之擺放"
      },
      {
        "id": "environment_05",
        "order": 5,
        "label": "時鐘之擺放"
      },
      {
        "id": "environment_06",
        "order": 6,
        "label": "鞋櫃及拖鞋"
      },
      {
        "id": "environment_07",
        "order": 7,
        "label": "禮拜時間表之擺放"
      },
      {
        "id": "environment_08",
        "order": 8,
        "label": "免治馬桶或沖洗噴頭"
      },
      {
        "id": "environment_09",
        "order": 9,
        "label": "中英文祈禱室之標示"
      }
    ]
  },
  {
    "key": "experience",
    "order": 4,
    "title": "體驗活動",
    "applicationItem": null,
    "items": [
      {
        "id": "experience_01",
        "order": 1,
        "label": "體驗活動使用之食/原物料"
      },
      {
        "id": "experience_02",
        "order": 2,
        "label": "器具/器材"
      },
      {
        "id": "experience_03",
        "order": 3,
        "label": "體驗活動使用之場地"
      },
      {
        "id": "experience_04",
        "order": 4,
        "label": "操作步驟"
      },
      {
        "id": "experience_05",
        "order": 5,
        "label": "中英文項目及價格"
      },
      {
        "id": "experience_06",
        "order": 6,
        "label": "洗手間"
      }
    ]
  },
  {
    "key": "shop",
    "order": 5,
    "title": "商店",
    "applicationItem": null,
    "items": [
      {
        "id": "shop_01",
        "order": 1,
        "label": "Halal商品之清單"
      },
      {
        "id": "shop_02",
        "order": 2,
        "label": "Halal商品之陳列專用區"
      },
      {
        "id": "shop_03",
        "order": 3,
        "label": "Halal商品標示或證書"
      },
      {
        "id": "shop_04",
        "order": 4,
        "label": "洗手間"
      }
    ]
  },
  {
    "key": "food",
    "order": 6,
    "title": "食品",
    "applicationItem": "Halal產品",
    "items": [
      {
        "id": "food_01",
        "order": 1,
        "label": "工廠平面圖"
      },
      {
        "id": "food_02",
        "order": 2,
        "label": "產品製程圖"
      },
      {
        "id": "food_03",
        "order": 3,
        "label": "原物料明細列表及證明"
      },
      {
        "id": "food_04",
        "order": 4,
        "label": "採購單據"
      },
      {
        "id": "food_05",
        "order": 5,
        "label": "整體環境"
      },
      {
        "id": "food_06",
        "order": 6,
        "label": "使用之器材"
      },
      {
        "id": "food_07",
        "order": 7,
        "label": "冷藏/凍冰箱及乾料倉庫"
      },
      {
        "id": "food_08",
        "order": 8,
        "label": "外包裝"
      },
      {
        "id": "food_09",
        "order": 9,
        "label": "Halal人員管理小組"
      },
      {
        "id": "food_10",
        "order": 10,
        "label": "洗手間"
      }
    ]
  },
  {
    "key": "travel",
    "order": 7,
    "title": "旅行社",
    "applicationItem": "MFTA友善旅行社",
    "items": [
      {
        "id": "travel_01",
        "order": 1,
        "label": "書面資料"
      },
      {
        "id": "travel_02",
        "order": 2,
        "label": "旅遊配套"
      },
      {
        "id": "travel_03",
        "order": 3,
        "label": "教育訓練"
      },
      {
        "id": "travel_04",
        "order": 4,
        "label": "現場訪視"
      },
      {
        "id": "travel_05",
        "order": 5,
        "label": "司導(車)"
      }
    ]
  }
];

export const SECOND_REVIEW_ITEM_IDS = new Set(SECOND_REVIEW_FORMS.flatMap((form) => form.items.map((item) => item.id)));

export const SECOND_REVIEW_META_KEYS = {
  inspectionDate: "_inspection_date",
  organizationSignature: "_org_sign",
  inspectorSignature: "_inspector_sign",
  operationIds: "_site_review_ops",
} as const;

export function secondReviewFormByKey(key: string) {
  return SECOND_REVIEW_FORMS.find((form) => form.key === key) ?? null;
}

export function isOfficialSecondReviewItemKey(key: string) {
  return SECOND_REVIEW_ITEM_IDS.has(key);
}

export function isSecondReviewMetaKey(key: string) {
  return Object.values(SECOND_REVIEW_META_KEYS).includes(key as typeof SECOND_REVIEW_META_KEYS[keyof typeof SECOND_REVIEW_META_KEYS]);
}

type CheckSource = {
  categoryCode?: string | null;
  wizardCardId?: string | null;
  verificationChecks?: Record<string, boolean | undefined> | null;
  formData?: Record<string, unknown> | null;
};

function truthy(value: unknown) {
  return value === true || value === "true" || value === 1;
}

function flag(checks: Record<string, boolean | undefined>, formData: Record<string, unknown>, key: string) {
  return truthy(checks[key]) || truthy(formData[key]);
}

/** 依本案實際申請項目選表。不因旅館設施推定另申請餐點或環境。非食品產品沒有專表。 */
export function selectSecondReviewForms(input: CheckSource): {
  forms: SecondReviewChecklistForm[];
  missingNonFoodProductForm: boolean;
} {
  const code = (input.categoryCode ?? "").trim();
  const card = (input.wizardCardId ?? "").trim();
  const checks = input.verificationChecks ?? {};
  const formData = input.formData ?? {};
  const keys: SecondReviewFormKey[] = [];
  const add = (key: SecondReviewFormKey) => {
    if (!keys.includes(key)) keys.push(key);
  };

  const meal = card === "kitchen" || card === "rest" || card === "frest"
    || code === "CAT_01" || code === "CAT_01K" || code === "CAT_01R" || code === "CAT_01F"
    || flag(checks, formData, "checkHalalKitchen") || flag(checks, formData, "checkHalalRestaurant") || flag(checks, formData, "checkMuslimFriendlyRestaurant");
  const hotel = card === "hotel" || code === "CAT_03"
    || flag(checks, formData, "lodgingWithBreakfast") || flag(checks, formData, "lodgingWithoutBreakfast") || flag(checks, formData, "itemGuestRoom");
  const environment = card === "env" || code === "CAT_06" || flag(checks, formData, "checkEnvironment");
  const experience = card === "exp" || code === "CAT_07" || flag(checks, formData, "checkExperience");
  const shop = card === "shop" || code === "CAT_04" || flag(checks, formData, "checkShop");
  const travel = card === "travel" || code === "CAT_05";
  const product = card === "prod" || code === "CAT_02";
  const productFood = flag(checks, formData, "productFood") || formData.applyType === "food";
  const productNonFood = flag(checks, formData, "productNonFood") || formData.applyType === "non_food" || formData.applyType === "nonFood";

  if (hotel) add("hotel");
  if (meal) add("meal_kitchen");
  // 旅宿另申請餐點時才加餐點表；含早餐本身不自動加表。
  if (hotel && (flag(checks, formData, "checkMealBreakfast") || flag(checks, formData, "checkMealLunch") || flag(checks, formData, "checkMealDinner") || flag(checks, formData, "checkMealDrink") || flag(checks, formData, "checkMealSnack")) && !meal) {
    add("meal_kitchen");
  }
  if (environment) add("environment");
  if (experience) add("experience");
  if (shop) add("shop");
  if (travel) add("travel");
  let missingNonFoodProductForm = false;
  if (product) {
    if (productFood && !productNonFood) add("food");
    else missingNonFoodProductForm = true;
  }

  const forms = SECOND_REVIEW_FORMS.filter((form) => keys.includes(form.key)).sort((a, b) => a.order - b.order);
  return { forms, missingNonFoodProductForm };
}

export function secondReviewApplicationItem(form: SecondReviewChecklistForm, fallback: string) {
  return form.applicationItem?.trim() || fallback;
}

export function usesLegacyAttachmentSiteChecks(checks: Array<{ key: string }>) {
  if (!checks.length) return false;
  const hasOfficial = checks.some((row) => isOfficialSecondReviewItemKey(row.key) || isSecondReviewMetaKey(row.key));
  const hasLegacy = checks.some((row) => !isOfficialSecondReviewItemKey(row.key) && !isSecondReviewMetaKey(row.key));
  return hasLegacy && !hasOfficial;
}
