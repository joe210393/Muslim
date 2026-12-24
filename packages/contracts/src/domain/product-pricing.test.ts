import { describe, expect, it } from "vitest";
import {
  initialWizardPaymentAmount,
  productCountFromSnapshot,
  productStandardQuoteAmount,
  suggestedVerificationQuoteAmount,
} from "./product-pricing";

describe("產品／產線標準報價", () => {
  it("依項數套一次整筆折扣", () => {
    expect(productStandardQuoteAmount(1)).toBe(15_000);
    expect(productStandardQuoteAmount(2)).toBe(30_000);
    expect(productStandardQuoteAmount(3)).toBe(40_500);
    expect(productStandardQuoteAmount(4)).toBe(54_000);
    expect(productStandardQuoteAmount(5)).toBe(63_750);
    expect(productStandardQuoteAmount(6)).toBe(76_500);
    expect(productStandardQuoteAmount(7)).toBe(84_000);
    expect(productStandardQuoteAmount(0)).toBeNull();
    expect(productStandardQuoteAmount(8)).toBeNull();
  });

  it("以送出快照項數取價，刪一項再加回會回到原價", () => {
    expect(productCountFromSnapshot({ verificationChecks: { productCount7: true } })).toBe(7);
    expect(productStandardQuoteAmount(productCountFromSnapshot({ verificationChecks: { productCount6: true } }))).toBe(76_500);
    expect(suggestedVerificationQuoteAmount({
      amount: 0,
      planName: "Halal產線／食用品",
      applicantSnapshot: { categoryCode: "CAT_02", wizardCardId: "prod", verificationChecks: { productCount7: true }, productItems: [{}, {}, {}, {}, {}, {}, {}] },
    })).toBe(84_000);
  });

  it("缺少項數映射時不默認免費金額", () => {
    expect(suggestedVerificationQuoteAmount({
      amount: 0,
      planName: "Halal產線／食用品",
      applicantSnapshot: { categoryCode: "CAT_02", verificationChecks: {} },
    })).toBeNull();
    expect(initialWizardPaymentAmount({ categoryCode: "CAT_02", planAmount: 0, verificationChecks: { productCount7: true } })).toBe(84_000);
    expect(initialWizardPaymentAmount({ categoryCode: "CAT_01", planAmount: 15_000 })).toBe(15_000);
  });
});
