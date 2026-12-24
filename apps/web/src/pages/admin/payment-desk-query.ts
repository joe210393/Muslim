import {
  isLaterPaymentDueOn,
  minExtendPaymentDueOn,
  paymentAwaitsReceipt,
  paymentStaysInAccountingQueue,
  paymentStatusLabels,
  taipeiDateString,
  type PaymentDesk,
  type PaymentItem,
  type PaymentStatusValue,
} from "@mf/contracts";

export type PaymentDeskScope = "QUOTED" | "PENDING" | "PAID_PENDING" | "all";

export type PaymentFocusParam = "paymentId" | "reconcilePaymentId" | "quotePaymentId";

/** 從網址讀取單案付款 id。核帳頁接受 paymentId／reconcilePaymentId；未核案件另接受 quotePaymentId。 */
export function readPaymentFocusId(params: URLSearchParams, scope: PaymentDeskScope): string | null {
  const paymentId = params.get("paymentId")?.trim() || "";
  const reconcilePaymentId = params.get("reconcilePaymentId")?.trim() || "";
  const quotePaymentId = params.get("quotePaymentId")?.trim() || "";
  if (scope === "PAID_PENDING") return reconcilePaymentId || paymentId || null;
  if (scope === "QUOTED") return quotePaymentId || paymentId || null;
  if (scope === "PENDING") return paymentId || null;
  return reconcilePaymentId || quotePaymentId || paymentId || null;
}

export function paymentFocusParamNames(scope: PaymentDeskScope): PaymentFocusParam[] {
  if (scope === "PAID_PENDING") return ["reconcilePaymentId", "paymentId"];
  if (scope === "QUOTED") return ["quotePaymentId", "paymentId"];
  if (scope === "PENDING") return ["paymentId"];
  return ["paymentId", "reconcilePaymentId", "quotePaymentId"];
}

export function findDeskPayment(data: PaymentDesk, paymentId: string): PaymentItem | null {
  const buckets = [
    data.awaitingReconciliation,
    data.awaitingPayment,
    data.awaitingQuote,
    data.payments,
    data.recentVoid,
  ];
  for (const list of buckets) {
    const row = list.find((item) => item.id === paymentId);
    if (row) return row;
  }
  return null;
}

/** 未核付款：待核帳，或已核帳但本案合約尚未確認發出。 */
export function isAccountingQueuePayment(row: PaymentItem): boolean {
  return paymentStaysInAccountingQueue({
    paymentStatus: row.status,
    contractStatus: row.contractStatus ?? null,
    noticeStatus: row.noticeStatus ?? null,
    noticeRequired: row.noticeRequired === true,
  });
}

export function isUnpaidQueuePayment(row: PaymentItem): boolean {
  return paymentAwaitsReceipt(row.status);
}

export function paymentStatusText(status: PaymentStatusValue): string {
  if (status === "PAID_PENDING") return "未核付款";
  if (status === "PENDING") return "未付款";
  if (status === "RECEIPT_RETURNED") return "未付款";
  return paymentStatusLabels[status]?.label ?? status;
}

export function accountingQueuePath(paymentId?: string | null, organizationId?: string | null): string {
  if (!paymentId) return "/admin/payments/accounting";
  const params = new URLSearchParams({ paymentId });
  if (organizationId?.trim()) params.set("organizationId", organizationId.trim());
  return `/admin/payments/accounting?${params.toString()}`;
}

export function unpaidQueuePath(paymentId?: string | null): string {
  return paymentId ? `/admin/payments/unpaid?paymentId=${encodeURIComponent(paymentId)}` : "/admin/payments/unpaid";
}

export function quotedQueuePath(paymentId?: string | null): string {
  return paymentId ? `/admin/payments/quoted?quotePaymentId=${encodeURIComponent(paymentId)}` : "/admin/payments/quoted";
}

export function paymentMatchesKeyword(row: PaymentItem, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [row.caseNo, row.organizationName, row.planName, row.slipNo, row.id]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export type UnpaidStatusFilter = "all" | "PENDING" | "RECEIPT_RETURNED";

export function filterUnpaidRows(rows: PaymentItem[], keyword: string, status: UnpaidStatusFilter): PaymentItem[] {
  return rows.filter((row) => {
    if (!isUnpaidQueuePayment(row)) return false;
    if (status !== "all" && row.status !== status) return false;
    return paymentMatchesKeyword(row, keyword);
  });
}

export type BatchExtendPreviewAction = "extend" | "skip";

export type BatchExtendPreviewRow = {
  id: string;
  organizationName: string;
  planName: string;
  caseNo: string | null;
  slipNo: string | null;
  status: PaymentStatusValue;
  currentDueAt: string | null;
  dueOn: string;
  action: BatchExtendPreviewAction;
  skipReason: string | null;
};

export function defaultBatchExtendDueOn(rows: PaymentItem[], today = taipeiDateString()): string {
  if (rows.length === 0) return today;
  return rows.reduce((latest, row) => {
    const minDue = minExtendPaymentDueOn(row.dueAt, today);
    return minDue > latest ? minDue : latest;
  }, today);
}

/** 批次展延預覽：不改資料、不作廢；無法展延的列標成略過。 */
export function previewBatchExtend(rows: PaymentItem[], dueOn: string, today = taipeiDateString()): BatchExtendPreviewRow[] {
  const dueOk = /^\d{4}-\d{2}-\d{2}$/.test(dueOn);
  return rows.map((row) => {
    const base = {
      id: row.id,
      organizationName: row.organizationName,
      planName: row.planName,
      caseNo: row.caseNo ?? null,
      slipNo: row.slipNo ?? null,
      status: row.status,
      currentDueAt: row.dueAt,
      dueOn,
    };
    if (!isUnpaidQueuePayment(row)) {
      return { ...base, action: "skip" as const, skipReason: "這筆已不是未付款，略過且不作廢" };
    }
    if (!dueOk) {
      return { ...base, action: "skip" as const, skipReason: "請先選擇有效的展延日期" };
    }
    if (!isLaterPaymentDueOn(dueOn, row.dueAt, today)) {
      return { ...base, action: "skip" as const, skipReason: "所選日期必須晚於目前繳費期限，且不可早於今天" };
    }
    return { ...base, action: "extend" as const, skipReason: null };
  });
}

export type BatchExtendOutcome = "success" | "fail" | "skip";

export type BatchExtendResultRow = {
  id: string;
  organizationName: string;
  planName: string;
  outcome: BatchExtendOutcome;
  detail: string;
};

export function summarizeBatchExtendResults(rows: BatchExtendResultRow[]) {
  return {
    success: rows.filter((row) => row.outcome === "success").length,
    fail: rows.filter((row) => row.outcome === "fail").length,
    skip: rows.filter((row) => row.outcome === "skip").length,
  };
}

/** 單案作業只留指定付款；沒有 focus 才回完整佇列。 */
export function isolateFocusedPayments<T extends { id: string }>(rows: T[], focusId: string | null | undefined): T[] {
  if (!focusId) return rows;
  return rows.filter((row) => row.id === focusId);
}

/** 批次勾選只出現在完整未付款清單。 */
export function shouldLoadUnpaidBatchSelection(scope: PaymentDeskScope, focusId: string | null | undefined): boolean {
  return scope === "PENDING" && !focusId;
}

/** 單據退回只允許待核帳且已上傳證明。核帳後清單與單案頁都不可再提供此動作。 */
export function canReturnPaymentReceipt(
  row: Pick<PaymentItem, "status" | "receiptUploaded">,
  canReconcile: boolean,
): boolean {
  return canReconcile && row.status === "PAID_PENDING" && row.receiptUploaded === true;
}

export function pickContractForFocusedPayment<T extends { paymentId?: string | null; status: string }>(
  contracts: T[],
  paymentId: string,
): T | null {
  return contracts.find((item) => item.paymentId === paymentId && item.status !== "VOID") ?? null;
}

export type FocusedAccountingStep = "contract" | "payment";

export function focusedAccountingStepLabel(step: FocusedAccountingStep): string {
  return step === "contract" ? "步驟 1 · 確認合約內容" : "步驟 2 · 報價、繳費與核帳";
}

/** 確認合約寫入只帶這筆付款的勾選，不帶其他案件資料。 */
export function contractIssueChecksFromState(checks: Record<string, boolean | undefined>) {
  return {
    checkHalalKitchen: Boolean(checks.checkHalalKitchen),
    checkHalalRestaurant: Boolean(checks.checkHalalRestaurant),
    checkMuslimFriendlyRestaurant: Boolean(checks.checkMuslimFriendlyRestaurant),
    checkMealBreakfast: Boolean(checks.checkMealBreakfast),
    checkMealLunch: Boolean(checks.checkMealLunch),
    checkMealDinner: Boolean(checks.checkMealDinner),
    checkMealDrink: Boolean(checks.checkMealDrink),
    checkMealSnack: Boolean(checks.checkMealSnack),
    checkFullHalalKitchen: Boolean(checks.checkFullHalalKitchen),
    checkPartialKitchen: Boolean(checks.checkPartialKitchen),
    checkRestaurantRestroom: Boolean(checks.checkRestaurantRestroom),
    lodgingWithBreakfast: Boolean(checks.lodgingWithBreakfast),
    lodgingWithoutBreakfast: Boolean(checks.lodgingWithoutBreakfast),
    itemBreakfast: Boolean(checks.itemBreakfast),
    itemGuestRoom: Boolean(checks.itemGuestRoom),
    checkExperience: Boolean(checks.checkExperience),
    checkExperienceWithFood: Boolean(checks.checkExperienceWithFood),
    checkExperienceWithoutFood: Boolean(checks.checkExperienceWithoutFood),
    checkEnvironment: Boolean(checks.checkEnvironment),
    checkShop: Boolean(checks.checkShop),
    productFood: Boolean(checks.productFood),
    productNonFood: Boolean(checks.productNonFood),
    productCount1: Boolean(checks.productCount1),
    productCount2: Boolean(checks.productCount2),
    productCount3: Boolean(checks.productCount3),
    productCount4: Boolean(checks.productCount4),
    productCount5: Boolean(checks.productCount5),
    productCount6: Boolean(checks.productCount6),
    productCount7: Boolean(checks.productCount7),
  };
}
