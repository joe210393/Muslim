import { describe, expect, it } from "vitest";
import {
  caseDualLineAnomaly,
  caseInCertificateReview,
  caseInLearningQueue,
  caseReadyForOfficialExam,
  siteResultPublishedToApplicant,
  caseReadyForSecondReviewApproval,
  caseReadyForSecondReviewWork,
  contractAllowsIssuance,
  officialExamBlockReason,
} from "./dual-line";

describe("owner flowchart gates", () => {
  it("unsigned contracts still allow issuance checks separately", () => {
    expect(contractAllowsIssuance("SIGNED")).toBe(true);
    expect(contractAllowsIssuance("RENEWED")).toBe(true);
    expect(contractAllowsIssuance("ISSUED")).toBe(false);
    expect(contractAllowsIssuance("PENDING_SEAL")).toBe(false);
    expect(contractAllowsIssuance(null)).toBe(false);
  });

  it("second review work and approval stay separate and ignore contract", () => {
    expect(caseReadyForSecondReviewWork({ applicationStatus: "SECOND_REVIEW", contractStatus: "SIGNED" })).toBe(true);
    expect(caseReadyForSecondReviewWork({ applicationStatus: "SECOND_REVIEW", contractStatus: "ISSUED" })).toBe(true);
    expect(caseReadyForSecondReviewApproval({ applicationStatus: "FINAL_REVIEW", contractStatus: "SIGNED" })).toBe(true);
    expect(caseReadyForSecondReviewApproval({ applicationStatus: "SECOND_REVIEW", contractStatus: "SIGNED" })).toBe(false);
    expect(caseReadyForSecondReviewApproval({ applicationStatus: "FINAL_REVIEW", contractStatus: "PENDING_SEAL" })).toBe(true);
    expect(caseDualLineAnomaly({ applicationStatus: "FINAL_REVIEW", contractStatus: "ISSUED" })).toBe(false);
  });

  it("official exam opens only after formal 11 pass", () => {
    expect(caseReadyForOfficialExam({ applicationStatus: "APPROVED", contractStatus: "ISSUED" })).toBe(true);
    expect(caseReadyForOfficialExam({ applicationStatus: "FINAL_REVIEW", contractStatus: "SIGNED" })).toBe(false);
    expect(siteResultPublishedToApplicant("FINAL_REVIEW")).toBe(false);
    expect(siteResultPublishedToApplicant("APPROVED")).toBe(true);
    expect(siteResultPublishedToApplicant("REJECTED")).toBe(true);
    expect(officialExamBlockReason({ applicationStatus: "SUPPLEMENT_REVIEW", contractStatus: "ISSUED" })).toBe("本案正在補件，不能邀請正式考試");
    expect(officialExamBlockReason({ applicationStatus: "FINAL_REVIEW", contractStatus: "ISSUED" })).toBe("查核結果尚未正式通過，不能邀請正式考試");
    expect(officialExamBlockReason({ applicationStatus: "APPROVED", contractStatus: "ISSUED" })).toBeNull();
  });

  it("learning waits for report and certificate review lists reported cases", () => {
    expect(caseInLearningQueue({ applicationStatus: "APPROVED", certified: false, learningComplete: true })).toBe(true);
    expect(caseInLearningQueue({ applicationStatus: "APPROVED", certified: false, learningComplete: true, learningReportedAt: "2026-12-22T01:00:00.000Z" })).toBe(false);
    expect(caseInLearningQueue({ applicationStatus: "FINAL_REVIEW", certified: false })).toBe(false);
    expect(caseInCertificateReview({ applicationStatus: "APPROVED", certified: false, learningReportedAt: "2026-12-22T01:00:00.000Z" })).toBe(false);
    expect(caseInCertificateReview({ applicationStatus: "APPROVED", certified: false, learningReportedAt: "2026-12-22T01:00:00.000Z", learningComplete: true })).toBe(true);
    expect(caseInLearningQueue({ applicationStatus: "APPROVED", certified: false, learningComplete: false, learningReportedAt: "2026-12-22T01:00:00.000Z" })).toBe(true);
  });
});
