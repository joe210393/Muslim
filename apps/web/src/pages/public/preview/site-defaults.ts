import { EditorialKind, VERIFICATION_CATEGORY_INTROS, VERIFICATION_INTRO, VERIFICATION_PROCESS_STEPS, type SiteBuiltinSlug, type SiteSectionStyle, type SiteWidgetStyle } from "@mf/contracts";
import type { EditorialEntry, PublicSite, SiteSlot } from "../../../services/types";
import type { ListItem, Section, Widget, WidgetKind, Width } from "./preview-pages";

type WidgetInput = Partial<Omit<Widget, "items" | "style">> & { style?: SiteWidgetStyle; items?: Array<Partial<ListItem>> };

/** id 依建立順序編號，同一份資料每次產生的版面都一樣。 */
function builder(slug: string) {
  let count = 0;
  const id = () => `${slug}-${++count}`;
  const w = (kind: WidgetKind, input: WidgetInput = {}): Widget => ({
    kicker: "",
    title: "",
    body: "",
    image: "",
    link: "",
    hidden: false,
    table: [],
    ...input,
    id: id(),
    kind,
    style: input.style ?? "",
    items: (input.items ?? []).map((item) => ({ kicker: "", title: "", body: "", image: "", badge: "", link: "", ...item, id: id() })),
  });
  const s = (name: string, columns: Array<[Width, Widget[]]>, style: SiteSectionStyle = "", hidden = false): Section => ({
    id: id(),
    name,
    style,
    hidden,
    columns: columns.map(([width, widgets]) => ({ id: id(), width, widgets })),
  });
  return { w, s };
}

const verificationCards = VERIFICATION_CATEGORY_INTROS.map((item) => ({
  title: item.title,
  kicker: item.titleEn,
  body: `${item.summary}\n\n驗證內容 (Certification Guidelines)\n${item.guidelines.map((row, index) => `${index + 1}. ${row.zh}`).join("\n")}`,
  image: `/home/${item.key}-banner.webp`,
  badge: item.sealSrc,
  link: "/login",
}));

const places = [
  ["/preview/jiufen.jpg", "九份", "山城夜色與海面燈火。"],
  ["/preview/taipei101.jpg", "台北 101", "城市天際線。"],
  ["/preview/sunmoon.jpg", "日月潭", "日出時的湖面。"],
  ["/preview/beach.jpg", "宜蘭內埤", "海岸與礁石。"],
  ["/preview/nightmarket.jpg", "饒河夜市", "夜市燈籠與人潮。"],
  ["/preview/hydrangea.jpg", "陽明山", "繡球花季。"],
  ["/preview/tamsui.jpg", "淡水漁人碼頭", "河岸與夕色。"],
  ["/preview/cks.jpg", "中正紀念堂", "廣場與牌樓。"],
  ["/preview/matsu.jpg", "馬祖芹壁", "石頭聚落。"],
  ["/preview/fulong.jpg", "福隆", "遊客中心與海岸。"],
  ["/preview/spot-shifen.jpg", "十分瀑布", "有人同行的風景。"],
  ["/preview/spot-yehliu.jpg", "野柳", "地質公園。"],
] as const;

const activities = [
  ["/preview/act-onion.jpg", "星寶蔥體驗", "手作與在地食材。"],
  ["/preview/act-kiln.jpg", "蘭陽窯", "窯燒體驗。"],
  ["/preview/act-honey.jpg", "大禾蜜工坊", "蜂蜜與工坊參觀。"],
  ["/preview/spot-tamsui.jpg", "淡水", "有人的街景與河岸。"],
  ["/preview/group-cks.jpg", "紀念堂合影", "團體行程的停留。"],
  ["/preview/group-935.jpg", "同行的旅客", "旅程裡的團體照。"],
] as const;

const dishes = [
  ["/preview/food-hotpot.jpg", "鍋物", "熱湯、肉片與蔬菜。"],
  ["/preview/food-lulu.jpg", "露露廚房", "南洋料理。"],
  ["/preview/food-spring.jpg", "春不老驛站", "餐食照片。"],
  ["/preview/food-moona.jpg", "暮娜餐館", "Halal 餐廳餐點。"],
  ["/preview/food-moona-2.jpg", "暮娜餐館", "另一道餐點。"],
  ["/preview/food-veg.jpg", "三合餅舖", "蔬食餐廳。"],
  ["/preview/food-plate.jpg", "盤中餐", "擺盤與配菜。"],
  ["/preview/hero-food.jpg", "共餐", "主視覺裡的 Halal 餐桌。"],
] as const;

const rooms = [
  ["/preview/stay-room.jpg", "客房", "乾淨床組與木質牆面。"],
  ["/preview/stay-prayer.jpg", "禮拜方向", "禮拜毯、時間表與朝向。"],
  ["/preview/stay-159.jpg", "朝拜時間", "客房裡的時間表、禮拜毯與朝向。"],
] as const;

const mosques = [
  ["/preview/mosque-taichung.jpg", "台中清真寺", "圓頂、邦克樓與寺名。"],
  ["/preview/mosque-taipei.jpg", "台北文化清真寺", "城市裡的禮拜場所。"],
  ["/preview/mosque-kaohsiung.jpg", "高雄清真寺", "南部的清真寺。"],
  ["/preview/mosque-tainan.jpg", "台南清真寺", "台南的禮拜場所。"],
  ["/preview/mosque-donggang.jpg", "東港清真寺", "屏東東港。"],
  ["/preview/mosque-dayuan.jpg", "大園清真寺", "桃園大園。"],
  ["/preview/mosque-hualien.jpg", "花蓮清真寺", "東部的禮拜場所。"],
] as const;

const regions = [
  ["台北", "/preview/region-taipei.jpg"],
  ["新北", "/preview/region-newtaipei.jpg"],
  ["桃園", "/preview/region-taoyuan.jpg"],
  ["新竹", "/preview/region-hsinchu.jpg"],
  ["苗栗", "/preview/region-miaoli.jpg"],
  ["台中", "/preview/region-taichung.jpg"],
  ["彰化", "/preview/region-changhua.jpg"],
  ["南投", "/preview/region-nantou.jpg"],
  ["嘉義", "/preview/region-chiayi.jpg"],
  ["台南", "/preview/region-tainan.jpg"],
  ["高雄", "/preview/region-kaohsiung.jpg"],
  ["屏東", "/preview/region-pingtung.jpg"],
  ["宜蘭", "/preview/region-yilan.jpg"],
  ["台東", "/preview/region-taitung.jpg"],
  ["金門", "/preview/region-kinmen.jpg"],
] as const;

function photos(rows: ReadonlyArray<readonly [string, string, string]>) {
  return rows.map(([image, title, body]) => ({ image, title, body }));
}

function byKind(site: PublicSite | undefined, kind: EditorialKind) {
  return (site?.entries ?? []).filter((item) => item.kind === kind).sort((left, right) => {
    if (kind === EditorialKind.NEWS) return (right.publishedOn ?? "").localeCompare(left.publishedOn ?? "");
    return left.sortOrder - right.sortOrder;
  });
}

function chunks<T>(rows: T[], size = 60) {
  const out: T[][] = [];
  for (let index = 0; index < rows.length; index += size) out.push(rows.slice(index, index + size));
  return out;
}

function joined(...parts: Array<string | null | undefined>) {
  return parts.map((part) => (part ?? "").trim()).filter(Boolean).join("\n\n");
}

/** 舊內容管理的文字段落。多半是示範說明，預設隱藏，在編輯器按「顯示」才上前台。 */
function oldSlot(b: ReturnType<typeof builder>, name: string, slot: SiteSlot | null | undefined, extra: Widget[] = []) {
  if (!slot && extra.length === 0) return [];
  const widgets: Widget[] = [];
  if (slot) {
    widgets.push(b.w("heading", { kicker: slot.eyebrow, title: slot.title }));
    const body = joined(slot.subtitle, slot.body);
    if (body) widgets.push(b.w("text", { title: "內文", body }));
    if (slot.ctaLabel && slot.ctaHref.startsWith("/")) widgets.push(b.w("button", { title: slot.ctaLabel, link: slot.ctaHref }));
    if (slot.secondaryCtaLabel && slot.secondaryCtaHref.startsWith("/")) widgets.push(b.w("button", { title: slot.secondaryCtaLabel, link: slot.secondaryCtaHref, style: "ghost" }));
  }
  return [b.s(name, [["1/1", [...widgets, ...extra]]], "", true)];
}

function entryCards(b: ReturnType<typeof builder>, entries: EditorialEntry[]) {
  return entries.length ? [b.w("cards", { style: "points", items: entries.map((item) => ({ title: item.title, body: item.body })) })] : [];
}

export function defaultSections(slug: SiteBuiltinSlug, site?: PublicSite): Section[] {
  const b = builder(slug);
  const { w, s } = b;
  const banner = (image: string, kicker: string, title: string, body: string) => s("頁首大圖", [["1/1", [w("banner", { image, kicker, title, body })]]], "full");
  switch (slug) {
    case "home": {
      const faqs = byKind(site, EditorialKind.FAQ);
      return [
        s("主視覺", [["1/1", [w("image", { title: "主視覺", image: "/home/hero.webp", style: "natural" })]]], "full"),
        s("驗證好處", [["1/1", [
          w("heading", { kicker: "The Benefits of Muslim-friendly Certification", title: "穆斯林友善驗證的好處" }),
          w("text", {
            title: "說明",
            body: "伊斯蘭教是全世界第二大宗教，穆斯林族群占全世界人口的四分之一。此外，每年來台遊玩的穆斯林逐年上升，有人、就有消費、就有金流。Halal友善驗證能方便穆斯林在採買上找到符合伊斯蘭飲食要求的用品，提升商品競爭力，成功接軌國際穆斯林市場。\n\nIslam is the second largest religion in the world, with over 1.9 billion Muslims, making up a quarter of the global population. Additionally, the number of Muslims visiting Taiwan has been steadily increasing. Tourists influx leads to consumption and cash flow. Muslim-friendly certification helps Muslims to find products that meet Islamic dietary requirements, enhancing the competitiveness of products and successfully connecting with the global Muslim market.",
          }),
          w("button", { title: "驗證申請", link: "/login" }),
          w("button", { title: "報名課程", link: "/courses", style: "ghost" }),
        ]]]),
        s("驗證類別", [["1/1", [
          w("heading", { kicker: VERIFICATION_INTRO.titleEn, title: VERIFICATION_INTRO.title, body: `${VERIFICATION_INTRO.lead}\n${VERIFICATION_INTRO.leadEn}` }),
          w("cards", {
            style: "points",
            items: VERIFICATION_CATEGORY_INTROS.map((item) => ({
              title: item.title,
              kicker: item.titleEn,
              body: `${item.summary}\n\n驗證內容 (Certification Guidelines)\n${item.guidelines.map((row, index) => `${index + 1}. ${row.zh}`).join("\n")}`,
              image: `/home/${item.key}-banner.webp`,
              badge: item.sealSrc,
              link: `/#cat-${item.key}`,
            })),
          }),
        ]]]),
        s("驗證流程", [["1/1", [
          w("heading", { kicker: "Certification Process", title: "驗證流程" }),
          w("steps", { items: VERIFICATION_PROCESS_STEPS.map((item) => ({ title: item.title, body: item.body })) }),
          w("button", { title: "開始申請", link: "/login" }),
        ]]], "box"),
        s("教育訓練", [["1/1", [
          w("heading", { kicker: "Training", title: "教育訓練" }),
          w("text", {
            title: "說明",
            body: "協助業者與從業人員建立穆斯林友善接待與驗證實務知識。完成課程並通過線上測驗，即可取得時數證明；非驗證業者與專案學員也能報名教育訓練。",
          }),
          w("courses", { title: "課程清單" }),
          w("button", { title: "報名課程入口", link: "/courses" }),
        ]]]),
        s("常見問題", [["1/1", [
          w("heading", { kicker: "FAQ", title: "常見問題" }),
          w("faq", {
            items: (faqs.length
              ? faqs
              : [
                  { title: "哪些類別可以申請穆斯林友善驗證？", body: "不僅是食品及用品類產品，各類型服務或場所皆可申請。", groupLabel: "申請" },
                  { title: "一定要參加教育訓練嗎？", body: "需要。無論一般或專案驗證業者，皆須完成線上課程並通過線上測驗。", groupLabel: "訓練" },
                  { title: "證書有效期多久？如何續約？", body: "證書有效期為二年。到期前系統會提醒續約。", groupLabel: "證書" },
                ]).map((item) => ({
              kicker: "groupLabel" in item ? item.groupLabel : "",
              title: item.title,
              body: item.body,
            })),
          }),
          w("button", { title: "申請驗證", link: "/login" }),
        ]]]),
        s("聯絡我們", [["1/1", [
          w("heading", { kicker: "Contact Us", title: "聯絡我們" }),
          w("text", {
            title: "窗口",
            body: "伊斯蘭商務發展有限公司 Islamic Commercial Development Ltd.\n+886-3-935-1581 / +886-3-936-0800\nservice@icdhalal.com\n09:00–18:00（週一至週五）",
          }),
          w("button", { title: "業者登入", link: "/login" }),
        ]]]),
      ];
    }
    case "verification": {
      const fees = byKind(site, EditorialKind.FEE);
      const steps = byKind(site, EditorialKind.VERIFICATION_STEP);
      const oldExtra = [
        ...(steps.length ? [w("steps", { items: steps.map((item) => ({ title: item.title, body: item.body })) })] : []),
        ...(fees.length ? [w("table", { title: "費用", table: [["項目", "計費", "金額", "退費"], ...fees.map((fee) => [fee.title, fee.summary, fee.body, fee.note])] })] : []),
      ];
      return [
        banner("/preview/mosque-taichung.jpg", "CERTIFICATION", VERIFICATION_INTRO.title, VERIFICATION_INTRO.lead),
        s("類別說明", [["1/1", [
          w("heading", { kicker: VERIFICATION_INTRO.titleEn, title: VERIFICATION_INTRO.title, body: `${VERIFICATION_INTRO.lead}\n${VERIFICATION_INTRO.leadEn}` }),
          w("cards", { style: "points", items: verificationCards }),
        ]]]),
        s("驗證流程", [["1/1", [
          w("heading", { kicker: "Certification Process", title: "驗證流程" }),
          w("steps", { items: VERIFICATION_PROCESS_STEPS.map((item) => ({ title: item.title, body: item.body })) }),
          w("button", { title: "登入後建立申請", link: "/login" }),
        ]]], "box"),
        ...oldSlot(b, "舊版驗證介紹", site?.verification, oldExtra),
      ];
    }
    case "places":
      return [
        banner("/preview/sunmoon.jpg", "TAIWAN", "先看這座島", "全景、有人的景點、體驗，以及業者所在的縣市。"),
        s("全景", [["1/1", [w("heading", { title: "全景" }), w("cards", { style: "gallery", items: photos(places) })]]]),
        s("有人的風景與體驗", [["1/1", [w("heading", { title: "有人的風景與體驗" }), w("cards", { style: "gallery", items: photos(activities) })]]]),
        s("縣市", [["1/1", [w("heading", { title: "縣市" }), w("cards", { style: "place", items: regions.map(([title, image]) => ({ title, image })) })]]]),
      ];
    case "dining":
      return [
        banner("/preview/food-lulu.jpg", "HALAL TABLE", "用餐", "這些是餐食與餐廳照片，用來說明驗證想保護的餐桌。照片本身不是證書。"),
        s("餐食", [["1/1", [
          w("cards", { style: "gallery", items: photos(dishes) }),
          w("image", { title: "Muslim-friendly Shop 商品橫幅", image: "/preview/banner-shop.png", style: "natural" }),
        ]]]),
      ];
    case "stay":
      return [
        banner("/preview/stay-room.jpg", "STAY", "住下來，找得到方向。", "旅宿看房間與早餐。環境驗證看祈禱室、洗手間和指標。清真寺照片讓人知道台灣已經有這些場所。"),
        s("旅宿", [["1/1", [w("heading", { title: "旅宿" }), w("cards", { style: "gallery", items: photos(rooms) })]]]),
        s("清真寺", [["1/1", [w("heading", { title: "清真寺" }), w("cards", { style: "gallery", items: photos(mosques) })]]]),
      ];
    case "about":
      return [
        banner("/preview/taipei101-far.jpg", "MUSLIMTW", "關於這個前台", "MuslimTW 把旅遊畫面和驗證申請放在一起。旅客先認識台灣，業者再沿著七類表單送件。"),
        s("為什麼", [
          ["1/2", [w("image", { title: "得獎實績主視覺", image: "/preview/hero-award.png" })]],
          ["1/2", [
            w("heading", { kicker: "WHY", title: "好看，是為了讓人願意讀下去。" }),
            w("text", { title: "說明", body: "現有前台偏表單說明。這一版用輪播、七類標章、風景、餐食、旅宿和清真寺，把同一件事說得比較像一個地方，而不只是一份申請。" }),
            w("text", { title: "待確認", body: "正式名稱、費用、電話和地址仍待單位確認。" }),
          ]],
        ], "band"),
        ...oldSlot(b, "舊版關於我們", site?.about, entryCards(b, byKind(site, EditorialKind.ABOUT_FACT))),
      ];
    case "news": {
      const intro = site?.newsIntro;
      const news = byKind(site, EditorialKind.NEWS);
      return [
        banner("/preview/hero-award.png", intro?.eyebrow || "NEWS", intro?.title || "最新消息", intro?.subtitle || ""),
        s("消息", [["1/1", chunks(news).map((rows) => w("cards", {
          style: "points",
          items: rows.map((item) => ({ kicker: item.publishedOn ?? "", title: item.title, body: joined(item.summary, item.body), image: item.imageUrl ?? "" })),
        }))]]),
      ];
    }
    case "faq": {
      const intro = site?.faq;
      const faqs = byKind(site, EditorialKind.FAQ);
      return [
        banner("/preview/fulong.jpg", intro?.eyebrow || "FAQ", intro?.title || "常見問題", intro?.subtitle || ""),
        s("問答", [["1/1", chunks(faqs).map((rows) => w("faq", { items: rows.map((item) => ({ kicker: item.groupLabel, title: item.title, body: item.body })) }))]]),
      ];
    }
    case "contact":
      return [
        banner("/home/hero.webp", "CONTACT", "聯絡我們", "伊斯蘭商務發展有限公司 Islamic Commercial Development Ltd."),
        s("聯絡", [["1/1", [
          w("text", { title: "窗口", body: "+886-3-935-1581 / +886-3-936-0800\nservice@icdhalal.com\n09:00–18:00（週一至週五）" }),
          w("button", { title: "看常見問題", link: "/faq" }),
          w("button", { title: "業者登入", link: "/login", style: "ghost" }),
        ]]]),
      ];
    case "courses": {
      const intro = site?.training;
      return [
        s("介紹", [["1/1", [
          w("heading", { kicker: intro?.eyebrow || "教育訓練", title: intro?.title || "課程" }),
          w("text", { title: "說明", body: joined(intro?.subtitle || "每一梯次有介紹、圖片與影片。可切換列表或月曆。", intro?.body) }),
        ]]]),
        s("課程", [["1/1", [w("courses", { title: "課程清單" })]]]),
      ];
    }
  }
}
