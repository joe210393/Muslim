import {
  APP_NAME,
  ApplicationAction,
  ApplicationStatus,
  ConfigurationStatus,
  AttendanceStatus,
  CourseStatus,
  DEMO_CONTACT_EMAIL,
  DEMO_PASSWORD,
  EnrollmentStatus,
  FILE_POLICY,
  NotificationJobStatus,
  NotificationType,
  UserRole,
  PLATFORM_FEATURES,
  STAFF_FEATURES,
  defaultFeatureEnabled,
  acceptWatchProgress,
  auditCategoryOf,
  auditRetentionCutoff,
  buildDemoDataset,
  categoryBlueprints,
  OFFICIAL_SERVICE_PLANS_2026,
  PRODUCT_PLAN_RENAMES,
  RETIRED_OFFICIAL_SERVICE_PLAN_NAMES,
  officialCategoryDefinition,
  buildLearningRecord,
  canCancelEnrollment,
  courseCompletionNomineesWriteSchema,
  courseQuizInviteRedeemSchema,
  courseQuizInviteSendSchema,
  resolveInvitePassCount,
  courseQuizState,
  drawRandomQuestions,
  quizMailEnterSchema,
  quizMailInviteSendSchema,
  quizMailStartSchema,
  quizMailSubmitSchema,
  evaluateCertificateEligibility,
  maxCompletionNomineesForDelivery,
  TRAINING_GENERAL_CATEGORY_ID,
  TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY,
  quizPassedByCount,
  scoreBasicQuiz,
  detectCourseVideo,
  onlinePassSeconds,
  withdrawState,
  canEditApplicationContent,
  canEnroll,
  canOccupyNomineeSeats,
  canViewApplication,
  commentRequirement,
  customerNotice,
  siteResultPublishedToApplicant,
  formatSiteReviewSchedule,
  resolveSiteReviewAt,
  DEFAULT_MAIL_TEMPLATES,
  renewalNotice,
  isMailTemplateKey,
  mailSendSchema,
  mailTemplateWriteSchema,
  isContractOrCertificateRenewalDue,
  resolveContractExpiresOn,
  plannedStartsOnFromFill,
  plannedExpiresOnFromFill,
  contractCertificateTermMismatch,
  contractFillSnapshotSchema,
  contractTermDateIssue,
  refillContractBodyFields,
  taipeiDateString,
  resolveRenewalOutcome,
  daysUntilContractExpiry,
  daysUntilDateOnly,
  CONTRACT_RENEWAL_WINDOW_DAYS,
  checkFieldReviews,
  isSiteReviewSupplementRound,
  siteReviewSupplementPublicComment,
  SECOND_REVIEW_FORMS,
  reviewTargets,
  ATTACHMENT_MIME_TYPES,
  detectAttachmentSignature,
  detectFileSignature,
  formatByteLimit,
  isAttachmentMimeType,
  formatApplicationNo,
  minutesToHourLabel,
  pageMeta,
  applyTypeForWizardCard,
  baseVerificationCategoryCode,
  categoryStaffLookupKeys,
  categoryStaffToFormData,
  CONTRACT_CHECK_KEYS,
  formDataFromOrganization,
  formDataFromVerificationChecks,
  productApplyTypeFromPlanName,
  productFormNamesFromItems,
  resolveApplicationCategoryCode,
  emptyMuslimTeam,
  kindFromOrganizationDocumentLabel,
  labelForOrganizationDocumentKind,
  muslimTeamSchema,
  normalizeCategoryStaffMap,
  normalizeMuslimTeam,
  organizationDocumentLabelSchema,
  organizationPatchSchema,
  validateCategoryStaffForCode,
  attachmentIsVisible,
  parseCategoryDefinition,
  siteCheckAcknowledged,
  siteCheckItemSigned,
  SECOND_REVIEW_META_KEYS,
  applyInspectionDateWrite,
  applySiteReviewItemWrites,
  isOfficialSecondReviewItemKey,
  isSecondReviewMetaKey,
  selectSecondReviewForms,
  usesLegacyAttachmentSiteChecks,
  remainingSeats,
  resolveTransition,
  sha256Hex,
  snapshotPayload,
  taipeiYear,
  validateAttendance,
  validateCourseDraft,
  validateDraft,
  validateSubmit,
  canonicalApplicationContent,
  extraInviteQuota,
  extraRosterMembers,
  findInvitesForMember,
  requiredRosterMembers,
  duplicateRosterEmailIssues,
  syncRequiredRosterFromStaff,
  planWizardCardNeedsKitchenStaff,
  planWizardCardNeedsLodgingStaff,
  normalizeRosterEmail,
  quizMailRetakeSendSchema,
  quizMailCopyLinkSchema,
  quizCopyLinkAction,
  latestOpenQuizCopyInvite,
  certificationValidity,
  consecutiveValidityFromEnd,
  renewalCertificateStartIssue,
  validateCertificationDates,
  toCsv,
  reportFieldsFor,
  countReportValues,
  reportPreviewSchema,
  reportSelectionsSchema,
  reportSectionsCsv,
  sourceLabel,
  applicationStatusLabels,
  enrollmentStatusLabels,
  attendanceStatusLabels,
  contractStatusLabels,
  DEFAULT_CONTRACT_BODY,
  DEFAULT_CONTRACT_TITLE,
  ensureContractHtml,
  upgradeOfficialContractRemittance,
  prepareBlankIssuedContractBody,
  ensureIssuedContractRemittance,
  buildCertificateFillValues,
  fillCertificateHtml,
  findCertificateTemplateDef,
  matchCertificateTemplates,
  needsProductAnnex,
  parseProductAnnex,
  productAnnexFromFormData,
  productAnnexWrapsForIssue,
  parseCsv,
  rowsToObjects,
  officialExamBlockReason,
  applicantVisiblePublicComment,
  type CertificateTemplateKey,
  type DemoDataset,
} from "@mf/contracts";
import { ClientError, type Services } from "../services/types";
import { signatureHasContinuousInk } from "../lib/signature-ink";
import {
  accessSettings,
  adminContracts,
  adminSite,
  contractDocument,
  contractSealReturnDocument,
  contractOf,
  createInitialPlatform,
  assertMockServiceUnlocked,
  mockOrganizationPipelineUnlocked,
  confirmReconciliation,
  saveAccountingContractDraft,
  confirmAccountingContract,
  sendAccountingNotice,
  confirmTrainingReconciliation,
  createPlan,
  createWizardCategory,
  deletePlan,
  deleteWizardCategory,
  issueTrainingPayment,
  listWizardCategories,
  markPaidPending,
  paymentDesk,
  paymentReceipt,
  extendPaymentDue,
  reviewPayment,
  uploadPaymentReceipt,
  recordPayment,
  myPayments,
  trainingPaymentDesk,
  removePlanImage,
  selectPlan,
  selectPlans,
  selectPlanWizard,
  updatePlan,
  updateWizardCategory,
  uploadPlanImage,
  adminEntries,
  createEntry,
  deleteEntry,
  ensureAccountFeatures,
  ensureCertificateTemplates,
  ensureEditorial,
  ensureOperationSetting,
  readOperationSetting,
  readCaseInfoCopy,
  readAdminCaseInfoCopy,
  saveCaseInfoCopy,
  readSystemConnection,
  saveSystemConnection,
  saveOperationSetting,
  fixHalalSpelling,
  grantAccountFeatures,
  hasFeature,
  repairDemoStaffFeatures,
  createTemplate,
  createTemplateVersion,
  activateTemplate,
  getContractSeals,
  issueContract,
  recallContract,
  reviseContract,
  listCertificateTemplates,
  listIssuableOrganizations,
  listTemplates,
  myContracts,
  publicSite,
  rememberFile,
  renderCertificateBrowserPdf,
  uploadCertificateLogo,
  uploadCertificateSignature,
  uploadContractSeal,
  updateSealPositions,
  updateEntry,
  recordRenewal,
  saveCertificateTemplate,
  saveSite,
  saveTemplate,
  uploadSignedContractPdf,
  confirmContractSeal,
  returnContractSeal,
  updateFeature,
  updateIntegration,
  uploadEntryImage,
  uploadSiteImage,
  presentPayment,
  type PlatformState,
} from "./platform";
import { assertCanApply, ensureTrainingData, trainingDesk } from "./training-desk";
import { adminSitePages, createSitePage, deleteSitePage, publicSitePages, publishSitePage, reorderSitePages, updateSitePage } from "./site-pages";
import {
  adminGetRenewalCase,
  decideRenewalIntent,
  getRenewalCase,
  listAdminRenewalCases,
  listRenewalCases,
  saveRenewalSurvey,
} from "./renewals";
import {
  createMockSurveyQuestion,
  deleteMockSurveyQuestion,
  exportMockSurveyCsv,
  getMockRenewalSurveyDefinition,
  listMockSurveyQuestions,
  listMockSurveyResponses,
  mockSurveyDataTable,
  saveMockRenewalSurveyDefinition,
  updateMockSurveyQuestion,
} from "./surveys";
import { paymentHasActiveApplication, pickContractForPayment } from "../lib/desk-counts";
import type { ApplicationListItem, PaymentItem } from "@mf/contracts";

type State = {
  data: DemoDataset;
  digests: Record<string, string>;
  sequence: number;
  imports: Array<{ id: string; type: "ORGANIZATIONS" | "APPLICATION_DRAFTS"; status: string; rows: { rowNumber: number; ok: boolean; messages: string[]; preview: Record<string, string> }[]; records: Record<string, string>[]; ready: boolean; commitKey?: string; committed?: number }>;
  resetTokens: Array<{ token: string; userId: string; expiresAt: string; used: boolean }>;
  platform: PlatformState;
};

const KEY = "mf-demo-state-v3";

function ensureSiteReview(state: State) {
  for (const app of state.data.applications) {
    app.siteReviewerId ??= null;
    app.siteReviewScheduledAt ??= null;
    if (!Array.isArray(app.siteChecks)) app.siteChecks = [];
    const pastInitial =
      app.status === ApplicationStatus.SECOND_REVIEW ||
      app.status === ApplicationStatus.FINAL_REVIEW ||
      app.status === ApplicationStatus.APPROVED ||
      app.status === ApplicationStatus.REJECTED ||
      ((app.status === ApplicationStatus.NEED_SUPPLEMENT || app.status === ApplicationStatus.SUPPLEMENT_REVIEW) && app.resumeStatus !== ApplicationStatus.INITIAL_REVIEW && app.resumeStatus !== null);
    if (pastInitial && !app.siteReviewerId && app.assignedToId) app.siteReviewerId = app.assignedToId;
    if (pastInitial && app.siteReviewerId && !app.siteReviewScheduledAt) {
      app.siteReviewScheduledAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    }
  }
  for (const item of state.data.attachments) item.capturedOnSite ??= false;
}

const categoryFormDrafts = new Map<string, ReturnType<typeof parseCategoryDefinition>>();

function attachmentLimits(state: State) {
  const row = ensureOperationSetting(state.platform);
  const maxFileBytes = row.attachmentMaxBytes ?? 10 * 1024 * 1024;
  return { maxFileBytes, maxApplicationBytes: Math.max(FILE_POLICY.maxApplicationBytes, maxFileBytes) };
}

function ensureOfficialProductPlans(state: State) {
  const now = new Date().toISOString();
  for (const rename of PRODUCT_PLAN_RENAMES) {
    const from = state.platform.plans.find((item) => item.name === rename.from);
    if (!from) continue;
    const target = state.platform.plans.find((item) => item.name === rename.to);
    if (target) {
      from.isActive = false;
      from.updatedAt = now;
      continue;
    }
    const seed = OFFICIAL_SERVICE_PLANS_2026.find((item) => item.name === rename.to);
    from.name = rename.to;
    from.categoryCode = "CAT_02";
    from.isActive = true;
    from.updatedAt = now;
    if (seed) {
      from.description = seed.description;
      from.amount = seed.amount;
      from.wizardCardId = seed.wizardCardId;
      from.sizeMatch = seed.sizeMatch;
    }
  }
  for (const seed of OFFICIAL_SERVICE_PLANS_2026.filter((item) => item.categoryCode === "CAT_02")) {
    if (state.platform.plans.some((item) => item.name === seed.name)) continue;
    state.platform.plans.push({
      id: crypto.randomUUID(),
      name: seed.name,
      amount: seed.amount,
      description: seed.description,
      paymentUrl: "",
      isActive: true,
      categoryCode: seed.categoryCode,
      wizardCardId: seed.wizardCardId,
      sizeMatch: seed.sizeMatch,
      version: 1,
      updatedAt: now,
      images: [],
      visibleUserIds: [],
    });
  }
  for (const name of RETIRED_OFFICIAL_SERVICE_PLAN_NAMES) {
    for (const plan of state.platform.plans) {
      if (plan.name === name) {
        plan.isActive = false;
        plan.updatedAt = now;
      }
    }
  }
}

function ensureOfficialCategories(state: State) {
  const now = new Date().toISOString();
  const legacy = state.data.categories.find((item) => item.code === "CAT_01");
  if (legacy) {
    legacy.code = "CAT_01F";
    legacy.name = "穆斯林友善餐廳";
    legacy.description = "部分菜單為 Halal，廚具設備與 Halal 備餐有區隔。";
    legacy.displayOrder = 3;
    (legacy as { wizardCardId?: string | null }).wizardCardId = "frest";
  }
  for (const blueprint of categoryBlueprints) {
    let category = state.data.categories.find((item) => item.code === blueprint.code);
    if (!category) {
      category = {
        id: crypto.randomUUID(),
        code: blueprint.code,
        name: blueprint.name,
        description: blueprint.description,
        isActive: true,
        displayOrder: blueprint.displayOrder,
        wizardCardId: blueprint.wizardCardId,
      };
      state.data.categories.push(category);
      state.data.formVersions.push({
        id: crypto.randomUUID(),
        categoryId: category.id,
        version: 1,
        configurationStatus: ConfigurationStatus.CONFIRMED,
        definition: officialCategoryDefinition(blueprint.code),
        createdAt: now,
      });
      continue;
    }
    category.name = blueprint.name;
    category.description = blueprint.description;
    category.displayOrder = blueprint.displayOrder;
    (category as { wizardCardId?: string | null }).wizardCardId = blueprint.wizardCardId;
    const versions = state.data.formVersions.filter((item) => item.categoryId === category.id);
    const parsed = versions.flatMap((item) => {
      try { return [parseCategoryDefinition(item.definition)]; } catch { return []; }
    });
    const hasForm = parsed.some((definition) => definition.fields.some((field) => field.key === "certificateNameEn"));
    const newest = [...versions].sort((a, b) => b.version - a.version)[0];
    let newestHasApplicantChecklist = false;
    if (newest) {
      try {
        newestHasApplicantChecklist = parseCategoryDefinition(newest.definition).attachmentRequirements.some((item) => item.group === "checklist");
      } catch {
        newestHasApplicantChecklist = false;
      }
    }
    let newestDefinition = null as ReturnType<typeof parseCategoryDefinition> | null;
    if (newest) {
      try { newestDefinition = parseCategoryDefinition(newest.definition); } catch { newestDefinition = null; }
    }
    const hasFixedForm = (() => {
      if (!newestDefinition) return false;
      if (newestDefinition.fields.some((field) => ["scopeKitchen", "mealBreakfast", "lodgingBreakfast", "scopeShop", "scopeEnvironment", "activityWithFood"].includes(field.key))) {
        return false;
      }
      if (blueprint.code === "CAT_01K" || blueprint.code === "CAT_01R" || blueprint.code === "CAT_01F") {
        return newestDefinition.fields.some((field) => field.key === "applyType")
          && newestDefinition.fields.some((field) => field.key === "mealBreakfast")
          && newestDefinition.attachmentRequirements.some((item) => item.key === "menu_drink_snack")
          && !newestDefinition.fields.some((field) => field.key === "mealMain")
          && newestDefinition.fields.some((field) => field.key === "ingredientDetail" && field.inputType === "table");
      }
      if (blueprint.code === "CAT_03") {
        return newestDefinition.fields.some((field) => field.key === "applyType"
          && field.options?.some((option) => option.value === "with_breakfast"))
          && newestDefinition.fields.some((field) => field.key === "ingredientDetail" && field.inputType === "table");
      }
      if (blueprint.code === "CAT_02") {
        return newestDefinition.attachmentRequirements.some((item) => item.key === "halal_team_list")
          && newestDefinition.fields.some((field) => field.key === "productNameZh1")
          && newestDefinition.fields.some((field) => field.key === "applyType" && field.options?.some((option) => option.value === "food"));
      }
      if (blueprint.code === "CAT_04") return newestDefinition.attachmentRequirements.some((item) => item.key === "photo_shop_display");
      if (blueprint.code === "CAT_05") return newestDefinition.attachmentRequirements.some((item) => item.key === "itinerary_files");
      if (blueprint.code === "CAT_06") return newestDefinition.attachmentRequirements.some((item) => item.key === "photo_prayer_restroom");
      if (blueprint.code === "CAT_07") return newestDefinition.attachmentRequirements.some((item) => item.key === "photo_activity_set");
      return true;
    })();
    if (hasForm && !newestHasApplicantChecklist && hasFixedForm) continue;
    const nextVersion = versions.reduce((max, item) => Math.max(max, item.version), 0) + 1;
    state.data.formVersions.push({
      id: crypto.randomUUID(),
      categoryId: category.id,
      version: nextVersion,
      configurationStatus: ConfigurationStatus.CONFIRMED,
      definition: officialCategoryDefinition(blueprint.code),
      createdAt: now,
    });
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mf-demo", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("kv");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet(): Promise<State | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("kv").objectStore("kv").get(KEY);
    request.onsuccess = () => resolve((request.result as State | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function idbSet(state: State) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction("kv", "readwrite").objectStore("kv").put(state, KEY);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function actorOf(state: State) {
  const id = sessionStorage.getItem("mf-demo-user");
  const user = state.data.users.find((item) => item.id === id);
  if (!user || !user.isActive) return null;
  return user;
}

function requireActor(state: State) {
  const actor = actorOf(state);
  if (!actor) throw new ClientError("請先登入", { status: 401, code: "UNAUTHENTICATED" });
  return actor;
}

function publicUser(state: State, user: DemoDataset["users"][number]) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    organizationId: user.organizationId,
    isActive: user.isActive,
    featureKeys: state.platform.features.filter((item) => item.userId === user.id && item.enabled).map((item) => item.featureKey),
  };
}

const MOCK_ORG_DOC_REQUIREMENT_KEYS: Record<"BUSINESS_REGISTRATION" | "INDUSTRY_LICENSE" | "OTHER", string[]> = {
  BUSINESS_REGISTRATION: ["registration_copy", "business_registration"],
  // operating_license＝廚房／餐廳；lodging_license＝旅宿；trade_license＝商店／旅行社／環境／體驗
  INDUSTRY_LICENSE: ["operating_license", "lodging_license", "trade_license"],
  OTHER: [],
};

function ensureMockOrganizationDocumentAttachments(state: State, applicationId: string, organizationId: string, definition: ReturnType<typeof parseCategoryDefinition>) {
  const allowed = new Set(definition.attachmentRequirements.map((item) => item.key));
  const have = new Set(
    state.data.attachments
      .filter((item) => item.applicationId === applicationId && !item.removedAt && !item.capturedOnSite)
      .map((item) => item.requirementKey),
  );
  const docs = (state.platform.organizationDocuments ?? []).filter(
    (item) => item.organizationId === organizationId && (item.kind === "BUSINESS_REGISTRATION" || item.kind === "INDUSTRY_LICENSE"),
  );
  const now = new Date().toISOString();
  for (const doc of docs) {
    const kind = (doc.kind ?? "OTHER") as keyof typeof MOCK_ORG_DOC_REQUIREMENT_KEYS;
    for (const key of MOCK_ORG_DOC_REQUIREMENT_KEYS[kind] ?? []) {
      if (!allowed.has(key) || have.has(key)) continue;
      state.data.attachments.push({
        id: crypto.randomUUID(),
        applicationId,
        fileId: doc.fileId,
        requirementKey: key,
        capturedOnSite: false,
        createdAt: now,
        removedAt: null,
      });
      have.add(key);
    }
  }
}

function mockApplicationContractFields(state: State, app: DemoDataset["applications"][number], viewer: DemoDataset["users"][number]) {
  const staff = viewer.role !== UserRole.APPLICANT;
  const contract = state.platform.contracts.find((item) => item.applicationId === app.id && item.status !== "VOID") ?? null;
  if (!contract || (!staff && contract.status === "PREPARED")) {
    return {
      contractId: null,
      contractNo: null,
      contractStatus: null,
      contractIssuedOn: null,
      contractStartsOn: null,
      contractExpiresOn: null,
      contractContentRevision: null,
      termMismatch: false,
    };
  }
  const fill = contractFillSnapshotSchema.safeParse(contract.fill);
  const contractStartsOn = fill.success ? plannedStartsOnFromFill(fill.data) : (contract.fill?.startsOn || contract.fill?.issuedOn || null);
  const contractExpiresOn = fill.success ? plannedExpiresOnFromFill(fill.data) : (contract.fill?.expiresOn || null);
  const contractIssuedOn = contract.fill?.issuedOn && /^\d{4}-\d{2}-\d{2}$/.test(contract.fill.issuedOn) ? contract.fill.issuedOn : null;
  const cert = state.data.certifications.find((item) => item.applicationId === app.id);
  const signed = contract.status === "SIGNED" || contract.status === "RENEWED" || contract.status === "NOT_RENEWED";
  const termMismatch = Boolean(signed && cert && contractCertificateTermMismatch({
    contractStartsOn,
    contractExpiresOn,
    certificateStartsOn: cert.startsOnDate || cert.issuedOnDate,
    certificateExpiresOn: cert.validUntilDate,
  }).mismatch);
  return {
    contractId: contract.id,
    contractNo: contract.contractNo,
    contractStatus: contract.status,
    contractIssuedOn,
    contractStartsOn,
    contractExpiresOn,
    contractContentRevision: contract.contentRevision ?? 1,
    termMismatch,
  };
}

function mockRenewalPrior(state: State, app: DemoDataset["applications"][number]) {
  const months = state.platform.operationSetting?.certificateTermMonths ?? 12;
  const previousEndsOnFor = (applicationId: string) => {
    const cert = state.data.certifications.find((item) => item.applicationId === applicationId);
    const contract = state.platform.contracts.find((row) => row.applicationId === applicationId && row.status !== "VOID");
    return resolveContractExpiresOn({
      signedAt: contract?.signedAt ?? null,
      certificateValidUntil: cert?.validUntilDate ?? null,
      plannedExpiresOn: contract?.fill?.expiresOn ?? null,
    });
  };
  let priorApplicationId = app.priorApplicationId ?? null;
  if (!priorApplicationId) {
    const contract = state.platform.contracts.find((row) => row.applicationId === app.id && row.paymentId && row.status !== "VOID");
    const payment = contract?.paymentId
      ? (state.platform.payments ?? []).find((row) => row.id === contract.paymentId)
      : null;
    const renewalCaseId = payment?.applicantSnapshot?.renewalCaseId;
    const renewal = renewalCaseId ? (state.platform.renewalCases ?? []).find((row) => row.id === renewalCaseId) : null;
    if (renewal?.certificationId) {
      priorApplicationId = state.data.certifications.find((item) => item.id === renewal.certificationId)?.applicationId ?? null;
    }
    if (!priorApplicationId && renewal?.contractId) {
      priorApplicationId = state.platform.contracts.find((row) => row.id === renewal.contractId)?.applicationId ?? null;
    }
    if (!priorApplicationId && app.sourceSystem === "renewal" && app.sourceRecordKey) {
      priorApplicationId = state.platform.contracts.find((row) => row.id === app.sourceRecordKey)?.applicationId ?? null;
    }
  }
  if (!priorApplicationId || priorApplicationId === app.id) return null;
  const prior = state.data.applications.find((item) => item.id === priorApplicationId);
  if (!prior || prior.organizationId !== app.organizationId) return null;
  const previousEndsOn = previousEndsOnFor(prior.id);
  if (!previousEndsOn) return null;
  const next = consecutiveValidityFromEnd(previousEndsOn, months);
  if (!next) return null;
  if (!app.priorApplicationId) app.priorApplicationId = prior.id;
  return {
    priorApplicationId: prior.id,
    priorApplicationNo: prior.applicationNo,
    previousEndsOn,
    consecutiveValidity: { previousEndsOn, ...next },
  };
}

function mockCertificateEligibility(state: State, app: DemoDataset["applications"][number]) {
  const org = state.data.organizations.find((item) => item.id === app.organizationId);
  const payment = (state.platform.payments ?? []).find((row) => row.caseNo === app.applicationNo);
  const docs = state.platform.organizationDocuments ?? [];
  const invites = state.data.quizMailInvites ?? [];
  return evaluateCertificateEligibility({
    roster: payment?.applicantSnapshot?.examRoster ?? [],
    records: invites
      .filter((row) => row.paymentId === payment?.id || row.applicationId === app.id)
      .map((row) => ({
        email: row.recipientEmail,
        nameZh: row.nameZh,
        passed: row.passed,
        paymentId: row.paymentId,
        applicationId: row.applicationId,
        wizardCardId: row.wizardCardId,
        rosterMemberId: row.rosterMemberId,
        roleKey: row.roleKey,
      })),
    paymentId: payment?.id ?? null,
    applicationId: app.id,
    wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? null,
    organization: org ?? {},
    promoPhotoCount: docs.filter((row) => row.organizationId === app.organizationId && row.kind === "PROMO_PHOTO").length,
    hasBusinessRegistration: docs.some((row) => row.organizationId === app.organizationId && row.kind === "BUSINESS_REGISTRATION"),
    hasIndustryLicense: docs.some((row) => row.organizationId === app.organizationId && row.kind === "INDUSTRY_LICENSE"),
  });
}

function assertMockDraftUnlocked(
  state: State,
  actor: DemoDataset["users"][number],
  app: { id: string; applicationNo: string; status: string; sourceSystem?: string | null },
  message = "請等本案通知發送成功後，才能填寫或送出驗證申請",
) {
  if (actor.role !== UserRole.APPLICANT) return;
  if (app.status !== "DRAFT" || app.sourceSystem === "renewal") return;
  const presented = (state.platform.payments ?? []).map((row) => presentPayment(row, state.platform, state.data));
  const payment = presented.find((row) => row.linkedApplicationId === app.id || row.caseNo === app.applicationNo);
  if (payment && payment.pipelineUnlocked !== true) {
    throw new ClientError(message, { status: 403, code: "FORBIDDEN" });
  }
}

function toDetail(state: State, id: string, viewer: DemoDataset["users"][number]) {
  const app = state.data.applications.find((item) => item.id === id);
  if (!app || !canViewApplication(viewer, app)) throw new ClientError("找不到案件", { status: 404, code: "NOT_FOUND" });
  assertMockDraftUnlocked(state, viewer, app, "請等本案通知發送成功後，才能查看驗證申請");
  const org = state.data.organizations.find((item) => item.id === app.organizationId);
  const category = state.data.categories.find((item) => item.id === app.categoryId);
  const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId);
  const assignee = state.data.users.find((item) => item.id === app.assignedToId);
  const siteReviewer = state.data.users.find((item) => item.id === app.siteReviewerId);
  if (!org || !category || !version) throw new ClientError("案件資料不完整", { status: 500 });
  const definition = parseCategoryDefinition(version.definition);
  if (canEditApplicationContent(viewer, app) && (app.status === ApplicationStatus.DRAFT || app.status === ApplicationStatus.NEED_SUPPLEMENT)) {
    ensureMockOrganizationDocumentAttachments(state, app.id, app.organizationId, definition);
  }
  const staff = viewer.role !== UserRole.APPLICANT;
  const attachments = state.data.attachments
    .filter((item) => item.applicationId === app.id && !item.removedAt && (staff || !item.capturedOnSite || siteResultPublishedToApplicant(app.status)))
    .map((item) => {
      const file = state.data.files.find((entry) => entry.id === item.fileId)!;
      return { id: item.id, requirementKey: item.requirementKey, fileId: item.fileId, originalName: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, capturedOnSite: Boolean(item.capturedOnSite), createdAt: item.createdAt };
    });
  return {
    id: app.id,
    applicationNo: app.applicationNo,
    organizationId: app.organizationId,
    categoryId: app.categoryId,
    categoryCode: category.code,
    categoryName: category.name,
    wizardCardId: category.wizardCardId ?? null,
    status: app.status,
    resumeStatus: app.resumeStatus ?? null,
    assignedToId: app.assignedToId,
    assignedToName: assignee?.displayName ?? (state.data.events.find((event) => event.applicationId === app.id && event.action === "START_REVIEW") ? state.data.users.find((user) => user.id === state.data.events.find((event) => event.applicationId === app.id && event.action === "START_REVIEW")?.actorId)?.displayName ?? null : null),
    siteReviewerId: staff ? app.siteReviewerId ?? null : null,
    siteReviewerName: siteReviewer?.displayName ?? null,
    siteReviewScheduledAt: app.siteReviewScheduledAt ?? null,
    certificateNo: staff ? (state.data.certifications.find((item) => item.applicationId === app.id)?.certificateNo ?? null) : null,
    certificateIssued: Boolean(state.data.certifications.find((item) => item.applicationId === app.id)),
    issuedOnDate: state.data.certifications.find((item) => item.applicationId === app.id)?.issuedOnDate ?? null,
    startsOnDate: state.data.certifications.find((item) => item.applicationId === app.id)?.startsOnDate
        ?? state.data.certifications.find((item) => item.applicationId === app.id)?.issuedOnDate
        ?? null,
    validUntilDate: state.data.certifications.find((item) => item.applicationId === app.id)?.validUntilDate ?? null,
    templateKey: staff ? (state.data.certifications.find((item) => item.applicationId === app.id)?.templateKey ?? null) : null,
    ...mockApplicationContractFields(state, app, viewer),
    version: app.version,
    submittedAt: app.submittedAt,
    updatedAt: app.updatedAt,
    createdAt: app.createdAt,
    organizationName: app.organizationNameSnapshot ?? org.organizationName,
    taxId: app.taxIdSnapshot ?? org.taxId ?? null,
    contactName: app.contactNameSnapshot,
    contactPhone: app.contactPhoneSnapshot,
    contactEmail: app.contactEmailSnapshot,
    organizationAddress: app.organizationAddressSnapshot,
    businessRegistrationName: app.businessRegistrationNameSnapshot ?? null,
    businessRegistrationAddress: app.businessRegistrationAddressSnapshot ?? null,
    siteName: app.siteName,
    siteAddress: app.siteAddress,
    applicationDescription: app.applicationDescription,
    declarationAccepted: app.declarationAccepted,
    formData: app.formData,
    categoryFormVersionId: app.categoryFormVersionId,
    formVersion: version.version,
    configurationStatus: version.configurationStatus,
    definition,
    createdById: app.createdById,
    sourceSystem: app.sourceSystem,
    sourceRecordKey: app.sourceRecordKey,
    decidedAt: app.decidedAt,
    priorApplicationId: mockRenewalPrior(state, app)?.priorApplicationId ?? app.priorApplicationId ?? null,
    priorApplicationNo: mockRenewalPrior(state, app)?.priorApplicationNo ?? null,
    successorApplicationId: state.data.applications.find((item) => item.priorApplicationId === app.id)?.id ?? null,
    successorApplicationNo: state.data.applications.find((item) => item.priorApplicationId === app.id)?.applicationNo ?? null,
    renewalClosed: Boolean(
      state.data.applications.some((item) => item.priorApplicationId === app.id)
      || (state.platform.renewalCases ?? []).some((row) => {
        const cert = state.data.certifications.find((item) => item.applicationId === app.id);
        return cert && row.certificationId === cert.id && (
          row.completedAt || row.resultingApplicationId || row.resultingPaymentId || row.intentStatus === "DECLINED"
        );
      }),
    ),
    renewalOutcome: (() => {
      const successor = state.data.applications.find((item) => item.priorApplicationId === app.id);
      const cert = state.data.certifications.find((item) => item.applicationId === app.id);
      const renewal = (state.platform.renewalCases ?? []).find((row) => row.certificationId === cert?.id);
      const contract = state.platform.contracts.find((item) => item.applicationId === app.id && (item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED"));
      return resolveRenewalOutcome({
        intentStatus: renewal?.intentStatus,
        surveyStatus: renewal?.surveyStatus,
        resultingPaymentId: renewal?.resultingPaymentId,
        resultingApplicationId: renewal?.resultingApplicationId ?? successor?.id ?? null,
        completedAt: renewal?.completedAt,
        successorApplicationId: successor?.id ?? null,
        successorCertified: Boolean(successor && state.data.certifications.some((item) => item.applicationId === successor.id)),
        contractStatus: contract?.status ?? null,
      });
    })(),
    consecutiveValidity: mockRenewalPrior(state, app)?.consecutiveValidity ?? null,
    attachments,
    fieldReviews: (app.fieldReviews ?? []).map((item) => ({ ...item, internalNote: viewer.role === UserRole.APPLICANT ? "" : item.internalNote })),
    siteChecks: viewer.role === UserRole.APPLICANT && !siteResultPublishedToApplicant(app.status) ? [] : (app.siteChecks ?? []),
    verificationChecks: (state.platform.payments ?? []).find((row) => row.caseNo === app.applicationNo)?.applicantSnapshot?.verificationChecks ?? {},
    ...(() => {
      const eligibility = mockCertificateEligibility(state, app);
      const afterPass = app.status === ApplicationStatus.APPROVED;
      const certified = Boolean(state.data.certifications.find((item) => item.applicationId === app.id));
      const signed = (state.platform.contracts ?? []).some((item) => item.applicationId === app.id && (item.status === "SIGNED" || item.status === "RENEWED"));
      const reported = Boolean(app.learningReportedAt);
      const blockers = [...eligibility.blockers];
      if (afterPass && !certified && !reported) blockers.push("尚未回報學習完成");
      if (afterPass && !certified && !signed) blockers.push("本案合約尚未核定用印");
      return {
        learningComplete: afterPass ? eligibility.learningComplete : undefined,
        learningReportedAt: app.learningReportedAt ?? null,
        certificateEligible: afterPass && !certified && signed && reported && eligibility.learningComplete,
        learningBlockers: afterPass && !certified ? blockers : [],
        examRequired: eligibility.examRequired,
        examPassed: eligibility.examPassed,
        examPassedNames: eligibility.examPassedNames,
      };
    })(),
  };
}

function listItem(detail: ReturnType<typeof toDetail>) {
  const { definition: _definition, attachments: _attachments, formData: _formData, ...item } = detail;
  return item;
}

function content(app: DemoDataset["applications"][number]) {
  return {
    organizationName: app.organizationNameSnapshot,
    taxId: app.taxIdSnapshot,
    contactName: app.contactNameSnapshot,
    contactPhone: app.contactPhoneSnapshot,
    contactEmail: app.contactEmailSnapshot,
    organizationAddress: app.organizationAddressSnapshot,
    businessRegistrationName: app.businessRegistrationNameSnapshot ?? null,
    businessRegistrationAddress: app.businessRegistrationAddressSnapshot ?? null,
    siteName: app.siteName,
    siteAddress: app.siteAddress,
    applicationDescription: app.applicationDescription,
    declarationAccepted: app.declarationAccepted,
    formData: app.formData,
  };
}

function courseImage(state: State, course: DemoDataset["courses"][number]) {
  const file = course.imageFileId ? state.data.files.find((item) => item.id === course.imageFileId) : undefined;
  return file ? `data:${file.mimeType};base64,${file.contentBase64}` : null;
}

function occupiedNomineeSeats(state: State, courseId: string, exceptEnrollmentId?: string) {
  const confirmedEnrollmentIds = new Set(
    state.data.enrollments
      .filter((item) => item.courseId === courseId && item.status === EnrollmentStatus.CONFIRMED && item.id !== exceptEnrollmentId)
      .map((item) => item.id),
  );
  const store = (state.data as { courseCompletionNominees?: Array<{ enrollmentId: string; courseId: string }> }).courseCompletionNominees ?? [];
  return store.filter((row) => row.courseId === courseId && confirmedEnrollmentIds.has(row.enrollmentId)).length;
}

function occupiedEnrollmentSeats(state: State, courseId: string) {
  return state.data.enrollments.filter((item) => item.courseId === courseId && item.status === EnrollmentStatus.CONFIRMED).length;
}

function courseDto(state: State, course: DemoDataset["courses"][number]) {
  const enrollmentCount = occupiedEnrollmentSeats(state, course.id);
  const nomineeCount = occupiedNomineeSeats(state, course.id);
  const publicStore = (state.data as { coursePublicRegistrations?: Array<{ courseId: string }> }).coursePublicRegistrations ?? [];
  const publicRegistrationCount = publicStore.filter((row) => row.courseId === course.id).length;
  const confirmedCount = (course.delivery ?? "OFFLINE") === "ONLINE"
    ? enrollmentCount
    : nomineeCount + publicRegistrationCount;
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    delivery: course.delivery ?? "OFFLINE",
    track: course.track ?? "BASIC",
    wizardCardId: course.wizardCardId ?? null,
    youtubeUrl: course.youtubeUrl ?? "",
    imageUrl: courseImage(state, course),
    hasVideo: Boolean(course.videoFileId) || Boolean((course.youtubeUrl ?? "").trim()),
    hasMaterial: Boolean(course.materialFileId),
    materialName: course.materialFileId ? state.data.files.find((item) => item.id === course.materialFileId)?.originalName ?? "已上傳" : null,
    videoDurationSeconds: course.videoDurationSeconds ?? 0,
    location: course.location,
    selfPaced: (course.delivery ?? "OFFLINE") === "ONLINE" ? Boolean((course as { selfPaced?: boolean }).selfPaced) : false,
    requireLoginToEnroll: Boolean((course as { requireLoginToEnroll?: boolean }).requireLoginToEnroll),
    startsAt: course.startsAt,
    endsAt: course.endsAt,
    registrationOpensAt: course.registrationOpensAt,
    registrationClosesAt: course.registrationClosesAt,
    capacity: course.capacity,
    confirmedCount,
    enrollmentCount,
    nomineeCount,
    publicRegistrationCount,
    remainingSeats: remainingSeats(course.capacity, confirmedCount),
    durationMinutes: course.durationMinutes,
    requiredAttendanceMinutes: course.requiredAttendanceMinutes,
    status: course.status,
    version: course.version,
    isDemo: course.title.includes("示範"),
  };
}

function mockQuizMailStatus(row: DemoDataset["quizMailInvites"][number]) {
  if (row.submittedAt) return "SUBMITTED" as const;
  if (Date.parse(row.expiresAt) < Date.now()) return "EXPIRED" as const;
  if (row.startedAt) return "IN_PROGRESS" as const;
  if (row.enteredAt) return "ENTERED" as const;
  return "SENT" as const;
}

function findMockQuizMail(state: State, token: string) {
  state.data.quizMailInvites ??= [];
  return state.data.quizMailInvites.find((item) => item.token === token || item.copyToken === token);
}

function assertMockQuizMailEmail(inviteEmail: string, inputEmail: string) {
  if (inviteEmail.trim().toLowerCase() !== inputEmail.trim().toLowerCase()) {
    throw new ClientError("Email 與邀請信不符，請用收到測驗信的信箱", { status: 403 });
  }
}

function resolveMockQuizMailScope(state: State, actor: DemoDataset["users"][number]) {
  if (actor.role === UserRole.APPLICANT) {
    if (!actor.organizationId) throw new ClientError("這個帳號沒有所屬業者", { status: 403 });
    assertMockServiceUnlocked(state.platform, actor, "請先完成方案付款與核帳後，才能邀請學員測驗");
    return { purpose: "ONLINE" as const, organizationId: actor.organizationId };
  }
  if (!hasFeature(state.platform, actor.id, "training.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
  return { purpose: "OFFLINE" as const, organizationId: null as string | null };
}

function mockQuestionCategory(wizardCardId?: string | null) {
  return wizardCardId?.trim() || TRAINING_GENERAL_CATEGORY_ID;
}

function mockIsVerificationExam(wizardCardId?: string | null) {
  const id = wizardCardId?.trim() ?? "";
  return Boolean(id) && id !== TRAINING_GENERAL_CATEGORY_ID;
}

function mockExamBank(
  questions: Array<{ isActive?: boolean; wizardCardId?: string | null; track?: string | null }>,
  exam: { wizardCardId: string; track: string },
) {
  return questions.filter((item) => {
    if (item.isActive === false) return false;
    const questionTrack = item.track || "BASIC";
    if (questionTrack !== exam.track && questionTrack !== "BASIC") return false;
    const card = mockQuestionCategory(item.wizardCardId);
    if (mockIsVerificationExam(exam.wizardCardId)) return card === exam.wizardCardId;
    return card === TRAINING_GENERAL_CATEGORY_ID;
  });
}

function mockPaidExamCases(state: State, organizationId: string) {
  const cases: Array<{ paymentId: string; applicationId: string | null; wizardCardId: string; caseNo: string | null; applicationStatus: string | null; contractStatus: string | null }> = [];
  for (const payment of state.platform.payments ?? []) {
    if (payment.organizationId !== organizationId) continue;
    if ((payment.kind ?? "VERIFICATION") !== "VERIFICATION" || payment.status !== "PAID") continue;
    const plan = (state.platform.plans ?? []).find((item) => item.id === payment.planId);
    const card = payment.applicantSnapshot?.wizardCardId?.trim() || plan?.wizardCardId?.trim() || "";
    if (!mockIsVerificationExam(card)) continue;
    const contract = (state.platform.contracts ?? []).find((item) => item.paymentId === payment.id && item.status !== "VOID");
    const application = (state.data.applications ?? []).find((item) => item.id === contract?.applicationId || item.applicationNo === payment.caseNo);
    cases.push({
      paymentId: payment.id,
      applicationId: application?.id ?? contract?.applicationId ?? null,
      wizardCardId: card,
      caseNo: payment.caseNo ?? null,
      applicationStatus: application?.status ?? null,
      contractStatus: contract?.status ?? null,
    });
  }
  return cases;
}

function mockPolicyExamCounts(policy: { courseQuizDrawCount?: number; courseQuizPassCount?: number }) {
  const drawCount = policy.courseQuizDrawCount ?? 5;
  const passCount = Math.max(1, Math.min(drawCount, policy.courseQuizPassCount ?? 4));
  return { drawCount, passCount };
}

async function beginMockCourseQuiz(
  state: State,
  enrollmentId: string,
  override?: { drawCount: number; passCount: number },
) {
  const actor = requireActor(state);
  assertMockServiceUnlocked(state.platform, actor);
  if (actor.role !== UserRole.APPLICANT) throw new ClientError("只有業者可參加測驗", { status: 403 });
  const enrollment = state.data.enrollments.find((item) => item.id === enrollmentId && item.userId === actor.id);
  const course = enrollment ? state.data.courses.find((item) => item.id === enrollment.courseId) : undefined;
  if (!enrollment || !course) throw new ClientError("找不到報名", { status: 404 });
  const quiz = courseQuizState({
    enrollmentStatus: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    delivery: course.delivery,
    watchedSeconds: enrollment.watchedSeconds ?? 0,
    videoDurationSeconds: course.videoDurationSeconds ?? 0,
    endsAtIso: course.endsAt,
    nowIso: new Date().toISOString(),
    quizPassedAt: enrollment.quizPassedAt ?? null,
    recognizedMinutes: enrollment.recognizedMinutes ?? 0,
  });
  if (quiz.quizPassed) throw new ClientError("這門課已通過測驗");
  if (!quiz.quizReady) throw new ClientError(quiz.quizBlockedReason);
  state.data.courseQuizAttempts ??= [];
  const active = state.data.courseQuizAttempts.find((item) => item.enrollmentId === enrollmentId && !item.submittedAt);
  const policy = state.data.trainingPolicy;
  state.data.courseQuestions ??= [];
  const present = (ids: string[]) => ids.map((id) => state.data.courseQuestions.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item)).map((item) => ({ id: item.id, prompt: item.prompt, options: item.options, sortOrder: item.sortOrder, isActive: true }));
  if (active) {
    return {
      enrollmentId,
      courseTitle: course.title,
      attemptId: active.id,
      drawCount: active.drawCount,
      passCount: active.passCountSnapshot,
      questions: present(active.drawnQuestionIds),
    };
  }
  const drawCount = override?.drawCount ?? policy.courseQuizDrawCount;
  const passCount = override?.passCount ?? policy.courseQuizPassCount;
  const bank = state.data.courseQuestions.filter((item) => item.isActive);
  if (bank.length < drawCount) throw new ClientError(`一般課題庫至少需要 ${drawCount} 題才能抽題（與基礎課題庫分開）`);
  const drawn = drawRandomQuestions(bank, drawCount);
  const attempt = {
    id: crypto.randomUUID(),
    enrollmentId,
    userId: actor.id,
    correctCount: 0,
    drawCount: drawn.length,
    passCountSnapshot: passCount,
    passed: false,
    drawnQuestionIds: drawn.map((item) => item.id),
    answers: null,
    submittedAt: null,
    createdAt: new Date().toISOString(),
  };
  state.data.courseQuizAttempts.push(attempt);
  return {
    enrollmentId,
    courseTitle: course.title,
    attemptId: attempt.id,
    drawCount: attempt.drawCount,
    passCount: attempt.passCountSnapshot,
    questions: present(attempt.drawnQuestionIds),
  };
}

function learningOf(state: State, enrollment: DemoDataset["enrollments"][number]) {
  const course = state.data.courses.find((item) => item.id === enrollment.courseId)!;
  const user = state.data.users.find((item) => item.id === enrollment.userId)!;
  const org = state.data.organizations.find((item) => item.id === user.organizationId);
  const delivery = course.delivery ?? "OFFLINE";
  const watchedSeconds = enrollment.watchedSeconds ?? 0;
  const videoDurationSeconds = course.videoDurationSeconds ?? 0;
  const learning = buildLearningRecord({
    enrollmentStatus: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    attendedMinutes: enrollment.attendedMinutes,
    requiredAttendanceMinutesSnapshot: enrollment.requiredAttendanceMinutesSnapshot,
    delivery,
    watchedSeconds,
    videoDurationSeconds,
  });
  const passSeconds = delivery === "ONLINE" ? onlinePassSeconds(videoDurationSeconds) : 0;
  const quiz = courseQuizState({
    enrollmentStatus: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    delivery,
    watchedSeconds,
    videoDurationSeconds,
    endsAtIso: course.endsAt,
    nowIso: new Date().toISOString(),
    quizPassedAt: enrollment.quizPassedAt ?? null,
    recognizedMinutes: enrollment.recognizedMinutes ?? 0,
  });
  const withdraw = withdrawState({
    enrollmentStatus: enrollment.status,
    completed: learning.completion === "COMPLETED" || quiz.quizPassed,
    registrationClosesAt: course.registrationClosesAt,
    nowIso: new Date().toISOString(),
  });
  return {
    id: enrollment.id,
    courseId: course.id,
    courseTitle: course.title,
    userId: user.id,
    userName: user.displayName,
    userEmail: user.email,
    organizationName: org?.organizationName ?? null,
    status: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    attendedMinutes: enrollment.attendedMinutes,
    watchedSeconds,
    requiredAttendanceMinutesSnapshot: enrollment.requiredAttendanceMinutesSnapshot,
    delivery,
    videoDurationSeconds,
    passSeconds: Number.isFinite(passSeconds) ? passSeconds : 0,
    durationMinutes: course.durationMinutes,
    canCancel: withdraw.canCancel,
    withdrawLabel: withdraw.label,
    completion: learning.completion,
    countsTowardTotal: learning.countsTowardTotal,
    attendedHoursLabel: minutesToHourLabel(delivery === "ONLINE" ? Math.floor(watchedSeconds / 60) : enrollment.attendedMinutes),
    version: enrollment.version,
    enrolledAt: enrollment.enrolledAt,
    cancelledAt: enrollment.cancelledAt,
    startsAt: course.startsAt,
    endsAt: course.endsAt,
    location: course.location,
    quizReady: quiz.quizReady,
    quizBlockedReason: quiz.quizBlockedReason,
    quizPassed: quiz.quizPassed,
    recognizedMinutes: quiz.recognizedMinutes,
    quizPassedAt: enrollment.quizPassedAt ?? null,
    hasMaterial: Boolean(course.materialFileId),
    materialName: course.materialFileId ? state.data.files.find((item) => item.id === course.materialFileId)?.originalName ?? "已上傳" : null,
    rosterCount: ((state.data as { courseCompletionNominees?: Array<{ enrollmentId: string }> }).courseCompletionNominees ?? []).filter((item) => item.enrollmentId === enrollment.id).length,
    trainingCertificateNo: state.data.trainingCertificates?.find((item) => item.enrollmentId === enrollment.id)?.certificateNo ?? null,
    trainingCertificateIssuedOn: state.data.trainingCertificates?.find((item) => item.enrollmentId === enrollment.id)?.issuedOnDate ?? null,
    trainingCertificateValidUntil: state.data.trainingCertificates?.find((item) => item.enrollmentId === enrollment.id)?.validUntilDate ?? null,
  };
}

function reportWhen(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
}

function reportRows(state: State, actor: DemoDataset["users"][number], source: "APPLICATION" | "ORGANIZATION" | "ENROLLMENT" | "CONTRACT"): Array<Record<string, string>> {
  if (source === "APPLICATION") {
    return state.data.applications.filter((app) => canViewApplication(actor, app)).map((app) => {
      const organization = state.data.organizations.find((item) => item.id === app.organizationId);
      const category = state.data.categories.find((item) => item.id === app.categoryId);
      const assignee = state.data.users.find((item) => item.id === app.assignedToId);
      return {
        applicationNo: app.applicationNo,
        status: applicationStatusLabels[app.status]?.label ?? app.status,
        categoryName: category?.name ?? "",
        organizationName: app.organizationNameSnapshot ?? organization?.organizationName ?? "",
        taxId: app.taxIdSnapshot ?? organization?.taxId ?? "",
        contactName: app.contactNameSnapshot ?? organization?.contactName ?? "",
        contactPhone: app.contactPhoneSnapshot ?? organization?.contactPhone ?? "",
        contactEmail: app.contactEmailSnapshot ?? organization?.contactEmail ?? "",
        organizationAddress: app.organizationAddressSnapshot ?? organization?.address ?? "",
        siteName: app.siteName ?? "",
        siteAddress: app.siteAddress ?? "",
        applicationDescription: app.applicationDescription ?? "",
        assignedToName: assignee?.displayName ?? "",
        submittedAt: reportWhen(app.submittedAt),
        decidedAt: reportWhen(app.decidedAt),
        createdAt: reportWhen(app.createdAt),
        certificateNo: state.data.certifications.find((item) => item.applicationId === app.id)?.certificateNo ?? "",
        certificateIssuedOn: state.data.certifications.find((item) => item.applicationId === app.id)?.issuedOnDate ?? "",
        certificateValidUntil: state.data.certifications.find((item) => item.applicationId === app.id)?.validUntilDate ?? "",
      };
    });
  }
  if (source === "ORGANIZATION") {
    return state.data.organizations.map((org) => ({
      organizationName: org.organizationName,
      taxId: org.taxId ?? "",
      contactName: org.contactName ?? "",
      contactPhone: org.contactPhone ?? "",
      contactEmail: org.contactEmail ?? "",
      address: org.address ?? "",
    }));
  }
  if (source === "ENROLLMENT") {
    return state.data.enrollments.map((row) => {
      const course = state.data.courses.find((item) => item.id === row.courseId);
      const user = state.data.users.find((item) => item.id === row.userId);
      const organization = state.data.organizations.find((item) => item.id === user?.organizationId);
      return {
        courseTitle: course?.title ?? "",
        courseStartsAt: reportWhen(course?.startsAt),
        location: course?.location ?? "",
        userName: user?.displayName ?? "",
        userEmail: user?.email ?? "",
        organizationName: organization?.organizationName ?? "",
        enrollmentStatus: enrollmentStatusLabels[row.status]?.label ?? row.status,
        attendanceStatus: attendanceStatusLabels[row.attendanceStatus]?.label ?? row.attendanceStatus,
        attendedMinutes: String(row.attendedMinutes),
        recognizedMinutes: String(row.recognizedMinutes),
        trainingCertificateNo: state.data.trainingCertificates?.find((item) => item.enrollmentId === row.id)?.certificateNo ?? "",
        trainingCertificateIssuedOn: state.data.trainingCertificates?.find((item) => item.enrollmentId === row.id)?.issuedOnDate ?? "",
        trainingCertificateValidUntil: state.data.trainingCertificates?.find((item) => item.enrollmentId === row.id)?.validUntilDate ?? "",
      };
    });
  }
  return state.platform.contracts.map((row) => ({
    contractNo: row.contractNo,
    organizationName: row.organizationName,
    title: row.title,
    status: contractStatusLabels[row.status]?.label ?? row.status,
    signerName: row.signerName ?? "",
    signerTitle: row.signerTitle ?? "",
    signedAt: reportWhen(row.signedAt),
    createdAt: reportWhen(row.createdAt),
  }));
}

function presentCertification(state: State, item: DemoDataset["certifications"][number]) {
  const app = state.data.applications.find((entry) => entry.id === item.applicationId)!;
  const org = state.data.organizations.find((entry) => entry.id === app.organizationId)!;
  const validity = certificationValidity(item);
  const def = item.templateKey ? findCertificateTemplateDef(item.templateKey) : null;
  return {
    id: item.id,
    applicationId: item.applicationId,
    applicationNo: app.applicationNo,
    organizationName: org.organizationName,
    certificateNo: item.certificateNo,
    issuedOnDate: item.issuedOnDate,
    startsOnDate: item.startsOnDate ?? item.issuedOnDate,
    validUntilDate: item.validUntilDate,
    templateKey: item.templateKey ?? null,
    templateTitle: def?.titleZh ?? null,
    bodyHtml: item.bodyHtml ?? null,
    isCurrent: validity.isCurrent,
    validityLabel: validity.label,
    registeredAt: item.registeredAt,
    hasDocument: Boolean(item.bodyHtml),
  };
}

export async function createMockServices(): Promise<Services> {
  const digest = await sha256Hex(DEMO_PASSWORD);
  const blank = (): State => {
    const data = buildDemoDataset();
    return {
      data,
      digests: Object.fromEntries(data.users.map((user) => [user.id, digest])),
      sequence: 1,
      imports: [],
      resetTokens: [],
      platform: createInitialPlatform(data),
    };
  };
  let state = (await idbGet()) ?? blank();
  state.platform ??= createInitialPlatform(state.data);
  state.platform.reports = (state.platform.reports ?? []).map((report) => {
    const legacy = report as typeof report & { source?: "APPLICATION" | "ORGANIZATION" | "ENROLLMENT" | "CONTRACT"; fieldKeys?: string[] };
    if (legacy.selections) return { ...legacy, chartKind: legacy.chartKind ?? "table", chartField: legacy.chartField ?? "" };
    if (legacy.source && legacy.fieldKeys?.length) {
      return { id: legacy.id, name: legacy.name, selections: [{ source: legacy.source, fieldKeys: legacy.fieldKeys }], chartKind: "table" as const, chartField: "", version: legacy.version, updatedAt: legacy.updatedAt, createdById: legacy.createdById };
    }
    return { ...legacy, selections: legacy.selections ?? [], chartKind: legacy.chartKind ?? "table", chartField: legacy.chartField ?? "" };
  });
  state.platform.plans ??= [];
  state.platform.payments ??= [];
  state.platform.organizationDocuments ??= [];
  state.data.quizMailInvites ??= [];
  state.data.courseQuizInvites ??= [];
  state.data.courseQuestions ??= [];
  {
    const demoCourseQuestions = buildDemoDataset().courseQuestions;
    const existingIds = new Set(state.data.courseQuestions.map((item) => item.id));
    for (const question of demoCourseQuestions) {
      if (!existingIds.has(question.id)) state.data.courseQuestions.push(question);
    }
  }
  for (const invite of state.data.quizMailInvites) {
    invite.purpose ??= "OFFLINE";
    invite.organizationId ??= null;
  }
  for (const plan of state.platform.plans) {
    plan.images ??= [];
    plan.visibleUserIds ??= [];
    plan.kind ??= "VERIFICATION";
  }
  // 清掉舊版「示範直接開通」紀錄，避免一進業者端就已開通、也無法走選方案→付款→核帳。
  state.platform.payments = state.platform.payments.filter((item) => item.note !== "示範帳號已入帳開通" && item.paymentMethod !== "DEMO");
  for (const payment of state.platform.payments) {
    payment.status ??= "PENDING";
    payment.kind ??= "VERIFICATION";
  }
  // 誤入帳卻尚未發約：拉回未核付款，避免石沉大海。
  {
    const orgsWithContract = new Set(
      (state.platform.contracts ?? [])
        .filter((item) => item.status !== "VOID")
        .map((item) => item.organizationId),
    );
    for (const payment of state.platform.payments) {
      if (payment.status !== "PAID") continue;
      if (orgsWithContract.has(payment.organizationId)) continue;
      if (!(payment.note ?? "").includes("待核帳") && !(payment.note ?? "").includes("誤入帳")) continue;
      payment.status = "PAID_PENDING";
      payment.accountingConfirmedAt = null;
      payment.note = "已回復為未核付款（先前誤入帳未發約）";
    }
  }
  // 合約範本改為旅宿資料夾正式空白版（黃底欄位＋甲乙雙方對列立約頁）。
  for (const template of state.platform.templates ?? []) {
    if (
      template.title.includes("示範")
      || template.body.includes("HALAL 驗證服務合約")
      || !template.body.includes("<table")
      || (!template.body.includes("data-contract-parties") && !template.body.includes("<<<PARTIES>>>") && !template.body.includes("data-contract-field"))
      || !template.body.includes("checkHalalKitchen")
      || !template.body.includes("contract-parties-grid")
      || template.body.includes("checkMealService")
      || !template.body.includes("checkMealBreakfast")
    ) {
      template.title = DEFAULT_CONTRACT_TITLE;
      template.body = DEFAULT_CONTRACT_BODY;
      template.version += 1;
      template.updatedAt = new Date().toISOString();
    } else {
      template.body = upgradeOfficialContractRemittance(ensureContractHtml(template.body));
    }
  }
  if (
    state.platform.template
    && (
      state.platform.template.title.includes("示範")
      || !state.platform.template.body.includes("<table")
      || !state.platform.template.body.includes("checkHalalKitchen")
      || !state.platform.template.body.includes("contract-parties-grid")
      || state.platform.template.body.includes("checkMealService")
      || !state.platform.template.body.includes("checkMealBreakfast")
    )
  ) {
    state.platform.template.title = DEFAULT_CONTRACT_TITLE;
    state.platform.template.body = DEFAULT_CONTRACT_BODY;
    state.platform.template.version += 1;
    state.platform.template.updatedAt = new Date().toISOString();
  } else if (state.platform.template) {
    state.platform.template.body = upgradeOfficialContractRemittance(ensureContractHtml(state.platform.template.body));
  }
  state.platform.seals ??= {
    companySealFileId: null,
    personSealFileId: null,
    companySealX: 8,
    companySealY: 4,
    personSealX: 42,
    personSealY: 14,
    updatedAt: new Date().toISOString(),
  };
  // 補上七類各兩筆「已核定待發證」示範案件（不整包重設）。
  if (!state.data.applications.some((item) => item.sourceRecordKey?.startsWith("demo-cert-ready-"))) {
    const fresh = buildDemoDataset();
    const keepIds = new Set(fresh.applications.map((item) => item.id));
    const versionKey = (item: { categoryId: string; version: number }) => `${item.categoryId}:${item.version}`;
    const existingVersions = new Set(state.data.formVersions.map(versionKey));
    state.data.formVersions = [
      ...state.data.formVersions,
      ...fresh.formVersions.filter((item) => !existingVersions.has(versionKey(item))),
    ];
    state.data.applications = [
      ...state.data.applications.filter((item) => !item.sourceRecordKey?.startsWith("demo-cert-ready-")),
      ...fresh.applications,
    ];
    state.data.submissions = [
      ...state.data.submissions.filter((item) => !keepIds.has(item.applicationId)),
      ...fresh.submissions,
    ];
    state.data.events = [
      ...state.data.events.filter((item) => !keepIds.has(item.applicationId)),
      ...fresh.events,
    ];
    state.data.attachments = [
      ...state.data.attachments.filter((item) => !keepIds.has(item.applicationId)),
      ...fresh.attachments,
    ];
    const freshFileIds = new Set(fresh.files.map((item) => item.id));
    state.data.files = [
      ...state.data.files.filter((item) => !freshFileIds.has(item.id)),
      ...fresh.files,
    ];
  }
  state.platform.seals.companySealX ??= 8;
  state.platform.seals.companySealY ??= 4;
  state.platform.seals.personSealX ??= 42;
  state.platform.seals.personSealY ??= 14;
  for (const contract of state.platform.contracts) {
    contract.body = ensureContractHtml(contract.body);
  }
  const hasOfficialCatalog = state.platform.plans.some((item) => item.name === "穆斯林友善環境" && item.amount === 15000)
    && state.platform.plans.some((item) => item.name === "Halal廚房");
  if (!hasOfficialCatalog) {
    const fresh = createInitialPlatform(state.data);
    const keptIds = new Set(state.platform.payments.map((item) => item.planId));
    const keepCustom = state.platform.plans.filter((item) => keptIds.has(item.id) && !fresh.plans.some((official) => official.name === item.name));
    state.platform.plans = [...fresh.plans, ...keepCustom];
  }
  ensureOfficialProductPlans(state);
  ensureOfficialCategories(state);
  ensureCertificateTemplates(state.platform);
  ensureSiteReview(state);
  ensureTrainingData(state.data);
  ensureAccountFeatures(state.platform, state.data.users);
  repairDemoStaffFeatures(state.platform, state.data.users);
  ensureEditorial(state.platform);
  ensureOperationSetting(state.platform);
  fixHalalSpelling(state.platform);
  for (const course of state.data.courses) {
    course.youtubeUrl ??= "";
    course.imageFileId ??= null;
    if (course.description.includes("看完影片並通過測驗") || course.description.includes("才把這一門的時數計入")) {
      course.description = "示範用線上課程。";
    }
  }
  const save = () => idbSet(state);
  await save();

  const services: Services = {
    mode: "mock",
    async config() {
      return {
        appName: APP_NAME,
        dataMode: "mock",
        demoMode: true,
        maxFileBytes: attachmentLimits(state).maxFileBytes,
        maxApplicationBytes: attachmentLimits(state).maxApplicationBytes,
        allowedMimeTypes: [...ATTACHMENT_MIME_TYPES],
        contactEmail: DEMO_CONTACT_EMAIL,
        contactNote: "展示模式，聯絡信箱為示範用。",
      };
    },
    async login(email, password) {
      const user = state.data.users.find((item) => item.email === email.trim().toLowerCase());
      const incoming = await sha256Hex(password);
      if (!user || state.digests[user.id] !== incoming) throw new ClientError("帳號或密碼不正確", { status: 401, code: "UNAUTHENTICATED" });
      if (!user.isActive) throw new ClientError("帳號已停用", { status: 403, code: "FORBIDDEN" });
      sessionStorage.setItem("mf-demo-user", user.id);
      return publicUser(state, user);
    },
    async register(input) {
      if (input.password !== input.confirmPassword) throw new ClientError("兩次密碼不一致", { fieldErrors: [{ path: "confirmPassword", message: "兩次密碼不一致" }] });
      const email = input.email.trim().toLowerCase();
      if (state.data.users.some((item) => item.email === email)) throw new ClientError("此 Email 已註冊");
      if (state.data.organizations.some((item) => item.taxId === input.taxId)) {
        throw new ClientError("此統一編號已有業者帳號，請聯繫管理員處理，系統不會自動加入既有企業");
      }
      const now = new Date().toISOString();
      const orgId = crypto.randomUUID();
      const userId = crypto.randomUUID();
      state.data.organizations.push({
        id: orgId,
        organizationName: input.organizationName,
        organizationNameEn: input.organizationNameEn,
        taxId: input.taxId,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: email,
        address: input.address,
        addressEn: input.addressEn,
        businessRegistrationName: input.businessRegistrationName,
        businessRegistrationAddress: input.businessRegistrationAddress,
        companyScale: "",
        muslimTeam: emptyMuslimTeam(),
        categoryStaff: {},
        promoIntroZh: null,
        promoIntroEn: null,
        createdAt: now,
        updatedAt: now,
      });
      state.data.users.push({ id: userId, email, displayName: input.displayName, role: UserRole.APPLICANT, organizationId: orgId, isActive: true, createdAt: now, updatedAt: now });
      grantAccountFeatures(state.platform, { id: userId, role: UserRole.APPLICANT }, PLATFORM_FEATURES.filter((feature) => defaultFeatureEnabled(UserRole.APPLICANT, feature.key)).map((feature) => feature.key));
      state.digests[userId] = await sha256Hex(input.password);
      sessionStorage.setItem("mf-demo-user", userId);
      await save();
      return publicUser(state, state.data.users.at(-1)!);
    },
    async logout() {
      sessionStorage.removeItem("mf-demo-user");
    },
    async me() {
      const actor = actorOf(state);
      return actor ? publicUser(state, actor) : null;
    },
    async forgot(email) {
      const user = state.data.users.find((item) => item.email === email.trim().toLowerCase());
      const message = "若帳號存在，展示模式會在下方顯示重設連結。這不是真正寄出的信件。";
      if (!user) return { message };
      const token = crypto.randomUUID() + crypto.randomUUID();
      state.resetTokens.push({ token, userId: user.id, expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(), used: false });
      await save();
      return { message, demoResetUrl: `/reset-password?token=${token}` };
    },
    async reset(token, password, confirmPassword) {
      if (password !== confirmPassword) throw new ClientError("兩次密碼不一致");
      const record = state.resetTokens.find((item) => item.token === token && !item.used && Date.parse(item.expiresAt) > Date.now());
      if (!record) throw new ClientError("重設連結無效或已過期");
      record.used = true;
      state.digests[record.userId] = await sha256Hex(password);
      await save();
      return { message: "密碼已更新，請重新登入" };
    },
    async changePassword(currentPassword, password, confirmPassword) {
      const actor = requireActor(state);
      if ((await sha256Hex(currentPassword)) !== state.digests[actor.id]) throw new ClientError("目前密碼不正確");
      if (password !== confirmPassword) throw new ClientError("兩次密碼不一致");
      state.digests[actor.id] = await sha256Hex(password);
      await save();
      return { message: "密碼已更新" };
    },
    async organization() {
      const actor = requireActor(state);
      const org = state.data.organizations.find((item) => item.id === actor.organizationId);
      if (!org) throw new ClientError("找不到業者資料", { status: 404 });
      return {
        ...org,
        companyScale: org.companyScale ?? null,
        muslimTeam: normalizeMuslimTeam(org.muslimTeam),
        categoryStaff: normalizeCategoryStaffMap(org.categoryStaff),
        promoIntroZh: org.promoIntroZh ?? null,
        promoIntroEn: org.promoIntroEn ?? null,
        updatedAt: org.updatedAt,
      };
    },
    async updateOrganization(patch) {
      const actor = requireActor(state);
      const org = state.data.organizations.find((item) => item.id === actor.organizationId);
      if (!org || actor.role !== UserRole.APPLICANT) throw new ClientError("不能修改業者資料", { status: 403 });
      const parsed = organizationPatchSchema.parse(patch);
      if (parsed.muslimTeam) muslimTeamSchema.parse(parsed.muslimTeam);
      if (parsed.categoryStaff) {
        for (const [code, profile] of Object.entries(parsed.categoryStaff)) {
          const issues = validateCategoryStaffForCode(code, profile, { kitchen: code === "CAT_01K" });
          if (issues.length) throw new ClientError(issues.map((item) => item.message).join("、"));
        }
      }
      Object.assign(org, parsed, {
        ...(parsed.muslimTeam ? { muslimTeam: parsed.muslimTeam } : {}),
        ...(parsed.categoryStaff ? { categoryStaff: parsed.categoryStaff } : {}),
        updatedAt: new Date().toISOString(),
      });
      if (parsed.categoryStaff && actor.organizationId) {
        const staffMap = normalizeCategoryStaffMap(org.categoryStaff);
        for (const payment of state.platform.payments ?? []) {
          if (payment.organizationId !== actor.organizationId) continue;
          if (payment.applicantSnapshot?.examRosterSource !== "staff-roles") continue;
          const application = state.data.applications.find((item) => item.applicationNo === payment.caseNo);
          if (application && state.data.certifications.some((row) => row.applicationId === application.id)) continue;
          const cardId = payment.applicantSnapshot.wizardCardId ?? null;
          const staff = categoryStaffLookupKeys(payment.applicantSnapshot.categoryCode ?? "").map((key) => staffMap[key]).find(Boolean);
          if (!staff) continue;
          const current = payment.applicantSnapshot.examRoster ?? [];
          const extras = extraRosterMembers(current);
          const required = syncRequiredRosterFromStaff(current, staff, cardId, {
            kitchen: planWizardCardNeedsKitchenStaff(cardId ?? ""),
            lodging: planWizardCardNeedsLodgingStaff(cardId ?? ""),
          });
          const next = [...required, ...extras];
          const duplicates = duplicateRosterEmailIssues(next, cardId);
          if (duplicates.length) throw new ClientError(duplicates[0]!.message);
          const changedIds = required.filter((member) => {
            const prior = requiredRosterMembers(current).find((row) => row.id && row.id === member.id);
            return Boolean(prior && member.id && normalizeRosterEmail(prior.email) !== normalizeRosterEmail(member.email));
          }).map((member) => member.id!);
          payment.applicantSnapshot = { ...payment.applicantSnapshot, examRoster: next };
          if (changedIds.length) {
            for (const invite of state.data.quizMailInvites ?? []) {
              if (invite.paymentId === payment.id && invite.rosterMemberId && changedIds.includes(invite.rosterMemberId) && !invite.submittedAt) {
                invite.expiresAt = new Date().toISOString();
              }
            }
          }
        }
      }
      await save();
      return {
        ...org,
        companyScale: org.companyScale ?? null,
        muslimTeam: normalizeMuslimTeam(org.muslimTeam),
        categoryStaff: normalizeCategoryStaffMap(org.categoryStaff),
        promoIntroZh: org.promoIntroZh ?? null,
        promoIntroEn: org.promoIntroEn ?? null,
      };
    },
    async organizationDocuments() {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以管理單位檔案", { status: 403 });
      return (state.platform.organizationDocuments ?? [])
        .filter((item) => item.organizationId === actor.organizationId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => {
          const file = state.data.files.find((row) => row.id === item.fileId);
          return {
            id: item.id,
            organizationId: item.organizationId,
            fileId: item.fileId,
            label: item.label,
            kind: item.kind ?? "OTHER",
            originalName: file?.originalName ?? "檔案",
            mimeType: file?.mimeType ?? "application/octet-stream",
            sizeBytes: file?.sizeBytes ?? 0,
            createdAt: item.createdAt,
          };
        });
    },
    async uploadOrganizationDocument(label, file, kind) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以上傳單位檔案", { status: 403 });
      const parsedLabel = organizationDocumentLabelSchema.parse(label);
      const resolvedKind = (kind ?? kindFromOrganizationDocumentLabel(parsedLabel)) as "BUSINESS_REGISTRATION" | "INDUSTRY_LICENSE" | "OTHER" | "PROMO_PHOTO";
      const resolvedLabel =
        resolvedKind === "BUSINESS_REGISTRATION" || resolvedKind === "INDUSTRY_LICENSE"
          ? labelForOrganizationDocumentKind(resolvedKind)
          : parsedLabel;
      const mine = (state.platform.organizationDocuments ?? []).filter((item) => item.organizationId === actor.organizationId);
      if (mine.length >= 32) throw new ClientError("單位檔案最多 32 份");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const signature = detectAttachmentSignature(bytes);
      if (!signature || !isAttachmentMimeType(file.type) || signature !== file.type || signature.startsWith("video/")) {
        throw new ClientError("單位檔案只接受 PDF、JPEG、PNG，且內容需與格式一致");
      }
      const stored = await rememberFile(state.data, actor.id, file.name || "document", signature, bytes);
      let rows = state.platform.organizationDocuments ?? [];
      if (resolvedKind === "BUSINESS_REGISTRATION" || resolvedKind === "INDUSTRY_LICENSE") {
        rows = rows.filter((item) => !(item.organizationId === actor.organizationId && item.kind === resolvedKind));
      }
      const row = {
        id: crypto.randomUUID(),
        organizationId: actor.organizationId,
        fileId: stored.id,
        label: resolvedLabel,
        kind: resolvedKind,
        createdAt: new Date().toISOString(),
      };
      state.platform.organizationDocuments = [...rows, row];
      await save();
      return {
        id: row.id,
        organizationId: row.organizationId,
        fileId: row.fileId,
        label: row.label,
        kind: row.kind,
        originalName: stored.originalName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        createdAt: row.createdAt,
      };
    },
    async deleteOrganizationDocument(documentId) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以刪除單位檔案", { status: 403 });
      const rows = state.platform.organizationDocuments ?? [];
      const target = rows.find((item) => item.id === documentId && item.organizationId === actor.organizationId);
      if (!target) throw new ClientError("找不到單位檔案", { status: 404 });
      state.platform.organizationDocuments = rows.filter((item) => item.id !== target.id);
      await save();
    },
    async categories() {
      return state.data.categories.map((category) => {
        const versions = state.data.formVersions.filter((item) => item.categoryId === category.id).sort((a, b) => b.version - a.version);
        const latest = versions[0]!;
        return {
          ...category,
          wizardCardId: category.wizardCardId ?? null,
          latestVersion: { id: latest.id, version: latest.version, configurationStatus: latest.configurationStatus, definition: parseCategoryDefinition(latest.definition) },
        };
      }).sort((a, b) => a.displayOrder - b.displayOrder);
    },
    async applications(query = {}) {
      const actor = requireActor(state);
      let rows = state.data.applications.filter((app) => canViewApplication(actor, app));
      if (query.status === "NEED_SUPPLEMENT" && actor.role !== "APPLICANT") {
        rows = rows.filter((app) => app.status === "SUPPLEMENT_REVIEW");
      } else if (query.status === "SUBMITTED" && actor.role !== "APPLICANT") {
        rows = rows.filter((app) => app.status === "SUBMITTED" || app.status === "INITIAL_REVIEW");
      } else if (query.status === "SECOND_REVIEW" && actor.role !== "APPLICANT") {
        rows = rows.filter((app) => app.status === "SECOND_REVIEW" || app.status === "FINAL_REVIEW");
      } else if (query.status) {
        rows = rows.filter((app) => app.status === query.status);
      }
      if (query.categoryId) rows = rows.filter((app) => app.categoryId === query.categoryId);
      if (query.certification) {
        const certified = new Set(state.data.certifications.map((item) => item.applicationId));
        rows = rows.filter((app) => certified.has(app.id) === (query.certification === "issued"));
        if (query.certification === "pending") {
          rows = rows.filter((app) => Boolean(app.learningReportedAt) && mockCertificateEligibility(state, app).learningComplete === true);
        }
      }
      if (query.q) {
        const q = query.q.toLowerCase();
        rows = rows.filter((app) => {
          const org = state.data.organizations.find((item) => item.id === app.organizationId);
          return app.applicationNo.toLowerCase().includes(q) || org?.organizationName.toLowerCase().includes(q);
        });
      }
      const page = query.page ?? 1;
      const pageSize = Math.min(Math.max(query.pageSize ?? 10, 1), 50);
      const slice = rows.slice((page - 1) * pageSize, page * pageSize);
      return { items: slice.map((app) => listItem(toDetail(state, app.id, actor))), meta: pageMeta(page, pageSize, rows.length) };
    },
    async categoryForm(categoryId) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "applications.decide")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const category = state.data.categories.find((item) => item.id === categoryId);
      const versions = state.data.formVersions.filter((item) => item.categoryId === categoryId).sort((a, b) => b.version - a.version);
      const latest = versions[0];
      if (!category || !latest) throw new ClientError("找不到申請類別", { status: 404 });
      const publishedDefinition = parseCategoryDefinition(latest.definition);
      return {
        categoryId: category.id,
        code: category.code,
        name: category.name,
        publishedVersion: latest.version,
        publishedDefinition,
        draftDefinition: categoryFormDrafts.get(categoryId) ?? null,
      };
    },
    async saveCategoryFormDraft(categoryId, definition) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "applications.decide")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      let parsed;
      try { parsed = parseCategoryDefinition(definition); } catch (error) {
        throw new ClientError(error instanceof Error ? error.message : "表單內容不正確", { status: 400 });
      }
      categoryFormDrafts.set(categoryId, parsed);
      const category = state.data.categories.find((item) => item.id === categoryId);
      const versions = state.data.formVersions.filter((item) => item.categoryId === categoryId).sort((a, b) => b.version - a.version);
      const latest = versions[0];
      if (!category || !latest) throw new ClientError("找不到申請類別", { status: 404 });
      return {
        categoryId: category.id,
        code: category.code,
        name: category.name,
        publishedVersion: latest.version,
        publishedDefinition: parseCategoryDefinition(latest.definition),
        draftDefinition: parsed,
      };
    },
    async publishCategoryForm(categoryId, definition) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "applications.decide")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      let parsed;
      try { parsed = parseCategoryDefinition(definition); } catch (error) {
        throw new ClientError(error instanceof Error ? error.message : "表單內容不正確", { status: 400 });
      }
      const versions = state.data.formVersions.filter((item) => item.categoryId === categoryId).sort((a, b) => b.version - a.version);
      const latest = versions[0];
      if (!latest) throw new ClientError("找不到申請類別", { status: 404 });
      if (JSON.stringify(parseCategoryDefinition(latest.definition)) === JSON.stringify(parsed)) {
        throw new ClientError("內容和目前正式版本相同，不用再完成一次", { status: 400 });
      }
      const version = latest.version + 1;
      state.data.formVersions.push({
        id: crypto.randomUUID(),
        categoryId,
        version,
        configurationStatus: latest.configurationStatus,
        definition: parsed,
        createdAt: new Date().toISOString(),
      });
      categoryFormDrafts.delete(categoryId);
      await save();
      return { version, definition: parsed };
    },
    async application(id) {
      const actor = requireActor(state);
      const app = state.data.applications.find((item) => item.id === id);
      if (app) assertMockDraftUnlocked(state, actor, app);
      return toDetail(state, id, actor);
    },
    async createApplication(categoryId, staffInput, paymentId) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以建立申請", { status: 403 });
      assertCanApply(state.data, actor, {
        ...state.platform,
        payments: (state.platform.payments ?? []).map((row) => presentPayment(row, state.platform, state.data)),
      });
      const org = state.data.organizations.find((item) => item.id === actor.organizationId)!;
      const category = state.data.categories.find((item) => item.id === categoryId);
      const versions = state.data.formVersions.filter((item) => item.categoryId === categoryId).sort((a, b) => b.version - a.version);
      const latest = versions[0];
      if (!category || !latest) throw new ClientError("找不到申請類別", { status: 404 });
      const existingStaff = normalizeCategoryStaffMap(org.categoryStaff);
      const staffKeys = categoryStaffLookupKeys(category.code);
      const staff = staffInput ?? staffKeys.map((key) => existingStaff[key]).find(Boolean);
      if (!staff) throw new ClientError("請先在選方案時填寫此類別的人員資料", { status: 400, code: "VALIDATION_ERROR" });
      const staffIssues = validateCategoryStaffForCode(category.code, staff);
      if (staffIssues.length) {
        if (staffInput) throw new ClientError("請完整填寫類別人員資料", { fieldErrors: staffIssues });
        throw new ClientError("此類別人員資料不完整，請回選方案或人員資料頁補齊", { status: 400, code: "VALIDATION_ERROR" });
      }
      const definition = parseCategoryDefinition(latest.definition);
      const allowed = new Set(definition.fields.map((field) => field.key));
      const seedKeys = new Set<string>([...CONTRACT_CHECK_KEYS, "applyType", "mealBreakfast", "mealLunch", "mealDinner", "mealDrink", "mealSnack"]);
      const orgApps = state.data.applications
        .filter((item) => item.organizationId === org.id)
        .map((item) => {
          const cat = state.data.categories.find((entry) => entry.id === item.categoryId);
          return {
            id: item.id,
            organizationId: item.organizationId,
            status: item.status,
            createdAt: item.createdAt,
            categoryCode: cat?.code ?? "",
            sourceSystem: item.sourceSystem ?? null,
          };
        }) as ApplicationListItem[];
      const contracts = (state.platform.contracts ?? []).map((row) => {
        const certificateValidUntil = row.applicationId
          ? state.data.certifications.find((item) => item.applicationId === row.applicationId)?.validUntilDate ?? null
          : null;
        return {
          ...row,
          certificateValidUntil,
          expiresOn: resolveContractExpiresOn({ signedAt: row.signedAt, certificateValidUntil, plannedExpiresOn: row.fill?.expiresOn ?? null }),
          hasSignature: Boolean(row.signatureFileId),
          hasFace: Boolean(row.faceFileId),
          hasPdf: Boolean(row.pdfFileId || row.officialPdfFileId),
          contentRevision: row.contentRevision ?? 1,
          downloadedContentRevision: row.downloadedContentRevision ?? 0,
        };
      });
      const platformPayments = (state.platform.payments ?? []).map((row) => presentPayment(row, state.platform, state.data));
      const planById = new Map(state.platform.plans.map((plan) => [plan.id, plan]));
      const matchingPaid = [...platformPayments]
        .filter((row) => row.organizationId === org.id && row.status === "PAID" && (row.kind ?? "VERIFICATION") === "VERIFICATION")
        .filter((row) => row.pipelineUnlocked === true)
        .filter((row) => !paymentId || row.id === paymentId)
        .sort((a, b) => String(b.createdAt ?? b.paidAt ?? "").localeCompare(String(a.createdAt ?? a.paidAt ?? "")))
        .find((row) => {
          const plan = planById.get(row.planId);
          const resolved = resolveApplicationCategoryCode({
            categoryCode: row.applicantSnapshot?.categoryCode ?? plan?.categoryCode,
            wizardCardId: row.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId,
            verificationChecks: row.applicantSnapshot?.verificationChecks,
          });
          const cardId = row.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId;
          const matchesCategory = resolved === category.code
            || (category.wizardCardId != null && cardId === category.wizardCardId);
          if (!matchesCategory) return false;
          return !paymentHasActiveApplication(row.id, org.id, contracts, orgApps, platformPayments, planById);
        }) ?? null;
      if (!matchingPaid) {
        throw new ClientError(
          "此類別沒有可新建的方案（需通知成功發送後，且尚未建立案件）。",
          { status: 400, code: "VALIDATION_ERROR" },
        );
      }
      const preparedContract = contracts.find((item) => item.paymentId === matchingPaid.id && item.status !== "VOID") ?? null;
      const fromPayment = formDataFromVerificationChecks(
        category.code,
        matchingPaid.applicantSnapshot?.verificationChecks ?? {},
        { meals: matchingPaid.applicantSnapshot?.meals },
      );
      const productNames = category.code === "CAT_02"
        ? productFormNamesFromItems(matchingPaid.applicantSnapshot?.productItems, allowed)
        : {};
      const matchingPlan = state.platform.plans.find((item) => item.id === matchingPaid.planId) ?? null;
      const productKind = productApplyTypeFromPlanName(matchingPaid.planName ?? matchingPlan?.name);
      const lockedApplyType = applyTypeForWizardCard(category.wizardCardId)
        ?? applyTypeForWizardCard(matchingPaid.applicantSnapshot?.wizardCardId);
      const seeded = formDataFromOrganization(
        definition,
        org,
        {
          ...categoryStaffToFormData(staff, allowed),
          ...Object.fromEntries(Object.entries(fromPayment).filter(([key]) => seedKeys.has(key) || allowed.has(key))),
          ...productNames,
          ...(lockedApplyType && allowed.has("applyType") ? { applyType: lockedApplyType } : {}),
          ...(productKind && allowed.has("applyType") && !lockedApplyType ? { applyType: productKind } : {}),
        },
      );
      if (staffInput) {
        org.companyScale = staff.companyScale;
        const staffMap = { ...existingStaff };
        for (const key of staffKeys) staffMap[key] = staff;
        staffMap[baseVerificationCategoryCode(category.code)] = staff;
        org.categoryStaff = staffMap;
        org.updatedAt = new Date().toISOString();
      }
      const now = new Date().toISOString();
      const applicationNo = matchingPaid.caseNo ?? formatApplicationNo(taipeiYear(), state.sequence);
      if (!matchingPaid.caseNo) {
        matchingPaid.caseNo = applicationNo;
        state.sequence += 1;
      }
      const createdId = crypto.randomUUID();
      const venueName = matchingPaid.applicantSnapshot?.venueName?.trim() || "";
      const renewalCaseId = matchingPaid.applicantSnapshot?.renewalCaseId;
      const renewal = renewalCaseId ? (state.platform.renewalCases ?? []).find((row) => row.id === renewalCaseId) : null;
      const priorFromCert = renewal?.certificationId
        ? state.data.certifications.find((item) => item.id === renewal.certificationId)?.applicationId ?? null
        : null;
      const priorFromContract = renewal?.contractId
        ? state.platform.contracts.find((row) => row.id === renewal.contractId)?.applicationId ?? null
        : null;
      state.data.applications.unshift({
        id: createdId,
        applicationNo,
        organizationId: org.id,
        createdById: actor.id,
        categoryId,
        categoryFormVersionId: latest.id,
        status: ApplicationStatus.DRAFT,
        resumeStatus: null,
        assignedToId: null,
        siteReviewerId: null,
        siteReviewScheduledAt: null,
        siteChecks: [],
        version: 1,
        organizationNameSnapshot: org.organizationName,
        taxIdSnapshot: org.taxId,
        contactNameSnapshot: org.contactName,
        contactPhoneSnapshot: org.contactPhone,
        contactEmailSnapshot: org.contactEmail,
        organizationAddressSnapshot: org.address,
        businessRegistrationNameSnapshot: org.businessRegistrationName ?? null,
        businessRegistrationAddressSnapshot: org.businessRegistrationAddress ?? null,
        siteName: venueName || org.organizationName,
        siteAddress: org.address,
        applicationDescription: null,
        declarationAccepted: false,
        formData: seeded,
        sourceSystem: null,
        sourceRecordKey: null,
        priorApplicationId: priorFromCert ?? priorFromContract,
        submittedAt: null,
        decidedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      const created = state.data.applications[0]!;
      if (renewal) {
        renewal.resultingApplicationId = created.id;
        renewal.updatedAt = now;
        renewal.version += 1;
      }
      if (preparedContract) preparedContract.applicationId = createdId;
      ensureMockOrganizationDocumentAttachments(state, createdId, org.id, definition);
      await save();
      return toDetail(state, created.id, actor);
    },
    async deleteDraft(id) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT) throw new ClientError("只有業者可以刪除草稿", { status: 403 });
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (app.status !== ApplicationStatus.DRAFT) throw new ClientError("只有草稿可以刪除", { status: 409, code: "INVALID_TRANSITION" });
      assertMockDraftUnlocked(state, actor, app);
      const fileIds = new Set(state.data.attachments.filter((item) => item.applicationId === id).map((item) => item.fileId));
      // 與 API 相同：先鬆綁合約，避免列表仍看到殘留綁定
      for (const row of state.platform.contracts) {
        if (row.applicationId === id) row.applicationId = null;
      }
      state.data.applications = state.data.applications.filter((item) => item.id !== id);
      state.data.events = state.data.events.filter((item) => item.applicationId !== id);
      state.data.submissions = state.data.submissions.filter((item) => item.applicationId !== id);
      state.data.attachments = state.data.attachments.filter((item) => item.applicationId !== id);
      state.data.certifications = state.data.certifications.filter((item) => item.applicationId !== id);
      state.data.notificationJobs = state.data.notificationJobs.filter((item) => item.applicationId !== id);
      state.data.files = state.data.files.filter((item) => !fileIds.has(item.id));
      await save();
    },
    async updateApplication(id, patch) {
      const actor = requireActor(state);
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (!canEditApplicationContent(actor, app)) throw new ClientError("目前狀態不能修改申請內容", { status: 403 });
      assertMockDraftUnlocked(state, actor, app);
      if (app.version !== patch.expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      if (patch.categoryId && patch.categoryId !== app.categoryId) {
        throw new ClientError("申請類別依選方案綁定，不能變更");
      }
      const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId)!;
      const next = { ...content(app), ...patch, formData: patch.formData ?? app.formData };
      const stored = content(app);
      const contentChanged = canonicalApplicationContent({ ...stored, formData: stored.formData as Record<string, unknown> }) !== canonicalApplicationContent({ ...next, formData: next.formData as Record<string, unknown> });
      if (contentChanged) next.declarationAccepted = false;
      const issues = validateDraft(next, parseCategoryDefinition(version.definition));
      if (issues.length) throw new ClientError("資料尚未通過驗證", { fieldErrors: issues });
      app.organizationNameSnapshot = next.organizationName ?? null;
      app.taxIdSnapshot = next.taxId ?? null;
      app.contactNameSnapshot = next.contactName ?? null;
      app.contactPhoneSnapshot = next.contactPhone ?? null;
      app.contactEmailSnapshot = next.contactEmail ?? null;
      app.organizationAddressSnapshot = next.organizationAddress ?? null;
      app.businessRegistrationNameSnapshot = next.businessRegistrationName ?? null;
      app.businessRegistrationAddressSnapshot = next.businessRegistrationAddress ?? null;
      app.siteName = next.siteName ?? null;
      app.siteAddress = next.siteAddress ?? null;
      app.applicationDescription = next.applicationDescription ?? null;
      app.declarationAccepted = next.declarationAccepted;
      app.formData = next.formData;
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      await save();
      return { version: app.version, updatedAt: app.updatedAt, declarationAccepted: app.declarationAccepted };
    },
    async submit(id, expectedVersion, requestId) {
      return transition(id, expectedVersion, requestId, ApplicationAction.SUBMIT);
    },
    async resubmit(id, expectedVersion, requestId) {
      return transition(id, expectedVersion, requestId, ApplicationAction.RESUBMIT);
    },
    async reportLearning(id, expectedVersion, _requestId) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT) throw new ClientError("只有業者可以回報學習完成", { status: 403 });
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (app.status !== ApplicationStatus.APPROVED) throw new ClientError("查核正式通過後才能回報學習完成", { status: 409, code: "INVALID_TRANSITION" });
      if (app.learningReportedAt) return toDetail(state, id, actor);
      if (app.version !== expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      const eligibility = mockCertificateEligibility(state, app);
      if (!eligibility.learningComplete) throw new ClientError(eligibility.blockers[0] ?? "尚未完成必要資料或測驗，不能回報", { status: 400 });
      app.learningReportedAt = new Date().toISOString();
      app.version += 1;
      app.updatedAt = app.learningReportedAt;
      await save();
      return toDetail(state, id, actor);
    },
    async assign(id, assignedToId, expectedVersion, requestId) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "applications.decide")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const app = state.data.applications.find((item) => item.id === id);
      const assignee = state.data.users.find((item) => item.id === assignedToId);
      if (!app || !assignee) throw new ClientError("找不到案件或承辦人", { status: 404 });
      if (app.version !== expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      app.assignedToId = assignedToId;
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      state.data.events.push({ id: crypto.randomUUID(), applicationId: id, submissionId: null, actorId: actor.id, action: ApplicationAction.ASSIGN, fromStatus: app.status, toStatus: app.status, publicComment: `已指派承辦：${assignee.displayName}`, internalNote: null, requestId, requestHash: requestId, createdAt: app.updatedAt });
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "ASSIGN", entityType: "Application", entityId: id, requestId, safeChanges: { assignedToId }, createdAt: app.updatedAt });
      await save();
      queueNotice(app, ApplicationAction.ASSIGN, app.status, `已指派承辦：${assignee.displayName}`, `ASSIGN:${id}:${requestId}`, app.updatedAt);
      await deliverPending();
      return toDetail(state, id, actor);
    },
    async review(id, input) {
      const actor = requireActor(state);
      const existing = state.data.events.find((event) => event.applicationId === id && event.requestId === input.requestId);
      if (existing) return toDetail(state, id, actor);
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (input.action === "START_REVIEW" && app.status === ApplicationStatus.INITIAL_REVIEW && (actor.role === UserRole.ADMIN || app.assignedToId === actor.id)) {
        return toDetail(state, id, actor);
      }
      if (input.action === "START_REVIEW" && app.assignedToId && app.assignedToId !== actor.id) {
        const owner = state.data.users.find((user) => user.id === app.assignedToId);
        throw new ClientError(`本案已由 ${owner?.displayName ?? "其他承辦"} 承接`, { status: 409, code: "VERSION_CONFLICT" });
      }
      const decision = resolveTransition({ action: input.action as ApplicationAction, status: app.status, resumeStatus: app.resumeStatus, role: actor.role, isAssignee: app.assignedToId === actor.id, isSiteReviewer: app.siteReviewerId === actor.id, hasAssignee: Boolean(app.assignedToId) });
      if (!decision.ok) throw new ClientError(decision.message, { code: "INVALID_TRANSITION" });
      if (app.version !== input.expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId);
      const reviews = input.fieldReviews ?? app.fieldReviews ?? [];
      const siteReviewSupplement = input.action === "REQUEST_SUPPLEMENT" && isSiteReviewSupplementRound(app.status, app.resumeStatus);
      const definitionForReview = parseCategoryDefinition(version?.definition ?? { schemaVersion: 1, fields: [], attachmentRequirements: [], helpText: "" });
      const checked = checkFieldReviews(input.action as ApplicationAction, reviewTargets(definitionForReview), reviews, { siteReviewSupplement });
      if (!checked.ok) throw new ClientError(checked.message, { status: 400 });
      const officialLabels = new Map(SECOND_REVIEW_FORMS.flatMap((form) => form.items.map((item) => [item.id, item.label] as const)));
      const publicComment = siteReviewSupplement
        ? siteReviewSupplementPublicComment(input.publicComment, app.siteChecks ?? [], (key) => officialLabels.get(key) ?? definitionForReview.attachmentRequirements.find((item) => item.key === key)?.label ?? key)
        : (checked.publicComment ?? input.publicComment);
      const requirement = commentRequirement(input.action as ApplicationAction);
      const hasInternal = Boolean(input.internalNote?.trim() || reviews.some((item) => item.internalNote.trim()));
      if (requirement === "public" && !publicComment?.trim()) throw new ClientError("請填寫公開意見");
      if (requirement === "review" && !publicComment?.trim() && !hasInternal) throw new ClientError("請填寫審查意見");
      if (input.action === "PASS_SECOND" || input.action === "REQUEST_SUPPLEMENT") {
        const definition = parseCategoryDefinition(version?.definition ?? { schemaVersion: 1, fields: [], attachmentRequirements: [], helpText: "" });
        const formData = content(app).formData;
        const checkable = definition.attachmentRequirements.filter(
          (item) => item.group !== "checklist" && attachmentIsVisible(item, formData),
        );
        const checks = app.siteChecks ?? [];
        if (!usesLegacyAttachmentSiteChecks(checks)) {
          const category = state.data.categories.find((item) => item.id === app.categoryId);
          const payment = (state.platform.payments ?? []).find((row) => row.caseNo === app.applicationNo);
          const selected = selectSecondReviewForms({
            categoryCode: category?.code,
            wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? category?.wizardCardId,
            formData: content(app).formData,
            verificationChecks: payment?.applicantSnapshot?.verificationChecks,
          });
          if (input.action === "PASS_SECOND") {
            const missing = selected.forms.flatMap((form) => form.items).some((item) => {
              const check = checks.find((row) => row.key === item.id);
              return check?.result !== "pass" && check?.result !== "fail";
            });
            if (missing) throw new ClientError("複審通過前，每一項檢查都要選擇合格或不合格");
            const unsigned = selected.forms.flatMap((form) => form.items).filter((item) => !siteCheckItemSigned(checks.find((row) => row.key === item.id)));
            if (unsigned.length) throw new ClientError(`複審通過前，請完成逐項簽名：${unsigned.map((item) => `${item.order}. ${item.label}`).join("、")}`);
            for (const item of selected.forms.flatMap((form) => form.items)) {
              const check = checks.find((row) => row.key === item.id);
              if (check?.signatureDataUrl && !(await signatureHasContinuousInk(check.signatureDataUrl))) {
                throw new ClientError(`複審通過前，請完成逐項簽名：${item.order}. ${item.label}`);
              }
            }
            const orgSign = checks.find((row) => row.key === SECOND_REVIEW_META_KEYS.organizationSignature);
            const inspectorSign = checks.find((row) => row.key === SECOND_REVIEW_META_KEYS.inspectorSignature);
            if (!siteCheckAcknowledged(orgSign) || !siteCheckAcknowledged(inspectorSign)
              || !(await signatureHasContinuousInk(orgSign?.signatureDataUrl ?? ""))
              || !(await signatureHasContinuousInk(inspectorSign?.signatureDataUrl ?? ""))) {
              throw new ClientError("複審通過前，請完成受檢單位與執行單位簽名");
            }
          }
          if (input.action === "REQUEST_SUPPLEMENT" && app.status === "SECOND_REVIEW") {
            if (!checks.some((row) => isOfficialSecondReviewItemKey(row.key) && row.result === "fail")) {
              throw new ClientError("請先把不合格的檢查項目標出來");
            }
          }
        } else {
        if (input.action === "PASS_SECOND") {
          const missing = checkable.filter((item) => {
            const check = checks.find((row) => row.key === item.key);
            return !check || check.result !== "pass" || !siteCheckAcknowledged(check);
          });
          if (missing.length > 0) throw new ClientError("複審通過前，每項附件都要標通過，並請業者簽名表示已告知");
        }
        if (input.action === "REQUEST_SUPPLEMENT" && app.status === "SECOND_REVIEW") {
          const failed = checks.filter((row) => row.result === "fail");
          if (failed.length === 0) throw new ClientError("請先把沒通過的附件標出來");
          if (failed.some((row) => !siteCheckAcknowledged(row))) throw new ClientError("沒通過的項目都要請業者簽名，表示已告知結果");
        }
        }
      }
      let assignmentNote: string | null = null;
      if (input.action === "PASS_INITIAL") {
        if (!input.siteReviewDate) throw new ClientError("請選擇複審日期");
        if (!input.siteReviewTime && !input.siteReviewSlot) throw new ClientError("請選擇複審時間");
        let scheduledIso: string;
        try {
          scheduledIso = resolveSiteReviewAt(input.siteReviewDate, input.siteReviewTime, input.siteReviewSlot);
        } catch (error) {
          throw new ClientError(error instanceof Error ? error.message : "複審時間格式不正確");
        }
        const canSite = (userId: string) => hasFeature(state.platform, userId, "applications.site_review") || hasFeature(state.platform, userId, "applications.review");
        let reviewer = input.siteReviewerId
          ? state.data.users.find((user) => user.id === input.siteReviewerId && user.isActive && user.role === UserRole.CASE_OFFICER && canSite(user.id))
          : null;
        if (!reviewer && !input.siteReviewerId) {
          const picked = pickLeastLoadedReviewerMock("applications.site_review");
          reviewer = picked ? state.data.users.find((user) => user.id === picked.id) ?? null : null;
        }
        if (!reviewer) throw new ClientError(input.siteReviewerId ? "複審人員須為有「複審」權限的承辦人" : "目前沒有可分派的複審承辦，請先在權限管理開通「複審」");
        app.siteReviewerId = reviewer.id;
        app.siteReviewScheduledAt = scheduledIso;
        assignmentNote = `已分派複審：${reviewer.displayName}（預約 ${formatSiteReviewSchedule(scheduledIso)}）`;
      }
      const now = new Date().toISOString();
      const visibleComment = [publicComment?.trim(), assignmentNote].filter(Boolean).join("\n");
      state.data.events.push({ id: crypto.randomUUID(), applicationId: id, submissionId: null, actorId: actor.id, action: input.action as ApplicationAction, fromStatus: app.status, toStatus: decision.toStatus, publicComment: visibleComment || null, internalNote: input.internalNote ?? null, requestId: input.requestId, requestHash: input.requestId, createdAt: now });
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: input.action, entityType: "Application", entityId: id, requestId: input.requestId, safeChanges: { fromStatus: app.status, toStatus: decision.toStatus, siteReviewerId: app.siteReviewerId ?? null, assignedToId: app.assignedToId }, createdAt: now });
      // 初審通過後清掉補件旗標，避免複審頁誤顯示「業者已補件送回」。
      app.fieldReviews = input.action === "PASS_INITIAL"
        ? reviews.map((row) => (row.needsSupplement ? { ...row, needsSupplement: false } : row))
        : reviews;
      app.status = decision.toStatus;
      app.resumeStatus = decision.nextResumeStatus;
      if (input.action === "START_REVIEW" && !app.assignedToId) app.assignedToId = actor.id;
      if (input.action === "REQUEST_SUPPLEMENT") app.declarationAccepted = false;
      app.version += 1;
      app.updatedAt = now;
      if (decision.toStatus === ApplicationStatus.APPROVED || decision.toStatus === ApplicationStatus.REJECTED) app.decidedAt = now;
      // 合約正式效期改在確認用印時起算，複審通過不再寫入起迄日。
      if (decision.toStatus === ApplicationStatus.APPROVED) {
        const { matchContractForExactLink } = await import("@mf/contracts");
        const prepared = matchContractForExactLink(
          state.platform.contracts.filter((row) => row.status === "PREPARED" && row.organizationId === app.organizationId),
          { applicationId: id, paymentId: state.platform.contracts.find((row) => row.applicationId === id)?.paymentId ?? null },
        );
        if (prepared) {
          prepared.applicationId = prepared.applicationId ?? id;
          state.data.auditLogs.unshift({
            id: crypto.randomUUID(),
            actorId: actor.id,
            action: "CONTRACT_AWAIT_TERM_CONFIRM",
            entityType: "ContractRecord",
            entityId: prepared.id,
            requestId: input.requestId,
            safeChanges: { status: "PREPARED", applicationId: id },
            createdAt: now,
          });
        }
      }
      await save();
      queueNotice(app, input.action as ApplicationAction, decision.toStatus, visibleComment || null, `${input.action}:${id}:${input.requestId}`, now);
      await deliverPending();
      return toDetail(state, id, actor);
    },
    async saveFieldReviews(id, expectedVersion, fieldReviews) {
      const actor = requireActor(state);
      const canCase = hasFeature(state.platform, actor.id, "applications.initial_review")
        || hasFeature(state.platform, actor.id, "applications.site_review")
        || hasFeature(state.platform, actor.id, "applications.review")
        || hasFeature(state.platform, actor.id, "applications.decide");
      if (!canCase) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      const canMark = actor.role === UserRole.ADMIN
        || app.assignedToId === actor.id
        || (app.status === ApplicationStatus.SECOND_REVIEW && app.siteReviewerId === actor.id);
      if (!canMark) throw new ClientError("只有指派承辦、指定複審或管理員可以寫審查意見", { status: 403 });
      if (app.status !== ApplicationStatus.INITIAL_REVIEW && app.status !== ApplicationStatus.SECOND_REVIEW && app.status !== ApplicationStatus.FINAL_REVIEW && app.status !== ApplicationStatus.SUPPLEMENT_REVIEW) {
        throw new ClientError("目前階段不能勾選補件", { status: 409 });
      }
      const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId);
      const checked = checkFieldReviews(ApplicationAction.PASS_INITIAL, reviewTargets(parseCategoryDefinition(version?.definition ?? { schemaVersion: 1, fields: [], attachmentRequirements: [], helpText: "" })), fieldReviews);
      if (!checked.ok) throw new ClientError(checked.message, { status: 400 });
      if (app.version !== expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      app.fieldReviews = fieldReviews;
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      await save();
      return toDetail(state, id, actor);
    },
    async staffOptions() {
      const actor = requireActor(state);
      const canCase = hasFeature(state.platform, actor.id, "applications.initial_review")
        || hasFeature(state.platform, actor.id, "applications.site_review")
        || hasFeature(state.platform, actor.id, "applications.review")
        || hasFeature(state.platform, actor.id, "applications.decide");
      if (actor.role === UserRole.APPLICANT || !canCase) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      return state.data.users
        .filter((user) => user.isActive && user.role === UserRole.CASE_OFFICER && (hasFeature(state.platform, user.id, "applications.site_review") || hasFeature(state.platform, user.id, "applications.review")))
        .map((user) => ({ id: user.id, displayName: user.displayName, role: user.role }));
    },
    async saveSiteCheck(id, input) {
      const actor = requireActor(state);
      if (!(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      }
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ClientError("目前不是現場複審", { code: "INVALID_TRANSITION" });
      if (actor.role !== UserRole.ADMIN && !(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號沒有複審權限", { status: 403 });
      }
      const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId);
      const requirement = parseCategoryDefinition(version?.definition ?? { schemaVersion: 1, fields: [], attachmentRequirements: [], helpText: "" }).attachmentRequirements.find((item) => item.key === input.requirementKey);
      if (!requirement || requirement.group === "checklist") throw new ClientError("這個項目不能標通過或沒通過");
      if (app.version !== input.expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      if (!input.acknowledgerName?.trim()) throw new ClientError("請填業者簽名姓名");
      if (!input.signatureDataUrl?.startsWith("data:image/png;base64,")) throw new ClientError("請業者完成手寫簽名");
      if (!(await signatureHasContinuousInk(input.signatureDataUrl))) throw new ClientError("請業者完成手寫簽名");
      app.siteChecks = [
        ...(app.siteChecks ?? []).filter((item) => item.key !== input.requirementKey),
        {
          key: input.requirementKey,
          result: input.result,
          acknowledgerName: input.acknowledgerName.trim(),
          acknowledgedAt: new Date().toISOString(),
          signatureDataUrl: input.signatureDataUrl,
        },
      ];
      if (input.result === "pass") {
        const reviewKey = `attachment:${input.requirementKey}`;
        app.fieldReviews = (app.fieldReviews ?? []).map((row) => (
          row.key === reviewKey ? { ...row, needsSupplement: false } : row
        ));
      }
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      await save();
      return toDetail(state, id, actor);
    },
    async saveSiteReviewForm(id, input) {
      const actor = requireActor(state);
      if (!(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      }
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ClientError("目前不是現場複審", { code: "INVALID_TRANSITION" });
      if (actor.role !== UserRole.ADMIN && !(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號沒有複審權限", { status: 403 });
      }
      const previous = app.siteChecks ?? [];
      if (usesLegacyAttachmentSiteChecks(previous)) throw new ClientError("這筆歷史複審仍使用舊附件檢查，不能改寫成新檢查表", { status: 409 });
      const category = state.data.categories.find((item) => item.id === app.categoryId);
      const payment = (state.platform.payments ?? []).find((row) => row.caseNo === app.applicationNo);
      const selected = selectSecondReviewForms({
        categoryCode: category?.code,
        wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? category?.wizardCardId,
        formData: content(app).formData,
        verificationChecks: payment?.applicantSnapshot?.verificationChecks,
      });
      const allowed = new Set(selected.forms.flatMap((form) => form.items.map((item) => item.id)));
      for (const item of input.items) {
        if (!allowed.has(item.key)) throw new ClientError("這個檢查項目不屬於本案檢查表");
        if (item.itemSignatureDataUrl && !(await signatureHasContinuousInk(item.itemSignatureDataUrl))) {
          throw new ClientError("請完成手寫簽名");
        }
      }
      const now = new Date().toISOString();
      const savedItems = applySiteReviewItemWrites(previous, input.items, { id: actor.id, displayName: actor.displayName }, now);
      if (savedItems.conflicts.length) {
        throw new ClientError(`同一檢查項目已被其他人更新，請重新載入後再核對：${savedItems.conflicts.join("、")}`, { status: 409, code: "VERSION_CONFLICT" });
      }
      const savedDate = applyInspectionDateWrite(savedItems.rows, input.inspectionDate, { id: actor.id, displayName: actor.displayName }, now);
      let next = savedDate.rows;
      const materialChanged = savedItems.materialChanged || savedDate.materialChanged;
      const signing = Boolean(input.organizationSignature || input.inspectorSignature);
      if (materialChanged && !signing) {
        next = next.map((row) => {
          if (row.key !== SECOND_REVIEW_META_KEYS.organizationSignature && row.key !== SECOND_REVIEW_META_KEYS.inspectorSignature) return row;
          if (!row.signatureDataUrl && !row.acknowledgedAt) return row;
          return {
            ...row,
            result: undefined,
            acknowledgedAt: undefined,
            signatureDataUrl: undefined,
            previousSignatures: [
              ...(row.previousSignatures ?? []),
              { acknowledgerName: row.acknowledgerName, signatureDataUrl: row.signatureDataUrl, acknowledgedAt: row.acknowledgedAt, invalidatedAt: now },
            ],
          };
        });
      }
      const stamp = async (key: string, signature?: { acknowledgerName: string; signatureDataUrl: string }) => {
        if (!signature) return;
        if (!(await signatureHasContinuousInk(signature.signatureDataUrl))) throw new ClientError("請完成手寫簽名");
        const existing = next.find((row) => row.key === key);
        next = next.filter((row) => row.key !== key);
        next.push({
          key,
          result: "pass",
          acknowledgerName: signature.acknowledgerName,
          acknowledgedAt: now,
          signatureDataUrl: signature.signatureDataUrl,
          previousSignatures: existing?.previousSignatures,
          itemVersion: (existing?.itemVersion ?? 0) + 1,
          updatedAt: now,
          updatedById: actor.id,
          updatedByName: actor.displayName,
        });
      };
      await stamp(SECOND_REVIEW_META_KEYS.organizationSignature, input.organizationSignature);
      await stamp(SECOND_REVIEW_META_KEYS.inspectorSignature, input.inspectorSignature);
      app.siteChecks = next;
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      await save();
      return toDetail(state, id, actor);
    },
    async updateSiteReviewSchedule(id, input) {
      const actor = requireActor(state);
      if (!(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      }
      const app = state.data.applications.find((item) => item.id === id);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ClientError("只有複審中可以調整複審時間", { code: "INVALID_TRANSITION" });
      if (actor.role !== UserRole.ADMIN && !(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號沒有複審權限", { status: 403 });
      }
      if (app.version !== input.expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      try {
        app.siteReviewScheduledAt = resolveSiteReviewAt(input.siteReviewDate, input.siteReviewTime, input.siteReviewSlot);
      } catch (error) {
        throw new ClientError(error instanceof Error ? error.message : "複審時間格式不正確");
      }
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      state.data.auditLogs.unshift({
        id: crypto.randomUUID(),
        actorId: actor.id,
        action: "SITE_REVIEW_SCHEDULE_UPDATE",
        entityType: "Application",
        entityId: id,
        requestId: crypto.randomUUID(),
        safeChanges: { siteReviewScheduledAt: app.siteReviewScheduledAt },
        createdAt: app.updatedAt,
      });
      await save();
      return toDetail(state, id, actor);
    },
    async uploadSitePhoto(applicationId, requirementKey, file) {
      const actor = requireActor(state);
      if (!(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      }
      const app = state.data.applications.find((item) => item.id === applicationId);
      if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
      if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ClientError("目前不是現場複審", { code: "INVALID_TRANSITION" });
      if (actor.role !== UserRole.ADMIN && !(hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide"))) {
        throw new ClientError("這個帳號沒有複審權限", { status: 403 });
      }
      const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId);
      const requirement = parseCategoryDefinition(version?.definition ?? { schemaVersion: 1, fields: [], attachmentRequirements: [], helpText: "" }).attachmentRequirements.find((item) => item.key === requirementKey);
      if ((!requirement || requirement.group === "checklist") && !["hotel", "meal_kitchen", "environment", "experience", "shop", "food", "travel"].includes(requirementKey) && !requirementKey.startsWith("s:")) {
        throw new ClientError("只能在送件附件項目、本案檢查表或逐項佐證上傳");
      }
      const limits = attachmentLimits(state);
      if (file.size > limits.maxFileBytes) throw new ClientError(`檔案超過 ${formatByteLimit(limits.maxFileBytes)}`, { code: "FILE_TOO_LARGE" });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const signature = detectFileSignature(bytes);
      if (!signature || !signature.startsWith("image/") || signature !== file.type) throw new ClientError("現場拍攝只接受 JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
      const sitePhotos = state.data.attachments.filter((item) => item.applicationId === applicationId && item.requirementKey === requirementKey && !item.removedAt && item.capturedOnSite);
      if (sitePhotos.length >= FILE_POLICY.maxImagesPerRequirement) throw new ClientError(`這個項目的現場照片最多 ${FILE_POLICY.maxImagesPerRequirement} 張`);
      const now = new Date().toISOString();
      const fileId = crypto.randomUUID();
      let binary = "";
      for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      state.data.files.push({ id: fileId, uploadedById: actor.id, storageKey: `mock/${fileId}`, originalName: file.name, mimeType: signature, sizeBytes: file.size, sha256: await sha256Hex(bytes), contentBase64: btoa(binary), createdAt: now });
      state.data.attachments.push({ id: crypto.randomUUID(), applicationId, fileId, requirementKey, capturedOnSite: true, createdAt: now, removedAt: null });
      await save();
    },
    async events(id) {
      const actor = requireActor(state);
      toDetail(state, id, actor);
      const mapped = state.data.events
        .filter((event) => event.applicationId === id)
        .map((event) => ({
          id: event.id,
          action: event.action,
          publicComment: actor.role === UserRole.APPLICANT ? (applicantVisiblePublicComment(event.publicComment) || null) : event.publicComment,
          internalNote: actor.role === UserRole.APPLICANT ? null : event.internalNote,
          actorName: state.data.users.find((user) => user.id === event.actorId)?.displayName ?? "系統",
          createdAt: event.createdAt,
          fromStatus: event.fromStatus,
          toStatus: event.toStatus,
        }));
      const scheduleEvents = state.data.auditLogs
        .filter((row) => row.action === "SITE_REVIEW_SCHEDULE_UPDATE" && row.entityId === id)
        .map((row) => {
          const changes = row.safeChanges && typeof row.safeChanges === "object" ? row.safeChanges as { siteReviewScheduledAt?: string | null } : {};
          return {
            id: row.id,
            action: "SITE_REVIEW_SCHEDULE_UPDATE",
            publicComment: `預約改為 ${formatSiteReviewSchedule(changes.siteReviewScheduledAt)}`,
            internalNote: null,
            actorName: state.data.users.find((user) => user.id === row.actorId)?.displayName ?? "系統",
            createdAt: row.createdAt,
            fromStatus: "SECOND_REVIEW",
            toStatus: "SECOND_REVIEW",
          };
        });
      return [...mapped, ...scheduleEvents].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    },
    async submissions(id) {
      const actor = requireActor(state);
      toDetail(state, id, actor);
      return state.data.submissions
        .filter((item) => item.applicationId === id)
        .map((item) => ({ id: item.id, revision: item.revision, submittedAt: item.submittedAt, payloadSnapshot: item.payloadSnapshot }));
    },
    async upload(applicationId, requirementKey, file) {
      const actor = requireActor(state);
      const app = state.data.applications.find((item) => item.id === applicationId);
      if (!app || !canEditApplicationContent(actor, app)) throw new ClientError("找不到可編輯的案件", { status: 404 });
      assertMockDraftUnlocked(state, actor, app);
      const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId)!;
      const definition = parseCategoryDefinition(version.definition);
      const requirement = definition.attachmentRequirements.find((item) => item.key === requirementKey);
      if (!requirement) throw new ClientError("此表單版本沒有這個附件項目");
      const limits = attachmentLimits(state);
      if (file.size > limits.maxFileBytes) throw new ClientError(`檔案超過 ${formatByteLimit(limits.maxFileBytes)}`, { code: "FILE_TOO_LARGE" });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const signature = detectAttachmentSignature(bytes);
      const active = state.data.attachments.filter((item) => item.applicationId === applicationId && item.requirementKey === requirementKey && !item.removedAt && !item.capturedOnSite);
      if (!signature || !isAttachmentMimeType(file.type) || signature !== file.type) throw new ClientError("只接受 PDF、JPEG、PNG、MP4、WebM，且內容需與格式一致", { code: "UNSUPPORTED_FILE_TYPE" });
      if (active.length >= FILE_POLICY.maxImagesPerRequirement) throw new ClientError(`這個項目最多 ${FILE_POLICY.maxImagesPerRequirement} 個檔案`);
      const now = new Date().toISOString();
      const fileId = crypto.randomUUID();
      let binary = "";
      for (let index = 0; index < bytes.length; index += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      }
      state.data.files.push({ id: fileId, uploadedById: actor.id, storageKey: `mock/${fileId}`, originalName: file.name, mimeType: signature, sizeBytes: file.size, sha256: await sha256Hex(bytes), contentBase64: btoa(binary), createdAt: now });
      state.data.attachments.push({ id: crypto.randomUUID(), applicationId, fileId, requirementKey, capturedOnSite: false, createdAt: now, removedAt: null });
      app.declarationAccepted = false;
      app.version += 1;
      app.updatedAt = now;
      await save();
    },
    async removeAttachment(applicationId, attachmentId) {
      const actor = requireActor(state);
      const app = state.data.applications.find((item) => item.id === applicationId);
      if (!app || !canEditApplicationContent(actor, app)) throw new ClientError("找不到可編輯的案件", { status: 404 });
      assertMockDraftUnlocked(state, actor, app);
      const attachment = state.data.attachments.find((item) => item.id === attachmentId && item.applicationId === applicationId && !item.removedAt);
      if (!attachment) throw new ClientError("找不到附件", { status: 404 });
      if (attachment.capturedOnSite) throw new ClientError("不能移除現場拍攝的照片", { status: 403 });
      attachment.removedAt = new Date().toISOString();
      app.declarationAccepted = false;
      app.version += 1;
      app.updatedAt = new Date().toISOString();
      await save();
    },
    async download(fileId) {
      const actor = requireActor(state);
      const file = state.data.files.find((item) => item.id === fileId);
      const linkedApp = state.data.attachments.some((item) => item.fileId === fileId && canViewApplication(actor, state.data.applications.find((app) => app.id === item.applicationId)!));
      const linkedOrg = (state.platform.organizationDocuments ?? []).some((item) => {
        if (item.fileId !== fileId) return false;
        if (actor.role === UserRole.APPLICANT) return actor.organizationId === item.organizationId;
        return actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER;
      });
      if (!file || (!linkedApp && !linkedOrg)) throw new ClientError("找不到檔案", { status: 404 });
      const binary = Uint8Array.from(atob(file.contentBase64), (char) => char.charCodeAt(0));
      return { blob: new Blob([binary], { type: file.mimeType }), name: file.originalName };
    },
    async summary() {
      const actor = requireActor(state);
      const rows = state.data.applications.filter((app) => canViewApplication(actor, app));
      const count = (status: ApplicationStatus) => rows.filter((app) => app.status === status).length;
      const upcoming = state.data.courses.filter((course) => course.status === CourseStatus.PUBLISHED && Date.parse(course.startsAt) > Date.now()).slice(0, 3);
      return {
        draft: count(ApplicationStatus.DRAFT),
        submitted: count(ApplicationStatus.SUBMITTED),
        initialReview: count(ApplicationStatus.INITIAL_REVIEW),
        secondReview: count(ApplicationStatus.SECOND_REVIEW),
        finalReview: count(ApplicationStatus.FINAL_REVIEW),
        needSupplement: count(ApplicationStatus.SUPPLEMENT_REVIEW),
        approved: count(ApplicationStatus.APPROVED),
        rejected: count(ApplicationStatus.REJECTED),
        upcomingCourses: upcoming.length,
        upcoming: upcoming.map((course) => ({ id: course.id, title: course.title, startsAt: course.startsAt, location: course.location })),
      };
    },
    async courses(scope) {
      return state.data.courses
        .filter((course) => scope === "manage" || course.status !== CourseStatus.DRAFT)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((course) => courseDto(state, course));
    },
    async notices() {
      const actor = requireActor(state);
      await scanRenewals();
      return state.data.notificationJobs
        .filter((job) => job.recipientUserId === actor.id && job.type !== "PASSWORD_RESET")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100)
        .map((job) => presentNotice(job, false));
    },
    async adminNotices() {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有此操作的權限", { status: 403 });
      const allowed = hasFeature(state.platform, actor.id, "applications.initial_review") || hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide") || hasFeature(state.platform, actor.id, "audit.view");
      if (!allowed) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      return state.data.notificationJobs
        .filter((job) => job.applicationId && job.type !== "PASSWORD_RESET")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100)
        .map((job) => presentNotice(job, true));
    },
    async mailTemplates() {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      return mailDrafts().map((item) => {
        const draft = DEFAULT_MAIL_TEMPLATES.find((entry) => entry.key === item.key)!;
        return { key: draft.key, label: draft.label, hint: draft.hint, subject: item.subject, body: item.body, version: item.version };
      });
    },
    async saveMailTemplate(key, input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const parsed = mailTemplateWriteSchema.parse(input);
      if (!isMailTemplateKey(key)) throw new ClientError("找不到這一種通知", { status: 404 });
      const current = mailDrafts().find((item) => item.key === key);
      if (!current || current.version !== parsed.expectedVersion) throw new ClientError("內容已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      current.subject = parsed.subject;
      current.body = parsed.body;
      current.version += 1;
      current.updatedAt = new Date().toISOString();
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "MAIL_TEMPLATE_UPDATE", entityType: "MailTemplate", entityId: key, requestId: crypto.randomUUID(), safeChanges: { key }, createdAt: current.updatedAt });
      await save();
      const draft = DEFAULT_MAIL_TEMPLATES.find((item) => item.key === key)!;
      return { key: draft.key, label: draft.label, hint: draft.hint, subject: current.subject, body: current.body, version: current.version };
    },
    async sendMail(input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const parsed = mailSendSchema.parse(input);
      const recipients = state.data.users.filter((user) => user.role === UserRole.APPLICANT && user.isActive && (parsed.audience === "all" || user.id === parsed.userId));
      if (!recipients.length) throw new ClientError("沒有可寄送的業者");
      const batch = crypto.randomUUID();
      const now = new Date().toISOString();
      for (const user of recipients) {
        state.data.notificationJobs.push({
          id: crypto.randomUUID(),
          dedupeKey: `manual:${batch}:${user.id}`,
          type: "MANUAL",
          subject: parsed.subject,
          body: parsed.body,
          recipientUserId: user.id,
          recipientEmail: user.email,
          applicationId: null,
          status: "PENDING",
          attemptCount: 0,
          lastErrorCode: null,
          createdAt: now,
          sentAt: null,
        });
      }
      await deliverPending();
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "MAIL_SEND", entityType: "NotificationJob", entityId: batch, requestId: batch, safeChanges: { audience: parsed.audience, count: recipients.length }, createdAt: now });
      await save();
      const batchJobs = state.data.notificationJobs.filter((item) => item.dedupeKey.startsWith(`manual:${batch}:`));
      const failed = batchJobs.filter((item) => item.status === "FAILED").length;
      return { count: recipients.length, failed, local: failed === 0 && batchJobs.some((item) => item.status === "MOCKED") };
    },
    async organizationNotices(organizationId) {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const org = state.data.organizations.find((item) => item.id === organizationId);
      if (!org) throw new ClientError("找不到業者", { status: 404 });
      const userIds = new Set(state.data.users.filter((user) => user.organizationId === organizationId).map((user) => user.id));
      return state.data.notificationJobs
        .filter((job) => job.recipientUserId && userIds.has(job.recipientUserId) && job.type !== "PASSWORD_RESET")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 200)
        .map((job) => presentNotice(job, true));
    },
    async course(id) {
      const course = state.data.courses.find((item) => item.id === id);
      const actor = actorOf(state);
      const staff = actor && actor.role !== UserRole.APPLICANT;
      if (!course || (!staff && course.status === CourseStatus.DRAFT)) throw new ClientError("找不到課程", { status: 404 });
      return courseDto(state, course);
    },
    async saveCourse(input, id) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有課程管理權限", { status: 403 });
      const current = id ? state.data.courses.find((item) => item.id === id) : undefined;
      if (id && !current) throw new ClientError("找不到課程", { status: 404 });
      if (current && input.expectedVersion !== undefined && current.version !== input.expectedVersion) throw new ClientError("課程已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      const confirmed = current ? occupiedNomineeSeats(state, current.id) : 0;
      const selfPaced = input.delivery === "ONLINE" ? Boolean(input.selfPaced) : false;
      const issues = validateCourseDraft({
        ...input,
        selfPaced,
        hasVideo: Boolean(current?.videoFileId) || Boolean((input.youtubeUrl ?? "").trim()),
        location: input.delivery === "ONLINE" ? "" : input.location,
      }, confirmed);
      if (issues.length) {
        throw new ClientError(issues.map((item) => item.message).join("；") || "課程資料不正確", { fieldErrors: issues });
      }
      const requireLoginToEnroll = Boolean(input.requireLoginToEnroll);
      const now = new Date().toISOString();
      if (!current) {
        state.data.courses.push({ id: crypto.randomUUID(), title: input.title, description: input.description, delivery: input.delivery, track: input.track ?? "BASIC", wizardCardId: input.wizardCardId, youtubeUrl: input.youtubeUrl, imageFileId: null, videoFileId: null, materialFileId: null, videoDurationSeconds: 0, location: input.delivery === "ONLINE" ? "" : input.location, selfPaced, requireLoginToEnroll, startsAt: input.startsAt, endsAt: input.endsAt, registrationOpensAt: input.registrationOpensAt, registrationClosesAt: input.registrationClosesAt, capacity: input.capacity, durationMinutes: input.durationMinutes, requiredAttendanceMinutes: input.requiredAttendanceMinutes, status: input.status, createdById: actor.id, version: 1, createdAt: now, updatedAt: now } as DemoDataset["courses"][number]);
      } else {
        Object.assign(current, { title: input.title, description: input.description, delivery: input.delivery, track: input.track ?? current.track ?? "BASIC", wizardCardId: input.wizardCardId, youtubeUrl: input.youtubeUrl, location: input.delivery === "ONLINE" ? "" : input.location, selfPaced, requireLoginToEnroll, startsAt: input.startsAt, endsAt: input.endsAt, registrationOpensAt: input.registrationOpensAt, registrationClosesAt: input.registrationClosesAt, capacity: input.capacity, durationMinutes: input.durationMinutes, requiredAttendanceMinutes: input.requiredAttendanceMinutes, status: input.status, version: current.version + 1, updatedAt: now });
      }
      await save();
      return courseDto(state, (current ?? state.data.courses.at(-1))!);
    },
    async registerPublicCourse(courseId, input) {
      const course = state.data.courses.find((item) => item.id === courseId);
      if (!course || course.status !== CourseStatus.PUBLISHED) throw new ClientError("找不到課程或不開放報名", { status: 404 });
      if ((course as { requireLoginToEnroll?: boolean }).requireLoginToEnroll) {
        throw new ClientError("本課程須登入業者帳號後才能報名");
      }
      const now = Date.now();
      if (now < Date.parse(course.registrationOpensAt) || now > Date.parse(course.registrationClosesAt)) {
        throw new ClientError("目前不在報名期間");
      }
      const email = input.email.trim().toLowerCase();
      const store = ((state.data as { coursePublicRegistrations?: Array<{
        id: string;
        courseId: string;
        nameZh: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended: boolean;
        attendedAt: string | null;
        recognizedMinutes: number;
        createdAt: string;
      }> }).coursePublicRegistrations ??= []);
      if (store.some((row) => row.courseId === courseId && row.email === email)) {
        throw new ClientError("這個 Email 已報名過本課程", { status: 409 });
      }
      const delivery = (course.delivery ?? "OFFLINE") as "ONLINE" | "OFFLINE";
      if (delivery === "OFFLINE") {
        const publicCount = store.filter((row) => row.courseId === courseId).length;
        const seat = canOccupyNomineeSeats({
          capacity: course.capacity,
          occupiedByOthers: occupiedNomineeSeats(state, courseId) + publicCount,
          incomingCount: 1,
        });
        if (!seat.ok) throw new ClientError(seat.message, { code: seat.code, status: 409 });
      }
      const created = {
        id: crypto.randomUUID(),
        courseId,
        nameZh: input.nameZh,
        organizationUnit: input.organizationUnit,
        jobTitle: input.jobTitle,
        phone: input.phone,
        email,
        attended: false,
        attendedAt: null as string | null,
        recognizedMinutes: 0,
        createdAt: new Date().toISOString(),
      };
      store.push(created);
      await save();
      return created;
    },
    async enroll(courseId) {
      const actor = requireActor(state);
      assertMockServiceUnlocked(state.platform, actor);
      const course = state.data.courses.find((item) => item.id === courseId);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      const existing = state.data.enrollments.find((item) => item.courseId === courseId && item.userId === actor.id);
      const delivery = (course.delivery ?? "OFFLINE") as "ONLINE" | "OFFLINE";
      const publicStore = (state.data as { coursePublicRegistrations?: Array<{ courseId: string }> }).coursePublicRegistrations ?? [];
      const publicCount = publicStore.filter((row) => row.courseId === courseId).length;
      const decision = canEnroll({
        status: course.status,
        registrationOpensAt: course.registrationOpensAt,
        registrationClosesAt: course.registrationClosesAt,
        capacity: course.capacity,
        confirmedCount: delivery === "ONLINE"
          ? occupiedEnrollmentSeats(state, courseId)
          : occupiedNomineeSeats(state, courseId) + publicCount,
        nowIso: new Date().toISOString(),
        existingStatus: existing?.status ?? null,
      });
      if (!decision.ok) throw new ClientError(decision.message, { code: decision.code, status: decision.code === "COURSE_FULL" ? 409 : 400 });
      const now = new Date().toISOString();
      if (existing) {
        const store = ((state.data as { courseCompletionNominees?: Array<{ enrollmentId: string; certificateIssuedAt: string | null }> }).courseCompletionNominees ??= []);
        for (let i = store.length - 1; i >= 0; i -= 1) {
          if (store[i]!.enrollmentId === existing.id && !store[i]!.certificateIssuedAt) store.splice(i, 1);
        }
        Object.assign(existing, { status: EnrollmentStatus.CONFIRMED, cancelledAt: null, attendanceStatus: AttendanceStatus.NOT_RECORDED, attendedMinutes: 0, watchedSeconds: 0, watchUpdatedAt: null, requiredAttendanceMinutesSnapshot: course.requiredAttendanceMinutes, quizPassedAt: null, recognizedMinutes: 0, version: existing.version + 1 });
      } else {
        state.data.enrollments.push({ id: crypto.randomUUID(), courseId, userId: actor.id, status: EnrollmentStatus.CONFIRMED, attendanceStatus: AttendanceStatus.NOT_RECORDED, attendedMinutes: 0, watchedSeconds: 0, watchUpdatedAt: null, requiredAttendanceMinutesSnapshot: course.requiredAttendanceMinutes, attendanceRecordedById: null, attendanceRecordedAt: null, quizPassedAt: null, recognizedMinutes: 0, version: 1, enrolledAt: now, cancelledAt: null });
      }
      await save();
      const row = state.data.enrollments.find((item) => item.courseId === courseId && item.userId === actor.id)!;
      return learningOf(state, row);
    },
    async cancelEnrollment(id) {
      const actor = requireActor(state);
      const enrollment = state.data.enrollments.find((item) => item.id === id && item.userId === actor.id);
      if (!enrollment) throw new ClientError("找不到報名", { status: 404 });
      const course = state.data.courses.find((item) => item.id === enrollment.courseId)!;
      const learning = learningOf(state, enrollment);
      const decision = canCancelEnrollment({ enrollmentStatus: enrollment.status, registrationClosesAt: course.registrationClosesAt, nowIso: new Date().toISOString(), completed: learning.completion === "COMPLETED" });
      if (!decision.ok) throw new ClientError(decision.message);
      const store = ((state.data as { courseCompletionNominees?: Array<{ enrollmentId: string; certificateIssuedAt: string | null }> }).courseCompletionNominees ??= []);
      for (let i = store.length - 1; i >= 0; i -= 1) {
        if (store[i]!.enrollmentId === enrollment.id && !store[i]!.certificateIssuedAt) store.splice(i, 1);
      }
      enrollment.status = EnrollmentStatus.CANCELLED;
      enrollment.cancelledAt = new Date().toISOString();
      enrollment.version += 1;
      await save();
      return learningOf(state, enrollment);
    },
    async learning() {
      const actor = requireActor(state);
      return state.data.enrollments.filter((item) => item.userId === actor.id).map((item) => learningOf(state, item));
    },
    async courseEnrollments(courseId) {
      requireActor(state);
      return state.data.enrollments.filter((item) => item.courseId === courseId).map((item) => learningOf(state, item));
    },
    async attendance(id, input) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有出席登錄權限", { status: 403 });
      const enrollment = state.data.enrollments.find((item) => item.id === id);
      if (!enrollment) throw new ClientError("找不到報名", { status: 404 });
      if (enrollment.version !== input.expectedVersion) throw new ClientError("出席資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      const course = state.data.courses.find((item) => item.id === enrollment.courseId)!;
      if ((course.delivery ?? "OFFLINE") === "ONLINE") throw new ClientError("線上課程以觀看時間計算通過，不能改出席");
      const issues = validateAttendance({ attendanceStatus: input.attendanceStatus, attendedMinutes: input.attendedMinutes, durationMinutes: course.durationMinutes });
      if (issues.length) throw new ClientError("出席資料不正確", { fieldErrors: issues });
      enrollment.attendanceStatus = input.attendanceStatus;
      enrollment.attendedMinutes = input.attendanceStatus === AttendanceStatus.ABSENT ? 0 : input.attendedMinutes;
      enrollment.attendanceRecordedById = actor.id;
      enrollment.attendanceRecordedAt = new Date().toISOString();
      enrollment.version += 1;
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "ATTENDANCE_UPDATE", entityType: "Enrollment", entityId: id, requestId: crypto.randomUUID(), safeChanges: { attendedMinutes: enrollment.attendedMinutes }, createdAt: new Date().toISOString() });
      await save();
      return learningOf(state, enrollment);
    },
    async certificateTemplates() {
      return listCertificateTemplates(state.platform, requireActor(state));
    },
    async saveCertificateTemplate(key, input) {
      const saved = saveCertificateTemplate(state.platform, requireActor(state), key as CertificateTemplateKey, input);
      await save();
      return saved;
    },
    async uploadCertificateLogo(key, file) {
      const saved = await uploadCertificateLogo(state.platform, requireActor(state), state.data, key as CertificateTemplateKey, file);
      await save();
      return saved;
    },
    async uploadCertificateSignature(key, file) {
      const saved = await uploadCertificateSignature(state.platform, requireActor(state), state.data, key as CertificateTemplateKey, file);
      await save();
      return saved;
    },
    async certifications() {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) {
        if (!actor.organizationId) throw new ClientError("這個帳號沒有所屬業者", { status: 403, code: "FORBIDDEN" });
        return state.data.certifications
          .filter((item) => state.data.applications.find((app) => app.id === item.applicationId)?.organizationId === actor.organizationId)
          .map((item) => presentCertification(state, item));
      }
      return state.data.certifications
        .filter((item) => actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER)
        .map((item) => presentCertification(state, item));
    },
    async saveCertification(applicationId, input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "applications.decide")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const app = state.data.applications.find((item) => item.id === applicationId);
      if (!app || app.status !== ApplicationStatus.APPROVED) throw new ClientError("只有已核定案件可以登錄證書", { code: "INVALID_TRANSITION" });
      const signedContract = state.platform.contracts.find((item) => item.applicationId === applicationId && (item.status === "SIGNED" || item.status === "RENEWED"));
      if (!signedContract) throw new ClientError("請先完成簽約確認後再核發證書", { status: 409, code: "INVALID_TRANSITION" });
      const currentCert = state.data.certifications.find((item) => item.applicationId === applicationId);
      const takenNo = state.data.certifications.find((item) => item.certificateNo === input.certificateNo && item.applicationId !== applicationId);
      if (takenNo) throw new ClientError("此證書編號已使用，請更換編號。", { status: 409, code: "VERSION_CONFLICT" });
      if (!currentCert) {
        const eligibility = mockCertificateEligibility(state, app);
        if (!eligibility.learningComplete) throw new ClientError(eligibility.blockers[0] ?? "尚未完成考試或單位資料，不能發證", { status: 409, code: "INVALID_TRANSITION" });
        if (!app.learningReportedAt) throw new ClientError("業者尚未回報學習完成，不能發證", { status: 409, code: "INVALID_TRANSITION" });
      }
      if (currentCert) {
        const storedStartsOn = currentCert.startsOnDate || currentCert.issuedOnDate;
        if (input.startsOnDate && input.startsOnDate !== storedStartsOn) throw new ClientError("已核發證書的生效日期不可直接修改", { status: 409, code: "VALIDATION_ERROR" });
        if (input.validUntilDate && input.validUntilDate !== currentCert.validUntilDate) throw new ClientError("已核發證書的到期日期不可直接修改", { status: 409, code: "VALIDATION_ERROR" });
      }
      const resolvedStartsOn = currentCert ? (currentCert.startsOnDate || currentCert.issuedOnDate) : (input.startsOnDate || input.issuedOnDate);
      const resolvedUntil = currentCert ? currentCert.validUntilDate : (input.validUntilDate || "");
      if (!resolvedUntil) throw new ClientError("請選擇證書到期日", { status: 400, code: "VALIDATION_ERROR" });
      const issues = validateCertificationDates(input.issuedOnDate, resolvedUntil);
      if (issues.length) throw new ClientError("證書日期不正確", { fieldErrors: issues });
      const renewal = mockRenewalPrior(state, app);
      const renewalIssue = renewal ? renewalCertificateStartIssue(input.issuedOnDate, renewal.previousEndsOn) : null;
      if (renewalIssue) throw new ClientError(renewalIssue, { status: 400, code: "VALIDATION_ERROR" });
      const category = state.data.categories.find((item) => item.id === app.categoryId);
      const matched = matchCertificateTemplates({
        categoryCode: category?.code ?? "",
        applyType: typeof app.formData.applyType === "string" ? app.formData.applyType : null,
        mealBreakfast: Boolean(app.formData.mealBreakfast),
        mealLunch: Boolean(app.formData.mealLunch),
        mealDinner: Boolean(app.formData.mealDinner),
        mealDrink: Boolean(app.formData.mealDrink),
        mealSnack: Boolean(app.formData.mealSnack),
      });
      const templateKey = (input.templateKey as CertificateTemplateKey | undefined) ?? matched[0]?.key;
      if (!templateKey) throw new ClientError("找不到對應的證書範本");
      if (matched.length && !matched.some((item) => item.key === templateKey)) {
        throw new ClientError("此案件不能使用所選證書範本");
      }
      const templates = ensureCertificateTemplates(state.platform);
      const template = templates.find((item) => item.key === templateKey);
      if (!template) throw new ClientError("找不到證書範本");
      const def = findCertificateTemplateDef(templateKey);
      const org = state.data.organizations.find((item) => item.id === app.organizationId);
      const values = buildCertificateFillValues({
        organizationName: app.organizationNameSnapshot || org?.organizationName || "",
        siteName: app.siteName,
        addressZh: app.siteAddress || app.organizationAddressSnapshot || org?.address,
        certificateNameEn: typeof app.formData.certificateNameEn === "string" ? app.formData.certificateNameEn : null,
        certificateAddressEn: typeof app.formData.certificateAddressEn === "string" ? app.formData.certificateAddressEn : null,
        certificatePhone: typeof app.formData.certificatePhone === "string" ? app.formData.certificatePhone : null,
        certificateNo: input.certificateNo,
        issuedOnDate: input.issuedOnDate,
        validUntilDate: resolvedUntil,
        template: def,
      });
      const bodyHtml = fillCertificateHtml(template.body, values, template.logoUrl, template.signatureUrl);
      const productAnnex = needsProductAnnex(templateKey, category?.code) ? productAnnexFromFormData(app.formData) : null;
      const now = new Date().toISOString();
      const current = state.data.certifications.find((item) => item.applicationId === applicationId);
      if (current) {
        Object.assign(current, {
          certificateNo: input.certificateNo,
          issuedOnDate: input.issuedOnDate,
          startsOnDate: current.startsOnDate || current.issuedOnDate,
          validUntilDate: current.validUntilDate,
          templateKey,
          bodyHtml,
          productAnnex,
          updatedAt: now,
        });
      } else {
        state.data.certifications.push({
          id: crypto.randomUUID(),
          applicationId,
          certificateNo: input.certificateNo,
          issuedOnDate: input.issuedOnDate,
          startsOnDate: resolvedStartsOn,
          validUntilDate: resolvedUntil,
          templateKey,
          bodyHtml,
          productAnnex,
          registeredById: actor.id,
          registeredAt: now,
          updatedAt: now,
        });
      }
      state.data.auditLogs.unshift({
        id: crypto.randomUUID(),
        actorId: actor.id,
        action: "CERTIFICATION_SAVE",
        entityType: "Certification",
        entityId: applicationId,
        requestId: crypto.randomUUID(),
        safeChanges: { certificateNo: input.certificateNo, templateKey },
        createdAt: now,
      });
      // 續約案件效期跟證書對齊（合約列表 expiresOn 也讀證書）
      const savedCert = state.data.certifications.find((item) => item.applicationId === applicationId);
      if (savedCert && state.platform.renewalCases) {
        for (const row of state.platform.renewalCases) {
          if (row.certificationId !== savedCert.id) continue;
          row.certificateNo = input.certificateNo;
          row.certificateIssuedOn = savedCert.issuedOnDate;
          row.certificateValidUntil = savedCert.validUntilDate;
          row.updatedAt = now;
          row.version += 1;
        }
      }
      const successor = state.data.applications.find((item) => item.id === applicationId);
      if (successor?.priorApplicationId) {
        const priorCert = state.data.certifications.find((item) => item.applicationId === successor.priorApplicationId);
        for (const row of state.platform.renewalCases ?? []) {
          if (row.resultingApplicationId !== successor.id && row.certificationId !== priorCert?.id) continue;
          row.resultingApplicationId = successor.id;
          row.completedAt = row.completedAt ?? now;
          row.updatedAt = now;
          row.version += 1;
        }
        const priorContract = state.platform.contracts.find((item) => item.applicationId === successor.priorApplicationId && item.status === "SIGNED");
        if (priorContract) priorContract.status = "RENEWED";
      }
      await save();
      return (await services.certifications()).find((item) => item.applicationId === applicationId)!;
    },
    async applicationDocument(applicationId, kind = "application") {
      const actor = requireActor(state);
      const app = state.data.applications.find((row) => row.id === applicationId);
      if (!app) throw new ClientError("找不到案件");
      const canSee =
        actor.role === UserRole.ADMIN
        || actor.role === UserRole.CASE_OFFICER
        || app.organizationId === actor.organizationId;
      if (!canSee) throw new ClientError("沒有權限下載此文件", { status: 403 });
      const cert = state.data.certifications.find((row) => row.applicationId === applicationId);
      if (kind === "site-review" && actor.role === UserRole.APPLICANT && !siteResultPublishedToApplicant(app.status)) {
        throw new ClientError("查核結果尚未正式通過，不能下載");
      }
      if (kind === "site-review" && actor.role !== UserRole.APPLICANT && app.status !== "APPROVED" && app.status !== "FINAL_REVIEW") {
        throw new ClientError("查核通過後才可下載查核結果");
      }
      if (kind === "application" && app.status === "DRAFT") {
        throw new ClientError("草稿尚未送件，無法下載申請表");
      }
      const label = kind === "site-review" ? "查核結果" : "申請表";
      const body = `%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%% mock ${label} ${app.applicationNo}\n`;
      const bytes = new TextEncoder().encode(body);
      return { blob: new Blob([bytes], { type: "application/pdf" }), name: `${app.applicationNo}-${label}.pdf` };
    },
    async certificationDocument(applicationId) {
      const actor = requireActor(state);
      const item = state.data.certifications.find((row) => row.applicationId === applicationId);
      if (!item?.bodyHtml) throw new ClientError("尚未發證或沒有證書內容");
      const app = state.data.applications.find((row) => row.id === applicationId);
      if (!app) throw new ClientError("找不到案件");
      const staff = actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER;
      if (!staff) throw new ClientError("找不到證書", { status: 404, code: "NOT_FOUND" });
      const def = item.templateKey ? findCertificateTemplateDef(item.templateKey) : null;
      const title = def?.titleZh ?? "驗證許可證明書";
      const template = item.templateKey
        ? ensureCertificateTemplates(state.platform).find((row) => row.key === item.templateKey)
        : null;
      let annex = parseProductAnnex(item.productAnnex);
      if (!annex && needsProductAnnex(item.templateKey, app.categoryId ? state.data.categories.find((row) => row.id === app.categoryId)?.code : null)) {
        annex = productAnnexFromFormData(app.formData);
        item.productAnnex = annex;
        await save();
      }
      const bytes = await renderCertificateBrowserPdf({
        title,
        certificateNo: item.certificateNo,
        body: item.bodyHtml,
        logoUrl: template?.logoUrl ?? null,
        signatureUrl: template?.signatureUrl ?? null,
        annex: annex
          ? { organizationName: app.organizationNameSnapshot || state.data.organizations.find((org) => org.id === app.organizationId)?.organizationName || "", items: annex.items }
          : null,
        wrapAnnex: productAnnexWrapsForIssue(item.issuedOnDate),
      });
      return { blob: new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }), name: `${item.certificateNo}.pdf` };
    },
    async users(q) {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      return state.data.users
        .filter((user) => !q || user.email.includes(q) || user.displayName.includes(q))
        .map((user) => ({ id: user.id, email: user.email, displayName: user.displayName, role: user.role, organizationName: state.data.organizations.find((org) => org.id === user.organizationId)?.organizationName ?? null, isActive: user.isActive }));
    },
    async createUser(input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const now = new Date().toISOString();
      const id = crypto.randomUUID();
      const role = input.role === "ADMIN" ? UserRole.ADMIN : UserRole.CASE_OFFICER;
      const featureKeys = role === UserRole.ADMIN ? STAFF_FEATURES.map((item) => item.key) : input.features;
      state.data.users.push({ id, email: input.email.toLowerCase(), displayName: input.displayName, role, organizationId: null, isActive: true, createdAt: now, updatedAt: now });
      grantAccountFeatures(state.platform, { id, role }, featureKeys);
      state.digests[id] = await sha256Hex(input.password);
      await save();
    },
    async updateUser(id, input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const user = state.data.users.find((item) => item.id === id);
      if (!user || user.role === UserRole.APPLICANT) throw new ClientError("找不到內部帳號", { status: 404 });
      const admins = state.data.users.filter((item) => item.role === UserRole.ADMIN && item.isActive && item.id !== id);
      if (user.role === UserRole.ADMIN && user.isActive && (input.role !== undefined && input.role !== "ADMIN" || input.isActive === false) && admins.length === 0) {
        throw new ClientError("不能停用或調降最後一位管理員");
      }
      if (input.role) {
        user.role = input.role;
        if (input.role === "ADMIN") {
          grantAccountFeatures(state.platform, { id: user.id, role: UserRole.ADMIN }, STAFF_FEATURES.map((item) => item.key));
        }
      }
      if (input.isActive !== undefined) user.isActive = input.isActive;
      await save();
    },
    async organizations(q) {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      return state.data.organizations
        .filter((org) => !q || org.organizationName.includes(q) || org.taxId.includes(q))
        .map((org) => ({
          ...org,
          promoIntroZh: org.promoIntroZh ?? null,
          promoIntroEn: org.promoIntroEn ?? null,
        }));
    },
    async organizationProfile(lookup) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.CASE_OFFICER) throw new ClientError("沒有此操作的權限", { status: 403 });
      const wide = ["users.manage", "payments.quote", "payments.reconcile", "payments.manage", "contracts.issue", "training.manage"].some((key) => hasFeature(state.platform, actor.id, key));
      const reviews = hasFeature(state.platform, actor.id, "applications.initial_review") || hasFeature(state.platform, actor.id, "applications.site_review") || hasFeature(state.platform, actor.id, "applications.review") || hasFeature(state.platform, actor.id, "applications.decide");
      if (!wide && !reviews) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const organizationId = lookup.organizationId
        ?? (lookup.userId ? state.data.users.find((user) => user.id === lookup.userId && user.role === UserRole.APPLICANT)?.organizationId : undefined)
        ?? (lookup.applicationId ? state.data.applications.find((app) => app.id === lookup.applicationId)?.organizationId : undefined);
      const org = organizationId ? state.data.organizations.find((item) => item.id === organizationId) : undefined;
      if (!org) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
      const limited = !wide && actor.role === UserRole.CASE_OFFICER;
      const apps = state.data.applications
        .filter((app) => app.organizationId === org.id && (!limited || canViewApplication(actor, app)))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 20);
      if (limited && apps.length === 0) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
      return {
        organization: {
          id: org.id,
          organizationName: org.organizationName,
          organizationNameEn: org.organizationNameEn ?? null,
          taxId: org.taxId || null,
          contactName: org.contactName,
          contactPhone: org.contactPhone,
          contactEmail: org.contactEmail,
          address: org.address,
          addressEn: org.addressEn ?? null,
          businessRegistrationName: org.businessRegistrationName ?? null,
          businessRegistrationAddress: org.businessRegistrationAddress ?? null,
          companyScale: org.companyScale ?? null,
          muslimTeam: normalizeMuslimTeam(org.muslimTeam),
          categoryStaff: normalizeCategoryStaffMap(org.categoryStaff),
          promoIntroZh: org.promoIntroZh ?? null,
          promoIntroEn: org.promoIntroEn ?? null,
          createdAt: org.createdAt,
          updatedAt: org.updatedAt,
        },
        accounts: state.data.users.filter((user) => user.organizationId === org.id && user.role === UserRole.APPLICANT).map((user) => ({ id: user.id, email: user.email, displayName: user.displayName, isActive: user.isActive, createdAt: user.createdAt })),
        applications: apps.map((app) => ({ id: app.id, applicationNo: app.applicationNo, categoryName: state.data.categories.find((item) => item.id === app.categoryId)?.name ?? "", status: app.status, updatedAt: app.updatedAt })),
        payments: state.platform.payments.filter((row) => row.organizationId === org.id).slice(0, 20).map((row) => ({ id: row.id, planName: row.planName, amount: row.amount, status: row.status ?? "PENDING", createdAt: row.createdAt ?? row.paidAt ?? org.createdAt })),
        contracts: state.platform.contracts.filter((row) => row.organizationId === org.id).slice(0, 20).map((row) => ({
          id: row.id,
          contractNo: row.contractNo,
          title: row.title,
          status: row.status,
          hasPdf: Boolean(row.pdfFileId || row.officialPdfFileId),
        })),
        certifications: state.data.certifications
          .filter((item) => apps.some((app) => app.id === item.applicationId))
          .slice(0, 20)
          .map((item) => {
            const app = apps.find((row) => row.id === item.applicationId)!;
            return {
              id: item.id,
              applicationId: item.applicationId,
              applicationNo: app.applicationNo,
              categoryName: state.data.categories.find((category) => category.id === app.categoryId)?.name ?? "",
              certificateNo: item.certificateNo,
              issuedOnDate: item.issuedOnDate,
              startsOnDate: item.startsOnDate ?? item.issuedOnDate,
              validUntilDate: item.validUntilDate,
            };
          }),
        documents: (state.platform.organizationDocuments ?? [])
          .filter((item) => item.organizationId === org.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((item) => {
            const file = state.data.files.find((row) => row.id === item.fileId);
            return {
              id: item.id,
              fileId: item.fileId,
              label: item.label,
              kind: item.kind ?? "OTHER",
              originalName: file?.originalName ?? "檔案",
              mimeType: file?.mimeType ?? "application/octet-stream",
              sizeBytes: file?.sizeBytes ?? 0,
              createdAt: item.createdAt,
            };
          }),
        applicationsLimited: limited,
      };
    },
    async paymentDesk() {
      return paymentDesk(state.platform, requireActor(state), state.data);
    },
    async selectPlan(input) {
      const saved = selectPlan(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async selectPlans(input) {
      const saved = selectPlans(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async selectPlanWizard(input) {
      const saved = selectPlanWizard(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async confirmReconciliation(input) {
      const saved = confirmReconciliation(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async saveAccountingContractDraft(input) {
      const saved = saveAccountingContractDraft(state.platform, requireActor(state), state.data, input.paymentId, {
        bodySnapshot: input.bodySnapshot,
        expectedVersion: input.expectedVersion,
      });
      await save();
      return saved;
    },
    async confirmAccountingContract(input) {
      const saved = confirmAccountingContract(state.platform, requireActor(state), state.data, input.paymentId, {
        bodySnapshot: input.bodySnapshot,
        expectedVersion: input.expectedVersion,
      });
      await save();
      return saved;
    },
    async sendAccountingNotice(input) {
      const saved = sendAccountingNotice(state.platform, requireActor(state), input.paymentId, {
        body: input.body,
        subject: input.subject,
      });
      await save();
      return saved;
    },
    async reviewPayment(input) {
      const saved = reviewPayment(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async extendPaymentDue(input) {
      const saved = extendPaymentDue(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async uploadPaymentReceipt(paymentId, file) {
      const saved = await uploadPaymentReceipt(state.platform, requireActor(state), state.data, paymentId, file);
      await save();
      return saved;
    },
    async paymentReceipt(paymentId) {
      return paymentReceipt(state.platform, requireActor(state), state.data, paymentId);
    },
    async markPaidPending(paymentId) {
      return markPaidPending(state.platform, requireActor(state), paymentId);
    },
    async uploadPlanImage(planId, file, caption) {
      const saved = await uploadPlanImage(state.platform, requireActor(state), state.data, planId, file, caption);
      await save();
      return saved;
    },
    async removePlanImage(planId, imageId) {
      const saved = removePlanImage(state.platform, requireActor(state), state.data, planId, imageId);
      await save();
      return saved;
    },
    async createPlan(input) {
      const saved = createPlan(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async listWizardCategories() {
      return listWizardCategories(state.platform, requireActor(state), false);
    },
    async createWizardCategory(input) {
      const saved = createWizardCategory(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async updateWizardCategory(id, input) {
      const saved = updateWizardCategory(state.platform, requireActor(state), state.data, id, input);
      await save();
      return saved;
    },
    async deleteWizardCategory(id) {
      const saved = deleteWizardCategory(state.platform, requireActor(state), state.data, id);
      await save();
      return saved;
    },
    async deletePlan(id) {
      const saved = deletePlan(state.platform, requireActor(state), state.data, id);
      await save();
      return saved;
    },
    async updatePlan(id, input) {
      const saved = updatePlan(state.platform, requireActor(state), state.data, id, input);
      await save();
      return saved;
    },
    async recordPayment(input) {
      const saved = recordPayment(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async myPayments() {
      return myPayments(state.platform, requireActor(state), state.data);
    },
    async startCheckout(paymentId) {
      const saved = markPaidPending(state.platform, requireActor(state), paymentId);
      return { action: "https://payment.local/mock-paid-pending", fields: { paymentId: saved.id, status: saved.status } };
    },
    async importTemplate(type) {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const headers = type === "ORGANIZATIONS" ? ["organizationName", "taxId", "contactName", "contactPhone", "contactEmail", "address"] : ["taxId", "categoryCode", "siteName", "siteAddress", "applicationDescription", "sourceRecordKey"];
      return toCsv(headers, []);
    },
    async importPreview(type, csv) {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const parsed = rowsToObjects(parseCsv(csv));
      const rows = parsed.records.map((record, index) => {
        const messages: string[] = [];
        if (type === "ORGANIZATIONS" && !/^\d{8}$/.test(record.taxId ?? "")) messages.push("taxId 暫定需為 8 位數字");
        if (type === "APPLICATION_DRAFTS" && (!record.taxId || !record.categoryCode || !record.sourceRecordKey)) messages.push("必填欄位不足");
        return { rowNumber: index + 2, ok: messages.length === 0, messages, preview: record };
      });
      const batch = { id: crypto.randomUUID(), type, status: "PREVIEWED" as const, rows, records: parsed.records, ready: rows.every((row) => row.ok) && rows.length > 0, errorCount: rows.filter((row) => !row.ok).length, rowCount: rows.length };
      state.imports.push(batch);
      await save();
      return batch;
    },
    async importCommit(id, requestId) {
      if (!hasFeature(state.platform, requireActor(state).id, "users.manage")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      const batch = state.imports.find((item) => item.id === id);
      if (!batch) throw new ClientError("找不到匯入批次", { status: 404 });
      if (batch.status === "COMMITTED" && batch.commitKey === requestId) return { committed: batch.committed };
      if (!batch.ready) throw new ClientError("預覽仍有錯誤，尚未寫入");
      const before = state.data.organizations.length + state.data.applications.length;
      try {
        if (batch.type === "ORGANIZATIONS") {
          for (const record of batch.records) {
            if (state.data.organizations.some((org) => org.taxId === record.taxId)) throw new Error("重複統編");
            const now = new Date().toISOString();
            state.data.organizations.push({
              id: crypto.randomUUID(),
              organizationName: record.organizationName ?? "",
              organizationNameEn: "",
              taxId: record.taxId ?? "",
              contactName: record.contactName ?? "",
              contactPhone: record.contactPhone ?? "",
              contactEmail: record.contactEmail ?? "",
              address: record.address ?? "",
              addressEn: "",
              businessRegistrationName: "",
              businessRegistrationAddress: "",
              companyScale: "",
              muslimTeam: emptyMuslimTeam(),
              categoryStaff: {},
              promoIntroZh: null,
              promoIntroEn: null,
              createdAt: now,
              updatedAt: now,
            });
          }
        } else {
          const pending: DemoDataset["applications"] = [];
          let nextSequence = state.sequence;
          for (const record of batch.records) {
            const organization = state.data.organizations.find((org) => org.taxId === record.taxId);
            const category = state.data.categories.find((item) => item.code === record.categoryCode);
            const version = state.data.formVersions.filter((item) => item.categoryId === category?.id).sort((a, b) => b.version - a.version)[0];
            const owner = state.data.users.find((user) => user.organizationId === organization?.id && user.role === UserRole.APPLICANT);
            if (!organization || !category || !version || !owner) throw new Error("找不到業者或類別");
            const duplicate = [...state.data.applications, ...pending].some((app) => app.sourceSystem === "CSV_IMPORT" && app.sourceRecordKey === record.sourceRecordKey);
            if (duplicate) throw new Error("重複來源鍵");
            const now = new Date().toISOString();
            const applicationNo = formatApplicationNo(taipeiYear(), nextSequence);
            nextSequence += 1;
            pending.push({
              id: crypto.randomUUID(),
              applicationNo,
              organizationId: organization.id,
              createdById: owner.id,
              categoryId: category.id,
              categoryFormVersionId: version.id,
              status: ApplicationStatus.DRAFT,
              resumeStatus: null,
              assignedToId: null,
              siteReviewerId: null,
              siteReviewScheduledAt: null,
              siteChecks: [],
              version: 1,
              organizationNameSnapshot: organization.organizationName,
              taxIdSnapshot: organization.taxId,
              contactNameSnapshot: organization.contactName,
              contactPhoneSnapshot: organization.contactPhone,
              contactEmailSnapshot: organization.contactEmail,
              organizationAddressSnapshot: organization.address,
              businessRegistrationNameSnapshot: organization.businessRegistrationName ?? null,
              businessRegistrationAddressSnapshot: organization.businessRegistrationAddress ?? null,
              siteName: record.siteName || null,
              siteAddress: record.siteAddress || null,
              applicationDescription: record.applicationDescription || null,
              declarationAccepted: false,
              formData: {},
              sourceSystem: "CSV_IMPORT",
              sourceRecordKey: record.sourceRecordKey ?? null,
              priorApplicationId: null,
              submittedAt: null,
              decidedAt: null,
              createdAt: now,
              updatedAt: now,
            });
          }
          state.sequence = nextSequence;
          state.data.applications.unshift(...pending);
        }
        batch.status = "COMMITTED";
        batch.commitKey = requestId;
        batch.committed = state.data.organizations.length + state.data.applications.length - before;
        await save();
        return { committed: batch.committed };
      } catch {
        throw new ClientError("整批未匯入");
      }
    },
    async exportApplications() {
      const actor = requireActor(state);
      const rows = state.data.applications.filter((app) => canViewApplication(actor, app));
      return toCsv(["applicationNo", "status"], rows.map((app) => [app.applicationNo, app.status]));
    },
    async savedReports() {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      return state.platform.reports.map(({ createdById: _createdById, ...report }) => report);
    },
    async saveReport(input, id) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const duplicate = state.platform.reports.find((report) => report.name === input.name && report.id !== id);
      if (duplicate) throw new ClientError("這個報表名稱已經用過");
      const now = new Date().toISOString();
      if (!id) {
        const created = { id: crypto.randomUUID(), name: input.name, selections: input.selections, chartKind: input.chartKind, chartField: input.chartField, version: 1, updatedAt: now, createdById: actor.id };
        state.platform.reports.unshift(created);
        await save();
        const { createdById: _createdById, ...report } = created;
        return report;
      }
      const current = state.platform.reports.find((report) => report.id === id);
      if (!current) throw new ClientError("找不到報表", { status: 404, code: "NOT_FOUND" });
      if (input.expectedVersion !== undefined && input.expectedVersion !== current.version) throw new ClientError("這份報表已被其他人更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      current.name = input.name;
      current.selections = input.selections;
      current.chartKind = input.chartKind;
      current.chartField = input.chartField;
      current.version += 1;
      current.updatedAt = now;
      await save();
      const { createdById: _createdById, ...report } = current;
      return report;
    },
    async deleteReport(id) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const index = state.platform.reports.findIndex((report) => report.id === id);
      if (index < 0) throw new ClientError("找不到報表", { status: 404, code: "NOT_FOUND" });
      state.platform.reports.splice(index, 1);
      await save();
    },
    async exportReport(id) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const report = state.platform.reports.find((item) => item.id === id);
      if (!report) throw new ClientError("找不到報表", { status: 404, code: "NOT_FOUND" });
      return reportSectionsCsv(report.selections.map((selection) => {
        const fields = selection.fieldKeys.map((key) => reportFieldsFor(selection.source).find((field) => field.key === key)).filter((field) => field !== undefined);
        const rows = reportRows(state, actor, selection.source);
        return { title: sourceLabel(selection.source), headers: fields.map((field) => field.label), rows: rows.map((row) => fields.map((field) => row[field.key] ?? "")) };
      }));
    },
    async previewReport(input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const selections = reportSelectionsSchema.parse(input.selections);
      return reportPreviewSchema.parse({
        sections: selections.map((selection) => {
          const fields = selection.fieldKeys.map((key) => reportFieldsFor(selection.source).find((field) => field.key === key)).filter((field) => field !== undefined);
          const rows = reportRows(state, actor, selection.source);
          return {
            source: selection.source,
            label: sourceLabel(selection.source),
            columns: fields.map((field) => ({ key: field.key, label: field.label })),
            rows: rows.slice(0, 100).map((row) => Object.fromEntries(fields.map((field) => [field.key, row[field.key] ?? ""]))),
            total: rows.length,
            groups: fields.map((field) => ({ fieldKey: field.key, label: field.label, points: countReportValues(rows, field.key) })),
          };
        }),
      });
    },
    async exportEnrollments(courseId) {
      requireActor(state);
      const rows = await services.courseEnrollments(courseId);
      return toCsv(["userName", "attendanceStatus", "attendedMinutes", "recognizedMinutes", "trainingCertificateNo", "trainingCertificateIssuedOn", "trainingCertificateValidUntil"], rows.map((row) => [row.userName, row.attendanceStatus, row.attendedMinutes, row.recognizedMinutes, row.trainingCertificateNo ?? "", row.trainingCertificateIssuedOn ?? "", row.trainingCertificateValidUntil ?? ""]));
    },
    async audit(query) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "audit.view")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const cutoff = auditRetentionCutoff().toISOString();
      const kept = state.data.auditLogs.filter((log) => log.createdAt >= cutoff);
      if (kept.length !== state.data.auditLogs.length) {
        state.data.auditLogs = kept;
        await save();
      }
      const category = query?.category && query.category !== "ALL" ? query.category : "";
      const rows = kept
        .filter((log) => !category || auditCategoryOf(log.action) === category)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      const page = query?.page ?? 1;
      const pageSize = 100;
      const items = rows.slice((page - 1) * pageSize, page * pageSize).map((log) => ({
        ...log,
        actorName: state.data.users.find((user) => user.id === log.actorId)?.displayName ?? null,
      }));
      return { items, meta: { page, pageSize, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / pageSize)) } };
    },
    async publicSite() {
      return publicSite(state.platform, state.data.files);
    },
    async adminSite() {
      return adminSite(state.platform, requireActor(state), state.data.files);
    },
    async saveSite(slot, input) {
      const saved = saveSite(state.platform, requireActor(state), state.data.files, slot, input);
      await save();
      return saved;
    },
    async uploadCourseImage(id, file) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有課程管理權限", { status: 403 });
      const course = state.data.courses.find((item) => item.id === id);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = detectFileSignature(bytes);
      if (!mime || mime === "application/pdf") throw new ClientError("圖片只接受 JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
      const stored = await rememberFile(state.data, actor.id, file.name || "image", mime, bytes);
      course.imageFileId = stored.id;
      course.version += 1;
      course.updatedAt = new Date().toISOString();
      await save();
      return courseDto(state, course);
    },
    async uploadCourseVideo(id, file, durationSeconds) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有課程管理權限", { status: 403 });
      const course = state.data.courses.find((item) => item.id === id);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      if ((course.delivery ?? "OFFLINE") !== "ONLINE") throw new ClientError("只有線上課程可以上傳影片");
      if (!Number.isInteger(durationSeconds) || durationSeconds < 1) throw new ClientError("無法讀取影片長度");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = detectCourseVideo(bytes);
      if (!mime) throw new ClientError("課程影片只接受 MP4 或 WebM", { code: "UNSUPPORTED_FILE_TYPE" });
      const stored = await rememberFile(state.data, actor.id, file.name || "video", mime, bytes);
      course.videoFileId = stored.id;
      course.videoDurationSeconds = durationSeconds;
      course.version += 1;
      course.updatedAt = new Date().toISOString();
      await save();
      return courseDto(state, course);
    },
    async uploadCourseMaterial(id, file) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有課程管理權限", { status: 403 });
      const course = state.data.courses.find((item) => item.id === id);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = detectFileSignature(bytes);
      if (!mime) throw new ClientError("上課資料只接受 PDF、JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
      const stored = await rememberFile(state.data, actor.id, file.name || "material", mime, bytes);
      course.materialFileId = stored.id;
      course.version += 1;
      course.updatedAt = new Date().toISOString();
      await save();
      return courseDto(state, course);
    },
    async downloadCourseMaterial(courseId) {
      const actor = requireActor(state);
      const course = state.data.courses.find((item) => item.id === courseId);
      const file = course?.materialFileId ? state.data.files.find((item) => item.id === course.materialFileId) : undefined;
      if (!course || !file) throw new ClientError("這門課還沒有上課資料", { status: 404 });
      const staff = actor.role !== UserRole.APPLICANT;
      const enrolled = state.data.enrollments.some((item) => item.courseId === courseId && item.userId === actor.id && item.status === EnrollmentStatus.CONFIRMED);
      if (!staff && !enrolled) throw new ClientError("報名後才能下載這門課的上課資料", { status: 403 });
      const binary = atob(file.contentBase64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      return { blob: new Blob([bytes], { type: file.mimeType }), name: file.originalName };
    },
    async listAuthorizedResources(scope = "portal") {
      const actor = requireActor(state);
      if (scope === "manage" && actor.role === UserRole.APPLICANT) throw new ClientError("沒有資源管理權限", { status: 403 });
      const store = ((state.data as { authorizedResources?: Array<{
        id: string;
        title: string;
        description: string;
        fileId: string;
        sortOrder: number;
        isPublished: boolean;
        createdAt: string;
        updatedAt: string;
      }> }).authorizedResources ??= []);
      const rows = scope === "portal" ? store.filter((row) => row.isPublished) : store;
      return [...rows]
        .sort((a, b) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt))
        .map((row) => {
          const file = state.data.files.find((item) => item.id === row.fileId);
          return {
            id: row.id,
            title: row.title,
            description: row.description,
            fileName: file?.originalName ?? "檔案",
            sortOrder: row.sortOrder,
            isPublished: row.isPublished,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          };
        });
    },
    async uploadAuthorizedResource(input) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有資源管理權限", { status: 403 });
      if (!input.title.trim()) throw new ClientError("請填標題");
      const bytes = new Uint8Array(await input.file.arrayBuffer());
      const mime = detectFileSignature(bytes);
      if (!mime) throw new ClientError("授權資源只接受 PDF、JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
      const stored = await rememberFile(state.data, actor.id, input.file.name || "resource", mime, bytes);
      const now = new Date().toISOString();
      const store = ((state.data as { authorizedResources?: Array<{
        id: string;
        title: string;
        description: string;
        fileId: string;
        sortOrder: number;
        isPublished: boolean;
        createdAt: string;
        updatedAt: string;
      }> }).authorizedResources ??= []);
      const row = {
        id: crypto.randomUUID(),
        title: input.title.trim(),
        description: (input.description ?? "").trim(),
        fileId: stored.id,
        sortOrder: input.sortOrder ?? store.length,
        isPublished: input.isPublished ?? true,
        createdAt: now,
        updatedAt: now,
      };
      store.push(row);
      await save();
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        fileName: stored.originalName,
        sortOrder: row.sortOrder,
        isPublished: row.isPublished,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    },
    async updateAuthorizedResource(id, input) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有資源管理權限", { status: 403 });
      const store = ((state.data as { authorizedResources?: Array<{
        id: string;
        title: string;
        description: string;
        fileId: string;
        sortOrder: number;
        isPublished: boolean;
        createdAt: string;
        updatedAt: string;
      }> }).authorizedResources ??= []);
      const row = store.find((item) => item.id === id);
      if (!row) throw new ClientError("找不到授權資源", { status: 404 });
      row.title = input.title.trim();
      row.description = (input.description ?? "").trim();
      if (input.sortOrder != null) row.sortOrder = input.sortOrder;
      if (input.isPublished != null) row.isPublished = input.isPublished;
      row.updatedAt = new Date().toISOString();
      await save();
      const file = state.data.files.find((item) => item.id === row.fileId);
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        fileName: file?.originalName ?? "檔案",
        sortOrder: row.sortOrder,
        isPublished: row.isPublished,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    },
    async deleteAuthorizedResource(id) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有資源管理權限", { status: 403 });
      const store = ((state.data as { authorizedResources?: Array<{ id: string }> }).authorizedResources ??= []);
      const index = store.findIndex((item) => item.id === id);
      if (index < 0) throw new ClientError("找不到授權資源", { status: 404 });
      store.splice(index, 1);
      await save();
      return { ok: true as const };
    },
    async downloadAuthorizedResource(id) {
      const actor = requireActor(state);
      const store = ((state.data as { authorizedResources?: Array<{
        id: string;
        fileId: string;
        isPublished: boolean;
      }> }).authorizedResources ??= []);
      const row = store.find((item) => item.id === id);
      if (!row) throw new ClientError("找不到授權資源", { status: 404 });
      const staff = actor.role !== UserRole.APPLICANT;
      if (!staff && !row.isPublished) throw new ClientError("找不到授權資源", { status: 404 });
      const file = state.data.files.find((item) => item.id === row.fileId);
      if (!file) throw new ClientError("找不到檔案", { status: 404 });
      const binary = atob(file.contentBase64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      return { blob: new Blob([bytes], { type: file.mimeType }), name: file.originalName };
    },
    async startCourseQuiz(enrollmentId) {
      const session = await beginMockCourseQuiz(state, enrollmentId);
      await save();
      return { attemptId: session.attemptId, drawCount: session.drawCount, passCount: session.passCount, questions: session.questions };
    },
    async sendCourseQuizInvite(enrollmentId, input) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有此操作的權限", { status: 403 });
      const parsed = courseQuizInviteSendSchema.parse(input);
      const enrollment = state.data.enrollments.find((item) => item.id === enrollmentId && item.status === EnrollmentStatus.CONFIRMED);
      const course = enrollment ? state.data.courses.find((item) => item.id === enrollment.courseId) : undefined;
      const user = enrollment ? state.data.users.find((item) => item.id === enrollment.userId) : undefined;
      if (!enrollment || !course || !user) throw new ClientError("找不到有效報名", { status: 404 });
      if (enrollment.quizPassedAt) throw new ClientError("這位學員已通過測驗");
      const quiz = courseQuizState({
        enrollmentStatus: enrollment.status,
        attendanceStatus: enrollment.attendanceStatus,
        delivery: course.delivery,
        watchedSeconds: enrollment.watchedSeconds ?? 0,
        videoDurationSeconds: course.videoDurationSeconds ?? 0,
        endsAtIso: course.endsAt,
        nowIso: new Date().toISOString(),
        quizPassedAt: enrollment.quizPassedAt ?? null,
        recognizedMinutes: enrollment.recognizedMinutes ?? 0,
      });
      if (!quiz.quizReady) throw new ClientError(quiz.quizBlockedReason || "目前還不能寄測驗連結");
      state.data.courseQuestions ??= [];
      const bankCount = state.data.courseQuestions.filter((item) => item.isActive).length;
      if (bankCount < parsed.drawCount) throw new ClientError(`一般課題庫至少需要 ${parsed.drawCount} 題才能寄出測驗連結`);
      const policy = state.data.trainingPolicy;
      const passCount = resolveInvitePassCount(
        parsed.drawCount,
        policy.courseQuizDrawCount,
        policy.courseQuizPassCount,
        parsed.passCount,
      );
      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      state.data.courseQuizInvites ??= [];
      state.data.courseQuizInvites.push({
        id: crypto.randomUUID(),
        token,
        enrollmentId: enrollment.id,
        userId: enrollment.userId,
        drawCount: parsed.drawCount,
        passCountSnapshot: passCount,
        expiresAt,
        usedAt: null,
        createdById: actor.id,
        createdAt: new Date().toISOString(),
      });
      const quizPath = `/portal/training/quiz?invite=${encodeURIComponent(token)}`;
      const inviteUrl = `/login?next=${encodeURIComponent(quizPath)}`;
      state.data.notificationJobs.push({
        id: crypto.randomUUID(),
        dedupeKey: `quiz-invite:${enrollment.id}:${token.slice(0, 12)}`,
        type: NotificationType.QUIZ_INVITE,
        recipientUserId: user.id,
        recipientEmail: user.email,
        applicationId: null,
        status: NotificationJobStatus.MOCKED,
        subject: `【教育訓練】${course.title} 測驗連結`,
        body: `${user.displayName} 您好：\n\n請開啟 ${inviteUrl} 參加「${course.title}」線上測驗（隨機 ${parsed.drawCount} 題）。`,
        attemptCount: 1,
        lastErrorCode: "MAIL_DRIVER_CONSOLE",
        createdAt: new Date().toISOString(),
        sentAt: null,
      });
      await save();
      return { sent: true, drawCount: parsed.drawCount, passCount, expiresAt, recipientEmail: user.email, demoInviteUrl: inviteUrl };
    },
    async redeemCourseQuizInvite(token) {
      const actor = requireActor(state);
      const parsed = courseQuizInviteRedeemSchema.parse({ token });
      state.data.courseQuizInvites ??= [];
      const invite = state.data.courseQuizInvites.find((item) => item.token === parsed.token);
      if (!invite || Date.parse(invite.expiresAt) < Date.now()) throw new ClientError("測驗連結無效或已過期");
      if (invite.userId !== actor.id) throw new ClientError("此測驗連結屬於其他帳號，請用收到信件的帳號登入", { status: 403 });
      if (!invite.usedAt) invite.usedAt = new Date().toISOString();
      state.data.courseQuizAttempts = (state.data.courseQuizAttempts ?? []).filter(
        (item) => !(item.enrollmentId === invite.enrollmentId && item.userId === actor.id && !item.submittedAt),
      );
      await save();
      return beginMockCourseQuiz(state, invite.enrollmentId, { drawCount: invite.drawCount, passCount: invite.passCountSnapshot });
    },
    async completionRosterPrefill() {
      requireActor(state);
      return { members: [], sourceApplicationId: null, reason: "manual" as const };
    },
    async listHourProofs() {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可查看時數證明", { status: 403 });
      return [];
    },
    async hourProofDocument() {
      throw new ClientError("找不到證明", { status: 404, code: "NOT_FOUND" });
    },
    async listQuizProofs() {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可查看核發證明", { status: 403 });
      return [];
    },
    async quizProofDocument() {
      throw new ClientError("找不到證明", { status: 404, code: "NOT_FOUND" });
    },
    async listCourseCompletionNominees(enrollmentId) {
      const actor = requireActor(state);
      const enrollment = state.data.enrollments.find((item) => item.id === enrollmentId && item.userId === actor.id);
      if (!enrollment) throw new ClientError("找不到報名", { status: 404 });
      type NomineeRow = {
        id: string;
        enrollmentId: string;
        courseId: string;
        nameZh: string;
        nameEn: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended?: boolean;
        attendedAt?: string | null;
        recognizedMinutes?: number;
        certificateNo: string | null;
        certificateIssuedAt: string | null;
        createdAt: string;
      };
      const store = ((state.data as { courseCompletionNominees?: NomineeRow[] }).courseCompletionNominees ??= []);
      return store.filter((row) => row.enrollmentId === enrollmentId).map((row) => ({
        ...row,
        organizationUnit: row.organizationUnit ?? "",
        jobTitle: row.jobTitle ?? "",
        phone: row.phone ?? "",
        attended: Boolean(row.attended),
        attendedAt: row.attendedAt ?? null,
        recognizedMinutes: row.recognizedMinutes ?? 0,
      }));
    },
    async submitCourseCompletionNominees(enrollmentId, input) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可提交完課名單", { status: 403 });
      const enrollment = state.data.enrollments.find((item) => item.id === enrollmentId && item.userId === actor.id);
      if (!enrollment) throw new ClientError("找不到報名", { status: 404 });
      if (enrollment.status !== EnrollmentStatus.CONFIRMED) throw new ClientError("請先完成報名，再登錄學員名單");
      const course = state.data.courses.find((item) => item.id === enrollment.courseId);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      type NomineeRow = {
        id: string;
        enrollmentId: string;
        courseId: string;
        organizationId: string;
        nameZh: string;
        nameEn: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended?: boolean;
        attendedAt?: string | null;
        recognizedMinutes?: number;
        certificateNo: string | null;
        certificateIssuedAt: string | null;
        createdAt: string;
      };
      const store = ((state.data as { courseCompletionNominees?: NomineeRow[] }).courseCompletionNominees ??= []);
      const delivery = (course.delivery ?? "OFFLINE") as "ONLINE" | "OFFLINE";
      const isOnline = delivery === "ONLINE";
      const existing = store.filter((row) => row.enrollmentId === enrollmentId);
      const issued = existing.filter((row) => row.certificateIssuedAt);
      const issuedByPerson = new Map(issued.map((row) => [`${row.nameZh.trim()}|${row.email.toLowerCase()}`, row]));
      if (!isOnline && issued.length > 0) {
        throw new ClientError("這筆報名已寄出完課證明，不可再改名單");
      }
      const parsed = courseCompletionNomineesWriteSchema.parse(input).nominees.map((nominee) => ({
        nameZh: nominee.nameZh,
        nameEn: (nominee.nameEn?.trim() || nominee.nameZh).trim(),
        organizationUnit: nominee.organizationUnit,
        jobTitle: nominee.jobTitle,
        phone: nominee.phone,
        email: nominee.email.trim().toLowerCase(),
      }));
      const maxNominees = maxCompletionNomineesForDelivery(delivery);
      if (parsed.length > maxNominees) {
        throw new ClientError(
          isOnline
            ? `線上課程每個帳號領證明最多 ${maxNominees} 人`
            : `實體課程學員名單最多 ${maxNominees} 人`,
        );
      }
      const incomingPeople = new Set(parsed.map((item) => `${item.nameZh.trim()}|${item.email}`));
      if (incomingPeople.size !== parsed.length) throw new ClientError("同一人不可重複列入名單");
      for (const row of issued) {
        if (!incomingPeople.has(`${row.nameZh.trim()}|${row.email.toLowerCase()}`)) {
          throw new ClientError(`已發證明的學員（${row.nameZh}）不可移除`);
        }
      }
      if (isOnline && issued.length >= maxNominees && parsed.some((item) => !issuedByPerson.has(`${item.nameZh.trim()}|${item.email}`))) {
        throw new ClientError(`本帳號本課已滿 ${maxNominees} 人，不可再新增`);
      }
      if (!isOnline) {
        const seat = canOccupyNomineeSeats({
          capacity: course.capacity,
          occupiedByOthers: occupiedNomineeSeats(state, enrollment.courseId, enrollmentId),
          incomingCount: parsed.length,
        });
        if (!seat.ok) {
          throw new ClientError(seat.message, { code: seat.code, status: 409 });
        }
      }
      const now = new Date();
      const keep = store.filter((row) => row.enrollmentId !== enrollmentId || Boolean(row.certificateIssuedAt));
      store.length = 0;
      store.push(...keep);
      const created = parsed
        .filter((nominee) => !issuedByPerson.has(`${nominee.nameZh.trim()}|${nominee.email}`))
        .map((nominee) => ({
          id: crypto.randomUUID(),
          enrollmentId,
          courseId: enrollment.courseId,
          organizationId: actor.organizationId!,
          nameZh: nominee.nameZh,
          nameEn: nominee.nameEn,
          organizationUnit: nominee.organizationUnit,
          jobTitle: nominee.jobTitle,
          phone: nominee.phone,
          email: nominee.email,
          attended: false,
          attendedAt: null as string | null,
          recognizedMinutes: 0,
          certificateNo: null,
          certificateIssuedAt: null,
          createdAt: now.toISOString(),
        }));
      store.push(...created);
      await save();
      const all = store
        .filter((row) => row.enrollmentId === enrollmentId)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      return all.map(({ organizationId: _org, ...row }) => ({
        ...row,
        attended: Boolean(row.attended),
        attendedAt: row.attendedAt ?? null,
        recognizedMinutes: row.recognizedMinutes ?? 0,
      }));
    },
    async courseRosterStats(courseId) {
      requireActor(state);
      const course = state.data.courses.find((item) => item.id === courseId);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      const store = ((state.data as { courseCompletionNominees?: Array<{
        id: string;
        enrollmentId: string;
        courseId: string;
        organizationId: string;
        nameZh: string;
        organizationUnit?: string;
        jobTitle?: string;
        phone?: string;
        email: string;
        certificateNo: string | null;
        attended?: boolean;
        attendedAt?: string | null;
        recognizedMinutes?: number;
        createdAt?: string;
      }> }).courseCompletionNominees ?? []).filter((row) => row.courseId === courseId);
      const publicStore = ((state.data as { coursePublicRegistrations?: Array<{
        id: string;
        courseId: string;
        nameZh: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended: boolean;
        attendedAt: string | null;
        recognizedMinutes: number;
        createdAt: string;
      }> }).coursePublicRegistrations ?? []).filter((row) => row.courseId === courseId);
      const vendorRows = store.map((row) => {
        const quiz = (state.data.quizMailInvites ??= [])
          .filter((item) => item.organizationId === row.organizationId && item.recipientEmail.toLowerCase() === row.email.toLowerCase() && (item.track ?? "BASIC") === (course.track ?? "BASIC"))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const submitted = quiz?.submittedAt != null;
        const org = state.data.organizations.find((item) => item.id === row.organizationId);
        return {
          id: row.id,
          source: "VENDOR" as const,
          organizationId: row.organizationId as string | null,
          organizationName: org?.organizationName ?? "—",
          nameZh: row.nameZh,
          organizationUnit: row.organizationUnit ?? "",
          jobTitle: row.jobTitle ?? "",
          delivery: (course.delivery ?? "OFFLINE") as "ONLINE" | "OFFLINE",
          score: submitted ? (quiz?.correctCount ?? 0) : null,
          scoreTotal: submitted ? (quiz?.drawCount ?? null) : null,
          phone: row.phone ?? "",
          email: row.email,
          enrollmentId: row.enrollmentId as string | null,
          certificateNo: row.certificateNo,
          attended: Boolean(row.attended),
          attendedAt: row.attendedAt ?? null,
          recognizedMinutes: row.recognizedMinutes ?? 0,
          createdAt: row.createdAt ?? "",
        };
      });
      const guestRows = publicStore.map((row) => ({
        id: row.id,
        source: "PUBLIC" as const,
        organizationId: null as string | null,
        organizationName: "公開報名",
        nameZh: row.nameZh,
        organizationUnit: row.organizationUnit,
        jobTitle: row.jobTitle,
        delivery: (course.delivery ?? "OFFLINE") as "ONLINE" | "OFFLINE",
        score: null as number | null,
        scoreTotal: null as number | null,
        phone: row.phone,
        email: row.email,
        enrollmentId: null as string | null,
        certificateNo: null as string | null,
        attended: row.attended,
        attendedAt: row.attendedAt,
        recognizedMinutes: row.recognizedMinutes,
        createdAt: row.createdAt,
      }));
      return [...vendorRows, ...guestRows]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((row, index) => {
          const { createdAt: _c, ...rest } = row;
          return { serial: index + 1, ...rest };
        });
    },
    async listCourseStudents() {
      requireActor(state);
      type NomineeRow = {
        id: string;
        enrollmentId: string;
        courseId: string;
        organizationId: string;
        nameZh: string;
        organizationUnit?: string;
        jobTitle?: string;
        phone?: string;
        email: string;
        certificateNo: string | null;
        attended?: boolean;
        attendedAt?: string | null;
        recognizedMinutes?: number;
        createdAt?: string;
      };
      const store = ((state.data as { courseCompletionNominees?: NomineeRow[] }).courseCompletionNominees ?? []) as NomineeRow[];
      const publicStore = ((state.data as { coursePublicRegistrations?: Array<{
        id: string;
        courseId: string;
        nameZh: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended: boolean;
        attendedAt: string | null;
        recognizedMinutes: number;
        createdAt: string;
      }> }).coursePublicRegistrations ?? []);
      const vendorMapped = store.flatMap((row) => {
        const course = state.data.courses.find((item) => item.id === row.courseId);
        if (!course) return [];
        const track = course.track ?? "BASIC";
        const quiz = (state.data.quizMailInvites ??= [])
          .filter((item) => item.organizationId === row.organizationId && item.recipientEmail.toLowerCase() === row.email.toLowerCase() && (item.track ?? "BASIC") === track)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const submitted = quiz?.submittedAt != null;
        const org = state.data.organizations.find((item) => item.id === row.organizationId);
        return [{
          id: row.id,
          source: "VENDOR" as const,
          courseId: course.id,
          courseTitle: course.title,
          track,
          organizationId: row.organizationId as string | null,
          organizationName: org?.organizationName ?? "—",
          nameZh: row.nameZh,
          organizationUnit: row.organizationUnit ?? "",
          jobTitle: row.jobTitle ?? "",
          delivery: course.delivery ?? "OFFLINE",
          score: submitted ? (quiz?.correctCount ?? 0) : null,
          scoreTotal: submitted ? (quiz?.drawCount ?? null) : null,
          phone: row.phone ?? "",
          email: row.email,
          enrollmentId: row.enrollmentId as string | null,
          certificateNo: row.certificateNo,
          attended: Boolean(row.attended),
          attendedAt: row.attendedAt ?? null,
          recognizedMinutes: row.recognizedMinutes ?? 0,
          createdAt: row.createdAt ?? "",
        }];
      });
      const guestMapped = publicStore.flatMap((row) => {
        const course = state.data.courses.find((item) => item.id === row.courseId);
        if (!course) return [];
        return [{
          id: row.id,
          source: "PUBLIC" as const,
          courseId: course.id,
          courseTitle: course.title,
          track: course.track ?? "BASIC",
          organizationId: null as string | null,
          organizationName: "公開報名",
          nameZh: row.nameZh,
          organizationUnit: row.organizationUnit,
          jobTitle: row.jobTitle,
          delivery: course.delivery ?? "OFFLINE",
          score: null as number | null,
          scoreTotal: null as number | null,
          phone: row.phone,
          email: row.email,
          enrollmentId: null as string | null,
          certificateNo: null as string | null,
          attended: row.attended,
          attendedAt: row.attendedAt,
          recognizedMinutes: row.recognizedMinutes,
          createdAt: row.createdAt,
        }];
      });
      return [...vendorMapped, ...guestMapped]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map((row, index) => {
          const { createdAt: _c, ...rest } = row;
          return { serial: index + 1, ...rest };
        });
    },
    async markCourseNomineeAttended(courseId, nomineeId) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有課程管理權限", { status: 403 });
      const course = state.data.courses.find((item) => item.id === courseId);
      if (!course) throw new ClientError("找不到課程", { status: 404 });
      if ((course.delivery ?? "OFFLINE") !== "OFFLINE") throw new ClientError("只有線下課程可在學員資料表勾選出席");
      const { offlineAttendanceGate } = await import("@mf/contracts");
      const gate = offlineAttendanceGate({
        startsAt: course.startsAt,
        endsAt: course.endsAt,
        nowIso: new Date().toISOString(),
      });
      if (!gate.canAttend) throw new ClientError(gate.message ?? "課程尚未開始，不能登錄出席");
      const publicStore = ((state.data as { coursePublicRegistrations?: Array<{
        id: string;
        courseId: string;
        nameZh: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended: boolean;
        attendedAt: string | null;
        recognizedMinutes: number;
        createdAt: string;
      }> }).coursePublicRegistrations ?? []);
      const publicRow = publicStore.find((row) => row.id === nomineeId && row.courseId === courseId);
      if (publicRow) {
        if (!publicRow.attended || (gate.canRecognize && publicRow.recognizedMinutes <= 0)) {
          publicRow.attended = true;
          publicRow.attendedAt = publicRow.attendedAt ?? new Date().toISOString();
          publicRow.recognizedMinutes = gate.canRecognize ? (course.durationMinutes ?? 0) : 0;
          await save();
        }
        return {
          id: publicRow.id,
          enrollmentId: publicRow.id,
          courseId: publicRow.courseId,
          nameZh: publicRow.nameZh,
          nameEn: publicRow.nameZh,
          organizationUnit: publicRow.organizationUnit,
          jobTitle: publicRow.jobTitle,
          phone: publicRow.phone,
          email: publicRow.email,
          attended: true,
          attendedAt: publicRow.attendedAt,
          recognizedMinutes: publicRow.recognizedMinutes,
          certificateNo: null,
          certificateIssuedAt: null,
          createdAt: publicRow.createdAt,
        };
      }
      type NomineeRow = {
        id: string;
        enrollmentId: string;
        courseId: string;
        organizationId: string;
        nameZh: string;
        nameEn: string;
        organizationUnit: string;
        jobTitle: string;
        phone: string;
        email: string;
        attended?: boolean;
        attendedAt?: string | null;
        recognizedMinutes?: number;
        certificateNo: string | null;
        certificateIssuedAt: string | null;
        createdAt: string;
      };
      const store = ((state.data as { courseCompletionNominees?: NomineeRow[] }).courseCompletionNominees ??= []);
      const nominee = store.find((row) => row.id === nomineeId && row.courseId === courseId);
      if (!nominee) throw new ClientError("找不到學員", { status: 404 });
      if (!nominee.attended || (gate.canRecognize && (nominee.recognizedMinutes ?? 0) <= 0)) {
        const now = new Date().toISOString();
        nominee.attended = true;
        nominee.attendedAt = nominee.attendedAt ?? now;
        nominee.recognizedMinutes = gate.canRecognize ? course.durationMinutes : 0;
        if (gate.canRecognize && !nominee.certificateIssuedAt) {
          nominee.certificateNo = nominee.certificateNo ?? `MF-COURSE-MOCK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
          nominee.certificateIssuedAt = now;
          state.data.quizMailInvites ??= [];
          const policy = state.data.trainingPolicy ?? { courseQuizDrawCount: 10, courseQuizPassCount: 8 };
          state.data.quizMailInvites.push({
            id: crypto.randomUUID(),
            tokenHash: `mock-${crypto.randomUUID()}`,
            purpose: "ONLINE",
            track: course.track ?? "BASIC",
            wizardCardId: course.wizardCardId ?? "general",
            organizationId: nominee.organizationId,
            recipientEmail: nominee.email,
            drawCount: policy.courseQuizDrawCount ?? 10,
            passCountSnapshot: policy.courseQuizPassCount ?? 8,
            nameZh: null,
            nameEn: null,
            passed: null,
            correctCount: null,
            assembled: false,
            certificateNo: null,
            certificateIssuedAt: null,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            enteredAt: null,
            startedAt: null,
            submittedAt: null,
            createdById: actor.id,
            createdAt: now,
            drawnQuestionIds: [],
            answers: null,
          } as never);
        }
        await save();
      }
      return {
        id: nominee.id,
        enrollmentId: nominee.enrollmentId,
        courseId: nominee.courseId,
        nameZh: nominee.nameZh,
        nameEn: nominee.nameEn,
        organizationUnit: nominee.organizationUnit ?? "",
        jobTitle: nominee.jobTitle ?? "",
        phone: nominee.phone ?? "",
        email: nominee.email,
        attended: Boolean(nominee.attended),
        attendedAt: nominee.attendedAt ?? null,
        recognizedMinutes: nominee.recognizedMinutes ?? 0,
        certificateNo: nominee.certificateNo,
        certificateIssuedAt: nominee.certificateIssuedAt,
        createdAt: nominee.createdAt,
      };
    },
    async correctCourseNomineeAttendance(courseId, nomineeId, input) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("沒有課程管理權限", { status: 403 });
      if (!input.reason.trim()) throw new ClientError("請填寫更正原因");
      const store = ((state.data as { courseCompletionNominees?: Array<{ id: string; courseId: string; attended?: boolean; attendedAt?: string | null; recognizedMinutes?: number }> }).courseCompletionNominees ?? []);
      const nominee = store.find((row) => row.id === nomineeId && row.courseId === courseId);
      if (!nominee) throw new ClientError("找不到學員", { status: 404 });
      nominee.attended = false;
      nominee.attendedAt = null;
      nominee.recognizedMinutes = 0;
      await save();
      const full = ((state.data as { courseCompletionNominees?: Array<{
        id: string;
        enrollmentId: string;
        courseId: string;
        nameZh: string;
        nameEn: string;
        organizationUnit?: string;
        jobTitle?: string;
        phone?: string;
        email: string;
        attended?: boolean;
        attendedAt?: string | null;
        recognizedMinutes?: number;
        certificateNo: string | null;
        certificateIssuedAt: string | null;
        createdAt: string;
      }> }).courseCompletionNominees ?? []).find((row) => row.id === nomineeId && row.courseId === courseId)!;
      return {
        id: full.id,
        enrollmentId: full.enrollmentId,
        courseId: full.courseId,
        nameZh: full.nameZh,
        nameEn: full.nameEn,
        organizationUnit: full.organizationUnit ?? "",
        jobTitle: full.jobTitle ?? "",
        phone: full.phone ?? "",
        email: full.email,
        attended: false,
        attendedAt: null,
        recognizedMinutes: 0,
        certificateNo: full.certificateNo,
        certificateIssuedAt: full.certificateIssuedAt,
        createdAt: full.createdAt,
      };
    },
    async previewCourseRosterQuizInvites(courseId, input) {
      const roster = await this.courseRosterStats(courseId);
      const emails = (input.emails?.length ? input.emails : roster.map((row) => row.email)).map((email) => email.trim().toLowerCase());
      const pending = [];
      const alreadySent = [];
      const ineligible = [];
      for (const email of emails) {
        const person = roster.find((row) => row.email.toLowerCase() === email);
        if (!person) {
          ineligible.push({ email, nameZh: "", reason: "不在本梯次學員名單" });
          continue;
        }
        if (person.delivery === "OFFLINE" && (!person.attended || person.recognizedMinutes <= 0)) {
          ineligible.push({ email, nameZh: person.nameZh, reason: person.attended ? "已出席但尚未認列完課" : "尚未出席認列" });
          continue;
        }
        const existing = (state.data.quizMailInvites ?? []).some((row) => row.recipientEmail.toLowerCase() === email && !row.paymentId);
        if (existing && !input.resend) alreadySent.push({ email, nameZh: person.nameZh, reason: "已有有效邀請" });
        else pending.push({ email, nameZh: person.nameZh });
      }
      return { courseId, pending, alreadySent, ineligible, resend: Boolean(input.resend) };
    },
    async sendCourseRosterQuizInvites(courseId, input) {
      const preview = await this.previewCourseRosterQuizInvites(courseId, input);
      const result = await this.sendQuizMailInvites({ emails: preview.pending.map((row) => row.email) });
      return { sent: result.sent, failed: result.failed ?? 0, pending: preview.pending, alreadySent: preview.alreadySent, ineligible: preview.ineligible };
    },
    async listQuizMailInvites(track) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) {
        if (!actor.organizationId) throw new ClientError("這個帳號沒有所屬業者", { status: 403 });
        if (!mockOrganizationPipelineUnlocked(state.platform, actor.organizationId)) return [];
      }
      const scope = resolveMockQuizMailScope(state, actor);
      state.data.quizMailInvites ??= [];
      return [...state.data.quizMailInvites]
        .filter((row) => {
          const purpose = row.purpose ?? "OFFLINE";
          if (track && (row.track ?? "BASIC") !== track) return false;
          if (scope.purpose === "ONLINE") {
            if (purpose === "ONLINE" && row.organizationId === scope.organizationId) return true;
            if (purpose === "OFFLINE" && row.paymentId) {
              return state.platform.payments.some((item) => item.id === row.paymentId && item.organizationId === scope.organizationId);
            }
            return false;
          }
          return true;
        })
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        .slice(0, 500)
        .map((row) => ({
          id: row.id,
          purpose: row.purpose ?? "OFFLINE",
          track: row.track ?? "BASIC",
          wizardCardId: row.wizardCardId ?? null,
          applicationId: row.applicationId ?? null,
          paymentId: row.paymentId ?? null,
          recipientEmail: row.recipientEmail,
          rosterMemberId: row.rosterMemberId ?? null,
          roleKey: row.roleKey ?? null,
          requiredSeat: Boolean(row.requiredSeat),
          attemptNo: row.attemptNo ?? 1,
          drawCount: row.drawCount,
          passCount: row.passCountSnapshot,
          nameZh: row.nameZh,
          nameEn: row.nameEn,
          passed: row.passed,
          correctCount: row.correctCount,
          assembled: Boolean(row.assembled),
          certificateNo: row.certificateNo ?? null,
          certificateIssuedAt: row.certificateIssuedAt ?? null,
          status: mockQuizMailStatus(row),
          expiresAt: row.expiresAt,
          submittedAt: row.submittedAt,
          createdAt: row.createdAt,
        }));
    },
    async savePaymentExamRoster(paymentId, input) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) throw new ClientError("只有承辦可以補登本案應考名單", { status: 403 });
      const payment = (state.platform.payments ?? []).find((row) => row.id === paymentId);
      if (!payment) throw new ClientError("找不到驗證案件", { status: 404 });
      const examRoster = (input.examRoster ?? []).map((member) => ({
        name: member.name.trim(),
        contact: member.contact?.trim() ?? "",
        email: member.email.trim().toLowerCase(),
      }));
      if (examRoster.length < 1 || examRoster.length > 5) throw new ClientError("每一案件最多指定 5 名應考人員");
      payment.applicantSnapshot = { ...(payment.applicantSnapshot ?? {}), examRoster } as typeof payment.applicantSnapshot;
      return { paymentId, examRoster };
    },
    async sendQuizMailInvites(input) {
      const actor = requireActor(state);
      const scope = resolveMockQuizMailScope(state, actor);
      const parsed = quizMailInviteSendSchema.parse(input);
      let emails = [...new Set((parsed.emails ?? []).map((email) => email.trim().toLowerCase()).filter(Boolean))];
      if (actor.role !== UserRole.APPLICANT && (parsed.paymentId || parsed.applicationId)) {
        throw new ClientError("正式驗證考試由業者依本案名單自行邀請", { status: 403 });
      }
      state.data.courseQuestions ??= [];
      const track = parsed.track ?? "BASIC";
      const policy = state.data.trainingPolicy;
      let wizardCardId: string;
      let drawCount: number;
      let passCount: number;
      let boundPaymentId: string | null = parsed.paymentId ?? null;
      let boundApplicationId: string | null = parsed.applicationId ?? null;
      if (scope.purpose === "ONLINE") {
        const paidCases = mockPaidExamCases(state, scope.organizationId!);
        if (paidCases.length === 0) throw new ClientError("找不到已核帳方案的驗證類別，無法寄送驗證考試");
        const selected = parsed.paymentId
          ? paidCases.find((item) => item.paymentId === parsed.paymentId)
          : parsed.applicationId
            ? paidCases.find((item) => item.applicationId === parsed.applicationId)
            : paidCases.length === 1 ? paidCases[0] : undefined;
        if (!selected) {
          throw new ClientError(paidCases.length > 1 ? "此帳號有多個已核帳案件，請依本案方案寄送驗證考試" : "驗證考試須綁定本案已核帳方案，不能改綁其他案件");
        }
        const clientCard = parsed.wizardCardId?.trim() || "";
        if (clientCard && clientCard !== selected.wizardCardId) {
          throw new ClientError("驗證考試類別須依本案方案，不能自行更改");
        }
        wizardCardId = selected.wizardCardId;
        boundPaymentId = selected.paymentId;
        boundApplicationId = selected.applicationId;
        ({ drawCount, passCount } = mockPolicyExamCounts(policy));
        {
          const block = officialExamBlockReason({
            applicationStatus: selected.applicationStatus,
            contractStatus: selected.contractStatus,
          });
          if (block) throw new ClientError(block);
        }
        const payment = (state.platform.payments ?? []).find((row) => row.id === selected.paymentId);
        let roster = payment?.applicantSnapshot?.examRoster ?? [];
        if (!roster.length) throw new ClientError("本案尚未指定應考名單，請人工核對後再邀請");
        const rosterDup = duplicateRosterEmailIssues(roster, wizardCardId);
        if (rosterDup.length) throw new ClientError(rosterDup[0]!.message);
        const required = requiredRosterMembers(roster);
        const extrasExisting = extraRosterMembers(roster);
        const extrasIncoming = (parsed.extraInvitees ?? []).map((member) => ({
          id: crypto.randomUUID(),
          name: member.name.trim(),
          contact: member.contact?.trim() ?? "",
          email: member.email.trim().toLowerCase(),
          roleKey: "extra" as const,
          required: false,
        }));
        if (extrasIncoming.length) {
          const quota = extraInviteQuota(required.length);
          if (extrasExisting.length + extrasIncoming.length > quota) {
            throw new ClientError(`本案加邀最多 ${quota} 人，必考人員不可被取代`);
          }
          roster = [...required, ...extrasExisting, ...extrasIncoming];
          const extraDup = duplicateRosterEmailIssues(roster, wizardCardId);
          if (extraDup.length) throw new ClientError(extraDup[0]!.message);
          if (payment) payment.applicantSnapshot = { ...(payment.applicantSnapshot ?? {}), examRoster: roster } as typeof payment.applicantSnapshot;
        }
        const existingInvites = (state.data.quizMailInvites ?? []).filter((row) => row.paymentId === boundPaymentId && (row.track ?? "BASIC") === track);
        const pendingPeople = roster.filter((member) => {
          const rows = findInvitesForMember(existingInvites.map((row) => ({ ...row, recipientEmail: row.recipientEmail })), member, roster);
          if (rows.some((row) => row.passed)) return false;
          if (rows.some((row) => row.submittedAt)) return false;
          return !rows.some((row) => !row.submittedAt && new Date(row.expiresAt).getTime() >= Date.now());
        });
        emails = pendingPeople.map((member) => member.email.trim().toLowerCase());
        (parsed as { pendingPeople?: typeof pendingPeople }).pendingPeople = pendingPeople;
        const alreadyInvited = roster.filter((member) => findInvitesForMember(existingInvites, member, roster).length > 0).length;
        const newPeople = pendingPeople.filter((member) => findInvitesForMember(existingInvites, member, roster).length === 0).length;
        if (alreadyInvited + newPeople > TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY) {
          throw new ClientError(`本案測驗邀請將超過上限 ${TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人`);
        }
      } else {
        if (!parsed.wizardCardId) throw new ClientError("請選擇驗證類別");
        wizardCardId = parsed.wizardCardId;
        if (parsed.paymentId || parsed.applicationId) {
          throw new ClientError("正式驗證考試由業者依本案名單自行邀請", { status: 403 });
        }
        if (emails.length === 0) throw new ClientError("請至少填一個 Email");
        if (mockIsVerificationExam(wizardCardId) && (parsed.paymentId || parsed.applicationId)) {
          throw new ClientError("正式驗證考試由業者依本案名單自行邀請", { status: 403 });
        } else {
          drawCount = parsed.drawCount ?? policy.courseQuizDrawCount;
          passCount = resolveInvitePassCount(
            drawCount,
            policy.courseQuizDrawCount,
            policy.courseQuizPassCount,
            parsed.passCount,
          );
        }
      }
      if (scope.purpose === "ONLINE" && emails.length === 0) {
        return {
          sent: 0,
          failed: 0,
          purpose: "ONLINE" as const,
          track,
          wizardCardId,
          paymentId: boundPaymentId,
          applicationId: boundApplicationId,
          drawCount,
          passCount,
          expiresAt: new Date().toISOString(),
          items: [],
        };
      }
      if (scope.purpose === "ONLINE") {
        if (emails.length > TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY) {
          throw new ClientError(`每一案件最多邀請 ${TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人`);
        }
        const existing = (state.data.quizMailInvites ?? []).filter(
          (row) => row.purpose === "ONLINE"
            && row.organizationId === scope.organizationId
            && row.track === track
            && (row.paymentId === boundPaymentId || (!row.paymentId && row.wizardCardId === wizardCardId && mockPaidExamCases(state, scope.organizationId!).filter((item) => item.wizardCardId === wizardCardId).length === 1)),
        ).length;
        if (existing + emails.length > TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY) {
          throw new ClientError(`本案測驗邀請將超過上限 ${TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人`);
        }
      }
      const bank = mockExamBank(state.data.courseQuestions as Array<{ isActive?: boolean; wizardCardId?: string | null; track?: string | null }>, { wizardCardId, track });
      if (bank.length < drawCount) {
        throw new ClientError(
          mockIsVerificationExam(wizardCardId)
            ? `「${wizardCardId}」驗證考試題庫不足：目前 ${bank.length} 題，需要 ${drawCount} 題。驗證考試只抽本案方案類別題，不以通識題補足。`
            : `通識類題庫至少需要 ${drawCount} 題才能寄出測驗連結（目前 ${bank.length} 題）`,
        );
      }
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      state.data.quizMailInvites ??= [];
      const items: Array<{ email: string; demoInviteUrl?: string }> = [];
      const offline = scope.purpose === "OFFLINE";
      const subject = offline ? `【教育訓練】${track === "ADVANCED" ? "進階" : "基礎"}線下測驗連結` : `【教育訓練】${track === "ADVANCED" ? "進階" : "基礎"}線上測驗連結`;
      const sendTargets = (parsed as { pendingPeople?: Array<{ email: string; name?: string; id?: string; roleKey?: string; required?: boolean }> }).pendingPeople
        ?? emails.map((email) => ({ email, name: "", id: undefined, roleKey: undefined, required: false }));
      for (const target of sendTargets) {
        const email = target.email.trim().toLowerCase();
        const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
        state.data.quizMailInvites.unshift({
          id: crypto.randomUUID(),
          token,
          purpose: scope.purpose,
          track,
          wizardCardId,
          organizationId: scope.organizationId,
          applicationId: boundApplicationId,
          paymentId: boundPaymentId,
          recipientEmail: email,
          rosterMemberId: target.id ?? null,
          roleKey: target.roleKey ?? null,
          requiredSeat: Boolean(target.required),
          attemptNo: 1,
          drawCount,
          passCountSnapshot: passCount,
          expiresAt,
          nameZh: target.name ?? "",
          nameEn: "",
          drawnQuestionIds: [],
          answers: null,
          correctCount: 0,
          passed: false,
          assembled: false,
          certificateNo: null,
          certificateIssuedAt: null,
          enteredAt: null,
          startedAt: null,
          submittedAt: null,
          createdById: actor.id,
          createdAt: new Date().toISOString(),
        });
        const inviteUrl = `/quiz/${encodeURIComponent(token)}`;
        state.data.notificationJobs.push({
          id: crypto.randomUUID(),
          dedupeKey: `quiz-mail:${scope.purpose}:${track}:${email}:${token.slice(0, 12)}`,
          type: NotificationType.QUIZ_INVITE,
          recipientUserId: null,
          recipientEmail: email,
          applicationId: null,
          status: NotificationJobStatus.MOCKED,
          subject,
          body: `您好：\n\n請開啟 ${inviteUrl} 參加測驗（隨機 ${drawCount} 題）。輸入本信箱並填中英文姓名即可作答，不必註冊。`,
          attemptCount: 1,
          lastErrorCode: "MAIL_DRIVER_CONSOLE",
          createdAt: new Date().toISOString(),
          sentAt: null,
        });
        items.push({ email, demoInviteUrl: inviteUrl });
      }
      await save();
      return { sent: items.length, failed: 0, purpose: scope.purpose, track, wizardCardId, paymentId: boundPaymentId, applicationId: boundApplicationId, drawCount, passCount, expiresAt, items };
    },
    async sendQuizMailRetakes(input) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT) throw new ClientError("只有業者可以發送本案補考邀請", { status: 403 });
      const parsed = quizMailRetakeSendSchema.parse(input);
      const paidCases = mockPaidExamCases(state, actor.organizationId!);
      const selected = paidCases.find((item) => item.paymentId === parsed.paymentId)
        ?? paidCases.find((item) => item.applicationId && item.applicationId === parsed.applicationId);
      const retakeBlock = officialExamBlockReason({
        applicationStatus: selected?.applicationStatus,
        contractStatus: selected?.contractStatus,
      });
      if (retakeBlock) throw new ClientError(retakeBlock);
      const payment = (state.platform.payments ?? []).find((row) => row.id === parsed.paymentId);
      const roster = payment?.applicantSnapshot?.examRoster ?? [];
      const existingInvites = (state.data.quizMailInvites ?? []).filter((row) => row.paymentId === parsed.paymentId && (row.track ?? "BASIC") === (parsed.track ?? "BASIC"));
      const requested = new Set(parsed.rosterMemberIds);
      const requestedInvites = new Set(parsed.inviteIds);
      const targets = roster.filter((member) => {
        const rows = findInvitesForMember(existingInvites, member, roster);
        const latest = [...rows].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
        const selected = (member.id && requested.has(member.id)) || (latest && requestedInvites.has(latest.id));
        if (!selected) return false;
        if (rows.some((row) => row.passed)) return false;
        if (!rows.some((row) => row.submittedAt && !row.passed)) return false;
        return !rows.some((row) => !row.submittedAt && new Date(row.expiresAt).getTime() >= Date.now());
      });
      if (!targets.length) {
        return { sent: 0, failed: 0, purpose: "ONLINE" as const, track: parsed.track ?? "BASIC", wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? "", paymentId: parsed.paymentId, applicationId: parsed.applicationId ?? null, drawCount: 0, passCount: 0, expiresAt: new Date().toISOString(), items: [] };
      }
      const policy = state.data.trainingPolicy;
      const track = parsed.track ?? "BASIC";
      const { drawCount, passCount } = mockPolicyExamCounts(policy);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const items: Array<{ email: string; demoInviteUrl?: string }> = [];
      state.data.quizMailInvites ??= [];
      for (const member of targets) {
        const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
        const prior = findInvitesForMember(existingInvites, member, roster);
        state.data.quizMailInvites.unshift({
          id: crypto.randomUUID(),
          token,
          purpose: "ONLINE",
          track,
          wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? null,
          organizationId: actor.organizationId,
          applicationId: parsed.applicationId ?? null,
          paymentId: parsed.paymentId,
          recipientEmail: member.email.trim().toLowerCase(),
          rosterMemberId: member.id ?? null,
          roleKey: member.roleKey ?? null,
          requiredSeat: member.required !== false && member.roleKey !== "extra",
          attemptNo: Math.max(0, ...prior.map((row) => row.attemptNo ?? 1)) + 1,
          drawCount,
          passCountSnapshot: passCount,
          expiresAt,
          nameZh: member.name,
          nameEn: "",
          drawnQuestionIds: [],
          answers: null,
          correctCount: 0,
          passed: false,
          assembled: false,
          certificateNo: null,
          certificateIssuedAt: null,
          enteredAt: null,
          startedAt: null,
          submittedAt: null,
          createdById: actor.id,
          createdAt: new Date().toISOString(),
        });
        items.push({ email: member.email, demoInviteUrl: `/quiz/${encodeURIComponent(token)}` });
      }
      await save();
      return { sent: items.length, failed: 0, purpose: "ONLINE" as const, track, wizardCardId: payment?.applicantSnapshot?.wizardCardId ?? "", paymentId: parsed.paymentId, applicationId: parsed.applicationId ?? null, drawCount, passCount, expiresAt, items };
    },
    async copyQuizMailLink(input) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
        throw new ClientError("只有業者可以複製本案測驗連結", { status: 403 });
      }
      const parsed = quizMailCopyLinkSchema.parse(input);
      const paidCases = mockPaidExamCases(state, actor.organizationId);
      const selected = paidCases.find((item) => item.paymentId === parsed.paymentId)
        ?? paidCases.find((item) => item.applicationId && item.applicationId === parsed.applicationId);
      if (!selected) throw new ClientError("驗證考試須綁定本案已核帳方案，不能改綁其他案件");
      const block = officialExamBlockReason({
        applicationStatus: selected.applicationStatus,
        contractStatus: selected.contractStatus,
      });
      if (block) throw new ClientError(block);
      const payment = (state.platform.payments ?? []).find((row) => row.id === parsed.paymentId);
      if (!payment || payment.organizationId !== actor.organizationId) {
        throw new ClientError("沒有這筆邀請的權限", { status: 403 });
      }
      const roster = payment.applicantSnapshot?.examRoster ?? [];
      if (!roster.length) throw new ClientError("本案尚未指定應考名單，請人工核對後再邀請");
      state.data.quizMailInvites ??= [];
      const existingInvites = state.data.quizMailInvites.filter((row) => row.paymentId === parsed.paymentId && (row.track ?? "BASIC") === (parsed.track ?? "BASIC"));
      const member = parsed.rosterMemberId ? roster.find((row) => row.id === parsed.rosterMemberId) : undefined;
      const legacyInvite = !member && parsed.inviteId ? existingInvites.find((row) => row.id === parsed.inviteId) : undefined;
      const emailMatches = !parsed.rosterMemberId && parsed.rosterEmail
        ? roster.filter((row) => row.email.trim().toLowerCase() === parsed.rosterEmail!.trim().toLowerCase())
        : [];
      const resolvedMember = member
        ?? (legacyInvite ? roster.find((row) => findInvitesForMember([legacyInvite], row, roster).length > 0) : undefined)
        ?? (emailMatches.length === 1 ? emailMatches[0] : undefined);
      if (!resolvedMember) throw new ClientError("只能複製本案應考人員的測驗連結");
      const rows = findInvitesForMember(existingInvites, resolvedMember, roster);
      const action = quizCopyLinkAction(rows);
      if (action.kind === "blocked") throw new ClientError(action.reason);
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      if (action.kind === "copy") {
        const invite = latestOpenQuizCopyInvite(rows);
        if (!invite) throw new ClientError("目前沒有可複製的測驗連結");
        if (!invite.token) {
          invite.copyToken = invite.copyToken ?? `q1.${invite.id}.${Math.floor(Date.parse(invite.expiresAt) / 1000)}.mock`;
        }
        const token = invite.token || invite.copyToken!;
        return {
          created: false,
          attemptNo: invite.attemptNo ?? 1,
          expiresAt: invite.expiresAt,
          inviteUrl: `${origin}/quiz/${encodeURIComponent(token)}`,
        };
      }
      const policy = state.data.trainingPolicy;
      const track = parsed.track ?? "BASIC";
      const { drawCount, passCount } = mockPolicyExamCounts(policy);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
      state.data.quizMailInvites.unshift({
        id: crypto.randomUUID(),
        token,
        purpose: "ONLINE",
        track,
        wizardCardId: selected.wizardCardId,
        organizationId: actor.organizationId,
        applicationId: selected.applicationId,
        paymentId: selected.paymentId,
        recipientEmail: resolvedMember.email.trim().toLowerCase(),
        rosterMemberId: resolvedMember.id ?? null,
        roleKey: resolvedMember.roleKey ?? null,
        requiredSeat: resolvedMember.required !== false && resolvedMember.roleKey !== "extra",
        attemptNo: action.attemptNo,
        drawCount,
        passCountSnapshot: passCount,
        expiresAt,
        nameZh: resolvedMember.name,
        nameEn: "",
        drawnQuestionIds: [],
        answers: null,
        correctCount: 0,
        passed: false,
        assembled: false,
        certificateNo: null,
        certificateIssuedAt: null,
        enteredAt: null,
        startedAt: null,
        submittedAt: null,
        createdById: actor.id,
        createdAt: new Date().toISOString(),
      });
      await save();
      return {
        created: true,
        attemptNo: action.attemptNo,
        expiresAt,
        inviteUrl: `${origin}/quiz/${encodeURIComponent(token)}`,
      };
    },
    async setQuizMailAssembled(id, assembled) {
      const actor = requireActor(state);
      const scope = resolveMockQuizMailScope(state, actor);
      state.data.quizMailInvites ??= [];
      const row = state.data.quizMailInvites.find((item) => item.id === id);
      if (!row) throw new ClientError("找不到測驗邀請", { status: 404 });
      if (scope.purpose === "ONLINE" && (row.purpose !== "ONLINE" || row.organizationId !== scope.organizationId)) throw new ClientError("沒有這筆邀請的權限", { status: 403 });
      row.assembled = assembled;
      await save();
      return {
        id: row.id,
        purpose: row.purpose ?? "OFFLINE",
        track: row.track ?? "BASIC",
        wizardCardId: row.wizardCardId ?? null,
        recipientEmail: row.recipientEmail,
        drawCount: row.drawCount,
        passCount: row.passCountSnapshot,
        nameZh: row.nameZh,
        nameEn: row.nameEn,
        passed: row.passed,
        correctCount: row.correctCount,
        assembled: Boolean(row.assembled),
        certificateNo: row.certificateNo ?? null,
        certificateIssuedAt: row.certificateIssuedAt ?? null,
        status: mockQuizMailStatus(row),
        expiresAt: row.expiresAt,
        submittedAt: row.submittedAt,
        createdAt: row.createdAt,
      };
    },
    async issueQuizMailCertificate(id) {
      const actor = requireActor(state);
      const scope = resolveMockQuizMailScope(state, actor);
      state.data.quizMailInvites ??= [];
      const row = state.data.quizMailInvites.find((item) => item.id === id);
      if (!row) throw new ClientError("找不到測驗邀請", { status: 404 });
      if (scope.purpose === "ONLINE" && (row.purpose !== "ONLINE" || row.organizationId !== scope.organizationId)) throw new ClientError("沒有這筆邀請的權限", { status: 403 });
      if (!row.passed || !row.submittedAt) throw new ClientError("僅能對測驗通過者核發證書");
      if (row.certificateIssuedAt && row.certificateNo) throw new ClientError("這份測驗已核發證書");
      const track = row.track ?? "BASIC";
      const prefix = track === "ADVANCED" ? "MF-ADV" : "MF-BASIC";
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replaceAll("-", "");
      const certificateNo = `${prefix}-${day}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      row.certificateNo = certificateNo;
      row.certificateIssuedAt = new Date().toISOString();
      const proofLabel = track === "ADVANCED" ? "證書" : "證明";
      state.data.notificationJobs.push({
        id: crypto.randomUUID(),
        dedupeKey: `quiz-cert:${row.id}:${certificateNo}`,
        type: NotificationType.QUIZ_CERTIFICATE,
        recipientUserId: null,
        recipientEmail: row.recipientEmail,
        applicationId: null,
        status: NotificationJobStatus.MOCKED,
        subject: `【教育訓練】${proofLabel}核發通知（${certificateNo}）`,
        body: `您好：\n\n您已通過測驗，${proofLabel}編號：${certificateNo}。`,
        attemptCount: 1,
        lastErrorCode: "MAIL_DRIVER_CONSOLE",
        createdAt: new Date().toISOString(),
        sentAt: null,
      });
      await save();
      return {
        id: row.id,
        purpose: row.purpose ?? "OFFLINE",
        track,
        wizardCardId: row.wizardCardId ?? null,
        recipientEmail: row.recipientEmail,
        drawCount: row.drawCount,
        passCount: row.passCountSnapshot,
        nameZh: row.nameZh,
        nameEn: row.nameEn,
        passed: row.passed,
        correctCount: row.correctCount,
        assembled: Boolean(row.assembled),
        certificateNo: row.certificateNo,
        certificateIssuedAt: row.certificateIssuedAt,
        status: mockQuizMailStatus(row),
        expiresAt: row.expiresAt,
        submittedAt: row.submittedAt,
        createdAt: row.createdAt,
      };
    },
    async quizMailPreview(token) {
      const invite = findMockQuizMail(state, token);
      if (!invite) throw new ClientError("測驗連結無效", { status: 404 });
      const email = invite.recipientEmail;
      const at = email.indexOf("@");
      const masked = at > 1 ? `${email[0]}***${email.slice(at)}` : "***";
      return {
        status: mockQuizMailStatus(invite),
        purpose: invite.purpose ?? "OFFLINE",
        drawCount: invite.drawCount,
        passCount: invite.passCountSnapshot,
        expiresAt: invite.expiresAt,
        maskedEmail: masked,
        passed: invite.passed,
        nameZh: invite.nameZh || null,
        nameEn: invite.nameEn || null,
      };
    },
    async quizMailEnter(token, input) {
      const parsed = quizMailEnterSchema.parse(input);
      const invite = findMockQuizMail(state, token);
      if (!invite) throw new ClientError("測驗連結無效", { status: 404 });
      if (Date.parse(invite.expiresAt) < Date.now() && !invite.submittedAt) throw new ClientError("測驗連結已過期");
      assertMockQuizMailEmail(invite.recipientEmail, parsed.email);
      if (!invite.enteredAt) {
        invite.enteredAt = new Date().toISOString();
        await save();
      }
      return {
        ok: true,
        purpose: invite.purpose ?? "OFFLINE",
        drawCount: invite.drawCount,
        passCount: invite.passCountSnapshot,
        submitted: Boolean(invite.submittedAt),
        passed: invite.passed,
        nameZh: invite.nameZh,
        nameEn: invite.nameEn,
        hasStarted: Boolean(invite.startedAt && !invite.submittedAt),
      };
    },
    async quizMailStart(token, input) {
      const parsed = quizMailStartSchema.parse(input);
      const invite = findMockQuizMail(state, token);
      if (!invite) throw new ClientError("測驗連結無效", { status: 404 });
      if (invite.submittedAt) throw new ClientError("這份測驗已交卷");
      if (Date.parse(invite.expiresAt) < Date.now()) throw new ClientError("測驗連結已過期");
      assertMockQuizMailEmail(invite.recipientEmail, parsed.email);
      if (invite.rosterMemberId && invite.paymentId) {
        const payment = (state.platform.payments ?? []).find((row) => row.id === invite.paymentId);
        const member = (payment?.applicantSnapshot?.examRoster ?? []).find((row) => row.id === invite.rosterMemberId);
        if (!member || member.email.trim().toLowerCase() !== invite.recipientEmail.trim().toLowerCase()) {
          throw new ClientError("測驗連結已過期");
        }
      }
      state.data.courseQuestions ??= [];
      if (invite.startedAt) {
        const ordered = invite.drawnQuestionIds
          .map((id) => state.data.courseQuestions.find((item) => item.id === id))
          .filter((item): item is NonNullable<typeof item> => Boolean(item));
        return {
          drawCount: invite.drawCount,
          passCount: invite.passCountSnapshot,
          nameZh: invite.nameZh,
          nameEn: invite.nameEn,
          questions: ordered.map((item) => ({ id: item.id, prompt: item.prompt, options: item.options, sortOrder: item.sortOrder })),
        };
      }
      const examCardId = invite.wizardCardId?.trim() || TRAINING_GENERAL_CATEGORY_ID;
      const bank = mockExamBank(
        state.data.courseQuestions as Array<{ isActive?: boolean; wizardCardId?: string | null; track?: string | null }>,
        { wizardCardId: examCardId, track: invite.track ?? "BASIC" },
      );
      if (bank.length < invite.drawCount) {
        throw new ClientError(
          mockIsVerificationExam(examCardId)
            ? `驗證考試題庫不足：目前 ${bank.length} 題，需要 ${invite.drawCount} 題。驗證考試只抽本案方案類別題，不以通識題補足。`
            : `題庫不足（需要 ${invite.drawCount} 題）`,
        );
      }
      const drawn = drawRandomQuestions(bank as typeof state.data.courseQuestions, invite.drawCount);
      invite.nameZh = parsed.nameZh;
      invite.nameEn = parsed.nameEn;
      invite.enteredAt = invite.enteredAt ?? new Date().toISOString();
      invite.startedAt = new Date().toISOString();
      invite.drawnQuestionIds = drawn.map((item) => item.id);
      await save();
      return {
        drawCount: invite.drawCount,
        passCount: invite.passCountSnapshot,
        nameZh: invite.nameZh,
        nameEn: invite.nameEn,
        questions: drawn.map((item) => ({ id: item.id, prompt: item.prompt, options: item.options, sortOrder: item.sortOrder })),
      };
    },
    async quizMailSubmit(token, input) {
      const parsed = quizMailSubmitSchema.parse(input);
      const invite = findMockQuizMail(state, token);
      if (!invite) throw new ClientError("測驗連結無效", { status: 404 });
      if (invite.submittedAt) throw new ClientError("這份測驗已交卷");
      if (!invite.startedAt) throw new ClientError("請先開始測驗");
      assertMockQuizMailEmail(invite.recipientEmail, parsed.email);
      if (invite.rosterMemberId && invite.paymentId) {
        const payment = (state.platform.payments ?? []).find((row) => row.id === invite.paymentId);
        const member = (payment?.applicantSnapshot?.examRoster ?? []).find((row) => row.id === invite.rosterMemberId);
        if (!member || member.email.trim().toLowerCase() !== invite.recipientEmail.trim().toLowerCase()) {
          throw new ClientError("測驗連結已過期");
        }
      }
      if (parsed.answers.length !== invite.drawnQuestionIds.length || !invite.drawnQuestionIds.every((id) => parsed.answers.some((answer) => answer.questionId === id))) {
        throw new ClientError("請答完本次抽出的全部題目");
      }
      state.data.courseQuestions ??= [];
      const questions = state.data.courseQuestions.filter((item) => invite.drawnQuestionIds.includes(item.id));
      const scored = scoreBasicQuiz(questions.map((item) => ({ id: item.id, correctIndex: item.correctIndex, options: item.options })), parsed.answers);
      const passed = quizPassedByCount(scored.correct, invite.passCountSnapshot);
      invite.correctCount = scored.correct;
      invite.passed = passed;
      invite.answers = parsed.answers;
      invite.submittedAt = new Date().toISOString();
      await save();
      return { passed, correctCount: scored.correct, drawCount: invite.drawCount, nameZh: invite.nameZh, nameEn: invite.nameEn };
    },
    async trainingPaymentDesk() {
      return trainingPaymentDesk(state.platform, requireActor(state), state.data);
    },
    async createTrainingPlan(input) {
      const saved = createPlan(state.platform, requireActor(state), state.data, { ...input, kind: "TRAINING" }, { feature: "training.manage" });
      await save();
      return saved;
    },
    async issueTrainingPayment(input) {
      const saved = issueTrainingPayment(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async confirmTrainingReconciliation(input) {
      const saved = confirmTrainingReconciliation(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async submitCourseQuiz(enrollmentId, input) {
      const actor = requireActor(state);
      if (actor.role !== UserRole.APPLICANT) throw new ClientError("只有業者可參加測驗", { status: 403 });
      const enrollment = state.data.enrollments.find((item) => item.id === enrollmentId && item.userId === actor.id);
      const course = enrollment ? state.data.courses.find((item) => item.id === enrollment.courseId) : undefined;
      if (!enrollment || !course) throw new ClientError("找不到報名", { status: 404 });
      if (enrollment.quizPassedAt) throw new ClientError("這門課已通過測驗");
      const attempt = (state.data.courseQuizAttempts ?? []).find((item) => item.id === input.attemptId && item.enrollmentId === enrollmentId && !item.submittedAt);
      if (!attempt) throw new ClientError("找不到進行中的測驗，請重新開始");
      if (input.answers.length !== attempt.drawnQuestionIds.length || !attempt.drawnQuestionIds.every((id) => input.answers.some((answer) => answer.questionId === id))) {
        throw new ClientError("請答完本次抽出的全部題目");
      }
      state.data.courseQuestions ??= [];
      const questions = state.data.courseQuestions.filter((item) => attempt.drawnQuestionIds.includes(item.id));
      const scored = scoreBasicQuiz(questions.map((item) => ({ id: item.id, correctIndex: item.correctIndex, options: item.options })), input.answers);
      const passed = quizPassedByCount(scored.correct, attempt.passCountSnapshot);
      attempt.correctCount = scored.correct;
      attempt.passed = passed;
      attempt.answers = input.answers;
      attempt.submittedAt = new Date().toISOString();
      if (passed) {
        enrollment.quizPassedAt = attempt.submittedAt;
        enrollment.recognizedMinutes = course.durationMinutes;
        enrollment.version += 1;
      }
      await save();
      return { passed, correctCount: scored.correct, drawCount: attempt.drawCount, recognizedMinutes: passed ? course.durationMinutes : 0, record: learningOf(state, enrollment) };
    },
    async recordWatch(id, input) {
      const actor = requireActor(state);
      const enrollment = state.data.enrollments.find((item) => item.id === id && item.userId === actor.id);
      if (!enrollment) throw new ClientError("找不到報名", { status: 404 });
      if (enrollment.version !== input.expectedVersion) throw new ClientError("觀看進度已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
      const course = state.data.courses.find((item) => item.id === enrollment.courseId)!;
      if ((course.delivery ?? "OFFLINE") !== "ONLINE") throw new ClientError("這不是線上課程");
      const now = new Date().toISOString();
      const watchedSeconds = acceptWatchProgress({
        currentSeconds: enrollment.watchedSeconds ?? 0,
        reportedSeconds: input.watchedSeconds,
        videoDurationSeconds: course.videoDurationSeconds ?? 0,
        lastReportedAt: enrollment.watchUpdatedAt ?? null,
        nowIso: now,
      });
      if (watchedSeconds !== (enrollment.watchedSeconds ?? 0)) {
        enrollment.watchedSeconds = watchedSeconds;
        enrollment.watchUpdatedAt = now;
        if (watchedSeconds >= onlinePassSeconds(course.videoDurationSeconds ?? 0)) {
          enrollment.attendanceStatus = AttendanceStatus.PRESENT;
          enrollment.attendedMinutes = Math.floor(watchedSeconds / 60);
        }
        enrollment.version += 1;
        await save();
      }
      return learningOf(state, enrollment);
    },
    async courseVideo(id) {
      const actor = requireActor(state);
      const enrollment = state.data.enrollments.find((item) => item.id === id);
      if (!enrollment) throw new ClientError("找不到課程影片", { status: 404 });
      const staff = actor.role !== UserRole.APPLICANT;
      if (!staff && enrollment.userId !== actor.id) throw new ClientError("找不到課程影片", { status: 404 });
      const course = state.data.courses.find((item) => item.id === enrollment.courseId);
      const file = course?.videoFileId ? state.data.files.find((item) => item.id === course.videoFileId) : undefined;
      if (!file) throw new ClientError("找不到課程影片", { status: 404 });
      const binary = atob(file.contentBase64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      return { blob: new Blob([bytes], { type: file.mimeType }), name: file.originalName };
    },
    async uploadSiteImage(slot, file) {
      const saved = await uploadSiteImage(state.platform, requireActor(state), state.data, slot, file);
      await save();
      return saved;
    },
    async adminEntries() {
      return adminEntries(state.platform, requireActor(state), state.data.files);
    },
    async uploadEntryImage(id, file) {
      const saved = await uploadEntryImage(state.platform, requireActor(state), state.data, id, file);
      await save();
      return saved;
    },
    async createEntry(input) {
      const saved = createEntry(state.platform, requireActor(state), input);
      await save();
      return saved;
    },
    async updateEntry(id, input) {
      const saved = updateEntry(state.platform, requireActor(state), id, input);
      await save();
      return saved;
    },
    async deleteEntry(id) {
      deleteEntry(state.platform, requireActor(state), id);
      await save();
    },
    async publicSitePages() {
      return publicSitePages(state.platform);
    },
    async adminSitePages() {
      return adminSitePages(state.platform, requireActor(state), state.data);
    },
    async createSitePage(input) {
      const saved = createSitePage(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async updateSitePage(id, input) {
      const saved = updateSitePage(state.platform, requireActor(state), state.data, id, input);
      await save();
      return saved;
    },
    async publishSitePage(id, expectedVersion) {
      const saved = publishSitePage(state.platform, requireActor(state), state.data, id, { expectedVersion }, true);
      await save();
      return saved;
    },
    async unpublishSitePage(id, expectedVersion) {
      const saved = publishSitePage(state.platform, requireActor(state), state.data, id, { expectedVersion }, false);
      await save();
      return saved;
    },
    async deleteSitePage(id, expectedVersion) {
      deleteSitePage(state.platform, requireActor(state), state.data, id, { expectedVersion });
      await save();
    },
    async reorderSitePages(input) {
      const saved = reorderSitePages(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async uploadSitePageImage() {
      requireActor(state);
      throw new ClientError("示範模式不能上傳頁面圖片，請貼圖片網址或從圖庫挑選", { status: 400, code: "VALIDATION_ERROR" });
    },
    async myContracts() {
      await scanRenewals();
      return myContracts(state.platform, requireActor(state), state.data);
    },
    async contract(id) {
      const actor = requireActor(state);
      const row = contractOf(state.platform, actor, id, state.data);
      const frozen = row.status === "SIGNED" || row.status === "RENEWED" || row.status === "NOT_RENEWED" || row.status === "PENDING_SEAL";
      let body = ensureContractHtml(row.body);
      if (!frozen) {
        body = prepareBlankIssuedContractBody(body, row.contractNo, row.fill?.feeAmount);
        const payment = row.paymentId ? state.platform.payments.find((item) => item.id === row.paymentId) : null;
        const setting = state.platform.operationSetting;
        body = ensureIssuedContractRemittance(body, payment?.remittanceSnapshot ?? {
          bankName: setting?.remitBankName ?? "",
          branchName: setting?.remitBranchName ?? "",
          bankCode: setting?.remitBankCode ?? "",
          accountNo: setting?.remitAccountNo ?? "",
          accountName: setting?.remitAccountName ?? "",
        });
        body = prepareBlankIssuedContractBody(body, row.contractNo, row.fill?.feeAmount);
      }
      const certificateValidUntil = row.applicationId
        ? state.data.certifications.find((item) => item.applicationId === row.applicationId)?.validUntilDate ?? null
        : null;
      return {
        ...row,
        body,
        fill: row.fill ?? null,
        certificateValidUntil,
        expiresOn: resolveContractExpiresOn({ signedAt: row.signedAt, certificateValidUntil, plannedExpiresOn: row.fill?.expiresOn ?? null }),
        hasSignature: Boolean(row.signatureFileId),
        hasFace: Boolean(row.faceFileId),
          hasPdf: Boolean(row.pdfFileId || row.officialPdfFileId),
        contentRevision: row.contentRevision ?? 1,
        downloadedContentRevision: row.downloadedContentRevision ?? 0,
        sealReturns: (state.platform.sealReturns ?? []).filter((item) => item.contractId === row.id),
      };
    },
    async uploadSignedContract(id, input) {
      assertMockServiceUnlocked(state.platform, requireActor(state));
      const actor = requireActor(state);
      const saved = await uploadSignedContractPdf(state.platform, actor, state.data, id, input);
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "CONTRACT_SIGN", entityType: "ContractRecord", entityId: id, requestId: crypto.randomUUID(), safeChanges: { contractNo: saved.contractNo, status: "PENDING_SEAL", method: "upload_pdf" }, createdAt: new Date().toISOString() });
      await save();
      return saved;
    },
    async confirmContractSeal(id, input) {
      const actor = requireActor(state);
      const saved = await confirmContractSeal(state.platform, actor, state.data, id, input.expectedVersion);
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "CONTRACT_SEAL_CONFIRM", entityType: "ContractRecord", entityId: id, requestId: crypto.randomUUID(), safeChanges: { contractNo: saved.contractNo, status: "SIGNED" }, createdAt: new Date().toISOString() });
      await save();
      return saved;
    },
    async returnContractSeal(id, input) {
      const actor = requireActor(state);
      const saved = returnContractSeal(state.platform, actor, id, input);
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "CONTRACT_SEAL_RETURN", entityType: "ContractRecord", entityId: id, requestId: crypto.randomUUID(), safeChanges: { contractNo: saved.contractNo, status: "ISSUED" }, createdAt: new Date().toISOString() });
      await save();
      return saved;
    },
    async contractDocument(id) {
      return contractDocument(state.platform, requireActor(state), state.data, id);
    },
    async contractSealReturnDocument(contractId, returnId) {
      return contractSealReturnDocument(state.platform, requireActor(state), state.data, contractId, returnId);
    },
    async recordRenewal(id, input) {
      const saved = recordRenewal(state.platform, requireActor(state), id, input);
      await save();
      return { renewalApplicationNo: null, renewalApplicationId: null, renewalNote: null, ...saved };
    },
    async myRenewals() {
      return listRenewalCases(state.platform, requireActor(state), state.data);
    },
    async renewalCase(id) {
      return getRenewalCase(state.platform, requireActor(state), state.data, id);
    },
    async decideRenewalIntent(id, input) {
      const saved = decideRenewalIntent(state.platform, requireActor(state), state.data, id, input);
      await save();
      return saved;
    },
    async saveRenewalSurvey(id, input) {
      const saved = saveRenewalSurvey(state.platform, requireActor(state), state.data, id, input);
      await save();
      return saved;
    },
    async adminRenewalCase(id) {
      return adminGetRenewalCase(state.platform, state.data, id);
    },
    async adminRenewals() {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "contracts.issue")) {
        throw new ClientError("沒有此操作的權限", { status: 403, code: "FORBIDDEN" });
      }
      return listAdminRenewalCases(state.platform, state.data);
    },
    async surveyQuestions() {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      return listMockSurveyQuestions(state.platform);
    },
    async createSurveyQuestion(input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const saved = createMockSurveyQuestion(state.platform, input);
      await save();
      return saved;
    },
    async updateSurveyQuestion(id, input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const saved = updateMockSurveyQuestion(state.platform, id, input);
      await save();
      return saved;
    },
    async deleteSurveyQuestion(id) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      deleteMockSurveyQuestion(state.platform, id);
      await save();
    },
    async surveyDefinition() {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      return getMockRenewalSurveyDefinition(state.platform, true);
    },
    async saveSurveyDefinition(input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      const saved = saveMockRenewalSurveyDefinition(state.platform, input);
      await save();
      return saved;
    },
    async renewalSurveyDefinition() {
      requireActor(state);
      return getMockRenewalSurveyDefinition(state.platform, false);
    },
    async surveyResponses() {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      return listMockSurveyResponses(state.platform, state.data);
    },
    async previewSurveyData(columns) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      return mockSurveyDataTable(state.platform, state.data, columns);
    },
    async exportSurveyData(columns) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "reports.export")) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
      return exportMockSurveyCsv(state.platform, state.data, columns);
    },
    async contractTemplates() {
      return listTemplates(state.platform, requireActor(state));
    },
    async createContractTemplate(input) {
      const saved = createTemplate(state.platform, requireActor(state), input);
      await save();
      return saved;
    },
    async createContractTemplateVersion(id, input) {
      const saved = createTemplateVersion(state.platform, requireActor(state), id, input);
      await save();
      return saved;
    },
    async activateContractTemplate(id) {
      const saved = activateTemplate(state.platform, requireActor(state), id);
      await save();
      return saved;
    },
    async saveContractTemplate(id, input) {
      const saved = saveTemplate(state.platform, requireActor(state), id, input);
      await save();
      return saved;
    },
    async issuableOrganizations() {
      return listIssuableOrganizations(state.platform, requireActor(state), state.data);
    },
    async adminContracts() {
      await scanRenewals();
      return adminContracts(state.platform, requireActor(state), state.data);
    },
    async operationSetting() {
      requireActor(state);
      return readOperationSetting(state.platform);
    },
    async caseInfoCopy() {
      requireActor(state);
      return readCaseInfoCopy(state.platform);
    },
    async adminCaseInfoCopy() {
      return readAdminCaseInfoCopy(state.platform, requireActor(state));
    },
    async saveCaseInfoCopy(input) {
      const saved = saveCaseInfoCopy(state.platform, requireActor(state), input);
      await save();
      return saved;
    },
    async systemConnection() {
      requireActor(state);
      return readSystemConnection(state.platform);
    },
    async saveSystemConnection(input) {
      const actor = requireActor(state);
      const saved = saveSystemConnection(state.platform, actor, input);
      await save();
      return saved;
    },
    async saveOperationSetting(input) {
      const actor = requireActor(state);
      const saved = saveOperationSetting(state.platform, actor, input);
      state.data.auditLogs.unshift({
        id: crypto.randomUUID(),
        actorId: actor.id,
        action: "OPERATION_SETTING_UPDATE",
        entityType: "OperationSetting",
        entityId: null,
        requestId: crypto.randomUUID(),
        safeChanges: { renewalReminderDays: saved.renewalReminderDays, certificateTermMonths: saved.certificateTermMonths, attachmentMaxBytes: saved.attachmentMaxBytes },
        createdAt: new Date().toISOString(),
      });
      await save();
      return saved;
    },
    async issueContract(input) {
      const actor = requireActor(state);
      const saved = issueContract(state.platform, actor, state.data, input);
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "CONTRACT_ISSUE", entityType: "ContractRecord", entityId: saved.id, requestId: crypto.randomUUID(), safeChanges: { contractNo: saved.contractNo }, createdAt: new Date().toISOString() });
      await save();
      return saved;
    },
    async issuePreparedContract(id, input) {
      const actor = requireActor(state);
      if (!hasFeature(state.platform, actor.id, "contracts.issue")) throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
      void id;
      void input;
      throw new ClientError("空白合約在核帳後即可下載。正式效期於確認用印後寫入，不必再確認效期發出。", { status: 409, code: "INVALID_TRANSITION" });
    },
    async contractTermMismatches() {
      requireActor(state);
      return state.platform.contracts.flatMap((row) => {
        if (!row.applicationId || (row.status !== "SIGNED" && row.status !== "RENEWED" && row.status !== "NOT_RENEWED")) return [];
        const cert = state.data.certifications.find((item) => item.applicationId === row.applicationId);
        const app = state.data.applications.find((item) => item.id === row.applicationId);
        if (!cert || !app) return [];
        const fill = contractFillSnapshotSchema.safeParse(row.fill);
        const contractStartsOn = fill.success ? plannedStartsOnFromFill(fill.data) : null;
        const contractExpiresOn = fill.success ? plannedExpiresOnFromFill(fill.data) : null;
        const certificateStartsOn = cert.startsOnDate || cert.issuedOnDate;
        const diff = contractCertificateTermMismatch({
          contractStartsOn,
          contractExpiresOn,
          certificateStartsOn,
          certificateExpiresOn: cert.validUntilDate,
        });
        if (!diff.mismatch) return [];
        return [{
          organizationName: row.organizationName,
          applicationNo: app.applicationNo,
          applicationId: row.applicationId,
          contractId: row.id,
          contractNo: row.contractNo,
          contractStartsOn,
          contractExpiresOn,
          certificateNo: cert.certificateNo,
          certificateStartsOn,
          certificateExpiresOn: cert.validUntilDate,
          startDiffDays: diff.startDiffDays,
          endDiffDays: diff.endDiffDays,
        }];
      });
    },
    async reviseContract(id, input) {
      const actor = requireActor(state);
      const saved = reviseContract(state.platform, actor, state.data, id, input);
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "CONTRACT_REVISE", entityType: "ContractRecord", entityId: id, requestId: crypto.randomUUID(), safeChanges: { contractNo: saved.contractNo }, createdAt: new Date().toISOString() });
      await save();
      return saved;
    },
    async recallContract(id, input) {
      const actor = requireActor(state);
      const saved = recallContract(state.platform, actor, id, input.expectedVersion);
      state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "CONTRACT_RECALL", entityType: "ContractRecord", entityId: id, requestId: crypto.randomUUID(), safeChanges: { contractNo: saved.contractNo }, createdAt: new Date().toISOString() });
      await save();
      return saved;
    },
    async contractSeals() {
      return getContractSeals(state.platform, requireActor(state), state.data);
    },
    async uploadContractSeal(kind, file) {
      const saved = await uploadContractSeal(state.platform, requireActor(state), state.data, kind, file);
      await save();
      return saved;
    },
    async updateSealPositions(input) {
      const saved = updateSealPositions(state.platform, requireActor(state), state.data, input);
      await save();
      return saved;
    },
    async accessSettings() {
      return accessSettings(state.platform, requireActor(state), state.data.users);
    },
    async updateFeature(input) {
      updateFeature(state.platform, requireActor(state), state.data.users, input);
      await save();
    },
    async updateIntegration(input) {
      updateIntegration(state.platform, requireActor(state), input);
      await save();
    },
    async basicTrainingStatus() {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT && actor.organizationId) {
        if (!mockOrganizationPipelineUnlocked(state.platform, actor.organizationId)) {
          const policy = await desk().trainingPolicy();
          return {
            policy,
            modules: [],
            questionBankCount: 0,
            requiredComplete: false,
            passed: false,
            passedAt: null,
            certificateNo: null,
            hasCertificate: false,
            lastCorrectCount: null,
            lastDrawCount: null,
            lastScorePercent: null,
            canTakeQuiz: false,
            activeAttempt: null,
          };
        }
      }
      return desk().basicStatus();
    },
    async recordBasicModuleWatch(moduleId, input) {
      assertMockServiceUnlocked(state.platform, requireActor(state));
      const result = await desk().recordBasicModuleWatch(moduleId, input);
      await save();
      return result;
    },
    async startBasicQuiz() {
      assertMockServiceUnlocked(state.platform, requireActor(state));
      const result = await desk().startBasicQuiz();
      await save();
      return result;
    },
    async submitBasicQuiz(input) {
      assertMockServiceUnlocked(state.platform, requireActor(state));
      const result = await desk().submitBasicQuiz(input);
      await save();
      return result;
    },
    async downloadBasicModuleMaterial(moduleId) {
      const actor = requireActor(state);
      if (actor.role === UserRole.APPLICANT) {
        assertMockServiceUnlocked(state.platform, actor, "請先完成方案付款、核帳與通知發送後，才能觀看驗證須知");
      }
      return desk().downloadBasicModuleMaterial(moduleId);
    },
    async trainingPolicy() {
      return desk().trainingPolicy();
    },
    async saveTrainingPolicy(input) {
      const result = await desk().saveTrainingPolicy(input);
      await save();
      return result;
    },
    async saveBasicTrainingPolicy(input) {
      const result = await desk().saveBasicTrainingPolicy(input);
      await save();
      return result;
    },
    async saveCourseTrainingPolicy(input) {
      const result = await desk().saveCourseTrainingPolicy(input);
      await save();
      return result;
    },
    async adminBasicModules() {
      return desk().adminBasicModules();
    },
    async saveBasicModule(input, id) {
      const result = await desk().saveBasicModule(input, id);
      await save();
      return result;
    },
    async uploadBasicModuleMaterial(id, file) {
      const result = await desk().uploadBasicModuleMaterial(id, file);
      await save();
      return result;
    },
    async adminQuestionBank() {
      return desk().adminQuestionBank();
    },
    async replaceQuestionBank(input) {
      const result = await desk().replaceQuestionBank(input);
      await save();
      return result;
    },
    async saveQuestion(input, id) {
      const result = await desk().saveQuestion(input, id);
      await save();
      return result;
    },
    async deleteQuestion(id) {
      const result = await desk().deleteQuestion(id);
      await save();
      return result;
    },
    async uploadQuestionBank(file) {
      const result = await desk().uploadQuestionBank(file);
      await save();
      return result;
    },
    async adminCourseQuestionBank() {
      return desk().adminCourseQuestionBank();
    },
    async replaceCourseQuestionBank(input) {
      const result = await desk().replaceCourseQuestionBank(input);
      await save();
      return result;
    },
    async saveCourseQuestion(input, id) {
      const result = await desk().saveCourseQuestion(input, id);
      await save();
      return result;
    },
    async deleteCourseQuestion(id) {
      const result = await desk().deleteCourseQuestion(id);
      await save();
      return result;
    },
    async uploadCourseQuestionBank(file) {
      const result = await desk().uploadCourseQuestionBank(file);
      await save();
      return result;
    },
    async myCompanyTrainingRequests() {
      return desk().myCompanyTrainingRequests();
    },
    async saveCompanyTrainingRequest(input, id) {
      const result = await desk().saveCompanyTrainingRequest(input, id);
      await save();
      return result;
    },
    async submitCompanyTrainingRequest(id, expectedVersion) {
      const result = await desk().submitCompanyTrainingRequest(id, expectedVersion);
      await save();
      return result;
    },
    async adminCompanyTrainingRequests() {
      return desk().adminCompanyTrainingRequests();
    },
    async reviewCompanyTrainingRequest(id, input) {
      const result = await desk().reviewCompanyTrainingRequest(id, input);
      await save();
      return result;
    },
    async registerTrainingCertificate(input) {
      const result = await desk().registerTrainingCertificate(input);
      await save();
      return result;
    },
    async trainingCertificates() {
      return desk().listTrainingCertificates();
    },
    async myTrainingCertificates() {
      return desk().listMyTrainingCertificates();
    },
    async resetDemo() {
      state = blank();
      sessionStorage.removeItem("mf-demo-user");
      await save();
    },
    demoAccounts() {
      const staff = [
        { email: "admin@example.test", label: "管理員" },
        { email: "officer.lin@example.test", label: "初審承辦" },
        { email: "officer.chen@example.test", label: "複審承辦" },
        { email: "accountant@example.test", label: "會計" },
      ];
      const applicants = Array.from({ length: 200 }, (_, index) => {
        const n = index + 1;
        return {
          email: `applicant${String(n).padStart(3, "0")}@example.test`,
          label: `帳號${n}`,
        };
      });
      return [...staff, ...applicants];
    },
    async switchDemoUser(email) {
      let user = state.data.users.find((item) => item.email === email);
      if (!user && /^applicant\d{3}@example\.test$/.test(email)) {
        const n = Number(email.slice("applicant".length, "applicant".length + 3));
        const now = new Date().toISOString();
        const orgId = crypto.randomUUID();
        const userId = crypto.randomUUID();
        state.data.organizations.push({
          id: orgId,
          organizationName: `示範業者 ${n}`,
          organizationNameEn: `Demo Org ${n}`,
          taxId: `D${String(n).padStart(7, "0")}`,
          contactName: `申請人${n}`,
          contactPhone: `0912${String(n).padStart(6, "0").slice(0, 6)}`,
          contactEmail: email,
          address: "台北市示範區",
          addressEn: "Demo Address",
          businessRegistrationName: "",
          businessRegistrationAddress: "",
          companyScale: "中型（示範）",
          muslimTeam: [],
          categoryStaff: {},
          promoIntroZh: null,
          promoIntroEn: null,
          createdAt: now,
          updatedAt: now,
        });
        user = {
          id: userId,
          email,
          displayName: `示範業者${n}申請人`,
          role: UserRole.APPLICANT,
          organizationId: orgId,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
        state.data.users.push(user);
        grantAccountFeatures(state.platform, { id: userId, role: UserRole.APPLICANT }, PLATFORM_FEATURES.filter((item) => defaultFeatureEnabled(UserRole.APPLICANT, item.key)).map((item) => item.key));
        state.digests[userId] = await sha256Hex("Demo1234!");
        await save();
      }
      if (!user && email === "accountant@example.test") {
        const now = new Date().toISOString();
        const userId = crypto.randomUUID();
        user = {
          id: userId,
          email,
          displayName: "會計示範",
          role: UserRole.CASE_OFFICER,
          organizationId: null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
        state.data.users.push(user);
        grantAccountFeatures(state.platform, { id: userId, role: UserRole.CASE_OFFICER }, ["payments.reconcile", "reports.export"]);
        state.digests[userId] = await sha256Hex("Demo1234!");
        await save();
      }
      if (!user) throw new ClientError("找不到展示帳號");
      // 切帳時校正初審／複審示範帳功能，避免舊 mock 狀態殘留。
      if (email === "officer.lin@example.test") {
        grantAccountFeatures(state.platform, { id: user.id, role: UserRole.CASE_OFFICER }, [
          "applications.initial_review",
          "payments.quote",
          "contracts.issue",
          "reports.export",
        ]);
        await save();
      }
      if (email === "officer.chen@example.test") {
        grantAccountFeatures(state.platform, { id: user.id, role: UserRole.CASE_OFFICER }, [
          "applications.site_review",
          "applications.decide",
          "contracts.issue",
          "reports.export",
        ]);
        await save();
      }
      sessionStorage.setItem("mf-demo-user", user.id);
      return publicUser(state, user);
    },
  };

  function desk() {
    const actor = requireActor(state);
    return trainingDesk(state.data, actor, hasFeature(state.platform, actor.id, "training.manage"));
  }

  function presentNotice(job: (typeof state.data.notificationJobs)[number], includeError: boolean) {
    const application = state.data.applications.find((item) => item.id === job.applicationId);
    return {
      id: job.id,
      type: job.type,
      subject: job.subject || "案件通知",
      body: job.body || "這是較早的通知紀錄，沒有留下信件本文。",
      status: job.status,
      applicationId: job.applicationId,
      applicationNo: application?.applicationNo ?? null,
      recipientEmail: job.recipientEmail,
      createdAt: job.createdAt,
      sentAt: job.sentAt,
      lastErrorCode: includeError ? job.lastErrorCode : null,
    };
  }

  function mailDrafts() {
    const now = new Date().toISOString();
    state.platform.mailTemplates ??= [];
    for (const item of DEFAULT_MAIL_TEMPLATES) {
      if (state.platform.mailTemplates.some((entry) => entry.key === item.key)) continue;
      state.platform.mailTemplates.push({ key: item.key, subject: item.subject, body: item.body, version: 1, updatedAt: now });
    }
    return state.platform.mailTemplates;
  }

  function queueNotice(app: (typeof state.data.applications)[number], action: ApplicationAction, toStatus: ApplicationStatus, publicComment: string | null, dedupeKey: string, now: string) {
    if (state.data.notificationJobs.some((item) => item.dedupeKey === dedupeKey)) return;
    const notice = customerNotice({ action, applicationNo: app.applicationNo, toStatus, publicComment, templates: mailDrafts() });
    const user = state.data.users.find((item) => item.id === app.createdById);
    state.data.notificationJobs.push({
      id: crypto.randomUUID(),
      dedupeKey,
      type: notice.type,
      subject: notice.subject,
      body: notice.body,
      recipientUserId: app.createdById,
      recipientEmail: user?.email ?? "",
      applicationId: app.id,
      status: "PENDING",
      attemptCount: 0,
      lastErrorCode: null,
      createdAt: now,
      sentAt: null,
    });
  }

  async function deliverPending() {
    const jobs = state.data.notificationJobs.filter((item) => item.status === "PENDING" && item.recipientEmail);
    if (!jobs.length) return;
    let ok = false;
    let localCatcher = false;
    try {
      const response = await fetch("/dev-mail", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: jobs.map((item) => ({ to: item.recipientEmail, subject: item.subject, text: item.body })) }),
      });
      const payload = await response.json() as { ok?: boolean; local?: boolean };
      ok = response.ok && payload.ok === true;
      localCatcher = ok && payload.local !== false;
    } catch {
      ok = false;
    }
    const now = new Date().toISOString();
    for (const job of jobs) {
      job.attemptCount += 1;
      job.status = ok ? (localCatcher ? "MOCKED" : "SENT") : "FAILED";
      job.sentAt = ok && !localCatcher ? now : null;
      job.lastErrorCode = ok ? (localCatcher ? "LOCAL_CATCHER" : null) : "SMTP_ERROR";
    }
    await save();
  }

  async function scanRenewals() {
    const reminderDays = state.platform.operationSetting?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
    const templates = mailDrafts();
    let added = false;
    const today = new Date().toLocaleString("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" });
    for (const contract of state.platform.contracts) {
      const certificateValidUntil = contract.applicationId
        ? state.data.certifications.find((item) => item.applicationId === contract.applicationId)?.validUntilDate ?? null
        : null;
      if (!isContractOrCertificateRenewalDue({
        status: contract.status,
        signedAt: contract.signedAt,
        certificateValidUntil,
        plannedExpiresOn: contract.fill?.expiresOn ?? null,
        expiresOn: resolveContractExpiresOn({
          signedAt: contract.signedAt,
          certificateValidUntil,
          plannedExpiresOn: contract.fill?.expiresOn ?? null,
        }),
      }, new Date(), reminderDays)) continue;
      const declined = (state.platform.renewalCases ?? []).some(
        (item) => item.contractId === contract.id && item.intentStatus === "DECLINED",
      );
      if (declined) continue;
      const deferred = (state.platform.renewalCases ?? []).find(
        (item) => item.contractId === contract.id && item.intentStatus === "DEFERRED",
      );
      if (deferred?.nextRemindOn && deferred.nextRemindOn > today) continue;
      const expiresOn = resolveContractExpiresOn({ signedAt: contract.signedAt, certificateValidUntil, plannedExpiresOn: contract.fill?.expiresOn ?? null });
      const letter = renewalNotice({
        contractNo: contract.contractNo,
        organizationName: contract.organizationName,
        daysLeft: expiresOn ? daysUntilDateOnly(expiresOn) : daysUntilContractExpiry(contract.signedAt!),
        reminderDays,
        templates,
      });
      const recipients = state.data.users.filter((user) => user.organizationId === contract.organizationId && user.role === UserRole.APPLICANT && user.isActive);
      for (const user of recipients) {
        const dedupeKey = `renewal:${contract.id}:${contract.signedAt}:${user.id}:${deferred?.nextRemindOn ?? "window"}`;
        const existing = state.data.notificationJobs.find((item) => item.dedupeKey === dedupeKey);
        if (existing?.status === "SENT" || existing?.status === "MOCKED") continue;
        if (existing) {
          existing.status = "PENDING";
          added = true;
          continue;
        }
        state.data.notificationJobs.push({
          id: crypto.randomUUID(),
          dedupeKey,
          type: letter.type,
          subject: letter.subject,
          body: letter.body,
          recipientUserId: user.id,
          recipientEmail: user.email,
          applicationId: null,
          status: "PENDING",
          attemptCount: 0,
          lastErrorCode: null,
          createdAt: new Date().toISOString(),
          sentAt: null,
        });
        added = true;
      }
    }
    if (added) await deliverPending();
  }

  function pickLeastLoadedReviewerMock(kind: "applications.initial_review" | "applications.site_review" = "applications.initial_review"): { id: string; displayName: string } | null {
    const openStatuses = new Set<string>([
      ApplicationStatus.SUBMITTED,
      ApplicationStatus.INITIAL_REVIEW,
      ApplicationStatus.NEED_SUPPLEMENT,
      ApplicationStatus.SUPPLEMENT_REVIEW,
      ApplicationStatus.SECOND_REVIEW,
      ApplicationStatus.FINAL_REVIEW,
    ]);
    const pool = state.data.users
      .filter((item) => item.isActive !== false && item.role === UserRole.CASE_OFFICER && (hasFeature(state.platform, item.id, kind) || hasFeature(state.platform, item.id, "applications.review")))
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (!pool.length) return null;
    if (pool.length === 1) return { id: pool[0]!.id, displayName: pool[0]!.displayName };
    let best = pool[0]!;
    const loadOf = (userId: string) => state.data.applications.filter((item) => {
      if (!openStatuses.has(item.status)) return false;
      return kind === "applications.initial_review" ? item.assignedToId === userId : item.siteReviewerId === userId;
    }).length;
    let bestCount = loadOf(best.id);
    for (const candidate of pool.slice(1)) {
      const count = loadOf(candidate.id);
      if (count < bestCount) {
        best = candidate;
        bestCount = count;
      }
    }
    return { id: best.id, displayName: best.displayName };
  }

  async function transition(id: string, expectedVersion: number, requestId: string, action: typeof ApplicationAction.SUBMIT | typeof ApplicationAction.RESUBMIT) {
    const actor = requireActor(state);
    const existing = state.data.events.find((event) => event.applicationId === id && event.requestId === requestId);
    if (existing) return toDetail(state, id, actor);
    const app = state.data.applications.find((item) => item.id === id);
    if (!app || !canViewApplication(actor, app)) throw new ClientError("找不到案件", { status: 404 });
    if (action === ApplicationAction.SUBMIT) {
      assertCanApply(state.data, actor, {
        ...state.platform,
        payments: (state.platform.payments ?? []).map((row) => presentPayment(row, state.platform, state.data)),
      });
      assertMockDraftUnlocked(state, actor, app, "請等本案通知發送成功後，才能送出驗證申請");
    }
    const decision = resolveTransition({ action, status: app.status, resumeStatus: app.resumeStatus, role: actor.role, isAssignee: app.assignedToId === actor.id, isSiteReviewer: app.siteReviewerId === actor.id, hasAssignee: Boolean(app.assignedToId) });
    if (!decision.ok) throw new ClientError(decision.message, { code: "INVALID_TRANSITION" });
    if (app.version !== expectedVersion) throw new ClientError("資料已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
    const version = state.data.formVersions.find((item) => item.id === app.categoryFormVersionId)!;
    const definition = parseCategoryDefinition(version.definition);
    if (version.configurationStatus !== "CONFIRMED") {
      /* 展示模式允許示範類別送件 */
    }
    const active = state.data.attachments.filter((item) => item.applicationId === id && !item.removedAt && !item.capturedOnSite);
    const issues = validateSubmit(content(app), definition, active.map((item) => item.requirementKey));
    if (issues.length) throw new ClientError("還不能送件", { fieldErrors: issues, code: "VALIDATION_ERROR" });
    const assigneeName: string | undefined = undefined;
    const now = new Date().toISOString();
    const submissionId = crypto.randomUUID();
    state.data.submissions.push({ id: submissionId, applicationId: id, revision: state.data.submissions.filter((item) => item.applicationId === id).length + 1, submittedById: actor.id, submittedAt: now, formVersionId: version.id, payloadSnapshot: snapshotPayload(content(app), version.id), attachmentIdsSnapshot: active.map((item) => item.id) });
    state.data.events.push({ id: crypto.randomUUID(), applicationId: id, submissionId, actorId: actor.id, action, fromStatus: app.status, toStatus: decision.toStatus, publicComment: null, internalNote: null, requestId, requestHash: requestId, createdAt: now });
    state.data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action, entityType: "Application", entityId: id, requestId, safeChanges: { fromStatus: app.status, toStatus: decision.toStatus, revision: state.data.submissions.filter((item) => item.applicationId === id).length, assignedToId: app.assignedToId, assignedToName: assigneeName, autoAssigned: Boolean(assigneeName) }, createdAt: now });
    app.status = decision.toStatus;
    app.resumeStatus = decision.nextResumeStatus;
    app.version += 1;
    app.submittedAt = app.submittedAt ?? now;
    app.updatedAt = now;
    await save();
    const revision = state.data.submissions.filter((item) => item.applicationId === id).length;
    queueNotice(app, action, decision.toStatus, null, `submission:${id}:${revision}`, now);
    await deliverPending();
    return toDetail(state, id, actor);
  }

  return services;
}
