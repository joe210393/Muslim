import type { PaymentStatusValue } from "../schemas/payments";
import { isValidDateOnly } from "./certification";

export function taipeiMonthRange(now = new Date()) {
  const label = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit" }).format(now);
  const [year, month] = label.split("-").map(Number);
  const start = new Date(Date.UTC(year!, month! - 1, 1, -8, 0, 0));
  const end = new Date(Date.UTC(year!, month!, 1, -8, 0, 0));
  return { label, start, end };
}

export function taipeiMonthTitle(now = new Date()) {
  const [year, month] = taipeiMonthRange(now).label.split("-");
  return `${year}年${Number(month)}月`;
}

export function formatTwd(amount: number) {
  return `NT$ ${amount.toLocaleString("zh-Hant-TW")}`;
}

/** 業者端不顯示目錄價；說明文字中的價格行一併拿掉。 */
export function redactCatalogPriceText(description: string) {
  return description
    .split(/\r?\n/)
    .filter((line) => !/價格（未稅）|NT\$\s*[\d,]+/.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isInTaipeiMonth(iso: string, now = new Date()) {
  const { start, end } = taipeiMonthRange(now);
  const time = new Date(iso).getTime();
  return time >= start.getTime() && time < end.getTime();
}

/** 核帳完成（PAID）後才開通教育訓練與合約申請書。 */
export function isServiceUnlocked(statuses: Array<PaymentStatusValue | string>) {
  return statuses.some((status) => status === "PAID");
}

const ISSUED_LIKE_CONTRACT_STATUSES = new Set([
  "ISSUED",
  "PENDING_SEAL",
  "SIGNED",
  "RENEWED",
  "NOT_RENEWED",
]);

/** 空白約已發出或之後的合約狀態；PREPARED 仍是內部草稿。 */
export function contractOpensApplicantPipeline(status: string | null | undefined) {
  return Boolean(status && ISSUED_LIKE_CONTRACT_STATUSES.has(status));
}

const APPLICANT_PROGRESSED_CONTRACT_STATUSES = new Set([
  "PENDING_SEAL",
  "SIGNED",
  "RENEWED",
  "NOT_RENEWED",
]);

/** 本機 Mailpit 成功寄出記 MOCKED；正式 SMTP 成功記 SENT。兩者都算通知發送成功。 */
export function noticeSendSucceeded(status: string | null | undefined) {
  return status === "SENT" || status === "MOCKED";
}

/** 核帳完成且本案合約已確認發出。發送通知前用這個，不用業者端開通。 */
export function paymentAccountingReadyToNotify(input: {
  paymentStatus?: string | null;
  contractStatus?: string | null;
}) {
  return input.paymentStatus === "PAID" && contractOpensApplicantPipeline(input.contractStatus);
}

/**
 * 04 未申請、06 未簽約、本案驗證須知同步開啟：核帳完成、合約已確認，且第三步通知發送成功。
 * 已送件、已用印或合約已進入用印後的案件維持開通，不因殘留通知收回。
 * 沒有走 03 通知步驟的歷史 ISSUED 案維持開通。
 */
export function paymentPipelineUnlocked(input: {
  paymentStatus?: string | null;
  contractStatus?: string | null;
  noticeStatus?: string | null;
  noticeRequired?: boolean | null;
  applicationStatus?: string | null;
}) {
  if (input.paymentStatus !== "PAID") return false;
  if (!contractOpensApplicantPipeline(input.contractStatus)) return false;
  if (input.contractStatus && APPLICANT_PROGRESSED_CONTRACT_STATUSES.has(input.contractStatus)) return true;
  if (input.applicationStatus && input.applicationStatus !== "DRAFT") return true;
  if (noticeSendSucceeded(input.noticeStatus)) return true;
  if (input.noticeRequired !== true && input.noticeStatus !== "PENDING" && input.noticeStatus !== "FAILED") {
    return true;
  }
  return false;
}

export function paymentPipelineUnlockInput(
  payment: {
    status?: string | null;
    contractStatus?: string | null;
    noticeStatus?: string | null;
    noticeRequired?: boolean | null;
  } | null | undefined,
  contractStatus?: string | null,
  applicationStatus?: string | null,
) {
  return {
    paymentStatus: payment?.status ?? null,
    contractStatus: contractStatus ?? payment?.contractStatus ?? null,
    noticeStatus: payment?.noticeStatus ?? null,
    noticeRequired: payment?.noticeRequired === true,
    applicationStatus: applicationStatus ?? null,
  };
}

function noticeStillOpen(status: string | null | undefined) {
  return status !== "SENT" && status !== "MOCKED";
}

/**
 * 03 未核付款：待核帳、已核帳但合約尚未確認發出，
 * 或本案已走 03 確認合約但通知尚未寄出。
 * 歷史已發出、沒有走 03 通知步驟的合約不因缺通知工作而回流。
 */
export function paymentStaysInAccountingQueue(input: {
  paymentStatus?: string | null;
  contractStatus?: string | null;
  noticeStatus?: string | null;
  noticeRequired?: boolean | null;
}) {
  if (input.paymentStatus === "PAID_PENDING") return true;
  if (input.paymentStatus !== "PAID") return false;
  if (!contractOpensApplicantPipeline(input.contractStatus)) return true;
  if (input.noticeStatus === "PENDING" || input.noticeStatus === "FAILED") return true;
  return input.noticeRequired === true && noticeStillOpen(input.noticeStatus);
}

/** 未核付款清單操作：依實際下一步，不把已核帳案一律寫成核帳。 */
export function accountingQueueActionLabel(input: {
  paymentStatus?: string | null;
  contractStatus?: string | null;
  noticeStatus?: string | null;
  noticeRequired?: boolean | null;
}) {
  if (input.paymentStatus === "PAID_PENDING") return "核帳";
  if (input.paymentStatus === "PAID" && !contractOpensApplicantPipeline(input.contractStatus)) return "確認合約";
  if (paymentStaysInAccountingQueue(input)) return "發送通知";
  return "核帳";
}

/**
 * 管理端目前階段：付款三步未結且案件尚未進到送件／用印之後時，只顯示未核付款。
 * 已送件、已退件或合約已上傳／核定的歷史案，不因殘留通知倒退目前階段。
 * 業者 04／06／驗證須知開通看 paymentPipelineUnlocked，以第三步通知發送成功為門檻。
 */
export function adminAccountingHoldsCurrentStage(input: {
  paymentStatus?: string | null;
  contractStatus?: string | null;
  noticeStatus?: string | null;
  noticeRequired?: boolean | null;
  applicationStatus?: string | null;
}) {
  if (!paymentStaysInAccountingQueue(input)) return false;
  const status = input.applicationStatus ?? null;
  if (status && status !== "DRAFT") return false;
  const contractStatus = input.contractStatus ?? null;
  if (
    contractStatus === "PENDING_SEAL"
    || contractStatus === "SIGNED"
    || contractStatus === "RENEWED"
    || contractStatus === "NOT_RENEWED"
  ) {
    return false;
  }
  return true;
}

export function accountingQueueFields(payment: {
  status?: string | null;
  contractStatus?: string | null;
  noticeStatus?: string | null;
  noticeRequired?: boolean | null;
}, contractStatus?: string | null) {
  return {
    paymentStatus: payment.status,
    contractStatus: contractStatus ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
  };
}

export function paymentNoticeDedupeKey(paymentId: string) {
  return `payment-accounting-notice:${paymentId}`;
}

export function planIsVisibleToUser(visibleUserIds: string[], userId: string) {
  if (visibleUserIds.length === 0) return true;
  return visibleUserIds.includes(userId);
}

/** 案件表「付款」欄：尚未發單顯示 —；發單後才是未付款／已付款／未成立。後台工作流另見 desk 名稱。 */
export const paymentStatusLabels: Record<PaymentStatusValue, { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  QUOTED: { label: "—", tone: "neutral" },
  PENDING: { label: "未付款", tone: "info" },
  RECEIPT_RETURNED: { label: "未付款", tone: "warning" },
  PAID_PENDING: { label: "已付款", tone: "warning" },
  PAID: { label: "已付款", tone: "success" },
  VOID: { label: "未成立", tone: "danger" },
};

/** 退回單據後，至少再給這麼多天補傳。正式天數待業主確認。 */
export const RECEIPT_REUPLOAD_DAYS = 7;

/** 業者仍可上傳繳費單據的狀態。 */
export function paymentAwaitsReceipt(status: PaymentStatusValue | string) {
  return status === "PENDING" || status === "RECEIPT_RETURNED";
}

/** 後台付款工作台分頁名稱（與案件表付款欄不同）。 */
export const paymentDeskTabLabels: Record<"QUOTED" | "PENDING" | "PAID_PENDING" | "VOID", string> = {
  QUOTED: "未核案件",
  PENDING: "未付款",
  PAID_PENDING: "未核付款",
  VOID: "未成立",
};

export const paymentDecisionLabels = {
  APPROVE_QUOTE: "核准並產生匯款單",
  REJECT_QUOTE: "不核准（未成立）",
  RETURN_RECEIPT: "退回單據重傳",
  VOID: "改為未成立",
} as const;

/** 未付款或待補繳費證明且已過繳費期限。期限以整天計，到期日當天 23:59（台北）前仍可上傳。 */
export function isPaymentOverdue(status: PaymentStatusValue | string, dueAt: string | Date | null | undefined, now = new Date()) {
  if (!paymentAwaitsReceipt(status) || !dueAt) return false;
  return new Date(dueAt).getTime() < now.getTime();
}

/** 退回單據時：原期限若仍晚於補件期限則保留，否則展到退回日起第 N 天 23:59:59。 */
export function receiptReturnDueAt(currentDueAt: string | Date | null | undefined, now = new Date(), days = RECEIPT_REUPLOAD_DAYS) {
  const extra = paymentDueAt(days, now);
  if (!currentDueAt) return extra;
  const current = currentDueAt instanceof Date ? currentDueAt : new Date(currentDueAt);
  return current.getTime() > extra.getTime() ? current : extra;
}

/** 展延必須晚於目前截止日，且不可早於今天（台北日曆）。 */
export function isLaterPaymentDueOn(dueOn: string, currentDueAt: string | Date | null | undefined, today: string) {
  if (!isValidDateOnly(dueOn) || dueOn < today) return false;
  const currentOn = paymentDueOnLabel(currentDueAt);
  return !currentOn || dueOn > currentOn;
}

/** 展延日期輸入的最早可選日。 */
export function minExtendPaymentDueOn(currentDueAt: string | Date | null | undefined, today: string) {
  const currentOn = paymentDueOnLabel(currentDueAt);
  if (!currentOn) return today;
  const [year, month, day] = currentOn.split("-").map(Number);
  const next = new Date(Date.UTC(year!, month! - 1, day! + 1));
  const nextOn = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
  return nextOn > today ? nextOn : today;
}

/** 核准當下起算 dueDays 天，截止於台北時間當天 23:59:59。 */
export function paymentDueAt(dueDays: number, from = new Date()) {
  const label = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(from);
  const [year, month, day] = label.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + dueDays, 15, 59, 59));
}

/** 指定台北日曆日為繳費截止日（該日 23:59:59 台北＝UTC 15:59:59）。dateOnly 須為 YYYY-MM-DD。 */
export function paymentDueAtOnDate(dateOnly: string): Date {
  const [year, month, day] = dateOnly.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, 15, 59, 59));
}

/** 從 dueAt ISO 取出台北日曆 YYYY-MM-DD，供展延期日輸入預填。 */
export function paymentDueOnLabel(dueAt: string | Date | null | undefined): string {
  if (!dueAt) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(dueAt));
}

export function remittanceSlipNo(from = new Date(), suffix = Math.random().toString(36).slice(2, 8)) {
  const label = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(from).replaceAll("-", "");
  return `MF${label}${suffix.toUpperCase().padEnd(6, "0").slice(0, 6)}`;
}
