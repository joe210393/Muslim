import {
  caseInCertificateReview,
  caseInLearningQueue,
  caseReadyForOfficialExam,
  caseReadyForSecondReviewApproval,
  caseReadyForSecondReviewWork,
  contractAllowsIssuance,
  contractNeedsRenewalReminder,
  adminAccountingHoldsCurrentStage,
  paymentAwaitsReceipt,
  paymentPipelineUnlocked,
  paymentPipelineUnlockInput,
  paymentStaysInAccountingQueue,
  resolveApplicationCategoryCode,
  type ApplicationListItem,
  type PaymentItem,
  type RenewalCaseItem,
} from "@mf/contracts";
import type { ContractItem } from "../services/types";

type PlanRef = { id: string; categoryCode?: string | null; wizardCardId?: string | null };

function isVerificationPayment(payment: PaymentItem) {
  return (payment.kind ?? "VERIFICATION") === "VERIFICATION";
}

/** 一案一約：只認該筆付款綁定的合約。 */
export function pickContractForPayment(contracts: ContractItem[], paymentId: string) {
  return contracts.find((item) => item.paymentId === paymentId && item.status !== "VOID") ?? null;
}

export function paymentCategoryCode(
  payment: PaymentItem,
  planById?: Map<string, PlanRef>,
) {
  const plan = planById?.get(payment.planId);
  return resolveApplicationCategoryCode({
    categoryCode: payment.applicantSnapshot?.categoryCode ?? plan?.categoryCode,
    wizardCardId: payment.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId,
    verificationChecks: payment.applicantSnapshot?.verificationChecks,
  });
}

/**
 * 明確綁定時是否算有效申請（與 API 合約 applicationId 分支對齊：只排除退件）。
 */
export function isActiveLinkedApplication(app: Pick<ApplicationListItem, "status">) {
  return app.status !== "REJECTED";
}

/**
 * FIFO 配對池：續約 DRAFT 不佔驗證方案名額（送出後才算；與 API NOT renewal+DRAFT 對齊）。
 */
export function isFifoOccupyingApplication(
  app: Pick<ApplicationListItem, "status" | "sourceSystem">,
) {
  if (app.status === "REJECTED") return false;
  if (app.sourceSystem === "renewal" && app.status === "DRAFT") return false;
  return true;
}

/** 付款列／合約上的明確綁定（業者看不到 PREPARED 時靠 linkedApplicationId）。 */
export function resolvePaymentLinkedApplicationId(
  payment: Pick<PaymentItem, "id" | "linkedApplicationId">,
  contracts: ContractItem[],
) {
  return payment.linkedApplicationId
    ?? pickContractForPayment(contracts, payment.id)?.applicationId
    ?? null;
}

/**
 * 這筆付款目前對到的有效申請（明確綁定優先；否則同驗證類別 FIFO）。
 * 總覽 bundle 與 desk 佔用判斷共用，避免一邊有案、一邊算可申請。
 */
export function resolveApplicationForPayment(
  payment: PaymentItem,
  organizationId: string,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
  payments: PaymentItem[] = [],
  planById?: Map<string, PlanRef>,
): ApplicationListItem | null {
  const linkedAppId = resolvePaymentLinkedApplicationId(payment, contracts);
  if (linkedAppId) {
    const linked = apps.find((item) => item.id === linkedAppId) ?? null;
    return linked && isActiveLinkedApplication(linked) ? linked : null;
  }

  const categoryCode = paymentCategoryCode(payment, planById);
  if (!categoryCode) return null;

  const orgApps = apps
    .filter((item) =>
      item.organizationId === organizationId
      && item.categoryCode === categoryCode
      && isFifoOccupyingApplication(item),
    )
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!orgApps.length) return null;

  const claimedAppIds = new Set<string>();
  for (const row of contracts) {
    if (row.organizationId !== organizationId || row.status === "VOID" || !row.applicationId) continue;
    if (orgApps.some((app) => app.id === row.applicationId)) claimedAppIds.add(row.applicationId);
  }
  for (const row of payments) {
    if (row.organizationId !== organizationId || !row.linkedApplicationId) continue;
    if (orgApps.some((app) => app.id === row.linkedApplicationId)) claimedAppIds.add(row.linkedApplicationId);
  }
  const freeApps = orgApps.filter((app) => !claimedAppIds.has(app.id));

  const unpaidSlots = payments
    .filter((item) => {
      if (item.organizationId !== organizationId || item.status !== "PAID" || !isVerificationPayment(item)) return false;
      if (paymentCategoryCode(item, planById) !== categoryCode) return false;
      return !resolveApplicationForPaymentLinkedOnly(item, contracts, apps);
    })
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const index = unpaidSlots.findIndex((item) => item.id === payment.id);
  if (index < 0 || index >= freeApps.length) return null;
  return freeApps[index] ?? null;
}

function resolveApplicationForPaymentLinkedOnly(
  payment: Pick<PaymentItem, "id" | "linkedApplicationId">,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
) {
  const linkedAppId = resolvePaymentLinkedApplicationId(payment, contracts);
  if (!linkedAppId) return null;
  const linked = apps.find((item) => item.id === linkedAppId) ?? null;
  return linked && isActiveLinkedApplication(linked) ? linked : null;
}

/**
 * 判斷這筆付款是否已有「有效」申請。
 * 合約／付款已綁 applicationId 時看是否佔名額；
 * 未綁時：同驗證類別的已核帳付款與自由申請依建立時間配對。
 */
export function paymentHasActiveApplication(
  paymentId: string,
  organizationId: string,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
  payments: PaymentItem[] = [],
  planById?: Map<string, PlanRef>,
) {
  const payment = payments.find((item) => item.id === paymentId) ?? null;
  if (!payment) {
    // 無付款列時仍看合約綁定（舊呼叫相容）
    const linkedAppId = pickContractForPayment(contracts, paymentId)?.applicationId ?? null;
    if (!linkedAppId) return false;
    return apps.some((item) => item.id === linkedAppId && isActiveLinkedApplication(item));
  }
  return Boolean(
    resolveApplicationForPayment(payment, organizationId, contracts, apps, payments, planById),
  );
}

/** 單案案件表要能打開已退件原案；有效申請判斷仍排除 REJECTED。 */
export function resolveBoundApplicationForPayment(
  payment: PaymentItem,
  organizationId: string,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
  payments: PaymentItem[] = [],
  planById?: Map<string, PlanRef>,
): ApplicationListItem | null {
  const linkedAppId = resolvePaymentLinkedApplicationId(payment, contracts);
  if (linkedAppId) {
    return apps.find((item) => item.id === linkedAppId) ?? null;
  }
  return resolveApplicationForPayment(payment, organizationId, contracts, apps, payments, planById);
}

/** 付款已綁退件申請：同一案號只留未成立列，不另開未申請。 */
export function paymentBoundToRejectedApplication(
  payment: PaymentItem,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
) {
  const linkedAppId = resolvePaymentLinkedApplicationId(payment, contracts);
  if (!linkedAppId) return false;
  return apps.some((item) => item.id === linkedAppId && item.status === "REJECTED");
}

export function paymentHeldByAdminAccounting(
  payment: PaymentItem,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
  payments: PaymentItem[] = [],
) {
  const contract = pickContractForPayment(contracts, payment.id);
  const app = resolveApplicationForPayment(payment, payment.organizationId, contracts, apps, payments);
  return adminAccountingHoldsCurrentStage({
    paymentStatus: payment.status,
    contractStatus: contract?.status ?? payment.contractStatus ?? null,
    noticeStatus: payment.noticeStatus ?? null,
    noticeRequired: payment.noticeRequired === true,
    applicationStatus: app?.status ?? null,
  });
}

/** 付款是否已有承辦確認的合約內容（PREPARED）。 */
export function paymentHasPreparedContract(
  paymentId: string,
  contracts: ContractItem[],
  payment?: Pick<PaymentItem, "contractPrepared"> | null,
) {
  if (payment?.contractPrepared) return true;
  return contracts.some((item) => item.paymentId === paymentId && item.status === "PREPARED");
}

/** 這筆付款已有未收回合約（含 PREPARED／已發出／已簽約）。確認合約列表與側欄數字共用。 */
export function paymentHasOpenContract(
  paymentId: string,
  contracts: ContractItem[],
  payment?: Pick<PaymentItem, "contractPrepared"> | null,
) {
  if (paymentHasPreparedContract(paymentId, contracts, payment)) return true;
  return contracts.some((item) => item.paymentId === paymentId && item.status !== "VOID");
}

/** 已核帳＋已確認合約、尚無有效申請 → 可建立新草稿。 */
export function pipelineReadyPayments(input: {
  payments: PaymentItem[];
  contracts: ContractItem[];
  apps: ApplicationListItem[];
  plans?: Array<PlanRef>;
}) {
  const planById = new Map((input.plans ?? []).map((plan) => [plan.id, plan]));
  return input.payments.filter((item) => {
    if (item.status !== "PAID" || !isVerificationPayment(item)) return false;
    const contract = pickContractForPayment(input.contracts, item.id);
    const unlocked = item.pipelineUnlocked === true || paymentPipelineUnlocked(
      paymentPipelineUnlockInput(item, contract?.status ?? item.contractStatus ?? null, null),
    );
    if (!unlocked) return false;
    return !paymentHasActiveApplication(item.id, item.organizationId, input.contracts, input.apps, input.payments, planById);
  });
}

/** 業者草稿是否已過本案第三步通知。續約草稿不走這道門。 */
export function portalDraftPipelineOpen(
  app: Pick<ApplicationListItem, "id" | "applicationNo" | "status" | "sourceSystem">,
  payments: PaymentItem[],
  contracts: ContractItem[],
) {
  if (app.sourceSystem === "renewal") return true;
  const payment = payments.find((row) => row.linkedApplicationId === app.id)
    ?? payments.find((row) => pickContractForPayment(contracts, row.id)?.applicationId === app.id)
    ?? payments.find((row) => Boolean(row.caseNo) && row.caseNo === app.applicationNo)
    ?? null;
  if (!payment) return true;
  const contract = pickContractForPayment(contracts, payment.id);
  return payment.pipelineUnlocked === true || paymentPipelineUnlocked(
    paymentPipelineUnlockInput(payment, contract?.status ?? payment.contractStatus ?? null, app.status),
  );
}

/** 建立草稿頁可選類別：只列「尚可新申請」的已付款方案類別（一卡一碼，含 Halal廚房／Halal餐廳）。 */
export function eligibleCategoryCodesForNewApplication(input: {
  payments: PaymentItem[];
  contracts: ContractItem[];
  apps: ApplicationListItem[];
  plans?: Array<PlanRef>;
}) {
  const planById = new Map((input.plans ?? []).map((plan) => [plan.id, plan]));
  return [...new Set(
    pipelineReadyPayments(input)
      .map((item) => paymentCategoryCode(item, planById))
      .filter((code): code is string => Boolean(code)),
  )];
}

export function appContractStatus(
  app: Pick<ApplicationListItem, "id" | "contractStatus">,
  contracts: ContractItem[] = [],
) {
  if (app.contractStatus) return app.contractStatus;
  return contracts.find((item) => item.applicationId === app.id && item.status !== "VOID")?.status ?? null;
}

export function appReadyForSecondReviewWork(app: ApplicationListItem, contracts: ContractItem[] = []) {
  return caseReadyForSecondReviewWork({
    applicationStatus: app.status,
    contractStatus: appContractStatus(app, contracts),
  });
}

export function appReadyForSecondReviewApproval(app: ApplicationListItem, contracts: ContractItem[] = []) {
  return caseReadyForSecondReviewApproval({
    applicationStatus: app.status,
    contractStatus: appContractStatus(app, contracts),
  });
}

export function appReadyForOfficialExam(app: ApplicationListItem, contracts: ContractItem[] = []) {
  return caseReadyForOfficialExam({
    applicationStatus: app.status,
    contractStatus: appContractStatus(app, contracts),
  });
}

export function appContractSigned(app: ApplicationListItem, contracts: ContractItem[] = []) {
  return contractAllowsIssuance(appContractStatus(app, contracts));
}

export function appInLearningQueue(app: ApplicationListItem) {
  return caseInLearningQueue({
    applicationStatus: app.status,
    certified: Boolean(app.certificateNo) || app.certificateIssued === true,
    learningComplete: app.learningComplete,
    learningReportedAt: app.learningReportedAt,
  });
}

export function appInCertificateReview(app: ApplicationListItem) {
  return caseInCertificateReview({
    applicationStatus: app.status,
    certified: Boolean(app.certificateNo) || app.certificateIssued === true,
    learningReportedAt: app.learningReportedAt,
    learningComplete: app.learningComplete,
  });
}

/** 與案件表同一套計數，側欄／工作總覽共用。 */
export function deskFocusCounts(input: {
  apps: ApplicationListItem[];
  payments: PaymentItem[];
  contracts: ContractItem[];
  reminderDays: number;
  /** 續約旅程狀態；已開始／結束者不計入續約提醒。 */
  renewalCases?: Array<Pick<RenewalCaseItem, "contractId" | "intentStatus" | "nextRemindOn" | "surveyStatus" | "resultingPaymentId" | "resultingApplicationId" | "completedAt"> & { daysRemaining?: number }>;
  /** 業者端：基礎課是否已通過；載入中為 null（勿當 false） */
  basicPassed?: boolean | null;
  requireBasic?: boolean;
  plans?: Array<PlanRef>;
  /** 管理端目前階段在付款三步未結時不把後續待辦算進側欄。 */
  area?: "portal" | "admin";
}) {
  const {
    apps,
    payments,
    contracts,
    reminderDays,
    renewalCases = [],
    basicPassed = null,
    requireBasic = true,
    plans,
    area = "portal",
  } = input;
  const planById = new Map((plans ?? []).map((plan) => [plan.id, plan]));
  const verification = payments.filter(isVerificationPayment);
  const now = new Date();
  const openPaymentCount = verification.filter((item) => item.status === "QUOTED" || paymentAwaitsReceipt(item.status) || item.status === "PAID_PENDING").length;
  const paidReadyCount = verification.filter((item) => {
    if (item.status !== "PAID") return false;
    if (paymentBoundToRejectedApplication(item, contracts, apps)) return false;
    return !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps, payments, planById);
  }).length;

  const readyPipeline = pipelineReadyPayments({ payments: verification, contracts, apps, plans })
    .filter((item) => area !== "admin" || !paymentHeldByAdminAccounting(item, contracts, apps, payments));
  const awaitingContractConfirm = verification.filter((item) => {
    if (item.status !== "PAID") return false;
    // 與「確認合約內容」列表同一條件：已核帳且尚未有有效合約。
    // 不可依賴目前帳號看得到的申請列；複審承辦看不到草稿時，已簽約付款會被誤算成待確認。
    return !paymentHasOpenContract(item.id, contracts, item);
  }).length;
  // 驗證須知不再擋申請；未學習改計查核通過後的案件。
  void basicPassed;
  void requireBasic;
  const draftApps = apps.filter((item) => {
    if (item.status !== "DRAFT") return false;
    return portalDraftPipelineOpen(item, payments, contracts);
  }).length;

  return {
    all: apps.length + openPaymentCount + paidReadyCount,
    quoted: verification.filter((item) => item.status === "QUOTED").length,
    unpaid: verification.filter((item) => paymentAwaitsReceipt(item.status)).length,
    paymentReview: verification.filter((item) => paymentStaysInAccountingQueue({
      paymentStatus: item.status,
      contractStatus: pickContractForPayment(contracts, item.id)?.status ?? item.contractStatus ?? null,
      noticeStatus: item.noticeStatus ?? null,
      noticeRequired: item.noticeRequired === true,
    })).length,
    unsigned: contracts.filter((item) => {
      if (item.status !== "ISSUED") return false;
      const payment = item.paymentId ? verification.find((row) => row.id === item.paymentId) : undefined;
      if (area === "admin") {
        if (!item.paymentId || !payment) return true;
        return !paymentHeldByAdminAccounting(payment, contracts, apps, payments);
      }
      if (!payment) return true;
      if (paymentHeldByAdminAccounting(payment, contracts, apps, payments)) return false;
      const app = apps.find((row) => row.id === item.applicationId) ?? null;
      return payment.pipelineUnlocked === true || paymentPipelineUnlocked(
        paymentPipelineUnlockInput(payment, item.status, app?.status ?? null),
      );
    }).length,
    pendingSeal: contracts.filter((item) => item.status === "PENDING_SEAL").length,
    /** 舊待確認效期計數。新流程不再使用。 */
    contractTermConfirm: 0,
    /** 已核帳、尚未確認合約內容 */
    contractConfirm: awaitingContractConfirm,
    renewal: contracts.filter((item) => contractNeedsRenewalReminder(item, renewalCases, now, reminderDays)).length,
    // 業者「未申請」含已通知草稿與已核帳尚無有效申請；通知成功前不計入。
    draft: (area === "admin"
      ? apps.filter((item) => {
        if (item.status !== "DRAFT") return false;
        const payment = payments.find((row) => row.linkedApplicationId === item.id)
          ?? payments.find((row) => {
            const contract = pickContractForPayment(contracts, row.id);
            return contract?.applicationId === item.id;
          });
        if (!payment) return true;
        return !paymentHeldByAdminAccounting(payment, contracts, apps, payments);
      }).length
      : draftApps) + readyPipeline.length,
    submitted: apps.filter((item) => item.status === "SUBMITTED" || item.status === "INITIAL_REVIEW").length,
    /** 業者未補件只計真正待業者補正的案件。 */
    supplement: apps.filter((item) => item.status === "NEED_SUPPLEMENT").length,
    /** 管理端未核補件只計業者已重送、待承辦核對的案件。 */
    staffSupplement: apps.filter((item) => item.status === "SUPPLEMENT_REVIEW").length,
    /** 未複審：初審通過、現場查核尚未正式送出。未簽約不排除。 */
    secondReview: apps.filter((item) => appReadyForSecondReviewWork(item, contracts)).length,
    /** 未核複審：現場複審中與待核定都算。未簽約不排除。 */
    secondReviewApproval: apps.filter((item) => appReadyForSecondReviewWork(item, contracts) || appReadyForSecondReviewApproval(item, contracts)).length,
    /** 業者「未複審」：初審通過後到核定前。未簽約不排除。 */
    portalSecondReview: apps.filter((item) => item.status === "SECOND_REVIEW" || item.status === "FINAL_REVIEW").length,
    /** 查核結果：核定通過後才公布。 */
    reviewResult: apps.filter((item) => item.status === "APPROVED").length,
    certificateReview: apps.filter((item) => appInCertificateReview(item)).length,
    certified: apps.filter((item) => Boolean(item.certificateNo) || item.certificateIssued === true).length,
    voided: verification.filter((item) => item.status === "VOID").length + apps.filter((item) => item.status === "REJECTED").length,
    learning: apps.filter((item) => appInLearningQueue(item)).length,
  };
}
