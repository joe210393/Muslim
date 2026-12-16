import {
  ErrorCodes,
  NotificationType,
  TRAINING_GENERAL_CATEGORY_ID,
  TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY,
  resolveInvitePassCount,
  drawRandomQuestions,
  planWizardCardById,
  quizMailAssembledSchema,
  quizMailEnterSchema,
  quizMailInviteSendSchema,
  quizMailStartSchema,
  quizMailSubmitSchema,
  quizPassedByCount,
  scoreBasicQuiz,
  sha256Hex,
  trainingTrackLabels,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import { QuizMailPurpose, TrainingTrack, UserRole } from "@mf/db/enums";
import { randomBytes } from "node:crypto";
import { getEnv, publicSiteBaseUrl, repoRoot } from "../../config/env";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { assertFeature } from "../platform/access";
import { assertServiceUnlocked, organizationServiceUnlocked } from "../payments/service";
import { deliverNotification } from "../notifications/mailer";
import { renderTrainingProofPdf } from "./training-proof-pdf";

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
  track: TrainingTrack;
  wizardCardId?: string | null;
  recipientEmail: string;
  drawCount: number;
  passCountSnapshot: number;
  nameZh: string;
  nameEn: string;
  passed: boolean;
  correctCount: number;
  assembled: boolean;
  certificateNo: string | null;
  certificateIssuedAt: Date | null;
  expiresAt: Date;
  submittedAt: Date | null;
  startedAt: Date | null;
  enteredAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    purpose: row.purpose,
    track: row.track,
    wizardCardId: row.wizardCardId ?? null,
    wizardCardLabel: row.wizardCardId ? (planWizardCardById(row.wizardCardId)?.name ?? row.wizardCardId) : null,
    recipientEmail: row.recipientEmail,
    drawCount: row.drawCount,
    passCount: row.passCountSnapshot,
    nameZh: row.nameZh,
    nameEn: row.nameEn,
    passed: row.passed,
    correctCount: row.correctCount,
    assembled: row.assembled,
    certificateNo: row.certificateNo,
    certificateIssuedAt: row.certificateIssuedAt?.toISOString() ?? null,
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

async function loadScopedInvite(actor: SessionActor, inviteId: string) {
  const scope = await resolveQuizMailScope(actor);
  const invite = await prisma.quizMailInvite.findUnique({ where: { id: inviteId } });
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到測驗邀請");
  if (invite.purpose !== scope.purpose) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有這筆邀請的權限");
  if (scope.purpose === QuizMailPurpose.ONLINE && invite.organizationId !== scope.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有這筆邀請的權限");
  }
  return invite;
}

function nextCertificateNo(track: TrainingTrack) {
  const prefix = track === TrainingTrack.ADVANCED ? "MF-ADV" : "MF-BASIC";
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replaceAll("-", "");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${day}-${suffix}`;
}

export async function listQuizMailInvites(actor: SessionActor, track?: TrainingTrack) {
  if (actor.role === UserRole.APPLICANT) {
    if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
    const unlocked = await organizationServiceUnlocked(actor.organizationId);
    // 登入側欄會查邀請清單；未開通時回空陣列，不要 403。
    if (!unlocked) return [];
  }
  const scope = await resolveQuizMailScope(actor);
  const rows = await prisma.quizMailInvite.findMany({
    where: {
      ...(scope.purpose === QuizMailPurpose.ONLINE
        ? { purpose: QuizMailPurpose.ONLINE, organizationId: scope.organizationId! }
        : { purpose: QuizMailPurpose.OFFLINE }),
      ...(track ? { track } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map(presentInvite);
}

export async function sendQuizMailInvites(actor: SessionActor, body: unknown) {
  const scope = await resolveQuizMailScope(actor);
  const input = quizMailInviteSendSchema.parse(body);
  const emails = [...new Set(input.emails.map(normalizeEmail))];
  const categoryLabel = planWizardCardById(input.wizardCardId)?.name ?? input.wizardCardId;
  if (scope.purpose === QuizMailPurpose.ONLINE) {
    if (emails.length > TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `每一驗證類別最多邀請 ${TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY} 人`);
    }
    const existing = await prisma.quizMailInvite.count({
      where: {
        purpose: QuizMailPurpose.ONLINE,
        organizationId: scope.organizationId!,
        track: input.track,
        wizardCardId: input.wizardCardId,
      },
    });
    if (existing + emails.length > TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY) {
      throw new ApiError(
        400,
        ErrorCodes.VALIDATION_ERROR,
        `「${categoryLabel}」${trainingTrackLabels[input.track].label}測驗已邀請 ${existing} 人，本次再加 ${emails.length} 人會超過上限 ${TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY}`,
      );
    }
  }
  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");
  const bankCount = await prisma.courseQuestion.count({
    where: {
      isActive: true,
      AND: [
        { OR: [{ track: input.track }, { track: TrainingTrack.BASIC }] },
        {
          OR: [
            { wizardCardId: input.wizardCardId },
            { wizardCardId: TRAINING_GENERAL_CATEGORY_ID },
            { wizardCardId: null },
          ],
        },
      ],
    },
  });
  if (bankCount < input.drawCount) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `「${categoryLabel}」${trainingTrackLabels[input.track].label}題庫至少需要 ${input.drawCount} 題才能寄出測驗連結`);
  }
  const passCount = resolveInvitePassCount(
    input.drawCount,
    policy.courseQuizDrawCount,
    policy.courseQuizPassCount,
    input.passCount,
  );
  const env = getEnv();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const results: Array<{ email: string; demoInviteUrl?: string }> = [];
  const trackLabel = trainingTrackLabels[input.track].label;
  const offline = scope.purpose === QuizMailPurpose.OFFLINE;
  const subject = offline ? `【教育訓練】${categoryLabel}${trackLabel}線下測驗連結` : `【教育訓練】${categoryLabel}${trackLabel}線上測驗連結`;
  const intro = `請在 7 天內開啟下列連結參加「${categoryLabel}」${trackLabel}測驗（隨機 ${input.drawCount} 題，答對 ${passCount} 題及格）。`;
  const site = publicSiteBaseUrl(env);
  for (const email of emails) {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = await sha256Hex(token);
    await prisma.quizMailInvite.create({
      data: {
        tokenHash,
        purpose: scope.purpose,
        track: input.track,
        wizardCardId: input.wizardCardId,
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
        dedupeKey: `quiz-mail:${scope.purpose}:${input.track}:${input.wizardCardId}:${email}:${tokenHash.slice(0, 12)}`,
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
    track: input.track,
    wizardCardId: input.wizardCardId,
    drawCount: input.drawCount,
    passCount,
    expiresAt: expiresAt.toISOString(),
    items: results,
  };
}

/** 課後學員名單附帶考題：不受線上測驗每類 5 人上限限制。 */
export async function createCourseRosterQuizInvite(input: {
  createdById: string;
  organizationId: string;
  email: string;
  track: TrainingTrack;
  wizardCardId: string;
  drawCount: number;
  passCount: number;
}): Promise<{ inviteUrl: string; demoInviteUrl?: string }> {
  const env = getEnv();
  const email = normalizeEmail(input.email);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await prisma.quizMailInvite.create({
    data: {
      tokenHash,
      purpose: QuizMailPurpose.ONLINE,
      track: input.track,
      wizardCardId: input.wizardCardId,
      organizationId: input.organizationId,
      recipientEmail: email,
      drawCount: input.drawCount,
      passCountSnapshot: input.passCount,
      expiresAt,
      createdById: input.createdById,
    },
  });
  const inviteUrl = `${publicSiteBaseUrl(env)}/quiz/${encodeURIComponent(token)}`;
  return {
    inviteUrl,
    demoInviteUrl: env.APP_ENV === "local" ? inviteUrl : undefined,
  };
}

export async function setQuizMailAssembled(actor: SessionActor, inviteId: string, body: unknown) {
  const input = quizMailAssembledSchema.parse(body);
  const invite = await loadScopedInvite(actor, inviteId);
  const updated = await prisma.quizMailInvite.update({
    where: { id: invite.id },
    data: { assembled: input.assembled },
  });
  return presentInvite(updated);
}

async function sendQuizCertificateMail(invite: {
  id: string;
  track: TrainingTrack;
  wizardCardId: string | null;
  nameZh: string | null;
  nameEn: string | null;
  recipientEmail: string;
  correctCount: number | null;
  drawCount: number;
  certificateNo: string;
  certificateIssuedAt: Date;
}) {
  const trackLabel = trainingTrackLabels[invite.track].label;
  const categoryLabel = invite.wizardCardId ? (planWizardCardById(invite.wizardCardId)?.name ?? invite.wizardCardId) : "";
  const proofLabel = invite.track === TrainingTrack.ADVANCED ? "證書" : "證明";
  const name = invite.nameZh || invite.nameEn || invite.recipientEmail;
  const issuedOn = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(invite.certificateIssuedAt);
  const bodyText = [
    "您好：",
    "",
    `您已通過${categoryLabel ? `「${categoryLabel}」` : ""}${trackLabel}線上測驗，特此核發${proofLabel}。`,
    "",
    `${proofLabel}編號：${invite.certificateNo}`,
    `姓名：${name}`,
    `英文姓名：${invite.nameEn || "—"}`,
    `課程軌：${trackLabel}`,
    ...(categoryLabel ? [`驗證類別：${categoryLabel}`] : []),
    `核發日：${issuedOn}`,
    "",
    `${proofLabel} PDF 已附於本信，請妥善保存。`,
  ].join("\n");
  const pdf = await renderTrainingProofPdf(repoRoot(), {
    title: proofLabel,
    proofLabel,
    certificateNo: invite.certificateNo,
    nameZh: invite.nameZh || name,
    nameEn: invite.nameEn || undefined,
    categoryLabel: categoryLabel || undefined,
    trackLabel,
    issuedOn,
    lines: [`成績：${invite.correctCount ?? 0}/${invite.drawCount}`],
  });
  const dedupeKey = `quiz-cert:${invite.id}:${invite.certificateNo}`;
  const existing = await prisma.notificationJob.findUnique({ where: { dedupeKey } });
  const env = getEnv();
  const job = existing
    ? await prisma.notificationJob.update({
        where: { id: existing.id },
        data: {
          status: "PENDING",
          lastErrorCode: null,
          subject: `【教育訓練】${categoryLabel || trackLabel}${proofLabel}核發通知（${invite.certificateNo}）`,
          body: bodyText,
        },
      })
    : await prisma.notificationJob.create({
        data: {
          dedupeKey,
          type: NotificationType.QUIZ_CERTIFICATE,
          recipientEmail: invite.recipientEmail,
          status: "PENDING",
          subject: `【教育訓練】${categoryLabel || trackLabel}${proofLabel}核發通知（${invite.certificateNo}）`,
          body: bodyText,
        },
      });
  await deliverNotification(env, job.id, bodyText, [
    { filename: `${invite.certificateNo}.pdf`, content: pdf, contentType: "application/pdf" },
  ]);
}

async function issueQuizMailCertificateForInvite(inviteId: string, issuedById: string) {
  const invite = await prisma.quizMailInvite.findUnique({ where: { id: inviteId } });
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到測驗邀請");
  if (!invite.passed || !invite.submittedAt) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "僅能對測驗通過者核發證書");
  }
  if (invite.certificateIssuedAt && invite.certificateNo) {
    // 已核發過：若先前寄信失敗／未寄出，允許再按一次重寄
    const job = await prisma.notificationJob.findUnique({
      where: { dedupeKey: `quiz-cert:${invite.id}:${invite.certificateNo}` },
    });
    if (!job || job.status === "FAILED" || job.status === "PENDING") {
      await sendQuizCertificateMail({
        ...invite,
        certificateNo: invite.certificateNo,
        certificateIssuedAt: invite.certificateIssuedAt,
      });
    }
    return presentInvite(invite);
  }
  const certificateNo = nextCertificateNo(invite.track);
  const now = new Date();
  const updated = await prisma.quizMailInvite.update({
    where: { id: invite.id },
    data: {
      certificateNo,
      certificateIssuedAt: now,
      certificateIssuedById: issuedById,
    },
  });
  await sendQuizCertificateMail({
    ...updated,
    certificateNo,
    certificateIssuedAt: now,
  });
  return presentInvite(updated);
}

export async function issueQuizMailCertificate(actor: SessionActor, inviteId: string) {
  await loadScopedInvite(actor, inviteId);
  return issueQuizMailCertificateForInvite(inviteId, actor.id);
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
    track: invite.track,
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
    track: invite.track,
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

  const bank = await prisma.courseQuestion.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ track: invite.track }, { track: TrainingTrack.BASIC }] },
        {
          OR: [
            ...(invite.wizardCardId ? [{ wizardCardId: invite.wizardCardId }] : []),
            { wizardCardId: TRAINING_GENERAL_CATEGORY_ID },
            { wizardCardId: null },
          ],
        },
      ],
    },
    orderBy: { sortOrder: "asc" },
  });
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
  if (passed) {
    try {
      await issueQuizMailCertificateForInvite(invite.id, invite.createdById);
    } catch {
      // 核發失敗不擋交卷；業者／管理員仍可手動核發。
    }
  }
  return {
    passed,
    correctCount: scored.correct,
    drawCount: invite.drawCount,
    nameZh: invite.nameZh,
    nameEn: invite.nameEn,
  };
}
