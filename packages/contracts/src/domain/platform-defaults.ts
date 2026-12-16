import { ContentSlot, EditorialKind, UserRole } from "@mf/db/enums";
import { categoryIntroEditorialSeeds } from "./verification-categories";

export const PLATFORM_FEATURES = [
  { key: "applications.initial_review", label: "初審", description: "未核申請、初審補件：開始初審、初審通過／補件；送件自動派給有此權限的承辦" },
  { key: "applications.site_review", label: "複審", description: "未核複審、現場核對：複審通過／補件、現場結果；初審通過後自動派給有此權限的承辦" },
  /** 舊鍵：已拆成初審／複審；保留相容，不在權限管理勾選。有開通者啟動時會補齊兩項新權限。 */
  { key: "applications.review", label: "審查申請（已拆分）", description: "已拆成「初審」「複審」，請改勾兩項新權限" },
  { key: "applications.decide", label: "核定與發證", description: "流程中的核定／退件與核發證書（承辦執行）；管理員可支援覆寫，不是流程必要角色" },
  { key: "payments.quote", label: "未核案件報價", description: "未核案件：核准報價、產生匯款單；不含會計核帳" },
  { key: "payments.reconcile", label: "未核付款核帳", description: "未核付款：會計核帳、退回單據；不含報價核准" },
  { key: "payments.manage", label: "方案與收款設定", description: "方案價目、驗證類別欄位、收款帳戶與繳費期限" },
  { key: "contracts.issue", label: "確認合約與合約管理", description: "確認合約內容、合約範本、未核合約與續約提醒" },
  { key: "training.manage", label: "教育訓練管理", description: "驗證須知、課程、測驗邀請、訓練方案與專班審核" },
  { key: "cms.edit", label: "一頁式主頁／內容", description: "前台頁面編輯與公開內容管理" },
  { key: "users.manage", label: "會員與員工權限", description: "會員管理、新增員工、逐項開關功能、全域設定中的客服／郵件" },
  { key: "reports.export", label: "營運報表", description: "匯出與查看營運報表" },
  { key: "audit.view", label: "歷程記錄", description: "查看操作稽核紀錄" },
  { key: "contracts.sign", label: "合約下載與上傳", description: "業者端簽署合約（僅業者帳號）" },
  { key: "applications.create", label: "建立驗證申請", description: "業者端建立與送出驗證申請（僅業者帳號）" },
  /** 保留鍵名相容舊資料；串接改在全域設定，員工權限不再勾選。 */
  { key: "integrations.edit", label: "調整串接設定（已移至全域設定）", description: "已併入全域設定，請勿再單獨開通" },
] as const;

export type PlatformFeatureKey = (typeof PLATFORM_FEATURES)[number]["key"];

/** 付款指揮台／案件表付款相關：有任一即可進入。 */
export const PAYMENT_WORK_FEATURES = ["payments.quote", "payments.reconcile", "payments.manage"] as const satisfies readonly PlatformFeatureKey[];

/** 案件審查相關（含舊鍵與核定）。 */
export const APPLICATION_CASE_FEATURES = [
  "applications.initial_review",
  "applications.site_review",
  "applications.review",
  "applications.decide",
] as const satisfies readonly PlatformFeatureKey[];

/**
 * 案件表唯讀資料（申請／付款／合約列表）：初審、複審、報價、核帳、發約任一即可讀。
 * 寫入動作仍各自 assert 原權限。
 */
export const CASE_DESK_READ_FEATURES = [
  ...APPLICATION_CASE_FEATURES,
  ...PAYMENT_WORK_FEATURES,
  "contracts.issue",
] as const satisfies readonly PlatformFeatureKey[];

export function hasAnyPaymentWorkFeature(keys: Iterable<string>): boolean {
  const set = keys instanceof Set ? keys : new Set(keys);
  return PAYMENT_WORK_FEATURES.some((key) => set.has(key));
}

export function hasAnyApplicationCaseFeature(keys: Iterable<string>): boolean {
  const set = keys instanceof Set ? keys : new Set(keys);
  return APPLICATION_CASE_FEATURES.some((key) => set.has(key));
}

/** 可做初審（含舊「審查申請」與核定）。 */
export function hasInitialReviewFeature(keys: Iterable<string>): boolean {
  const set = keys instanceof Set ? keys : new Set(keys);
  return set.has("applications.initial_review") || set.has("applications.review") || set.has("applications.decide");
}

/** 可做複審（含舊「審查申請」與核定）。 */
export function hasSiteReviewFeature(keys: Iterable<string>): boolean {
  const set = keys instanceof Set ? keys : new Set(keys);
  return set.has("applications.site_review") || set.has("applications.review") || set.has("applications.decide");
}

/** 承辦預設：初審＋複審＋報價等；會計另開核帳。 */
const OFFICER_FEATURES = new Set<PlatformFeatureKey>([
  "applications.initial_review",
  "applications.site_review",
  "payments.quote",
  "training.manage",
  "reports.export",
]);
const APPLICANT_FEATURES = new Set<PlatformFeatureKey>(["applications.create", "contracts.sign"]);
/** 不出現在新增員工／員工權限勾選。 */
const HIDDEN_STAFF_FEATURES = new Set<PlatformFeatureKey>(["integrations.edit", "applications.review"]);

export const STAFF_FEATURES = PLATFORM_FEATURES.filter(
  (feature) => !APPLICANT_FEATURES.has(feature.key) && !HIDDEN_STAFF_FEATURES.has(feature.key),
);

export function defaultFeatureEnabled(role: UserRole, featureKey: PlatformFeatureKey): boolean {
  if (role === UserRole.ADMIN) return featureKey !== "contracts.sign" && featureKey !== "applications.create";
  if (role === UserRole.CASE_OFFICER) return OFFICER_FEATURES.has(featureKey);
  return APPLICANT_FEATURES.has(featureKey);
}

/**
 * 員工身分改為明確指定（權限管理勾「管理員」），不再依功能鍵自動升／降。
 * 保留函式簽名供舊呼叫；業者仍固定 APPLICANT。
 */
export function roleForAccountFeatures(current: UserRole, _enabled?: readonly string[]): UserRole {
  if (current === UserRole.APPLICANT) return UserRole.APPLICANT;
  if (current === UserRole.ADMIN) return UserRole.ADMIN;
  return UserRole.CASE_OFFICER;
}

export const INTEGRATION_DEFAULTS = [
  {
    key: "email",
    label: "Email 通知",
    provider: "console",
    enabled: true,
    note: "目前依環境的郵件驅動寄出。console 只寫入紀錄，不會真的寄信。",
  },
  {
    key: "payment",
    label: "第三方金流",
    provider: "unconfigured",
    enabled: false,
    note: "結帳使用綠界全方位金流。未換成甲方商店前，非正式環境使用綠界文件上的測試商店。",
  },
  {
    key: "media",
    label: "媒體儲存",
    provider: "local",
    enabled: true,
    note: "圖片、附件與簽名檔存在本機上傳目錄。",
  },
  {
    key: "signature",
    label: "線上簽署",
    provider: "browser",
    enabled: true,
    note: "簽署時由瀏覽器拍攝人像並收集手寫簽名，再寫入 PDF。",
  },
] as const;

export type IntegrationKey = (typeof INTEGRATION_DEFAULTS)[number]["key"];

export const CONTRACT_TEMPLATE_CODE = "HALAL_SERVICE_V1";

export {
  OFFICIAL_CONTRACT_BODY as DEFAULT_CONTRACT_BODY,
  OFFICIAL_CONTRACT_TITLE as DEFAULT_CONTRACT_TITLE,
  renderContractBody,
} from "./official-contract";
export type { ContractFillValues } from "./official-contract";
export {
  CONTRACT_TEMPLATE_CODE_PRODUCT,
  OFFICIAL_PRODUCT_CONTRACT_BODY,
  OFFICIAL_PRODUCT_CONTRACT_TITLE,
} from "./official-product-contract";
export {
  CONTRACT_TEMPLATE_CODE_TRAVEL,
  OFFICIAL_TRAVEL_CONTRACT_BODY,
  OFFICIAL_TRAVEL_CONTRACT_TITLE,
} from "./official-travel-contract";

export const DEFAULT_SITE_CONTENT: Record<
  ContentSlot,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    body: string;
    ctaLabel: string;
    ctaHref: string;
    secondaryCtaLabel: string;
    secondaryCtaHref: string;
    youtubeUrl: string;
  }
> = {
  [ContentSlot.HOME_HERO]: {
    eyebrow: "穆斯林友善驗證數位化系統",
    title: "把申請、補件與簽約放在同一條路徑",
    subtitle: "訪客先看制度說明。業者登入後送出資料、補件，並在合約頁完成簽署。",
    body: "首頁這段文字、按鈕與圖片都可以在內部後台的內容管理修改。正式文案到手後直接覆蓋，不必改程式。",
    ctaLabel: "閱讀驗證介紹",
    ctaHref: "/verification",
    secondaryCtaLabel: "查看教育訓練",
    secondaryCtaHref: "/courses",
    youtubeUrl: "",
  },
  [ContentSlot.HOME_BANNER]: {
    eyebrow: "業者作業",
    title: "準備好資料後，就可以線上簽約",
    subtitle: "簽署時要拍攝人像並手寫簽名。系統會把兩者寫進 PDF，供下載留存。",
    body: "合約目前是示範文本。管理員可在合約管理修改；已簽署的那一份會保留簽署當下的內容。",
    ctaLabel: "業者登入",
    ctaHref: "/login",
    secondaryCtaLabel: "建立帳號",
    secondaryCtaHref: "/register",
    youtubeUrl: "",
  },
  [ContentSlot.ABOUT]: {
    eyebrow: "公開前台",
    title: "關於我們",
    subtitle: "本站用於受理穆斯林友善驗證的線上申請與審查。組織沿革、負責人、據點照片與品牌影片尚未由甲方提供，以下只保留頁面結構。",
    body: "對外名稱為穆斯林友善驗證數位化系統。若甲方有正式機構名稱、標章使用規範或不可使用的用語，請直接替換本段，不要在畫面上另寫一套名稱。",
    ctaLabel: "",
    ctaHref: "",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    youtubeUrl: "",
  },
  [ContentSlot.NEWS_INTRO]: {
    eyebrow: "公開前台",
    title: "最新消息",
    subtitle: "列表已先建好。正式消息由內容管理替換，未核定的內容不應被當成公告。",
    body: "已發布的消息依日期由新到舊排列。首頁只顯示最新五則，其餘從更多進入。",
    ctaLabel: "",
    ctaHref: "",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    youtubeUrl: "",
  },
  [ContentSlot.VERIFICATION]: {
    eyebrow: "穆斯林友善驗證數位化系統",
    title: "驗證介紹",
    subtitle: "申請順序依需求分析簡報整理。用上方切換流程、費用、朝拜時間與通知草稿。",
    body: "甲方需提供正式朝拜時間表或指定資料來源。以下只保留欄位，不填入推測時間。",
    ctaLabel: "",
    ctaHref: "",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    youtubeUrl: "",
  },
  [ContentSlot.FAQ]: {
    eyebrow: "公開前台",
    title: "常見問題",
    subtitle: "先選分類，再看這一組問答。正式問答可由內容管理整批替換。",
    body: "分類、問題與答案都可以新增、修改或下架。",
    ctaLabel: "",
    ctaHref: "",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    youtubeUrl: "",
  },
  [ContentSlot.TRAINING]: {
    eyebrow: "教育訓練",
    title: "課程",
    subtitle: "每一梯次有介紹、圖片與影片。可切換列表或月曆。",
    body: "這段出現在課程列表上方。正式的教育訓練介紹可在這裡整段替換。",
    ctaLabel: "",
    ctaHref: "",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    youtubeUrl: "",
  },
  [ContentSlot.SUPPORT]: {
    eyebrow: "客服",
    title: "客服",
    subtitle: "前台右下角的按鈕。",
    body: "打開後，前台公開頁的右下角會出現這個按鈕。連結只能填站內路徑。",
    ctaLabel: "客服",
    ctaHref: "/contact",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    youtubeUrl: "",
  },
};

export type EditorialSeed = {
  kind: EditorialKind;
  slug: string;
  groupLabel: string;
  title: string;
  summary: string;
  body: string;
  note: string;
  publishedOn: string | null;
  sortOrder: number;
};

function editorial(seed: EditorialSeed): EditorialSeed {
  return seed;
}

export const DEFAULT_EDITORIAL: EditorialSeed[] = [
  editorial({ kind: EditorialKind.HOME_POINT, slug: "understand", groupLabel: "", title: "先了解制度", summary: "", body: "驗證介紹說明申請順序。正式費用與合約文字尚未核定。", note: "", publishedOn: null, sortOrder: 1 }),
  editorial({ kind: EditorialKind.HOME_POINT, slug: "prepare", groupLabel: "", title: "再準備資料", summary: "", body: "七類申請共用同一份表單骨架。類別名稱與附件仍待甲方確認。", note: "", publishedOn: null, sortOrder: 2 }),
  editorial({ kind: EditorialKind.HOME_POINT, slug: "supplement", groupLabel: "", title: "依結果補件", summary: "", body: "補件會回到要求當下的審查階段，前後內容都留著。", note: "", publishedOn: null, sortOrder: 3 }),
  editorial({ kind: EditorialKind.ABOUT_FACT, slug: "audience", groupLabel: "", title: "服務對象", summary: "", body: "提出驗證申請的業者，以及負責審查與訓練的內部人員", note: "", publishedOn: null, sortOrder: 1 }),
  editorial({ kind: EditorialKind.ABOUT_FACT, slug: "not-yet", groupLabel: "", title: "目前不做", summary: "", body: "金流扣款、自動發證、簡訊與 LINE 通知。線上簽約可測試，正式法律效力待確認。", note: "", publishedOn: null, sortOrder: 2 }),
  editorial({ kind: EditorialKind.ABOUT_FACT, slug: "mailbox", groupLabel: "", title: "聯絡信箱", summary: "", body: "contact@example.test（占位，不可當成正式窗口）", note: "", publishedOn: null, sortOrder: 3 }),
  editorial({ kind: EditorialKind.NEWS, slug: "training-schedule-pending", groupLabel: "", title: "教育訓練梯次仍使用示範課程", summary: "月曆與列表已可瀏覽，題庫與正式教材尚未提供。", body: "目前課程用於確認報名、名額與出席登錄。及格分數、重考次數與影片完課規則待甲方確認後才會生效。此訊息可整篇替換或下架。", note: "", publishedOn: "2026-10-08", sortOrder: 1 }),
  editorial({ kind: EditorialKind.NEWS, slug: "draft-application-open", groupLabel: "", title: "線上申請草稿已開放試用", summary: "業者可以先建立草稿。這則不是正式公告。", body: "試用期間的類別名稱、附件與費用都尚未核定。送出前請再核對甲方提供的正式表單。此訊息可整篇替換或下架。", note: "", publishedOn: "2026-10-01", sortOrder: 2 }),
  editorial({ kind: EditorialKind.NEWS, slug: "fee-table-pending", groupLabel: "", title: "費用表仍待核定", summary: "項目欄位已留好，金額還不能填成正式收費。", body: "這則是示範消息，用來讓首頁在超過五則時出現更多。正式費用以甲方提供的版本為準。", note: "", publishedOn: "2026-09-18", sortOrder: 3 }),
  editorial({ kind: EditorialKind.NEWS, slug: "site-visit-draft", groupLabel: "", title: "現場複審檢查表為初稿", summary: "檢查項目尚未核定，不能當成正式判定標準。", body: "示範消息。拍照、錄影與判定標準待甲方提供後，再替換這段說明。", note: "", publishedOn: "2026-09-05", sortOrder: 4 }),
  editorial({ kind: EditorialKind.NEWS, slug: "signing-trial", groupLabel: "", title: "線上簽署可供測試", summary: "簽署會把人像與手寫簽名寫進 PDF。", body: "示範消息。這份電子簽署是否等同法定電子簽章，仍待甲方法務確認。", note: "", publishedOn: "2026-08-22", sortOrder: 5 }),
  editorial({ kind: EditorialKind.NEWS, slug: "category-names-pending", groupLabel: "", title: "七類名稱尚未定案", summary: "除已知類別外，其餘正式名稱仍待甲方提供。", body: "示範消息。這則日期較早，首頁只顯示較新的五則，這一則要點更多才看得到。", note: "", publishedOn: "2026-08-01", sortOrder: 6 }),
  editorial({ kind: EditorialKind.VERIFICATION_STEP, slug: "read", groupLabel: "", title: "閱讀驗證介紹", summary: "", body: "了解申請順序與尚未核定的項目。朝拜時間表待甲方提供後填入，此處不臆造禮拜時間。", note: "", publishedOn: null, sortOrder: 1 }),
  editorial({ kind: EditorialKind.VERIFICATION_STEP, slug: "fees", groupLabel: "", title: "確認費用", summary: "", body: "費用項目已留欄位。金額、退款與金流服務商未定，系統不會假裝扣款成功。", note: "", publishedOn: null, sortOrder: 2 }),
  editorial({ kind: EditorialKind.VERIFICATION_STEP, slug: "apply", groupLabel: "", title: "填寫申請", summary: "", body: "草稿可分次儲存。缺資料時不能送件。", note: "", publishedOn: null, sortOrder: 3 }),
  editorial({ kind: EditorialKind.VERIFICATION_STEP, slug: "review", groupLabel: "", title: "初審與補件", summary: "", body: "審查人員可要求補件。業者只看到需補充的說明，看不到內部註記。", note: "", publishedOn: null, sortOrder: 4 }),
  editorial({ kind: EditorialKind.VERIFICATION_STEP, slug: "site", groupLabel: "", title: "現場複審", summary: "", body: "檢查表為推論初稿。實地拍照與錄影仍以人工歸檔，尚未綁定手機拍攝流程。", note: "", publishedOn: null, sortOrder: 5 }),
  editorial({ kind: EditorialKind.VERIFICATION_STEP, slug: "sign", groupLabel: "", title: "簽約、證書與續約", summary: "", body: "合約可在線上簽署並下載 PDF。證書仍由管理員在核定後人工登錄。", note: "", publishedOn: null, sortOrder: 6 }),
  editorial({ kind: EditorialKind.FEE, slug: "fee-doc", groupLabel: "", title: "文件初審", summary: "每一申請案", body: "待填", note: "送件前取消是否退費，待確認", publishedOn: null, sortOrder: 1 }),
  editorial({ kind: EditorialKind.FEE, slug: "fee-site", groupLabel: "", title: "現場複審", summary: "每一場所", body: "待填", note: "已派出人員後的取消費，待確認", publishedOn: null, sortOrder: 2 }),
  editorial({ kind: EditorialKind.FEE, slug: "fee-cert-digital", groupLabel: "", title: "電子證書", summary: "核定後", body: "待填", note: "初版不自動產製", publishedOn: null, sortOrder: 3 }),
  editorial({ kind: EditorialKind.FEE, slug: "fee-cert-paper", groupLabel: "", title: "實體證書", summary: "另案申請", body: "待填", note: "印製後不退費與否，待確認", publishedOn: null, sortOrder: 4 }),
  editorial({ kind: EditorialKind.FEE, slug: "fee-renew", groupLabel: "", title: "續約", summary: "到期前辦理", body: "待填", note: "是否需重新現場複審，待確認", publishedOn: null, sortOrder: 5 }),
  editorial({ kind: EditorialKind.FAQ, slug: "who-registers", groupLabel: "申請", title: "哪些類別可以申請穆斯林友善驗證？", summary: "", body: "不僅是食品及用品類產品，各類型服務或場所皆可申請，共分八大類：Halal廚房／餐廳、穆斯林友善餐廳、旅宿、環境、體驗活動、商店、旅行社與 Halal 產品。", note: "", publishedOn: null, sortOrder: 1 }),
  editorial({ kind: EditorialKind.FAQ, slug: "draft-partial", groupLabel: "申請", title: "草稿可以先不填完嗎？", summary: "", body: "可以。系統會保留已填內容；資料齊全後再送件。", note: "", publishedOn: null, sortOrder: 2 }),
  editorial({ kind: EditorialKind.FAQ, slug: "pay-online", groupLabel: "費用", title: "申請驗證需要多少費用？", summary: "", body: "費用依驗證類別與方案而定，註冊並選擇類別後即可取得報價。", note: "", publishedOn: null, sortOrder: 3 }),
  editorial({ kind: EditorialKind.FAQ, slug: "training-required", groupLabel: "訓練", title: "一定要參加教育訓練嗎？", summary: "", body: "需要。無論一般或專案驗證業者，皆須完成線上課程並通過線上測驗。", note: "", publishedOn: null, sortOrder: 4 }),
  editorial({ kind: EditorialKind.FAQ, slug: "auto-certificate", groupLabel: "證書", title: "證書有效期多久？如何續約？", summary: "", body: "證書有效期為二年。到期前系統會提醒續約，可於業者專區帶入既有資料開立續約案件。", note: "", publishedOn: null, sortOrder: 5 }),
  editorial({ kind: EditorialKind.EMAIL_DRAFT, slug: "submitted", groupLabel: "", title: "已收到驗證申請", summary: "送件完成", body: "案件編號與下一步說明。正式寄件名稱與內文待核定。", note: "", publishedOn: null, sortOrder: 1 }),
  editorial({ kind: EditorialKind.EMAIL_DRAFT, slug: "supplement", groupLabel: "", title: "請補充驗證申請資料", summary: "要求補件", body: "只列出需補充的項目，不含內部審查意見。", note: "", publishedOn: null, sortOrder: 2 }),
  editorial({ kind: EditorialKind.EMAIL_DRAFT, slug: "approved", groupLabel: "", title: "驗證申請已核定", summary: "核定", body: "證書尚未自動核發時，信中不寫成已可下載正式證書。", note: "", publishedOn: null, sortOrder: 3 }),
  editorial({ kind: EditorialKind.EMAIL_DRAFT, slug: "renewal", groupLabel: "", title: "驗證效期即將屆滿", summary: "即將到期", body: "提醒日與是否需重新審查，待確認後才寄。", note: "", publishedOn: null, sortOrder: 4 }),
  ...categoryIntroEditorialSeeds().map((item) => editorial({
    kind: EditorialKind.CATEGORY_INTRO,
    slug: item.slug,
    groupLabel: "",
    title: item.title,
    summary: item.summary,
    body: item.body,
    note: "",
    publishedOn: null,
    sortOrder: item.sortOrder,
  })),
];

const SAFE_HREF = /^\/[A-Za-z0-9\-/_]*$/;

export function isSafeHref(value: string): boolean {
  return value === "" || SAFE_HREF.test(value);
}

/** 客服按鈕可以連站內頁，或連到 https 的客服、LINE 等外部網址。 */
export function isSupportUrl(value: string): boolean {
  if (isSafeHref(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function youtubeVideoId(value: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.replace(/^www\./, "");
    const idPattern = /^[\w-]{11}$/;
    if (host === "youtu.be") {
      const id = (url.pathname.split("/").filter(Boolean)[0] ?? "").split("?")[0] ?? "";
      return idPattern.test(id) ? id : null;
    }
    if (
      host === "youtube.com"
      || host === "m.youtube.com"
      || host === "music.youtube.com"
      || host === "youtube-nocookie.com"
    ) {
      const fromQuery = url.searchParams.get("v") ?? "";
      if (idPattern.test(fromQuery)) return fromQuery;
      const parts = url.pathname.split("/").filter(Boolean);
      const kind = parts[0] ?? "";
      const id = kind === "embed" || kind === "shorts" || kind === "live" || kind === "v" ? parts[1] ?? "" : "";
      return idPattern.test(id) ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function formatContractNo(year: number, sequence: number): string {
  return `CT-${year}-${String(sequence).padStart(5, "0")}`;
}

export function taipeiDateLabel(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function taipeiDateTimeLabel(date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date).replace(" ", " ");
}
