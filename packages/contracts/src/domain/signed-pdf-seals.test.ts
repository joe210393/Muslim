import { describe, expect, it } from "vitest";
import { ownerSealPlacementsFromContract, paintContract, type ContractPainter } from "../index";

const PARTIES_BODY = `
<section data-contract-parties="true" class="contract-parties">
<p class="contract-parties-title"><strong>立約方</strong></p>
<div class="contract-parties-grid">
<div class="contract-parties-col" data-party="a">
<p>甲方：伊斯蘭商務發展有限公司</p>
<p>負責人：簡佩平</p>
<p>統編：91001128</p>
<p>地址：宜蘭縣宜蘭市神農路一段1號</p>
</div>
<div class="contract-parties-col" data-party="b">
<p>乙方：測試單位</p>
<p>負責人：測試負責人</p>
<p>統編：12345678</p>
<p>地址：測試地址</p>
</div>
</div>
<p class="contract-parties-date">中華民國 115 年 12 月 21 日</p>
</section>
`;

function paintSeals(layout: { companySealX: number; companySealY: number; personSealX: number; personSealY: number }) {
  const seals: Array<{ x: number; y: number; size: number; kind: "company" | "person" }> = [];
  const texts: Array<{ text: string; x: number; y: number }> = [];
  const painter: ContractPainter = {
    fillText(text, x, y) {
      texts.push({ text, x, y });
    },
    strokeRect() {},
    drawSeal(x, y, size, kind) {
      seals.push({ x, y, size, kind });
    },
    newPage() {},
  };
  paintContract(painter, {
    title: "測試合約",
    contractNo: "CT-TEST",
    body: PARTIES_BODY,
    sealLayout: layout,
  });
  return { seals, texts };
}

describe("合約 PDF 大小章位置", () => {
  it("依甲方欄百分比放置，並與範本一樣以左上角對齊", () => {
    const layout = { companySealX: 68.51, companySealY: 0, personSealX: 70.96, personSealY: 67.62 };
    const { seals, texts } = paintSeals(layout);
    const company = seals.find((item) => item.kind === "company");
    const person = seals.find((item) => item.kind === "person");
    const partyA = texts.find((item) => item.text.startsWith("甲方"));
    const address = texts.find((item) => item.text.startsWith("地址：宜蘭"));
    expect(company).toBeTruthy();
    expect(person).toBeTruthy();
    expect(partyA).toBeTruthy();
    expect(address).toBeTruthy();

    const margin = 108;
    const contentWidth = 1240 - margin * 2;
    const colWidth = Math.floor((contentWidth - 64) / 2);
    expect(company!.x).toBeCloseTo(margin + (colWidth * layout.companySealX) / 100, 5);
    expect(person!.x).toBeCloseTo(margin + (colWidth * layout.personSealX) / 100, 5);

    // Y=0 時大章頂端對齊甲方欄頂，不再落到地址下方。
    expect(company!.y).toBeLessThan(partyA!.y);
    expect(company!.y + company!.size).toBeGreaterThan(partyA!.y);
    expect(person!.y).toBeGreaterThan(company!.y + 40);
    expect(person!.y).toBeLessThan(address!.y + 80);
  });

  it("小章不再被強制排到大章右側", () => {
    const { seals } = paintSeals({ companySealX: 10, companySealY: 20, personSealX: 12, personSealY: 22 });
    const company = seals.find((item) => item.kind === "company")!;
    const person = seals.find((item) => item.kind === "person")!;
    expect(person.x).toBeLessThan(company.x + company.size);
    expect(Math.abs(person.y - company.y)).toBeLessThan(40);
  });

  it("正式套印沿用甲方欄百分比，不再用整頁右下經驗座標", () => {
    const layout = { companySealX: 65.78, companySealY: 0, personSealX: 71.86, personSealY: 67.64 };
    const seals = ownerSealPlacementsFromContract({
      title: "測試合約",
      contractNo: "CT-TEST",
      body: PARTIES_BODY,
      sealLayout: layout,
    });
    const company = seals.find((item) => item.kind === "company");
    const person = seals.find((item) => item.kind === "person");
    expect(company).toBeTruthy();
    expect(person).toBeTruthy();
    const margin = 108;
    const contentWidth = 1240 - margin * 2;
    const colWidth = Math.floor((contentWidth - 64) / 2);
    expect(company!.x).toBeCloseTo(margin + (colWidth * layout.companySealX) / 100, 5);
    expect(company!.x).toBeLessThan(margin + colWidth);
    expect(person!.x).toBeLessThan(margin + colWidth + 40);
    expect(company!.y).toBeLessThan(400);
    expect(person!.y).toBeLessThan(700);
  });
});
