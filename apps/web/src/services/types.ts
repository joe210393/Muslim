import type { ContentSlot, EditorialKind } from "@mf/contracts";
import type {
  ApplicationDetail,
  ApplicationListItem,
  ApplicationPatch,
  AuditLog,
  BasicTrainingStatus,
  CategoryDefinition,
  CategoryFormView,
  CategorySummary,
  ContractFillSnapshot,
  Certification,
  CompanyTrainingRequest,
  Course,
  CourseWrite,
  CustomerNoticeItem,
  DashboardCounts,
  MailTemplateView,
  ImportPreview,
  LearningRecord,
  Organization,
  OrganizationDocument,
  OrganizationLookup,
  OrganizationPatch,
  OrganizationProfile,
  OperationSetting,
  OperationSettingWrite,
  SystemConnection,
  SystemConnectionWrite,
  PublicConfig,
  PublicUser,
  RegisterRequest,
  ReportPreview,
  MyPayments,
  EcpayCheckout,
  PaymentDesk,
  PaymentItem,
  PaymentRecordWrite,
  PaymentReview,
  SavedReport,
  SavedReportWrite,
  ServicePlanItem,
  ServicePlanUpdate,
  ServicePlanWrite,
  TrainingCertificate,
  TrainingPolicy,
  PublicSitePage,
  SitePageCreate,
  SitePageItem,
  SitePageReorder,
  SitePageUpdate,
} from "@mf/contracts";

export type Page<T> = { items: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number } };

export type SiteSlot = {
  slot: ContentSlot;
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  youtubeUrl: string;
  imageUrl: string | null;
};

export type AdminSiteSlot = SiteSlot & { isPublished: boolean; version: number; updatedAt: string };
export type EditorialEntry = {
  id: string;
  kind: EditorialKind;
  slug: string;
  groupLabel: string;
  title: string;
  summary: string;
  body: string;
  note: string;
  youtubeUrl: string;
  imageUrl: string | null;
  publishedOn: string | null;
  sortOrder: number;
};
export type AdminEditorialEntry = EditorialEntry & { isPublished: boolean; version: number; updatedAt: string };
export type EditorialWrite = Omit<EditorialEntry, "id" | "imageUrl"> & { isPublished: boolean };
export type EditorialUpdate = Omit<EditorialWrite, "kind" | "slug"> & { expectedVersion: number };
export type PublicSite = {
  hero: SiteSlot | null;
  banner: SiteSlot | null;
  about: SiteSlot | null;
  newsIntro: SiteSlot | null;
  verification: SiteSlot | null;
  faq: SiteSlot | null;
  training: SiteSlot | null;
  support: SiteSlot | null;
  entries: EditorialEntry[];
};
export type SiteSlotInput = {
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  youtubeUrl: string;
  isPublished: boolean;
  expectedVersion: number;
};
export type ContractItem = {
  id: string;
  contractNo: string;
  organizationId: string;
  organizationName: string;
  /** 綁定的驗證申請；舊約或未綁定為 null。 */
  applicationId: string | null;
  /** 綁定的方案付款；一案一約，不可沿用別案合約狀態。 */
  paymentId: string | null;
  title: string;
  status: "PREPARED" | "ISSUED" | "PENDING_SEAL" | "SIGNED" | "RENEWED" | "NOT_RENEWED" | "VOID";
  signerName: string | null;
  signerTitle: string | null;
  signedAt: string | null;
  /**
   * 續約／列表用的到期日：優先合約快照到期日；
   * 缺少合約日期的歷史資料才相容讀證書或簽署日＋365。
   */
  expiresOn: string | null;
  /** 綁定申請之證書到期日；無證書為 null。 */
  certificateValidUntil: string | null;
  hasSignature: boolean;
  hasFace: boolean;
  hasPdf: boolean;
  version: number;
  /** 合約內容版次；修改後加一。 */
  contentRevision: number;
  /** 業者最近下載待蓋章 PDF 時的內容版次。 */
  downloadedContentRevision: number;
  createdAt: string;
};
export type ContractSealReturnItem = {
  id: string;
  pdfFileId: string | null;
  contentRevision: number;
  uploadedAt: string | null;
  returnedAt: string;
  returnedById: string;
  returnedByName: string;
  reasonCode: string;
  reasonNote: string;
};
export type ContractTemplateItem = { id: string; code: string; title: string; body: string; revision: number; version: number; isActive: boolean; updatedAt: string };
export type AccessSettings = {
  accounts: Array<{
    id: string;
    email: string;
    displayName: string;
    role: "ADMIN" | "CASE_OFFICER";
    isActive: boolean;
    features: Array<{ featureKey: string; label: string; enabled: boolean }>;
  }>;
  integrations: Array<{ key: string; label: string; provider: string; enabled: boolean; note: string }>;
};

export class ClientError extends Error {
  fieldErrors?: { path: string; message: string }[];
  code?: string;
  status?: number;
  constructor(message: string, extra?: { fieldErrors?: { path: string; message: string }[]; code?: string; status?: number }) {
    super(message);
    this.fieldErrors = extra?.fieldErrors;
    this.code = extra?.code;
    this.status = extra?.status;
  }
}

export type Services = {
  mode: "mock" | "api";
  config: () => Promise<PublicConfig>;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (input: RegisterRequest) => Promise<PublicUser>;
  logout: () => Promise<void>;
  me: () => Promise<PublicUser | null>;
  forgot: (email: string) => Promise<{ message: string; demoResetUrl?: string }>;
  reset: (token: string, password: string, confirmPassword: string) => Promise<{ message: string }>;
  changePassword: (currentPassword: string, password: string, confirmPassword: string) => Promise<{ message: string }>;
  organization: () => Promise<Organization>;
  updateOrganization: (patch: OrganizationPatch) => Promise<Organization>;
  organizationDocuments: () => Promise<OrganizationDocument[]>;
  uploadOrganizationDocument: (label: string, file: File, kind?: string) => Promise<OrganizationDocument>;
  deleteOrganizationDocument: (documentId: string) => Promise<void>;
  categories: () => Promise<CategorySummary[]>;
  categoryForm: (categoryId: string) => Promise<CategoryFormView>;
  saveCategoryFormDraft: (categoryId: string, definition: CategoryDefinition) => Promise<CategoryFormView>;
  publishCategoryForm: (categoryId: string, definition: CategoryDefinition) => Promise<{ version: number; definition: CategoryDefinition }>;
  applications: (query?: { q?: string; status?: string; categoryId?: string; certification?: "pending" | "issued"; page?: number; pageSize?: number }) => Promise<Page<ApplicationListItem>>;
  application: (id: string) => Promise<ApplicationDetail>;
  createApplication: (categoryId: string, staff?: import("@mf/contracts").CategoryStaffProfile, paymentId?: string) => Promise<ApplicationDetail>;
  deleteDraft: (id: string) => Promise<void>;
  updateApplication: (id: string, patch: ApplicationPatch) => Promise<{ version: number; updatedAt: string; declarationAccepted?: boolean }>;
  submit: (id: string, expectedVersion: number, requestId: string) => Promise<ApplicationDetail>;
  resubmit: (id: string, expectedVersion: number, requestId: string) => Promise<ApplicationDetail>;
  reportLearning: (id: string, expectedVersion: number, requestId: string) => Promise<ApplicationDetail>;
  assign: (id: string, assignedToId: string, expectedVersion: number, requestId: string) => Promise<ApplicationDetail>;
  review: (id: string, input: { action: string; expectedVersion: number; requestId: string; publicComment?: string; internalNote?: string; fieldReviews?: ApplicationDetail["fieldReviews"]; siteReviewerId?: string; siteReviewDate?: string; siteReviewSlot?: "MORNING" | "AFTERNOON"; siteReviewTime?: string }) => Promise<ApplicationDetail>;
  saveFieldReviews: (id: string, expectedVersion: number, fieldReviews: ApplicationDetail["fieldReviews"]) => Promise<ApplicationDetail>;
  staffOptions: () => Promise<Array<{ id: string; displayName: string; role: string }>>;
  saveSiteCheck: (id: string, input: { expectedVersion: number; requirementKey: string; result: "pass" | "fail"; acknowledgerName: string; signatureDataUrl: string }) => Promise<ApplicationDetail>;
  saveSiteReviewForm: (id: string, input: { expectedVersion: number; inspectionDate?: string; operationId?: string; items: Array<{ key: string; result: "pass" | "fail" | null; note?: string; noteInkDataUrl?: string | null; itemSignatureDataUrl?: string | null; clearItemSignature?: boolean; expectedItemVersion?: number; operationId?: string }>; organizationSignature?: { acknowledgerName: string; signatureDataUrl: string }; inspectorSignature?: { acknowledgerName: string; signatureDataUrl: string } }) => Promise<ApplicationDetail>;
  updateSiteReviewSchedule: (id: string, input: { expectedVersion: number; siteReviewDate: string; siteReviewSlot?: "MORNING" | "AFTERNOON"; siteReviewTime?: string }) => Promise<ApplicationDetail>;
  uploadSitePhoto: (applicationId: string, requirementKey: string, file: File) => Promise<void>;
  events: (id: string) => Promise<Array<{ id: string; action: string; publicComment: string | null; internalNote: string | null; actorName: string; createdAt: string; fromStatus: string | null; toStatus: string | null }>>;
  submissions: (id: string) => Promise<Array<{ id: string; revision: number; submittedAt: string; payloadSnapshot: Record<string, unknown> }>>;
  upload: (applicationId: string, requirementKey: string, file: File) => Promise<void>;
  removeAttachment: (applicationId: string, attachmentId: string) => Promise<void>;
  download: (fileId: string) => Promise<{ blob: Blob; name: string }>;
  summary: () => Promise<DashboardCounts>;
  notices: () => Promise<CustomerNoticeItem[]>;
  adminNotices: () => Promise<CustomerNoticeItem[]>;
  mailTemplates: () => Promise<MailTemplateView[]>;
  saveMailTemplate: (key: string, input: { subject: string; body: string; expectedVersion: number }) => Promise<MailTemplateView>;
  sendMail: (input: { audience: "all" | "one"; userId?: string; subject: string; body: string }) => Promise<{ count: number; failed: number; local?: boolean }>;
  organizationNotices: (organizationId: string) => Promise<CustomerNoticeItem[]>;
  courses: (scope: "public" | "manage") => Promise<Course[]>;
  course: (id: string, scope?: "public" | "manage") => Promise<Course>;
  saveCourse: (input: CourseWrite, id?: string) => Promise<Course>;
  enroll: (courseId: string) => Promise<LearningRecord>;
  registerPublicCourse: (courseId: string, input: { nameZh: string; organizationUnit: string; jobTitle: string; phone: string; email: string; nameEn?: string }) => Promise<import("@mf/contracts").CoursePublicRegistration>;
  cancelEnrollment: (id: string) => Promise<LearningRecord>;
  learning: () => Promise<LearningRecord[]>;
  courseEnrollments: (courseId: string) => Promise<LearningRecord[]>;
  attendance: (id: string, input: { expectedVersion: number; attendanceStatus: "NOT_RECORDED" | "PRESENT" | "ABSENT"; attendedMinutes: number }) => Promise<LearningRecord>;
  basicTrainingStatus: () => Promise<BasicTrainingStatus>;
  recordBasicModuleWatch: (moduleId: string, input: { watchedSeconds: number; videoDurationSeconds: number }) => Promise<BasicTrainingStatus>;
  startCourseQuiz: (enrollmentId: string) => Promise<NonNullable<BasicTrainingStatus["activeAttempt"]>>;
  submitCourseQuiz: (enrollmentId: string, input: { attemptId: string; answers: Array<{ questionId: string; selectedIndex: number }> }) => Promise<{ passed: boolean; correctCount: number; drawCount: number; recognizedMinutes: number; record: LearningRecord }>;
  sendCourseQuizInvite: (enrollmentId: string, input: { drawCount: number; passCount?: number }) => Promise<{ sent: boolean; drawCount: number; passCount: number; expiresAt: string; recipientEmail: string; demoInviteUrl?: string }>;
  redeemCourseQuizInvite: (token: string) => Promise<{ enrollmentId: string; courseTitle: string; attemptId: string; drawCount: number; passCount: number; questions: Array<{ id: string; prompt: string; options: string[]; sortOrder: number; isActive: boolean }> }>;
  listQuizMailInvites: (track?: "BASIC" | "ADVANCED") => Promise<Array<{ id: string; purpose: "OFFLINE" | "ONLINE"; track: "BASIC" | "ADVANCED"; wizardCardId: string | null; applicationId?: string | null; paymentId?: string | null; recipientEmail: string; rosterMemberId?: string | null; roleKey?: string | null; requiredSeat?: boolean; attemptNo?: number; drawCount: number; passCount: number; nameZh: string; nameEn: string; passed: boolean; correctCount: number; assembled: boolean; certificateNo: string | null; certificateIssuedAt: string | null; status: string; expiresAt: string; submittedAt: string | null; createdAt: string }>>;
  sendQuizMailInvites: (input: { emails?: string[]; extraInvitees?: Array<{ name: string; contact?: string; email: string }>; drawCount?: number; passCount?: number; track?: "BASIC" | "ADVANCED"; wizardCardId?: string; paymentId?: string; applicationId?: string }) => Promise<{ sent: number; failed?: number; purpose: "OFFLINE" | "ONLINE"; track: "BASIC" | "ADVANCED"; wizardCardId: string; paymentId?: string | null; applicationId?: string | null; drawCount: number; passCount: number; expiresAt: string; items: Array<{ email: string; demoInviteUrl?: string }> }>;
  sendQuizMailRetakes: (input: { paymentId: string; applicationId?: string; track?: "BASIC" | "ADVANCED"; rosterMemberIds?: string[]; inviteIds?: string[] }) => Promise<{ sent: number; failed?: number; purpose: "OFFLINE" | "ONLINE"; track: "BASIC" | "ADVANCED"; wizardCardId: string; paymentId?: string | null; applicationId?: string | null; drawCount: number; passCount: number; expiresAt: string; items: Array<{ email: string; demoInviteUrl?: string }> }>;
  copyQuizMailLink: (input: { paymentId: string; applicationId?: string; track?: "BASIC" | "ADVANCED"; rosterMemberId?: string; inviteId?: string; rosterEmail?: string }) => Promise<{ created: boolean; attemptNo: number; expiresAt: string; inviteUrl: string }>;
  savePaymentExamRoster: (paymentId: string, input: { examRoster: Array<{ name: string; contact?: string; email: string }> }) => Promise<{ paymentId: string; examRoster: Array<{ name: string; contact: string; email: string }> }>;
  listCourseCompletionNominees: (enrollmentId: string) => Promise<import("@mf/contracts").CourseCompletionNominee[]>;
  submitCourseCompletionNominees: (enrollmentId: string, input: { nominees: Array<{ id?: string; nameZh: string; organizationUnit: string; jobTitle: string; phone: string; email: string; nameEn?: string }> }) => Promise<import("@mf/contracts").CourseCompletionNominee[]>;
  completionRosterPrefill: (courseId: string, applicationId?: string) => Promise<{ members: Array<{ nameZh: string; organizationUnit: string; jobTitle: string; phone: string; email: string }>; sourceApplicationId: string | null; reason: "matched" | "manual" | "ambiguous" }>;
  listHourProofs: () => Promise<Array<{ id: string; nameZh: string; categoryId: string; categoryName: string; courseId: string; courseTitle: string; originalName: string }>>;
  hourProofDocument: (id: string) => Promise<{ blob: Blob; name: string }>;
  listQuizProofs: () => Promise<Array<{ id: string; nameZh: string; categoryId: string; categoryName: string; originalName: string }>>;
  quizProofDocument: (id: string) => Promise<{ blob: Blob; name: string }>;
  courseRosterStats: (courseId: string) => Promise<import("@mf/contracts").CourseRosterStatsRow[]>;
  listCourseStudents: () => Promise<import("@mf/contracts").CourseStudentListRow[]>;
  markCourseNomineeAttended: (courseId: string, nomineeId: string) => Promise<import("@mf/contracts").CourseCompletionNominee>;
  correctCourseNomineeAttendance: (courseId: string, nomineeId: string, input: { reason: string }) => Promise<import("@mf/contracts").CourseCompletionNominee>;
  previewCourseRosterQuizInvites: (courseId: string, input: { emails?: string[]; resend?: boolean }) => Promise<{ courseId: string; pending: Array<{ email: string; nameZh: string }>; alreadySent: Array<{ email: string; nameZh: string; reason: string }>; ineligible: Array<{ email: string; nameZh: string; reason: string }>; resend: boolean }>;
  sendCourseRosterQuizInvites: (courseId: string, input: { emails?: string[]; resend?: boolean }) => Promise<{ sent: number; failed: number; pending: Array<{ email: string; nameZh: string }>; alreadySent: Array<{ email: string; nameZh: string; reason: string }>; ineligible: Array<{ email: string; nameZh: string; reason: string }> }>;
  setQuizMailAssembled: (id: string, assembled: boolean) => Promise<Awaited<ReturnType<Services["listQuizMailInvites"]>>[number]>;
  issueQuizMailCertificate: (id: string) => Promise<Awaited<ReturnType<Services["listQuizMailInvites"]>>[number]>;
  quizMailPreview: (token: string) => Promise<{ status: string; purpose: "OFFLINE" | "ONLINE"; drawCount: number; passCount: number; expiresAt: string; maskedEmail: string; passed: boolean; nameZh: string | null; nameEn: string | null }>;
  quizMailEnter: (token: string, input: { email: string }) => Promise<{ ok: boolean; purpose: "OFFLINE" | "ONLINE"; drawCount: number; passCount: number; submitted: boolean; passed: boolean; nameZh: string; nameEn: string; hasStarted: boolean }>;
  quizMailStart: (token: string, input: { email: string; nameZh: string; nameEn: string }) => Promise<{ drawCount: number; passCount: number; nameZh: string; nameEn: string; questions: Array<{ id: string; prompt: string; options: string[]; sortOrder: number }> }>;
  quizMailSubmit: (token: string, input: { email: string; answers: Array<{ questionId: string; selectedIndex: number }> }) => Promise<{ passed: boolean; correctCount: number; drawCount: number; nameZh: string; nameEn: string }>;
  trainingPaymentDesk: () => Promise<{
    plans: ServicePlanItem[];
    awaitingPayment: PaymentItem[];
    awaitingReconciliation: PaymentItem[];
    paid: PaymentItem[];
    recentVoid: PaymentItem[];
    organizations: Array<{ id: string; organizationName: string }>;
  }>;
  createTrainingPlan: (input: ServicePlanWrite) => Promise<ServicePlanItem>;
  issueTrainingPayment: (input: { organizationId: string; planId: string; note?: string }) => Promise<PaymentItem>;
  confirmTrainingReconciliation: (input: { paymentId: string; note?: string }) => Promise<PaymentItem>;
  downloadCourseMaterial: (courseId: string) => Promise<{ blob: Blob; name: string }>;
  uploadCourseMaterial: (id: string, file: File) => Promise<Course>;
  listAuthorizedResources: (scope?: "portal" | "manage") => Promise<import("@mf/contracts").AuthorizedResource[]>;
  uploadAuthorizedResource: (input: { title: string; description?: string; sortOrder?: number; isPublished?: boolean; file: File }) => Promise<import("@mf/contracts").AuthorizedResource>;
  updateAuthorizedResource: (id: string, input: { title: string; description?: string; sortOrder?: number; isPublished?: boolean }) => Promise<import("@mf/contracts").AuthorizedResource>;
  deleteAuthorizedResource: (id: string) => Promise<{ ok: true }>;
  downloadAuthorizedResource: (id: string) => Promise<{ blob: Blob; name: string }>;
  startBasicQuiz: () => Promise<NonNullable<BasicTrainingStatus["activeAttempt"]>>;
  submitBasicQuiz: (input: { attemptId: string; answers: Array<{ questionId: string; selectedIndex: number }> }) => Promise<BasicTrainingStatus & { justPassed: boolean; scorePercent: number; correctCount: number; drawCount: number }>;
  downloadBasicModuleMaterial: (moduleId: string) => Promise<{ blob: Blob; name: string }>;
  trainingPolicy: () => Promise<TrainingPolicy>;
  saveTrainingPolicy: (input: {
    requireBasicBeforeApply: boolean;
    quizDrawCount: number;
    quizPassCount: number;
    courseQuizDrawCount: number;
    courseQuizPassCount: number;
    privateRequestMinHeadcount: number;
    expectedVersion: number;
  }) => Promise<TrainingPolicy>;
  saveBasicTrainingPolicy: (input: {
    requireBasicBeforeApply: boolean;
    quizDrawCount: number;
    quizPassCount: number;
    expectedVersion: number;
  }) => Promise<TrainingPolicy>;
  saveCourseTrainingPolicy: (input: {
    courseQuizDrawCount: number;
    courseQuizPassCount: number;
    expectedVersion: number;
  }) => Promise<TrainingPolicy>;
  adminBasicModules: () => Promise<BasicTrainingStatus["modules"]>;
  saveBasicModule: (input: {
    title: string;
    description: string;
    youtubeUrl: string;
    requiredWatchPercent: number;
    sortOrder: number;
    isRequired: boolean;
    isActive: boolean;
    expectedVersion?: number;
  }, id?: string) => Promise<BasicTrainingStatus["modules"][number]>;
  uploadBasicModuleMaterial: (id: string, file: File) => Promise<BasicTrainingStatus["modules"][number]>;
  adminQuestionBank: () => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  replaceQuestionBank: (input: { questions: Array<{ prompt: string; options: string[]; correctIndex: number }> }) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  saveQuestion: (input: { prompt: string; options: string[]; correctIndex: number; sortOrder?: number; isActive?: boolean }, id?: string) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  deleteQuestion: (id: string) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  uploadQuestionBank: (file: File) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  adminCourseQuestionBank: () => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean; wizardCardId?: string | null; track?: "BASIC" | "ADVANCED" }>>;
  replaceCourseQuestionBank: (input: { questions: Array<{ prompt: string; options: string[]; correctIndex: number }> }) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  saveCourseQuestion: (input: { prompt: string; options: string[]; correctIndex: number; sortOrder?: number; isActive?: boolean }, id?: string) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  deleteCourseQuestion: (id: string) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  uploadCourseQuestionBank: (file: File) => Promise<Array<{ id: string; prompt: string; options: string[]; correctIndex?: number; sortOrder: number; isActive?: boolean }>>;
  myCompanyTrainingRequests: () => Promise<CompanyTrainingRequest[]>;
  saveCompanyTrainingRequest: (input: {
    headcount: number;
    preferredStartsOn: string;
    preferredEndsOn: string;
    delivery: "ONLINE" | "OFFLINE";
    location: string;
    note: string;
    expectedVersion?: number;
  }, id?: string) => Promise<CompanyTrainingRequest>;
  submitCompanyTrainingRequest: (id: string, expectedVersion: number) => Promise<CompanyTrainingRequest>;
  adminCompanyTrainingRequests: () => Promise<CompanyTrainingRequest[]>;
  reviewCompanyTrainingRequest: (id: string, input: { action: "APPROVE" | "REJECT"; adminNote: string; courseId?: string | null; expectedVersion: number }) => Promise<CompanyTrainingRequest>;
  trainingCertificates: () => Promise<TrainingCertificate[]>;
  /** 業者本單位訓練證書（驗證歷程用）。 */
  myTrainingCertificates: () => Promise<TrainingCertificate[]>;
  registerTrainingCertificate: (input: { enrollmentId: string; certificateNo: string; issuedOnDate: string; validUntilDate: string }) => Promise<TrainingCertificate>;
  certificateTemplates: () => Promise<Array<{
    key: string;
    titleZh: string;
    titleEn: string;
    categoryCode: string;
    matchNote: string;
    body: string;
    logoUrl: string | null;
    logoFileId: string | null;
    signatureUrl: string | null;
    signatureFileId: string | null;
    version: number;
    updatedAt: string;
  }>>;
  saveCertificateTemplate: (key: string, input: { body: string; titleZh?: string; titleEn?: string; expectedVersion: number }) => Promise<{
    key: string;
    titleZh: string;
    titleEn: string;
    categoryCode: string;
    matchNote: string;
    body: string;
    logoUrl: string | null;
    logoFileId: string | null;
    signatureUrl: string | null;
    signatureFileId: string | null;
    version: number;
    updatedAt: string;
  }>;
  uploadCertificateLogo: (key: string, file: File) => Promise<{
    key: string;
    titleZh: string;
    titleEn: string;
    categoryCode: string;
    matchNote: string;
    body: string;
    logoUrl: string | null;
    logoFileId: string | null;
    signatureUrl: string | null;
    signatureFileId: string | null;
    version: number;
    updatedAt: string;
  }>;
  uploadCertificateSignature: (key: string, file: File) => Promise<Awaited<ReturnType<Services["uploadCertificateLogo"]>>>;
  certifications: () => Promise<Certification[]>;
  saveCertification: (applicationId: string, input: { certificateNo: string; issuedOnDate: string; startsOnDate?: string; validUntilDate?: string; templateKey?: string }) => Promise<Certification>;
  contractTermMismatches: () => Promise<Array<{
    organizationName: string;
    applicationNo: string;
    applicationId: string;
    contractId: string;
    contractNo: string;
    contractStartsOn: string | null;
    contractExpiresOn: string | null;
    certificateNo: string;
    certificateStartsOn: string | null;
    certificateExpiresOn: string;
    startDiffDays: number | null;
    endDiffDays: number | null;
  }>>;
  certificationDocument: (applicationId: string) => Promise<{ blob: Blob; name: string }>;
  applicationDocument: (applicationId: string, kind?: "application" | "site-review") => Promise<{ blob: Blob; name: string }>;
  users: (q?: string) => Promise<Array<{ id: string; email: string; displayName: string; role: string; organizationName: string | null; isActive: boolean }>>;
  createUser: (input: { email: string; displayName: string; password: string; role?: "CASE_OFFICER" | "ADMIN"; features: string[] }) => Promise<void>;
  updateUser: (id: string, input: { isActive?: boolean; role?: "CASE_OFFICER" | "ADMIN" }) => Promise<void>;
  organizations: (q?: string) => Promise<Organization[]>;
  organizationProfile: (lookup: OrganizationLookup) => Promise<OrganizationProfile>;
  paymentDesk: () => Promise<PaymentDesk>;
  createPlan: (input: ServicePlanWrite) => Promise<ServicePlanItem>;
  updatePlan: (id: string, input: ServicePlanUpdate) => Promise<ServicePlanItem>;
  deletePlan: (id: string) => Promise<{ id: string }>;
  listWizardCategories: () => Promise<import("@mf/contracts").PlanWizardCategoryItem[]>;
  createWizardCategory: (input: import("@mf/contracts").PlanWizardCategoryWrite) => Promise<import("@mf/contracts").PlanWizardCategoryItem>;
  updateWizardCategory: (id: string, input: import("@mf/contracts").PlanWizardCategoryUpdate) => Promise<import("@mf/contracts").PlanWizardCategoryItem>;
  deleteWizardCategory: (id: string) => Promise<{ id: string }>;
  uploadPlanImage: (planId: string, file: File, caption?: string) => Promise<ServicePlanItem>;
  removePlanImage: (planId: string, imageId: string) => Promise<ServicePlanItem>;
  selectPlan: (input: { planId: string; staff: import("@mf/contracts").CategoryStaffProfile; verificationChecks?: Record<string, boolean> }) => Promise<PaymentItem>;
  selectPlans: (input: { planIds: string[]; staffByPlanId: Record<string, import("@mf/contracts").CategoryStaffProfile>; verificationChecks?: Record<string, boolean> }) => Promise<PaymentItem[]>;
  selectPlanWizard: (input: import("@mf/contracts").SelectPlanWizardInput) => Promise<PaymentItem>;
  confirmReconciliation: (input: { paymentId: string; note?: string }) => Promise<PaymentItem>;
  saveAccountingContractDraft: (input: { paymentId: string; bodySnapshot: string; expectedVersion?: number }) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null }>;
  confirmAccountingContract: (input: { paymentId: string; bodySnapshot?: string; expectedVersion?: number }) => Promise<PaymentItem>;
  sendAccountingNotice: (input: { paymentId: string; body: string; subject?: string }) => Promise<PaymentItem>;
  reviewPayment: (input: PaymentReview) => Promise<PaymentItem>;
  extendPaymentDue: (input: { paymentId: string; expectedStatus: "PENDING" | "RECEIPT_RETURNED"; dueOn: string; note?: string }) => Promise<PaymentItem>;
  uploadPaymentReceipt: (paymentId: string, file: File) => Promise<PaymentItem>;
  paymentReceipt: (paymentId: string) => Promise<{ blob: Blob; name: string }>;
  markPaidPending: (paymentId: string) => Promise<PaymentItem>;
  recordPayment: (input: PaymentRecordWrite) => Promise<PaymentItem>;
  myPayments: () => Promise<MyPayments>;
  startCheckout: (paymentId: string) => Promise<EcpayCheckout>;
  importTemplate: (type: "ORGANIZATIONS" | "APPLICATION_DRAFTS") => Promise<string>;
  importPreview: (type: "ORGANIZATIONS" | "APPLICATION_DRAFTS", csv: string) => Promise<ImportPreview>;
  importCommit: (id: string, requestId: string) => Promise<{ committed?: number }>;
  exportApplications: () => Promise<string>;
  savedReports: () => Promise<SavedReport[]>;
  saveReport: (input: SavedReportWrite, id?: string) => Promise<SavedReport>;
  previewReport: (input: Pick<SavedReportWrite, "selections">) => Promise<ReportPreview>;
  deleteReport: (id: string) => Promise<void>;
  exportReport: (id: string) => Promise<string>;
  exportEnrollments: (courseId: string) => Promise<string>;
  audit: (query?: { page?: number; category?: string }) => Promise<{ items: AuditLog[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }>;
  publicSite: () => Promise<PublicSite>;
  adminSite: () => Promise<AdminSiteSlot[]>;
  saveSite: (slot: ContentSlot, input: SiteSlotInput) => Promise<AdminSiteSlot>;
  uploadSiteImage: (slot: ContentSlot, file: File) => Promise<AdminSiteSlot>;
  uploadEntryImage: (id: string, file: File) => Promise<AdminEditorialEntry>;
  uploadCourseImage: (id: string, file: File) => Promise<Course>;
  uploadCourseVideo: (id: string, file: File, durationSeconds: number) => Promise<Course>;
  recordWatch: (id: string, input: { expectedVersion: number; watchedSeconds: number }) => Promise<LearningRecord>;
  courseVideo: (id: string) => Promise<{ blob: Blob; name: string }>;
  adminEntries: () => Promise<AdminEditorialEntry[]>;
  createEntry: (input: EditorialWrite) => Promise<AdminEditorialEntry>;
  updateEntry: (id: string, input: EditorialUpdate) => Promise<AdminEditorialEntry>;
  deleteEntry: (id: string) => Promise<void>;
  publicSitePages: () => Promise<PublicSitePage[]>;
  adminSitePages: () => Promise<SitePageItem[]>;
  createSitePage: (input: SitePageCreate) => Promise<SitePageItem>;
  updateSitePage: (id: string, input: SitePageUpdate) => Promise<SitePageItem>;
  publishSitePage: (id: string, expectedVersion: number) => Promise<SitePageItem>;
  unpublishSitePage: (id: string, expectedVersion: number) => Promise<SitePageItem>;
  deleteSitePage: (id: string, expectedVersion: number) => Promise<void>;
  reorderSitePages: (input: SitePageReorder) => Promise<SitePageItem[]>;
  uploadSitePageImage: (file: File) => Promise<{ url: string }>;
  myContracts: () => Promise<ContractItem[]>;
  contract: (id: string) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null; sealReturns?: ContractSealReturnItem[] }>;
  uploadSignedContract: (id: string, input: { expectedVersion: number; expectedContentRevision: number; pdf: Blob }) => Promise<ContractItem & { body: string }>;
  contractDocument: (id: string) => Promise<{ blob: Blob; name: string }>;
  contractSealReturnDocument: (contractId: string, returnId: string) => Promise<{ blob: Blob; name: string }>;
  recordRenewal: (id: string, input: { decision: "RENEWED" | "NOT_RENEWED"; expectedVersion: number }) => Promise<ContractItem & { body: string; renewalApplicationNo: string | null; renewalApplicationId: string | null; renewalNote: string | null }>;
  myRenewals: () => Promise<import("@mf/contracts").RenewalCaseItem[]>;
  renewalCase: (id: string) => Promise<import("@mf/contracts").RenewalCaseItem>;
  decideRenewalIntent: (id: string, input: import("@mf/contracts").DecideRenewalIntentInput) => Promise<import("@mf/contracts").RenewalCaseItem>;
  saveRenewalSurvey: (id: string, input: import("@mf/contracts").SaveRenewalSurveyInput) => Promise<import("@mf/contracts").RenewalCaseItem>;
  adminRenewalCase: (id: string) => Promise<import("@mf/contracts").RenewalCaseItem>;
  adminRenewals: () => Promise<import("@mf/contracts").RenewalCaseItem[]>;
  surveyQuestions: () => Promise<import("@mf/contracts").SurveyQuestionItem[]>;
  createSurveyQuestion: (input: import("@mf/contracts").SurveyQuestionWrite) => Promise<import("@mf/contracts").SurveyQuestionItem>;
  updateSurveyQuestion: (id: string, input: import("@mf/contracts").SurveyQuestionWrite) => Promise<import("@mf/contracts").SurveyQuestionItem>;
  deleteSurveyQuestion: (id: string) => Promise<void>;
  surveyDefinition: () => Promise<import("@mf/contracts").SurveyDefinitionItem>;
  saveSurveyDefinition: (input: import("@mf/contracts").SurveyDefinitionWrite) => Promise<import("@mf/contracts").SurveyDefinitionItem>;
  renewalSurveyDefinition: () => Promise<import("@mf/contracts").SurveyDefinitionItem>;
  surveyResponses: () => Promise<import("@mf/contracts").RenewalSurveyResponseItem[]>;
  previewSurveyData: (columns: string[]) => Promise<{ columns: Array<{ key: string; label: string }>; rows: Array<Record<string, string>> }>;
  exportSurveyData: (columns: string[]) => Promise<string>;
  contractTemplates: () => Promise<ContractTemplateItem[]>;
  createContractTemplate: (input: { title: string; body: string; code: "HALAL_SERVICE_V1" | "HALAL_PRODUCT_CONTRACT_V1" | "HALAL_TRAVEL_CONTRACT_V1" }) => Promise<ContractTemplateItem>;
  createContractTemplateVersion: (id: string, input: { title: string; body: string }) => Promise<ContractTemplateItem>;
  activateContractTemplate: (id: string) => Promise<ContractTemplateItem>;
  saveContractTemplate: (id: string, input: { title: string; body: string; expectedVersion: number }) => Promise<ContractTemplateItem>;
  adminContracts: () => Promise<ContractItem[]>;
  operationSetting: () => Promise<OperationSetting>;
  saveOperationSetting: (input: OperationSettingWrite) => Promise<OperationSetting>;
  caseInfoCopy: () => Promise<{ version: number; copies: import("@mf/contracts").CaseInfoCopyMap }>;
  adminCaseInfoCopy: () => Promise<{
    version: number;
    copies: import("@mf/contracts").CaseInfoCopyMap;
    overrides: Partial<import("@mf/contracts").CaseInfoCopyMap>;
    slots: Array<{
      key: import("@mf/contracts").CaseInfoCopyKey;
      page: import("@mf/contracts").CaseInfoCopyPage;
      label: string;
      scenario: string;
      defaultText: string;
      requiredVars: string[];
      maxLength: number;
    }>;
  }>;
  saveCaseInfoCopy: (input: { key: string; text: string; expectedVersion: number }) => Promise<Awaited<ReturnType<Services["adminCaseInfoCopy"]>>>;
  systemConnection: () => Promise<SystemConnection>;
  saveSystemConnection: (input: SystemConnectionWrite) => Promise<SystemConnection>;
  issuableOrganizations: () => Promise<Array<{
    id: string;
    organizationName: string;
    taxId: string | null;
    address: string | null;
    contactName: string | null;
    pendingApplications: Array<{
      id: string;
      applicationNo: string;
      categoryCode: string;
      categoryName: string;
      siteName: string | null;
      status: string;
      label: string;
      formData: Record<string, unknown>;
    }>;
  }>>;
  issueContract: (input: {
    organizationId: string;
    templateId: string;
    applicationId?: string | null;
    paymentId?: string | null;
    reconcileNote?: string;
    siteName: string;
    feeAmount: string;
    checkHalalKitchen?: boolean;
    checkHalalRestaurant?: boolean;
    checkMuslimFriendlyRestaurant?: boolean;
    checkMealBreakfast?: boolean;
    checkMealLunch?: boolean;
    checkMealDinner?: boolean;
    checkMealDrink?: boolean;
    checkMealSnack?: boolean;
    checkFullHalalKitchen?: boolean;
    checkPartialKitchen?: boolean;
    checkRestaurantRestroom?: boolean;
    lodgingWithBreakfast?: boolean;
    lodgingWithoutBreakfast?: boolean;
    itemBreakfast?: boolean;
    itemGuestRoom?: boolean;
    checkExperience?: boolean;
    checkExperienceWithFood?: boolean;
    checkExperienceWithoutFood?: boolean;
    checkEnvironment?: boolean;
    checkShop?: boolean;
    productFood?: boolean;
    productNonFood?: boolean;
    productCount1?: boolean;
    productCount2?: boolean;
    productCount3?: boolean;
    productCount4?: boolean;
    productCount5?: boolean;
    productCount6?: boolean;
    productCount7?: boolean;
    productNameZh1?: string;
    productNameEn1?: string;
    productNameZh2?: string;
    productNameEn2?: string;
    productNameZh3?: string;
    productNameEn3?: string;
    productNameZh4?: string;
    productNameEn4?: string;
    productNameZh5?: string;
    productNameEn5?: string;
    productNameZh6?: string;
    productNameEn6?: string;
    productNameZh7?: string;
    productNameEn7?: string;
    partyBName?: string;
    partyBAddress?: string;
    partyBOwner?: string;
    partyBTaxId?: string;
    signYear?: string;
    signMonth?: string;
    signDay?: string;
    bodySnapshot?: string;
  }) => Promise<ContractItem>;
  reviseContract: (id: string, input: {
    templateId: string;
    expectedVersion: number;
    siteName: string;
    feeAmount: string;
    checkHalalKitchen?: boolean;
    checkHalalRestaurant?: boolean;
    checkMuslimFriendlyRestaurant?: boolean;
    checkMealBreakfast?: boolean;
    checkMealLunch?: boolean;
    checkMealDinner?: boolean;
    checkMealDrink?: boolean;
    checkMealSnack?: boolean;
    checkFullHalalKitchen?: boolean;
    checkPartialKitchen?: boolean;
    checkRestaurantRestroom?: boolean;
    lodgingWithBreakfast?: boolean;
    lodgingWithoutBreakfast?: boolean;
    itemBreakfast?: boolean;
    itemGuestRoom?: boolean;
    checkExperience?: boolean;
    checkExperienceWithFood?: boolean;
    checkExperienceWithoutFood?: boolean;
    checkEnvironment?: boolean;
    checkShop?: boolean;
    productFood?: boolean;
    productNonFood?: boolean;
    productCount1?: boolean;
    productCount2?: boolean;
    productCount3?: boolean;
    productCount4?: boolean;
    productCount5?: boolean;
    productCount6?: boolean;
    productCount7?: boolean;
    productNameZh1?: string;
    productNameEn1?: string;
    productNameZh2?: string;
    productNameEn2?: string;
    productNameZh3?: string;
    productNameEn3?: string;
    productNameZh4?: string;
    productNameEn4?: string;
    productNameZh5?: string;
    productNameEn5?: string;
    productNameZh6?: string;
    productNameEn6?: string;
    productNameZh7?: string;
    productNameEn7?: string;
    partyBName?: string;
    partyBAddress?: string;
    partyBOwner?: string;
    partyBTaxId?: string;
    bodySnapshot?: string;
    issuedOn?: string;
    startsOn?: string;
    expiresOn?: string;
  }) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null }>;
  issuePreparedContract: (id: string, input: { expectedVersion: number; issuedOn: string; startsOn: string; expiresOn: string }) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null }>;
  recallContract: (id: string, input: { expectedVersion: number }) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null }>;
  confirmContractSeal: (id: string, input: { expectedVersion: number }) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null }>;
  returnContractSeal: (id: string, input: { expectedVersion: number; reasonCode: string; reasonNote?: string }) => Promise<ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null; sealReturns?: ContractSealReturnItem[] }>;
  contractSeals: () => Promise<{
    companySealUrl: string | null;
    personSealUrl: string | null;
    hasCompanySeal: boolean;
    hasPersonSeal: boolean;
    companySealX: number;
    companySealY: number;
    personSealX: number;
    personSealY: number;
    updatedAt: string;
  }>;
  uploadContractSeal: (kind: "company" | "person", file: File) => Promise<{
    companySealUrl: string | null;
    personSealUrl: string | null;
    hasCompanySeal: boolean;
    hasPersonSeal: boolean;
    companySealX: number;
    companySealY: number;
    personSealX: number;
    personSealY: number;
    updatedAt: string;
  }>;
  updateSealPositions: (input: {
    companySealX: number;
    companySealY: number;
    personSealX: number;
    personSealY: number;
  }) => Promise<{
    companySealUrl: string | null;
    personSealUrl: string | null;
    hasCompanySeal: boolean;
    hasPersonSeal: boolean;
    companySealX: number;
    companySealY: number;
    personSealX: number;
    personSealY: number;
    updatedAt: string;
  }>;
  accessSettings: () => Promise<AccessSettings>;
  updateFeature: (input: { userId: string; featureKey: string; enabled: boolean }) => Promise<void>;
  updateIntegration: (input: { key: string; provider: string; enabled: boolean; note: string }) => Promise<void>;
  resetDemo?: () => Promise<void>;
  demoAccounts?: () => Array<{ email: string; label: string }>;
  switchDemoUser?: (email: string) => Promise<PublicUser>;
};
