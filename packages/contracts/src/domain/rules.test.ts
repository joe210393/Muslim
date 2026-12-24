import { ApplicationAction, ApplicationStatus, AttendanceStatus, EnrollmentStatus, UserRole } from "@mf/db/enums";
import { describe, expect, it } from "vitest";
import { storeProductIssues, travelItineraryIssues, validateDraft, validateSubmit } from "./application-validation";
import { adminApplicationStatusLabel } from "./status-labels";
import { resolveTransition } from "./application-workflow";
import { customerNotice } from "./application-mail";
import { checkFieldReviews, reviewTargets } from "./field-reviews";
import {
  certificateDefaultUntil,
  certificationValidity,
  consecutiveValidityFromEnd,
  dayAfterDateOnly,
  renewalCertificateStartIssue,
  validateCertificationDates,
} from "./certification";
import { renewalCaseClosed, renewalCaseListedOnReminder, renewalCaseNeedsReminder, resolveRenewalOutcome } from "./renewal-journey";
import { formDataFromVerificationChecks } from "./contract-fields";
import { consecutiveContractTerm, isCertificateRenewalDue, isContractOrCertificateRenewalDue, isContractRenewalDue, resolveContractExpiresOn } from "./official-contract";
import { cat01DefinitionV1, officialCategoryDefinition } from "../fixtures/categories";
import { buildDemoDataset } from "../fixtures/demo-dataset";
import { sanitizeCsvCell, toCsv } from "./csv";
import { acceptWatchProgress, buildLearningRecord, canEnroll, canOccupyNomineeSeats, courseQuizState } from "./training";
import { CourseStatus } from "@mf/db/enums";
import { applicationStatusLabels, userRoleLabels } from "./status-labels";
import {
  basicGateModuleIds,
  canStartVerificationApplication,
  basicWatchPassSeconds,
  drawRandomQuestions,
  parseQuestionBankUpload,
  quizPassed,
  quizPassedByCount,
  requiredModulesComplete,
  scoreBasicQuiz,
  validateCompanyTrainingRequest,
  validateTrainingPolicy,
} from "./basic-training";

const filled = {
  organizationName: "星月廚房示範店",
  taxId: "12345601",
  contactName: "負責人",
  contactPhone: "0912000001",
  contactEmail: "org1@example.test",
  organizationAddress: "台北市示範路 1 號",
  businessRegistrationName: "星月廚房營業登記",
  businessRegistrationAddress: "台北市示範路 1 號",
  siteName: "星月場所",
  siteAddress: "台北市示範路 1 號",
  applicationDescription: "示範說明",
  declarationAccepted: true,
  formData: { kitchenType: "restaurant" },
};

describe("選方案勾選帶入申請", () => {
  it("旅宿含早餐寫入 applyType 與驗證勾選", () => {
    const formData = formDataFromVerificationChecks("CAT_03", {
      lodgingWithBreakfast: true,
      lodgingWithoutBreakfast: false,
      itemBreakfast: true,
      itemGuestRoom: true,
    });
    expect(formData.applyType).toBe("with_breakfast");
    expect(formData.lodgingWithBreakfast).toBe(true);
    expect(formData.itemBreakfast).toBe(true);
    expect(formData.itemGuestRoom).toBe(true);
  });

  it("verificationSubtypeLabel 不把 Halal廚房顯示成友善餐廳", async () => {
    const { verificationSubtypeLabel } = await import("./plan-selection-wizard");
    expect(verificationSubtypeLabel({
      categoryCode: "CAT_01",
      categoryName: "穆斯林友善餐廳",
      wizardCardId: "kitchen",
      planName: "Halal廚房",
    })).toBe("Halal廚房");
    expect(verificationSubtypeLabel({
      categoryCode: "CAT_01",
      categoryName: "穆斯林友善餐廳",
      applyType: "halal_kitchen",
    })).toBe("Halal廚房");
    expect(verificationSubtypeLabel({
      categoryCode: "CAT_01",
      categoryName: "穆斯林友善餐廳",
      applyType: "friendly_restaurant",
    })).toBe("穆斯林友善餐廳");
  });

  it("resolveApplicationCategoryCode 以選方案卡對到一卡一碼", async () => {
    const { resolveApplicationCategoryCode, baseVerificationCategoryCode } = await import("./application-category-cards");
    expect(resolveApplicationCategoryCode({ categoryCode: "CAT_01", wizardCardId: "kitchen" })).toBe("CAT_01K");
    expect(resolveApplicationCategoryCode({ categoryCode: "CAT_01", wizardCardId: "rest" })).toBe("CAT_01R");
    expect(resolveApplicationCategoryCode({ categoryCode: "CAT_01", wizardCardId: "frest" })).toBe("CAT_01F");
    expect(resolveApplicationCategoryCode({ categoryCode: "CAT_01", applyType: "halal_kitchen" })).toBe("CAT_01K");
    expect(baseVerificationCategoryCode("CAT_01K")).toBe("CAT_01");
    expect(baseVerificationCategoryCode("CAT_01F")).toBe("CAT_01");
  });

  it("餐廳友善與餐點項目帶入 applyType 與餐點細項", () => {
    const formData = formDataFromVerificationChecks("CAT_01", {
      checkMuslimFriendlyRestaurant: true,
      checkMealBreakfast: true,
      checkMealLunch: true,
      checkMealDrink: true,
    });
    expect(formData.applyType).toBe("friendly_restaurant");
    expect(formData.mealBreakfast).toBe(true);
    expect(formData.mealLunch).toBe(true);
    expect(formData.mealDinner).toBeUndefined();
    expect(formData.mealDrink).toBe(true);
    expect(formData.mealSnack).toBeUndefined();
  });

  it("舊 checkMealService 與 meals 陣列會展開成早午晚餐點", () => {
    const fromLegacy = formDataFromVerificationChecks("CAT_01", {
      checkHalalKitchen: true,
      checkFullHalalKitchen: true,
      checkMealService: true,
    });
    expect(fromLegacy.applyType).toBe("halal_kitchen");
    expect(fromLegacy.mealBreakfast).toBe(true);
    expect(fromLegacy.mealLunch).toBe(true);
    expect(fromLegacy.mealDinner).toBe(true);

    const fromMeals = formDataFromVerificationChecks(
      "CAT_01",
      { checkHalalKitchen: true, checkFullHalalKitchen: true },
      { meals: ["早餐", "午餐", "晚餐"] },
    );
    expect(fromMeals.mealBreakfast).toBe(true);
    expect(fromMeals.mealLunch).toBe(true);
    expect(fromMeals.mealDinner).toBe(true);
    expect(fromMeals.checkMealBreakfast).toBe(true);
  });

  it("Halal 產品類型與項數帶入申請", () => {
    const formData = formDataFromVerificationChecks("CAT_02", {
      productFood: true,
      productCount3: true,
    });
    expect(formData.applyType).toBe("food");
    expect(formData.productCount3).toBe(true);
    expect(formData.productCount1).toBe(false);
    expect(formData.productCount7).toBe(false);
  });
});

describe("產品方案細項", () => {
  it("食品／非食品與項數都要勾", async () => {
    const { productVerificationIssues } = await import("./contract-fields");
    expect(productVerificationIssues({ productFood: true, productCount2: true })).toEqual([]);
    expect(productVerificationIssues({ productFood: true }).length).toBe(1);
    expect(productVerificationIssues({ productCount1: true }).length).toBe(1);
  });
});

describe("申請驗證", () => {
  it("草稿允許缺資料", () => {
    const issues = validateDraft(
      { ...filled, taxId: null, siteName: null, declarationAccepted: false, formData: {} },
      cat01DefinitionV1,
    );
    expect(issues).toEqual([]);
  });

  it("缺附件不能送件", () => {
    const issues = validateSubmit(filled, cat01DefinitionV1, []);
    expect(issues.some((issue) => issue.path.startsWith("attachments."))).toBe(true);
  });

  it("未使用肉品時不必上傳肉品證書", () => {
    const definition = officialCategoryDefinition("CAT_01");
    const formData = {
      applyType: "halal_kitchen",
      mealBreakfast: true,
      certificateNameEn: "Star Kitchen",
      certificateAddressEn: "1 Demo Road",
      certificatePhone: "02-12345678",
      ownerName: "負責人",
      supervisorName: "主管",
      supervisorTitle: "經理",
      supervisorPhone: "0912000001",
      supervisorEmail: "lead@example.test",
      liaisonName: "窗口",
      liaisonTitle: "專員",
      liaisonPhone: "0912000002",
      liaisonEmail: "desk@example.test",
      managerName: "餐廳主管",
      managerTitle: "主管",
      chefName: "廚師",
      chefTitle: "主廚",
      usesMeat: "no",
      ingredientDetail: "咖哩雞飯：雞肉、洋蔥",
    };
    const issues = validateSubmit({ ...filled, formData }, definition, []);
    expect(issues.some((issue) => issue.path === "attachments.meat_certificate")).toBe(false);
    expect(issues.some((issue) => issue.path === "attachments.photo_environment")).toBe(true);
    expect(issues.some((issue) => issue.path === "attachments.menu_bilingual")).toBe(true);
    expect(issues.some((issue) => issue.path === "attachments.menu_drink_snack")).toBe(false);
    expect(issues.some((issue) => issue.path === "attachments.photo_shop_display")).toBe(false);
    expect(issues.some((issue) => issue.path === "attachments.check_menu")).toBe(false);
  });

  it("只勾飲品時只要飲品／點心附件", () => {
    const definition = officialCategoryDefinition("CAT_01");
    const formData = {
      applyType: "friendly_restaurant",
      mealDrink: true,
      certificateNameEn: "Tea House",
      certificateAddressEn: "2 Demo Road",
      certificatePhone: "02-87654321",
      ownerName: "負責人",
      supervisorName: "主管",
      supervisorTitle: "經理",
      supervisorPhone: "0912000001",
      supervisorEmail: "lead@example.test",
      liaisonName: "窗口",
      liaisonTitle: "專員",
      liaisonPhone: "0912000002",
      liaisonEmail: "desk@example.test",
      managerName: "餐廳主管",
      managerTitle: "主管",
      chefName: "廚師",
      chefTitle: "主廚",
      usesMeat: "no",
      ingredientDetailDrinkSnack: "紅茶：茶葉、糖",
    };
    const issues = validateSubmit({ ...filled, formData }, definition, []);
    expect(issues.some((issue) => issue.path === "attachments.menu_drink_snack")).toBe(true);
    expect(issues.some((issue) => issue.path === "attachments.menu_bilingual")).toBe(false);
    expect(issues.some((issue) => issue.path === "attachments.meat_certificate")).toBe(false);
  });
});

describe("狀態轉移", () => {
  it("複審補件後回到複審", () => {
    const supplement = resolveTransition({
      action: ApplicationAction.REQUEST_SUPPLEMENT,
      status: ApplicationStatus.SECOND_REVIEW,
      resumeStatus: null,
      role: UserRole.CASE_OFFICER,
      isAssignee: false,
      isSiteReviewer: true,
      hasAssignee: true,
    });
    expect(supplement.ok && supplement.toStatus).toBe(ApplicationStatus.NEED_SUPPLEMENT);
    const resubmit = resolveTransition({
      action: ApplicationAction.RESUBMIT,
      status: ApplicationStatus.NEED_SUPPLEMENT,
      resumeStatus: supplement.ok ? supplement.nextResumeStatus : null,
      role: UserRole.APPLICANT,
      isAssignee: false,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(resubmit.ok && resubmit.toStatus).toBe(ApplicationStatus.SUPPLEMENT_REVIEW);
    expect(resubmit.ok && resubmit.nextResumeStatus).toBe(ApplicationStatus.SECOND_REVIEW);
    const accepted = resolveTransition({
      action: ApplicationAction.ACCEPT_SUPPLEMENT,
      status: ApplicationStatus.SUPPLEMENT_REVIEW,
      resumeStatus: ApplicationStatus.SECOND_REVIEW,
      role: UserRole.CASE_OFFICER,
      isAssignee: false,
      isSiteReviewer: true,
      hasAssignee: true,
    });
    expect(accepted.ok && accepted.toStatus).toBe(ApplicationStatus.SECOND_REVIEW);
  });

  it("初審補件核可後進入複審，不退回初審", () => {
    const accepted = resolveTransition({
      action: ApplicationAction.ACCEPT_SUPPLEMENT,
      status: ApplicationStatus.SUPPLEMENT_REVIEW,
      resumeStatus: ApplicationStatus.INITIAL_REVIEW,
      role: UserRole.CASE_OFFICER,
      isAssignee: true,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(accepted.ok && accepted.toStatus).toBe(ApplicationStatus.SECOND_REVIEW);
  });

  it("管理員可對補件中案件退件結案", () => {
    const result = resolveTransition({
      action: ApplicationAction.REJECT,
      status: ApplicationStatus.NEED_SUPPLEMENT,
      resumeStatus: ApplicationStatus.INITIAL_REVIEW,
      role: UserRole.ADMIN,
      isAssignee: false,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(result.ok && result.toStatus).toBe(ApplicationStatus.REJECTED);
    const officer = resolveTransition({
      action: ApplicationAction.REJECT,
      status: ApplicationStatus.NEED_SUPPLEMENT,
      resumeStatus: ApplicationStatus.INITIAL_REVIEW,
      role: UserRole.CASE_OFFICER,
      isAssignee: true,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(officer.ok).toBe(false);
  });

  it("承辦可核定；業者不能", () => {
    const officer = resolveTransition({
      action: ApplicationAction.APPROVE,
      status: ApplicationStatus.FINAL_REVIEW,
      resumeStatus: null,
      role: UserRole.CASE_OFFICER,
      isAssignee: true,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(officer.ok && officer.toStatus).toBe(ApplicationStatus.APPROVED);
    const applicant = resolveTransition({
      action: ApplicationAction.APPROVE,
      status: ApplicationStatus.FINAL_REVIEW,
      resumeStatus: null,
      role: UserRole.APPLICANT,
      isAssignee: false,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(applicant.ok).toBe(false);
  });

  it("有複審階段的承辦可送複審通過，實際寫入仍由 API 檢查複審權限", () => {
    const result = resolveTransition({
      action: ApplicationAction.PASS_SECOND,
      status: ApplicationStatus.SECOND_REVIEW,
      resumeStatus: null,
      role: UserRole.CASE_OFFICER,
      isAssignee: true,
      isSiteReviewer: false,
      hasAssignee: true,
    });
    expect(result.ok && result.toStatus).toBe(ApplicationStatus.FINAL_REVIEW);
  });

  it("未承接案件可由承辦開始初審", () => {
    const result = resolveTransition({
      action: ApplicationAction.START_REVIEW,
      status: ApplicationStatus.SUBMITTED,
      resumeStatus: null,
      role: UserRole.CASE_OFFICER,
      isAssignee: false,
      isSiteReviewer: false,
      hasAssignee: false,
    });
    expect(result.ok && result.toStatus).toBe(ApplicationStatus.INITIAL_REVIEW);
  });
});

describe("客戶通知信", () => {
  it("補件與審查下一步各寫一封給客戶的信", () => {
    const supplement = customerNotice({
      action: ApplicationAction.REQUEST_SUPPLEMENT,
      applicationNo: "MF-2026-00901",
      toStatus: ApplicationStatus.NEED_SUPPLEMENT,
      publicComment: "請補菜單",
    });
    expect(supplement.type).toBe("SUPPLEMENT_REQUEST");
    expect(supplement.subject).toBe("請補充驗證申請資料");
    expect(supplement.body).toContain("MF-2026-00901");
    expect(supplement.body).toContain("請補菜單");

    const review = customerNotice({
      action: ApplicationAction.PASS_INITIAL,
      applicationNo: "MF-2026-00901",
      toStatus: ApplicationStatus.SECOND_REVIEW,
      publicComment: null,
    });
    expect(review.type).toBe("CASE_PROGRESS");
    expect(review.subject).toBe("驗證申請進入複審");
    expect(review.body).toContain("未複審");

    const custom = customerNotice({
      action: ApplicationAction.REQUEST_SUPPLEMENT,
      applicationNo: "MF-2026-00901",
      toStatus: ApplicationStatus.NEED_SUPPLEMENT,
      templates: [{ key: "supplement", subject: "請補資料", body: "案件 {applicationNo} 要補件。" }],
    });
    expect(custom.subject).toBe("請補資料");
    expect(custom.body).toBe("案件 MF-2026-00901 要補件。");
  });
});

describe("學習紀錄", () => {
  it("未登錄不算不合格，取消不計時數", () => {
    expect(
      buildLearningRecord({
        enrollmentStatus: EnrollmentStatus.CONFIRMED,
        attendanceStatus: AttendanceStatus.NOT_RECORDED,
        attendedMinutes: 0,
        requiredAttendanceMinutesSnapshot: 60,
      }).completion,
    ).toBe("PENDING");
    expect(
      buildLearningRecord({
        enrollmentStatus: EnrollmentStatus.CANCELLED,
        attendanceStatus: AttendanceStatus.PRESENT,
        attendedMinutes: 120,
        requiredAttendanceMinutesSnapshot: 60,
      }).countsTowardTotal,
    ).toBe(false);
  });

  it("線上觀看進度仍可標記內容完成，但不再擋測驗（信任制）", () => {
    expect(
      buildLearningRecord({
        enrollmentStatus: EnrollmentStatus.CONFIRMED,
        attendanceStatus: AttendanceStatus.NOT_RECORDED,
        attendedMinutes: 0,
        requiredAttendanceMinutesSnapshot: 0,
        delivery: "ONLINE",
        watchedSeconds: 39,
        videoDurationSeconds: 60,
      }).completion,
    ).toBe("PENDING");
    expect(
      buildLearningRecord({
        enrollmentStatus: EnrollmentStatus.CONFIRMED,
        attendanceStatus: AttendanceStatus.NOT_RECORDED,
        attendedMinutes: 0,
        requiredAttendanceMinutesSnapshot: 0,
        delivery: "ONLINE",
        watchedSeconds: 40,
        videoDurationSeconds: 60,
      }).completion,
    ).toBe("COMPLETED");
    const readyWithoutWatch = courseQuizState({
      enrollmentStatus: EnrollmentStatus.CONFIRMED,
      attendanceStatus: AttendanceStatus.NOT_RECORDED,
      delivery: "ONLINE",
      watchedSeconds: 0,
      videoDurationSeconds: 60,
      endsAtIso: "2099-01-01T00:00:00.000Z",
      nowIso: "2026-12-01T00:00:00.000Z",
      quizPassedAt: null,
      recognizedMinutes: 0,
    });
    expect(readyWithoutWatch.quizReady).toBe(true);
  });

  it("觀看進度不能一次跳到影片結尾", () => {
    expect(acceptWatchProgress({
      currentSeconds: 0,
      reportedSeconds: 60,
      videoDurationSeconds: 60,
      lastReportedAt: null,
      nowIso: "2026-10-12T08:00:00.000Z",
    })).toBe(2);
  });

  it("額滿不可報名", () => {
    const result = canEnroll({
      status: CourseStatus.PUBLISHED,
      registrationOpensAt: "2026-09-01T00:00:00.000Z",
      registrationClosesAt: "2026-10-01T00:00:00.000Z",
      capacity: 1,
      confirmedCount: 1,
      nowIso: "2026-09-28T02:00:00.000Z",
      existingStatus: null,
    });
    expect(result.ok).toBe(false);
  });

  it("送學員不可超過剩餘名額", () => {
    expect(canOccupyNomineeSeats({ capacity: 20, occupiedByOthers: 15, incomingCount: 5 }).ok).toBe(true);
    const over = canOccupyNomineeSeats({ capacity: 20, occupiedByOthers: 15, incomingCount: 6 });
    expect(over.ok).toBe(false);
  });
});

describe("證書與 CSV", () => {
  it("依台北日期判斷效期，不另存過期旗標", () => {
    expect(certificationValidity({ issuedOnDate: "2026-09-01", validUntilDate: "2026-09-27", today: "2026-09-28" }).label).toBe(
      "已逾效期",
    );
    expect(validateCertificationDates("2026-10-02", "2026-10-01")).toHaveLength(1);
    expect(certificateDefaultUntil("2026-11-23", 12)).toBe("2027-11-22");
    expect(isContractRenewalDue("2026-01-01T00:00:00.000Z", new Date("2026-11-23T00:00:00.000Z"), 60)).toBe(true);
    expect(isContractRenewalDue("2026-01-01T00:00:00.000Z", new Date("2026-11-23T00:00:00.000Z"), 30)).toBe(false);
    // 合約到期日優先於證書到期日；缺少合約日期才相容讀證書
    expect(resolveContractExpiresOn({
      signedAt: "2026-01-01T00:00:00.000Z",
      certificateValidUntil: "2027-01-29",
      plannedExpiresOn: "2027-12-20",
    })).toBe("2027-12-20");
    expect(resolveContractExpiresOn({ signedAt: "2026-01-01T00:00:00.000Z", certificateValidUntil: "2027-01-29" })).toBe("2027-01-29");
    expect(isContractOrCertificateRenewalDue({
      status: "SIGNED",
      signedAt: "2025-01-01T00:00:00.000Z",
      certificateValidUntil: "2027-01-29",
      plannedExpiresOn: "2027-02-10",
    }, new Date("2026-12-15T00:00:00.000Z"), 60)).toBe(true);
    expect(isCertificateRenewalDue({
      status: "SIGNED",
      certificateValidUntil: "2027-02-13",
    }, new Date("2026-12-15T00:00:00.000Z"), 60)).toBe(true);
    expect(isCertificateRenewalDue({
      status: "SIGNED",
      certificateValidUntil: "2027-02-14",
    }, new Date("2026-12-15T00:00:00.000Z"), 60)).toBe(false);
    expect(isCertificateRenewalDue({
      status: "SIGNED",
      certificateValidUntil: null,
    }, new Date("2026-12-15T00:00:00.000Z"), 60)).toBe(false);
  });

  it("續約證書起算須在前案效期之後", () => {
    expect(renewalCertificateStartIssue("2026-12-31", "2026-12-31")).toBe("續約證書核發日須在前案效期 2026-12-31 之後");
    expect(renewalCertificateStartIssue("2026-12-20", "2026-12-31")).toBe("續約證書核發日須在前案效期 2026-12-31 之後");
    expect(renewalCertificateStartIssue("2027-01-01", "2026-12-31")).toBeNull();
  });

  it("續約效期＝舊到期隔日接一年；未到起算日為尚未生效", () => {
    expect(dayAfterDateOnly("2026-12-30")).toBe("2026-12-31");
    expect(consecutiveValidityFromEnd("2026-12-30", 12)).toEqual({
      issuedOnDate: "2026-12-31",
      validUntilDate: "2027-12-30",
    });
    expect(certificationValidity({ issuedOnDate: "2026-12-31", validUntilDate: "2027-12-30", today: "2026-12-10" }).label).toBe(
      "尚未生效",
    );
    const term = consecutiveContractTerm("2026-01-01T00:00:00.000Z");
    expect(term?.previousEndsOn).toBe("2027-01-01");
    expect(term?.startsOn).toBe("2027-01-02");
    expect(term?.endsOn).toBe("2028-01-02");
  });

  it("問卷送出後仍列續約提醒，送出方案或完成後才結束", () => {
    const pending = {
      intentStatus: "PENDING_REMIND" as const,
      nextRemindOn: null,
      surveyStatus: "NONE" as const,
      resultingPaymentId: null,
      resultingApplicationId: null,
      completedAt: null,
    };
    expect(renewalCaseNeedsReminder(pending)).toBe(true);
    expect(renewalCaseListedOnReminder(pending)).toBe(true);
    const surveyed = { ...pending, intentStatus: "WILL_RENEW" as const, surveyStatus: "SUBMITTED" as const };
    expect(renewalCaseClosed(surveyed)).toBe(false);
    expect(renewalCaseListedOnReminder(surveyed)).toBe(true);
    const planSubmitted = { ...surveyed, resultingPaymentId: "22222222-2222-4222-8222-222222222222" };
    expect(renewalCaseClosed(planSubmitted)).toBe(true);
    expect(renewalCaseListedOnReminder(planSubmitted)).toBe(false);
    const completed = {
      ...surveyed,
      resultingApplicationId: "11111111-1111-4111-8111-111111111111",
      completedAt: "2026-12-20T00:00:00.000Z",
    };
    expect(renewalCaseClosed(completed)).toBe(true);
    expect(renewalCaseNeedsReminder(completed)).toBe(false);
  });

  it("續約結果區分進行中、已完成與未完成", () => {
    expect(resolveRenewalOutcome({})).toBe("NONE");
    expect(resolveRenewalOutcome({ surveyStatus: "SUBMITTED" })).toBe("IN_PROGRESS");
    expect(resolveRenewalOutcome({ successorApplicationId: "11111111-1111-4111-8111-111111111111" })).toBe("IN_PROGRESS");
    expect(resolveRenewalOutcome({ completedAt: "2026-12-20T00:00:00.000Z" })).toBe("COMPLETED");
    expect(resolveRenewalOutcome({ successorCertified: true })).toBe("COMPLETED");
    expect(resolveRenewalOutcome({ contractStatus: "RENEWED" })).toBe("COMPLETED");
    expect(resolveRenewalOutcome({ intentStatus: "DECLINED" })).toBe("DECLINED");
    expect(resolveRenewalOutcome({ contractStatus: "NOT_RENEWED" })).toBe("DECLINED");
  });

  it("避免 CSV 公式注入", () => {
    expect(sanitizeCsvCell("=1+1").startsWith("'")).toBe(true);
    expect(toCsv(["名稱"], [["=cmd"]])).toContain("'=cmd");
  });

  it("複審通過後 refill 會寫入立約頁民國年月日", async () => {
    const { refillContractBodyFields } = await import("./official-contract");
    const body = `
      <p>發出日期：</p>
      <section data-contract-parties="true" class="contract-parties">
        <p class="contract-parties-date">中華民國　　年　　月　　日</p>
      </section>
    `;
    const filled = refillContractBodyFields(body, {
      organizationName: "示範業者",
      taxId: "12345678",
      contractNo: "C-1",
      issuedOn: "2026-12-16",
      siteName: "場域",
      feeAmount: "1000",
      checkHalalKitchen: false,
      checkHalalRestaurant: false,
      checkMuslimFriendlyRestaurant: true,
      checkMealBreakfast: false,
      checkMealLunch: false,
      checkMealDinner: false,
      checkMealDrink: false,
      checkMealSnack: false,
      checkFullHalalKitchen: false,
      checkPartialKitchen: false,
      checkRestaurantRestroom: false,
      lodgingWithBreakfast: false,
      lodgingWithoutBreakfast: false,
      itemBreakfast: false,
      itemGuestRoom: false,
      checkExperience: false,
      checkExperienceWithFood: false,
      checkExperienceWithoutFood: false,
      checkEnvironment: false,
      checkShop: false,
      productFood: false,
      productNonFood: false,
      productCount1: false,
      productCount2: false,
      productCount3: false,
      productCount4: false,
      productCount5: false,
      productCount6: false,
      productCount7: false,
    });
    expect(filled).toContain("發出日期：2026-12-16");
    expect(filled).toContain("中華民國 115 年 12 月 16 日");
  });
});

describe("基礎教育訓練與專班", () => {
  it("門檻開啟時未通過不可申請", () => {
    expect(canStartVerificationApplication({ requireBasicBeforeApply: true, basicPassed: false }).ok).toBe(false);
    expect(canStartVerificationApplication({ requireBasicBeforeApply: true, basicPassed: true }).ok).toBe(true);
    expect(canStartVerificationApplication({ requireBasicBeforeApply: false, basicPassed: false }).ok).toBe(true);
  });

  it("原物料明細表格欄位可解析與驗證", () => {
    const definition = officialCategoryDefinition("CAT_01");
    const field = definition.fields.find((item) => item.key === "ingredientDetail");
    expect(field?.inputType).toBe("table");
    expect(field?.columns?.some((column) => column.key === "dishName")).toBe(true);
    const ok = validateDraft(
      {
        ...filled,
        formData: {
          mealBreakfast: true,
          ingredientDetail: [
            { mealType: "breakfast", dishName: "白飯", ingredients: "米、水", note: "" },
          ],
        },
      },
      definition,
    );
    expect(ok.filter((item) => item.path === "formData.ingredientDetail")).toEqual([]);
    const bad = validateDraft(
      {
        ...filled,
        formData: {
          mealBreakfast: true,
          ingredientDetail: [
            { mealType: "nope", dishName: "白飯", ingredients: "米、水", note: "" },
          ],
        },
      },
      definition,
    );
    expect(bad.some((item) => item.path === "formData.ingredientDetail")).toBe(true);
  });

  it("formDataFromOrganization 帶入證書電話／負責人／營業登記", async () => {
    const { formDataFromOrganization } = await import("../schemas/organization");
    const definition = {
      fields: [
        { key: "certificatePhone" },
        { key: "ownerName" },
        { key: "registeredName" },
        { key: "registeredAddress" },
        { key: "certificateNameEn" },
      ],
    };
    const seeded = formDataFromOrganization(definition, {
      organizationNameEn: "Demo Co",
      contactPhone: "02-1111-2222",
      contactName: "王小明",
      businessRegistrationName: "王記商行",
      businessRegistrationAddress: "台北市一路 1 號",
    }, { ownerName: "已有值" });
    expect(seeded.certificatePhone).toBe("02-1111-2222");
    expect(seeded.ownerName).toBe("已有值");
    expect(seeded.registeredName).toBe("王記商行");
    expect(seeded.registeredAddress).toBe("台北市一路 1 號");
    expect(seeded.certificateNameEn).toBe("Demo Co");
  });

  it("必做模組與測驗分數", () => {
    expect(requiredModulesComplete({ requiredModuleIds: ["a", "b"], completedModuleIds: ["a"] })).toBe(false);
    expect(requiredModulesComplete({ requiredModuleIds: ["a", "b"], completedModuleIds: ["b", "a"] })).toBe(true);
    // every([]) 語意為 true；沒有必做教材時不限制申請
    expect(requiredModulesComplete({ requiredModuleIds: [], completedModuleIds: [] })).toBe(true);
    expect(basicGateModuleIds([
      { id: "a", isRequired: false, youtubeUrl: "https://youtu.be/x" },
      { id: "b", isRequired: true, youtubeUrl: "https://youtu.be/y" },
    ])).toEqual(["b"]);
    expect(basicGateModuleIds([
      { id: "a", isRequired: false, youtubeUrl: "https://youtu.be/x" },
      { id: "b", isRequired: false, youtubeUrl: "" },
    ])).toEqual([]);
    // 無門檻模組 → 空陣列；呼叫端應視為 requiredComplete（不永久卡住）
    expect(basicGateModuleIds([])).toEqual([]);
    expect(basicGateModuleIds([
      { id: "a", isRequired: false, youtubeUrl: "" },
      { id: "b", isRequired: false, youtubeUrl: "   " },
    ])).toEqual([]);
    const scored = scoreBasicQuiz(
      [
        { id: "q1", correctIndex: 1, options: ["x", "y"] },
        { id: "q2", correctIndex: 0, options: ["a", "b"] },
      ],
      [
        { questionId: "q1", selectedIndex: 1 },
        { questionId: "q2", selectedIndex: 1 },
      ],
    );
    expect(scored.scorePercent).toBe(50);
    expect(quizPassed(80, 80)).toBe(true);
    expect(quizPassed(79, 80)).toBe(false);
  });

  it("抽題與題庫上傳解析", () => {
    const pool = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }];
    expect(drawRandomQuestions(pool, 3, () => 0)).toHaveLength(3);
    expect(quizPassedByCount(4, 4)).toBe(true);
    expect(quizPassedByCount(3, 4)).toBe(false);
    expect(basicWatchPassSeconds(100, 80)).toBe(80);
    expect(basicWatchPassSeconds(10, 80)).toBe(Number.POSITIVE_INFINITY);
    const csv = parseQuestionBankUpload("題目,選項,正解\n示範題,甲|乙|丙,1");
    expect(csv.error).toBeUndefined();
    expect(csv.rows[0]?.correctIndex).toBe(1);
    expect(validateTrainingPolicy({ requireBasicBeforeApply: true, quizDrawCount: 5, quizPassCount: 6, courseQuizDrawCount: 5, courseQuizPassCount: 4, privateRequestMinHeadcount: 20 }).some((issue) => issue.path === "quizPassCount")).toBe(true);
  });

  it("專班人數與政策驗證", () => {
    expect(validateTrainingPolicy({ requireBasicBeforeApply: true, quizDrawCount: 5, quizPassCount: 4, courseQuizDrawCount: 5, courseQuizPassCount: 4, privateRequestMinHeadcount: 20 })).toEqual([]);
    expect(validateCompanyTrainingRequest({
      headcount: 19,
      minHeadcount: 20,
      preferredStartsOn: "2026-12-01",
      preferredEndsOn: "2026-12-02",
      delivery: "ONLINE",
      location: "",
      note: "",
    }).some((issue) => issue.path === "headcount")).toBe(true);
    expect(validateCompanyTrainingRequest({
      headcount: 20,
      minHeadcount: 20,
      preferredStartsOn: "2026-12-01",
      preferredEndsOn: "2026-12-02",
      delivery: "ONLINE",
      location: "",
      note: "",
    })).toEqual([]);
  });
});

describe("示範資料", () => {
  it("線下課程結束後才能測驗，通過後才保留認可時數", () => {
    const waiting = courseQuizState({
      enrollmentStatus: EnrollmentStatus.CONFIRMED,
      attendanceStatus: AttendanceStatus.NOT_RECORDED,
      delivery: "OFFLINE",
      endsAtIso: "2099-01-01T00:00:00.000Z",
      nowIso: "2026-11-23T00:00:00.000Z",
      quizPassedAt: null,
      recognizedMinutes: 0,
    });
    expect(waiting.quizReady).toBe(false);
    const ready = courseQuizState({
      enrollmentStatus: EnrollmentStatus.CONFIRMED,
      attendanceStatus: AttendanceStatus.NOT_RECORDED,
      delivery: "OFFLINE",
      endsAtIso: "2026-10-20T00:00:00.000Z",
      nowIso: "2026-11-23T00:00:00.000Z",
      quizPassedAt: null,
      recognizedMinutes: 0,
    });
    expect(ready.quizReady).toBe(true);
    const passed = courseQuizState({
      enrollmentStatus: EnrollmentStatus.CONFIRMED,
      attendanceStatus: AttendanceStatus.PRESENT,
      delivery: "OFFLINE",
      endsAtIso: "2026-10-20T00:00:00.000Z",
      nowIso: "2026-11-23T00:00:00.000Z",
      quizPassedAt: "2026-11-01T00:00:00.000Z",
      recognizedMinutes: 360,
    });
    expect(passed.quizPassed).toBe(true);
    expect(passed.recognizedMinutes).toBe(360);
  });

  it("含 8 家業者、7 門課程，且標籤覆蓋角色與狀態", () => {
    const data = buildDemoDataset();
    expect(data.organizations).toHaveLength(8);
    expect(data.applications).toHaveLength(14);
    expect(data.courses).toHaveLength(7);
    expect(data.basicModules.length).toBeGreaterThanOrEqual(2);
    expect(data.basicQuestions.length).toBeGreaterThanOrEqual(3);
    expect(data.trainingPolicy?.privateRequestMinHeadcount).toBe(20);
    expect(data.users.filter((user) => user.role === UserRole.ADMIN)).toHaveLength(1);
    expect(data.users.filter((user) => user.role === UserRole.CASE_OFFICER)).toHaveLength(3);
    expect(Object.keys(applicationStatusLabels).length).toBe(Object.values(ApplicationStatus).length);
    expect(Object.keys(userRoleLabels).length).toBe(Object.values(UserRole).length);
  });
});

describe("商店五項與旅行社兩條路線", () => {
  const staff = {
    certificateNameEn: "Demo Store",
    certificateAddressEn: "1 Demo Road",
    certificatePhone: "02-12345678",
    ownerName: "負責人",
    companyScale: "小型",
    supervisorName: "主管",
    supervisorTitle: "經理",
    supervisorPhone: "0912000001",
    supervisorEmail: "lead@example.test",
    liaisonName: "窗口",
    liaisonTitle: "專員",
    liaisonPhone: "0912000002",
    liaisonEmail: "desk@example.test",
  };

  it("商店草稿可少於五項，送件要五項且空行不計", () => {
    const definition = officialCategoryDefinition("CAT_04");
    const one = { ...filled, formData: { ...staff, productDetail: "驗收米果" } };
    expect(validateDraft(one, definition).some((issue) => issue.path === "formData.productDetail")).toBe(false);
    expect(validateSubmit(one, definition, []).some((issue) => issue.message.includes("至少填寫 5 項"))).toBe(true);
    expect(storeProductIssues("驗收米果\n\n  \n茶餅").length).toBe(1);
    expect(storeProductIssues(" 米果 \n茶餅\n餅乾\n果汁\n豆乳").length).toBe(0);
    expect(validateSubmit({
      ...filled,
      formData: { ...staff, productDetail: "米果\n茶餅\n餅乾\n果汁\n豆乳" },
    }, definition, []).some((issue) => issue.path === "formData.productDetail")).toBe(false);
  });

  it("旅行社須兩條各有中英文，同一路線分行不算兩條", () => {
    expect(travelItineraryIssues("宜蘭到羅東").some((issue) => issue.message.includes("中文和英文"))).toBe(true);
    expect(travelItineraryIssues("宜蘭到羅東 Yilan to Luodong").some((issue) => issue.message.includes("兩條"))).toBe(true);
    expect(travelItineraryIssues("宜蘭到羅東\n礁溪到頭城").some((issue) => issue.message.includes("中文和英文"))).toBe(true);
    expect(travelItineraryIssues("宜蘭到羅東\nYilan to Luodong").some((issue) => issue.message.includes("兩條"))).toBe(true);
    expect(travelItineraryIssues("宜蘭到羅東 Yilan to Luodong\n\n礁溪到頭城 Jiaoxi to Toucheng")).toEqual([]);
    expect(travelItineraryIssues("宜蘭到羅東\nYilan to Luodong\n礁溪到頭城\nJiaoxi to Toucheng")).toEqual([]);
    const definition = officialCategoryDefinition("CAT_05");
    const issues = validateSubmit({
      ...filled,
      formData: { ...staff, itineraryDetail: "宜蘭到羅東" },
    }, definition, []);
    expect(issues.filter((issue) => issue.path === "formData.itineraryDetail")).toHaveLength(1);
  });

  it("管理端複審顯示未核複審，共用標籤仍保留未複審", () => {
    expect(applicationStatusLabels.SECOND_REVIEW.label).toBe("未複審");
    expect(adminApplicationStatusLabel("SECOND_REVIEW").label).toBe("未核複審");
    expect(adminApplicationStatusLabel("FINAL_REVIEW").label).toBe("未核複審");
    expect(adminApplicationStatusLabel("SECOND_REVIEW").tone).toBe(adminApplicationStatusLabel("FINAL_REVIEW").tone);
    expect(adminApplicationStatusLabel("SUBMITTED").label).toBe("未初審");
  });
});

describe("補件勾選", () => {
  it("申請類別不能要求補件", () => {
    const targets = reviewTargets(cat01DefinitionV1);
    expect(targets.some((item) => item.key === "applicationDescription" || item.label === "申請說明")).toBe(false);
    const blocked = checkFieldReviews(ApplicationAction.REQUEST_SUPPLEMENT, targets, [
      { key: "category", needsSupplement: true, publicComment: "請改類別", internalNote: "" },
    ]);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.message).toBe("申請類別不能要求補件");
    const allowed = checkFieldReviews(ApplicationAction.REQUEST_SUPPLEMENT, targets, [
      { key: "organizationName", needsSupplement: true, publicComment: "請補單位名稱", internalNote: "" },
    ]);
    expect(allowed.ok).toBe(true);
  });

  it("歷史申請說明審查鍵不擋複審，未知鍵仍拒絕", () => {
    const targets = reviewTargets(cat01DefinitionV1);
    const historical = checkFieldReviews(ApplicationAction.PASS_SECOND, targets, [
      { key: "applicationDescription", needsSupplement: false, publicComment: "", internalNote: "" },
      { key: "organizationName", needsSupplement: false, publicComment: "", internalNote: "" },
    ]);
    expect(historical.ok).toBe(true);
    const unknown = checkFieldReviews(ApplicationAction.PASS_SECOND, targets, [
      { key: "meal_kitchen_01", needsSupplement: false, publicComment: "", internalNote: "" },
    ]);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.message).toBe("有不屬於這份表單的審查項目");
    const leftoverOnly = checkFieldReviews(ApplicationAction.REQUEST_SUPPLEMENT, targets, [
      { key: "applicationDescription", needsSupplement: true, publicComment: "請補說明", internalNote: "" },
    ]);
    expect(leftoverOnly.ok).toBe(false);
    if (!leftoverOnly.ok) expect(leftoverOnly.message).toBe("請勾選要補件的項目");
    const siteRound = checkFieldReviews(ApplicationAction.REQUEST_SUPPLEMENT, targets, [
      { key: "applicationDescription", needsSupplement: false, publicComment: "", internalNote: "內部" },
    ], { siteReviewSupplement: true });
    expect(siteRound.ok).toBe(true);
  });
});
