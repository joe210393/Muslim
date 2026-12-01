import {
  ErrorCodes,
  NotificationType,
  courseQuizPassCountForDraw,
  drawRandomQuestions,
  quizMailEnterSchema,
  quizMailInviteSendSchema,
  quizMailStartSchema,
  quizMailSubmitSchema,
  quizPassedByCount,
  scoreBasicQuiz,
  sha256Hex,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import { QuizMailPurpose, UserRole } from "@mf/db/enums";
import { randomBytes } from "node:crypto";
import { getEnv, publicSiteBaseUrl } from "../../config/env";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { assertFeature } from "../platform/access";
import { assertServiceUnlocked } from "../payments/service";
import { deliverNotification } from "../notifications/mailer";

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function presentQuestion(row: { id: string; prompt: string; options: Prisma.JsonValue; sortOrder: number }) {
  return { id: row.id, prompt: row.prompt, options: row.options as string[], sortOrder: row.sortOrder };
}

function inviteStatus(row: {
  expiresAt: Date;
  submittedAt: Date | null;
  startedAt: Date | null;
  enteredAt: Date | null;
}) {
  if (row.submittedAt) return "SUBMITTED" as const;
  if (row.expiresAt.getTime() < Date.now()) return "EXPIRED" as const;
  if (row.startedAt) return "IN_PROGRESS" as const;
  if (row.enteredAt) return "ENTERED" as const;
  return "SENT" as const;
}

function presentInvite(row: {
  id: string;
  purpose: QuizMailPurpose;
  recipientEmail: string;
  drawCount: number;
  passCountSnapshot: number;
  nameZh: string;
  nameEn: string;
  passed: boolean;
  correctCount: number;
  expiresAt: Date;
  submittedAt: Date | null;
  startedAt: Date | null;
  enteredAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    purpose: row.purpose,
    recipientEmail: row.recipientEmail,
    drawCount: row.drawCount,
    passCount: row.passCountSnapshot,
    nameZh: row.nameZh,
    nameEn: row.nameEn,
    passed: row.passed,
    correctCount: row.correctCount,
    status: inviteStatus(row),
    expiresAt: row.expiresAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadInviteByToken(token: string) {
  const tokenHash = await sha256Hex(token);
  return prisma.quizMailInvite.findUnique({ where: { tokenHash } });
}

function assertEmailMatch(inviteEmail: string, inputEmail: string) {
  if (normalizeEmail(inviteEmail) !== normalizeEmail(inputEmail)) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "Email 與邀請信不符，請用收到測驗信的信箱");
  }
}

/** 管理員＝線下課邀請；業者＝公司內部線上課邀請。 */
async function resolveQuizMailScope(actor: SessionActor) {
  if (actor.role === UserRole.APPLICANT) {
    if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
    await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能邀請學員測驗");
    return { purpose: QuizMailPurpose.ONLINE, organizationId: actor.organizationId };
  }
  await assertFeature(actor, "training.manage");
  return { purpose: QuizMailPurpose.OFFLINE, organizationId: null as string | null };
}

export async function listQuizMailInvites(actor: SessionActor) {
  const scope = await resolveQuizMailScope(actor);
  const rows = await prisma.quizMailInvite.findMany({
    where: scope.purpose === QuizMailPurpose.ONLINE
      ? { purpose: QuizMailPurpose.ONLINE, organizationId: scope.organizationId! }
      : { purpose: QuizMailPurpose.OFFLINE },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map(presentInvite);
}

export async function sendQuizMailInvites(actor: SessionActor, body: unknown) {
  const scope = await resolveQuizMailScope(actor);
  const input = quizMailInviteSendSchema.parse(body);
  const emails = [...new Set(input.emails.map(normalizeEmail))];
  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");
  const bankCount = await prisma.courseQuestion.count({ where: { isActive: true } });
  if (bankCount < input.drawCount) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `一般課題庫至少需要 ${input.drawCount} 題才能寄出測驗連結`);
  }
  const passCount = courseQuizPassCountForDraw(input.drawCount, policy.courseQuizDrawCount, policy.courseQuizPassCount);
  const env = getEnv();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const results: Array<{ email: string; demoInviteUrl?: string }> = [];
  const offline = scope.purpose === QuizMailPurpose.OFFLINE;
  const subject = offline ? "【教育訓練】線下測驗連結" : "【教育訓練】線上測驗連結";
  const intro = offline
    ? `請在 7 天內開啟下列連結參加測驗（隨機 ${input.drawCount} 題，答對 ${passCount} 題及格）。`
    : `請在 7 天內開啟下列連結參加測驗（隨機 ${input.drawCount} 題，答對 ${passCount} 題及格）。`;
  const site = publicSiteBaseUrl(env);
  for (const email of emails) {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = await sha256Hex(token);
    await prisma.quizMailInvite.create({
      data: {
        tokenHash,
        purpose: scope.purpose,
        organizationId: scope.organizationId,
        recipientEmail: email,
        drawCount: input.drawCount,
        passCountSnapshot: passCount,
        expiresAt,
        createdById: actor.id,
      },
    });
    const inviteUrl = `${site}/quiz/${encodeURIComponent(token)}`;
    const bodyText = [
      "您好：",
      "",
      intro,
      "進入後請輸入本信箱，並填寫中文／英文姓名後開始作答。不必另外註冊。",
      inviteUrl,
      "",
      "若無法點擊，請複製完整網址到瀏覽器。",
    ].join("\n");
    const job = await prisma.notificationJob.create({
      data: {
        dedupeKey: `quiz-mail:${scope.purpose}:${email}:${tokenHash.slice(0, 12)}`,
        type: NotificationType.QUIZ_INVITE,
        recipientEmail: email,
        status: "PENDING",
        subject,
        body: bodyText,
      },
    });
    await deliverNotification(env, job.id, bodyText);
    results.push({
      email,
      demoInviteUrl: env.APP_ENV === "local" ? inviteUrl : undefined,
    });
  }
  return {
    sent: results.length,
    purpose: scope.purpose,
    drawCount: input.drawCount,
    passCount,
    expiresAt: expiresAt.toISOString(),
    items: results,
  };
}

export async function publicQuizMailPreview(token: string) {
  const invite = await loadInviteByToken(token);
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "測驗連結無效");
  const status = inviteStatus(invite);
  const email = invite.recipientEmail;
  const at = email.indexOf("@");
  const masked = at > 1 ? `${email[0]}***${email.slice(at)}` : "***";
  return {
    status,
    purpose: invite.purpose,
    drawCount: invite.drawCount,
    passCount: invite.passCountSnapshot,
    expiresAt: invite.expiresAt.toISOString(),
    maskedEmail: masked,
    passed: invite.passed,
    nameZh: invite.nameZh || null,
    nameEn: invite.nameEn || null,
  };
}

export async function publicQuizMailEnter(token: string, body: unknown) {
  const input = quizMailEnterSchema.parse(body);
  const invite = await loadInviteByToken(token);
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "測驗連結無效");
  if (invite.expiresAt.getTime() < Date.now() && !invite.submittedAt) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "測驗連結已過期");
  }
  assertEmailMatch(invite.recipientEmail, input.email);
  if (!invite.enteredAt) {
    await prisma.quizMailInvite.update({ where: { id: invite.id }, data: { enteredAt: new Date() } });
  }
  return {
    ok: true,
    purpose: invite.purpose,
    drawCount: invite.drawCount,
    passCount: invite.passCountSnapshot,
    submitted: Boolean(invite.submittedAt),
    passed: invite.passed,
    nameZh: invite.nameZh,
    nameEn: invite.nameEn,
    hasStarted: Boolean(invite.startedAt && !invite.submittedAt),
  };
}

export async function publicQuizMailStart(token: string, body: unknown) {
  const input = quizMailStartSchema.parse(body);
  const invite = await loadInviteByToken(token);
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "測驗連結無效");
  if (invite.submittedAt) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這份測驗已交卷");
  if (invite.expiresAt.getTime() < Date.now()) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "測驗連結已過期");
  assertEmailMatch(invite.recipientEmail, input.email);

  if (invite.startedAt) {
    const drawnIds = invite.drawnQuestionIds as string[];
    const rows = await prisma.courseQuestion.findMany({ where: { id: { in: drawnIds } } });
    const ordered = drawnIds.map((id) => rows.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
    return {
      drawCount: invite.drawCount,
      passCount: invite.passCountSnapshot,
      nameZh: invite.nameZh,
      nameEn: invite.nameEn,
      questions: ordered.map(presentQuestion),
    };
  }

  const bank = await prisma.courseQuestion.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  if (bank.length < invite.drawCount) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `題庫不足（需要 ${invite.drawCount} 題）`);
  }
  const drawn = drawRandomQuestions(bank, invite.drawCount);
  const updated = await prisma.quizMailInvite.update({
    where: { id: invite.id },
    data: {
      nameZh: input.nameZh,
      nameEn: input.nameEn,
      enteredAt: invite.enteredAt ?? new Date(),
      startedAt: new Date(),
      drawnQuestionIds: drawn.map((item) => item.id),
    },
  });
  return {
    drawCount: updated.drawCount,
    passCount: updated.passCountSnapshot,
    nameZh: updated.nameZh,
    nameEn: updated.nameEn,
    questions: drawn.map(presentQuestion),
  };
}

export async function publicQuizMailSubmit(token: string, body: unknown) {
  const parsed = quizMailSubmitSchema.parse(body);
  const invite = await loadInviteByToken(token);
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "測驗連結無效");
  if (invite.submittedAt) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這份測驗已交卷");
  if (!invite.startedAt) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先開始測驗");
  assertEmailMatch(invite.recipientEmail, parsed.email);
  const drawnIds = invite.drawnQuestionIds as string[];
  if (parsed.answers.length !== drawnIds.length || !drawnIds.every((id) => parsed.answers.some((answer) => answer.questionId === id))) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請答完本次抽出的全部題目");
  }
  const rows = await prisma.courseQuestion.findMany({ where: { id: { in: drawnIds } } });
  const scored = scoreBasicQuiz(
    rows.map((item) => ({ id: item.id, correctIndex: item.correctIndex, options: item.options as string[] })),
    parsed.answers,
  );
  const passed = quizPassedByCount(scored.correct, invite.passCountSnapshot);
  const now = new Date();
  await prisma.quizMailInvite.update({
    where: { id: invite.id },
    data: {
      correctCount: scored.correct,
      passed,
      answers: parsed.answers,
      submittedAt: now,
    },
  });
  return {
    passed,
    correctCount: scored.correct,
    drawCount: invite.drawCount,
    nameZh: invite.nameZh,
    nameEn: invite.nameEn,
  };
}
