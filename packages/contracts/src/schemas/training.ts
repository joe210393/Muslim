import { z } from "zod";
import { planWizardCardIdSchema } from "../domain/plan-selection-wizard";
import { isCourseSessionUrl, TRAINING_MAX_OFFLINE_COMPLETION_NOMINEES, TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY } from "../domain/training";
import { attendanceStatusSchema, courseDeliverySchema, courseStatusSchema, enrollmentStatusSchema, trainingTrackSchema } from "./common";
import { completionLabels } from "../domain/status-labels";

/** 課程連結欄（歷史欄名 youtubeUrl）：可空，或 YouTube／會議等 http(s) 網址。 */
const courseSessionUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .default("")
  .refine((value) => value === "" || isCourseSessionUrl(value), "請貼 YouTube 或會議連結（http／https）");

export const courseSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  delivery: courseDeliverySchema,
  track: trainingTrackSchema,
  wizardCardId: z.string().nullable(),
  youtubeUrl: z.string(),
  imageUrl: z.string().nullable(),
  hasVideo: z.boolean(),
  videoDurationSeconds: z.number().int(),
  location: z.string(),
  /** 線上隨到隨學：不限固定上課時段。 */
  selfPaced: z.boolean(),
  /** true＝須登入才可報名；false＝訪客可一次報一人。分享頁皆可看課訊。 */
  requireLoginToEnroll: z.boolean(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  registrationOpensAt: z.string().datetime(),
  registrationClosesAt: z.string().datetime(),
  capacity: z.number().int(),
  /** 已佔名額（線上＝廠商報名數；實體＝學員人數），供剩餘名額計算。 */
  confirmedCount: z.number().int(),
  /** 已確認報名的廠商（報名筆數）。 */
  enrollmentCount: z.number().int().nonnegative(),
  /** 已送出的學員人數（業者名單）。 */
  nomineeCount: z.number().int().nonnegative(),
  /** 公開分享連結報名人數。 */
  publicRegistrationCount: z.number().int().nonnegative(),
  remainingSeats: z.number().int(),
  durationMinutes: z.number().int(),
  requiredAttendanceMinutes: z.number().int(),
  status: courseStatusSchema,
  version: z.number().int(),
  isDemo: z.boolean(),
  hasMaterial: z.boolean(),
  materialName: z.string().nullable(),
});

export const courseWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4000).default(""),
  delivery: courseDeliverySchema.default("OFFLINE"),
  track: trainingTrackSchema.default("BASIC"),
  wizardCardId: planWizardCardIdSchema.optional().default("general"),
  youtubeUrl: courseSessionUrlSchema,
  location: z.string().trim().max(200).default(""),
  /** 僅線上有效；true＝隨到隨學、不綁上課時段。 */
  selfPaced: z.boolean().default(false),
  /** 預設 false＝訪客可報名（一次一人）；true＝須登入業者帳號。 */
  requireLoginToEnroll: z.boolean().default(false),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  registrationOpensAt: z.string().datetime(),
  registrationClosesAt: z.string().datetime(),
  /** 線上可填 0＝不限報名名額；實體須 ≥1。 */
  capacity: z.number().int().nonnegative(),
  durationMinutes: z.number().int().positive(),
  requiredAttendanceMinutes: z.number().int().nonnegative(),
  status: courseStatusSchema,
  expectedVersion: z.number().int().optional(),
});

export const enrollmentSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  userId: z.string().uuid(),
  userName: z.string(),
  userEmail: z.string().email(),
  organizationName: z.string().nullable(),
  status: enrollmentStatusSchema,
  attendanceStatus: attendanceStatusSchema,
  attendedMinutes: z.number().int(),
  watchedSeconds: z.number().int(),
  requiredAttendanceMinutesSnapshot: z.number().int(),
  delivery: courseDeliverySchema,
  videoDurationSeconds: z.number().int(),
  passSeconds: z.number().int(),
  durationMinutes: z.number().int(),
  canCancel: z.boolean(),
  withdrawLabel: z.string(),
  completion: z.enum(Object.keys(completionLabels) as [keyof typeof completionLabels, ...(keyof typeof completionLabels)[]]),
  version: z.number().int(),
  enrolledAt: z.string().datetime(),
  cancelledAt: z.string().datetime().nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  location: z.string(),
  quizReady: z.boolean(),
  quizBlockedReason: z.string(),
  quizPassed: z.boolean(),
  recognizedMinutes: z.number().int(),
  quizPassedAt: z.string().datetime().nullable(),
  hasMaterial: z.boolean(),
  materialName: z.string().nullable(),
  /** 已送出的學員人數；0 表示報名後尚未送學員名單。 */
  rosterCount: z.number().int().nonnegative().default(0),
});

export const watchProgressSchema = z.object({
  expectedVersion: z.number().int(),
  watchedSeconds: z.number().int().nonnegative(),
});

/** 寄 Email 測驗時的抽題數（1–100；可與門檻預設相同，例如 50）。 */
export const courseQuizInviteDrawCountSchema = z.number().int().min(1).max(100);

export const courseQuizInviteSendSchema = z.object({
  drawCount: courseQuizInviteDrawCountSchema,
  passCount: z.number().int().min(1).max(100).optional(),
});

export const courseQuizInviteRedeemSchema = z.object({
  token: z.string().min(20).max(200),
});

export const examRosterWriteSchema = z.object({
  examRoster: z.array(z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(100),
    contact: z.string().trim().max(80).optional().default(""),
    email: z.string().trim().email().max(320),
    roleKey: z.enum(["supervisor", "liaison", "kitchenManager", "chef", "roomManager", "extra"]).optional(),
    required: z.boolean().optional(),
  })).min(1).max(5),
});

export const examExtraInviteeSchema = z.object({
  name: z.string().trim().min(1, "請填寫加邀人員姓名").max(100),
  contact: z.string().trim().max(80).optional().default(""),
  email: z.string().trim().email("加邀人員 Email 格式不正確").max(320),
});

export const quizMailInviteSendSchema = z.object({
  emails: z.array(z.string().trim().email().max(320)).max(100).optional().default([]),
  /** 案件剩餘名額內由業者加邀；不得取代必考人員。 */
  extraInvitees: z.array(examExtraInviteeSchema).max(5).optional().default([]),
  /** 管理端通識測驗可自訂；業者驗證考試由後端改用 TrainingPolicy，可省略。 */
  drawCount: courseQuizInviteDrawCountSchema.optional(),
  passCount: z.number().int().min(1).max(100).optional(),
  track: trainingTrackSchema.default("BASIC"),
  /** 管理端通識／驗證類別；業者線上驗證考試由後端依已核帳方案決定，可省略。舊客戶端若自帶類別，後端仍會核對方案。 */
  wizardCardId: planWizardCardIdSchema.optional(),
  /** 驗證考試綁定的方案付款。同單位多案時必填。 */
  paymentId: z.string().uuid().optional(),
  /** 驗證考試綁定的申請。可與 paymentId 並用。 */
  applicationId: z.string().uuid().optional(),
});

export const quizMailRetakeSendSchema = z.object({
  paymentId: z.string().uuid(),
  applicationId: z.string().uuid().optional(),
  track: trainingTrackSchema.default("BASIC"),
  rosterMemberIds: z.array(z.string().min(1).max(80)).max(5).optional().default([]),
  /** 舊案沒有人員識別時，用邀請 id 指定未通過者。 */
  inviteIds: z.array(z.string().uuid()).max(5).optional().default([]),
});

/** 業者逐人複製本案正式測驗連結。後端依付款與人員識別核對，不接受只靠 Email。 */
export const quizMailCopyLinkSchema = z.object({
  paymentId: z.string().uuid(),
  applicationId: z.string().uuid().optional(),
  track: trainingTrackSchema.default("BASIC"),
  rosterMemberId: z.string().min(1).max(80).optional(),
  inviteId: z.string().uuid().optional(),
  /** 舊案名單沒有人員識別時，僅在本案名單內唯一對上該人。 */
  rosterEmail: z.string().trim().email().max(320).optional(),
}).refine((value) => Boolean(value.rosterMemberId || value.inviteId || value.rosterEmail), "請指定本案應考人員");

export const courseRosterQuizInviteSchema = z.object({
  emails: z.array(z.string().trim().email().max(320)).max(200).optional().default([]),
  resend: z.boolean().optional().default(false),
});

export const courseAttendanceCorrectSchema = z.object({
  reason: z.string().trim().min(2, "請填寫更正原因").max(200),
});

export const courseCompletionNomineeSchema = z.object({
  id: z.string().uuid(),
  enrollmentId: z.string().uuid(),
  courseId: z.string().uuid(),
  nameZh: z.string(),
  nameEn: z.string(),
  organizationUnit: z.string(),
  jobTitle: z.string(),
  phone: z.string(),
  email: z.string().email(),
  attended: z.boolean().default(false),
  attendedAt: z.string().datetime().nullable().optional(),
  recognizedMinutes: z.number().int().nonnegative().default(0),
  certificateNo: z.string().nullable(),
  certificateIssuedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const courseRosterPersonWriteSchema = z.object({
  /** 既有學員識別。同信箱不同人必須分開，不可只靠 Email。 */
  id: z.string().uuid().optional(),
  nameZh: z.string().trim().min(1, "請填姓名").max(100),
  organizationUnit: z.string().trim().min(1, "請填單位").max(200),
  jobTitle: z.string().trim().min(1, "請填職稱").max(100),
  phone: z.string().trim().min(1, "請填電話").max(40),
  email: z.string().trim().email("請填正確 Email").max(320),
  /** 選填；空白時後端以姓名帶入證書英文欄。 */
  nameEn: z.string().trim().max(100).optional().default(""),
});

export const hourProofListItemSchema = z.object({
  id: z.string().uuid(),
  nameZh: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  originalName: z.string(),
});

export const quizProofListItemSchema = z.object({
  id: z.string().uuid(),
  nameZh: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  originalName: z.string(),
});

export const completionRosterPrefillSchema = z.object({
  members: z.array(z.object({
    nameZh: z.string(),
    organizationUnit: z.string(),
    jobTitle: z.string(),
    phone: z.string(),
    email: z.string(),
  })),
  sourceApplicationId: z.string().uuid().nullable(),
  reason: z.enum(["matched", "manual", "ambiguous"]),
});

export const courseCompletionNomineesWriteSchema = z.object({
  /** 實際上限依課程型式：線上 5、實體 200；API 再驗。 */
  nominees: z.array(courseRosterPersonWriteSchema).min(1).max(TRAINING_MAX_OFFLINE_COMPLETION_NOMINEES),
});

/** 管理端單一課程學員統計列（含業者名單與公開分享報名）。 */
export const courseRosterStatsRowSchema = z.object({
  serial: z.number().int().positive(),
  id: z.string().uuid(),
  /** VENDOR＝業者送出學員；PUBLIC＝公開連結報名。 */
  source: z.enum(["VENDOR", "PUBLIC"]).default("VENDOR"),
  /** 報名廠商（業者組織）；公開報名為 null。 */
  organizationId: z.string().uuid().nullable(),
  organizationName: z.string(),
  nameZh: z.string(),
  organizationUnit: z.string(),
  jobTitle: z.string(),
  delivery: courseDeliverySchema,
  /** 答對題數；未交卷為 null。畫面顯示為 score/scoreTotal。 */
  score: z.number().int().nullable(),
  /** 抽題數；未交卷為 null。 */
  scoreTotal: z.number().int().nullable(),
  phone: z.string(),
  email: z.string().email(),
  enrollmentId: z.string().uuid().nullable(),
  certificateNo: z.string().nullable(),
  attended: z.boolean(),
  attendedAt: z.string().datetime().nullable(),
  recognizedMinutes: z.number().int().nonnegative(),
});

/** 公開分享頁訪客報名。 */
export const coursePublicRegistrationWriteSchema = courseRosterPersonWriteSchema;
export const coursePublicRegistrationSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  nameZh: z.string(),
  organizationUnit: z.string(),
  jobTitle: z.string(),
  phone: z.string(),
  email: z.string().email(),
  attended: z.boolean(),
  attendedAt: z.string().datetime().nullable(),
  recognizedMinutes: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export type CoursePublicRegistration = z.infer<typeof coursePublicRegistrationSchema>;

export type CourseRosterStatsRow = z.infer<typeof courseRosterStatsRowSchema>;
export type CourseRosterPersonWrite = z.infer<typeof courseRosterPersonWriteSchema>;

/** 管理端跨課程學員列表列（線上／線下報名學員）。 */
export const courseStudentListRowSchema = courseRosterStatsRowSchema.extend({
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  track: trainingTrackSchema,
});

export type CourseStudentListRow = z.infer<typeof courseStudentListRowSchema>;

export const quizMailAssembledSchema = z.object({
  assembled: z.boolean(),
});

export const quizMailEnterSchema = z.object({
  email: z.string().trim().email().max(320),
});

export const quizMailStartSchema = z.object({
  email: z.string().trim().email().max(320),
  nameZh: z.string().trim().min(1, "請填中文姓名").max(100),
  nameEn: z.string().trim().min(1, "請填英文姓名").max(100),
});

export const quizMailSubmitSchema = z.object({
  email: z.string().trim().email().max(320),
  answers: z.array(z.object({
    questionId: z.string().uuid(),
    selectedIndex: z.number().int().min(0),
  })).min(1),
});

export const attendancePatchSchema = z.object({
  expectedVersion: z.number().int(),
  attendanceStatus: attendanceStatusSchema,
  attendedMinutes: z.number().int().nonnegative(),
});

export const learningRecordSchema = enrollmentSchema.extend({
  countsTowardTotal: z.boolean(),
  attendedHoursLabel: z.string(),
  trainingCertificateNo: z.string().nullable().optional(),
  trainingCertificateIssuedOn: z.string().nullable().optional(),
  trainingCertificateValidUntil: z.string().nullable().optional(),
});

export type Course = z.infer<typeof courseSchema>;
export type Enrollment = z.infer<typeof enrollmentSchema>;
export type LearningRecord = z.infer<typeof learningRecordSchema>;
/** 寫入時類別／隨到隨學／登入報名可省略；後端預設 general／false／false。 */
export type CourseWrite = Omit<z.infer<typeof courseWriteSchema>, "wizardCardId" | "selfPaced" | "requireLoginToEnroll"> & {
  wizardCardId?: string;
  selfPaced?: boolean;
  requireLoginToEnroll?: boolean;
};
export type CourseCompletionNominee = z.infer<typeof courseCompletionNomineeSchema>;

/** 授權資源（後台上傳、業者下載）。 */
export const authorizedResourceSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  fileName: z.string(),
  sortOrder: z.number().int(),
  isPublished: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export const authorizedResourceWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(500).default(""),
  sortOrder: z.number().int().nonnegative().optional().default(0),
  isPublished: z.boolean().optional().default(true),
});
export type AuthorizedResource = z.infer<typeof authorizedResourceSchema>;
export type AuthorizedResourceWrite = z.infer<typeof authorizedResourceWriteSchema>;
