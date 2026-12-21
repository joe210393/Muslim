import { contractFieldLabel } from "./contract-fields";
import { OFFICIAL_CONTRACT_REMITTANCE_HTML } from "./official-contract";

/** 依《2.Halal產品驗證合約書_公版》整理的產品驗證＋商標授權合約。 */
export const OFFICIAL_PRODUCT_CONTRACT_TITLE = "Halal產品驗證及商標授權使用合約書";
export const CONTRACT_TEMPLATE_CODE_PRODUCT = "HALAL_PRODUCT_CONTRACT_V1";

function field(key: string) {
  return `<span data-contract-field="${key}" class="contract-field">${contractFieldLabel(key)}</span>`;
}

function seal(kind: "company" | "person") {
  return `<span data-contract-seal="${kind}" class="contract-seal" contenteditable="false">${kind === "company" ? "公司大章" : "負責人小章"}</span>`;
}

function productRow(index: number) {
  return `<tr><td>${index}</td><td>${field(`productNameZh${index}`)}</td><td>${field(`productNameEn${index}`)}</td></tr>`;
}

/**
 * 產品合約：契約產品品項表＋產品驗證項目＋商標授權條款。
 * 黃底欄為 data-contract-field；大小章為 data-contract-seal。
 */
export const OFFICIAL_PRODUCT_CONTRACT_BODY = `<p>立約方：</p>
<p>伊斯蘭商務發展有限公司（以下簡稱甲方）</p>
<p>${field("partyBName")}（以下簡稱乙方）</p>
<p>一、甲方核發乙方 Halal 驗證之產品品項如下：（未列之項目不在本合約約定範圍內）</p>
<table>
<tr><th>項次</th><th>產品中文名稱</th><th>Product Name</th></tr>
${[1, 2, 3, 4, 5, 6, 7].map(productRow).join("\n")}
</table>
<p>二、驗證類別與項目：</p>
<table>
<tr><th>驗證類別</th><th>項目</th></tr>
<tr><td>產品驗證</td><td>1. 廚房：為全 Halal 廚房，製作 Halal 餐點之廚房設備、使用之廚具、餐具、器具、洗劑。<br>2. 食材：製作 Halal 餐點之各類原物料、醬料、調味料。</td></tr>
</table>
<p>三、費用總價與有效期限：</p>
<p>（一）乙方申請輔導與驗證費用總金額為新臺幣 ${field("feeAmount")} 元。（稅外加）</p>
<p>（二）甲方於完成本合約之簽署並收訖合約款項後始進行本合約相關之輔導驗證服務。</p>
<p>（三）甲方匯款帳號<br>${OFFICIAL_CONTRACT_REMITTANCE_HTML}</p>
<p>（四）本合約有效期間自中華民國　年　月　日起，至中華民國　年　月　日止。合約期間屆滿後，如雙方有意續約者，則另以書面議定之。</p>
<p>四、輔導、驗證程序：</p>
<p>（一）乙方應依照《伊斯蘭商務發展有限公司穆斯林友善驗證規範》（如附件）提供甲方驗證所需之文件，甲方並得至現場輔導訪視或視訊查核，乙方除因生產場所設備維修、停工或環境消毒之外，若無不可抗力之因素，應配合甲方執行。乙方如無故不配合者，則甲方於限期催告乙方配合仍未配合時，則視為雙方同意終止本合約，甲方已收取之費用不予退還。</p>
<p>（二）甲方依規範開列乙方應改善之清單，乙方應於甲方所定期間內修正；逾期未完成經催告仍未完成者，視為雙方同意終止本合約，已收取費用不予退還。</p>
<p>（三）乙方完成驗證所需文件及查核作業、繳納費用、簽約並完成驗證程序後，甲方即核發驗證許可證明書。</p>
<p>五、廣告宣傳：</p>
<p>（一）甲方同意乙方於取得驗證項目資格後，於本合約有效期間內得使用甲方核發之驗證許可證書及圖示，惟於各項文宣或廣告張貼前需告知甲方，並經雙方討論同意後使用。</p>
<p>（二）乙方同意其所提供之單位營業資訊、活動及產品訊息，甲方得合理用於國內外推廣穆斯林市場。</p>
<p>六、抽查、記點、罰則：</p>
<p>（一）於證書有效期限內，甲方得不定期派員至現場輔導、檢查；乙方無故不配合者，甲方得撤銷合格證明並要求繳回證書，已收取費用不予退還。</p>
<p>（二）乙方累積違規事項達五點時，甲方得撤銷合格證明並要求繳回證書。</p>
<p>（三）乙方如將證書轉讓、借予他方使用，甲方得撤銷合格證明並要求繳回證書。</p>
<p>（四）乙方產品製程及原物料申請提報內容若有變更，需主動告知；未告知者甲方得撤銷證書。</p>
<p>七、其他與商標授權：</p>
<p>（一）乙方如經撤銷證書後仍拒絕繳回或繼續使用、對外宣稱合格者，應給付相當於本合約費用五倍之懲罰性違約金，並賠償甲方損害。</p>
<p>（二）於本合約有效期間內，甲方同意將 Halal logo 商標（如附件）之使用權非專屬授權予乙方，授權期間同本合約有效期限；合約期滿授權即終止。</p>
<p>（三）乙方僅得於經甲方審核通過之契約產品上使用本商標，不得再授權第三人，亦不得變更商標圖樣或逾越授權範圍。</p>
<p>（四）甲方得抽檢契約產品標示與品質；契約產品瑕疵所致爭議由乙方負責。</p>
<p>八、合約終止、保密、準據法與管轄：</p>
<p>（一）除雙方書面同意或本合約另有規定外，不得任意終止或解除本合約。</p>
<p>（二）甲乙雙方負有保密義務。</p>
<p>（三）本合約以中華民國法律為準據法；涉訟時合意以臺灣宜蘭地方法院為第一審管轄法院。</p>
<p>（四）附件《伊斯蘭商務發展有限公司穆斯林友善驗證規範》為本合約之一部分。</p>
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
