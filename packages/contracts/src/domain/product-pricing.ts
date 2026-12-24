/** Halal 產品／產線：依送出時有效項數取標準報價。金額未稅，效期一年，含 LOGO 授權。 */

function productCountFromChecks(checks: Record<string, boolean | undefined>) {
  for (let n = 7; n >= 1; n -= 1) {
    if (checks[`productCount${n}`]) return n;
  }
  return 0;
}

export const PRODUCT_UNIT_PRICE = 15_000;

/** 整筆原價乘對應折數；1～2 項無折扣。 */
export const PRODUCT_COUNT_DISCOUNT: Record<number, number> = {
  1: 1,
  2: 1,
  3: 0.9,
  4: 0.9,
  5: 0.85,
  6: 0.85,
  7: 0.8,
};

export const PRODUCT_STANDARD_QUOTES: Record<number, number> = {
  1: 15_000,
  2: 30_000,
  3: 40_500,
  4: 54_000,
  5: 63_750,
  6: 76_500,
  7: 84_000,
};

export function productStandardQuoteAmount(count: number): number | null {
  if (!Number.isInteger(count) || count < 1 || count > 7) return null;
  return PRODUCT_STANDARD_QUOTES[count] ?? null;
}

export function productCountFromSnapshot(snapshot: {
  verificationChecks?: Record<string, boolean | undefined> | null;
  productItems?: Array<unknown> | null;
} | null | undefined): number {
  const fromChecks = productCountFromChecks(snapshot?.verificationChecks ?? {});
  if (fromChecks >= 1 && fromChecks <= 7) return fromChecks;
  const items = snapshot?.productItems?.length ?? 0;
  if (items >= 1 && items <= 7) return items;
  return 0;
}

export function isProductQuoteCase(input: {
  categoryCode?: string | null;
  wizardCardId?: string | null;
  planName?: string | null;
} | null | undefined): boolean {
  if (!input) return false;
  if (input.categoryCode === "CAT_02") return true;
  if (input.wizardCardId === "prod") return true;
  return (input.planName ?? "").includes("產線") || (input.planName ?? "").includes("產品");
}

/** 產品案用項數標準價；無法對應項數時回傳 null，不可默認 0 元免費。 */
export function suggestedVerificationQuoteAmount(input: {
  amount: number;
  planName?: string | null;
  applicantSnapshot?: {
    categoryCode?: string | null;
    wizardCardId?: string | null;
    verificationChecks?: Record<string, boolean | undefined> | null;
    productItems?: Array<unknown> | null;
  } | null;
}): number | null {
  if (!isProductQuoteCase({
    categoryCode: input.applicantSnapshot?.categoryCode,
    wizardCardId: input.applicantSnapshot?.wizardCardId,
    planName: input.planName,
  })) {
    return input.amount;
  }
  const quoted = productStandardQuoteAmount(productCountFromSnapshot(input.applicantSnapshot));
  if (quoted != null) return quoted;
  return input.amount > 0 ? input.amount : null;
}

export function initialWizardPaymentAmount(input: {
  categoryCode?: string | null;
  planAmount: number;
  verificationChecks?: Record<string, boolean | undefined> | null;
  productItems?: Array<unknown> | null;
}): number {
  if (input.categoryCode !== "CAT_02") return input.planAmount;
  return productStandardQuoteAmount(productCountFromSnapshot({
    verificationChecks: input.verificationChecks,
    productItems: input.productItems,
  })) ?? 0;
}
