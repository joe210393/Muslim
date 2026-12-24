import { emptyCategoryStaffProfile, type PaymentDesk, type PaymentItem } from "@mf/contracts";
import { describe, expect, it } from "vitest";
import {
  accountingQueuePath,
  canReturnPaymentReceipt,
  contractIssueChecksFromState,
  defaultBatchExtendDueOn,
  filterUnpaidRows,
  findDeskPayment,
  focusedAccountingStepLabel,
  isAccountingQueuePayment,
  isolateFocusedPayments,
  paymentStatusText,
  pickContractForFocusedPayment,
  previewBatchExtend,
  readPaymentFocusId,
  shouldLoadUnpaidBatchSelection,
  summarizeBatchExtendResults,
} from "./payment-desk-query";

const ORG = "11111111-1111-4111-8111-111111111111";
const PLAN = "22222222-2222-4222-8222-222222222222";

function payment(partial: Partial<PaymentItem> & Pick<PaymentItem, "id" | "status">): PaymentItem {
  return {
    organizationId: ORG,
    organizationName: "示範業者",
    planId: PLAN,
    planName: "示範方案",
    amount: 23000,
    kind: "VERIFICATION",
    paymentMethod: "REMITTANCE",
    paidAt: null,
    quoteConfirmedAt: "2026-12-01T00:00:00.000Z",
    accountingConfirmedAt: null,
    note: "",
    slipNo: "SLIP-1",
    dueAt: "2026-12-25T15:59:59.000Z",
    receiptUploaded: false,
    receiptName: null,
    voidedAt: null,
    voidReason: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    applicantSnapshot: {
      categoryCode: "CAT_02",
      organizationName: "示範業者",
      organizationNameEn: null,
      taxId: "84000002",
      contactName: "林書宏",
      contactPhone: "0912000002",
      contactEmail: "team@example.test",
      address: "新北市",
      addressEn: null,
      businessRegistrationName: null,
      businessRegistrationAddress: null,
      companyScale: "中型",
      staff: emptyCategoryStaffProfile(),
      verificationChecks: {},
    },
    remittance: null,
    assignedOfficerId: null,
    assignedOfficerName: null,
    contractPrepared: false,
    linkedApplicationId: null,
    caseNo: "MF-2026-00003",
    ...partial,
  };
}

function desk(partial: Partial<PaymentDesk>): PaymentDesk {
  return {
    monthLabel: "2026年12月",
    dealCount: 0,
    paidAmount: 0,
    payments: [],
    awaitingQuote: [],
    awaitingPayment: [],
    awaitingReconciliation: [],
    recentVoid: [],
    plans: [],
    wizardCategories: [],
    organizations: [],
    unlockedOrganizations: [],
    applicantUsers: [],
    ...partial,
  };
}

describe("readPaymentFocusId", () => {
  it("reads paymentId and reconcilePaymentId on accounting", () => {
    expect(readPaymentFocusId(new URLSearchParams("paymentId=pay-1"), "PAID_PENDING")).toBe("pay-1");
    expect(readPaymentFocusId(new URLSearchParams("reconcilePaymentId=pay-2"), "PAID_PENDING")).toBe("pay-2");
    expect(readPaymentFocusId(new URLSearchParams("reconcilePaymentId=pay-2&paymentId=pay-1"), "PAID_PENDING")).toBe("pay-2");
  });

  it("keeps quotePaymentId on quoted and also accepts paymentId", () => {
    expect(readPaymentFocusId(new URLSearchParams("quotePaymentId=q-1"), "QUOTED")).toBe("q-1");
    expect(readPaymentFocusId(new URLSearchParams("paymentId=q-2"), "QUOTED")).toBe("q-2");
  });

  it("reads paymentId on unpaid without treating reconcilePaymentId as unpaid focus", () => {
    expect(readPaymentFocusId(new URLSearchParams("paymentId=u-1"), "PENDING")).toBe("u-1");
    expect(readPaymentFocusId(new URLSearchParams("reconcilePaymentId=u-2"), "PENDING")).toBeNull();
  });
});

describe("accounting queue isolation", () => {
  it("does not treat unpaid payments as 未核付款", () => {
    const unpaid = payment({ id: "33333333-3333-4333-8333-333333333333", status: "PENDING" });
    const pendingReview = payment({ id: "44444444-4444-4444-8444-444444444444", status: "PAID_PENDING", receiptUploaded: true, paidAt: "2026-12-10T00:00:00.000Z" });
    expect(isAccountingQueuePayment(unpaid)).toBe(false);
    expect(isAccountingQueuePayment(pendingReview)).toBe(true);
    expect(isAccountingQueuePayment(payment({ id: "44444444-4444-4444-8444-444444444445", status: "PAID", contractStatus: "PREPARED" }))).toBe(true);
    expect(isAccountingQueuePayment(payment({ id: "44444444-4444-4444-8444-444444444446", status: "PAID", contractStatus: "ISSUED" }))).toBe(false);
    expect(isAccountingQueuePayment(payment({
      id: "44444444-4444-4444-8444-444444444447",
      status: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
    }))).toBe(true);
    expect(isAccountingQueuePayment(payment({
      id: "44444444-4444-4444-8444-444444444448",
      status: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: "MOCKED",
    }))).toBe(false);
    const found = findDeskPayment(desk({ awaitingPayment: [unpaid], awaitingReconciliation: [pendingReview] }), unpaid.id);
    expect(found?.status).toBe("PENDING");
    expect(paymentStatusText("PAID_PENDING")).toBe("未核付款");
    expect(canReturnPaymentReceipt(payment({ id: "44444444-4444-4444-8444-444444444449", status: "PAID_PENDING", receiptUploaded: true }), true)).toBe(true);
    expect(canReturnPaymentReceipt(payment({ id: "44444444-4444-4444-8444-444444444450", status: "PAID", receiptUploaded: true }), true)).toBe(false);
    expect(canReturnPaymentReceipt(payment({ id: "44444444-4444-4444-8444-444444444451", status: "PAID_PENDING", receiptUploaded: true }), false)).toBe(false);
  });
});

describe("unpaid filters and batch extend preview", () => {
  const later = payment({ id: "55555555-5555-4555-8555-555555555555", status: "PENDING", dueAt: "2026-12-20T15:59:59.000Z", caseNo: "MF-2026-00011" });
  const earlier = payment({ id: "66666666-6666-4666-8666-666666666666", status: "RECEIPT_RETURNED", dueAt: "2026-12-28T15:59:59.000Z", organizationName: "另一家" });
  const accounting = payment({ id: "77777777-7777-4777-8777-777777777777", status: "PAID_PENDING" });

  it("filters unpaid rows without mixing 未核付款", () => {
    expect(filterUnpaidRows([later, earlier, accounting], "00011", "all").map((row) => row.id)).toEqual([later.id]);
    expect(filterUnpaidRows([later, earlier, accounting], "", "RECEIPT_RETURNED").map((row) => row.id)).toEqual([earlier.id]);
  });

  it("previews extend vs skip and never marks a row for void", () => {
    const today = "2026-12-21";
    const preview = previewBatchExtend([later, earlier, accounting], "2026-12-26", today);
    expect(preview.map((row) => row.action)).toEqual(["extend", "skip", "skip"]);
    expect(preview[1]?.skipReason).toContain("必須晚於目前繳費期限");
    expect(preview[2]?.skipReason).toContain("已不是未付款");
    expect(defaultBatchExtendDueOn([later, earlier], today)).toBe("2026-12-29");
  });

  it("summarizes success fail skip", () => {
    expect(summarizeBatchExtendResults([
      { id: "1", organizationName: "A", planName: "P", outcome: "success", detail: "ok" },
      { id: "2", organizationName: "B", planName: "P", outcome: "fail", detail: "err" },
      { id: "3", organizationName: "C", planName: "P", outcome: "skip", detail: "skip" },
    ])).toEqual({ success: 1, fail: 1, skip: 1 });
  });
});

describe("focused single-case desk", () => {
  const first = payment({ id: "88888888-8888-4888-8888-888888888888", status: "PAID_PENDING" });
  const second = payment({ id: "99999999-9999-4999-8999-999999999999", status: "PAID_PENDING", organizationName: "另一家" });
  const unpaid = payment({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", status: "PENDING" });

  it("keeps only the focused payment and never mixes the rest of the queue", () => {
    expect(isolateFocusedPayments([first, second], first.id).map((row) => row.id)).toEqual([first.id]);
    expect(isolateFocusedPayments([first, second], null).map((row) => row.id)).toEqual([first.id, second.id]);
  });

  it("loads unpaid batch selection only on the full unpaid queue", () => {
    expect(shouldLoadUnpaidBatchSelection("PENDING", null)).toBe(true);
    expect(shouldLoadUnpaidBatchSelection("PENDING", unpaid.id)).toBe(false);
    expect(shouldLoadUnpaidBatchSelection("PAID_PENDING", first.id)).toBe(false);
  });

  it("builds a focused accounting path with optional organizationId", () => {
    expect(accountingQueuePath()).toBe("/admin/payments/accounting");
    expect(accountingQueuePath(first.id)).toBe(`/admin/payments/accounting?paymentId=${first.id}`);
    expect(accountingQueuePath(first.id, ORG)).toBe(`/admin/payments/accounting?paymentId=${first.id}&organizationId=${ORG}`);
  });

  it("picks this payment's non-void contract only", () => {
    const contracts = [
      { id: "c-void", paymentId: first.id, status: "VOID" },
      { id: "c-other", paymentId: second.id, status: "PREPARED" },
      { id: "c-this", paymentId: first.id, status: "PREPARED" },
    ];
    expect(pickContractForFocusedPayment(contracts, first.id)?.id).toBe("c-this");
    expect(pickContractForFocusedPayment(contracts, "missing")).toBeNull();
  });

  it("labels mobile steps for contract then payment", () => {
    expect(focusedAccountingStepLabel("contract")).toContain("確認合約內容");
    expect(focusedAccountingStepLabel("payment")).toContain("核帳");
  });

  it("maps only this form's contract checks for issueContract", () => {
    expect(contractIssueChecksFromState({ checkHalalKitchen: true, productCount2: true })).toMatchObject({
      checkHalalKitchen: true,
      checkHalalRestaurant: false,
      productCount2: true,
      productCount1: false,
    });
  });
});
