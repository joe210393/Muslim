import { describe, expect, it } from "vitest";
import { emptyCategoryStaffProfile, type ApplicationListItem, type PaymentItem } from "@mf/contracts";
import type { ContractItem } from "../services/types";
import { deskFocusCounts, paymentHasActiveApplication } from "./desk-counts";
import { buildDeskRows, businessStage, officerReviewActionLabel, portalQueueShortcut, type StageContext } from "./desk-rows";
import { portalCaseStageIndex } from "../pages/portal/PortalCaseCard";

const ORG = "11111111-1111-4111-8111-111111111111";
const CTX: StageContext = { basicPassed: true, requireBasic: true };
const REMINDER_DAYS = 90;

const baseSnapshot = {
  categoryCode: "CAT_02" as const,
  organizationName: "月灣食品股份有限公司",
  organizationNameEn: null as string | null,
  taxId: "84000002" as string | null,
  contactName: "林書宏",
  contactPhone: "0912000002",
  contactEmail: "team200-002@example.test",
  address: "新北市",
  addressEn: null as string | null,
  businessRegistrationName: null as string | null,
  businessRegistrationAddress: null as string | null,
  companyScale: "中型",
  staff: emptyCategoryStaffProfile(),
  verificationChecks: {} as Record<string, boolean>,
};

function app(partial: Partial<ApplicationListItem> & Pick<ApplicationListItem, "id" | "applicationNo" | "status" | "categoryCode">): ApplicationListItem {
  return {
    organizationId: ORG,
    organizationName: "月灣食品股份有限公司",
    taxId: "84000002",
    categoryId: "00000000-0000-4000-8000-000000000302",
    categoryName: "穆斯林友善產品",
    resumeStatus: null,
    assignedToId: null,
    assignedToName: null,
    siteReviewerId: null,
    siteReviewerName: null,
    siteReviewScheduledAt: null,
    certificateNo: null,
    certificateIssued: false,
    issuedOnDate: null,
    validUntilDate: null,
    templateKey: null,
    version: 1,
    submittedAt: "2026-12-10T03:00:00.000Z",
    updatedAt: "2026-12-10T03:00:00.000Z",
    createdAt: "2026-12-10T03:00:00.000Z",
    sourceSystem: null,
    priorApplicationId: null,
    priorApplicationNo: null,
    successorApplicationId: null,
    successorApplicationNo: null,
    renewalClosed: false,
    renewalOutcome: "NONE",
    ...partial,
  };
}

function payment(partial: Partial<PaymentItem> & Pick<PaymentItem, "id" | "status">): PaymentItem {
  return {
    organizationId: ORG,
    organizationName: "月灣食品股份有限公司",
    planId: "plan-1",
    planName: "Halal產線／食用品",
    amount: 15000,
    kind: "VERIFICATION",
    note: "",
    createdAt: "2026-12-10T02:57:00.000Z",
    paidAt: "2026-12-10T02:57:30.000Z",
    quoteConfirmedAt: null,
    accountingConfirmedAt: null,
    paymentMethod: "TRANSFER",
    slipNo: null,
    dueAt: null,
    receiptUploaded: true,
    receiptName: "receipt.pdf",
    voidedAt: null,
    voidReason: "",
    applicantSnapshot: { ...baseSnapshot },
    remittance: null,
    assignedOfficerId: null,
    assignedOfficerName: null,
    contractPrepared: false,
    linkedApplicationId: null,
    caseNo: null,
    ...partial,
  };
}

function contract(partial: Partial<ContractItem> & Pick<ContractItem, "id" | "status" | "paymentId" | "applicationId">): ContractItem {
  return {
    contractNo: "CT-2026-00001",
    organizationId: ORG,
    organizationName: "月灣食品股份有限公司",
    title: "驗證合約",
    signerName: null,
    signerTitle: null,
    signedAt: "2026-12-10T02:58:00.000Z",
    certificateValidUntil: null,
    expiresOn: null,
    hasSignature: true,
    hasFace: true,
    hasPdf: true,
    version: 1,
    contentRevision: 1,
    downloadedContentRevision: 1,
    createdAt: "2026-12-10T02:58:00.000Z",
    ...partial,
  };
}

/** 月灣情境：PAID+ISSUED（確認合約後）+REJECTED（合約改綁新案前） */
function moonbayRejected() {
  const rejected = app({
    id: "app-rejected",
    applicationNo: "MF-2026-00071",
    status: "REJECTED",
    categoryCode: "CAT_02",
  });
  const pay = payment({ id: "pay-1", status: "PAID", contractStatus: "ISSUED", pipelineUnlocked: true });
  const con = contract({
    id: "con-1",
    status: "ISSUED",
    paymentId: pay.id,
    applicationId: null,
    signedAt: null,
    hasSignature: false,
    hasFace: false,
    hasPdf: false,
  });
  return { apps: [rejected], payments: [pay], contracts: [con] };
}

describe("desk 狀態矩陣：列數＝側欄計數", () => {
  it("PAID+ISSUED+REJECTED：驗證歷程 2 列、未成立 1、未申請 1；無同號雙未成立", () => {
    const { apps, payments, contracts } = moonbayRejected();
    const counts = deskFocusCounts({
      apps,
      payments,
      contracts,
      reminderDays: REMINDER_DAYS,
      basicPassed: true,
      requireBasic: true,
    });
    const all = buildDeskRows("portal", "all", apps, payments, contracts, REMINDER_DAYS, CTX);
    const voids = buildDeskRows("portal", "void", apps, payments, contracts, REMINDER_DAYS, CTX);
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);

    expect(counts.all).toBe(all.length);
    expect(counts.voided).toBe(voids.length);
    expect(counts.draft).toBe(drafts.length);

    expect(counts.voided).toBe(1);
    expect(counts.draft).toBe(1);
    expect(all.length).toBe(2);

    const voidLike = all.filter((row) => row.stage === "未成立");
    expect(voidLike).toHaveLength(1);
    expect(voidLike[0]!.applicationNo).toBe("MF-2026-00071");

    const ready = all.filter((row) => row.stage === "未申請");
    expect(ready).toHaveLength(1);
    expect(ready[0]!.applicationNo).toBe("—");

    const sameNoBothVoid = all.filter((row) => row.applicationNo === "MF-2026-00071" && row.stage === "未成立");
    expect(sameNoBothVoid).toHaveLength(1);
  });

  it("VOID 付款＋REJECTED 申請：未成立計數＝列數＝2", () => {
    const rejected = app({
      id: "app-r",
      applicationNo: "MF-2026-00010",
      status: "REJECTED",
      categoryCode: "CAT_01",
    });
    const voidPay = payment({
      id: "pay-void",
      status: "VOID",
      applicantSnapshot: { ...baseSnapshot, categoryCode: "CAT_04", organizationName: "測試" },
    });
    const apps = [rejected];
    const payments = [voidPay];
    const contracts: ContractItem[] = [];
    const counts = deskFocusCounts({ apps, payments, contracts, reminderDays: REMINDER_DAYS, basicPassed: true, requireBasic: true });
    const voids = buildDeskRows("portal", "void", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(counts.voided).toBe(2);
    expect(voids).toHaveLength(2);
  });

  it("多類別：CAT_01 有效申請不佔 CAT_02 可再申請名額", () => {
    const active = app({
      id: "app-cat01",
      applicationNo: "MF-2026-00100",
      status: "SUBMITTED",
      categoryCode: "CAT_01",
      categoryName: "餐廳",
    });
    const pay2 = payment({
      id: "pay-cat02",
      status: "PAID",
      contractStatus: "ISSUED",
      pipelineUnlocked: true,
      applicantSnapshot: { ...baseSnapshot, organizationName: "月灣" },
    });
    const con2 = contract({
      id: "con-cat02",
      status: "ISSUED",
      paymentId: pay2.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: false,
    });
    const apps = [active];
    const payments = [pay2];
    const contracts = [con2];

    expect(paymentHasActiveApplication(pay2.id, ORG, contracts, apps, payments)).toBe(false);

    const counts = deskFocusCounts({ apps, payments, contracts, reminderDays: REMINDER_DAYS, basicPassed: true, requireBasic: true });
    const all = buildDeskRows("portal", "all", apps, payments, contracts, REMINDER_DAYS, CTX);
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);

    expect(counts.all).toBe(all.length);
    expect(counts.draft).toBe(drafts.length);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(true);
  });

  it("PAID 尚未確認合約：留在未核付款，不能進未申請", () => {
    const pay = payment({ id: "pay-no-con", status: "PAID" });
    const apps: ApplicationListItem[] = [];
    const payments = [pay];
    const contracts: ContractItem[] = [];
    expect(paymentHasActiveApplication(pay.id, ORG, contracts, apps, payments)).toBe(false);
    expect(businessStage("portal", null, pay, null, REMINDER_DAYS, CTX)).toBe("已付款");
    expect(businessStage("admin", null, pay, null, REMINDER_DAYS, CTX)).toBe("未核付款");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(false);
  });

  it("PAID＋PREPARED：仍留未核付款，不能進未申請", () => {
    const pay = payment({ id: "pay-prepared", status: "PAID", contractStatus: "PREPARED" });
    const con = contract({
      id: "con-prepared",
      status: "PREPARED",
      paymentId: pay.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: false,
    });
    const apps: ApplicationListItem[] = [];
    const payments = [pay];
    const contracts = [con];
    expect(businessStage("portal", null, pay, con, REMINDER_DAYS, CTX)).toBe("已付款");
    expect(businessStage("admin", null, pay, con, REMINDER_DAYS, CTX)).toBe("未核付款");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(false);
  });

  it("PAID＋ISSUED：可進未申請", () => {
    const pay = payment({ id: "pay-issued", status: "PAID", contractStatus: "ISSUED", pipelineUnlocked: true, noticeStatus: "SENT" });
    const con = contract({
      id: "con-issued-ready",
      status: "ISSUED",
      paymentId: pay.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: false,
    });
    const apps: ApplicationListItem[] = [];
    const payments = [pay];
    const contracts = [con];
    expect(businessStage("portal", null, pay, con, REMINDER_DAYS, CTX)).toBe("未申請");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(true);
  });

  it("PAID＋contractPrepared 旗標但合約尚未發出：不能進未申請", () => {
    const pay = payment({ id: "pay-flag", status: "PAID", contractPrepared: true, contractStatus: "PREPARED" });
    const apps: ApplicationListItem[] = [];
    const payments = [pay];
    const contracts: ContractItem[] = [];
    expect(businessStage("portal", null, pay, null, REMINDER_DAYS, CTX)).toBe("已付款");
    expect(businessStage("admin", null, pay, null, REMINDER_DAYS, CTX)).toBe("未核付款");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(false);
  });

  it("PAID＋linkedApplicationId 草稿：全部歷程不重複計付款與申請", () => {
    const draft = app({
      id: "app-draft-link",
      applicationNo: "MF-2026-00999",
      status: "DRAFT",
      categoryCode: "CAT_01",
      submittedAt: null,
    });
    const pay = payment({
      id: "pay-linked",
      status: "PAID",
      contractPrepared: true,
      linkedApplicationId: draft.id,
      applicantSnapshot: { ...baseSnapshot, categoryCode: "CAT_01" },
    });
    const apps = [draft];
    const payments = [pay];
    const contracts: ContractItem[] = [];
    expect(paymentHasActiveApplication(pay.id, ORG, contracts, apps, payments)).toBe(true);
    const counts = deskFocusCounts({
      apps,
      payments,
      contracts,
      reminderDays: REMINDER_DAYS,
      basicPassed: true,
      requireBasic: true,
    });
    expect(counts.all).toBe(1);
    const allRows = buildDeskRows("portal", "all", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(allRows).toHaveLength(1);
    expect(allRows[0]?.kind).toBe("application");
  });

  it("APPROVED ＋ ISSUED：階段為未簽約（合約與證書同段）", () => {
    const approved = app({
      id: "app-approved",
      applicationNo: "MF-2026-00300",
      status: "APPROVED",
      categoryCode: "CAT_02",
      certificateNo: null,
    });
    const pay = payment({ id: "pay-apr", status: "PAID" });
    const con = contract({
      id: "con-issued",
      status: "ISSUED",
      paymentId: pay.id,
      applicationId: approved.id,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: false,
    });
    expect(businessStage("portal", approved, pay, con, REMINDER_DAYS, CTX)).toBe("未簽約");
    expect(businessStage("admin", approved, pay, con, REMINDER_DAYS, CTX)).toBe("未簽約");
    expect(buildDeskRows("portal", "all", [approved], [pay], [con], REMINDER_DAYS, CTX)[0]?.queues).toEqual(expect.arrayContaining(["未學習", "未簽約"]));
  });

  it("APPROVED ＋ PENDING_SEAL：階段為未核簽約", () => {
    const approved = app({
      id: "app-seal",
      applicationNo: "MF-2026-00301",
      status: "APPROVED",
      categoryCode: "CAT_02",
      certificateNo: null,
    });
    const pay = payment({ id: "pay-seal", status: "PAID" });
    const con = contract({
      id: "con-seal",
      status: "PENDING_SEAL",
      paymentId: pay.id,
      applicationId: approved.id,
      signedAt: "2026-12-20T00:00:00.000Z",
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    expect(businessStage("portal", approved, pay, con, REMINDER_DAYS, CTX)).toBe("未核簽約");
    expect(businessStage("admin", approved, pay, con, REMINDER_DAYS, CTX)).toBe("未核合約");
    expect(buildDeskRows("portal", "all", [approved], [pay], [con], REMINDER_DAYS, CTX)[0]?.queues).toEqual(expect.arrayContaining(["未學習", "未核簽約"]));
  });

  it("已送件且空白約已發出時，篩選仍同時列出未核申請與未簽約", () => {
    const submitted = app({
      id: "app-parallel",
      applicationNo: "MF-2026-00302",
      status: "SUBMITTED",
      categoryCode: "CAT_02",
    });
    const pay = payment({ id: "pay-parallel", status: "PAID" });
    const con = contract({
      id: "con-parallel",
      status: "ISSUED",
      paymentId: pay.id,
      applicationId: submitted.id,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: false,
    });
    const rows = buildDeskRows("admin", "all", [submitted], [pay], [con], REMINDER_DAYS, CTX);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.stage).toBe("未核申請");
    expect(rows[0]?.queues).toEqual(expect.arrayContaining(["未核申請", "未簽約"]));
  });

  it("TRAINING 付款不進驗證歷程／未申請計數", () => {
    const train = payment({
      id: "pay-train",
      status: "PAID",
      kind: "TRAINING",
      planName: "專班",
    });
    const con = contract({
      id: "con-train",
      status: "SIGNED",
      paymentId: train.id,
      applicationId: null,
    });
    const apps: ApplicationListItem[] = [];
    const payments = [train];
    const contracts = [con];
    const counts = deskFocusCounts({ apps, payments, contracts, reminderDays: REMINDER_DAYS, basicPassed: true, requireBasic: true });
    const all = buildDeskRows("portal", "all", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(counts.all).toBe(0);
    expect(all).toHaveLength(0);
    expect(counts.draft).toBe(0);
  });

  it("businessStage：REJECTED 不受較新 QUOTED 付款影響", () => {
    const rejected = app({
      id: "app-r2",
      applicationNo: "MF-2026-00099",
      status: "REJECTED",
      categoryCode: "CAT_02",
    });
    const quoted = payment({ id: "pay-q", status: "QUOTED" });
    const stage = businessStage("portal", rejected, quoted, null, REMINDER_DAYS, CTX);
    expect(stage).toBe("未成立");
  });

  it("各 focus 列數與 deskFocusCounts 對齊（單案 APPROVED 有證）", () => {
    const approved = app({
      id: "app-ok",
      applicationNo: "MF-2026-00200",
      status: "APPROVED",
      categoryCode: "CAT_02",
      certificateNo: "C-1",
      validUntilDate: "2027-12-10",
    });
    const pay = payment({ id: "pay-ok", status: "PAID" });
    const con = contract({
      id: "con-ok",
      status: "SIGNED",
      paymentId: pay.id,
      applicationId: approved.id,
    });
    const apps = [approved];
    const payments = [pay];
    const contracts = [con];
    const counts = deskFocusCounts({ apps, payments, contracts, reminderDays: REMINDER_DAYS, basicPassed: true, requireBasic: true });

    expect(buildDeskRows("portal", "all", apps, payments, contracts, REMINDER_DAYS, CTX)).toHaveLength(counts.all);
    expect(buildDeskRows("portal", "certified", apps, payments, contracts, REMINDER_DAYS, CTX)).toHaveLength(counts.certified);
    expect(buildDeskRows("portal", "review-result", apps, payments, contracts, REMINDER_DAYS, CTX)).toHaveLength(counts.reviewResult);
    expect(buildDeskRows("portal", "void", apps, payments, contracts, REMINDER_DAYS, CTX)).toHaveLength(counts.voided);
    expect(buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX)).toHaveLength(counts.draft);
  });

  it("已簽約付款即使承辦看不到草稿申請，也不算待確認合約", () => {
    const draft = app({
      id: "app-hidden-draft",
      applicationNo: "MF-2026-00004",
      status: "DRAFT",
      categoryCode: "CAT_03",
      submittedAt: null,
    });
    const pay = payment({
      id: "pay-signed-hidden-draft",
      status: "PAID",
      linkedApplicationId: draft.id,
      applicantSnapshot: { ...baseSnapshot, categoryCode: "CAT_03" },
    });
    const con = contract({
      id: "con-signed-hidden-draft",
      status: "SIGNED",
      paymentId: pay.id,
      applicationId: draft.id,
    });
    const counts = deskFocusCounts({
      apps: [],
      payments: [pay],
      contracts: [con],
      reminderDays: REMINDER_DAYS,
      basicPassed: true,
      requireBasic: false,
    });
    expect(counts.contractConfirm).toBe(0);
  });

  it("續約 DRAFT 不佔 FIFO 名額；明確 linked 仍算有案", () => {
    const renewalDraft = app({
      id: "app-renewal-draft",
      applicationNo: "MF-2026-00888",
      status: "DRAFT",
      categoryCode: "CAT_02",
      sourceSystem: "renewal",
      submittedAt: null,
    });
    const pay = payment({
      id: "pay-renewal-slot",
      status: "PAID",
      contractPrepared: true,
      applicantSnapshot: { ...baseSnapshot, categoryCode: "CAT_02" },
    });
    const apps = [renewalDraft];
    const payments = [pay];
    const contracts: ContractItem[] = [];
    expect(paymentHasActiveApplication(pay.id, ORG, contracts, apps, payments)).toBe(false);

    const linkedPay = payment({
      id: "pay-renewal-linked",
      status: "PAID",
      contractPrepared: true,
      linkedApplicationId: renewalDraft.id,
      applicantSnapshot: { ...baseSnapshot, categoryCode: "CAT_02" },
    });
    expect(paymentHasActiveApplication(linkedPay.id, ORG, contracts, apps, [linkedPay])).toBe(true);
  });

  it("驗證須知未完成仍可進未申請，未學習等到查核通過後才計", () => {
    const pay = payment({
      id: "pay-loading-basic",
      status: "PAID",
      contractPrepared: true,
      contractStatus: "ISSUED",
      pipelineUnlocked: true,
      applicantSnapshot: { ...baseSnapshot, categoryCode: "CAT_02" },
    });
    const payments = [pay];
    const contracts: ContractItem[] = [];
    const apps: ApplicationListItem[] = [];
    const loading = deskFocusCounts({
      apps,
      payments,
      contracts,
      reminderDays: REMINDER_DAYS,
      basicPassed: null,
      requireBasic: true,
    });
    expect(loading.learning).toBe(0);
    expect(loading.draft).toBe(1);

    const failed = deskFocusCounts({
      apps,
      payments,
      contracts,
      reminderDays: REMINDER_DAYS,
      basicPassed: false,
      requireBasic: true,
    });
    expect(failed.learning).toBe(0);
    expect(failed.draft).toBe(1);
  });

  it("已付款案件在業者端不再連到未付款頁", () => {
    const paid = payment({ id: "pay-paid", status: "PAID", contractStatus: "ISSUED", pipelineUnlocked: true });
    const pending = payment({ id: "pay-pending", status: "PENDING", receiptUploaded: false, paidAt: null });
    const paidRows = buildDeskRows("portal", "draft", [], [paid], [], REMINDER_DAYS, CTX);
    const pendingRows = buildDeskRows("portal", "unpaid", [], [pending], [], REMINDER_DAYS, CTX);
    expect(paidRows[0]?.paymentHref).toBeNull();
    expect(pendingRows[0]?.paymentHref).toBe("/portal/payments/unpaid");
  });

  it("憑證送達後業者顯示已付款且未付款熄燈，管理端亮未核付款", () => {
    const pay = payment({ id: "pay-receipt", status: "PAID_PENDING", caseNo: "MF-2026-00013" });
    expect(businessStage("portal", null, pay, null, REMINDER_DAYS, CTX)).toBe("已付款");
    expect(businessStage("admin", null, pay, null, REMINDER_DAYS, CTX)).toBe("未核付款");
    expect(buildDeskRows("portal", "unpaid", [], [pay], [], REMINDER_DAYS, CTX)).toHaveLength(0);
    expect(buildDeskRows("admin", "payment-review", [], [pay], [], REMINDER_DAYS, CTX)).toHaveLength(1);
    expect(buildDeskRows("portal", "all", [], [pay], [], REMINDER_DAYS, CTX)[0]?.stage).toBe("已付款");
    expect(buildDeskRows("admin", "all", [], [pay], [], REMINDER_DAYS, CTX)[0]?.stage).toBe("未核付款");
  });

  it("退回單據的未付款快捷顯示重新上傳", () => {
    const returned = payment({ id: "pay-return", status: "RECEIPT_RETURNED", receiptUploaded: true, paidAt: null });
    const rows = buildDeskRows("portal", "unpaid", [], [returned], [], REMINDER_DAYS, CTX);
    expect(rows).toHaveLength(1);
    expect(portalQueueShortcut("unpaid", rows[0]!)?.label).toBe("重新上傳");
    const pending = payment({ id: "pay-pending-again", status: "PENDING", receiptUploaded: false, paidAt: null });
    const pendingRows = buildDeskRows("portal", "unpaid", [], [pending], [], REMINDER_DAYS, CTX);
    expect(portalQueueShortcut("unpaid", pendingRows[0]!)?.label).toBe("立即繳費");
  });

  it("未學習作業頁快捷參加測驗留在本案未學習", () => {
    const learning = app({
      id: "app-learn-quiz",
      applicationNo: "MF-2026-00038",
      status: "APPROVED",
      categoryCode: "CAT_06",
      learningComplete: false,
    });
    const pay = payment({ id: "pay-learn-quiz", status: "PAID", linkedApplicationId: learning.id });
    const rows = buildDeskRows("portal", "learning", [learning], [pay], [], REMINDER_DAYS, CTX);
    expect(rows).toHaveLength(1);
    expect(portalQueueShortcut("learning", rows[0]!)?.href).toBe("/portal/work/learning?paymentId=pay-learn-quiz&applicationId=app-learn-quiz");
  });

  it("核發證書作業頁不再提供下載證書快捷", () => {
    const issued = app({
      id: "app-cert-dl",
      applicationNo: "MF-2026-00001",
      status: "APPROVED",
      categoryCode: "CAT_02",
      certificateNo: "QA-V2-00001",
      certificateIssued: true,
      learningComplete: true,
      learningReportedAt: "2026-12-22T01:00:00.000Z",
    });
    const rows = buildDeskRows("portal", "certified", [issued], [], [], REMINDER_DAYS, CTX);
    expect(rows).toHaveLength(1);
    expect(portalQueueShortcut("certified", rows[0]!)).toBeNull();
    expect(rows[0]?.stage).toBe("已核證");
  });

  it("回報完成且資料齊全的未發證案件離開未學習", () => {
    const incomplete = app({
      id: "app-learn-open",
      applicationNo: "MF-2026-00012",
      status: "APPROVED",
      categoryCode: "CAT_02",
      learningComplete: false,
    });
    const ready = app({
      id: "app-learn-ready",
      applicationNo: "MF-2026-00031",
      status: "APPROVED",
      categoryCode: "CAT_02",
      learningComplete: true,
      learningReportedAt: "2026-12-22T01:00:00.000Z",
    });
    const contracts = [
      contract({ id: "con-learn-open", status: "SIGNED", paymentId: "pay-learn-open", applicationId: incomplete.id }),
      contract({ id: "con-learn-ready", status: "SIGNED", paymentId: "pay-learn-ready", applicationId: ready.id }),
    ];
    const rows = buildDeskRows("admin", "learning", [incomplete, ready], [], contracts, REMINDER_DAYS, CTX);
    expect(rows.map((row) => row.applicationNo)).toEqual(["MF-2026-00012"]);
  });

  it("未核付款列依下一步顯示核帳、確認合約或發送通知", () => {
    const pending = payment({ id: "pay-pending", status: "PAID_PENDING", caseNo: "MF-2026-00005" });
    const preparedPay = payment({ id: "pay-prepared-act", status: "PAID", caseNo: "MF-2026-00068", contractStatus: "PREPARED" });
    const prepared = contract({
      id: "con-prepared-act",
      status: "PREPARED",
      paymentId: preparedPay.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: false,
    });
    const noticePay = payment({
      id: "pay-notice",
      status: "PAID",
      caseNo: "MF-2026-00057",
      contractStatus: "ISSUED",
      noticeStatus: "PENDING",
      noticeRequired: true,
    });
    const issued = contract({
      id: "con-notice",
      status: "ISSUED",
      paymentId: noticePay.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    const pendingRow = buildDeskRows("admin", "all", [], [pending], [], REMINDER_DAYS, CTX)[0];
    const preparedRow = buildDeskRows("admin", "all", [], [preparedPay], [prepared], REMINDER_DAYS, CTX)[0];
    const noticeRow = buildDeskRows("admin", "all", [], [noticePay], [issued], REMINDER_DAYS, CTX)[0];
    expect(pendingRow?.actions.map((item) => item.label)).toContain("核帳");
    expect(preparedRow?.actions.map((item) => item.label)).toContain("確認合約");
    expect(noticeRow?.actions.map((item) => item.label)).toContain("發送通知");
  });

  it("業者未補件只計 NEED_SUPPLEMENT，管理端未核補件只計已送待核", () => {
    const waiting = app({
      id: "app-need",
      applicationNo: "MF-2026-00052",
      status: "NEED_SUPPLEMENT",
      categoryCode: "CAT_04",
    });
    const reviewing = app({
      id: "app-reviewing",
      applicationNo: "MF-2026-00053",
      status: "SUPPLEMENT_REVIEW",
      categoryCode: "CAT_04",
      resumeStatus: "INITIAL_REVIEW",
    });
    const apps = [waiting, reviewing];
    const counts = deskFocusCounts({ apps, payments: [], contracts: [], reminderDays: REMINDER_DAYS, basicPassed: true, requireBasic: true });
    expect(counts.supplement).toBe(1);
    expect(counts.staffSupplement).toBe(1);
    expect(buildDeskRows("portal", "supplement", apps, [], [], REMINDER_DAYS, CTX).map((row) => row.applicationNo)).toEqual(["MF-2026-00052"]);
    expect(buildDeskRows("admin", "supplement", apps, [], [], REMINDER_DAYS, CTX).map((row) => row.applicationNo)).toEqual(["MF-2026-00053"]);
    expect(buildDeskRows("admin", "all", [waiting], [], [], REMINDER_DAYS, CTX)[0]?.actions.map((item) => item.label)).toContain("查看案件");
    expect(buildDeskRows("admin", "all", [reviewing], [], [], REMINDER_DAYS, CTX)[0]?.actions.map((item) => item.label)).toContain("審核補件");
  });

  it("未複審與未核複審分開，未簽約仍可進入查核待核定", () => {
    const work = app({
      id: "app-second",
      applicationNo: "MF-2026-00017",
      status: "SECOND_REVIEW",
      categoryCode: "CAT_02",
      contractStatus: "SIGNED",
    });
    const approval = app({
      id: "app-final",
      applicationNo: "MF-2026-00018",
      status: "FINAL_REVIEW",
      categoryCode: "CAT_02",
      contractStatus: "SIGNED",
    });
    const anomaly = app({
      id: "app-unsigned-final",
      applicationNo: "MF-2026-00042",
      status: "FINAL_REVIEW",
      categoryCode: "CAT_06",
      contractStatus: "ISSUED",
    });
    const apps = [work, approval, anomaly];
    const contracts = [
      contract({ id: "con-second", status: "SIGNED", paymentId: "pay-second", applicationId: work.id }),
      contract({ id: "con-final", status: "SIGNED", paymentId: "pay-final", applicationId: approval.id }),
      contract({ id: "con-anomaly", status: "ISSUED", paymentId: "pay-anomaly", applicationId: anomaly.id }),
    ];
    const counts = deskFocusCounts({ apps, payments: [], contracts, reminderDays: REMINDER_DAYS, basicPassed: true, requireBasic: true });
    expect(counts.secondReview).toBe(1);
    expect(counts.secondReviewApproval).toBe(3);
    expect(counts.learning).toBe(0);
    expect(buildDeskRows("admin", "second-review", apps, [], contracts, REMINDER_DAYS, CTX).map((row) => row.applicationNo)).toEqual(["MF-2026-00017", "MF-2026-00018", "MF-2026-00042"]);
    expect(buildDeskRows("portal", "second-review", apps, [], contracts, REMINDER_DAYS, CTX).map((row) => row.applicationNo)).toEqual(["MF-2026-00017", "MF-2026-00018", "MF-2026-00042"]);
    expect(buildDeskRows("admin", "second-review", apps, [], contracts, REMINDER_DAYS, CTX).find((row) => row.applicationNo === "MF-2026-00017")?.actions.map((item) => item.label)).toEqual(["安排查核"]);
    expect(buildDeskRows("admin", "second-review", apps, [], contracts, REMINDER_DAYS, CTX).find((row) => row.applicationNo === "MF-2026-00018")?.actions.map((item) => item.label)).toEqual(["審核查核結果"]);
    expect(buildDeskRows("admin", "learning", apps, [], contracts, REMINDER_DAYS, CTX)).toHaveLength(0);
  });

  it("非接案承辦只能查看案件，案件階段仍與申請狀態一致", () => {
    const review = app({
      id: "app-027",
      applicationNo: "MF-2026-00027",
      status: "INITIAL_REVIEW",
      categoryCode: "CAT_02",
      assignedToId: "chen-id",
      assignedToName: "陳示範",
    });
    const rows = buildDeskRows("admin", "all", [review], [], [], REMINDER_DAYS, CTX);
    expect(rows[0]?.stage).toBe("未核申請");
    expect(rows[0]?.applyAt).toBe(review.submittedAt);
    expect(rows[0]?.assignedToId).toBe("chen-id");
    expect(officerReviewActionLabel({
      role: "CASE_OFFICER",
      userId: "lin-id",
      assignedToId: review.assignedToId,
      defaultLabel: "審查申請",
    })).toBe("查看案件");
    expect(officerReviewActionLabel({
      role: "CASE_OFFICER",
      userId: "chen-id",
      assignedToId: review.assignedToId,
      defaultLabel: "審查申請",
    })).toBe("審查申請");
  });

  it("退件綁定同一付款時，總覽只留未成立列，案號開該申請", () => {
    const rejected = app({
      id: "app-00080",
      applicationNo: "MF-2026-00080",
      status: "REJECTED",
      categoryCode: "CAT_02",
    });
    const pay = payment({
      id: "pay-00080",
      status: "PAID",
      caseNo: "MF-2026-00080",
      contractStatus: "SIGNED",
      pipelineUnlocked: true,
      noticeRequired: true,
    });
    const con = contract({
      id: "con-00080",
      status: "SIGNED",
      paymentId: pay.id,
      applicationId: rejected.id,
    });
    const all = buildDeskRows("admin", "all", [rejected], [pay], [con], REMINDER_DAYS, CTX);
    expect(all).toHaveLength(1);
    expect(all[0]?.stage).toBe("未成立");
    expect(all[0]?.applicationNo).toBe("MF-2026-00080");
    expect(all[0]?.viewHref).toBe("/admin/cases/app-00080");
    expect(all[0]?.queues).toEqual(["未成立"]);
  });

  it("管理端付款三步未結時，未通知案只留未核付款；已進階案保留真實進度", () => {
    const waiting = payment({
      id: "pay-00091",
      status: "PAID",
      caseNo: "MF-2026-00091",
      contractStatus: "ISSUED",
      pipelineUnlocked: false,
      noticeRequired: true,
    });
    const waitingContract = contract({
      id: "con-00091",
      status: "ISSUED",
      paymentId: waiting.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    const waitingRow = buildDeskRows("admin", "all", [], [waiting], [waitingContract], REMINDER_DAYS, CTX)[0];
    expect(waitingRow?.stage).toBe("未核付款");
    expect(waitingRow?.queues).toEqual(["未核付款"]);
    expect(waitingRow?.actions.map((item) => item.label)).toEqual(["發送通知"]);
    expect(buildDeskRows("portal", "draft", [], [waiting], [waitingContract], REMINDER_DAYS, CTX).some((row) => row.stage === "未申請")).toBe(false);
    expect(buildDeskRows("portal", "unsigned", [], [waiting], [waitingContract], REMINDER_DAYS, CTX)).toHaveLength(0);
    expect(businessStage("portal", null, waiting, waitingContract, REMINDER_DAYS, CTX)).toBe("已付款");
    expect(buildDeskRows("portal", "unpaid", [], [waiting], [waitingContract], REMINDER_DAYS, CTX)).toHaveLength(0);
    expect(buildDeskRows("portal", "all", [], [waiting], [waitingContract], REMINDER_DAYS, CTX)[0]?.stage).toBe("已付款");

    const noticed = payment({
      id: "pay-00091-sent",
      status: "PAID",
      caseNo: "MF-2026-00091",
      contractStatus: "ISSUED",
      pipelineUnlocked: true,
      noticeRequired: true,
      noticeStatus: "SENT",
    });
    const noticedContract = contract({
      id: "con-00091-sent",
      status: "ISSUED",
      paymentId: noticed.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    expect(businessStage("portal", null, noticed, noticedContract, REMINDER_DAYS, CTX)).toBe("未申請");
    expect(buildDeskRows("portal", "draft", [], [noticed], [noticedContract], REMINDER_DAYS, CTX).some((row) => row.stage === "未申請")).toBe(true);
    expect(buildDeskRows("portal", "unsigned", [], [noticed], [noticedContract], REMINDER_DAYS, CTX)).toHaveLength(1);

    const advanced = app({
      id: "app-00099",
      applicationNo: "MF-2026-00099",
      status: "APPROVED",
      categoryCode: "CAT_02",
      learningComplete: false,
    });
    const advancedPay = payment({
      id: "pay-00099",
      status: "PAID",
      caseNo: "MF-2026-00099",
      contractStatus: "SIGNED",
      pipelineUnlocked: true,
      noticeRequired: true,
    });
    const advancedContract = contract({
      id: "con-00099",
      status: "SIGNED",
      paymentId: advancedPay.id,
      applicationId: advanced.id,
    });
    const advancedRow = buildDeskRows("admin", "all", [advanced], [advancedPay], [advancedContract], REMINDER_DAYS, CTX)[0];
    expect(advancedRow?.stage).toBe("未學習");
    expect(advancedRow?.queues).toContain("未學習");
    expect(advancedRow?.queues).not.toContain("未核付款");
    expect(advancedRow?.queues).not.toContain("考試驗證");
    expect(advancedRow?.actions.map((item) => item.label)).toEqual(["查看考試結果"]);
    expect(buildDeskRows("admin", "payment-review", [advanced], [advancedPay], [advancedContract], REMINDER_DAYS, CTX)).toHaveLength(1);
  });

  it("回報後照片不足時只留未學習，不進未核證書", () => {
    const reportedIncomplete = app({
      id: "app-00071",
      applicationNo: "MF-2026-00071",
      status: "APPROVED",
      categoryCode: "CAT_02",
      learningComplete: false,
      learningReportedAt: "2026-12-22T04:55:18.900Z",
    });
    const pay = payment({ id: "pay-00071", status: "PAID", caseNo: "MF-2026-00071", contractStatus: "SIGNED", pipelineUnlocked: true });
    const con = contract({ id: "con-00071", status: "SIGNED", paymentId: pay.id, applicationId: reportedIncomplete.id });
    const row = buildDeskRows("admin", "all", [reportedIncomplete], [pay], [con], REMINDER_DAYS, CTX)[0];
    expect(row?.stage).toBe("未學習");
    expect(row?.queues).toEqual(["未學習"]);
    expect(buildDeskRows("admin", "certificate-review", [reportedIncomplete], [pay], [con], REMINDER_DAYS, CTX)).toHaveLength(0);
    expect(buildDeskRows("admin", "learning", [reportedIncomplete], [pay], [con], REMINDER_DAYS, CTX)).toHaveLength(1);
  });

  it("通知成功前，驗證歷程不停在待申請", () => {
    const waiting = payment({
      id: "pay-wait-notice",
      status: "PAID",
      caseNo: "MF-2026-00012",
      contractStatus: "ISSUED",
      pipelineUnlocked: false,
      noticeRequired: true,
    });
    const waitingContract = contract({
      id: "con-wait-notice",
      status: "ISSUED",
      paymentId: waiting.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    expect(portalCaseStageIndex({ key: waiting.id, payment: waiting, contract: waitingContract, application: null })).toBe(1);

    const noticed = payment({
      id: "pay-noticed",
      status: "PAID",
      caseNo: "MF-2026-00009",
      contractStatus: "ISSUED",
      pipelineUnlocked: true,
      noticeRequired: true,
      noticeStatus: "MOCKED",
    });
    const noticedContract = contract({
      id: "con-noticed",
      status: "ISSUED",
      paymentId: noticed.id,
      applicationId: null,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    expect(portalCaseStageIndex({ key: noticed.id, payment: noticed, contract: noticedContract, application: null })).toBe(1);
  });

  it("通知成功前殘留草稿業者顯示已付款，不進未申請", () => {
    const leftover = app({
      id: "app-leftover",
      applicationNo: "MF-2026-00012",
      status: "DRAFT",
      categoryCode: "CAT_02",
      submittedAt: null,
    });
    const waiting = payment({
      id: "pay-leftover",
      status: "PAID",
      caseNo: "MF-2026-00012",
      contractStatus: "ISSUED",
      pipelineUnlocked: false,
      noticeRequired: true,
      linkedApplicationId: leftover.id,
    });
    const waitingContract = contract({
      id: "con-leftover",
      status: "ISSUED",
      paymentId: waiting.id,
      applicationId: leftover.id,
      signedAt: null,
      hasSignature: false,
      hasFace: false,
      hasPdf: true,
    });
    expect(businessStage("portal", leftover, waiting, waitingContract, REMINDER_DAYS, CTX)).toBe("已付款");
    expect(businessStage("admin", leftover, waiting, waitingContract, REMINDER_DAYS, CTX)).toBe("未核付款");
    expect(buildDeskRows("portal", "draft", [leftover], [waiting], [waitingContract], REMINDER_DAYS, CTX)).toHaveLength(0);
    expect(portalCaseStageIndex({ key: waiting.id, payment: waiting, contract: waitingContract, application: leftover })).toBe(1);
    const counts = deskFocusCounts({
      apps: [leftover],
      payments: [waiting],
      contracts: [waitingContract],
      reminderDays: REMINDER_DAYS,
      basicPassed: true,
      requireBasic: true,
    });
    expect(counts.draft).toBe(0);
  });
});
