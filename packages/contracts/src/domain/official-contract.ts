import { parse as parseHtml, type HTMLElement, type Node as HtmlNode, type TextNode } from "node-html-parser";
import { addDaysDateOnly, certificateDefaultUntil, dayAfterDateOnly, isValidDateOnly, taipeiDateString, taipeiDaysUntil } from "./certification";
import {
  CONTRACT_REMITTANCE_FIELD_DEFS,
  CONTRACT_REMITTANCE_REQUIRED_KEYS,
  blankContractFieldDisplay,
  contractFieldLabel,
  isContractCheckboxField,
  isContractRemittanceField,
  isUnresolvedContractFieldText,
} from "./contract-fields";
import { compactRuns, parseSafeStyle, type TextAlignValue, type TextRun } from "./rich-text";

/** 依《2.穆斯林友善驗證合約書_空白》（旅宿資料夾版本）整理的正式合約範本。 */
export const OFFICIAL_CONTRACT_TITLE = "穆斯林友善場域驗證合約書";

function field(key: string) {
  return `<span data-contract-field="${key}" class="contract-field">${contractFieldLabel(key)}</span>`;
}

function seal(kind: "company" | "person") {
  return `<span data-contract-seal="${kind}" class="contract-seal" contenteditable="false">${kind === "company" ? "公司大章" : "負責人小章"}</span>`;
}

/** 正式範本收款區塊。只放變數，發約時再帶入銀行、分行、代碼、帳號與戶名。 */
export const OFFICIAL_CONTRACT_REMITTANCE_HTML =
  "銀行：{{bankName}}<br>分行：{{branchName}}<br>銀行代碼：{{bankCode}}<br>戶名：{{accountName}}<br>帳號：{{accountNo}}";

const LEGACY_OFFICIAL_REMITTANCE_HTML =
  "銀行：中國信託羅東分行 822<br>戶名：伊斯蘭商務發展有限公司<br>帳號：164-540260259";

/**
 * 預設合約為 HTML：可在範本編輯器直接排版／畫表格。
 * 黃底可填欄位為 data-contract-field；大小章為 data-contract-seal。
 */
export const OFFICIAL_CONTRACT_BODY = `<p>立約方：</p>
<p>伊斯蘭商務發展有限公司（以下簡稱甲方）</p>
<p>${field("partyBName")}（以下簡稱乙方）</p>
<p>一、輔導及驗證場域與項目：</p>
<p>（一）驗證場域名稱：${field("siteName")}</p>
<p>（二）驗證項目與費用：（下表未選取或申請書以外之項目不在本合約約定範圍內）</p>
<table>
<tr><th>驗證類別</th><th>項目</th></tr>
<tr><td>${field("checkHalalKitchen")}Halal廚房</td><td>1. Halal中英文菜單。<br>2. 廚房：為全Halal廚房，製作Halal餐點之廚房設備、使用之廚具、餐具、器具、洗劑。<br>3. 食材：製作Halal餐點之各類原物料、醬料、調味料。</td></tr>
<tr><td>${field("checkHalalRestaurant")}Halal餐廳<br>${field("checkMuslimFriendlyRestaurant")}穆斯林友善餐廳<br>${field("checkMealBreakfast")}早餐<br>${field("checkMealLunch")}午餐<br>${field("checkMealDinner")}晚餐<br>${field("checkMealDrink")}飲品<br>${field("checkMealSnack")}點心</td><td>1. Halal中英文菜單。<br>2. 廚房：為 ${field("checkFullHalalKitchen")}全Halal廚房 ${field("checkPartialKitchen")}部分專區廚房，製作Halal餐點之廚房設備、使用之廚具、餐具、器具、洗劑。<br>3. 食材：製作Halal餐點之各類原物料、醬料、調味料。<br>4. ${field("checkRestaurantRestroom")}洗手間：備有淨下設施。</td></tr>
<tr><td>穆斯林友善旅宿<br>${field("lodgingWithBreakfast")}含早餐<br>${field("lodgingWithoutBreakfast")}不含早餐</td><td>1. ${field("itemBreakfast")}早餐：提供Halal早餐、製作Halal早餐之廚房及廚具、餐具、器具、洗劑等。<br>2. ${field("itemGuestRoom")}客房：標示麥加方向貼紙、備有禱告毯、無提供酒精飲料及非Halal點心、無人物或動物畫像掛畫、洗手間裝設有淨下設施。</td></tr>
<tr><td>${field("checkExperience")}穆斯林友善體驗活動<br>${field("checkExperienceWithFood")}含食用品<br>${field("checkExperienceWithoutFood")}不含食用品</td><td>1. 內容：穆斯林於乙方DIY活動使用之器材及場地。<br>2. 材料：穆斯林於乙方DIY活動使用之各類原物料、醬料、調味料、餐具、器具、洗劑等。<br>3. 洗手間：備有淨下設施。</td></tr>
<tr><td>${field("checkEnvironment")}穆斯林友善環境</td><td>1. 祈禱室：應備有禱告毯、麥加方向貼紙、禱告時間表、屏風、時鐘、鞋櫃、拖鞋。<br>2. 洗手間：備有淨下設施。</td></tr>
<tr><td>${field("checkShop")}穆斯林友善商店</td><td>1. 專區：販售Halal產品之專用區。<br>2. 產品：有Halal標示或證書可證明其Halal狀態之產品。</td></tr>
</table>
<p>二、費用總價與續約費用：</p>
<p>（一）乙方申請輔導與驗證費用總金額為新臺幣 ${field("feeAmount")} 元。（稅外加）</p>
<p>（二）甲方於完成本合約之簽署並收訖合約款項後始進行本合約相關之輔導驗證服務。</p>
<p>（三）甲方匯款帳號<br>${OFFICIAL_CONTRACT_REMITTANCE_HTML}</p>
<p>（四）合約期間屆滿後，如雙方有意續約者，則另以書面議定之。</p>
<p>三、有效期限：</p>
<p>除本合約另有約定者外，本合約有效期間自甲方確認用印日起算一年。</p>
<p>四、輔導、驗證程序：</p>
<p>（一）乙方應依照《伊斯蘭商務發展有限公司穆斯林友善驗證規範》（如附件）提供甲方驗證所需之文件，甲方並得至現場輔導訪視或視訊查核，乙方除因營業場所施工整修或暫停營業之外，若無不可抗力之因素，應配合甲方執行。乙方如無故不配合者，則甲方於限期催告乙方配合仍未配合時，則視為雙方同意終止本合約，甲方已收取之費用不予退還。</p>
<p>（二）甲方依《伊斯蘭商務發展有限公司穆斯林友善驗證規範》之標準開列乙方應改善之清單，乙方應於甲方所定之期間內予以修正，若逾期未修正或改善，則甲方於限期催告乙方完成改善仍未完成時，則視為雙方同意終止本合約，甲方已收取之費用不予退還。</p>
<p>（三）乙方通過甲方驗證所需文件及查核作業，繳納驗證費用、簽約並完成驗證程序後，甲方即會核發驗證許可證書。</p>
<p>五、廣告宣傳：</p>
<p>（一）甲方同意乙方於取得驗證項目資格後，於本合約有效期間內得使用甲方核發之驗證許可證書及圖示，惟於各項文宣或廣告張貼前需告知甲方，並經雙方討論同意後使用。</p>
<p>（二）乙方同意其所提供之單位營業資訊、活動及產品訊息，甲方得合理用於國內外推廣穆斯林市場。</p>
<p>六、抽查、記點、罰則：</p>
<p>（一）於驗證許可證書有效期限內，甲方得不定期派人員至現場輔導、檢查乙方驗證之項目，乙方除因營業場所施工整修或暫停營業之外，若無不可抗力之因素，應配合甲方執行。乙方如無故不配合者，甲方得撤銷已核發之合格證明，乙方並應繳回驗證許可證書。甲方已收取之費用不予退還。</p>
<p>（二）於驗證許可證書有效期限內，如甲方發現乙方有發生《伊斯蘭商務發展有限公司穆斯林友善驗證規範》（如附件）所示之違規事項時，甲方依該條列記點，如乙方累積違規事項達五點時，甲方得撤銷已核發之合格證明，乙方並應繳回驗證許可證書。甲方已收取之費用不予退還。</p>
<p>（三）乙方如將驗證許可證書轉讓、借予他方使用者，甲方得撤銷已核發之合格證明，乙方並應繳回驗證許可證書。甲方已收取之費用不予退還。</p>
<p>（四）乙方因違反《伊斯蘭商務發展有限公司穆斯林友善驗證規範》而被甲方記點時，乙方應於七日內改善，如乙方未如期改善完畢，甲方得按違規項目持續計點，直至乙方改善完畢為止。</p>
<p>（五）於驗證許可證書有效期限內，乙方申請驗證項目內容若有變更，乙方需主動告知，若未主動告知變更項目，甲方得依《伊斯蘭商務發展有限公司穆斯林友善驗證規範》撤銷已核發之驗證許可證書。</p>
<p>（六）乙方被通報未落實本合約之項目或供應本合約以外之項目給穆斯林旅客，而遭第三人請求損害賠償時，乙方須自行處理且負擔賠償責任。</p>
<p>七、其他：</p>
<p>（一）乙方如經甲方撤銷驗證許可證書，若有拒絕繳回驗證許可證書或繼續使用驗證許可證書或對外宣稱具有經過甲方驗證合格之資格者，應給付甲方之相當於本合約費用五倍之懲罰性違約金。</p>
<p>（二）乙方如將驗證許可證書轉讓、借予他方使用者，應給付甲方之相當於本合約費用五倍之懲罰性違約金。</p>
<p>八、合約終止：</p>
<p>（一）於本合約有效期間內，除經雙方書面同意或本合約另有規定外，不得任意終止或解除本合約。</p>
<p>（二）任一方如有違反本合約之約定，經他方以書面通知限期改正，仍逾期未改善者，他方得以書面通知終止本合約，並請求損害賠償。</p>
<p>（三）任一方若有破產、清算、解散、重整、停止營業、歇業等情事，或有票據退票、遭拒絕往來或其他減損其債信之情事時，他方得不經預告立即終止本合約。</p>
<p>九、甲乙雙方同意，皆負有保密義務，不得將驗證期間之作業細節如費用、流程、產品內容透露第三方得知，惟事前經他方書面同意者，不在此限。</p>
<p>十、本合約書一式兩份，經雙方簽章後生效，甲乙雙方各存一份。</p>
<p>十一、本合約未盡事宜，得依甲乙雙方之合意或因相關法令之變更，以書面修訂之。</p>
<p>十二、本合約之成立、解釋與執行應以中華民國法律為準據法。</p>
<p>十三、就本合約所生之任何爭議事項，如經涉訟，雙方合意以臺灣宜蘭地方法院為第一審管轄法院。</p>
<p>十四、附件《伊斯蘭商務發展有限公司穆斯林友善驗證規範》為本合約之一部分，與本合約具有同一效力。</p>
<p>合約編號：${field("contractNo")}</p>
<p>發出日期：${field("issuedOn")}</p>
<section data-contract-parties="true" class="contract-parties">
<p class="contract-parties-title"><strong>立約方</strong></p>
<div class="contract-parties-grid">
<div class="contract-parties-col" data-party="a">
<p>甲方：伊斯蘭商務發展有限公司${seal("company")}</p>
<p>負責人：簡佩平${seal("person")}</p>
<p>統編：91001128</p>
<p>地址：宜蘭縣宜蘭市神農路一段1號</p>
</div>
<div class="contract-parties-col" data-party="b">
<p>乙方：${field("partyBName")}</p>
<p>負責人：${field("partyBOwner")}</p>
<p>統編：${field("partyBTaxId")}</p>
<p>地址：${field("partyBAddress")}</p>
</div>
</div>
<p class="contract-parties-date">中華民國 ${field("signYear")} 年 ${field("signMonth")} 月 ${field("signDay")} 日</p>
</section>
`;

export type ContractFillValues = {
  organizationName: string;
  taxId: string;
  contractNo: string;
  issuedOn: string;
  partyBName?: string;
  partyBAddress?: string;
  partyBOwner?: string;
  partyBTaxId?: string;
  siteName?: string;
  feeAmount?: string;
  checkHalalKitchen?: boolean;
  checkHalalRestaurant?: boolean;
  checkMuslimFriendlyRestaurant?: boolean;
  checkMealBreakfast?: boolean;
  checkMealLunch?: boolean;
  checkMealDinner?: boolean;
  checkMealDrink?: boolean;
  checkMealSnack?: boolean;
  checkFullHalalKitchen?: boolean;
  checkPartialKitchen?: boolean;
  checkRestaurantRestroom?: boolean;
  lodgingWithBreakfast?: boolean;
  lodgingWithoutBreakfast?: boolean;
  itemBreakfast?: boolean;
  itemGuestRoom?: boolean;
  checkExperience?: boolean;
  checkExperienceWithFood?: boolean;
  checkExperienceWithoutFood?: boolean;
  checkEnvironment?: boolean;
  checkShop?: boolean;
  productFood?: boolean;
  productNonFood?: boolean;
  productCount1?: boolean;
  productCount2?: boolean;
  productCount3?: boolean;
  productCount4?: boolean;
  productCount5?: boolean;
  productCount6?: boolean;
  productCount7?: boolean;
  productNameZh1?: string;
  productNameEn1?: string;
  productNameZh2?: string;
  productNameEn2?: string;
  productNameZh3?: string;
  productNameEn3?: string;
  productNameZh4?: string;
  productNameEn4?: string;
  productNameZh5?: string;
  productNameEn5?: string;
  productNameZh6?: string;
  productNameEn6?: string;
  productNameZh7?: string;
  productNameEn7?: string;
  signYear?: string;
  signMonth?: string;
  signDay?: string;
};

function box(on: boolean | undefined) {
  return on ? "☑" : "□";
}

export function isContractHtml(body: string): boolean {
  const trimmed = body.trim();
  // 舊標記含 <<<TABLE>>>，字面上看起來像 <table，不可誤判成 HTML
  if (trimmed.includes("<<<TABLE>>>") || trimmed.includes("<<<PARTIES>>>") || trimmed.includes("<<<ENDTABLE>>>")) return false;
  const looksHtml = /<(?:p|table|h[1-6]|ul|ol|section|div)\b/i.test(trimmed) || trimmed.includes("data-contract-field");
  // HTML 範本可同時保留 {{bankName}} 這類收款變數，不可因此改走舊標記轉換。
  if (looksHtml) return true;
  if (/\{\{\w+\}\}/.test(trimmed) || trimmed.includes("〈大章〉") || trimmed.includes("〈小章〉")) return false;
  return false;
}

/** 舊標記／純文字轉成可編輯 HTML。 */
export function legacyContractToHtml(body: string): string {
  if (isContractHtml(body)) return sanitizeContractHtml(body);
  let next = body;
  next = next.replace(/\{\{(\w+)\}\}/g, (_all, key: string) => `<span data-contract-field="${key}" class="contract-field">${contractFieldLabel(key)}</span>`);
  next = next.replaceAll("〈大章〉", seal("company"));
  next = next.replaceAll("〈小章〉", seal("person"));
  const tableRe = /<<<TABLE>>>\n?([\s\S]*?)<<<ENDTABLE>>>/g;
  next = next.replace(tableRe, (_all, raw: string) => {
    const rows = String(raw)
      .split("\n")
      .filter((line) => line.includes("||"))
      .map((line, index) => {
        const [leftPart, ...rightParts] = line.split("||");
        const left = (leftPart ?? "").replaceAll("<<BR>>", "<br>").trim();
        const right = rightParts.join("||").replaceAll("<<BR>>", "<br>").trim();
        const tag = index === 0 ? "th" : "td";
        return `<tr><${tag}>${left}</${tag}><${tag}>${right}</${tag}></tr>`;
      });
    return `<table>${rows.join("")}</table>`;
  });
  const partiesAt = next.indexOf("<<<PARTIES>>>");
  let main = partiesAt >= 0 ? next.slice(0, partiesAt) : next;
  let parties = partiesAt >= 0 ? next.slice(partiesAt + "<<<PARTIES>>>".length).replace(/^\n+/, "") : "";
  if (!parties) {
    const signatureBlock = /\n立約方[：:]\s*\n+\s*甲方[：:]/;
    const match = main.match(signatureBlock);
    if (match && match.index != null && match.index > main.length * 0.4) {
      parties = main.slice(match.index).replace(/^\n+/, "");
      main = main.slice(0, match.index);
    }
  }
  const paragraphs = (text: string) =>
    text
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => (line.startsWith("<table") || line.startsWith("<section") ? line : `<p>${line}</p>`))
      .join("\n");
  const html = `${paragraphs(main)}${parties ? `\n<section data-contract-parties="true">${paragraphs(parties)}</section>` : ""}`;
  return sanitizeContractHtml(html || `<p>${escapeHtml(body)}</p>`);
}

export function ensureContractHtml(body: string): string {
  const html = isContractHtml(body) ? sanitizeContractHtml(body) : legacyContractToHtml(body);
  return upgradePartiesLayout(html);
}

/**
 * 已發出合約的立約頁若仍是舊直式段落，讀取／下載時升級成甲乙雙方對列版式。
 * 範本升版不會改 bodySnapshot，所以這裡補上。
 */
export function upgradePartiesLayout(html: string): string {
  const root = parseHtml(`<div id="root">${html}</div>`);
  const container = root.querySelector("#root");
  if (!container) return html;
  for (const section of [...container.querySelectorAll("section[data-contract-parties], section.contract-parties")]) {
    const el = section as HTMLElement;
    if (el.querySelector(".contract-parties-grid") || el.querySelector('[data-party="a"]')) {
      el.classList.add("contract-parties");
      continue;
    }
    const rebuilt = rebuildPartiesSection(el);
    if (!rebuilt) continue;
    const wrap = parseHtml(`<div id="upgrade-wrap">${rebuilt}</div>`);
    const next = wrap.querySelector("#upgrade-wrap")?.childNodes[0];
    if (next) el.replaceWith(next);
  }
  return sanitizeContractHtml(container.innerHTML);
}

function rebuildPartiesSection(section: HTMLElement): string | null {
  const lines: Array<{ text: string; html: string }> = [];
  for (const child of section.childNodes) {
    if (child.nodeType !== 1) continue;
    const el = child as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag !== "P" && tag !== "DIV" && !/^H[1-6]$/.test(tag)) continue;
    const text = textContent(el).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    lines.push({ text, html: el.innerHTML });
  }
  if (lines.length < 2) return null;

  let titleHtml = "<strong>立約方</strong>";
  const partyA: string[] = [];
  const partyB: string[] = [];
  let dateHtml = "";
  let side: "a" | "b" | null = null;

  for (const line of lines) {
    if (/^立約[方人]/.test(line.text)) {
      titleHtml = line.html.includes("<strong>") || line.html.includes("<b>") ? line.html : `<strong>${escapeHtml(line.text.replace(/[：:]\s*$/, ""))}</strong>`;
      continue;
    }
    if (/中華民國|簽約日期/.test(line.text)) {
      dateHtml = /中華民國/.test(line.text)
        ? line.html
        : line.text.replace(/^簽約日期[：:]\s*/, "中華民國 ").replace(/(\d+)\s*年/, "$1 年");
      continue;
    }
    if (/^甲方/.test(line.text)) {
      side = "a";
      partyA.push(`<p>${line.html}</p>`);
      continue;
    }
    if (/^乙方/.test(line.text)) {
      side = "b";
      partyB.push(`<p>${line.html}</p>`);
      continue;
    }
    if (side === "a") partyA.push(`<p>${line.html}</p>`);
    else if (side === "b") partyB.push(`<p>${line.html}</p>`);
    else partyA.push(`<p>${line.html}</p>`);
  }

  if (!partyA.length && !partyB.length) return null;

  const normalizeParty = (items: string[], who: "a" | "b") => {
    const cleaned = items.map((item) => item.replace(/統一編號/g, "統編"));
    const pick = (re: RegExp, fallback: string) => cleaned.find((item) => re.test(item)) ?? `<p>${fallback}</p>`;
    const name = pick(/^(甲方|乙方)/, who === "a" ? "甲方：" : "乙方：");
    const owner = pick(/負責人/, "負責人：");
    const tax = pick(/統編/, "統編：");
    const address = pick(/地址/, "地址：");
    const ordered = [name, owner, tax, address].map((item) => {
      if (who !== "a") return item;
      if (/^(甲方)/.test(stripTags(item)) && !item.includes("data-contract-seal")) {
        return item.replace(/<\/p>\s*$/, `${seal("company")}</p>`);
      }
      if (/負責人/.test(stripTags(item)) && !item.includes("data-contract-seal")) {
        return item.replace(/<\/p>\s*$/, `${seal("person")}</p>`);
      }
      return item;
    });
    return ordered;
  };

  const aBlocks = normalizeParty(partyA, "a").join("\n");
  const bBlocks = normalizeParty(partyB, "b").join("\n");
  const dateBlock = dateHtml
    ? `<p class="contract-parties-date">${/中華民國/.test(dateHtml) ? dateHtml : `中華民國 ${stripTags(dateHtml).replace(/^簽約日期[：:]\s*/, "")}`}</p>`
    : `<p class="contract-parties-date">中華民國　　年　　月　　日</p>`;

  return `<section data-contract-parties="true" class="contract-parties">
<p class="contract-parties-title">${titleHtml}</p>
<div class="contract-parties-grid">
<div class="contract-parties-col" data-party="a">
${aBlocks}
</div>
<div class="contract-parties-col" data-party="b">
${bBlocks}
</div>
</div>
${dateBlock}
</section>`;
}

function stripTags(value: string) {
  return value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const BLOCK_ALIGN_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "LI", "TD", "TH", "DIV"]);
const ALLOWED_TAGS = new Set(["P", "BR", "STRONG", "EM", "U", "B", "I", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "SECTION", "SPAN", "DIV", "IMG"]);

/** 僅保留合約允許的標籤與 data-contract-* 屬性。 */
export function sanitizeContractHtml(html: string): string {
  const root = parseHtml(`<div id="root">${html}</div>`, { blockTextElements: { script: true, style: true } });
  const container = root.querySelector("#root");
  if (!container) return "";
  const walk = (node: HtmlNode) => {
    if (node.nodeType === 3) return;
    if (node.nodeType !== 1) {
      node.remove();
      return;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "IFRAME") {
      el.remove();
      return;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      el.replaceWith(...el.childNodes);
      return;
    }
    const keep: Record<string, string> = {};
    if (el.getAttribute("data-contract-field")) keep["data-contract-field"] = el.getAttribute("data-contract-field")!;
    if (el.getAttribute("data-contract-seal")) keep["data-contract-seal"] = el.getAttribute("data-contract-seal")!;
    if (el.getAttribute("data-contract-parties")) keep["data-contract-parties"] = "true";
    if (el.getAttribute("data-certificate-logo") === "true") keep["data-certificate-logo"] = "true";
    if (el.getAttribute("data-certificate-signature") === "true") keep["data-certificate-signature"] = "true";
    if (el.getAttribute("data-party") === "a" || el.getAttribute("data-party") === "b") keep["data-party"] = el.getAttribute("data-party")!;
    if (tag === "IMG") {
      const src = el.getAttribute("src") || "";
      if (src.startsWith("/cert-logos/") || src.startsWith("data:image/") || src.startsWith("blob:")) keep.src = src;
      keep.alt = el.getAttribute("alt") || "";
    }
    const classNames = [
      el.classList.contains("contract-field") ? "contract-field" : "",
      el.classList.contains("contract-seal") ? "contract-seal" : "",
      el.classList.contains("contract-parties") ? "contract-parties" : "",
      el.classList.contains("contract-parties-title") ? "contract-parties-title" : "",
      el.classList.contains("contract-parties-grid") ? "contract-parties-grid" : "",
      el.classList.contains("contract-parties-col") ? "contract-parties-col" : "",
      el.classList.contains("contract-parties-date") ? "contract-parties-date" : "",
      el.classList.contains("certificate-logo") ? "certificate-logo" : "",
      el.classList.contains("certificate-logo-slot") ? "certificate-logo-slot" : "",
      el.classList.contains("certificate-center") ? "certificate-center" : "",
      el.classList.contains("certificate-signature") ? "certificate-signature" : "",
      el.classList.contains("certificate-signature-slot") ? "certificate-signature-slot" : "",
      el.classList.contains("certificate-signature-line") ? "certificate-signature-line" : "",
    ].filter(Boolean);
    if (classNames.length) keep.class = classNames.join(" ");
    const safeStyle = parseSafeStyle(el.getAttribute("style"));
    const styles: string[] = [];
    if (safeStyle.textAlign && BLOCK_ALIGN_TAGS.has(tag)) styles.push(`text-align: ${safeStyle.textAlign}`);
    if (safeStyle.fontSizePt && tag === "SPAN") styles.push(`font-size: ${safeStyle.fontSizePt}pt`);
    if (styles.length) keep.style = styles.join("; ");
    for (const name of Object.keys(el.attributes)) el.removeAttribute(name);
    for (const [name, value] of Object.entries(keep)) el.setAttribute(name, value);
    for (const child of [...el.childNodes]) walk(child);
  };
  for (const child of [...container.childNodes]) walk(child);
  sanitizeUnresolvedContractFields(container);
  // node-html-parser 寫回 textContent 時會把中文編成 &#x....;，PDF 立約日會把實體字元逐字畫出。
  return decodeSafeNumericEntities(container.innerHTML);
}

function decodeSafeNumericEntities(html: string): string {
  const decode = (raw: string, code: number) => {
    if (!Number.isFinite(code) || code <= 0) return raw;
    if (code === 34 || code === 38 || code === 39 || code === 60 || code === 62) return raw;
    try {
      return String.fromCodePoint(code);
    } catch {
      return raw;
    }
  };
  return html
    .replace(/&#x([0-9a-f]+);/gi, (raw, hex: string) => decode(raw, parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (raw, dec: string) => decode(raw, Number(dec)));
}

const BLANK_PARTIES_DATE_LINE = "中華民國　　年　　月　　日";

/** 空白約有效期間：自甲方確認用印日起算一年，不預填民國日期。 */
export const BLANK_CONTRACT_TERM_CLAUSE = "本合約有效期間自甲方確認用印日起算一年。";
export const BLANK_VENUE_CONTRACT_TERM_CLAUSE = "除本合約另有約定者外，本合約有效期間自甲方確認用印日起算一年。";

function isLeakedContractFieldKey(text: string): boolean {
  const value = text.replace(/\u00a0/g, " ").trim();
  if (!value) return false;
  if (isUnresolvedContractFieldText(value, value) && /^[A-Za-z][A-Za-z0-9]*$/.test(value)) {
    return contractFieldLabel(value) !== value;
  }
  return false;
}

function sanitizeUnresolvedContractFields(container: HTMLElement) {
  for (const el of container.querySelectorAll("[data-contract-field]")) {
    const key = el.getAttribute("data-contract-field") ?? "";
    if (!key || isContractCheckboxField(key) || isContractRemittanceField(key)) continue;
    if (contractFieldLabel(key) === key) continue;
    const text = (el.textContent ?? "").replace(/\u00a0/g, " ");
    const unresolved = isUnresolvedContractFieldText(key, text) || isLeakedContractFieldKey(text);
    const labelOnly = text.trim() === contractFieldLabel(key);
    if (!unresolved && !labelOnly) continue;
    el.textContent = blankContractFieldDisplay(key);
  }
  let html = container.innerHTML;
  html = html.replace(/發出日期[：:]\s*(?:issuedOn|\{\{\s*issuedOn\s*\}\}|發出日期)/giu, "發出日期：");
  html = html.replace(/合約編號[：:]\s*(?:contractNo|\{\{\s*contractNo\s*\}\}|合約編號)(?=\s*(?:<|$))/giu, "合約編號：");
  html = html.replace(
    /中華民國[\s　]*(?:signYear|\{\{\s*signYear\s*\}\}|簽約年)[\s　]*年[\s　]*(?:signMonth|\{\{\s*signMonth\s*\}\}|簽約月)[\s　]*月[\s　]*(?:signDay|\{\{\s*signDay\s*\}\}|簽約日)[\s　]*日/giu,
    BLANK_PARTIES_DATE_LINE,
  );
  if (html !== container.innerHTML) container.innerHTML = html;
  for (const dateEl of container.querySelectorAll(".contract-parties-date")) {
    const text = (dateEl.textContent ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (/signYear|signMonth|signDay|issuedOn|簽約年|簽約月|簽約日/i.test(text) || /^中華民國\s*年\s*月\s*日$/.test(text)) {
      dateEl.textContent = BLANK_PARTIES_DATE_LINE;
    }
  }
}

/** 顯示／產 PDF 前清掉未替換的黃底 key，空白約改民國空白日期。 */
export function sanitizeBlankContractPlaceholders(html: string): string {
  return sanitizeContractHtml(html);
}

function fillMap(values: ContractFillValues): Record<string, string> {
  const issued = values.issuedOn || "";
  const [y, m, d] = issued.split("-");
  const partyBName = values.partyBName?.trim() || values.organizationName;
  const partyBTaxId = values.partyBTaxId?.trim() || values.taxId || "未填";
  return {
    organizationName: values.organizationName,
    taxId: values.taxId || "未填",
    contractNo: values.contractNo,
    partyBName,
    partyBAddress: values.partyBAddress?.trim() || "未填",
    partyBOwner: values.partyBOwner?.trim() || "未填",
    partyBTaxId,
    siteName: values.siteName?.trim() || "　　　　",
    feeAmount: values.feeAmount?.trim() || "　　　　",
    checkHalalKitchen: box(values.checkHalalKitchen),
    checkHalalRestaurant: box(values.checkHalalRestaurant),
    checkMuslimFriendlyRestaurant: box(values.checkMuslimFriendlyRestaurant),
    checkMealBreakfast: box(values.checkMealBreakfast),
    checkMealLunch: box(values.checkMealLunch),
    checkMealDinner: box(values.checkMealDinner),
    checkMealDrink: box(values.checkMealDrink),
    checkMealSnack: box(values.checkMealSnack),
    checkFullHalalKitchen: box(values.checkFullHalalKitchen),
    checkPartialKitchen: box(values.checkPartialKitchen),
    checkRestaurantRestroom: box(values.checkRestaurantRestroom),
    lodgingWithBreakfast: box(values.lodgingWithBreakfast),
    lodgingWithoutBreakfast: box(values.lodgingWithoutBreakfast),
    itemBreakfast: box(values.itemBreakfast),
    itemGuestRoom: box(values.itemGuestRoom),
    checkExperience: box(values.checkExperience),
    checkExperienceWithFood: box(values.checkExperienceWithFood),
    checkExperienceWithoutFood: box(values.checkExperienceWithoutFood),
    checkEnvironment: box(values.checkEnvironment),
    checkShop: box(values.checkShop),
    productFood: box(values.productFood),
    productNonFood: box(values.productNonFood),
    productCount1: box(values.productCount1),
    productCount2: box(values.productCount2),
    productCount3: box(values.productCount3),
    productCount4: box(values.productCount4),
    productCount5: box(values.productCount5),
    productCount6: box(values.productCount6),
    productCount7: box(values.productCount7),
    productNameZh1: values.productNameZh1?.trim() || "　　　　",
    productNameEn1: values.productNameEn1?.trim() || "　　　　",
    productNameZh2: values.productNameZh2?.trim() || "　　　　",
    productNameEn2: values.productNameEn2?.trim() || "　　　　",
    productNameZh3: values.productNameZh3?.trim() || "　　　　",
    productNameEn3: values.productNameEn3?.trim() || "　　　　",
    productNameZh4: values.productNameZh4?.trim() || "　　　　",
    productNameEn4: values.productNameEn4?.trim() || "　　　　",
    productNameZh5: values.productNameZh5?.trim() || "　　　　",
    productNameEn5: values.productNameEn5?.trim() || "　　　　",
    productNameZh6: values.productNameZh6?.trim() || "　　　　",
    productNameEn6: values.productNameEn6?.trim() || "　　　　",
    productNameZh7: values.productNameZh7?.trim() || "　　　　",
    productNameEn7: values.productNameEn7?.trim() || "　　　　",
    // 無發出日時留空字串，保留黃底槽位供複審通過後再填；勿用全形空白蓋掉槽位。
    signYear: values.signYear?.trim() || (y ? String(Number(y) - 1911) : ""),
    signMonth: values.signMonth?.trim() || (m ? String(Number(m)) : ""),
    signDay: values.signDay?.trim() || (d ? String(Number(d)) : ""),
    issuedOn: values.issuedOn?.trim() || "",
  };
}

/** 立約頁「中華民國　年　月　日」依發出日（西元）寫入民國年月日。 */
export function partiesDateLineFromIssuedOn(issuedOn: string): string | null {
  const [y, m, d] = issuedOn.split("-");
  if (!y || !m || !d) return null;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  return `中華民國 ${year - 1911} 年 ${month} 月 ${day} 日`;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** 從填寫快照讀出承辦指定的合約到期日；沒有則回 null。 */
export function plannedExpiresOnFromFill(fill: { expiresOn?: string | null } | null | undefined): string | null {
  const value = (fill?.expiresOn ?? "").trim();
  return DATE_ONLY.test(value) ? value : null;
}

/** 從填寫快照讀出合約生效日；空白時可退回發出日。 */
export function plannedStartsOnFromFill(
  fill: { startsOn?: string | null; issuedOn?: string | null } | null | undefined,
): string | null {
  const startsOn = (fill?.startsOn ?? "").trim();
  if (DATE_ONLY.test(startsOn)) return startsOn;
  const issuedOn = (fill?.issuedOn ?? "").trim();
  return DATE_ONLY.test(issuedOn) ? issuedOn : null;
}

/** 有效期間總天數（含起迄日）。日期無效或到期早於生效時回 null。 */
export function contractTermInclusiveDays(startsOn: string, expiresOn: string): number | null {
  if (!DATE_ONLY.test(startsOn) || !DATE_ONLY.test(expiresOn) || expiresOn < startsOn) return null;
  return Math.round((Date.parse(expiresOn) - Date.parse(startsOn)) / 86_400_000) + 1;
}

export function signedContractStatus(status: string | null | undefined): boolean {
  return status === "SIGNED" || status === "RENEWED" || status === "NOT_RENEWED";
}

/** 合約與證書效期是否不一致。缺合約日期的歷史資料不算異常覆寫對象。 */
export function contractCertificateTermMismatch(input: {
  contractStartsOn?: string | null;
  contractExpiresOn?: string | null;
  certificateStartsOn?: string | null;
  certificateExpiresOn?: string | null;
}): { mismatch: boolean; startDiffDays: number | null; endDiffDays: number | null } {
  const contractStartsOn = (input.contractStartsOn ?? "").trim();
  const contractExpiresOn = (input.contractExpiresOn ?? "").trim();
  const certificateStartsOn = (input.certificateStartsOn ?? "").trim();
  const certificateExpiresOn = (input.certificateExpiresOn ?? "").trim();
  if (!DATE_ONLY.test(contractStartsOn) || !DATE_ONLY.test(contractExpiresOn) || !DATE_ONLY.test(certificateExpiresOn)) {
    return { mismatch: false, startDiffDays: null, endDiffDays: null };
  }
  const startDiffDays = DATE_ONLY.test(certificateStartsOn)
    ? Math.round((Date.parse(certificateStartsOn) - Date.parse(contractStartsOn)) / 86_400_000)
    : null;
  const endDiffDays = Math.round((Date.parse(certificateExpiresOn) - Date.parse(contractExpiresOn)) / 86_400_000);
  const mismatch = (startDiffDays !== null && startDiffDays !== 0) || endDiffDays !== 0;
  return { mismatch, startDiffDays, endDiffDays };
}

/**
 * 修改頁預設日期：生效日空白時沿用發出日；到期日空白時用生效日往後 N 個月的前一天。
 * 不改已寫入快照的值。
 */
export function defaultContractDateFields(
  input: { issuedOn?: string | null; startsOn?: string | null; expiresOn?: string | null },
  months = 12,
): { issuedOn: string; startsOn: string; expiresOn: string } {
  const issuedOn = isValidDateOnly((input.issuedOn ?? "").trim()) ? input.issuedOn!.trim() : "";
  const startsOn = isValidDateOnly((input.startsOn ?? "").trim()) ? input.startsOn!.trim() : issuedOn;
  const expiresOn = isValidDateOnly((input.expiresOn ?? "").trim())
    ? input.expiresOn!.trim()
    : (startsOn ? certificateDefaultUntil(startsOn, months) : "");
  return { issuedOn, startsOn, expiresOn };
}

/** 檢查發出／生效／到期日。required 時三欄都要有。 */
export function contractTermDateIssue(input: {
  issuedOn: string;
  startsOn: string;
  expiresOn: string;
  required?: boolean;
}): string | null {
  const issuedOn = input.issuedOn.trim();
  const startsOn = input.startsOn.trim();
  const expiresOn = input.expiresOn.trim();
  if (input.required) {
    if (!isValidDateOnly(issuedOn)) return "請填有效的合約發出日期";
    if (!isValidDateOnly(startsOn)) return "請填有效的合約生效日期";
    if (!isValidDateOnly(expiresOn)) return "請填有效的合約到期日期";
  }
  if (issuedOn && !isValidDateOnly(issuedOn)) return "發出日期需為有效的 YYYY-MM-DD";
  if (startsOn && !isValidDateOnly(startsOn)) return "生效日期需為有效的 YYYY-MM-DD";
  if (expiresOn && !isValidDateOnly(expiresOn)) return "到期日期需為有效的 YYYY-MM-DD";
  if (issuedOn && startsOn && startsOn < issuedOn) return "生效日期不可早於發出日期";
  const start = startsOn || issuedOn;
  if (start && expiresOn && expiresOn < start) return "到期日期不可早於生效日期";
  return null;
}

/**
 * 把合約全文的發出日期與立約頁日期改成系統記錄的發出日。
 * 已寫成純文字的舊日期也會覆寫，避免只改畫面文字、快照仍留舊日。
 */
export function applyContractIssuedOnToBody(bodyHtml: string, issuedOn: string): string {
  const html = ensureContractHtml(bodyHtml);
  if (!isValidDateOnly(issuedOn)) return sanitizeContractHtml(html);
  return sanitizeContractHtml(rewriteContractIssuedOn(html, issuedOn));
}

function rocDateLabel(iso: string): string | null {
  if (!isValidDateOnly(iso)) return null;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return `中華民國 ${year - 1911} 年 ${month} 月 ${day} 日`;
}

/** 合約有效期間條文：依生效日與到期日寫入民國年月日。 */
export function contractTermClause(startsOn: string, expiresOn: string): string | null {
  const start = rocDateLabel(startsOn);
  const end = rocDateLabel(expiresOn);
  if (!start || !end) return null;
  return `本合約有效期間自${start}起，至${end}止。`;
}

const BLANK_TERM_REPLACEMENTS: Array<[RegExp, string]> = [
  [/除本合約另有約定者外，合約有效期間自本合約簽署日起至驗證許可證書上所載明之有效期屆滿為止，期間為1年。/gu, BLANK_VENUE_CONTRACT_TERM_CLAUSE],
  [/合約有效期間自本合約簽署日起至驗證許可證書上所載明之有效期屆滿為止，期間為1年。/gu, BLANK_VENUE_CONTRACT_TERM_CLAUSE],
  [/除本合約另有約定者外，合約有效期間自本合約簽署日起至核發驗證許可證書起 1 年內有效。/gu, BLANK_CONTRACT_TERM_CLAUSE],
  [/合約有效期間自本合約簽署日起至核發驗證許可證書起 1 年內有效。/gu, BLANK_CONTRACT_TERM_CLAUSE],
  [/經甲方驗證合格或屆期續約，其合格效力自核發驗證許可證明書時起一年內有效。/gu, BLANK_CONTRACT_TERM_CLAUSE],
  [/本合約有效期間自中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日起，至中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日止。/gu, BLANK_CONTRACT_TERM_CLAUSE],
];

function applyBlankContractTermClause(html: string): string {
  let next = html;
  const venue = html.includes("驗證場域名稱") || html.includes("checkHalalKitchen");
  if (venue) {
    next = next.replace(
      /本合約有效期間自中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日起，至中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日止。/gu,
      BLANK_VENUE_CONTRACT_TERM_CLAUSE,
    );
  }
  for (const [pattern, clause] of BLANK_TERM_REPLACEMENTS) next = next.replace(pattern, clause);
  return next;
}

/**
 * 把發出日、生效日、到期日寫進合約全文與立約頁。
 * 空白約不填日期，有效期間維持「自甲方確認用印日起算一年」。
 * 有完整起迄日時，舊稿「期間一年」改成依實際日期的有效期間，不改其他條文。
 */
export function applyContractTermDatesToBody(
  bodyHtml: string,
  dates: { issuedOn?: string | null; startsOn?: string | null; expiresOn?: string | null },
): string {
  const issuedOn = (dates.issuedOn ?? "").trim();
  let html = issuedOn ? applyContractIssuedOnToBody(bodyHtml, issuedOn) : sanitizeContractHtml(ensureContractHtml(bodyHtml));
  const startsOn = (dates.startsOn ?? "").trim() || issuedOn;
  const expiresOn = (dates.expiresOn ?? "").trim();
  const clause = contractTermClause(startsOn, expiresOn);
  if (!clause) {
    html = applyBlankContractTermClause(html);
    return sanitizeContractHtml(html);
  }
  const replacements: Array<[RegExp, string]> = [
    [/除本合約另有約定者外，合約有效期間自本合約簽署日起至驗證許可證書上所載明之有效期屆滿為止，期間為1年。/gu, clause],
    [/合約有效期間自本合約簽署日起至驗證許可證書上所載明之有效期屆滿為止，期間為1年。/gu, clause],
    [/除本合約另有約定者外，合約有效期間自本合約簽署日起至核發驗證許可證書起 1 年內有效。/gu, clause],
    [/合約有效期間自本合約簽署日起至核發驗證許可證書起 1 年內有效。/gu, clause],
    [/經甲方驗證合格或屆期續約，其合格效力自核發驗證許可證明書時起一年內有效。/gu, clause],
    [/除本合約另有約定者外，本合約有效期間自甲方確認用印日起算一年。/gu, `除本合約另有約定者外，${clause}`],
    [/本合約有效期間自甲方確認用印日起算一年。/gu, clause],
    [/本合約有效期間自中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日起，至中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日止。/gu, clause],
  ];
  for (const [pattern, next] of replacements) html = html.replace(pattern, next);
  return sanitizeContractHtml(html);
}

/** 已發出空白約若仍寫「（確認後產生）」或欄位標籤，改回實際合約編號。 */
export function applyIssuedContractNo(html: string, contractNo: string): string {
  const no = contractNo.trim();
  if (!no) return html;
  let next = html.replace(
    /(<p\b[^>]*>\s*合約編號[：:])([\s\S]*?)(<\/p>)/giu,
    `$1${escapeHtml(no)}$3`,
  );
  if (!next.includes(`合約編號：${no}`) && !next.includes(`合約編號:${no}`)) {
    next = next.replace(/(合約編號[：:]\s*)(?:（確認後產生）|contractNo|合約編號)?/gu, `$1${escapeHtml(no)}`);
  }
  return next;
}

function blankIssuedDateLines(html: string): string {
  let next = html.replace(/(<p\b[^>]*>\s*發出日期[：:])([\s\S]*?)(<\/p>)/giu, "$1$3");
  next = next.replace(
    /(<p[^>]*class="[^"]*contract-parties-date[^"]*"[^>]*>)([\s\S]*?)(<\/p>)/giu,
    `$1${BLANK_PARTIES_DATE_LINE}$3`,
  );
  return next;
}

/** 舊空白約仍寫「專案帳戶支付」時，改成目前範本的核定費用句。不回寫已簽署快照。 */
export function upgradeLegacyIssuedFeeClause(html: string, feeAmount?: string | null): string {
  if (!html.includes("驗證費用由專案帳戶支付")) return html;
  const amount = (feeAmount ?? "").trim() || "　　　　";
  return html.replace(/（一）驗證費用由專案帳戶支付/gu, `（一）驗證費用為新臺幣 ${amount} 元整。（稅外加）`)
    .replace(/驗證費用由專案帳戶支付/gu, `驗證費用為新臺幣 ${amount} 元整。（稅外加）`);
}

/**
 * 空白 ISSUED／PREPARED 預覽與下載用。
 * 清掉未替換 key、錯誤編號提示與證書綁定效期；不改已簽署快照。
 */
export function prepareBlankIssuedContractBody(bodyHtml: string, contractNo?: string, feeAmount?: string | null): string {
  let html = applyContractTermDatesToBody(bodyHtml, { issuedOn: "", startsOn: "", expiresOn: "" });
  html = blankIssuedDateLines(html);
  html = upgradeLegacyIssuedFeeClause(html, feeAmount);
  if (contractNo?.trim()) html = applyIssuedContractNo(html, contractNo);
  return sanitizeContractHtml(html);
}

export type ContractRemittance = {
  bankName: string;
  branchName?: string;
  bankCode?: string;
  accountNo: string;
  accountName: string;
};

export function formatContractRemittanceBank(info: ContractRemittance): string {
  const parts = [info.bankName.trim(), (info.branchName ?? "").trim(), (info.bankCode ?? "").trim() ? `代碼 ${(info.bankCode ?? "").trim()}` : ""]
    .filter(Boolean);
  return parts.join(" ");
}

export function remittanceFillMap(info: ContractRemittance): Record<(typeof CONTRACT_REMITTANCE_FIELD_DEFS)[number]["key"], string> {
  return {
    bankName: info.bankName.trim(),
    branchName: (info.branchName ?? "").trim(),
    bankCode: (info.bankCode ?? "").trim(),
    accountNo: info.accountNo.trim(),
    accountName: info.accountName.trim(),
  };
}

const REMITTANCE_VAR_RE = /\{\{\s*(bankName|branchName|bankCode|accountNo|accountName)\s*\}\}/g;
const REMITTANCE_FIELD_RE = /data-contract-field="(?:bankName|branchName|bankCode|accountNo|accountName)"/;
const LEGACY_REMITTANCE_BLOCK_RE =
  /銀行：[\s\S]*?(?:<br\s*\/?>|\n)\s*戶名：[\s\S]*?(?:<br\s*\/?>|\n)\s*帳號：[^<]*/giu;

export function contractBodyHasRemittanceVars(body: string): boolean {
  return /\{\{\s*(?:bankName|branchName|bankCode|accountNo|accountName)\s*\}\}/.test(body)
    || REMITTANCE_FIELD_RE.test(body);
}

export function unresolvedContractRemittanceVars(body: string): string[] {
  const found = new Set<string>();
  for (const match of body.matchAll(REMITTANCE_VAR_RE)) found.add(match[1]!);
  for (const match of body.matchAll(/data-contract-field="(bankName|branchName|bankCode|accountNo|accountName)"/g)) {
    found.add(match[1]!);
  }
  return [...found];
}

/** 必要收款資料：銀行、帳號、戶名。分行與代碼可空白。 */
export function contractRemittanceDataIssue(info: ContractRemittance): string | null {
  const missing: string[] = [];
  if (!info.bankName.trim()) missing.push("銀行名稱");
  if (!info.accountNo.trim()) missing.push("銀行帳號");
  if (!info.accountName.trim()) missing.push("收款戶名");
  if (!missing.length) return null;
  return `收款資料尚未設定：${missing.join("、")}。請先到全域設定補齊後再發約。`;
}

export function upgradeOfficialContractRemittance(body: string): string {
  if (body.includes("{{bankName}}") || body.includes('data-contract-field="bankName"')) return body;
  if (!body.includes(LEGACY_OFFICIAL_REMITTANCE_HTML)) return body;
  return body.replaceAll(LEGACY_OFFICIAL_REMITTANCE_HTML, OFFICIAL_CONTRACT_REMITTANCE_HTML);
}

function fillRemittanceVars(html: string, info: ContractRemittance): string {
  const map = remittanceFillMap(info);
  const root = parseHtml(`<div id="root">${html}</div>`);
  const container = root.querySelector("#root");
  if (container) {
    for (const el of container.querySelectorAll("[data-contract-field]")) {
      const key = el.getAttribute("data-contract-field") ?? "";
      if (!isContractRemittanceField(key)) continue;
      el.replaceWith(escapeHtml(map[key as keyof typeof map] ?? ""));
    }
  }
  let out = container?.innerHTML ?? html;
  for (const [key, value] of Object.entries(map)) {
    out = out.replaceAll(`{{${key}}}`, escapeHtml(value));
    out = out.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "g"), escapeHtml(value));
  }
  return out;
}

function applyLegacyRemittanceBlock(html: string, info: ContractRemittance): string {
  const bank = formatContractRemittanceBank(info) || "待管理員設定";
  const accountName = info.accountName.trim() || "待管理員設定";
  const accountNo = info.accountNo.trim() || "待管理員設定";
  return html.replace(
    LEGACY_REMITTANCE_BLOCK_RE,
    `銀行：${escapeHtml(bank)}<br>戶名：${escapeHtml(accountName)}<br>帳號：${escapeHtml(accountNo)}`,
  );
}

/** 把合約裡的收款變數或舊版寫死帳號改成當下收款資料。已簽署快照不要呼叫這個函式覆寫。 */
export function applyContractRemittanceToBody(bodyHtml: string, info: ContractRemittance): string {
  const html = ensureContractHtml(bodyHtml);
  const hadVars = contractBodyHasRemittanceVars(html);
  let next = fillRemittanceVars(html, info);
  // 舊範本或舊合約快照仍可能寫死「銀行／戶名／帳號」；只有沒有變數時才走這條相容路徑。
  if (!hadVars) next = applyLegacyRemittanceBlock(next, info);
  return sanitizeContractHtml(next);
}

/**
 * 空白約讀取：舊快照若完全沒有收款段，補上當下收款資料後再預覽／下載。
 * 不回寫已簽署歷史檔；正式發約仍要求範本本身能帶入收款。
 */
export function ensureIssuedContractRemittance(bodyHtml: string, info: ContractRemittance): string {
  const filled = applyContractRemittanceToBody(bodyHtml, info);
  if (!contractPrepareRemittanceIssue(filled, info)) return filled;
  if (contractRemittanceDataIssue(info)) return filled;
  if (unresolvedContractRemittanceVars(filled).length) return filled;
  const bank = formatContractRemittanceBank(info) || info.bankName.trim();
  const block = `<p>甲方匯款帳號<br>銀行：${escapeHtml(bank)}<br>戶名：${escapeHtml(info.accountName.trim())}<br>帳號：${escapeHtml(info.accountNo.trim())}</p>`;
  let next = filled;
  if (next.includes("三、有效期限：")) next = next.replace("<p>三、有效期限：</p>", `${block}<p>三、有效期限：</p>`);
  else if (next.includes("合約編號")) next = next.replace(/(合約編號[：:])/u, `${block}$1`);
  else next += block;
  return sanitizeContractHtml(next);
}

/** 確認或寄送前檢查本案合約是否仍有正式條文。空白、只剩收款資料或缺少立約條文都不可通過。 */
export function contractOfficialBodyIssue(bodyHtml: string): string | null {
  const html = ensureContractHtml(bodyHtml);
  const text = html
    .replace(/<style[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "合約正文是空白，不能確認或寄送。";
  const hasParties = /立約方/.test(text) && /甲方/.test(text) && /乙方/.test(text);
  const hasArticle = /[一二三四五六七八九十]、/.test(text);
  const hasWork = /輔導|驗證|授權|品項/.test(text);
  if (!hasParties || !hasArticle || !hasWork) {
    return "合約正文缺少正式條文，不能確認或寄送。";
  }
  return null;
}

/** 正式確認／發出合約前檢查收款資料與變數是否都能帶入。 */
export function contractPrepareRemittanceIssue(bodyHtml: string, info: ContractRemittance): string | null {
  const dataIssue = contractRemittanceDataIssue(info);
  if (dataIssue) return dataIssue;
  const source = ensureContractHtml(bodyHtml);
  const filled = applyContractRemittanceToBody(source, info);
  const leftover = unresolvedContractRemittanceVars(filled);
  if (leftover.length) {
    return `合約收款變數無法帶入：${leftover.map((key) => `{{${key}}}`).join("、")}。請檢查範本後再發約。`;
  }
  const map = remittanceFillMap(info);
  const missingInBody = CONTRACT_REMITTANCE_REQUIRED_KEYS.filter((key) => !filled.includes(map[key]));
  if (missingInBody.length) {
    return "合約尚未帶入完整收款資料。請在範本插入銀行名稱、銀行帳號與收款戶名變數後再發約。";
  }
  return null;
}

function rewriteContractIssuedOn(html: string, issuedOn: string): string {
  const root = parseHtml(`<div id="root">${html}</div>`);
  const container = root.querySelector("#root");
  if (!container) return html;
  for (const el of container.querySelectorAll("[data-contract-field='issuedOn']")) {
    el.replaceWith(issuedOn);
  }
  let out = container.innerHTML;
  out = out.replace(
    /(<p\b[^>]*>\s*發出日期[：:])([\s\S]*?)(<\/p>)/giu,
    (_, open: string, _mid: string, close: string) => `${open}${escapeHtml(issuedOn)}${close}`,
  );
  if (!out.includes(`發出日期：${issuedOn}`) && !out.includes(`發出日期:${issuedOn}`)) {
    out = out.replace(
      /(發出日期[：:])(?:&nbsp;|\s|　|<[^>]+>|\d{4}-\d{2}-\d{2})*/giu,
      (_, label: string) => label + escapeHtml(issuedOn),
    );
  }
  const partiesDate = partiesDateLineFromIssuedOn(issuedOn);
  if (partiesDate) {
    if (/contract-parties-date/i.test(out)) {
      out = out.replace(
        /(<p[^>]*class="[^"]*contract-parties-date[^"]*"[^>]*>)([\s\S]*?)(<\/p>)/iu,
        `$1${partiesDate}$3`,
      );
    } else {
      out = out.replace(/中華民國[\s　]*\d*[\s　]*年[\s　]*\d*[\s　]*月[\s　]*\d*[\s　]*日/u, partiesDate);
    }
  }
  return out;
}

/**
 * 對已產生的合約 HTML 再填一次黃底欄位（仍留著 data-contract-field 的槽）。
 * 用於複審通過後寫入起算日，不整份重產、盡量保留確認時微調。
 */
export function refillContractBodyFields(bodyHtml: string, values: ContractFillValues): string {
  const html = ensureContractHtml(bodyHtml);
  const map = fillMap(values);
  const root = parseHtml(`<div id="root">${html}</div>`);
  const container = root.querySelector("#root");
  if (!container) return html;
  let touched = false;
  for (const el of container.querySelectorAll("[data-contract-field]")) {
    const key = el.getAttribute("data-contract-field") ?? "";
    if (isContractRemittanceField(key)) continue;
    const value = map[key] ?? "";
    if (isContractCheckboxField(key)) continue;
    if (!value) {
      el.textContent = blankContractFieldDisplay(key);
      continue;
    }
    el.replaceWith(value);
    touched = true;
  }
  let out = container.innerHTML;
  if (values.contractNo) {
    out = out.replace(/(合約編號[：:]\s*)（確認後產生）/gu, (_, label: string) => label + escapeHtml(values.contractNo));
  }
  if (values.issuedOn) {
    out = rewriteContractIssuedOn(out, values.issuedOn);
  } else if (!touched) {
    return sanitizeContractHtml(out);
  }
  for (const [key, value] of Object.entries(map)) {
    if (value) out = out.replaceAll(`{{${key}}}`, value);
  }
  return sanitizeContractHtml(out);
}

/** 代換合約範本；黃底欄位由管理員於發出時填入。 */
export function renderContractBody(template: string, values: ContractFillValues): string {
  const html = ensureContractHtml(template);
  const map = fillMap(values);
  const root = parseHtml(`<div id="root">${html}</div>`);
  const container = root.querySelector("#root");
  if (!container) return html;
  for (const el of container.querySelectorAll("[data-contract-field]")) {
    const key = el.getAttribute("data-contract-field") ?? "";
    if (isContractRemittanceField(key)) continue;
    const value = map[key] ?? "";
    if (isContractCheckboxField(key)) {
      el.replaceWith(value);
    } else if (!value) {
      // 空白欄位保留黃底槽位，不寫回英文 key；日期欄用全形空白占位。
      el.textContent = blankContractFieldDisplay(key);
    } else {
      el.replaceWith(value);
    }
  }
  // 相容舊 {{key}} 殘留；未填日期不可留下 issuedOn 等 key。
  let out = container.innerHTML;
  for (const [key, value] of Object.entries(map)) {
    out = out.replaceAll(`{{${key}}}`, value || blankContractFieldDisplay(key));
  }
  return sanitizeContractHtml(out);
}

export type ContractTableRow = { left: string; right: string; header?: boolean; cells?: string[]; cellRuns?: TextRun[][]; cellAligns?: Array<TextAlignValue | null> };

export type ContractPartyLine = { text: string; seal?: "company" | "person"; runs?: TextRun[] };

export type ContractBodyPart =
  | { type: "text"; text: string; seal?: "company" | "person"; heading?: number; runs?: TextRun[]; align?: TextAlignValue | null }
  | { type: "table"; rows: ContractTableRow[] }
  | {
      type: "parties";
      html: string;
      parts: ContractBodyPart[];
      title?: string;
      partyA?: ContractPartyLine[];
      partyB?: ContractPartyLine[];
      dateLine?: string;
    };

function partyLinesFromColumn(el: HTMLElement): ContractPartyLine[] {
  const lines: ContractPartyLine[] = [];
  for (const child of el.childNodes) {
    if (child.nodeType !== 1) continue;
    const tag = (child as HTMLElement).tagName.toUpperCase();
    if (tag !== "P" && tag !== "DIV") continue;
    const { text, seal: sealKind, runs } = inlineText(child as HTMLElement);
    if (text.trim()) lines.push({ text: text.trim(), seal: sealKind, runs: trimRuns(runs) });
  }
  return lines;
}

function parsePartiesSection(el: HTMLElement): ContractBodyPart {
  const titleEl = el.querySelector(".contract-parties-title") ?? el.querySelector("p,h1,h2,h3");
  const dateEl = el.querySelector(".contract-parties-date");
  const colA = el.querySelector('[data-party="a"]') as HTMLElement | null;
  const colB = el.querySelector('[data-party="b"]') as HTMLElement | null;
  const title = titleEl ? textContent(titleEl).replace(/\u00a0/g, " ").trim() : "立約方";
  const dateLine = dateEl ? textContent(dateEl).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim() : "";
  if (colA || colB) {
    return {
      type: "parties",
      html: el.innerHTML,
      parts: partsFromNodes(el.childNodes),
      title: title || "立約方",
      partyA: colA ? partyLinesFromColumn(colA) : [],
      partyB: colB ? partyLinesFromColumn(colB) : [],
      dateLine,
    };
  }
  return { type: "parties", html: el.innerHTML, parts: partsFromNodes(el.childNodes), title: title || "立約方", dateLine };
}

function textContent(node: HtmlNode): string {
  if (node.nodeType === 3) return decodeEntities((node as TextNode).rawText);
  if (node.nodeType !== 1) return "";
  const el = node as HTMLElement;
  if (el.tagName === "BR") return "\n";
  if (el.getAttribute("data-contract-seal")) return "";
  const fieldKey = el.getAttribute("data-contract-field");
  if (fieldKey) {
    const raw = el.childNodes.map(textContent).join("");
    if (isUnresolvedContractFieldText(fieldKey, raw) || isLeakedContractFieldKey(raw) || raw.trim() === contractFieldLabel(fieldKey)) {
      return blankContractFieldDisplay(fieldKey);
    }
    return raw;
  }
  return el.childNodes.map(textContent).join("");
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/gi, "&");
}

function inlineText(el: HTMLElement): { text: string; seal?: "company" | "person"; runs: TextRun[] } {
  const runs: TextRun[] = [];
  let sealKind: "company" | "person" | undefined;
  const walk = (node: HtmlNode, sizePt: number | null) => {
    if (node.nodeType === 3) {
      runs.push({ text: decodeEntities((node as TextNode).rawText).replace(/\u00a0/g, " "), sizePt });
      return;
    }
    if (node.nodeType !== 1) return;
    const child = node as HTMLElement;
    if (child.tagName === "BR") {
      runs.push({ text: "\n", sizePt });
      return;
    }
    const sealAttr = child.getAttribute("data-contract-seal");
    if (sealAttr === "company" || sealAttr === "person") {
      sealKind = sealAttr;
      return;
    }
    const fieldKey = child.getAttribute("data-contract-field");
    if (fieldKey) {
      const raw = child.childNodes.map((n) => (n.nodeType === 3 ? decodeEntities((n as TextNode).rawText) : "")).join("");
      const visible = isUnresolvedContractFieldText(fieldKey, raw) || isLeakedContractFieldKey(raw) || raw.trim() === contractFieldLabel(fieldKey)
        ? blankContractFieldDisplay(fieldKey)
        : raw.replace(/\u00a0/g, " ");
      if (visible) runs.push({ text: visible, sizePt });
      return;
    }
    const own = parseSafeStyle(child.getAttribute("style")).fontSizePt;
    for (const n of child.childNodes) walk(n, own ?? sizePt);
  };
  for (const n of el.childNodes) walk(n, null);
  const compact = compactRuns(runs);
  const last = compact[compact.length - 1];
  if (last) last.text = last.text.trimEnd();
  return { text: compact.map((run) => run.text).join(""), seal: sealKind, runs: compact.filter((run) => run.text) };
}

function trimRuns(runs: TextRun[]): TextRun[] {
  const out = runs.map((run) => ({ ...run }));
  while (out.length && !out[0]!.text.trimStart()) out.shift();
  if (out[0]) out[0].text = out[0].text.trimStart();
  return out;
}

function blockAlign(el: HTMLElement): TextAlignValue | null {
  return parseSafeStyle(el.getAttribute("style")).textAlign;
}

/** 表格儲存格：段落之間換行。 */
function cellRunsOf(cell: HTMLElement): TextRun[] {
  const runs: TextRun[] = [];
  const blocks = cell.childNodes.filter((node) => node.nodeType === 1 && /^(P|DIV|H[1-6])$/.test((node as HTMLElement).tagName));
  if (!blocks.length) return inlineText(cell).runs;
  blocks.forEach((block, index) => {
    if (index > 0) runs.push({ text: "\n", sizePt: null });
    runs.push(...inlineText(block as HTMLElement).runs);
  });
  return compactRuns(runs);
}

function partsFromNodes(nodes: HtmlNode[]): ContractBodyPart[] {
  const parts: ContractBodyPart[] = [];
  for (const node of nodes) {
    if (node.nodeType === 3) {
      const raw = (node as TextNode).rawText.replace(/\s+/g, " ").trim();
      if (raw) parts.push({ type: "text", text: raw });
      continue;
    }
    if (node.nodeType !== 1) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (el.getAttribute("data-contract-parties") === "true" || (tag === "SECTION" && el.getAttribute("data-contract-parties"))) {
      parts.push(parsePartiesSection(el));
      continue;
    }
    if (tag === "TABLE") {
      const rows: ContractTableRow[] = [];
      for (const tr of el.querySelectorAll("tr")) {
        const cellEls = tr.querySelectorAll("th,td");
        const cells = cellEls.map((cell) => textContent(cell).replace(/\u00a0/g, " ").trim());
        if (!cells.length) continue;
        rows.push({
          left: cells[0] ?? "",
          right: cells.slice(1).join("\n"),
          cells,
          cellRuns: cellEls.map((cell) => trimRuns(cellRunsOf(cell))),
          cellAligns: cellEls.map((cell) => blockAlign(cell) ?? (cell.querySelector("p") ? blockAlign(cell.querySelector("p")!) : null)),
          header: tr.querySelectorAll("th").length > 0 || rows.length === 0,
        });
      }
      if (rows.length) parts.push({ type: "table", rows });
      continue;
    }
    if (/^H[1-6]$/.test(tag)) {
      const { text, seal: sealKind, runs } = inlineText(el);
      parts.push({ type: "text", text, seal: sealKind, heading: Number(tag.slice(1)), runs, align: blockAlign(el) });
      continue;
    }
    if (tag === "UL" || tag === "OL") {
      const items = el.querySelectorAll("li").map((li, index) => `${tag === "OL" ? `${index + 1}.` : "•"} ${textContent(li).trim()}`);
      if (items.length) parts.push({ type: "text", text: items.join("\n") });
      continue;
    }
    if (tag === "P" || tag === "DIV") {
      const { text, seal: sealKind, runs } = inlineText(el);
      parts.push({ type: "text", text: text || " ", seal: sealKind, runs, align: blockAlign(el) });
      continue;
    }
    if (tag === "BR") {
      parts.push({ type: "text", text: " " });
      continue;
    }
    parts.push(...partsFromNodes(el.childNodes));
  }
  return parts;
}

/** 單一區塊 HTML（p／div／h*）轉成字級 runs 與對齊（證書 PDF 用）。 */
export function parseBlockRuns(blockHtml: string): { runs: TextRun[]; align: TextAlignValue | null; text: string } {
  const root = parseHtml(`<div id="root">${blockHtml}</div>`);
  const el = root.querySelector("#root")?.childNodes.find((node) => node.nodeType === 1) as HTMLElement | undefined;
  if (!el) return { runs: [], align: null, text: "" };
  const { runs } = inlineText(el);
  const cleaned = trimRuns(runs.map((run) => ({ ...run, text: run.text.replace(/\s+/g, " ") })));
  return { runs: cleaned, align: blockAlign(el), text: cleaned.map((run) => run.text).join("").trim() };
}

/** 拆成正文、框線表、立約方獨立頁（供畫面與 PDF）。 */
export function splitContractBody(body: string): ContractBodyPart[] {
  const html = ensureContractHtml(body);
  const root = parseHtml(`<div id="root">${html}</div>`);
  const container = root.querySelector("#root");
  if (!container) return [{ type: "text", text: body }];
  return partsFromNodes(container.childNodes);
}

/** 舊合約若沒有表格標記時的相容入口（已改走 HTML）。 */
export function normalizeContractBody(body: string): string {
  return ensureContractHtml(body);
}

/** 合約效期一年。可續約提醒天數預設 60，後台可改，不改已簽署合約。 */
export const CONTRACT_TERM_DAYS = 365;
export const CONTRACT_RENEWAL_WINDOW_DAYS = 60;

export function contractExpiresAt(signedAtIso: string): Date {
  const start = new Date(signedAtIso);
  const end = new Date(start.getTime());
  end.setUTCDate(end.getUTCDate() + CONTRACT_TERM_DAYS);
  return end;
}

/** 合約到期日（台北日曆 YYYY-MM-DD）。續約接續以此為舊約終點。 */
export function contractExpiryDateOnly(signedAtIso: string): string {
  return taipeiDateString(contractExpiresAt(signedAtIso));
}

/**
 * 續約後下一期合約效期：起算＝舊約到期隔日；結束＝起算再加一年（365 日）。
 * 優先使用合約到期日；缺少合約日期時才退回簽署日＋365。
 */
export function consecutiveContractTerm(signedAtIso: string, expiresOn?: string | null): {
  previousEndsOn: string;
  startsOn: string;
  endsOn: string;
} | null {
  if (!signedAtIso && !(expiresOn && DATE_ONLY.test(expiresOn))) return null;
  const previousEndsOn = expiresOn && DATE_ONLY.test(expiresOn)
    ? expiresOn
    : (signedAtIso ? contractExpiryDateOnly(signedAtIso) : null);
  if (!previousEndsOn) return null;
  const startsOn = dayAfterDateOnly(previousEndsOn);
  const endsOn = addDaysDateOnly(startsOn, CONTRACT_TERM_DAYS);
  if (!startsOn || !endsOn) return null;
  return { previousEndsOn, startsOn, endsOn };
}

export function daysUntilContractExpiry(signedAtIso: string, now = new Date()): number {
  const expiry = contractExpiresAt(signedAtIso);
  return Number.isFinite(expiry.getTime()) ? taipeiDaysUntil(taipeiDateString(expiry), now) : Number.NaN;
}

/** 已簽約、尚未過期，且距離到期日在提醒天數內（含到期當日）。僅依簽署日＋365；有證書時請改用 resolveContractExpiresOn＋isExpiryDateRenewalDue。 */
export function isContractRenewalDue(signedAtIso: string | null | undefined, now = new Date(), windowDays = CONTRACT_RENEWAL_WINDOW_DAYS): boolean {
  if (!signedAtIso) return false;
  const days = daysUntilContractExpiry(signedAtIso, now);
  return days >= 0 && days <= windowDays;
}

/**
 * 合約／續約用的到期日：
 * 1. 合約快照到期日（已簽署或尚未簽署都優先）
 * 2. 缺少合約日期的歷史資料，才用證書到期日或簽署日＋365
 * 不得讓後續修改的證書日期改變已簽署合約的實際有效期限。
 */
export function resolveContractExpiresOn(input: {
  signedAt?: string | null;
  certificateValidUntil?: string | null;
  plannedExpiresOn?: string | null;
}): string | null {
  const planned = (input.plannedExpiresOn || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(planned)) return planned;
  const cert = (input.certificateValidUntil || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cert)) return cert;
  if (input.signedAt) return contractExpiryDateOnly(input.signedAt);
  return null;
}

/** 依 YYYY-MM-DD 到期日判斷是否在續約提醒窗內（含到期當日、未過期）。 */
export function isExpiryDateRenewalDue(
  expiresOn: string | null | undefined,
  now = new Date(),
  windowDays = CONTRACT_RENEWAL_WINDOW_DAYS,
): boolean {
  if (!expiresOn || !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) return false;
  const days = taipeiDaysUntil(expiresOn, now);
  return days >= 0 && days <= windowDays;
}

/** 合約是否可續約：優先已算好的到期日，否則合約到期日、歷史相容日期。續約提醒改看證書到期日，見 isCertificateRenewalDue。 */
export function isContractOrCertificateRenewalDue(input: {
  signedAt?: string | null;
  certificateValidUntil?: string | null;
  plannedExpiresOn?: string | null;
  expiresOn?: string | null;
  status?: string | null;
}, now = new Date(), windowDays = CONTRACT_RENEWAL_WINDOW_DAYS): boolean {
  if (input.status && input.status !== "SIGNED") return false;
  const expiresOn = (input.expiresOn && /^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn))
    ? input.expiresOn
    : resolveContractExpiresOn(input);
  return isExpiryDateRenewalDue(expiresOn, now, windowDays);
}

/** 續約提醒只看證書到期日。缺證書效期不自動用合約日期填補。 */
export function isCertificateRenewalDue(input: {
  certificateValidUntil?: string | null;
  status?: string | null;
}, now = new Date(), windowDays = CONTRACT_RENEWAL_WINDOW_DAYS): boolean {
  if (input.status && input.status !== "SIGNED" && input.status !== "RENEWED") return false;
  return isExpiryDateRenewalDue(input.certificateValidUntil, now, windowDays);
}

export function certificateRenewalNeedsCheck(certificateValidUntil?: string | null): boolean {
  return !certificateValidUntil || !/^\d{4}-\d{2}-\d{2}$/.test(certificateValidUntil);
}
