import { z } from "zod";
import { taipeiDaysUntil } from "./certification";
import { CONTRACT_RENEWAL_WINDOW_DAYS, isCertificateRenewalDue } from "./official-contract";

/** 與 PlanWizardDetails 對齊的續約比對子集（避免循環依賴）。 */
type RenewalCompareDetails = {
  venue?: string;
  meals?: string[];
  size?: string;
  bf?: string;
  food?: string;
  products?: Array<{ zh: string; en: string }>;
  extras?: Record<string, string | string[]>;
  planSummaryLabel?: string;
};

/** 示意續約提醒階梯（到期前剩餘天數）。 */
export const RENEWAL_REMIND_LADDER_DAYS = [60, 30, 14, 7] as const;

export const renewalIntentStatusSchema = z.enum([
  "PENDING_REMIND",
  "WILL_RENEW",
  "DEFERRED",
  "DECLINED",
]);
export type RenewalIntentStatus = z.infer<typeof renewalIntentStatusSchema>;

export const renewalIntentStatusLabels: Record<RenewalIntentStatus, string> = {
  PENDING_REMIND: "待決定",
  WILL_RENEW: "要續約",
  DEFERRED: "暫不決定",
  DECLINED: "不續約",
};

export const renewalSurveyStatusSchema = z.enum(["NONE", "DRAFT", "SUBMITTED"]);
export type RenewalSurveyStatus = z.infer<typeof renewalSurveyStatusSchema>;

export const renewalSurveyStatusLabels: Record<RenewalSurveyStatus, string> = {
  NONE: "尚未填寫",
  DRAFT: "草稿",
  SUBMITTED: "已送出",
};

/** 舊案續約結果：尚未開始／進行中／已完成續約／未完成續約。 */
export const renewalOutcomeSchema = z.enum(["NONE", "IN_PROGRESS", "COMPLETED", "DECLINED"]);
export type RenewalOutcome = z.infer<typeof renewalOutcomeSchema>;

export function resolveRenewalOutcome(input: {
  intentStatus?: string | null;
  surveyStatus?: string | null;
  resultingPaymentId?: string | null;
  resultingApplicationId?: string | null;
  completedAt?: string | Date | null;
  successorApplicationId?: string | null;
  successorCertified?: boolean;
  contractStatus?: string | null;
}): RenewalOutcome {
  if (input.intentStatus === "DECLINED" || input.contractStatus === "NOT_RENEWED") return "DECLINED";
  if (input.completedAt || input.successorCertified || input.contractStatus === "RENEWED") return "COMPLETED";
  if (
    input.surveyStatus === "SUBMITTED"
    || input.resultingPaymentId
    || input.resultingApplicationId
    || input.successorApplicationId
  ) {
    return "IN_PROGRESS";
  }
  return "NONE";
}

export const RENEWAL_DECLINE_REASONS = [
  "歇業或停止營運",
  "暫停申請驗證",
  "評估後不需要",
  "其他",
] as const;

export const renewalDeclineReasonSchema = z.enum(RENEWAL_DECLINE_REASONS);
export type RenewalDeclineReason = z.infer<typeof renewalDeclineReasonSchema>;

export const RENEWAL_SURVEY_COUNTRIES = [
  "馬來西亞",
  "新加坡",
  "印尼",
  "中東",
  "汶萊",
  "中國",
  "台灣",
  "其他",
] as const;

export const RENEWAL_SURVEY_SERVICES = [
  "住宿",
  "早餐",
  "午餐",
  "晚餐",
  "點心飲品",
  "祈禱室",
  "商品",
  "體驗活動",
  "導覽",
  "其他",
] as const;

export const RENEWAL_SURVEY_SPEND = [
  "100以下",
  "101~500",
  "501~1,000",
  "1,001~2,000",
  "2,001以上",
] as const;

export const RENEWAL_SURVEY_STAY = [
  "兩小時以下",
  "半日",
  "一日",
  "兩天一夜",
] as const;

export const RENEWAL_SURVEY_TRAVEL = [
  "自由行",
  "跟團",
  "臺灣朋友接待",
] as const;

const headcountRowSchema = z.array(z.string().regex(/^\d*$/, "請填寫非負整數")).length(RENEWAL_SURVEY_COUNTRIES.length);

export const renewalSurveyAnswersSchema = z
  .object({
    prevYearHeadcounts: headcountRowSchema.default(() => RENEWAL_SURVEY_COUNTRIES.map(() => "")),
    currYearHeadcounts: headcountRowSchema.default(() => RENEWAL_SURVEY_COUNTRIES.map(() => "")),
    noPrevYear: z.boolean().default(false),
    services: z.array(z.enum(RENEWAL_SURVEY_SERVICES)).default([]),
    serviceOther: z.string().trim().max(200).default(""),
    spend: z.enum(RENEWAL_SURVEY_SPEND).or(z.literal("")).default(""),
    stay: z.enum(RENEWAL_SURVEY_STAY).or(z.literal("")).default(""),
    travelWays: z.array(z.enum(RENEWAL_SURVEY_TRAVEL)).default([]),
  })
  .superRefine((value, ctx) => {
    const miss = (row: string[]) => row.some((cell) => !/^\d+$/.test(String(cell ?? "").trim()));
    if ((!value.noPrevYear && miss(value.prevYearHeadcounts)) || miss(value.currYearHeadcounts)) {
      ctx.addIssue({ code: "custom", message: "每個國別都需填寫人數（沒有請填 0）", path: ["prevYearHeadcounts"] });
    }
    if (!value.services.length || (value.services.includes("其他") && !value.serviceOther.trim())) {
      ctx.addIssue({ code: "custom", message: "請至少選一項；選「其他」請補充說明", path: ["services"] });
    }
    if (!value.spend) ctx.addIssue({ code: "custom", message: "請選擇人均消費", path: ["spend"] });
    if (!value.stay) ctx.addIssue({ code: "custom", message: "請選擇人均停留", path: ["stay"] });
    if (!value.travelWays.length) ctx.addIssue({ code: "custom", message: "請至少選一項旅遊方式", path: ["travelWays"] });
  });

export type RenewalSurveyAnswers = z.infer<typeof renewalSurveyAnswersSchema>;

export function emptyRenewalSurveyAnswers(): RenewalSurveyAnswers {
  return {
    prevYearHeadcounts: RENEWAL_SURVEY_COUNTRIES.map(() => ""),
    currYearHeadcounts: RENEWAL_SURVEY_COUNTRIES.map(() => ""),
    noPrevYear: false,
    services: [],
    serviceOther: "",
    spend: "",
    stay: "",
    travelWays: [],
  };
}

/** 草稿可部分填寫；送出才用完整 schema。 */
export const renewalSurveyDraftSchema = z.object({
  prevYearHeadcounts: z.array(z.string().max(12)).max(RENEWAL_SURVEY_COUNTRIES.length).default(() => RENEWAL_SURVEY_COUNTRIES.map(() => "")),
  currYearHeadcounts: z.array(z.string().max(12)).max(RENEWAL_SURVEY_COUNTRIES.length).default(() => RENEWAL_SURVEY_COUNTRIES.map(() => "")),
  noPrevYear: z.boolean().default(false),
  services: z.array(z.string()).default([]),
  serviceOther: z.string().trim().max(200).default(""),
  spend: z.string().default(""),
  stay: z.string().default(""),
  travelWays: z.array(z.string()).default([]),
});

export const renewalPriorDetailsSchema = z.object({
  wizardCardId: z.string().optional().default(""),
  planSummaryLabel: z.string().optional().default(""),
  venue: z.string().optional().default(""),
  meals: z.array(z.string()).optional().default([]),
  size: z.string().optional().default(""),
  bf: z.string().optional().default(""),
  food: z.string().optional().default(""),
  products: z.array(z.object({ zh: z.string(), en: z.string() })).optional().default([]),
  extras: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional().default({}),
  organizationName: z.string().optional().default(""),
  organizationNameEn: z.string().optional().default(""),
  address: z.string().optional().default(""),
  addressEn: z.string().optional().default(""),
  contactPhone: z.string().optional().default(""),
  taxId: z.string().nullable().optional().default(null),
  contactName: z.string().optional().default(""),
  businessRegistrationName: z.string().nullable().optional().default(null),
  businessRegistrationAddress: z.string().nullable().optional().default(null),
  companyScale: z.string().optional().default(""),
  staff: z.record(z.string(), z.unknown()).optional(),
});

export type RenewalPriorDetails = z.infer<typeof renewalPriorDetailsSchema>;

export const renewalCaseItemSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  certificationId: z.string().uuid().nullable(),
  contractId: z.string().uuid().nullable(),
  priorPaymentId: z.string().uuid().nullable(),
  certificateNo: z.string(),
  certificateIssuedOn: z.string(),
  certificateValidUntil: z.string(),
  daysRemaining: z.number().int(),
  planSummaryLabel: z.string(),
  priorDetails: renewalPriorDetailsSchema,
  intentStatus: renewalIntentStatusSchema,
  declineReason: z.string().nullable(),
  nextRemindOn: z.string().nullable(),
  surveyStatus: renewalSurveyStatusSchema,
  surveyAnswers: renewalSurveyDraftSchema.nullable(),
  surveySubmittedAt: z.string().datetime().nullable(),
  resultingPaymentId: z.string().uuid().nullable(),
  resultingApplicationId: z.string().uuid().nullable(),
  completedAt: z.string().datetime().nullable(),
  /** 證書效期已調出提醒窗，但續約已開始，需承辦確認。 */
  needsStaffConfirm: z.boolean().optional().default(false),
  /** 找不到原證書對應付款關聯，不可自動帶入上期方案。 */
  needsManualConfirm: z.boolean().optional().default(false),
  version: z.number().int(),
  updatedAt: z.string().datetime(),
});

export type RenewalCaseItem = z.infer<typeof renewalCaseItemSchema>;

export const decideRenewalIntentSchema = z.object({
  decision: z.enum(["will_renew", "defer", "decline"]),
  declineReason: renewalDeclineReasonSchema.optional(),
  expectedVersion: z.number().int().positive(),
});

export type DecideRenewalIntentInput = z.infer<typeof decideRenewalIntentSchema>;

export const saveRenewalSurveySchema = z.object({
  answers: renewalSurveyDraftSchema,
  submit: z.boolean().default(false),
  expectedVersion: z.number().int().positive(),
});

export type SaveRenewalSurveyInput = z.infer<typeof saveRenewalSurveySchema>;

/** 依全域設定的折扣％計算續約報價：目錄價 × (100 − ％) / 100，四捨五入為整數元。％夾在 0–100。 */
export function applyRenewalDiscountAmount(catalogAmount: number, discountPercent: number): number {
  const amount = Math.max(0, Math.floor(Number(catalogAmount) || 0));
  const percent = Math.min(100, Math.max(0, Math.floor(Number(discountPercent) || 0)));
  return Math.round((amount * (100 - percent)) / 100);
}

/**
 * 工作總覽／側欄「續約提醒」待辦：只計尚需業者回應提醒者。
 * 已選「要續約」或已送出選方案、已不續約 → 不算提醒（後續走問卷／付款／申請徽章）。
 * 「暫不決定」僅在下次提醒日已到（或未排下次）才再掛。
 */
/** 已送出續約方案、已開後續案件、已完成或已不續約：續約提醒流程結束。問卷送出後仍須選方案，不算結束。 */
export function renewalCaseClosed(
  item: Pick<RenewalCaseItem, "intentStatus" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt">,
): boolean {
  if (item.completedAt || item.resultingApplicationId || item.resultingPaymentId) return true;
  if (item.intentStatus === "DECLINED") return true;
  return false;
}

/** 尚未決定或暫不決定，且剩餘天數已超出提醒窗。 */
export function renewalPendingOutsideWindow(
  item: Pick<RenewalCaseItem, "intentStatus" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt"> & { daysRemaining?: number },
  windowDays = CONTRACT_RENEWAL_WINDOW_DAYS,
): boolean {
  if (renewalCaseClosed(item)) return false;
  if (item.intentStatus !== "PENDING_REMIND" && item.intentStatus !== "DEFERRED") return false;
  return (item.daysRemaining ?? 0) > windowDays;
}

/** 業者目前可否決定意向、填問卷或建立續約付款。效期調出窗外時保留資料，但不能繼續操作。 */
export function renewalApplicantCanContinue(
  item: Pick<RenewalCaseItem, "intentStatus" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt"> & { daysRemaining?: number },
  windowDays = CONTRACT_RENEWAL_WINDOW_DAYS,
): boolean {
  if (renewalCaseClosed(item)) return false;
  if ((item.daysRemaining ?? 0) > windowDays) return false;
  return true;
}

/** 續約提醒頁仍要處理的案件：待決定、到期的暫不決定、要續約且尚未送出方案。 */
export function renewalCaseListedOnReminder(
  item: Pick<RenewalCaseItem, "intentStatus" | "nextRemindOn" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt"> & { daysRemaining?: number },
  today = new Date(),
  windowDays = CONTRACT_RENEWAL_WINDOW_DAYS,
): boolean {
  if (renewalPendingOutsideWindow(item, windowDays)) return false;
  if (renewalCaseClosed(item)) return false;
  if (item.intentStatus === "WILL_RENEW") return true;
  return renewalCaseNeedsReminder(item, today, windowDays);
}

export function renewalCaseNeedsReminder(
  item: Pick<RenewalCaseItem, "intentStatus" | "nextRemindOn" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt"> & { daysRemaining?: number },
  today = new Date(),
  windowDays = CONTRACT_RENEWAL_WINDOW_DAYS,
): boolean {
  if (renewalPendingOutsideWindow(item, windowDays)) return false;
  if (renewalCaseClosed(item)) return false;
  if (item.intentStatus === "DECLINED" || item.intentStatus === "WILL_RENEW") return false;
  if (item.intentStatus === "PENDING_REMIND") return true;
  if (item.intentStatus === "DEFERRED") {
    if (!item.nextRemindOn) return true;
    const todayKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(today);
    return item.nextRemindOn <= todayKey;
  }
  return false;
}

/** 合約／證書在效期窗內，且尚未開始／結束續約旅程時，才算「續約提醒」（業者／後台共用）。 */
export function contractNeedsRenewalReminder(
  contract: {
    id: string;
    status?: string | null;
    signedAt?: string | null;
    certificateValidUntil?: string | null;
    expiresOn?: string | null;
  },
  renewalCases: Array<Pick<RenewalCaseItem, "contractId" | "intentStatus" | "nextRemindOn" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt"> & { daysRemaining?: number }>,
  now = new Date(),
  reminderDays = CONTRACT_RENEWAL_WINDOW_DAYS,
): boolean {
  if (!isCertificateRenewalDue({
    status: contract.status,
    certificateValidUntil: contract.certificateValidUntil,
  }, now, reminderDays)) {
    return false;
  }
  const linked = renewalCases.filter((item) => item.contractId === contract.id);
  if (linked.some((item) => !renewalCaseNeedsReminder(item, now, reminderDays))) return false;
  return true;
}

export function daysUntilDateOnly(validUntil: string, now = new Date()): number {
  const days = taipeiDaysUntil(validUntil, now);
  return Number.isFinite(days) ? days : 0;
}

/**
 * 「暫不決定」後下次提醒日：取下一個仍在效期前的階梯日（效期 − 階梯天數）。
 * 若已過所有階梯，回 null（不再自動排）。
 */
export function nextRenewalRemindOn(validUntil: string, now = new Date()): string | null {
  const remaining = daysUntilDateOnly(validUntil, now);
  for (const days of RENEWAL_REMIND_LADDER_DAYS) {
    if (remaining > days) {
      const target = new Date(Date.parse(`${validUntil}T00:00:00+08:00`));
      target.setUTCDate(target.getUTCDate() - days);
      const y = target.toLocaleString("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" });
      return y;
    }
  }
  return null;
}

export type RenewalDiffLine = { label: string; detail: string; isPlanChange: boolean };

export function computeRenewalDiff(args: {
  priorCardId: string;
  priorDetails: RenewalCompareDetails;
  priorCardName?: string;
  nextCardId: string;
  nextDetails: RenewalCompareDetails;
  nextCardName?: string;
}): RenewalDiffLine[] {
  const lines: RenewalDiffLine[] = [];
  if (args.priorCardId && args.nextCardId && args.priorCardId !== args.nextCardId) {
    lines.push({
      label: "驗證類別",
      detail: `${args.priorCardName || args.priorCardId} → ${args.nextCardName || args.nextCardId}（屬方案異動）`,
      isPlanChange: true,
    });
    return lines;
  }
  const sameMeals =
    [...(args.priorDetails.meals || [])].sort().join("|") === [...(args.nextDetails.meals || [])].sort().join("|");
  if ((args.priorDetails.size || "") !== (args.nextDetails.size || "")) {
    lines.push({
      label: "座位數／規模",
      detail: `${args.priorDetails.size || "未選"} → ${args.nextDetails.size || "未選"}`,
      isPlanChange: true,
    });
  }
  if ((args.priorDetails.bf || "") !== (args.nextDetails.bf || "")) {
    lines.push({
      label: "含早餐",
      detail: `${args.priorDetails.bf || "未選"} → ${args.nextDetails.bf || "未選"}`,
      isPlanChange: true,
    });
  }
  if ((args.priorDetails.food || "") !== (args.nextDetails.food || "")) {
    lines.push({
      label: "含食用品",
      detail: `${args.priorDetails.food || "未選"} → ${args.nextDetails.food || "未選"}`,
      isPlanChange: true,
    });
  }
  if (!sameMeals) {
    lines.push({
      label: "餐點種類",
      detail: `${(args.priorDetails.meals || []).join("、") || "未選"} → ${(args.nextDetails.meals || []).join("、") || "未選"}`,
      isPlanChange: true,
    });
  }
  const productNames = (items: RenewalCompareDetails["products"]) =>
    JSON.stringify((items ?? []).map((item) => [item.zh?.trim() ?? "", item.en?.trim() ?? ""]).filter(([zh, en]) => zh || en));
  if (productNames(args.priorDetails.products) !== productNames(args.nextDetails.products)) {
    lines.push({ label: "產品項", detail: "產品名稱或項數已修改", isPlanChange: true });
  }
  const extrasKey = (extras: RenewalCompareDetails["extras"]) =>
    JSON.stringify(Object.entries(extras ?? {}).sort(([left], [right]) => left.localeCompare(right)));
  if (extrasKey(args.priorDetails.extras) !== extrasKey(args.nextDetails.extras)) {
    lines.push({ label: "其他驗證項目", detail: "已修改", isPlanChange: true });
  }
  if ((args.priorDetails.venue || "").trim() !== (args.nextDetails.venue || "").trim()) {
    lines.push({ label: "驗證場域名稱", detail: "已修改", isPlanChange: false });
  }
  return lines;
}

export function staffFingerprint(staff: Record<string, unknown> | null | undefined): string {
  if (!staff || typeof staff !== "object") return "";
  const keys = [
    "companyScale",
    "supervisorName",
    "supervisorTitle",
    "supervisorPhone",
    "supervisorEmail",
    "liaisonName",
    "liaisonTitle",
    "liaisonPhone",
    "liaisonEmail",
    "managerName",
    "managerPhone",
    "managerEmail",
    "chefName",
    "chefPhone",
    "chefEmail",
    "roomManagerName",
    "roomManagerPhone",
    "roomManagerEmail",
  ] as const;
  return keys.map((key) => String((staff as Record<string, unknown>)[key] ?? "").trim()).join("|");
}

export function orgFieldChanged(prior: string | null | undefined, next: string | null | undefined) {
  return String(prior ?? "").trim() !== String(next ?? "").trim();
}
