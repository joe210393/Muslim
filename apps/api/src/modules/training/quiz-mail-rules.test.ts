import { describe, expect, it } from "vitest";
import { quizMailInviteSendSchema } from "@mf/contracts";
import {
  applicantInviteQuotaError,
  isVerificationExamCategory,
  policyExamCounts,
  questionMatchesExamBank,
  quizInviteLearningCompleted,
  leftoverUnboundInvitesCountTowardCase,
  resolveApplicantExamCase,
  resolveApplicantVerificationCard,
  resolveQuizMailSendRules,
  verificationBankInsufficientMessage,
  wizardCardFromPaidPlan,
} from "./quiz-mail-rules";

const policy = { courseQuizDrawCount: 10, courseQuizPassCount: 8 };

describe("驗證考試題庫綁定", () => {
  it("驗證考試只收本案類別題，通識題不能補足", () => {
    const exam = { wizardCardId: "kitchen", track: "BASIC" };
    expect(questionMatchesExamBank({ wizardCardId: "kitchen", track: "BASIC", isActive: true }, exam)).toBe(true);
    expect(questionMatchesExamBank({ wizardCardId: "general", track: "BASIC", isActive: true }, exam)).toBe(false);
    expect(questionMatchesExamBank({ wizardCardId: null, track: "BASIC", isActive: true }, exam)).toBe(false);
    expect(questionMatchesExamBank({ wizardCardId: "rest", track: "BASIC", isActive: true }, exam)).toBe(false);
  });

  it("旅行社只抽旅行社題，產品與場域各抽自己的題庫", () => {
    expect(questionMatchesExamBank(
      { wizardCardId: "travel", track: "BASIC", isActive: true },
      { wizardCardId: "travel", track: "BASIC" },
    )).toBe(true);
    expect(questionMatchesExamBank(
      { wizardCardId: "prod", track: "BASIC", isActive: true },
      { wizardCardId: "travel", track: "BASIC" },
    )).toBe(false);
    expect(questionMatchesExamBank(
      { wizardCardId: "hotel", track: "BASIC", isActive: true },
      { wizardCardId: "travel", track: "BASIC" },
    )).toBe(false);
    expect(questionMatchesExamBank(
      { wizardCardId: "general", track: "BASIC", isActive: true },
      { wizardCardId: "prod", track: "BASIC" },
    )).toBe(false);
    expect(questionMatchesExamBank(
      { wizardCardId: "prod", track: "BASIC", isActive: true },
      { wizardCardId: "prod", track: "BASIC" },
    )).toBe(true);
    expect(questionMatchesExamBank(
      { wizardCardId: "hotel", track: "BASIC", isActive: true },
      { wizardCardId: "hotel", track: "BASIC" },
    )).toBe(true);
    expect(questionMatchesExamBank(
      { wizardCardId: "kitchen", track: "BASIC", isActive: true },
      { wizardCardId: "hotel", track: "BASIC" },
    )).toBe(false);
  });

  it("通識測驗只抽通識題", () => {
    const exam = { wizardCardId: "general", track: "BASIC" };
    expect(questionMatchesExamBank({ wizardCardId: "general", track: "BASIC", isActive: true }, exam)).toBe(true);
    expect(questionMatchesExamBank({ wizardCardId: null, track: "BASIC", isActive: true }, exam)).toBe(true);
    expect(questionMatchesExamBank({ wizardCardId: "kitchen", track: "BASIC", isActive: true }, exam)).toBe(false);
  });

  it("題庫不足時回傳明確錯誤，不混通識題", () => {
    expect(verificationBankInsufficientMessage({
      categoryLabel: "Halal廚房",
      trackLabel: "基礎",
      bankCount: 2,
      drawCount: 5,
    })).toContain("不以通識題補足");
  });
});

describe("業者驗證考試規則", () => {
  it("付款快照優先於方案卡", () => {
    expect(wizardCardFromPaidPlan({ snapshotWizardCardId: "rest", planWizardCardId: "kitchen" })).toBe("rest");
    expect(wizardCardFromPaidPlan({ snapshotWizardCardId: null, planWizardCardId: "frest" })).toBe("frest");
  });

  it("拒絕業者自選非本案類別", () => {
    const rejected = resolveApplicantVerificationCard({
      paidWizardCardIds: ["kitchen"],
      clientWizardCardId: "hotel",
    });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.message).toContain("不能自行更改");
  });

  it("未送類別時帶入唯一已核帳方案", () => {
    expect(resolveApplicantVerificationCard({ paidWizardCardIds: ["shop"] })).toEqual({ ok: true, wizardCardId: "shop" });
  });

  it("驗證考試必須綁定案件，不能只選類別", () => {
    const hotel = { paymentId: "11111111-1111-4111-8111-111111111111", applicationId: "22222222-2222-4222-8222-222222222222", wizardCardId: "hotel", caseNo: "MF-2026-00002" };
    const travel = { paymentId: "33333333-3333-4333-8333-333333333333", applicationId: "44444444-4444-4444-8444-444444444444", wizardCardId: "travel", caseNo: "MF-2026-00003" };
    expect(resolveApplicantExamCase({ paidCases: [hotel, travel] }).ok).toBe(false);
    expect(resolveApplicantExamCase({ paidCases: [hotel, travel], clientPaymentId: hotel.paymentId })).toEqual({ ok: true, examCase: hotel });
    const swapped = resolveApplicantExamCase({ paidCases: [hotel, travel], clientPaymentId: hotel.paymentId, clientWizardCardId: "travel" });
    expect(swapped.ok).toBe(false);
    expect(leftoverUnboundInvitesCountTowardCase([hotel, travel], hotel)).toBe(false);
    const hotelRenewal = { ...hotel, paymentId: "55555555-5555-4555-8555-555555555555", caseNo: "MF-2026-00004" };
    expect(leftoverUnboundInvitesCountTowardCase([hotel, hotelRenewal, travel], hotel)).toBe(false);
  });

  it("多個已核帳方案時必須送出對應類別", () => {
    const missing = resolveApplicantVerificationCard({ paidWizardCardIds: ["travel", "prod"] });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.message).toContain("多個已核帳方案");
    expect(resolveApplicantVerificationCard({
      paidWizardCardIds: ["travel", "prod"],
      clientWizardCardId: "prod",
    })).toEqual({ ok: true, wizardCardId: "prod" });
    const wrong = resolveApplicantVerificationCard({
      paidWizardCardIds: ["travel", "prod"],
      clientWizardCardId: "hotel",
    });
    expect(wrong.ok).toBe(false);
  });

  it("抽題與及格一律用管理端政策", () => {
    expect(policyExamCounts({ courseQuizDrawCount: 8, courseQuizPassCount: 6 })).toEqual({ drawCount: 8, passCount: 6 });
    expect(isVerificationExamCategory("general")).toBe(false);
    expect(isVerificationExamCategory("kitchen")).toBe(true);
  });

  it("邀請契約允許省略業者自訂題數與類別", () => {
    const parsed = quizMailInviteSendSchema.parse({ emails: ["staff@example.test"] });
    expect(parsed.drawCount).toBeUndefined();
    expect(parsed.wizardCardId).toBeUndefined();
    expect(parsed.track).toBe("BASIC");
  });

  it("業者送來的 drawCount／passCount／wizardCardId 不能覆寫方案與政策", () => {
    const overridden = resolveQuizMailSendRules({
      actorKind: "applicant",
      paidWizardCardIds: ["travel"],
      clientWizardCardId: "travel",
      clientDrawCount: 1,
      clientPassCount: 1,
      policy,
    });
    expect(overridden).toEqual({ ok: true, wizardCardId: "travel", drawCount: 10, passCount: 8 });

    const swappedCategory = resolveQuizMailSendRules({
      actorKind: "applicant",
      paidWizardCardIds: ["travel"],
      clientWizardCardId: "prod",
      clientDrawCount: 3,
      clientPassCount: 2,
      policy,
    });
    expect(swappedCategory.ok).toBe(false);

    const omitted = resolveQuizMailSendRules({
      actorKind: "applicant",
      paidWizardCardIds: ["hotel"],
      clientDrawCount: 99,
      clientPassCount: 1,
      policy,
    });
    expect(omitted).toEqual({ ok: true, wizardCardId: "hotel", drawCount: 10, passCount: 8 });
  });

  it("管理端驗證考試也用 TrainingPolicy，通識測驗仍可自訂題數", () => {
    expect(resolveQuizMailSendRules({
      actorKind: "admin",
      clientWizardCardId: "travel",
      clientDrawCount: 1,
      clientPassCount: 1,
      policy,
    })).toEqual({ ok: true, wizardCardId: "travel", drawCount: 10, passCount: 8 });

    expect(resolveQuizMailSendRules({
      actorKind: "admin",
      clientWizardCardId: "general",
      clientDrawCount: 12,
      clientPassCount: 9,
      policy,
    })).toEqual({ ok: true, wizardCardId: "general", drawCount: 12, passCount: 9 });
  });

  it("業者每類最多邀請 5 人，第 6 人擋下", () => {
    expect(applicantInviteQuotaError({ existing: 0, incoming: 5 })).toBeNull();
    expect(applicantInviteQuotaError({ existing: 0, incoming: 6 })).toContain("最多邀請 5 人");
    expect(applicantInviteQuotaError({ existing: 4, incoming: 2, categoryLabel: "旅行業", trackLabel: "基礎" })).toContain("超過上限 5");
  });
});

describe("BUG-52 學習完成與案件證書分開", () => {
  it("測驗通過只代表 Email 測驗完成，不是案件 certificateIssued", () => {
    expect(quizInviteLearningCompleted({ passed: true, certificateIssuedAt: null })).toBe(true);
    expect(quizInviteLearningCompleted({ passed: false, certificateIssuedAt: "2026-12-01T00:00:00.000Z" })).toBe(true);
    expect(quizInviteLearningCompleted({ passed: false, certificateIssuedAt: null })).toBe(false);
  });
});
