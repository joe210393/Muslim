import {
  AttendanceStatus,
  COURSE_VIDEO_MAX_BYTES,
  CourseDelivery,
  CourseStatus,
  EnrollmentStatus,
  ErrorCodes,
  NotificationType,
  UserRole,
  acceptWatchProgress,
  basicQuizSubmitSchema,
  buildLearningRecord,
  canCancelEnrollment,
  canEnroll,
  courseQuizInviteRedeemSchema,
  courseQuizInviteSendSchema,
  courseQuizPassCountForDraw,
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
  type CourseWrite,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import { randomBytes, randomUUID } from "node:crypto";
import { getEnv, publicSiteBaseUrl } from "../../config/env";
import { ApiError } from "../../lib/errors";
import { fieldFailure } from "../../lib/http";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { assertFeature, assertIntegration } from "../platform/access";
import { deliverNotification } from "../notifications/mailer";

function courseDto(course: {
  id: string;
  title: string;
  description: string;
  delivery: CourseDelivery;
  youtubeUrl: string;
  imageFileId: string | null;
  videoFileId: string | null;
  materialFileId: string | null;
  material?: { originalName: string } | null;
  videoDurationSeconds: number;
  location: string;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  capacity: number;
  durationMinutes: number;
  requiredAttendanceMinutes: number;
  status: CourseStatus;
  version: number;
}, confirmedCount: number) {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    delivery: course.delivery,
    youtubeUrl: course.youtubeUrl,
    imageUrl: course.imageFileId ? `/api/v1/media/${course.imageFileId}` : null,
    hasVideo: Boolean(course.videoFileId),
    hasMaterial: Boolean(course.materialFileId),
    materialName: course.material ? repairUtf8Mojibake(course.material.originalName) : null,
    videoDurationSeconds: course.videoDurationSeconds,
    location: course.location,
    startsAt: course.startsAt.toISOString(),
    endsAt: course.endsAt.toISOString(),
    registrationOpensAt: course.registrationOpensAt.toISOString(),
    registrationClosesAt: course.registrationClosesAt.toISOString(),
    capacity: course.capacity,
    confirmedCount,
    remainingSeats: remainingSeats(course.capacity, confirmedCount),
    durationMinutes: course.durationMinutes,
    requiredAttendanceMinutes: course.requiredAttendanceMinutes,
    status: course.status,
    version: course.version,
    isDemo: course.title.includes("示範"),
  };
}

async function confirmedCount(courseId: string, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  return tx.enrollment.count({ where: { courseId, status: EnrollmentStatus.CONFIRMED } });
}

export async function listCourses(scope: "public" | "manage") {
  const where: Prisma.CourseWhereInput = scope === "manage" ? {} : { status: { not: CourseStatus.DRAFT } };
  const courses = await prisma.course.findMany({ where, orderBy: { startsAt: "asc" }, include: { material: true } });
  const counts = await prisma.enrollment.groupBy({
    by: ["courseId"],
    where: { status: EnrollmentStatus.CONFIRMED, courseId: { in: courses.map((course) => course.id) } },
    _count: { _all: true },
  });
  const countMap = new Map(counts.map((item) => [item.courseId, item._count._all]));
  return courses.map((course) => courseDto(course, countMap.get(course.id) ?? 0));
}

export async function getCourse(actor: SessionActor | null, id: string) {
  const course = await prisma.course.findUnique({ where: { id }, include: { material: true } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const staff = actor && (actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER);
  if (!staff && course.status === CourseStatus.DRAFT) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  }
  return courseDto(course, await confirmedCount(id));
}

export async function saveCourse(actor: SessionActor, input: CourseWrite, id?: string) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  const current = id ? await prisma.course.findUnique({ where: { id } }) : null;
  if (id && !current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  if (current && input.expectedVersion !== undefined && current.version !== input.expectedVersion) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "課程已被更新，請重新載入");
  }
  const count = current ? await confirmedCount(current.id) : 0;
  const issues = validateCourseDraft({ ...input, hasVideo: Boolean(current?.videoFileId), location: input.delivery === CourseDelivery.ONLINE ? "" : input.location }, count);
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
    youtubeUrl: input.youtubeUrl,
    location: input.delivery === CourseDelivery.ONLINE ? "" : input.location,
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
  return courseDto(saved, count);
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
  return courseDto((await prisma.course.findUnique({ where: { id }, include: { material: true } }))!, await confirmedCount(id));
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
  return courseDto((await prisma.course.findUnique({ where: { id }, include: { material: true } }))!, await confirmedCount(id));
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
    const confirmed = await tx.enrollment.count({ where: { courseId, status: EnrollmentStatus.CONFIRMED } });
    const decision = canEnroll({
      status: course.status,
      registrationOpensAt: course.registrationOpensAt.toISOString(),
      registrationClosesAt: course.registrationClosesAt.toISOString(),
      capacity: course.capacity,
      confirmedCount: existing?.status === EnrollmentStatus.CONFIRMED ? confirmed - 1 : confirmed,
      nowIso: new Date().toISOString(),
      existingStatus: existing?.status ?? null,
    });
    if (!decision.ok) {
      throw new ApiError(decision.code === "COURSE_FULL" ? 409 : 400, decision.code === "COURSE_FULL" ? ErrorCodes.COURSE_FULL : ErrorCodes.VALIDATION_ERROR, decision.message);
    }
    if (existing) {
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
  await prisma.enrollment.update({
    where: { id: enrollment.id },
    data: { status: EnrollmentStatus.CANCELLED, cancelledAt: new Date(), version: { increment: 1 } },
  });
  return mapEnrollment(enrollment.id);
}

export async function updateAttendance(actor: SessionActor, enrollmentId: string, input: { expectedVersion: number; attendanceStatus: AttendanceStatus; attendedMinutes: number }) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有出席登錄權限");
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!enrollment) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到報名");
  if (enrollment.course.delivery === CourseDelivery.ONLINE) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "線上課程以觀看時間計算通過，不能改出席");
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
  return courseDto((await prisma.course.findUnique({ where: { id }, include: { material: true } }))!, await confirmedCount(id));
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
  const passCount = courseQuizPassCountForDraw(input.drawCount, policy.courseQuizDrawCount, policy.courseQuizPassCount);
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
