export {
  ApplicationAction,
  ApplicationStatus,
  AttendanceStatus,
  ConfigurationStatus,
  CourseStatus,
  CourseDelivery,
  TrainingTrack,
  EnrollmentStatus,
  CompanyTrainingRequestStatus,
  ContentSlot,
  EditorialKind,
  ContractStatus,
  ImportBatchStatus,
  ImportBatchType,
  NotificationJobStatus,
  NotificationType,
  PlanKind,
  QuizMailPurpose,
  SitePageKind,
  UserRole,
  RenewalIntentStatus,
  RenewalSurveyStatus,
} from "@mf/db/enums";

export * from "./domain/status-labels";
export * from "./domain/permissions";
export * from "./domain/application-workflow";
export * from "./domain/application-mail";
export * from "./schemas/mail";
export * from "./domain/file-policy";
export * from "./domain/category-definition";
export * from "./domain/application-validation";
export * from "./domain/field-reviews";
export * from "./domain/signature-ink";
export * from "./domain/site-review-schedule";
export * from "./domain/training";
export * from "./domain/basic-training";
export * from "./domain/certification";
export * from "./domain/csv";
export * from "./domain/hash";
export * from "./domain/platform-defaults";
export * from "./domain/verification-categories";
export * from "./domain/plan-selection-wizard";
export * from "./domain/exam-roster";
export * from "./domain/hour-proof";
export * from "./domain/quiz-proof";
export * from "./domain/quiz-mail-copy";
export * from "./domain/application-category-cards";
export * from "./domain/renewal-journey";
export * from "./domain/surveys";
export * from "./domain/contract-fields";
export * from "./domain/contract-seed";
export * from "./domain/case-contract-fill";
export * from "./domain/contract-applications";
export * from "./domain/seal-layout";
export * from "./domain/certificate-templates";
export * from "./domain/product-annex";
export * from "./domain/rich-text";
export * from "./domain/official-contract";
export * from "./domain/report-fields";
export * from "./domain/image-info";
export * from "./domain/signed-pdf";
export * from "./domain/audit";
export * from "./domain/payments";
export * from "./domain/second-review-checklists";
export * from "./domain/site-review-collab";
export * from "./domain/certificate-eligibility";
export * from "./domain/portal-progress";
export * from "./domain/case-info-copy";
export * from "./domain/learning-report-gaps";
export * from "./domain/product-contract-names";
export * from "./domain/product-pricing";
export * from "./domain/meaningful-name";
export * from "./domain/contract-content-issue";
export * from "./domain/case-workflow";
export * from "./domain/dual-line";
export * from "./domain/ecpay";
export * from "./schemas/common";
export * from "./schemas/auth";
export * from "./schemas/organization";
export * from "./schemas/application";
export * from "./schemas/training";
export * from "./schemas/basic-training";
export * from "./schemas/admin";
export * from "./schemas/platform";
export * from "./schemas/report";
export * from "./schemas/payments";
export * from "./schemas/site-pages";

export * from "./registry/field-metadata";
export * from "./fixtures/categories";
export * from "./fixtures/service-plans";
export {
  DEMO_PASSWORD,
  DEMO_SOURCE_SYSTEM,
  isDemoAcceptanceEmail,
  TINY_PNG_BASE64,
  demoUuid,
  buildDemoDataset,
} from "./fixtures/demo-dataset";
export type {
  DemoDataset,
  DemoApplication,
  DemoUser,
  DemoOrganization,
} from "./fixtures/demo-dataset";

export const APP_NAME = "穆斯林友善驗證數位化系統";
export const DEMO_CONTACT_EMAIL = "contact@example.test";
