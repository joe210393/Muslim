/**
 * 甲方官網／介面示意提供的「穆斯林友善驗證類別說明」。
 * 前台驗證介紹與類別介紹預設文案以此為準；申請類別仍為系統七類。
 */
export type VerificationGuideline = { zh: string; en: string };

export type VerificationCategoryIntro = {
  key: string;
  title: string;
  titleEn: string;
  summary: string;
  /** 對應申請類別代碼；廚房與餐廳同屬 CAT_01 */
  applicationCode: "CAT_01" | "CAT_02" | "CAT_03" | "CAT_04" | "CAT_05" | "CAT_06" | "CAT_07";
  sealSrc: string;
  guidelines: VerificationGuideline[];
};

export const VERIFICATION_INTRO = {
  title: "穆斯林友善驗證類別說明",
  titleEn: "Categories of Muslim-friendly Certification",
  lead: "不僅是食品及用品類的產品，各類型服務或場所，皆可提出Halal友善驗證之申請。",
  leadEn: "Not limited to food and production line, various other types of services and places are welcomed to apply for Muslim-friendly Halal certification.",
} as const;

export const VERIFICATION_PROCESS_STEPS = [
  { title: "註冊及報價", body: "建立業者帳號並依類別取得報價。" },
  { title: "繳費及開發票", body: "依報價完成繳費並開立發票。" },
  { title: "簽約與繳費", body: "完成合約簽署與方案確認。" },
  { title: "設施改善", body: "依驗證規範調整場域、餐飲或服務。" },
  { title: "提交檢附資料", body: "上傳申請書與所需附件，必要時依審查意見補件。" },
  { title: "現場查核", body: "書面審查通過後進行現場查核。" },
  { title: "參加教育訓練", body: "完成指定教育訓練與測驗。" },
  { title: "審核通過", body: "完成審查程序並確認符合規範。" },
  { title: "核發證書", body: "核發穆斯林友善驗證證書。" },
] as const;

/** 驗證介紹頁展示的類別（與示意／官網一致，廚房與餐廳分列） */
export const VERIFICATION_CATEGORY_INTROS: VerificationCategoryIntro[] = [
  {
    key: "kitchen",
    title: "Halal廚房 / 餐廳",
    titleEn: "Halal Kitchen / Restaurant",
    summary: "針對具備獨立清真廚房或專區烹調作業之餐飲場所，檢視食材來源、獨立餐具與清潔管理規範。",
    applicationCode: "CAT_01",
    sealSrc: "/home/kitchen-logo.webp",
    guidelines: [{ zh: "整個廚房皆須符合 Halal 規範。", en: "The entire kitchen must comply with Halal requirements." }],
  },
  {
    key: "restaurant",
    title: "穆斯林友善餐廳",
    titleEn: "Muslim-friendly Restaurant",
    summary: "適用於提供穆斯林友善餐點或明確標示無豬肉無酒餐點之餐廳，協助穆斯林旅客安心用餐。",
    applicationCode: "CAT_01",
    sealSrc: "/home/restaurant-logo.webp",
    guidelines: [{ zh: "廚房內需設置 Halal 專區。", en: "A dedicated Halal zone must be set up in the kitchen." }],
  },
  {
    key: "accommodation",
    title: "穆斯林友善旅宿",
    titleEn: "Muslim-friendly Accommodation",
    summary: "針對飯店、旅館與民宿，提供朝拜方向標示、淨下設施、友善早餐或祈禱空間等友善服務。",
    applicationCode: "CAT_03",
    sealSrc: "/home/accommodation-logo.webp",
    guidelines: [
      { zh: "設置的客房內不設有人物或動物的畫像。", en: "The guest rooms should not have portraits of people or animals." },
      { zh: "可以選擇提供早餐或不提供早餐。", en: "Breakfast can be included or not included." },
      { zh: "客房內有設置禱告毯、禮拜時間表及麥加方向貼紙。", en: "The guest rooms are equipped with prayer rugs, prayer schedules, and stickers indicating the direction of Mecca." },
      { zh: "客房數量須至少有10間裝設有免治馬桶或淨下噴頭，民宿為5間，不足5間者每個客房都需加裝。", en: "The number of guest rooms must include at least 10 rooms equipped with bidet toilets or handheld bidet sprays. For guesthouses, the requirement is 5 rooms. If there are fewer than 5 rooms, all guest rooms must be equipped accordingly." },
    ],
  },
  {
    key: "environment",
    title: "穆斯林友善環境",
    titleEn: "Muslim-friendly Environment",
    summary: "適用於風景區、展演場館、公共休憩空間或旅遊設施，營造友善禮拜與安心停留之公共環境。",
    applicationCode: "CAT_06",
    sealSrc: "/home/environment-logo.webp",
    guidelines: [
      { zh: "空間要有穆斯林祈禱室，以及洗手間。", en: "The space should include a Muslim prayer room and a restroom." },
      { zh: "設有中英文指引標示及使用原則。", en: "Bilingual signs and regulation in Chinese and English should be provided." },
      { zh: "設有屏風、鞋櫃、拖鞋、時鐘，夏天時備有電風扇。", en: "The room should be equipped with a screen, shoe cabinet, slippers, clock and an electric fan for summer." },
      { zh: "祈禱室設有麥加方向、禮拜時間表、兩張禱告毯。", en: "The prayer room should have the direction of Mecca, a prayer schedule, and two prayer rugs." },
      { zh: "洗手間加裝淨下沖洗噴頭或免治馬桶。", en: "The restroom should be equipped with a bidet or washlet toilet." },
    ],
  },
  {
    key: "activity",
    title: "穆斯林友善體驗活動",
    titleEn: "Muslim-friendly Experience Activity",
    summary: "涵蓋文化手作、農遊體驗、生態導覽與在地活動，確保材料與流程尊重穆斯林文化。",
    applicationCode: "CAT_07",
    sealSrc: "/home/activity-logo.webp",
    guidelines: [
      { zh: "提供穆斯林DIY活動，食材、場地、器具。", en: "Muslim-friendly DIY activities are provided, including ingredients, venue, and utensils." },
      { zh: "需提供中英文體驗活動內容清單及價格。", en: "A list of experience activities and prices must be provided in both Chinese and English." },
      { zh: "體驗使用到的食品或商品成份不得含有豬肉、酒精、血液、非Halal肉品之添加物。", en: "The ingredients of food or products used in the experience must not contain pork, alcohol, blood, or additives from non-Halal-certified meat." },
    ],
  },
  {
    key: "shop",
    title: "穆斯林友善商店",
    titleEn: "Muslim-friendly Shop",
    summary: "針對伴手禮店、特色商鋪與零售門市，提供清楚之商品成分標示與友善選購環境。",
    applicationCode: "CAT_04",
    sealSrc: "/home/shop-logo.webp",
    guidelines: [
      { zh: "販售Halal商品、並且有設置Halal商品專區。", en: "Selling Halal products, and setting up a dedicated section for Halal products." },
      { zh: "需提報Halal商品清單，至少五樣。", en: "Submit a list containing at least five Halal products." },
      { zh: "Halal專區不得放置含有豬肉、酒精、血液、非Halal肉品之商品或圖示。", en: "No products or symbols containing pork, alcohol, blood, or non-Halal meat products may be placed in the Halal section." },
    ],
  },
  {
    key: "travel",
    title: "穆斯林友善旅行社",
    titleEn: "Muslim-friendly Travel Agent",
    summary: "針對旅行業者規劃穆斯林友善遊程，確保餐食、住宿、交通與禮拜時間安排周延。",
    applicationCode: "CAT_05",
    sealSrc: "/home/travel-logo.webp",
    guidelines: [
      { zh: "行程中的餐廳、飯店、體驗活動、商店需有經過Halal驗證。", en: "The restaurants, hotels, activities, and stores included in the itinerary must be Halal certified." },
      { zh: "提供兩條中英文穆斯林旅遊行程。", en: "Two Muslim-friendly travel itineraries in both Chinese and English should be provided." },
      { zh: "未經穆斯林旅客同意，不得安排前往多神信仰宗教景點、觀光酒廠、往酒店、夜店、酒吧。", en: "Without the consent of Muslim guests, arrangements should not be made to visit polytheistic religious sites, sightseeing distilleries, hotels, nightclubs, or bars." },
    ],
  },
  {
    key: "product",
    title: "Halal 產品",
    titleEn: "Halal Product",
    summary: "針對食品、飲品、保健品或相關用品，審查配方原料、製程管控與包裝標示是否符合清真要求。",
    applicationCode: "CAT_02",
    sealSrc: "/home/product-logo.webp",
    guidelines: [
      { zh: "食品或商品成份不得含有豬肉、酒精、血液、非Halal肉品之添加物。", en: "The ingredients of food or products must not contain pork, alcohol, blood, or additives from non-Halal meat." },
      { zh: "若原物料使用動物成份，需出示Halal證書及進貨單據。", en: "If the raw materials contain animal ingredients, a Halal certificate and purchase invoices must be provided." },
      { zh: "若有生產非Halal產品，需與Halal生產線區隔。", en: "If non-Halal products are produced, they must be separated from the Halal production line." },
    ],
  },
];

function guidelinesBody(items: VerificationGuideline[]) {
  return items.map((item, index) => `${index + 1}. ${item.zh}\n${item.en}`).join("\n\n");
}

/** 內容管理「類別介紹」七段：同一申請類對應合併文案 */
export function categoryIntroEditorialSeeds() {
  const byCode = new Map<string, VerificationCategoryIntro[]>();
  for (const item of VERIFICATION_CATEGORY_INTROS) {
    const list = byCode.get(item.applicationCode) ?? [];
    list.push(item);
    byCode.set(item.applicationCode, list);
  }
  const order = ["CAT_01", "CAT_02", "CAT_03", "CAT_04", "CAT_05", "CAT_06", "CAT_07"] as const;
  return order.map((code, index) => {
    const group = byCode.get(code) ?? [];
    const title = group.length === 1 ? group[0]!.title : group.map((item) => item.title).join("／");
    const summary = group.map((item) => item.titleEn).join(" / ");
    const body = group
      .map((item) => `${item.summary}\n\n驗證內容 (Certification Guidelines)\n${guidelinesBody(item.guidelines)}`)
      .join("\n\n——\n\n");
    return {
      slug: `cat-0${index + 1}`,
      title,
      summary,
      body,
      sortOrder: index + 1,
    };
  });
}
