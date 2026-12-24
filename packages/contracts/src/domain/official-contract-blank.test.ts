import { describe, expect, it } from "vitest";
import {
  applyContractTermDatesToBody,
  BLANK_CONTRACT_TERM_CLAUSE,
  BLANK_VENUE_CONTRACT_TERM_CLAUSE,
  OFFICIAL_CONTRACT_BODY,
  OFFICIAL_PRODUCT_CONTRACT_BODY,
  OFFICIAL_TRAVEL_CONTRACT_BODY,
  prepareBlankIssuedContractBody,
  renderContractBody,
  splitContractBody,
} from "../index";
import { paintContract, type ContractPainter } from "./signed-pdf";

const BLANK_VALUES = {
  organizationName: "示範單位",
  taxId: "12345678",
  contractNo: "CT-TEST",
  issuedOn: "",
  siteName: "示範場域",
  feeAmount: "1000",
  partyBName: "示範單位",
  partyBAddress: "宜蘭",
  partyBOwner: "測試",
  partyBTaxId: "12345678",
};

function collectPaintedText(body: string) {
  const texts: string[] = [];
  const painter: ContractPainter = {
    fillText(text) {
      texts.push(text);
    },
    strokeRect() {},
    newPage() {},
  };
  paintContract(painter, {
    title: "測試合約",
    contractNo: "CT-TEST",
    body,
    ownerSeals: false,
  });
  return texts.join("");
}

function visibleContractText(html: string) {
  return html.replace(/<[^>]+>/g, "").replace(/&#x[0-9a-f]+;/gi, (entity) => String.fromCharCode(parseInt(entity.slice(3, -1), 16)));
}

describe("空白約日期與有效期間", () => {
  it("三份正式範本有效期間自確認用印日起算一年，編號連續", () => {
    expect(OFFICIAL_CONTRACT_BODY).toContain(BLANK_VENUE_CONTRACT_TERM_CLAUSE);
    expect(OFFICIAL_PRODUCT_CONTRACT_BODY).toContain(BLANK_CONTRACT_TERM_CLAUSE);
    expect(OFFICIAL_TRAVEL_CONTRACT_BODY).toContain(BLANK_CONTRACT_TERM_CLAUSE);
    expect(OFFICIAL_CONTRACT_BODY).toContain("三、有效期限：");
    expect(OFFICIAL_TRAVEL_CONTRACT_BODY).toContain("三、有效期限：");
    expect(OFFICIAL_TRAVEL_CONTRACT_BODY).toContain("十四、就本合約所生之任何爭議事項");
    expect(OFFICIAL_PRODUCT_CONTRACT_BODY).toContain("（四）本合約有效期間自甲方確認用印日起算一年。");
    expect(OFFICIAL_PRODUCT_CONTRACT_BODY).toContain("八、合約終止、保密、準據法與管轄：");
  });

  it("空白約不寫入日期，也不露出 issuedOn／signYear 等 key", () => {
    for (const template of [OFFICIAL_CONTRACT_BODY, OFFICIAL_PRODUCT_CONTRACT_BODY, OFFICIAL_TRAVEL_CONTRACT_BODY]) {
      const rendered = applyContractTermDatesToBody(renderContractBody(template, BLANK_VALUES), {
        issuedOn: "",
        startsOn: "",
        expiresOn: "",
      });
      const visible = visibleContractText(rendered);
      expect(visible).not.toMatch(/\bissuedOn\b/);
      expect(visible).not.toMatch(/\bsignYear\b/);
      expect(visible).not.toMatch(/\bsignMonth\b/);
      expect(visible).not.toMatch(/\bsignDay\b/);
      expect(visible).toContain("確認用印日起算一年");
      expect(visible).not.toMatch(/中華民國\s*\d+\s*年/);
      expect(visible).toMatch(/中華民國\s*年\s*月\s*日/);
      expect(rendered).not.toContain("&#x");
      const painted = collectPaintedText(rendered);
      expect(painted).not.toMatch(/issuedOn|signYear|signMonth|signDay|&#x/);
      expect(painted).toContain("確認用印日起算一年");
      expect(painted).toContain("中華民國");
    }
  });

  it("編輯器把空白欄寫回 key 時，預覽與 PDF 仍改民國空白", () => {
    const leaked = `
      <p>發出日期：<span data-contract-field="issuedOn" class="contract-field">issuedOn</span></p>
      <p>本合約有效期間自中華民國　年　月　日起，至中華民國　年　月　日止。</p>
      <section data-contract-parties="true" class="contract-parties">
        <p class="contract-parties-date">中華民國 <span data-contract-field="signYear" class="contract-field">signYear</span> 年 <span data-contract-field="signMonth" class="contract-field">signMonth</span> 月 <span data-contract-field="signDay" class="contract-field">signDay</span> 日</p>
      </section>
    `;
    const cleaned = applyContractTermDatesToBody(leaked, { issuedOn: "", startsOn: "", expiresOn: "" });
    const visible = visibleContractText(cleaned);
    expect(visible).not.toMatch(/\bissuedOn\b/);
    expect(visible).not.toMatch(/\bsignYear\b/);
    expect(cleaned).toContain(BLANK_CONTRACT_TERM_CLAUSE);
    const parts = splitContractBody(cleaned);
    const texts = parts.flatMap((part) => (part.type === "text" ? [part.text] : part.type === "parties" ? [part.dateLine ?? ""] : []));
    expect(texts.join("")).not.toMatch(/issuedOn|signYear|signMonth|signDay/);
    expect(collectPaintedText(cleaned)).not.toMatch(/issuedOn|signYear|signMonth|signDay/);
  });

  it("有起迄日時仍把確認用印條文改成民國起迄", () => {
    const body = applyContractTermDatesToBody(
      `<p>發出日期：</p><p>${BLANK_VENUE_CONTRACT_TERM_CLAUSE}</p>`,
      { issuedOn: "2026-12-21", startsOn: "2026-12-21", expiresOn: "2027-12-20" },
    );
    expect(body).toContain("發出日期：2026-12-21");
    expect(body).toContain("除本合約另有約定者外，本合約有效期間自中華民國 115 年 12 月 21 日起，至中華民國 116 年 12 月 20 日止。");
  });

  it("舊 ISSUED 快照下載時改確認用印效期，並清掉 issuedOn 與確認後產生", () => {
    const leftovers = [
      {
        title: "venue",
        html: `<p>驗證場域名稱：示範</p><p>除本合約另有約定者外，合約有效期間自本合約簽署日起至驗證許可證書上所載明之有效期屆滿為止，期間為1年。</p><p>合約編號：（確認後產生）</p><p>發出日期：<span data-contract-field="issuedOn" class="contract-field">issuedOn</span></p><section data-contract-parties="true" class="contract-parties"><p class="contract-parties-date">中華民國 <span data-contract-field="signYear" class="contract-field">signYear</span> 年 <span data-contract-field="signMonth" class="contract-field">signMonth</span> 月 <span data-contract-field="signDay" class="contract-field">signDay</span> 日</p></section>`,
        clause: BLANK_VENUE_CONTRACT_TERM_CLAUSE,
      },
      {
        title: "product",
        html: `<p>（四）除本合約另有約定者外，合約有效期間自本合約簽署日起至核發驗證許可證書起 1 年內有效。合約期間屆滿後，如雙方有意續約者，則另以書面議定之。</p><p>合約編號：<span data-contract-field="contractNo" class="contract-field">合約編號</span></p><p>發出日期：發出日期</p><p>中華民國 簽約年 年 簽約月 月 簽約日 日</p>`,
        clause: BLANK_CONTRACT_TERM_CLAUSE,
      },
      {
        title: "travel",
        html: `<p>經甲方驗證合格或屆期續約，其合格效力自核發驗證許可證明書時起一年內有效。</p><p>合約編號：（確認後產生）</p><p>發出日期：issuedOn</p><section data-contract-parties="true" class="contract-parties"><p class="contract-parties-date">中華民國 signYear 年 signMonth 月 signDay 日</p></section>`,
        clause: BLANK_CONTRACT_TERM_CLAUSE,
      },
    ];
    for (const item of leftovers) {
      const cleaned = prepareBlankIssuedContractBody(item.html, "CT-2026-00003");
      const visible = visibleContractText(cleaned);
      expect(visible, item.title).toContain(item.clause);
      expect(visible, item.title).toContain("合約編號：CT-2026-00003");
      expect(visible, item.title).not.toContain("確認後產生");
      expect(visible, item.title).not.toMatch(/issuedOn|signYear|signMonth|signDay/);
      expect(visible, item.title).not.toMatch(/簽署日起|核發驗證許可證書起|核發驗證許可證明書時起一年內有效/);
      expect(cleaned, item.title).not.toContain("&#x");
      expect(collectPaintedText(cleaned), item.title).not.toMatch(/issuedOn|signYear|signMonth|signDay|確認後產生|&#x/);
      expect(collectPaintedText(cleaned), item.title).toContain("確認用印日起算一年");
      expect(collectPaintedText(cleaned), item.title).toContain("中華民國");
    }
  });

  it("舊旅行社空白約清掉專案帳戶支付，改成本案核定費用", () => {
    const cleaned = prepareBlankIssuedContractBody(
      "<p>（一）驗證費用由專案帳戶支付</p><p>三、有效期限：</p><p>經甲方驗證合格或屆期續約，其合格效力自核發驗證許可證明書時起一年內有效。</p>",
      "CT-2026-00004",
      "0",
    );
    const visible = visibleContractText(cleaned);
    expect(visible).toContain("驗證費用為新臺幣 0 元整。（稅外加）");
    expect(visible).not.toContain("專案帳戶支付");
    expect(visible).toContain(BLANK_CONTRACT_TERM_CLAUSE);
  });

  it("立約頁後面的空白段落不會多出一頁空白 PDF", () => {
    let pages = 1;
    const painter: ContractPainter = {
      fillText() {},
      strokeRect() {},
      newPage() {
        pages += 1;
      },
    };
    paintContract(painter, {
      title: "測試合約",
      contractNo: "CT-TEST",
      ownerSeals: false,
      body: `<p>合約編號：CT-TEST</p><p>發出日期：</p><section data-contract-parties="true" class="contract-parties"><p class="contract-parties-title"><strong>立約方</strong></p><div class="contract-parties-grid"><div class="contract-parties-col" data-party="a"><p>甲方：伊斯蘭商務發展有限公司</p><p>負責人：簡佩平</p><p>統編：91001128</p><p>地址：宜蘭縣宜蘭市神農路一段1號</p></div><div class="contract-parties-col" data-party="b"><p>乙方：示範單位</p><p>負責人：測試</p><p>統編：12345678</p><p>地址：測試地址</p></div></div><p class="contract-parties-date">中華民國 年 月 日</p></section><p></p>`,
    });
    expect(pages).toBe(2);
  });
});
