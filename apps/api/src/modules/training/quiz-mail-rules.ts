import { TRAINING_GENERAL_CATEGORY_ID, TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY, resolveInvitePassCount } from "@mf/contracts";

export function isVerificationExamCategory(wizardCardId: string | null | undefined): boolean {
  const id = wizardCardId?.trim() ?? "";
  return Boolean(id) && id !== TRAINING_GENERAL_CATEGORY_ID;
}

export function normalizeQuestionCategory(wizardCardId: string | null | undefined): string {
  const id = wizardCardId?.trim() ?? "";
  return id || TRAINING_GENERAL_CATEGORY_ID;
}

/** 驗證考試只抽本案方案類別題；通識題不拿來補足題數。通識測驗只抽通識題。 */
export function questionMatchesExamBank(
  question: { wizardCardId?: string | null; track?: string | null; isActive?: boolean },
  exam: { wizardCardId: string; track: string },
): boolean {
  if (question.isActive === false) return false;
  const questionTrack = question.track || "BASIC";
  if (questionTrack !== exam.track && questionTrack !== "BASIC") return false;
  const questionCard = normalizeQuestionCategory(question.wizardCardId);
  if (isVerificationExamCategory(exam.wizardCardId)) return questionCard === exam.wizardCardId;
  return questionCard === TRAINING_GENERAL_CATEGORY_ID;
}

export function verificationBankInsufficientMessage(input: {
  categoryLabel: string;
  trackLabel: string;
  bankCount: number;
  drawCount: number;
}): string {
  return `「${input.categoryLabel}」${input.trackLabel}驗證考試題庫不足：目前 ${input.bankCount} 題，需要 ${input.drawCount} 題。驗證考試只抽本案方案類別題，不以通識題補足。`;
}

export function generalBankInsufficientMessage(input: {
  trackLabel: string;
  bankCount: number;
  drawCount: number;
}): string {
  return `通識類${input.trackLabel}題庫至少需要 ${input.drawCount} 題才能寄出測驗連結（目前 ${input.bankCount} 題）`;
}

export function uniqueWizardCards(ids: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const cards: string[] = [];
  for (const raw of ids) {
    const id = raw?.trim() ?? "";
    if (!isVerificationExamCategory(id) || seen.has(id)) continue;
    seen.add(id);
    cards.push(id);
  }
  return cards;
}

export function wizardCardFromPaidPlan(input: {
  snapshotWizardCardId?: string | null;
  planWizardCardId?: string | null;
}): string | null {
  const snap = input.snapshotWizardCardId?.trim() || "";
  if (isVerificationExamCategory(snap)) return snap;
  const plan = input.planWizardCardId?.trim() || "";
  if (isVerificationExamCategory(plan)) return plan;
  return null;
}

export type ApplicantExamBindResult =
  | { ok: true; wizardCardId: string }
  | { ok: false; message: string };

export type PaidExamCase = {
  paymentId: string;
  applicationId: string | null;
  wizardCardId: string;
  caseNo: string | null;
  applicationStatus?: string | null;
  contractStatus?: string | null;
};

export type ApplicantExamCaseBindResult =
  | { ok: true; examCase: PaidExamCase }
  | { ok: false; message: string };

/** 業者驗證考試必須綁到一筆已核帳案件，類別只認該案方案。 */
export function resolveApplicantExamCase(input: {
  paidCases: PaidExamCase[];
  clientPaymentId?: string | null;
  clientApplicationId?: string | null;
  clientWizardCardId?: string | null;
}): ApplicantExamCaseBindResult {
  const paidCases = input.paidCases.filter((item) => isVerificationExamCategory(item.wizardCardId));
  if (paidCases.length === 0) {
    return { ok: false, message: "找不到已核帳方案的驗證類別，無法寄送驗證考試" };
  }
  const paymentId = input.clientPaymentId?.trim() || "";
  const applicationId = input.clientApplicationId?.trim() || "";
  let examCase: PaidExamCase | undefined;
  if (paymentId) {
    examCase = paidCases.find((item) => item.paymentId === paymentId);
    if (!examCase) return { ok: false, message: "驗證考試須綁定本案已核帳方案，不能改綁其他案件" };
  } else if (applicationId) {
    examCase = paidCases.find((item) => item.applicationId === applicationId);
    if (!examCase) return { ok: false, message: "驗證考試須綁定本案已核帳方案，不能改綁其他案件" };
  } else if (paidCases.length === 1) {
    examCase = paidCases[0];
  } else {
    return { ok: false, message: "此帳號有多個已核帳案件，請依本案方案寄送驗證考試" };
  }
  if (!examCase) return { ok: false, message: "找不到已核帳方案的驗證類別，無法寄送驗證考試" };
  if (applicationId && examCase.applicationId && examCase.applicationId !== applicationId) {
    return { ok: false, message: "驗證考試須綁定本案已核帳方案，不能改綁其他案件" };
  }
  const clientCard = input.clientWizardCardId?.trim() || "";
  if (clientCard && clientCard !== examCase.wizardCardId) {
    return { ok: false, message: "驗證考試類別須依本案方案，不能自行更改" };
  }
  return { ok: true, examCase };
}

/** 未綁案件的歷史邀請不自動歸戶，也不計入任何案件名額。 */
export function leftoverUnboundInvitesCountTowardCase(_paidCases: PaidExamCase[], _examCase: PaidExamCase): boolean {
  return false;
}

/**
 * 業者線上驗證考試：類別只認已核帳方案／付款快照。
 * 客戶端若送出不同類別則拒絕；未送出時僅在剛好一個方案類別時帶入。
 */
export function resolveApplicantVerificationCard(input: {
  paidWizardCardIds: string[];
  clientWizardCardId?: string | null;
}): ApplicantExamBindResult {
  const paid = uniqueWizardCards(input.paidWizardCardIds);
  if (paid.length === 0) {
    return { ok: false, message: "找不到已核帳方案的驗證類別，無法寄送驗證考試" };
  }
  const client = input.clientWizardCardId?.trim() || "";
  if (client) {
    if (!paid.includes(client)) {
      return { ok: false, message: "驗證考試類別須依本案方案，不能自行更改" };
    }
    return { ok: true, wizardCardId: client };
  }
  if (paid.length === 1) return { ok: true, wizardCardId: paid[0]! };
  return { ok: false, message: "此帳號有多個已核帳方案，請依本案方案類別寄送驗證考試" };
}

export function policyExamCounts(policy: { courseQuizDrawCount: number; courseQuizPassCount: number }) {
  const drawCount = policy.courseQuizDrawCount;
  const passCount = Math.max(1, Math.min(drawCount, policy.courseQuizPassCount));
  return { drawCount, passCount };
}

export type QuizMailSendRules =
  | { ok: true; wizardCardId: string; drawCount: number; passCount: number }
  | { ok: false; message: string };

/**
 * 寄送測驗的最終類別／題數／及格門檻。
 * 業者驗證考試：忽略客戶端 drawCount、passCount；類別必須對上已核帳方案。
 * 管理端驗證考試：同樣只用 TrainingPolicy，不吃畫面自訂題數。
 * 管理端通識測驗：仍可用客戶端題數與及格門檻。
 */
export function resolveQuizMailSendRules(input: {
  actorKind: "applicant" | "admin";
  paidWizardCardIds?: string[];
  paidCases?: PaidExamCase[];
  clientWizardCardId?: string | null;
  clientPaymentId?: string | null;
  clientApplicationId?: string | null;
  clientDrawCount?: number | null;
  clientPassCount?: number | null;
  policy: { courseQuizDrawCount: number; courseQuizPassCount: number };
}): QuizMailSendRules {
  if (input.actorKind === "applicant") {
    if (input.paidCases) {
      const bound = resolveApplicantExamCase({
        paidCases: input.paidCases,
        clientPaymentId: input.clientPaymentId,
        clientApplicationId: input.clientApplicationId,
        clientWizardCardId: input.clientWizardCardId,
      });
      if (!bound.ok) return bound;
      return { ok: true, wizardCardId: bound.examCase.wizardCardId, ...policyExamCounts(input.policy) };
    }
    const bound = resolveApplicantVerificationCard({
      paidWizardCardIds: input.paidWizardCardIds ?? [],
      clientWizardCardId: input.clientWizardCardId,
    });
    if (!bound.ok) return bound;
    return { ok: true, wizardCardId: bound.wizardCardId, ...policyExamCounts(input.policy) };
  }
  const wizardCardId = input.clientWizardCardId?.trim() ?? "";
  if (!wizardCardId) return { ok: false, message: "請選擇驗證類別" };
  if (isVerificationExamCategory(wizardCardId)) {
    return { ok: true, wizardCardId, ...policyExamCounts(input.policy) };
  }
  const drawCount = input.clientDrawCount ?? input.policy.courseQuizDrawCount;
  const passCount = resolveInvitePassCount(
    drawCount,
    input.policy.courseQuizDrawCount,
    input.policy.courseQuizPassCount,
    input.clientPassCount,
  );
  return { ok: true, wizardCardId, drawCount, passCount };
}

export function applicantInviteQuotaError(input: {
  existing: number;
  incoming: number;
  categoryLabel?: string;
  trackLabel?: string;
}): string | null {
  const max = TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY;
  if (input.incoming > max) {
    return `每一驗證類別最多邀請 ${max} 人`;
  }
  if (input.existing + input.incoming > max) {
    const category = input.categoryLabel ? `「${input.categoryLabel}」` : "此類別";
    const track = input.trackLabel ?? "";
    return `${category}${track}測驗已邀請 ${input.existing} 人，本次再加 ${input.incoming} 人會超過上限 ${max}`;
  }
  return null;
}

export function applicantCaseInviteQuotaError(input: {
  existing: number;
  incoming: number;
  caseLabel?: string;
  trackLabel?: string;
}): string | null {
  const max = TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY;
  if (input.incoming > max) {
    return `每一案件最多邀請 ${max} 人`;
  }
  if (input.existing + input.incoming > max) {
    const label = input.caseLabel ? `案件 ${input.caseLabel}` : "本案";
    const track = input.trackLabel ?? "";
    return `${label}${track}測驗已邀請 ${input.existing} 人，本次再加 ${input.incoming} 人會超過上限 ${max}`;
  }
  return null;
}

/**
 * 測驗邀請是否視為學習完成。
 * 這是 Email 測驗結果，不是案件驗證證書 `certificateIssued`。
 */
export function quizInviteLearningCompleted(row: { passed?: boolean; certificateIssuedAt?: Date | string | null }): boolean {
  return Boolean(row.passed || row.certificateIssuedAt);
}
