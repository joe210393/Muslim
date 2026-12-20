import { describe, expect, it } from "vitest";
import { emptyCategoryStaffProfile, type ApplicationListItem, type PaymentItem } from "@mf/contracts";
import type { ContractItem } from "../services/types";
import { deskFocusCounts, paymentHasActiveApplication } from "./desk-counts";
import { buildDeskRows, businessStage, type StageContext } from "./desk-rows";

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

/** 月灣情境：PAID+PREPARED（確認合約後）+REJECTED（合約改綁新案前） */
function moonbayRejected() {
  const rejected = app({
    id: "app-rejected",
    applicationNo: "MF-2026-00071",
    status: "REJECTED",
    categoryCode: "CAT_02",
  });
  const pay = payment({ id: "pay-1", status: "PAID" });
  const con = contract({
    id: "con-1",
    status: "PREPARED",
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
  it("PAID+PREPARED+REJECTED：驗證歷程 2 列、未成立 1、未申請 1；無同號雙未成立", () => {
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
      applicantSnapshot: { ...baseSnapshot, organizationName: "月灣" },
    });
    const con2 = contract({
      id: "con-cat02",
      status: "PREPARED",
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

  it("PAID 無 PREPARED：待確認合約，不可進未申請", () => {
    const pay = payment({ id: "pay-no-con", status: "PAID" });
    const apps: ApplicationListItem[] = [];
    const payments = [pay];
    const contracts: ContractItem[] = [];
    expect(paymentHasActiveApplication(pay.id, ORG, contracts, apps, payments)).toBe(false);
    expect(businessStage("portal", null, pay, null, REMINDER_DAYS, CTX)).toBe("待確認合約");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(false);
  });

  it("PAID＋PREPARED：可進未申請", () => {
    const pay = payment({ id: "pay-prepared", status: "PAID" });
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
    expect(businessStage("portal", null, pay, con, REMINDER_DAYS, CTX)).toBe("未申請");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(true);
  });

  it("PAID＋contractPrepared 旗標（業者看不到 PREPARED 全文）：可進未申請", () => {
    const pay = payment({ id: "pay-flag", status: "PAID", contractPrepared: true });
    const apps: ApplicationListItem[] = [];
    const payments = [pay];
    const contracts: ContractItem[] = [];
    expect(businessStage("portal", null, pay, null, REMINDER_DAYS, CTX)).toBe("未申請");
    const drafts = buildDeskRows("portal", "draft", apps, payments, contracts, REMINDER_DAYS, CTX);
    expect(drafts.some((row) => row.kind === "payment" && row.stage === "未申請")).toBe(true);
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
    expect(businessStage("admin", approved, pay, con, REMINDER_DAYS, CTX)).toBe("未核合約");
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
    expect(businessStage("admin", approved, pay, con, REMINDER_DAYS, CTX)).toBe("未核簽約");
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

  it("basicPassed 載入中 (null) 不當未通過：learning=0、draft 仍可計", () => {
    const pay = payment({
      id: "pay-loading-basic",
      status: "PAID",
      contractPrepared: true,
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
    expect(failed.learning).toBe(1);
    expect(failed.draft).toBe(0);
  });

  it("已付款案件在業者端不再連到未付款頁", () => {
    const paid = payment({ id: "pay-paid", status: "PAID" });
    const pending = payment({ id: "pay-pending", status: "PENDING", receiptUploaded: false, paidAt: null });
    const paidRows = buildDeskRows("portal", "draft", [], [paid], [], REMINDER_DAYS, CTX);
    const pendingRows = buildDeskRows("portal", "unpaid", [], [pending], [], REMINDER_DAYS, CTX);
    expect(paidRows[0]?.paymentHref).toBeNull();
    expect(pendingRows[0]?.paymentHref).toBe("/portal/payments/unpaid");
  });
});
