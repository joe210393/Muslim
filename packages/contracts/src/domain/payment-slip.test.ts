import { describe, expect, it } from "vitest";
import { paymentReviewSchema } from "../schemas/payments";
import { isLaterPaymentDueOn, isPaymentOverdue, minExtendPaymentDueOn, paymentDueAt, paymentDueAtOnDate, paymentDueOnLabel, receiptReturnDueAt, remittanceSlipNo } from "./payments";
import { paymentExtendDueSchema } from "../schemas/payments";

describe("匯款單期限", () => {
  it("核准當天起算，截止於台北第 N 天 23:59:59", () => {
    const approvedAt = new Date("2026-11-25T02:00:00Z");
    expect(paymentDueAt(14, approvedAt).toISOString()).toBe("2026-12-09T15:59:59.000Z");
  });

  it("台北已跨日時以台北日期起算", () => {
    const approvedAt = new Date("2026-11-25T17:30:00Z");
    expect(paymentDueAt(1, approvedAt).toISOString()).toBe("2026-11-27T15:59:59.000Z");
  });

  it("只有未付款且超過期限才算逾期", () => {
    const due = "2026-12-09T15:59:59.000Z";
    expect(isPaymentOverdue("PENDING", due, new Date("2026-12-09T15:59:58Z"))).toBe(false);
    expect(isPaymentOverdue("PENDING", due, new Date("2026-12-09T16:00:00Z"))).toBe(true);
    expect(isPaymentOverdue("PAID_PENDING", due, new Date("2027-01-01T00:00:00Z"))).toBe(false);
    expect(isPaymentOverdue("RECEIPT_RETURNED", due, new Date("2026-12-09T16:00:00Z"))).toBe(true);
    expect(isPaymentOverdue("PENDING", null)).toBe(false);
  });

  it("退回單據時取原期限與補件 7 天較晚者", () => {
    const now = new Date("2026-12-12T02:00:00Z");
    expect(receiptReturnDueAt("2026-12-25T15:59:59.000Z", now).toISOString()).toBe("2026-12-25T15:59:59.000Z");
    expect(receiptReturnDueAt("2026-12-10T15:59:59.000Z", now).toISOString()).toBe("2026-12-19T15:59:59.000Z");
  });

  it("展延必須晚於目前截止日", () => {
    expect(isLaterPaymentDueOn("2026-12-11", "2026-12-25T15:59:59.000Z", "2026-12-10")).toBe(false);
    expect(isLaterPaymentDueOn("2026-12-25", "2026-12-25T15:59:59.000Z", "2026-12-10")).toBe(false);
    expect(isLaterPaymentDueOn("2026-12-30", "2026-12-25T15:59:59.000Z", "2026-12-10")).toBe(true);
    expect(minExtendPaymentDueOn("2026-12-25T15:59:59.000Z", "2026-12-10")).toBe("2026-12-26");
  });

  it("匯款單號不超過 20 碼", () => {
    const no = remittanceSlipNo(new Date("2026-11-25T02:00:00Z"), "abc123def");
    expect(no).toBe("MF20261125ABC123");
    expect(no.length).toBeLessThanOrEqual(20);
  });
});

describe("付款處理輸入", () => {
  const paymentId = "11111111-1111-4111-8111-111111111111";

  it("核准必須填實際報價金額，不必填原因", () => {
    expect(paymentReviewSchema.safeParse({ paymentId, expectedStatus: "QUOTED", decision: "APPROVE_QUOTE" }).success).toBe(false);
    expect(paymentReviewSchema.safeParse({ paymentId, expectedStatus: "QUOTED", decision: "APPROVE_QUOTE", amount: 23000 }).success).toBe(true);
  });

  it("不核准、退回、未成立都要填原因", () => {
    for (const decision of ["REJECT_QUOTE", "RETURN_RECEIPT", "VOID"] as const) {
      expect(paymentReviewSchema.safeParse({ paymentId, expectedStatus: "QUOTED", decision, note: " " }).success).toBe(false);
    }
  });

  it("展延期限需為 PENDING 與日期", () => {
    expect(paymentExtendDueSchema.safeParse({ paymentId, expectedStatus: "PENDING", dueOn: "2026-12-20" }).success).toBe(true);
    expect(paymentExtendDueSchema.safeParse({ paymentId, expectedStatus: "RECEIPT_RETURNED", dueOn: "2026-12-20" }).success).toBe(true);
    expect(paymentExtendDueSchema.safeParse({ paymentId, expectedStatus: "QUOTED", dueOn: "2026-12-20" }).success).toBe(false);
    expect(paymentDueAtOnDate("2026-12-20").toISOString()).toBe("2026-12-20T15:59:59.000Z");
    expect(paymentDueOnLabel("2026-12-20T15:59:59.000Z")).toBe("2026-12-20");
  });
});
