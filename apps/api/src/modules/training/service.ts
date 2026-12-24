import {
  AttendanceStatus,
  COURSE_VIDEO_MAX_BYTES,
  CourseDelivery,
  CourseStatus,
  EnrollmentStatus,
  ErrorCodes,
  NotificationType,
  TrainingTrack,
  UserRole,
  acceptWatchProgress,
  basicQuizSubmitSchema,
  buildLearningRecord,
  canCancelEnrollment,
  canEnroll,
  canOccupyNomineeSeats,
  courseQuizInviteRedeemSchema,
  courseQuizInviteSendSchema,
  resolveInvitePassCount,
  courseQuizState,
  detectCourseVideo,
  detectFileSignature,
  drawRandomQuestions,
  extensionForMime,
  minutesToHourLabel,
  onlinePassSeconds,
  quizPassedByCount,
  repairUtf8Mojibake,
  safeDisplayName,
  scoreBasicQuiz,
  pageMeta,
  remainingSeats,
  sha256Hex,
  validateAttendance,
  validateCourseDraft,
  withdrawState,
  isCourseSessionEnded,
  offlineAttendanceGate,
  maxCompletionNomineesForDelivery,
  courseCompletionNomineesWriteSchema,
  coursePublicRegistrationWriteSchema,
  authorizedResourceWriteSchema,
  planWizardCardById,
  trainingTrackLabels,
  trainingCategoryLabel,
  completionRosterFromPlanStaff,
  hourProofCategoryOrder,
  nomineePersonKey,
  paymentApplicantSnapshotSchema,
  type CourseWrite,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import { randomBytes, randomUUID } from "node:crypto";
import { getEnv, publicSiteBaseUrl, repoRoot } from "../../config/env";
import { ApiError } from "../../lib/errors";
import { fieldFailure } from "../../lib/http";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { assertFeature, assertIntegration } from "../platform/access";
import { deliverNotification } from "../notifications/mailer";
import { renderTrainingProofPdf } from "./training-proof-pdf";
import { createCourseRosterQuizInvite } from "./quiz-mail";

function courseDto(course: {
  id: string;
  title: string;
  description: string;
  delivery: CourseDelivery;
  track: TrainingTrack;
  wizardCardId?: string | null;
  youtubeUrl: string;
  imageFileId: string | null;
  videoFileId: string | null;
  materialFileId: string | null;
  material?: { originalName: string } | null;
  videoDurationSeconds: number;
  location: string;
  selfPaced?: boolean;
  requireLoginToEnroll?: boolean;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  capacity: number;
  durationMinutes: number;
  requiredAttendanceMinutes: number;
  status: CourseStatus;
  version: number;
}, counts: { enrollmentCount: number; nomineeCount: number; publicRegistrationCount: number }) {
  // 線上有上限：以廠商報名佔位；實體：業者學員＋公開報名佔位。
  const confirmedCount = course.delivery === CourseDelivery.ONLINE
    ? counts.enrollmentCount
    : counts.nomineeCount + counts.publicRegistrationCount;
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    delivery: course.delivery,
    track: course.track,
    wizardCardId: course.wizardCardId ?? null,
    youtubeUrl: course.youtubeUrl,
    imageUrl: course.imageFileId ? `/api/v1/media/${course.imageFileId}` : null,
    hasVideo: Boolean(course.videoFileId) || Boolean(course.youtubeUrl?.trim()),
    hasMaterial: Boolean(course.materialFileId),
    materialName: course.material ? repairUtf8Mojibake(course.material.originalName) : null,
    videoDurationSeconds: course.videoDurationSeconds,
    location: course.location,
    selfPaced: course.delivery === CourseDelivery.ONLINE ? Boolean(course.selfPaced) : false,
    requireLoginToEnroll: Boolean(course.requireLoginToEnroll),
    startsAt: course.startsAt.toISOString(),
    endsAt: course.endsAt.toISOString(),
    registrationOpensAt: course.registrationOpensAt.toISOString(),
    registrationClosesAt: course.registrationClosesAt.toISOString(),
    capacity: course.capacity,
    confirmedCount,
    enrollmentCount: counts.enrollmentCount,
    nomineeCount: counts.nomineeCount,
    publicRegistrationCount: counts.publicRegistrationCount,
    remainingSeats: remainingSeats(course.capacity, confirmedCount),
    durationMinutes: course.durationMinutes,
    requiredAttendanceMinutes: course.requiredAttendanceMinutes,
    status: course.status,
    version: course.version,
    isDemo: course.title.includes("示範"),
  };
}

/** 廠商報名數、業者學員數、公開報名數。 */
async function courseSeatCounts(courseId: string, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  const [enrollmentCount, nomineeCount, publicRegistrationCount] = await Promise.all([
    tx.enrollment.count({ where: { courseId, status: EnrollmentStatus.CONFIRMED } }),
    tx.courseCompletionNominee.count({
      where: { courseId, enrollment: { status: EnrollmentStatus.CONFIRMED } },
    }),
    tx.coursePublicRegistration.count({ where: { courseId } }),
  ]);
  return { enrollmentCount, nomineeCount, publicRegistrationCount };
}

async function confirmedCount(courseId: string, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  const course = await tx.course.findUnique({ where: { id: courseId }, select: { delivery: true } });
  const counts = await courseSeatCounts(courseId, tx);
  return course?.delivery === CourseDelivery.ONLINE
    ? counts.enrollmentCount
    : counts.nomineeCount + counts.publicRegistrationCount;
}

export async function listCourses(scope: "public" | "manage") {
  const where: Prisma.CourseWhereInput = scope === "manage" ? {} : { status: { not: CourseStatus.DRAFT } };
  const courses = await prisma.course.findMany({ where, orderBy: { startsAt: "asc" }, include: { material: true } });
  const ids = courses.map((course) => course.id);
  const nomineeCounts = await prisma.courseCompletionNominee.groupBy({
    by: ["courseId"],
    where: {
      courseId: { in: ids },
      enrollment: { status: EnrollmentStatus.CONFIRMED },
    },
    _count: { _all: true },
  });
  const enrollmentCounts = await prisma.enrollment.groupBy({
    by: ["courseId"],
    where: { courseId: { in: ids }, status: EnrollmentStatus.CONFIRMED },
    _count: { _all: true },
  });
  const publicCounts = await prisma.coursePublicRegistration.groupBy({
    by: ["courseId"],
    where: { courseId: { in: ids } },
    _count: { _all: true },
  });
  const nomineeMap = new Map(nomineeCounts.map((item) => [item.courseId, item._count._all]));
  const enrollmentMap = new Map(enrollmentCounts.map((item) => [item.courseId, item._count._all]));
  const publicMap = new Map(publicCounts.map((item) => [item.courseId, item._count._all]));
  return courses.map((course) =>
    courseDto(course, {
      enrollmentCount: enrollmentMap.get(course.id) ?? 0,
      nomineeCount: nomineeMap.get(course.id) ?? 0,
      publicRegistrationCount: publicMap.get(course.id) ?? 0,
    }),
  );
}

export async function getCourse(actor: SessionActor | null, id: string) {
  const course = await prisma.course.findUnique({ where: { id }, include: { material: true } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const staff = actor && (actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER);
  if (!staff && course.status === CourseStatus.DRAFT) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  }
  return courseDto(course, await courseSeatCounts(id));
}

export async function saveCourse(actor: SessionActor, input: CourseWrite, id?: string) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  const current = id ? await prisma.course.findUnique({ where: { id } }) : null;
  if (id && !current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  if (current && input.expectedVersion !== undefined && current.version !== input.expectedVersion) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "課程已被更新，請重新載入");
  }
  const counts = current
    ? await courseSeatCounts(current.id)
    : { enrollmentCount: 0, nomineeCount: 0, publicRegistrationCount: 0 };
  const occupied = (current?.delivery ?? input.delivery) === CourseDelivery.ONLINE
    ? counts.enrollmentCount
    : counts.nomineeCount + counts.publicRegistrationCount;
  const issues = validateCourseDraft({
    ...input,
    selfPaced: input.delivery === CourseDelivery.ONLINE ? Boolean(input.selfPaced) : false,
    hasVideo: Boolean(current?.videoFileId) || Boolean(input.youtubeUrl?.trim()),
    location: input.delivery === CourseDelivery.ONLINE ? "" : input.location,
  }, occupied);
  if (current && current.delivery !== input.delivery) {
    const recorded = await prisma.enrollment.count({ where: { courseId: current.id, OR: [{ attendanceStatus: { not: AttendanceStatus.NOT_RECORDED } }, { watchedSeconds: { gt: 0 } }] } });
    if (recorded > 0) issues.push({ path: "delivery", message: "已有上課紀錄，不能改線上或線下" });
  }
  if (current) {
    const recorded = await prisma.enrollment.count({
      where: { courseId: current.id, attendanceStatus: { not: AttendanceStatus.NOT_RECORDED } },
    });
    if (recorded > 0 && input.requiredAttendanceMinutes !== current.requiredAttendanceMinutes) {
      issues.push({ path: "requiredAttendanceMinutes", message: "已有出席紀錄，初版不修改完課門檻，以免默默改變歷史結果" });
    }
  }
  if (issues.length) fieldFailure(issues);
  const data = {
    title: input.title,
    description: input.description,
    delivery: input.delivery,
    track: input.track,
    wizardCardId: input.wizardCardId ?? "general",
    youtubeUrl: input.youtubeUrl,
    location: input.delivery === CourseDelivery.ONLINE ? "" : input.location,
    selfPaced: input.delivery === CourseDelivery.ONLINE ? Boolean(input.selfPaced) : false,
    requireLoginToEnroll: Boolean(input.requireLoginToEnroll),
    startsAt: new Date(input.startsAt),
    endsAt: new Date(input.endsAt),
    registrationOpensAt: new Date(input.registrationOpensAt),
    registrationClosesAt: new Date(input.registrationClosesAt),
    capacity: input.capacity,
    durationMinutes: input.durationMinutes,
    requiredAttendanceMinutes: input.requiredAttendanceMinutes,
    status: input.status,
  };
  const saved = current
    ? await prisma.course.update({ where: { id: current.id }, data: { ...data, version: { increment: 1 } } })
    : await prisma.course.create({ data: { ...data, createdById: actor.id } });
  await prisma.auditLog.create({
    data: { actorId: actor.id, action: current ? "COURSE_UPDATE" : "COURSE_CREATE", entityType: "Course", entityId: saved.id, requestId: saved.id, safeChanges: { status: saved.status, capacity: saved.capacity } },
  });
  return courseDto(saved, counts);
}

export async function uploadCourseImage(actor: SessionActor, storage: StorageAdapter, id: string, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertIntegration("media");
  const current = await prisma.course.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const bytes = new Uint8Array(file.buffer);
  const mime = detectFileSignature(bytes);
  if (!mime || mime === "application/pdf" || mime !== file.mimetype) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "圖片只接受 JPEG 或 PNG");
  }
  const fileId = randomUUID();
  const storageKey = `courses/${id}/${fileId}.${extensionForMime(mime)}`;
  await storage.save(storageKey, bytes);
  try {
    await prisma.fileObject.create({
      data: {
        id: fileId,
        uploadedById: actor.id,
        storageKey,
        originalName: file.originalname.slice(0, 180) || "image",
        mimeType: mime,
        sizeBytes: bytes.byteLength,
        sha256: await sha256Hex(bytes),
      },
    });
    await prisma.course.update({ where: { id }, data: { imageFileId: fileId, version: { increment: 1 } } });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
  return courseDto((await prisma.course.findUnique({ where: { id }, include: { material: true } }))!, await courseSeatCounts(id));
}

export async function uploadCourseVideo(actor: SessionActor, storage: StorageAdapter, id: string, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }, durationSeconds: number) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertIntegration("media");
  const current = await prisma.course.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  if (current.delivery !== CourseDelivery.ONLINE) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只有線上課程可以上傳影片");
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "無法讀取影片長度");
  if (file.size > COURSE_VIDEO_MAX_BYTES) throw new ApiError(400, ErrorCodes.FILE_TOO_LARGE, "課程影片請小於 200 MB");
  const bytes = new Uint8Array(file.buffer);
  const mime = detectCourseVideo(bytes);
  if (!mime) throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "課程影片只接受 MP4 或 WebM");
  const fileId = randomUUID();
  const storageKey = `courses/${id}/${fileId}.${extensionForMime(mime)}`;
  await storage.save(storageKey, bytes);
  try {
    await prisma.fileObject.create({
      data: {
        id: fileId,
        uploadedById: actor.id,
        storageKey,
        originalName: file.originalname.slice(0, 180) || "video",
        mimeType: mime,
        sizeBytes: bytes.byteLength,
        sha256: await sha256Hex(bytes),
      },
    });
    await prisma.course.update({ where: { id }, data: { videoFileId: fileId, videoDurationSeconds: durationSeconds, version: { increment: 1 } } });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
  return courseDto((await prisma.course.findUnique({ where: { id }, include: { material: true } }))!, await courseSeatCounts(id));
}

export async function enroll(actor: SessionActor, courseId: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "請使用業者帳號報名");
  const { assertServiceUnlocked } = await import("../payments/service");
  await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能報名教育訓練");
  const enrollment = await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(`SELECT id FROM courses WHERE id = $1::uuid FOR UPDATE`, courseId);
    const course = await tx.course.findUnique({ where: { id: courseId } });
    if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
    const existing = await tx.enrollment.findUnique({ where: { courseId_userId: { courseId, userId: actor.id } } });
    // 線上：選填名額時以報名筆數計；capacity≤0 不限。實體：業者學員＋公開報名佔位。
    const seats = await courseSeatCounts(courseId, tx);
    const occupiedSeats = course.delivery === CourseDelivery.ONLINE
      ? seats.enrollmentCount
      : seats.nomineeCount + seats.publicRegistrationCount;
    const decision = canEnroll({
      status: course.status,
      registrationOpensAt: course.registrationOpensAt.toISOString(),
      registrationClosesAt: course.registrationClosesAt.toISOString(),
      capacity: course.capacity,
      confirmedCount: occupiedSeats,
      nowIso: new Date().toISOString(),
      existingStatus: existing?.status ?? null,
    });
    if (!decision.ok) {
      throw new ApiError(decision.code === "COURSE_FULL" ? 409 : 400, decision.code === "COURSE_FULL" ? ErrorCodes.COURSE_FULL : ErrorCodes.VALIDATION_ERROR, decision.message);
    }
    if (existing) {
      // 取消後再報名：清掉尚未發證的舊名單，避免幽靈佔位
      await tx.courseCompletionNominee.deleteMany({ where: { enrollmentId: existing.id, certificateIssuedAt: null } });
      return tx.enrollment.update({
        where: { id: existing.id },
        data: {
          status: EnrollmentStatus.CONFIRMED,
          cancelledAt: null,
          attendanceStatus: AttendanceStatus.NOT_RECORDED,
          attendedMinutes: 0,
          watchedSeconds: 0,
          watchUpdatedAt: null,
          attendanceRecordedAt: null,
          attendanceRecordedById: null,
          quizPassedAt: null,
          recognizedMinutes: 0,
          requiredAttendanceMinutesSnapshot: course.requiredAttendanceMinutes,
          version: { increment: 1 },
        },
      });
    }
    return tx.enrollment.create({
      data: {
        courseId,
        userId: actor.id,
        status: EnrollmentStatus.CONFIRMED,
        requiredAttendanceMinutesSnapshot: course.requiredAttendanceMinutes,
      },
    });
  });
  return mapEnrollment(enrollment.id);
}

export async function cancelEnrollment(actor: SessionActor, enrollmentId: string) {
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment || enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  const learning = buildLearningRecord({
    enrollmentStatus: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    attendedMinutes: enrollment.attendedMinutes,
    requiredAttendanceMinutesSnapshot: enrollment.requiredAttendanceMinutesSnapshot,
    delivery: enrollment.course.delivery,
    watchedSeconds: enrollment.watchedSeconds,
    videoDurationSeconds: enrollment.course.videoDurationSeconds,
  });
  const decision = canCancelEnrollment({
    enrollmentStatus: enrollment.status,
    registrationClosesAt: enrollment.course.registrationClosesAt.toISOString(),
    nowIso: new Date().toISOString(),
    completed: learning.completion === "COMPLETED",
  });
  if (!decision.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, decision.message);
  await prisma.$transaction(async (tx) => {
    await tx.courseCompletionNominee.deleteMany({
      where: { enrollmentId: enrollment.id, certificateIssuedAt: null },
    });
    await tx.enrollment.update({
      where: { id: enrollment.id },
      data: { status: EnrollmentStatus.CANCELLED, cancelledAt: new Date(), version: { increment: 1 } },
    });
  });
  return mapEnrollment(enrollment.id);
}

export async function updateAttendance(actor: SessionActor, enrollmentId: string, input: { expectedVersion: number; attendanceStatus: AttendanceStatus; attendedMinutes: number }) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有出席登錄權限");
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  if (enrollment.course.delivery === CourseDelivery.ONLINE) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "線上課程以觀看時間計算通過，不能改出席");
  const attendanceGate = offlineAttendanceGate({
    startsAt: enrollment.course.startsAt.toISOString(),
    endsAt: enrollment.course.endsAt.toISOString(),
    nowIso: new Date().toISOString(),
  });
  if (!attendanceGate.canAttend) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, attendanceGate.message ?? "課程尚未開始，不能登錄出席");
  if (enrollment.version !== input.expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "出席資料已被更新，請重新載入");
  const issues = validateAttendance({ ...input, durationMinutes: enrollment.course.durationMinutes });
  if (issues.length) fieldFailure(issues);
  const changed = await prisma.enrollment.updateMany({
    where: { id: enrollmentId, version: input.expectedVersion },
    data: {
      attendanceStatus: input.attendanceStatus,
      attendedMinutes: input.attendanceStatus === AttendanceStatus.ABSENT ? 0 : input.attendedMinutes,
      attendanceRecordedById: actor.id,
      attendanceRecordedAt: new Date(),
      version: { increment: 1 },
    },
  });
  if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "出席資料已被更新，請重新載入");
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "ATTENDANCE_UPDATE",
      entityType: "Enrollment",
      entityId: enrollmentId,
      requestId: `${enrollmentId}:${input.expectedVersion}`,
      safeChanges: { attendanceStatus: input.attendanceStatus, attendedMinutes: input.attendedMinutes },
    },
  });
  return mapEnrollment(enrollmentId);
}

async function mapEnrollment(id: string) {
  const row = await prisma.enrollment.findUnique({
    where: { id },
    include: { course: { include: { material: true } }, user: { include: { organization: true } }, trainingCertificate: true },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  const learning = buildLearningRecord({
    enrollmentStatus: row.status,
    attendanceStatus: row.attendanceStatus,
    attendedMinutes: row.attendedMinutes,
    requiredAttendanceMinutesSnapshot: row.requiredAttendanceMinutesSnapshot,
    delivery: row.course.delivery,
    watchedSeconds: row.watchedSeconds,
    videoDurationSeconds: row.course.videoDurationSeconds,
  });
  const quiz = courseQuizState({
    enrollmentStatus: row.status,
    attendanceStatus: row.attendanceStatus,
    delivery: row.course.delivery,
    watchedSeconds: row.watchedSeconds,
    videoDurationSeconds: row.course.videoDurationSeconds,
    endsAtIso: row.course.endsAt.toISOString(),
    nowIso: new Date().toISOString(),
    quizPassedAt: row.quizPassedAt?.toISOString() ?? null,
    recognizedMinutes: row.recognizedMinutes,
  });
  const withdraw = withdrawState({
    enrollmentStatus: row.status,
    completed: learning.completion === "COMPLETED" || quiz.quizPassed,
    registrationClosesAt: row.course.registrationClosesAt.toISOString(),
    nowIso: new Date().toISOString(),
  });
  const passSeconds = row.course.delivery === CourseDelivery.ONLINE ? onlinePassSeconds(row.course.videoDurationSeconds) : 0;
  return {
    id: row.id,
    courseId: row.courseId,
    courseTitle: row.course.title,
    userId: row.userId,
    userName: row.user.displayName,
    userEmail: row.user.email,
    organizationName: row.user.organization?.organizationName ?? null,
    status: row.status,
    attendanceStatus: row.attendanceStatus,
    attendedMinutes: row.attendedMinutes,
    watchedSeconds: row.watchedSeconds,
    requiredAttendanceMinutesSnapshot: row.requiredAttendanceMinutesSnapshot,
    delivery: row.course.delivery,
    videoDurationSeconds: row.course.videoDurationSeconds,
    passSeconds: Number.isFinite(passSeconds) ? passSeconds : 0,
    durationMinutes: row.course.durationMinutes,
    canCancel: withdraw.canCancel,
    withdrawLabel: withdraw.label,
    completion: learning.completion,
    countsTowardTotal: learning.countsTowardTotal,
    attendedHoursLabel: minutesToHourLabel(row.attendedMinutes),
    trainingCertificateNo: row.trainingCertificate?.certificateNo ?? null,
    trainingCertificateIssuedOn: row.trainingCertificate?.issuedOnDate ?? null,
    trainingCertificateValidUntil: row.trainingCertificate?.validUntilDate ?? null,
    version: row.version,
    enrolledAt: row.enrolledAt.toISOString(),
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    startsAt: row.course.startsAt.toISOString(),
    endsAt: row.course.endsAt.toISOString(),
    location: row.course.location,
    quizReady: quiz.quizReady,
    quizBlockedReason: quiz.quizBlockedReason,
    quizPassed: quiz.quizPassed,
    recognizedMinutes: quiz.recognizedMinutes,
    quizPassedAt: row.quizPassedAt?.toISOString() ?? null,
    hasMaterial: Boolean(row.course.materialFileId),
    materialName: row.course.material ? repairUtf8Mojibake(row.course.material.originalName) : null,
    rosterCount: await prisma.courseCompletionNominee.count({ where: { enrollmentId: row.id } }),
  };
}

export async function recordWatch(actor: SessionActor, enrollmentId: string, input: { expectedVersion: number; watchedSeconds: number }) {
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment || enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  if (enrollment.status !== EnrollmentStatus.CONFIRMED) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這筆報名已取消");
  if (enrollment.course.delivery !== CourseDelivery.ONLINE) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這不是線上課程");
  if (enrollment.version !== input.expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "觀看進度已被更新，請重新載入");
  const now = new Date();
  const watchedSeconds = acceptWatchProgress({
    currentSeconds: enrollment.watchedSeconds,
    reportedSeconds: input.watchedSeconds,
    videoDurationSeconds: enrollment.course.videoDurationSeconds,
    lastReportedAt: enrollment.watchUpdatedAt?.toISOString() ?? null,
    nowIso: now.toISOString(),
  });
  if (watchedSeconds === enrollment.watchedSeconds) return mapEnrollment(enrollment.id);
  const passed = watchedSeconds >= onlinePassSeconds(enrollment.course.videoDurationSeconds);
  const changed = await prisma.enrollment.updateMany({
    where: { id: enrollmentId, version: input.expectedVersion },
    data: {
      watchedSeconds,
      watchUpdatedAt: now,
      attendanceStatus: passed ? AttendanceStatus.PRESENT : enrollment.attendanceStatus,
      attendedMinutes: passed ? Math.floor(watchedSeconds / 60) : enrollment.attendedMinutes,
      version: { increment: 1 },
    },
  });
  if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "觀看進度已被更新，請重新載入");
  return mapEnrollment(enrollment.id);
}

export async function readCourseVideo(actor: SessionActor, storage: StorageAdapter, enrollmentId: string) {
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: { include: { video: true } } } });
  if (!enrollment || !enrollment.course.video) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程影片");
  const staff = actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER;
  if (!staff && enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程影片");
  const bytes = await storage.read(enrollment.course.video.storageKey);
  return { bytes, mimeType: enrollment.course.video.mimeType, name: enrollment.course.video.originalName };
}

export async function myEnrollments(actor: SessionActor) {
  const rows = await prisma.enrollment.findMany({ where: { userId: actor.id }, orderBy: { enrolledAt: "desc" } });
  return Promise.all(rows.map((row) => mapEnrollment(row.id)));
}

export async function courseEnrollments(actor: SessionActor, courseId: string, page: number, pageSize: number) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有名單權限");
  const where = { courseId };
  const [total, rows] = await prisma.$transaction([
    prisma.enrollment.count({ where }),
    prisma.enrollment.findMany({ where, orderBy: { enrolledAt: "asc" }, skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return { items: await Promise.all(rows.map((row) => mapEnrollment(row.id))), meta: pageMeta(page, pageSize, total) };
}

export async function courseEnrollmentsAll(actor: SessionActor, courseId: string) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有名單權限");
  const rows = await prisma.enrollment.findMany({ where: { courseId }, orderBy: { enrolledAt: "asc" } });
  return Promise.all(rows.map((row) => mapEnrollment(row.id)));
}

export async function uploadCourseMaterial(actor: SessionActor, storage: StorageAdapter, id: string, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  const current = await prisma.course.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const bytes = new Uint8Array(file.buffer);
  const mime = detectFileSignature(bytes);
  if (!mime) throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "上課資料只接受 PDF、JPEG 或 PNG");
  const fileId = randomUUID();
  const displayName = safeDisplayName(file.originalname);
  const extension = displayName.match(/(\.[A-Za-z0-9]{1,8})$/)?.[1] ?? extensionForMime(mime);
  const storageKey = `course-materials/${fileId}${extension.startsWith(".") ? extension : `.${extension}`}`;
  await storage.save(storageKey, bytes);
  try {
    await prisma.fileObject.create({
      data: {
        id: fileId,
        uploadedById: actor.id,
        storageKey,
        originalName: displayName,
        mimeType: mime,
        sizeBytes: bytes.byteLength,
        sha256: await sha256Hex(bytes),
      },
    });
    await prisma.course.update({ where: { id }, data: { materialFileId: fileId, version: { increment: 1 } } });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
  return courseDto((await prisma.course.findUnique({ where: { id }, include: { material: true } }))!, await courseSeatCounts(id));
}

export async function readCourseMaterial(actor: SessionActor, storage: StorageAdapter, courseId: string) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, include: { material: true, enrollments: { where: { userId: actor.id, status: EnrollmentStatus.CONFIRMED } } } });
  if (!course?.material) throw new ApiError(404, ErrorCodes.NOT_FOUND, "這門課還沒有上課資料");
  const staff = actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER;
  if (!staff && course.enrollments.length === 0) throw new ApiError(403, ErrorCodes.FORBIDDEN, "報名後才能下載這門課的上課資料");
  const bytes = await storage.read(course.material.storageKey);
  return { bytes, mimeType: course.material.mimeType, name: repairUtf8Mojibake(course.material.originalName) };
}

function presentDrawnQuestion(row: { id: string; prompt: string; options: Prisma.JsonValue; sortOrder: number }) {
  return { id: row.id, prompt: row.prompt, options: row.options as string[], sortOrder: row.sortOrder, isActive: true };
}

async function beginCourseQuizAttempt(actor: SessionActor, enrollmentId: string, override?: { drawCount: number; passCount: number }) {
  if (actor.role === UserRole.APPLICANT) {
    const { assertServiceUnlocked } = await import("../payments/service");
    await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能使用教育訓練");
  }
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可參加測驗");
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment || enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  const quiz = courseQuizState({
    enrollmentStatus: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    delivery: enrollment.course.delivery,
    watchedSeconds: enrollment.watchedSeconds,
    videoDurationSeconds: enrollment.course.videoDurationSeconds,
    endsAtIso: enrollment.course.endsAt.toISOString(),
    nowIso: new Date().toISOString(),
    quizPassedAt: enrollment.quizPassedAt?.toISOString() ?? null,
    recognizedMinutes: enrollment.recognizedMinutes,
  });
  if (quiz.quizPassed) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這門課已通過測驗");
  if (!quiz.quizReady) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, quiz.quizBlockedReason);
  const active = await prisma.courseQuizAttempt.findFirst({ where: { enrollmentId, submittedAt: null }, orderBy: { createdAt: "desc" } });
  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");
  if (active) {
    const drawnIds = active.drawnQuestionIds as string[];
    const rows = await prisma.courseQuestion.findMany({ where: { id: { in: drawnIds } } });
    const ordered = drawnIds.map((id) => rows.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
    return {
      enrollmentId,
      courseTitle: enrollment.course.title,
      attemptId: active.id,
      drawCount: active.drawCount,
      passCount: active.passCountSnapshot,
      questions: ordered.map(presentDrawnQuestion),
    };
  }
  const drawCount = override?.drawCount ?? policy.courseQuizDrawCount;
  const passCount = override?.passCount ?? policy.courseQuizPassCount;
  const bank = await prisma.courseQuestion.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  if (bank.length < drawCount) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `一般課題庫至少需要 ${drawCount} 題才能抽題（與基礎課題庫分開）`);
  }
  const drawn = drawRandomQuestions(bank, drawCount);
  const attempt = await prisma.courseQuizAttempt.create({
    data: {
      enrollmentId,
      userId: actor.id,
      drawCount: drawn.length,
      passCountSnapshot: passCount,
      drawnQuestionIds: drawn.map((item) => item.id),
    },
  });
  return {
    enrollmentId,
    courseTitle: enrollment.course.title,
    attemptId: attempt.id,
    drawCount: attempt.drawCount,
    passCount: attempt.passCountSnapshot,
    questions: drawn.map(presentDrawnQuestion),
  };
}

export async function startCourseQuiz(actor: SessionActor, enrollmentId: string) {
  const session = await beginCourseQuizAttempt(actor, enrollmentId);
  return { attemptId: session.attemptId, drawCount: session.drawCount, passCount: session.passCount, questions: session.questions };
}

export async function sendCourseQuizInvite(actor: SessionActor, enrollmentId: string, body: unknown) {
  await assertFeature(actor, "training.manage");
  const input = courseQuizInviteSendSchema.parse(body);
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { course: true, user: true },
  });
  if (!enrollment || enrollment.status !== EnrollmentStatus.CONFIRMED) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到有效報名");
  }
  if (enrollment.quizPassedAt) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這位學員已通過測驗");
  const quiz = courseQuizState({
    enrollmentStatus: enrollment.status,
    attendanceStatus: enrollment.attendanceStatus,
    delivery: enrollment.course.delivery,
    watchedSeconds: enrollment.watchedSeconds,
    videoDurationSeconds: enrollment.course.videoDurationSeconds,
    endsAtIso: enrollment.course.endsAt.toISOString(),
    nowIso: new Date().toISOString(),
    quizPassedAt: null,
    recognizedMinutes: enrollment.recognizedMinutes,
  });
  if (!quiz.quizReady) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, quiz.quizBlockedReason || "目前還不能寄測驗連結");
  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");
  const bankCount = await prisma.courseQuestion.count({ where: { isActive: true } });
  if (bankCount < input.drawCount) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `一般課題庫至少需要 ${input.drawCount} 題才能寄出測驗連結`);
  }
  const passCount = resolveInvitePassCount(
    input.drawCount,
    policy.courseQuizDrawCount,
    policy.courseQuizPassCount,
    input.passCount,
  );
  const token = randomBytes(32).toString("base64url");
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await prisma.courseQuizInvite.create({
    data: {
      tokenHash,
      enrollmentId: enrollment.id,
      userId: enrollment.userId,
      drawCount: input.drawCount,
      passCountSnapshot: passCount,
      expiresAt,
      createdById: actor.id,
    },
  });
  const env = getEnv();
  const quizPath = `/portal/training/quiz?invite=${encodeURIComponent(token)}`;
  const inviteUrl = `${publicSiteBaseUrl(env)}/login?next=${encodeURIComponent(quizPath)}`;
  const subject = `【教育訓練】${enrollment.course.title} 測驗連結`;
  const bodyText = [
    `${enrollment.user.displayName} 您好：`,
    "",
    `請在 7 天內開啟下列連結，登入後參加「${enrollment.course.title}」線上測驗（隨機 ${input.drawCount} 題，答對 ${passCount} 題及格）。`,
    inviteUrl,
    "",
    "若無法點擊，請複製完整網址到瀏覽器。連結僅供本人使用。",
  ].join("\n");
  const job = await prisma.notificationJob.create({
    data: {
      dedupeKey: `quiz-invite:${enrollment.id}:${tokenHash.slice(0, 12)}`,
      type: NotificationType.QUIZ_INVITE,
      recipientUserId: enrollment.userId,
      recipientEmail: enrollment.user.email,
      status: "PENDING",
      subject,
      body: bodyText,
    },
  });
  await deliverNotification(env, job.id, bodyText);
  return {
    sent: true,
    drawCount: input.drawCount,
    passCount,
    expiresAt: expiresAt.toISOString(),
    recipientEmail: enrollment.user.email,
    demoInviteUrl: env.APP_ENV === "local" ? inviteUrl : undefined,
  };
}

export async function redeemCourseQuizInvite(actor: SessionActor, body: unknown) {
  const input = courseQuizInviteRedeemSchema.parse(body);
  const tokenHash = await sha256Hex(input.token);
  const invite = await prisma.courseQuizInvite.findUnique({ where: { tokenHash } });
  if (!invite || invite.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "測驗連結無效或已過期");
  }
  if (invite.userId !== actor.id) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "此測驗連結屬於其他帳號，請用收到信件的帳號登入");
  }
  if (!invite.usedAt) {
    await prisma.courseQuizInvite.update({ where: { id: invite.id }, data: { usedAt: new Date() } });
  }
  await prisma.courseQuizAttempt.deleteMany({
    where: { enrollmentId: invite.enrollmentId, userId: actor.id, submittedAt: null },
  });
  return beginCourseQuizAttempt(actor, invite.enrollmentId, {
    drawCount: invite.drawCount,
    passCount: invite.passCountSnapshot,
  });
}

export async function submitCourseQuiz(actor: SessionActor, enrollmentId: string, body: unknown) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可參加測驗");
  const input = basicQuizSubmitSchema.parse(body);
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment || enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  if (enrollment.quizPassedAt) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這門課已通過測驗");
  const attempt = await prisma.courseQuizAttempt.findFirst({ where: { id: input.attemptId, enrollmentId, userId: actor.id, submittedAt: null } });
  if (!attempt) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "找不到進行中的測驗，請重新開始");
  const drawnIds = attempt.drawnQuestionIds as string[];
  if (input.answers.length !== drawnIds.length || !drawnIds.every((id) => input.answers.some((answer) => answer.questionId === id))) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請答完本次抽出的全部題目");
  }
  const rows = await prisma.courseQuestion.findMany({ where: { id: { in: drawnIds } } });
  const scored = scoreBasicQuiz(rows.map((item) => ({ id: item.id, correctIndex: item.correctIndex, options: item.options as string[] })), input.answers);
  const passed = quizPassedByCount(scored.correct, attempt.passCountSnapshot);
  const now = new Date();
  await prisma.courseQuizAttempt.update({
    where: { id: attempt.id },
    data: { correctCount: scored.correct, passed, answers: input.answers, submittedAt: now },
  });
  if (passed) {
    await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { quizPassedAt: now, recognizedMinutes: enrollment.course.durationMinutes, version: { increment: 1 } },
    });
  }
  return { passed, correctCount: scored.correct, drawCount: attempt.drawCount, recognizedMinutes: passed ? enrollment.course.durationMinutes : 0, detail: await mapEnrollment(enrollment.id) };
}

function presentCompletionNominee(row: {
  id: string;
  enrollmentId: string;
  courseId: string;
  nameZh: string;
  nameEn: string;
  organizationUnit?: string | null;
  jobTitle?: string | null;
  phone?: string | null;
  email: string;
  attended?: boolean;
  attendedAt?: Date | null;
  recognizedMinutes?: number;
  certificateNo: string | null;
  certificateIssuedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    enrollmentId: row.enrollmentId,
    courseId: row.courseId,
    nameZh: row.nameZh,
    nameEn: row.nameEn,
    organizationUnit: row.organizationUnit ?? "",
    jobTitle: row.jobTitle ?? "",
    phone: row.phone ?? "",
    email: row.email,
    attended: Boolean(row.attended),
    attendedAt: row.attendedAt?.toISOString() ?? null,
    recognizedMinutes: row.recognizedMinutes ?? 0,
    certificateNo: row.certificateNo,
    certificateIssuedAt: row.certificateIssuedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function persistHourProofFile(input: {
  actorId: string;
  nomineeId: string;
  certificateNo: string;
  categoryId: string;
  categoryLabel: string;
  pdf: Uint8Array;
  storage: StorageAdapter;
}) {
  const existing = await prisma.courseCompletionNominee.findUnique({
    where: { id: input.nomineeId },
    include: { proofFile: true },
  });
  if (existing?.proofFileId && existing.proofFile) {
    const bytes = await input.storage.read(existing.proofFile.storageKey);
    return { bytes, name: existing.proofOriginalName || existing.proofFile.originalName };
  }
  const fileId = randomUUID();
  const originalName = `${input.certificateNo}.pdf`;
  const storageKey = `hour-proofs/${input.nomineeId}/${fileId}.pdf`;
  await input.storage.save(storageKey, input.pdf);
  try {
    await prisma.fileObject.create({
      data: {
        id: fileId,
        uploadedById: input.actorId,
        storageKey,
        originalName,
        mimeType: "application/pdf",
        sizeBytes: input.pdf.byteLength,
        sha256: await sha256Hex(input.pdf),
      },
    });
    await prisma.courseCompletionNominee.update({
      where: { id: input.nomineeId },
      data: {
        proofFileId: fileId,
        proofOriginalName: originalName,
        proofCategoryId: input.categoryId,
        proofCategoryLabel: input.categoryLabel,
      },
    });
  } catch (error) {
    await input.storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
  return { bytes: input.pdf, name: originalName };
}

async function issueNomineeCompletionMail(input: {
  actorId: string;
  organizationId: string;
  nomineeId: string;
  courseTitle: string;
  categoryLabel: string;
  trackLabel: string;
  track: TrainingTrack;
  wizardCardId: string;
  nameZh: string;
  nameEn: string;
  organizationUnit: string;
  jobTitle: string;
  email: string;
  certificateNo: string;
  drawCount: number;
  passCount: number;
  /** 線上完課證明不附考題；實體出席可附。考試請業者另用邀請測驗。 */
  includeQuiz?: boolean;
  courseId: string;
  storage: StorageAdapter;
}) {
  const includeQuiz = input.includeQuiz !== false;
  let quizUrl: string | null = null;
  if (includeQuiz) {
    const quiz = await createCourseRosterQuizInvite({
      createdById: input.actorId,
      organizationId: input.organizationId,
      email: input.email,
      track: input.track,
      wizardCardId: input.wizardCardId,
      drawCount: input.drawCount,
      passCount: input.passCount,
      courseId: input.courseId,
    });
    quizUrl = quiz.skipped ? null : quiz.inviteUrl;
  }
  const issuedOn = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const bodyText = [
    "您好：",
    "",
    `您已完成本次課程「${input.courseTitle}」（${input.categoryLabel}／${input.trackLabel}），特此核發完課證明。`,
    "",
    `證明編號：${input.certificateNo}`,
    `姓名：${input.nameZh}`,
    `單位：${input.organizationUnit}`,
    `職稱：${input.jobTitle}`,
    `課程：${input.courseTitle}`,
    "",
    "完課證明 PDF 已附於本信。",
    ...(quizUrl
      ? [
          "",
          `請在 7 天內開啟下列連結參加「${input.categoryLabel}」${input.trackLabel}測驗（隨機 ${input.drawCount} 題，答對 ${input.passCount} 題及格）。通過後將核發該科證書／證明。`,
          quizUrl,
          "",
          "若無法點擊，請複製完整網址到瀏覽器。請妥善保存本信。",
        ]
      : ["", "線上課程完課證明不附考題；若需參加測驗，請由業者另行寄出測驗邀請。請妥善保存本信。"]),
  ].join("\n");
  const rendered = await renderTrainingProofPdf(repoRoot(), {
    title: "完課證明",
    proofLabel: "證明",
    certificateNo: input.certificateNo,
    nameZh: input.nameZh,
    nameEn: input.nameEn,
    organizationUnit: input.organizationUnit,
    jobTitle: input.jobTitle,
    categoryLabel: input.categoryLabel,
    trackLabel: input.trackLabel,
    courseTitle: input.courseTitle,
    issuedOn,
    lines: ["本證明表示您已完成本次課程出席／完課認定。"],
  });
  const stored = await persistHourProofFile({
    actorId: input.actorId,
    nomineeId: input.nomineeId,
    certificateNo: input.certificateNo,
    categoryId: input.wizardCardId,
    categoryLabel: input.categoryLabel,
    pdf: rendered,
    storage: input.storage,
  });
  const env = getEnv();
  const job = await prisma.notificationJob.create({
    data: {
      dedupeKey: `course-completion:${input.nomineeId}:${input.certificateNo}`,
      type: NotificationType.QUIZ_CERTIFICATE,
      recipientEmail: input.email,
      status: "PENDING",
      subject: includeQuiz
        ? `【教育訓練】完課證明與考題（${input.certificateNo}）`
        : `【教育訓練】完課證明（${input.certificateNo}）`,
      body: bodyText,
    },
  });
  await deliverNotification(env, job.id, bodyText, [
    { filename: stored.name, content: stored.bytes, contentType: "application/pdf" },
  ]);
}

function nextCompletionCertificateNo() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replaceAll("-", "");
  return `MF-COURSE-${day}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

/**
 * 業者於開班後填寫／匯入學員名單。
 * 線上：每帳號最多 5 人，可分次加人；已發證學員保留，只寄新學員、不附考題。
 * 實體：依課程名額；已發證後不可再改；課後／出席再發證明。
 */
export async function submitCourseCompletionNominees(actor: SessionActor, enrollmentId: string, body: unknown) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可提交完課名單");
  if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
  const input = courseCompletionNomineesWriteSchema.parse(body);
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment || enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  if (enrollment.status !== EnrollmentStatus.CONFIRMED) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先完成報名，再登錄學員名單");
  }
  const isOnline = enrollment.course.delivery === CourseDelivery.ONLINE;
  const maxNominees = maxCompletionNomineesForDelivery(enrollment.course.delivery);
  const existingRows = await prisma.courseCompletionNominee.findMany({ where: { enrollmentId }, orderBy: { createdAt: "asc" } });
  const issuedRows = existingRows.filter((row) => row.certificateIssuedAt != null);
  const issuedById = new Map(issuedRows.map((row) => [row.id, row]));
  const issuedByPerson = new Map(issuedRows.map((row) => [nomineePersonKey(row.nameZh, row.email), row]));

  if (input.nominees.length > maxNominees) {
    throw new ApiError(
      400,
      ErrorCodes.VALIDATION_ERROR,
      isOnline
        ? `線上課程每個帳號領證明最多 ${maxNominees} 人`
        : `實體課程學員名單最多 ${maxNominees} 人`,
    );
  }

  const incoming = input.nominees.map((nominee) => {
    const email = nominee.email.trim().toLowerCase();
    return {
      id: nominee.id,
      nameZh: nominee.nameZh,
      nameEn: (nominee.nameEn?.trim() || nominee.nameZh).trim(),
      organizationUnit: nominee.organizationUnit,
      jobTitle: nominee.jobTitle,
      phone: nominee.phone,
      email,
    };
  });
  const incomingPeople = new Set(incoming.map((item) => nomineePersonKey(item.nameZh, item.email)));
  if (incomingPeople.size !== incoming.length) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "同一人不可重複列入名單");
  }
  for (const issued of issuedRows) {
    const kept = incoming.some((item) => item.id === issued.id || nomineePersonKey(item.nameZh, item.email) === nomineePersonKey(issued.nameZh, issued.email));
    if (!kept) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `已發證明的學員（${issued.nameZh}）不可移除`);
    }
  }
  if (isOnline && issuedRows.length >= maxNominees) {
    const tryingAdd = incoming.some((item) => {
      if (item.id && issuedById.has(item.id)) return false;
      return !issuedByPerson.has(nomineePersonKey(item.nameZh, item.email));
    });
    if (tryingAdd) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `本帳號本課已滿 ${maxNominees} 人，不可再新增`);
    }
  }

  // 送名單只保存當次人員。完課證明須有該學員自己的完成證據，不以報名、點連結或課程結束一次發給全名單。

  type NomineeRow = (typeof existingRows)[number];
  const { keptIssued, newlyCreated } = await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(`SELECT id FROM courses WHERE id = $1::uuid FOR UPDATE`, enrollment.courseId);
    // 線上：每帳號最多 maxNominees。實體：業者學員＋公開報名佔課程 capacity。
    if (!isOnline) {
      const seats = await courseSeatCounts(enrollment.courseId, tx);
      const ownExisting = await tx.courseCompletionNominee.count({ where: { enrollmentId } });
      const seat = canOccupyNomineeSeats({
        capacity: enrollment.course.capacity,
        occupiedByOthers: seats.nomineeCount - ownExisting + seats.publicRegistrationCount,
        incomingCount: incoming.length,
      });
      if (!seat.ok) {
        throw new ApiError(409, ErrorCodes.COURSE_FULL, seat.message);
      }
    }

    await tx.courseCompletionNominee.deleteMany({ where: { enrollmentId, certificateIssuedAt: null } });

    const created: NomineeRow[] = [];
    for (const profile of incoming) {
      if (profile.id && issuedById.has(profile.id)) continue;
      if (issuedByPerson.has(nomineePersonKey(profile.nameZh, profile.email))) continue;
      created.push(
        await tx.courseCompletionNominee.create({
          data: {
            enrollmentId,
            courseId: enrollment.courseId,
            organizationId: actor.organizationId!,
            nameZh: profile.nameZh,
            nameEn: profile.nameEn,
            organizationUnit: profile.organizationUnit,
            jobTitle: profile.jobTitle,
            phone: profile.phone,
            email: profile.email,
          },
        }),
      );
    }
    return { keptIssued: issuedRows, newlyCreated: created };
  });

  const ordered = [
    ...keptIssued,
    ...newlyCreated,
  ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return ordered.map(presentCompletionNominee);
}

export async function listCourseCompletionNominees(actor: SessionActor, enrollmentId: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可查看完課名單");
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId } });
  if (!enrollment || enrollment.userId !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  const rows = await prisma.courseCompletionNominee.findMany({ where: { enrollmentId }, orderBy: { createdAt: "asc" } });
  return rows.map(presentCompletionNominee);
}

/**
 * 公開分享連結報名：不需登入／業者帳號。
 * 實體課與業者學員共用 capacity；線上不限或僅檢查報名期間。
 */
export async function registerPublicCourse(courseId: string, body: unknown) {
  const input = coursePublicRegistrationWriteSchema.parse(body);
  const email = input.email.trim().toLowerCase();
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course || course.status !== CourseStatus.PUBLISHED) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程或不開放報名");
  }
  if (course.requireLoginToEnroll) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "本課程須登入業者帳號後才能報名");
  }
  const now = new Date();
  if (now < course.registrationOpensAt || now > course.registrationClosesAt) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "目前不在報名期間");
  }

  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(`SELECT id FROM courses WHERE id = $1::uuid FOR UPDATE`, courseId);
    const existing = await tx.coursePublicRegistration.findUnique({
      where: { courseId_email: { courseId, email } },
    });
    if (existing) {
      throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "這個 Email 已報名過本課程");
    }
    if (course.delivery === CourseDelivery.OFFLINE) {
      const seats = await courseSeatCounts(courseId, tx);
      const seat = canOccupyNomineeSeats({
        capacity: course.capacity,
        occupiedByOthers: seats.nomineeCount + seats.publicRegistrationCount,
        incomingCount: 1,
      });
      if (!seat.ok) {
        throw new ApiError(409, ErrorCodes.COURSE_FULL, seat.message);
      }
    }
    return tx.coursePublicRegistration.create({
      data: {
        courseId,
        nameZh: input.nameZh,
        organizationUnit: input.organizationUnit,
        jobTitle: input.jobTitle,
        phone: input.phone,
        email,
      },
    });
  });

  return {
    id: created.id,
    courseId: created.courseId,
    nameZh: created.nameZh,
    organizationUnit: created.organizationUnit,
    jobTitle: created.jobTitle,
    phone: created.phone,
    email: created.email,
    attended: created.attended,
    attendedAt: created.attendedAt?.toISOString() ?? null,
    recognizedMinutes: created.recognizedMinutes,
    createdAt: created.createdAt.toISOString(),
  };
}

/** 管理端：單一課程全部學員統計（業者名單＋公開報名）。 */
export async function listCourseRosterStats(actor: SessionActor, courseId: string) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertFeature(actor, "training.manage");
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const [rows, publicRows] = await Promise.all([
    prisma.courseCompletionNominee.findMany({
      where: { courseId },
      orderBy: { createdAt: "asc" },
      include: { organization: { select: { id: true, organizationName: true } } },
    }),
    prisma.coursePublicRegistration.findMany({
      where: { courseId },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const emails = [...new Set(rows.map((row) => row.email.toLowerCase()))];
  const quizzes = emails.length
    ? await prisma.quizMailInvite.findMany({
        where: {
          organizationId: { in: [...new Set(rows.map((row) => row.organizationId))] },
          recipientEmail: { in: emails },
          track: course.track,
        },
        orderBy: { createdAt: "desc" },
        select: { recipientEmail: true, organizationId: true, correctCount: true, drawCount: true, passed: true, submittedAt: true },
      })
    : [];
  const scoreByKey = new Map<string, { score: number; scoreTotal: number } | null>();
  for (const quiz of quizzes) {
    const key = `${quiz.organizationId}:${quiz.recipientEmail.toLowerCase()}`;
    if (scoreByKey.has(key)) continue;
    scoreByKey.set(
      key,
      quiz.submittedAt != null
        ? { score: quiz.correctCount ?? 0, scoreTotal: quiz.drawCount }
        : null,
    );
  }
  const vendorRows = rows.map((row) => {
    const score = scoreByKey.get(`${row.organizationId}:${row.email.toLowerCase()}`) ?? null;
    return {
      id: row.id,
      source: "VENDOR" as const,
      organizationId: row.organizationId,
      organizationName: row.organization.organizationName,
      nameZh: row.nameZh,
      organizationUnit: row.organizationUnit,
      jobTitle: row.jobTitle,
      delivery: course.delivery,
      score: score?.score ?? null,
      scoreTotal: score?.scoreTotal ?? null,
      phone: row.phone,
      email: row.email,
      enrollmentId: row.enrollmentId,
      certificateNo: row.certificateNo,
      attended: row.attended,
      attendedAt: row.attendedAt?.toISOString() ?? null,
      recognizedMinutes: row.recognizedMinutes,
      createdAt: row.createdAt,
    };
  });
  const guestRows = publicRows.map((row) => ({
    id: row.id,
    source: "PUBLIC" as const,
    organizationId: null as string | null,
    organizationName: "公開報名",
    nameZh: row.nameZh,
    organizationUnit: row.organizationUnit,
    jobTitle: row.jobTitle,
    delivery: course.delivery,
    score: null as number | null,
    scoreTotal: null as number | null,
    phone: row.phone,
    email: row.email,
    enrollmentId: null as string | null,
    certificateNo: null as string | null,
    attended: row.attended,
    attendedAt: row.attendedAt?.toISOString() ?? null,
    recognizedMinutes: row.recognizedMinutes,
    createdAt: row.createdAt,
  }));
  return [...vendorRows, ...guestRows]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((row, index) => {
      const { createdAt: _createdAt, ...rest } = row;
      return { serial: index + 1, ...rest };
    });
}

/** 管理端：跨課程學員列表（業者學員＋公開報名）。 */
export async function listAllCourseStudents(actor: SessionActor) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertFeature(actor, "training.manage");
  const [rows, publicRows] = await Promise.all([
    prisma.courseCompletionNominee.findMany({
      orderBy: [{ createdAt: "desc" }],
      include: {
        organization: { select: { id: true, organizationName: true } },
        course: { select: { id: true, title: true, delivery: true, track: true } },
      },
    }),
    prisma.coursePublicRegistration.findMany({
      orderBy: [{ createdAt: "desc" }],
      include: {
        course: { select: { id: true, title: true, delivery: true, track: true } },
      },
    }),
  ]);
  const emails = [...new Set(rows.map((row) => row.email.toLowerCase()))];
  const orgIds = [...new Set(rows.map((row) => row.organizationId))];
  const quizzes = emails.length
    ? await prisma.quizMailInvite.findMany({
        where: {
          organizationId: { in: orgIds },
          recipientEmail: { in: emails },
        },
        orderBy: { createdAt: "desc" },
        select: {
          recipientEmail: true,
          organizationId: true,
          track: true,
          correctCount: true,
          drawCount: true,
          submittedAt: true,
        },
      })
    : [];
  const scoreByKey = new Map<string, { score: number; scoreTotal: number } | null>();
  for (const quiz of quizzes) {
    const key = `${quiz.organizationId}:${quiz.recipientEmail.toLowerCase()}:${quiz.track}`;
    if (scoreByKey.has(key)) continue;
    scoreByKey.set(
      key,
      quiz.submittedAt != null
        ? { score: quiz.correctCount ?? 0, scoreTotal: quiz.drawCount }
        : null,
    );
  }
  const vendorMapped = rows.map((row) => {
    const track = row.course.track ?? TrainingTrack.BASIC;
    const score = scoreByKey.get(`${row.organizationId}:${row.email.toLowerCase()}:${track}`) ?? null;
    return {
      id: row.id,
      source: "VENDOR" as const,
      courseId: row.course.id,
      courseTitle: row.course.title,
      track,
      organizationId: row.organizationId as string | null,
      organizationName: row.organization.organizationName,
      nameZh: row.nameZh,
      organizationUnit: row.organizationUnit,
      jobTitle: row.jobTitle,
      delivery: row.course.delivery,
      score: score?.score ?? null,
      scoreTotal: score?.scoreTotal ?? null,
      phone: row.phone,
      email: row.email,
      enrollmentId: row.enrollmentId as string | null,
      certificateNo: row.certificateNo,
      attended: row.attended,
      attendedAt: row.attendedAt?.toISOString() ?? null,
      recognizedMinutes: row.recognizedMinutes,
      createdAt: row.createdAt,
    };
  });
  const guestMapped = publicRows.map((row) => ({
    id: row.id,
    source: "PUBLIC" as const,
    courseId: row.course.id,
    courseTitle: row.course.title,
    track: row.course.track ?? TrainingTrack.BASIC,
    organizationId: null as string | null,
    organizationName: "公開報名",
    nameZh: row.nameZh,
    organizationUnit: row.organizationUnit,
    jobTitle: row.jobTitle,
    delivery: row.course.delivery,
    score: null as number | null,
    scoreTotal: null as number | null,
    phone: row.phone,
    email: row.email,
    enrollmentId: null as string | null,
    certificateNo: null as string | null,
    attended: row.attended,
    attendedAt: row.attendedAt?.toISOString() ?? null,
    recognizedMinutes: row.recognizedMinutes,
    createdAt: row.createdAt,
  }));
  return [...vendorMapped, ...guestMapped]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((row, index) => {
      const { createdAt: _createdAt, ...rest } = row;
      return { serial: index + 1, ...rest };
    });
}

function presentPublicAttendance(row: {
  id: string;
  courseId: string;
  nameZh: string;
  organizationUnit: string;
  jobTitle: string;
  phone: string;
  email: string;
  attended: boolean;
  attendedAt: Date | null;
  recognizedMinutes: number;
  createdAt: Date;
}) {
  return {
    id: row.id,
    enrollmentId: row.id,
    courseId: row.courseId,
    nameZh: row.nameZh,
    nameEn: row.nameZh,
    organizationUnit: row.organizationUnit,
    jobTitle: row.jobTitle,
    phone: row.phone,
    email: row.email,
    attended: row.attended,
    attendedAt: row.attendedAt?.toISOString() ?? null,
    recognizedMinutes: row.recognizedMinutes,
    certificateNo: null,
    certificateIssuedAt: null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * 線下出席：開課前拒絕。開課後只登記出席。課程結束且達完課分鐘後才認列時數並寄證明／考題。
 */
export async function markCourseNomineeAttended(actor: SessionActor, courseId: string, nomineeId: string, storage: StorageAdapter) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertFeature(actor, "training.manage");
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const now = new Date();
  if (course.delivery === CourseDelivery.ONLINE) {
    const ended = isCourseSessionEnded({
      delivery: "ONLINE",
      selfPaced: course.selfPaced,
      endsAt: course.endsAt.toISOString(),
      nowIso: now.toISOString(),
    });
    if (!ended) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "線上課程尚未結束，不能認列完課");
    const nominee = await prisma.courseCompletionNominee.findFirst({ where: { id: nomineeId, courseId } });
    if (!nominee) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到學員");
    if (nominee.certificateIssuedAt && nominee.certificateNo) {
      return presentCompletionNominee(nominee);
    }
    if (course.durationMinutes < course.requiredAttendanceMinutes) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "課程時數未達完課門檻，不能認列完課");
    }
    const certificateNo = nominee.certificateNo ?? nextCompletionCertificateNo();
    const updated = await prisma.courseCompletionNominee.update({
      where: { id: nominee.id },
      data: {
        attended: true,
        attendedAt: nominee.attendedAt ?? now,
        recognizedMinutes: course.durationMinutes,
        certificateNo,
        certificateIssuedAt: nominee.certificateIssuedAt ?? now,
      },
    });
    await issueNomineeCompletionMail({
      actorId: actor.id,
      organizationId: nominee.organizationId,
      nomineeId: updated.id,
      courseTitle: course.title,
      categoryLabel: planWizardCardById(course.wizardCardId ?? "general")?.name ?? (course.wizardCardId ?? "general"),
      trackLabel: trainingTrackLabels[course.track ?? TrainingTrack.BASIC].label,
      track: course.track ?? TrainingTrack.BASIC,
      wizardCardId: course.wizardCardId ?? "general",
      nameZh: updated.nameZh,
      nameEn: updated.nameEn,
      organizationUnit: updated.organizationUnit,
      jobTitle: updated.jobTitle,
      email: updated.email,
      certificateNo,
      drawCount: 0,
      passCount: 0,
      includeQuiz: false,
      courseId: course.id,
      storage,
    });
    return presentCompletionNominee(updated);
  }
  const gate = offlineAttendanceGate({
    startsAt: course.startsAt.toISOString(),
    endsAt: course.endsAt.toISOString(),
    nowIso: now.toISOString(),
  });
  if (!gate.canAttend) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, gate.message ?? "課程尚未開始，不能登錄出席");

  const publicRow = await prisma.coursePublicRegistration.findFirst({ where: { id: nomineeId, courseId } });
  if (publicRow) {
    const recognized = gate.canRecognize && course.durationMinutes >= course.requiredAttendanceMinutes
      ? course.durationMinutes
      : (publicRow.attended ? publicRow.recognizedMinutes : 0);
    if (publicRow.attended && (!gate.canRecognize || publicRow.recognizedMinutes >= course.requiredAttendanceMinutes)) {
      return presentPublicAttendance(publicRow);
    }
    const updated = await prisma.coursePublicRegistration.update({
      where: { id: publicRow.id },
      data: {
        attended: true,
        attendedAt: publicRow.attendedAt ?? now,
        recognizedMinutes: recognized,
      },
    });
    return presentPublicAttendance(updated);
  }

  const nominee = await prisma.courseCompletionNominee.findFirst({ where: { id: nomineeId, courseId } });
  if (!nominee) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到學員");

  if (!gate.canRecognize) {
    if (nominee.attended) return presentCompletionNominee(nominee);
    const updated = await prisma.courseCompletionNominee.update({
      where: { id: nominee.id },
      data: { attended: true, attendedAt: now, recognizedMinutes: 0 },
    });
    return presentCompletionNominee(updated);
  }

  if (course.durationMinutes < course.requiredAttendanceMinutes) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "課程時數未達完課門檻，不能認列完課");
  }

  if (nominee.attended && nominee.recognizedMinutes >= course.requiredAttendanceMinutes && nominee.certificateIssuedAt) {
    return presentCompletionNominee(nominee);
  }

  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻，無法寄出考題");
  const wizardCardId = course.wizardCardId ?? "general";
  const track = course.track ?? TrainingTrack.BASIC;
  const categoryLabel = planWizardCardById(wizardCardId)?.name ?? wizardCardId;
  const trackLabel = trainingTrackLabels[track].label;
  const bankCount = await prisma.courseQuestion.count({
    where: {
      isActive: true,
      AND: [
        { OR: [{ track }, { track: TrainingTrack.BASIC }] },
        { OR: [{ wizardCardId }, { wizardCardId: "general" }, { wizardCardId: null }] },
      ],
    },
  });
  if (bankCount < policy.courseQuizDrawCount) {
    throw new ApiError(
      400,
      ErrorCodes.VALIDATION_ERROR,
      `「${categoryLabel}」${trackLabel}題庫至少需要 ${policy.courseQuizDrawCount} 題，才能寄出考題`,
    );
  }

  const certificateNo = nominee.certificateNo ?? nextCompletionCertificateNo();
  const passCount = resolveInvitePassCount(policy.courseQuizDrawCount, policy.courseQuizDrawCount, policy.courseQuizPassCount, null);
  const shouldMail = !nominee.certificateIssuedAt;
  const updated = await prisma.courseCompletionNominee.update({
    where: { id: nominee.id },
    data: {
      attended: true,
      attendedAt: nominee.attendedAt ?? now,
      recognizedMinutes: course.durationMinutes,
      certificateNo,
      certificateIssuedAt: nominee.certificateIssuedAt ?? now,
    },
  });

  if (shouldMail) {
    await issueNomineeCompletionMail({
      actorId: actor.id,
      organizationId: nominee.organizationId,
      nomineeId: updated.id,
      courseTitle: course.title,
      categoryLabel,
      trackLabel,
      track,
      wizardCardId,
      nameZh: updated.nameZh,
      nameEn: updated.nameEn,
      organizationUnit: updated.organizationUnit,
      jobTitle: updated.jobTitle,
      email: updated.email,
      certificateNo,
      drawCount: policy.courseQuizDrawCount,
      passCount,
      includeQuiz: true,
      courseId: course.id,
      storage,
    });
  }

  return presentCompletionNominee(updated);
}

export async function correctCourseNomineeAttendance(actor: SessionActor, courseId: string, nomineeId: string, body: unknown) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertFeature(actor, "training.manage");
  const input = (await import("@mf/contracts")).courseAttendanceCorrectSchema.parse(body);
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  if (course.delivery !== CourseDelivery.OFFLINE) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只有線下課程可更正出席");
  }

  const publicRow = await prisma.coursePublicRegistration.findFirst({ where: { id: nomineeId, courseId } });
  if (publicRow) {
    if (!publicRow.attended) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這位學員尚未登錄出席");
    const updated = await prisma.coursePublicRegistration.update({
      where: { id: publicRow.id },
      data: { attended: false, attendedAt: null, recognizedMinutes: 0 },
    });
    await prisma.auditLog.create({
      data: {
        actorId: actor.id,
        action: "COURSE_ATTENDANCE_CORRECT",
        entityType: "CoursePublicRegistration",
        entityId: publicRow.id,
        requestId: `${publicRow.id}:${Date.now()}`,
        safeChanges: { reason: input.reason, courseId },
      },
    });
    return presentPublicAttendance(updated);
  }

  const nominee = await prisma.courseCompletionNominee.findFirst({ where: { id: nomineeId, courseId } });
  if (!nominee) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到學員");
  if (!nominee.attended && nominee.recognizedMinutes === 0 && !nominee.certificateIssuedAt) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這位學員尚未登錄出席");
  }
  const updated = await prisma.courseCompletionNominee.update({
    where: { id: nominee.id },
    data: {
      attended: false,
      attendedAt: null,
      recognizedMinutes: 0,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "COURSE_ATTENDANCE_CORRECT",
      entityType: "CourseCompletionNominee",
      entityId: nominee.id,
      requestId: `${nominee.id}:${Date.now()}`,
      safeChanges: {
        reason: input.reason,
        courseId,
        previousAttended: nominee.attended,
        previousRecognizedMinutes: nominee.recognizedMinutes,
        previousCertificateIssuedAt: nominee.certificateIssuedAt?.toISOString() ?? null,
      },
    },
  });
  return presentCompletionNominee(updated);
}

function presentAuthorizedResource(row: {
  id: string;
  title: string;
  description: string;
  sortOrder: number;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
  file: { originalName: string };
}) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    fileName: repairUtf8Mojibake(row.file.originalName),
    sortOrder: row.sortOrder,
    isPublished: row.isPublished,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 業者：已發布授權資源；後台：全部。 */
export async function listAuthorizedResources(actor: SessionActor, scope: "portal" | "manage" = "portal") {
  if (scope === "manage") {
    if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有資源管理權限");
    await assertFeature(actor, "training.manage");
  } else if (actor.role !== UserRole.APPLICANT && actor.role !== UserRole.ADMIN && actor.role !== UserRole.CASE_OFFICER) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "請先登入");
  }
  const rows = await prisma.authorizedResource.findMany({
    where: scope === "portal" ? { isPublished: true } : undefined,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { file: { select: { originalName: true } } },
  });
  return rows.map(presentAuthorizedResource);
}

/** 後台上傳授權資源（PDF／JPEG／PNG）。 */
export async function createAuthorizedResource(
  actor: SessionActor,
  storage: StorageAdapter,
  body: unknown,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有資源管理權限");
  await assertFeature(actor, "training.manage");
  await assertIntegration("media");
  const input = authorizedResourceWriteSchema.parse(body);
  const bytes = new Uint8Array(file.buffer);
  const mime = detectFileSignature(bytes);
  if (!mime) throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "授權資源只接受 PDF、JPEG 或 PNG");
  const fileId = randomUUID();
  const displayName = safeDisplayName(file.originalname);
  const extension = displayName.match(/(\.[A-Za-z0-9]{1,8})$/)?.[1] ?? extensionForMime(mime);
  const storageKey = `authorized-resources/${fileId}${extension.startsWith(".") ? extension : `.${extension}`}`;
  await storage.save(storageKey, bytes);
  try {
    const created = await prisma.$transaction(async (tx) => {
      await tx.fileObject.create({
        data: {
          id: fileId,
          uploadedById: actor.id,
          storageKey,
          originalName: displayName,
          mimeType: mime,
          sizeBytes: bytes.byteLength,
          sha256: await sha256Hex(bytes),
        },
      });
      return tx.authorizedResource.create({
        data: {
          title: input.title,
          description: input.description,
          fileId,
          sortOrder: input.sortOrder ?? 0,
          isPublished: input.isPublished ?? true,
          createdById: actor.id,
        },
        include: { file: { select: { originalName: true } } },
      });
    });
    return presentAuthorizedResource(created);
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
}

export async function updateAuthorizedResource(actor: SessionActor, id: string, body: unknown) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有資源管理權限");
  await assertFeature(actor, "training.manage");
  const input = authorizedResourceWriteSchema.parse(body);
  const current = await prisma.authorizedResource.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到授權資源");
  const updated = await prisma.authorizedResource.update({
    where: { id },
    data: {
      title: input.title,
      description: input.description,
      sortOrder: input.sortOrder ?? current.sortOrder,
      isPublished: input.isPublished ?? current.isPublished,
    },
    include: { file: { select: { originalName: true } } },
  });
  return presentAuthorizedResource(updated);
}

export async function deleteAuthorizedResource(actor: SessionActor, id: string) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有資源管理權限");
  await assertFeature(actor, "training.manage");
  const current = await prisma.authorizedResource.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到授權資源");
  await prisma.authorizedResource.delete({ where: { id } });
  return { ok: true as const };
}

export async function readAuthorizedResourceFile(actor: SessionActor, storage: StorageAdapter, id: string) {
  const row = await prisma.authorizedResource.findUnique({
    where: { id },
    include: { file: true },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到授權資源");
  const staff = actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER;
  if (!staff) {
    if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "請先登入");
    if (!row.isPublished) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到授權資源");
  }
  const bytes = await storage.read(row.file.storageKey);
  return { bytes, mimeType: row.file.mimeType, name: repairUtf8Mojibake(row.file.originalName) };
}

function presentHourProof(row: {
  id: string;
  nameZh: string;
  proofCategoryId: string | null;
  proofCategoryLabel: string | null;
  proofOriginalName: string | null;
  courseId: string;
  course: { title: string; wizardCardId: string | null };
}) {
  const categoryId = row.proofCategoryId || row.course.wizardCardId || "general";
  return {
    id: row.id,
    nameZh: row.nameZh,
    categoryId,
    categoryName: row.proofCategoryLabel || trainingCategoryLabel(categoryId),
    courseId: row.courseId,
    courseTitle: row.course.title,
    originalName: row.proofOriginalName || "",
  };
}

export async function listHourProofs(actor: SessionActor) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可查看時數證明");
  if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
  const rows = await prisma.courseCompletionNominee.findMany({
    where: {
      organizationId: actor.organizationId,
      proofFileId: { not: null },
      certificateIssuedAt: { not: null },
    },
    include: { course: { select: { title: true, wizardCardId: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .map(presentHourProof)
    .sort((left, right) => hourProofCategoryOrder(left.categoryId) - hourProofCategoryOrder(right.categoryId) || left.nameZh.localeCompare(right.nameZh, "zh-Hant"));
}

export async function readHourProofDocument(actor: SessionActor, storage: StorageAdapter, nomineeId: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到證明");
  if (!actor.organizationId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到證明");
  const row = await prisma.courseCompletionNominee.findUnique({
    where: { id: nomineeId },
    include: { proofFile: true },
  });
  if (!row || row.organizationId !== actor.organizationId || !row.proofFile) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到證明");
  }
  const bytes = await storage.read(row.proofFile.storageKey);
  return { bytes, name: row.proofOriginalName || row.proofFile.originalName };
}

export async function completionRosterPrefill(actor: SessionActor, courseId: string, applicationId?: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可報名");
  if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const cardId = course.wizardCardId?.trim() || "general";
  if (cardId === "general") {
    return { members: [], sourceApplicationId: null, reason: "manual" as const };
  }
  const payments = await prisma.paymentRecord.findMany({
    where: { organizationId: actor.organizationId, status: { not: "VOID" }, kind: "VERIFICATION" },
    include: { plan: { select: { wizardCardId: true } } },
  });
  const matched = payments.flatMap((payment) => {
    const parsed = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
    const wizard = parsed.success ? (parsed.data.wizardCardId || payment.plan.wizardCardId) : payment.plan.wizardCardId;
    if (wizard !== cardId || !parsed.success) return [];
    return [{ payment, snapshot: parsed.data }];
  });
  let chosen = matched;
  if (applicationId) {
    const application = await prisma.application.findFirst({
      where: { id: applicationId, organizationId: actor.organizationId },
      select: { id: true, applicationNo: true },
    });
    if (!application) return { members: [], sourceApplicationId: null, reason: "manual" as const };
    chosen = matched.filter((item) => item.payment.caseNo === application.applicationNo);
    if (chosen.length !== 1) return { members: [], sourceApplicationId: null, reason: "manual" as const };
  } else if (matched.length > 1) {
    return { members: [], sourceApplicationId: null, reason: "ambiguous" as const };
  } else if (matched.length === 0) {
    return { members: [], sourceApplicationId: null, reason: "manual" as const };
  }
  const source = chosen[0]!;
  const application = source.payment.caseNo
    ? await prisma.application.findFirst({ where: { applicationNo: source.payment.caseNo, organizationId: actor.organizationId }, select: { id: true } })
    : null;
  return {
    members: completionRosterFromPlanStaff(source.snapshot.staff, cardId, source.snapshot.organizationName),
    sourceApplicationId: application?.id ?? null,
    reason: "matched" as const,
  };
}
