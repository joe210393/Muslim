import { describe, expect, it } from "vitest";
import {
  adminAccountingHoldsCurrentStage,
  contractOpensApplicantPipeline,
  paymentNoticeDedupeKey,
  paymentPipelineUnlocked,
  paymentStaysInAccountingQueue,
} from "./payments";

describe("R7 v2.3 03 核帳後開通", () => {
  it("只核帳、合約仍 PREPARED 時不開 04／06，並留在未核付款", () => {
    expect(paymentPipelineUnlocked({ paymentStatus: "PAID", contractStatus: "PREPARED" })).toBe(false);
    expect(paymentStaysInAccountingQueue({ paymentStatus: "PAID", contractStatus: "PREPARED" })).toBe(true);
    expect(paymentStaysInAccountingQueue({ paymentStatus: "PAID_PENDING", contractStatus: null })).toBe(true);
  });

  it("核帳且合約 ISSUED 但通知未成功時不開 04／06；歷史未走通知步驟仍開通", () => {
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: null,
    })).toBe(false);
    expect(paymentPipelineUnlocked({ paymentStatus: "PAID", contractStatus: "ISSUED" })).toBe(true);
    expect(paymentStaysInAccountingQueue({ paymentStatus: "PAID", contractStatus: "ISSUED" })).toBe(false);
    expect(contractOpensApplicantPipeline("PENDING_SEAL")).toBe(true);
  });

  it("確認合約後尚未寄通知仍留在未核付款；通知成功才開通", () => {
    expect(paymentStaysInAccountingQueue({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: null,
    })).toBe(true);
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: "FAILED",
    })).toBe(false);
    expect(paymentStaysInAccountingQueue({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: "FAILED",
    })).toBe(true);
    expect(paymentStaysInAccountingQueue({
      paymentStatus: "PAID",
      contractStatus: "SIGNED",
      noticeRequired: true,
      noticeStatus: "MOCKED",
    })).toBe(false);
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: "SENT",
    })).toBe(true);
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: "MOCKED",
    })).toBe(true);
  });

  it("歷史已 PAID 且 ISSUED 維持開通；退回單據不能開通", () => {
    expect(paymentPipelineUnlocked({ paymentStatus: "PAID", contractStatus: "SIGNED" })).toBe(true);
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      applicationStatus: "SUBMITTED",
    })).toBe(true);
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      applicationStatus: "DRAFT",
    })).toBe(false);
    expect(paymentPipelineUnlocked({ paymentStatus: "RECEIPT_RETURNED", contractStatus: "ISSUED" })).toBe(false);
    expect(paymentPipelineUnlocked({ paymentStatus: "PAID", contractStatus: null })).toBe(false);
  });

  it("同一付款通知使用固定去重鍵", () => {
    expect(paymentNoticeDedupeKey("pay-1")).toBe("payment-accounting-notice:pay-1");
  });

  it("管理端三步未結且尚未進階時，目前階段只留未核付款", () => {
    expect(adminAccountingHoldsCurrentStage({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: null,
    })).toBe(true);
    expect(adminAccountingHoldsCurrentStage({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: null,
      applicationStatus: "DRAFT",
    })).toBe(true);
    expect(adminAccountingHoldsCurrentStage({
      paymentStatus: "PAID",
      contractStatus: "SIGNED",
      noticeRequired: true,
      noticeStatus: null,
      applicationStatus: "APPROVED",
    })).toBe(false);
    expect(paymentPipelineUnlocked({
      paymentStatus: "PAID",
      contractStatus: "ISSUED",
      noticeRequired: true,
      noticeStatus: null,
    })).toBe(false);
  });
});
