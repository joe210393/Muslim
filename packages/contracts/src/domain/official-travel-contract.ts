import { contractFieldLabel } from "./contract-fields";
import { OFFICIAL_CONTRACT_REMITTANCE_HTML } from "./official-contract";

/** 依《2.穆斯林MFTA友善旅行社合約書_公版0916》整理的旅行社驗證合約。 */
export const OFFICIAL_TRAVEL_CONTRACT_TITLE = "穆斯林友善旅行社驗證合約書";
export const CONTRACT_TEMPLATE_CODE_TRAVEL = "HALAL_TRAVEL_CONTRACT_V1";

function field(key: string) {
  return `<span data-contract-field="${key}" class="contract-field">${contractFieldLabel(key)}</span>`;
}

function seal(kind: "company" | "person") {
  return `<span data-contract-seal="${kind}" class="contract-seal" contenteditable="false">${kind === "company" ? "公司大章" : "負責人小章"}</span>`;
}

/**
 * 旅行社合約：項目固定為「從業人員所開立之穆斯林旅遊行程產品」，無場域約黃底細項勾選。
 * 黃底欄為 data-contract-field；大小章為 data-contract-seal。
 */
export const OFFICIAL_TRAVEL_CONTRACT_BODY = `<p>立約方：</p>
<p>伊斯蘭商務發展有限公司（以下簡稱甲方）</p>
<p>${field("partyBName")}（以下簡稱乙方）</p>
<p>一、輔導、驗證地點及項目：</p>
<p>（一）名稱：${field("siteName")}</p>
<p>（二）項目：旅行社：從業人員所開立之穆斯林旅遊行程產品。</p>
<p>二、輔導、驗證、續約費用：</p>
<p>（一）驗證費用為新臺幣 ${field("feeAmount")} 元整。（稅外加）</p>
<p>（二）甲方匯款帳號<br>${OFFICIAL_CONTRACT_REMITTANCE_HTML}</p>
<p>（三）合約期間屆滿後，如雙方有意續約者，則另以書面議定之。</p>
<p>三、有效期限：</p>
<p>本合約有效期間自中華民國　年　月　日起，至中華民國　年　月　日止。</p>
<p>四、繳費：</p>
<p>乙方應於簽約、續約後十個日曆天內繳納第二條費用，如未按期繳納，則甲方得終止本合約，如已核發驗證許可證明書，乙方並應繳回證明書。</p>
<p>五、輔導、驗證程序：</p>
<p>（一）乙方應依照《伊斯蘭商務發展有限公司穆斯林友善驗證規範》（詳附件）提供甲方驗證所需之文件，甲方並得至現場輔導訪視或視訊查核，乙方除因營業場所施工整修或暫停營業之外，若無不可抗力之因素，應配合甲方執行。乙方如無故不配合者，則甲方於限期催告乙方配合仍未配合時，則視為雙方同意終止本合約。</p>
<p>（二）甲方依《伊斯蘭商務發展有限公司穆斯林友善驗證規範》之標準開列乙方應改善之清單，乙方應於甲方所定之期間內予以修正，若逾期未修正或改善，則甲方於限期催告乙方完成改善仍未完成時，則視為雙方同意終止本合約。</p>
<p>（三）乙方通過甲方驗證所需文件及查核作業，甲方即會核發穆斯林友善旅行社驗證許可證明書。</p>
<p>六、廣告宣傳：</p>
<p>（一）甲方同意乙方於驗證項目取得資格後，得使用甲方核發之 Halal 驗證許可證明書及圖示，惟於各項文宣或廣告張貼前，需告知甲方，並經雙方討論同意後使用。</p>
<p>（二）甲方在獲得乙方同意下，乙方所提供之單位營業資訊、活動及產品訊息，可用於國內外推廣穆斯林市場。</p>
<p>七、抽查、記點、罰則：</p>
<p>（一）於合格證明有效期限內，甲方得不定期派人員至現場輔導、檢查乙方驗證之項目，乙方除因營業場所施工整修或暫停營業之外，若無不可抗力之因素，應配合甲方執行。乙方如無故不配合者，甲方得撤銷已核發之合格證明，乙方並應繳回驗證許可證明書。</p>
<p>（二）於合格證明有效期限內，如甲方發現乙方有發生《伊斯蘭商務發展有限公司穆斯林友善驗證規範》（詳附件）所示之違規事項時，甲方依該條列記點，如乙方累積違規事項達十點時，甲方得撤銷已核發之合格證明，乙方並應繳回驗證許可證明書。</p>
<p>（三）乙方如將驗證許可證明書轉讓、借予他方使用者，甲方得撤銷已核發之合格證明，乙方並應繳回驗證許可證明書。</p>
<p>（四）乙方因違反《伊斯蘭商務發展有限公司穆斯林友善驗證規範》而被甲方記點時，乙方應依照該違規條列向甲方支付款項並於一周內改善。</p>
<p>八、繳回證書：</p>
<p>合格證明期限屆滿時，若乙方無辦理續約作業，則乙方須收起將甲方所核發之驗證許可證明書及商標圖示，並繳回證明書，不得再對外宣傳。</p>
<p>九、其他：</p>
<p>（一）附件《伊斯蘭商務發展有限公司穆斯林友善驗證規範》為本合約之一部分，與本合約具有同一效力。</p>
<p>（二）乙方如經甲方撤銷驗證合格證明或合格證明屆期而未再續約者，若有拒絕繳回驗證許可證明書或繼續使用驗證許可證明書或對外宣稱具有經過甲方驗證合格之資格者，應給付甲方五萬元懲罰性違約金。</p>
<p>（三）乙方如將驗證許可證明書轉讓、借予他方使用者，應給付甲方五萬元懲罰性違約金。</p>
<p>十、保密：</p>
<p>甲乙雙方同意，皆負有保密義務，不得將驗證期間之作業細節如費用、流程、產品內容透露第三方得知，惟事前經對方書面同意者，不在此限。</p>
<p>十一、本合約書一式兩份，經雙方簽章後生效，甲乙雙方各存一份。</p>
<p>十二、本合約未盡事宜，得依甲乙雙方之合意或因相關法令之變更，以書面修訂之。</p>
<p>十三、本合約之成立、解釋與執行應以中華民國法律為準據法。</p>
<p>十四、就本合約所生之任何爭議事項，如經涉訟，雙方合意以臺灣宜蘭地方法院為第一審管轄法院。</p>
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
