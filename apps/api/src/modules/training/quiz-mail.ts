import {
  ErrorCodes,
  NotificationType,
  TRAINING_GENERAL_CATEGORY_ID,
  drawRandomQuestions,
  planWizardCardById,
  examRosterWriteSchema,
  paymentApplicantSnapshotSchema,
  quizProofCategoryName,
  quizProofCategoryOrder,
  quizProofDedupeKey,
  quizProofDisplayName,
  quizMailAssembledSchema,
  quizMailEnterSchema,
  quizMailInviteSendSchema,
  quizMailRetakeSendSchema,
  quizMailCopyLinkSchema,
  examRosterRoleLabel,
  extraInviteQuota,
  extraRosterMembers,
  findInvitesForMember,
  requiredRosterMembers,
  rosterHasStableIds,
  normalizeRosterEmail,
  type ExamRosterMember,
  officialExamBlockReason,
  quizMailStartSchema,
  quizMailSubmitSchema,
  quizCopyLinkAction,
  latestOpenQuizCopyInvite,
  quizPassedByCount,
  resolveInvitePassCount,
  scoreBasicQuiz,
  sha256Hex,
  trainingTrackLabels,
} from "@mf/contracts";
import {
  applicantCaseInviteQuotaError,
  generalBankInsufficientMessage,
  isVerificationExamCategory,
  quizInviteLearningCompleted,
  resolveApplicantExamCase,
  resolveQuizMailSendRules,
  verificationBankInsufficientMessage,
  wizardCardFromPaidPlan,
  type PaidExamCase,
} from "./quiz-mail-rules";
import { prisma, type Prisma } from "@mf/db/server";
import { CourseDelivery, PlanKind, QuizMailPurpose, TrainingTrack, UserRole } from "@mf/db/enums";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { getEnv, publicSiteBaseUrl, repoRoot } from "../../config/env";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { createStorage, type StorageAdapter } from "../../storage/storage";
import { assertFeature } from "../platform/access";
import { assertServiceUnlocked, organizationServiceUnlocked } from "../payments/service";
import { assertRosterEmailsUnique } from "./roster-sync";
import { deliverNotification } from "../notifications/mailer";
import { renderTrainingProofPdf } from "./training-proof-pdf";
import {
  assertQuizCopySiteUrl,
  isQuizCopyToken,
  issueQuizCopyToken,
  quizCopyExpiryMatches,
  readQuizCopyToken,
} from "./quiz-mail-copy-token";

function quizProofStorage(): StorageAdapter {
  return createStorage(path.resolve(repoRoot(), getEnv().UPLOAD_ROOT));
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

async function inviteMailFailed(recipientEmail: string, tokenHash: string) {
  const job = await prisma.notificationJob.findFirst({
    where: {
      type: NotificationType.QUIZ_INVITE,
      recipientEmail,
      dedupeKey: { endsWith: tokenHash.slice(0, 12) },
    },
    orderBy: { createdAt: "desc" },
    select: { status: true },
  });
  return job?.status === "FAILED";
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
  applicationId?: string | null;
  paymentId?: string | null;
  recipientEmail: string;
  rosterMemberId?: string | null;
  roleKey?: string | null;
  requiredSeat?: boolean;
  attemptNo?: number;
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
    assembled: row.assembled,
    certificateNo: row.certificateNo,
    certificateIssuedAt: row.certificateIssuedAt?.toISOString() ?? null,
    /** Email 測驗通過或已核發測驗證明／證書。這不是案件驗證證書 certificateIssued。 */
    learningCompleted: quizInviteLearningCompleted(row),
    status: inviteStatus(row),
    expiresAt: row.expiresAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadInviteByToken(token: string) {
  if (isQuizCopyToken(token)) {
    const parsed = readQuizCopyToken(token, getEnv().SESSION_SECRET);
    if (!parsed) return null;
    const invite = await prisma.quizMailInvite.findUnique({ where: { id: parsed.inviteId } });
    if (!invite || !quizCopyExpiryMatches(invite.expiresAt, parsed.exp)) return null;
    return invite;
  }
  const tokenHash = await sha256Hex(token);
  return prisma.quizMailInvite.findUnique({ where: { tokenHash } });
}

function quizCopyInviteUrl(invite: { id: string; expiresAt: Date }) {
  const env = getEnv();
  let site: string;
  try {
    site = assertQuizCopySiteUrl(publicSiteBaseUrl(env), env.APP_ENV);
  } catch (reason) {
    throw new ApiError(500, ErrorCodes.VALIDATION_ERROR, reason instanceof Error ? reason.message : "測驗連結必須使用正式網站網址");
  }
  return `${site}/quiz/${encodeURIComponent(issueQuizCopyToken(invite.id, invite.expiresAt, env.SESSION_SECRET))}`;
}

async function assertOfficialExamInviteStillOpen(invite: {
  purpose: QuizMailPurpose;
  paymentId: string | null;
  organizationId: string | null;
  rosterMemberId?: string | null;
  recipientEmail?: string | null;
}) {
  if (invite.purpose !== QuizMailPurpose.ONLINE || !invite.paymentId || !invite.organizationId) return;
  const paidCases = await loadOrganizationPaidExamCases(invite.organizationId);
  const examCase = paidCases.find((item) => item.paymentId === invite.paymentId);
  if (!examCase) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "本案尚未建立申請，不能邀請正式考試");
  if (examCase.applicationStatus === "NEED_SUPPLEMENT" || examCase.applicationStatus === "SUPPLEMENT_REVIEW") {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "本案正在補件，不能邀請正式考試");
  }
  if (!invite.rosterMemberId) return;
  const payment = await prisma.paymentRecord.findUnique({ where: { id: invite.paymentId }, select: { applicantSnapshot: true } });
  const roster = examRosterFromSnapshot(payment?.applicantSnapshot);
  const member = roster.find((row) => row.id === invite.rosterMemberId);
  if (!member) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "測驗連結已過期");
  if (invite.recipientEmail && normalizeRosterEmail(member.email) !== normalizeRosterEmail(invite.recipientEmail)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "測驗連結已過期");
  }
}

function examBankWhere(track: TrainingTrack, wizardCardId: string): Prisma.CourseQuestionWhereInput {
  const trackFilter: Prisma.CourseQuestionWhereInput = {
    OR: [{ track }, { track: TrainingTrack.BASIC }],
  };
  if (isVerificationExamCategory(wizardCardId)) {
    return {
      isActive: true,
      AND: [trackFilter, { wizardCardId }],
    };
  }
  return {
    isActive: true,
    AND: [
      trackFilter,
      { OR: [{ wizardCardId: TRAINING_GENERAL_CATEGORY_ID }, { wizardCardId: null }, { wizardCardId: "" }] },
    ],
  };
}

function snapshotWizardCardId(snapshot: Prisma.JsonValue | null | undefined): string | null {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const value = (snapshot as { wizardCardId?: unknown }).wizardCardId;
  return typeof value === "string" ? value : null;
}

function examRosterFromSnapshot(snapshot: Prisma.JsonValue | null | undefined): ExamRosterMember[] {
  const parsed = paymentApplicantSnapshotSchema.safeParse(snapshot);
  return parsed.success ? (parsed.data.examRoster ?? []) : [];
}

function snapshotSource(snapshot: Prisma.JsonValue | null | undefined) {
  const parsed = paymentApplicantSnapshotSchema.safeParse(snapshot);
  return parsed.success ? parsed.data.examRosterSource : undefined;
}

type InvitePerson = ExamRosterMember & { attemptNo: number };

async function persistSnapshotRoster(paymentId: string, roster: ExamRosterMember[]) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_records WHERE id = ${paymentId}::uuid FOR UPDATE`;
    const payment = await tx.paymentRecord.findUnique({ where: { id: paymentId } });
    if (!payment) return;
    const current = payment.applicantSnapshot && typeof payment.applicantSnapshot === "object" && !Array.isArray(payment.applicantSnapshot)
      ? { ...(payment.applicantSnapshot as Record<string, unknown>) }
      : {};
    const latest = examRosterFromSnapshot(payment.applicantSnapshot);
    const required = requiredRosterMembers(latest.length ? latest : roster);
    const extrasExisting = extraRosterMembers(latest);
    const incomingExtras = extraRosterMembers(roster).filter((member) => !extrasExisting.some((row) => row.id && row.id === member.id));
    const nextExtras = [...extrasExisting, ...incomingExtras];
    const quota = extraInviteQuota(required.length);
    if (nextExtras.length > quota) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `本案加邀最多 ${quota} 人，必考人員不可被取代`);
    }
    await tx.paymentRecord.update({
      where: { id: paymentId },
      data: { applicantSnapshot: { ...current, examRoster: [...required, ...nextExtras] } },
    });
  });
}

async function applicationForPayment(payment: {
  caseNo: string | null;
  contracts: Array<{ applicationId: string | null }>;
}) {
  const linkedId = payment.contracts[0]?.applicationId ?? null;
  if (linkedId) {
    return prisma.application.findUnique({
      where: { id: linkedId },
      select: { id: true, status: true, applicationNo: true },
    });
  }
  if (!payment.caseNo) return null;
  return prisma.application.findFirst({
    where: { applicationNo: payment.caseNo },
    select: { id: true, status: true, applicationNo: true },
  });
}

async function loadOrganizationPaidExamCases(organizationId: string): Promise<PaidExamCase[]> {
  const payments = await prisma.paymentRecord.findMany({
    where: { organizationId, status: "PAID", kind: PlanKind.VERIFICATION },
    include: {
      plan: { select: { wizardCardId: true } },
      contracts: {
        where: { status: { not: "VOID" } },
        select: { applicationId: true, status: true },
        orderBy: { updatedAt: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const cases: PaidExamCase[] = [];
  for (const row of payments) {
    const wizardCardId = wizardCardFromPaidPlan({
      snapshotWizardCardId: snapshotWizardCardId(row.applicantSnapshot),
      planWizardCardId: row.plan.wizardCardId,
    });
    if (!wizardCardId) continue;
    const application = await applicationForPayment(row);
    cases.push({
      paymentId: row.id,
      applicationId: application?.id ?? row.contracts[0]?.applicationId ?? null,
      wizardCardId,
      caseNo: row.caseNo,
      applicationStatus: application?.status ?? null,
      contractStatus: row.contracts[0]?.status ?? null,
    });
  }
  return cases;
}

export async function savePaymentExamRoster(actor: SessionActor, paymentId: string, body: unknown) {
  await assertFeature(actor, "training.manage");
  const input = examRosterWriteSchema.parse(body);
  const payment = await prisma.paymentRecord.findUnique({ where: { id: paymentId } });
  if (!payment || payment.kind !== PlanKind.VERIFICATION) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到驗證案件");
  }
  if (snapshotSource(payment.applicantSnapshot) === "staff-roles") {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "新案必考名單由方案角色產生，不能改寫或替換");
  }
  const current = payment.applicantSnapshot && typeof payment.applicantSnapshot === "object" && !Array.isArray(payment.applicantSnapshot)
    ? { ...(payment.applicantSnapshot as Record<string, unknown>) }
    : {};
  const nextSnapshot = {
    ...current,
    examRoster: input.examRoster.map((member) => ({
      id: member.id,
      name: member.name.trim(),
      contact: member.contact?.trim() ?? "",
      email: member.email.trim().toLowerCase(),
      roleKey: member.roleKey,
      required: member.required,
    })),
    examRosterSource: "legacy" as const,
  };
  await prisma.paymentRecord.update({
    where: { id: payment.id },
    data: { applicantSnapshot: nextSnapshot },
  });
  return { paymentId: payment.id, examRoster: nextSnapshot.examRoster };
}

function assertBankCount(input: {
  wizardCardId: string;
  track: TrainingTrack;
  bankCount: number;
  drawCount: number;
}) {
  const categoryLabel = planWizardCardById(input.wizardCardId)?.name ?? input.wizardCardId;
  const trackLabel = trainingTrackLabels[input.track].label;
  if (input.bankCount >= input.drawCount) return;
  if (isVerificationExamCategory(input.wizardCardId)) {
    throw new ApiError(
      400,
      ErrorCodes.VALIDATION_ERROR,
      verificationBankInsufficientMessage({
        categoryLabel,
        trackLabel,
        bankCount: input.bankCount,
        drawCount: input.drawCount,
      }),
    );
  }
  throw new ApiError(
    400,
    ErrorCodes.VALIDATION_ERROR,
    generalBankInsufficientMessage({ trackLabel, bankCount: input.bankCount, drawCount: input.drawCount }),
  );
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

async function applicantOwnsInvite(organizationId: string, invite: { purpose: QuizMailPurpose; organizationId: string | null; paymentId: string | null }) {
  if (invite.purpose === QuizMailPurpose.ONLINE && invite.organizationId === organizationId) return true;
  if (invite.purpose === QuizMailPurpose.OFFLINE && invite.paymentId) {
    const payment = await prisma.paymentRecord.findUnique({
      where: { id: invite.paymentId },
      select: { organizationId: true },
    });
    return payment?.organizationId === organizationId;
  }
  return false;
}

async function loadScopedInvite(actor: SessionActor, inviteId: string) {
  const scope = await resolveQuizMailScope(actor);
  const invite = await prisma.quizMailInvite.findUnique({ where: { id: inviteId } });
  if (!invite) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到測驗邀請");
  if (scope.purpose === QuizMailPurpose.ONLINE) {
    if (!scope.organizationId || !(await applicantOwnsInvite(scope.organizationId, invite))) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有這筆邀請的權限");
    }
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
  const applicantPaymentIds = scope.purpose === QuizMailPurpose.ONLINE && scope.organizationId
    ? (await prisma.paymentRecord.findMany({
      where: { organizationId: scope.organizationId },
      select: { id: true },
    })).map((row) => row.id)
    : [];
  const rows = await prisma.quizMailInvite.findMany({
    where: {
      ...(scope.purpose === QuizMailPurpose.ONLINE
        ? {
          OR: [
            { purpose: QuizMailPurpose.ONLINE, organizationId: scope.organizationId! },
            { purpose: QuizMailPurpose.OFFLINE, paymentId: { in: applicantPaymentIds } },
          ],
        }
        : {}),
      ...(track ? { track } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return rows.map(presentInvite);
}

export async function sendQuizMailInvites(actor: SessionActor, body: unknown, options?: { retakeTargets?: InvitePerson[] }) {
  const scope = await resolveQuizMailScope(actor);
  const input = quizMailInviteSendSchema.parse(body);
  let emails = [...new Set((input.emails ?? []).map(normalizeEmail))];
  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");

  const caseBound = Boolean(input.paymentId || input.applicationId);
  if (actor.role !== UserRole.APPLICANT && caseBound) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "正式驗證考試由業者依本案名單自行邀請");
  }
  if (actor.role !== UserRole.APPLICANT && isVerificationExamCategory(input.wizardCardId) && caseBound) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "正式驗證考試由業者依本案名單自行邀請");
  }

  const paidCases = scope.purpose === QuizMailPurpose.ONLINE && scope.organizationId
    ? await loadOrganizationPaidExamCases(scope.organizationId)
    : [];
  const resolved = resolveQuizMailSendRules({
    actorKind: scope.purpose === QuizMailPurpose.ONLINE ? "applicant" : "admin",
    paidCases: scope.purpose === QuizMailPurpose.ONLINE ? paidCases : undefined,
    clientWizardCardId: input.wizardCardId,
    clientPaymentId: input.paymentId,
    clientApplicationId: input.applicationId,
    clientDrawCount: input.drawCount,
    clientPassCount: input.passCount,
    policy,
  });
  if (!resolved.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, resolved.message);
  const { wizardCardId, drawCount, passCount } = resolved;
  let boundCase: ReturnType<typeof resolveApplicantExamCase> | null = null;
  let pendingPeople: InvitePerson[] | null = null;
  if (scope.purpose === QuizMailPurpose.ONLINE) {
    boundCase = resolveApplicantExamCase({
      paidCases,
      clientPaymentId: input.paymentId,
      clientApplicationId: input.applicationId,
      clientWizardCardId: wizardCardId,
    });
    if (!boundCase.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, boundCase.message);
    const inviteBlock = officialExamBlockReason({
      applicationStatus: boundCase.examCase.applicationStatus,
      contractStatus: boundCase.examCase.contractStatus,
    });
    if (inviteBlock) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, inviteBlock);
    const payment = await prisma.paymentRecord.findUnique({ where: { id: boundCase.examCase.paymentId } });
    let roster = examRosterFromSnapshot(payment?.applicantSnapshot);
    if (roster.length === 0) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "本案尚未指定應考名單，請人工核對後再邀請");
    }
    assertRosterEmailsUnique(roster, wizardCardId);
    const required = requiredRosterMembers(roster);
    const extrasExisting = extraRosterMembers(roster);
    const extrasIncoming = (input.extraInvitees ?? []).map((member) => ({
      id: randomUUID(),
      name: member.name.trim(),
      contact: member.contact?.trim() ?? "",
      email: member.email.trim().toLowerCase(),
      roleKey: "extra" as const,
      required: false,
    }));
    if (!options?.retakeTargets?.length && extrasIncoming.length) {
      const quota = extraInviteQuota(required.length);
      if (extrasExisting.length + extrasIncoming.length > quota) {
        throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `本案加邀最多 ${quota} 人，必考人員不可被取代`);
      }
      roster = [...required, ...extrasExisting, ...extrasIncoming];
      assertRosterEmailsUnique(roster, wizardCardId);
      await persistSnapshotRoster(boundCase.examCase.paymentId, roster);
    }
    const rosterEmails = roster.map((member) => member.email.trim().toLowerCase());
    if (emails.length) {
      const unknown = emails.filter((email) => !rosterEmails.includes(email) && !extrasIncoming.some((member) => member.email === email));
      if (unknown.length) {
        throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能邀請本案必考或已加邀人員");
      }
    }
    const existingInvites = await prisma.quizMailInvite.findMany({
      where: {
        paymentId: boundCase.examCase.paymentId,
        track: input.track,
      },
      select: { recipientEmail: true, rosterMemberId: true, nameZh: true, roleKey: true, passed: true, submittedAt: true, expiresAt: true, tokenHash: true, attemptNo: true },
    });
    pendingPeople = [];
    if (options?.retakeTargets?.length) {
      pendingPeople = options.retakeTargets;
    } else for (const member of roster) {
      const rows = findInvitesForMember(existingInvites, member, roster);
      if (rows.some((row) => row.passed)) continue;
      if (rows.some((row) => row.submittedAt)) continue;
      const open = rows.filter((row) => !row.submittedAt && row.expiresAt.getTime() >= Date.now());
      if (open.length === 0) {
        pendingPeople.push({ ...member, attemptNo: (rows[0]?.attemptNo ?? 0) + 1 });
        continue;
      }
      const failedOpen = [];
      for (const row of open) {
        if (await inviteMailFailed(row.recipientEmail, row.tokenHash)) failedOpen.push(row);
      }
      if (failedOpen.length === open.length) pendingPeople.push({ ...member, attemptNo: open[0]?.attemptNo ?? 1 });
    }
    emails = pendingPeople.map((member) => member.email.trim().toLowerCase());
    if (pendingPeople.length === 0) {
      return {
        sent: 0,
        failed: 0,
        purpose: scope.purpose,
        track: input.track,
        wizardCardId,
        paymentId: boundCase.examCase.paymentId,
        applicationId: boundCase.examCase.applicationId,
        drawCount,
        passCount,
        expiresAt: new Date().toISOString(),
        items: [],
      };
    }
    const alreadyInvited = roster.filter((member) => findInvitesForMember(existingInvites, member, roster).length > 0).length;
    const newPeople = pendingPeople.filter((member) => findInvitesForMember(existingInvites, member, roster).length === 0).length;
    const quotaError = applicantCaseInviteQuotaError({
      existing: alreadyInvited,
      incoming: newPeople,
      caseLabel: boundCase.examCase.caseNo ?? undefined,
      trackLabel: trainingTrackLabels[input.track].label,
    });
    if (quotaError) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, quotaError);
  } else if (emails.length === 0) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請至少填一個 Email");
  } else if (isVerificationExamCategory(wizardCardId) && caseBound) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "正式驗證考試由業者依本案名單自行邀請");
  }

  const categoryLabel = planWizardCardById(wizardCardId)?.name ?? wizardCardId;
  const bankCount = await prisma.courseQuestion.count({
    where: examBankWhere(input.track, wizardCardId),
  });
  assertBankCount({ wizardCardId, track: input.track, bankCount, drawCount });
  const env = getEnv();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const results: Array<{ email: string; demoInviteUrl?: string }> = [];
  const failed: string[] = [];
  const trackLabel = trainingTrackLabels[input.track].label;
  const offline = scope.purpose === QuizMailPurpose.OFFLINE;
  let inviteOrganizationId = scope.organizationId;
  if (!inviteOrganizationId && boundCase?.ok) {
    const payment = await prisma.paymentRecord.findUnique({
      where: { id: boundCase.examCase.paymentId },
      select: { organizationId: true },
    });
    inviteOrganizationId = payment?.organizationId ?? null;
  }
  const subject = offline ? `【教育訓練】${categoryLabel}${trackLabel}線下測驗連結` : `【教育訓練】${categoryLabel}${trackLabel}線上測驗連結`;
  const intro = `請在 7 天內開啟下列連結參加「${categoryLabel}」${trackLabel}測驗（隨機 ${drawCount} 題，答對 ${passCount} 題及格）。`;
  const site = publicSiteBaseUrl(env);
  const sendTargets = pendingPeople ?? emails.map((email) => ({ email, name: "", contact: "", roleKey: undefined, required: false, id: undefined, attemptNo: 1 }));
  for (const target of sendTargets) {
    const email = target.email.trim().toLowerCase();
    const token = randomBytes(32).toString("base64url");
    const tokenHash = await sha256Hex(token);
    await prisma.quizMailInvite.create({
      data: {
        tokenHash,
        purpose: scope.purpose,
        track: input.track,
        wizardCardId,
        organizationId: inviteOrganizationId,
        applicationId: boundCase?.ok ? boundCase.examCase.applicationId : (input.applicationId ?? null),
        paymentId: boundCase?.ok ? boundCase.examCase.paymentId : (input.paymentId ?? null),
        recipientEmail: email,
        rosterMemberId: target.id ?? null,
        roleKey: target.roleKey ?? null,
        requiredSeat: Boolean(target.required),
        attemptNo: target.attemptNo ?? 1,
        nameZh: target.name ?? "",
        drawCount,
        passCountSnapshot: passCount,
        expiresAt,
        createdById: actor.id,
      },
    });
    const inviteUrl = `${site}/quiz/${encodeURIComponent(token)}`;
    const roleLabel = target.roleKey ? examRosterRoleLabel(target.roleKey, wizardCardId) : "";
    const who = [target.name, roleLabel].filter(Boolean).join("／");
    const bodyText = [
      "您好：",
      "",
      who ? `應考人：${who}` : "",
      intro,
      "進入後請輸入本信箱，並填寫中文／英文姓名後開始作答。不必另外註冊。同一案件每位應考人須使用不同信箱；若信箱收到多封信，請依案件與應考人分別作答。",
      inviteUrl,
      "",
      "若無法點擊，請複製完整網址到瀏覽器。",
    ].filter((line, index, all) => line !== "" || all[index - 1] !== "").join("\n");
    const job = await prisma.notificationJob.create({
      data: {
        dedupeKey: `quiz-mail:${scope.purpose}:${input.track}:${wizardCardId}:${target.id ?? email}:${tokenHash.slice(0, 12)}`,
        type: NotificationType.QUIZ_INVITE,
        recipientEmail: email,
        status: "PENDING",
        subject,
        body: bodyText,
      },
    });
    await deliverNotification(env, job.id, bodyText);
    const delivered = await prisma.notificationJob.findUnique({ where: { id: job.id }, select: { status: true } });
    if (delivered?.status === "FAILED") {
      failed.push(email);
      continue;
    }
    results.push({
      email,
      demoInviteUrl: env.APP_ENV === "local" ? inviteUrl : undefined,
    });
  }
  return {
    sent: results.length,
    failed: failed.length,
    purpose: scope.purpose,
    track: input.track,
    wizardCardId,
    paymentId: boundCase?.ok ? boundCase.examCase.paymentId : (input.paymentId ?? null),
    applicationId: boundCase?.ok ? boundCase.examCase.applicationId : (input.applicationId ?? null),
    drawCount,
    passCount,
    expiresAt: expiresAt.toISOString(),
    items: results,
  };
}

export async function sendQuizMailRetakes(actor: SessionActor, body: unknown) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以發送本案補考邀請");
  }
  const input = quizMailRetakeSendSchema.parse(body);
  const paidCases = await loadOrganizationPaidExamCases(actor.organizationId);
  const boundCase = resolveApplicantExamCase({
    paidCases,
    clientPaymentId: input.paymentId,
    clientApplicationId: input.applicationId,
  });
  if (!boundCase.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, boundCase.message);
  const retakeBlock = officialExamBlockReason({
    applicationStatus: boundCase.examCase.applicationStatus,
    contractStatus: boundCase.examCase.contractStatus,
  });
  if (retakeBlock) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, retakeBlock);
  const payment = await prisma.paymentRecord.findUnique({ where: { id: boundCase.examCase.paymentId } });
  const roster = examRosterFromSnapshot(payment?.applicantSnapshot);
  if (!roster.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "本案尚未指定應考名單，請人工核對後再邀請");
  assertRosterEmailsUnique(roster, boundCase.examCase.wizardCardId);
  const existingInvites = await prisma.quizMailInvite.findMany({
    where: { paymentId: boundCase.examCase.paymentId, track: input.track },
    orderBy: { createdAt: "desc" },
  });
  const requested = new Set(input.rosterMemberIds);
  const requestedInvites = new Set(input.inviteIds);
  const targets: InvitePerson[] = [];
  for (const member of roster) {
    const rows = findInvitesForMember(existingInvites, member, roster);
    const latest = rows[0];
    const selected = (member.id && requested.has(member.id))
      || (latest && requestedInvites.has(latest.id))
      || (requested.size === 0 && requestedInvites.size === 0);
    if (!selected) continue;
    if (rows.some((row) => row.passed)) continue;
    const failed = rows.some((row) => row.submittedAt && !row.passed);
    if (!failed) continue;
    const open = rows.filter((row) => !row.submittedAt && row.expiresAt.getTime() >= Date.now());
    if (open.length) {
      const failedOpen = [];
      for (const row of open) {
        if (await inviteMailFailed(row.recipientEmail, row.tokenHash)) failedOpen.push(row);
      }
      if (failedOpen.length !== open.length) continue;
      targets.push({ ...member, attemptNo: open[0]?.attemptNo ?? 1 });
      continue;
    }
    const attemptNo = Math.max(0, ...rows.map((row) => row.attemptNo ?? 1)) + 1;
    targets.push({ ...member, attemptNo });
  }
  if (input.rosterMemberIds.length === 0 && input.inviteIds.length === 0) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請指定未通過的應考人員");
  }
  if (!targets.length) {
    return {
      sent: 0,
      failed: 0,
      purpose: QuizMailPurpose.ONLINE,
      track: input.track,
      wizardCardId: boundCase.examCase.wizardCardId,
      paymentId: boundCase.examCase.paymentId,
      applicationId: boundCase.examCase.applicationId,
      drawCount: 0,
      passCount: 0,
      expiresAt: new Date().toISOString(),
      items: [],
    };
  }
  return sendQuizMailInvites(actor, {
    emails: [],
    extraInvitees: [],
    track: input.track,
    paymentId: boundCase.examCase.paymentId,
    applicationId: boundCase.examCase.applicationId ?? undefined,
  }, { retakeTargets: targets });
}

/** 業者逐人取得本案正式測驗連結。不寄信、不把權杖放進清單。 */
export async function copyQuizMailLink(actor: SessionActor, body: unknown) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以複製本案測驗連結");
  }
  await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能邀請學員測驗");
  const input = quizMailCopyLinkSchema.parse(body);
  const paidCases = await loadOrganizationPaidExamCases(actor.organizationId);
  const boundCase = resolveApplicantExamCase({
    paidCases,
    clientPaymentId: input.paymentId,
    clientApplicationId: input.applicationId,
  });
  if (!boundCase.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, boundCase.message);
  const inviteBlock = officialExamBlockReason({
    applicationStatus: boundCase.examCase.applicationStatus,
    contractStatus: boundCase.examCase.contractStatus,
  });
  if (inviteBlock) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, inviteBlock);

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_records WHERE id = ${boundCase.examCase.paymentId}::uuid FOR UPDATE`;
    const payment = await tx.paymentRecord.findUnique({ where: { id: boundCase.examCase.paymentId } });
    if (!payment || payment.organizationId !== actor.organizationId) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有這筆邀請的權限");
    }
    const roster = examRosterFromSnapshot(payment.applicantSnapshot);
    if (!roster.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "本案尚未指定應考名單，請人工核對後再邀請");
    assertRosterEmailsUnique(roster, boundCase.examCase.wizardCardId);
    const existingInvites = await tx.quizMailInvite.findMany({
      where: { paymentId: boundCase.examCase.paymentId, track: input.track },
      orderBy: { createdAt: "desc" },
    });
    const stableIds = rosterHasStableIds(roster);
    if (stableIds && !input.rosterMemberId) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請指定本案應考人員");
    }
    const member = input.rosterMemberId ? roster.find((row) => row.id === input.rosterMemberId) : undefined;
    const legacyInvite = !member && input.inviteId ? existingInvites.find((row) => row.id === input.inviteId) : undefined;
    const emailMatches = !stableIds && input.rosterEmail
      ? roster.filter((row) => normalizeRosterEmail(row.email) === normalizeRosterEmail(input.rosterEmail!))
      : [];
    const resolvedMember = member
      ?? (legacyInvite ? roster.find((row) => findInvitesForMember([legacyInvite], row, roster).length > 0) : undefined)
      ?? (emailMatches.length === 1 ? emailMatches[0] : undefined);
    if (!resolvedMember) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能複製本案應考人員的測驗連結");
    if (stableIds && resolvedMember.id !== input.rosterMemberId) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能複製本案應考人員的測驗連結");
    }
    const rows = findInvitesForMember(existingInvites, resolvedMember, roster);
    const action = quizCopyLinkAction(rows);
    if (action.kind === "blocked") throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, action.reason);
    if (action.kind === "copy") {
      const invite = latestOpenQuizCopyInvite(rows);
      if (!invite) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "目前沒有可複製的測驗連結");
      if (invite.organizationId && invite.organizationId !== actor.organizationId) {
        throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有這筆邀請的權限");
      }
      if (invite.recipientEmail && normalizeRosterEmail(resolvedMember.email) !== normalizeRosterEmail(invite.recipientEmail)) {
        throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "測驗連結已過期");
      }
      return { invite, created: false };
    }

    const policy = await tx.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
    if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");
    const drawCount = policy.courseQuizDrawCount;
    const passCount = Math.max(1, Math.min(drawCount, policy.courseQuizPassCount));
    const bankCount = await tx.courseQuestion.count({
      where: examBankWhere(input.track, boundCase.examCase.wizardCardId),
    });
    assertBankCount({
      wizardCardId: boundCase.examCase.wizardCardId,
      track: input.track,
      bankCount,
      drawCount,
    });
    const alreadyInvited = roster.filter((row) => findInvitesForMember(existingInvites, row, roster).length > 0).length;
    const newPeople = rows.length === 0 ? 1 : 0;
    const quotaError = applicantCaseInviteQuotaError({
      existing: alreadyInvited,
      incoming: newPeople,
      caseLabel: boundCase.examCase.caseNo ?? undefined,
      trackLabel: trainingTrackLabels[input.track].label,
    });
    if (quotaError) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, quotaError);

    const token = randomBytes(32).toString("base64url");
    const tokenHash = await sha256Hex(token);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const invite = await tx.quizMailInvite.create({
      data: {
        tokenHash,
        purpose: QuizMailPurpose.ONLINE,
        track: input.track,
        wizardCardId: boundCase.examCase.wizardCardId,
        organizationId: actor.organizationId,
        applicationId: boundCase.examCase.applicationId,
        paymentId: boundCase.examCase.paymentId,
        recipientEmail: resolvedMember.email.trim().toLowerCase(),
        rosterMemberId: resolvedMember.id ?? null,
        roleKey: resolvedMember.roleKey ?? null,
        requiredSeat: Boolean(resolvedMember.required),
        attemptNo: action.attemptNo,
        nameZh: resolvedMember.name ?? "",
        drawCount,
        passCountSnapshot: passCount,
        expiresAt,
        createdById: actor.id,
      },
    });
    return { invite, created: true };
  });

  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: result.created ? "QUIZ_MAIL_COPY_CREATE" : "QUIZ_MAIL_COPY_LINK",
      entityType: "QuizMailInvite",
      entityId: result.invite.id,
      requestId: randomUUID(),
      safeChanges: {
        paymentId: boundCase.examCase.paymentId,
        track: input.track,
        attemptNo: result.invite.attemptNo,
        created: result.created,
      },
    },
  });

  return {
    created: result.created,
    attemptNo: result.invite.attemptNo,
    expiresAt: result.invite.expiresAt.toISOString(),
    inviteUrl: quizCopyInviteUrl(result.invite),
  };
}

async function courseInviteStillValid(row: { recipientEmail: string; passed: boolean; submittedAt: Date | null; expiresAt: Date; tokenHash: string }) {
  if (row.passed) return true;
  if (row.submittedAt) return false;
  if (row.expiresAt.getTime() < Date.now()) return false;
  return !(await inviteMailFailed(row.recipientEmail, row.tokenHash));
}

async function existingCourseInvites(courseId: string, email: string, track: TrainingTrack, wizardCardId: string) {
  return prisma.quizMailInvite.findMany({
    where: {
      recipientEmail: email,
      track,
      paymentId: null,
      courseId,
    },
    select: { recipientEmail: true, passed: true, submittedAt: true, expiresAt: true, tokenHash: true, courseId: true },
    orderBy: { createdAt: "desc" },
  });
}

/** 課後學員名單附帶考題：不受線上測驗每類 5 人上限限制。同一梯次有效邀請不重寄。 */
export async function createCourseRosterQuizInvite(input: {
  createdById: string;
  organizationId: string | null;
  email: string;
  track: TrainingTrack;
  wizardCardId: string;
  drawCount: number;
  passCount: number;
  courseId?: string | null;
  resend?: boolean;
}): Promise<{ inviteUrl: string; demoInviteUrl?: string; skipped?: boolean }> {
  const bankCount = await prisma.courseQuestion.count({
    where: examBankWhere(input.track, input.wizardCardId),
  });
  assertBankCount({
    wizardCardId: input.wizardCardId,
    track: input.track,
    bankCount,
    drawCount: input.drawCount,
  });
  const env = getEnv();
  const email = normalizeEmail(input.email);
  if (input.courseId && !input.resend) {
    const existing = await existingCourseInvites(input.courseId, email, input.track, input.wizardCardId);
    for (const row of existing) {
      if (await courseInviteStillValid(row)) {
        return { inviteUrl: "", skipped: true };
      }
    }
  }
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
      courseId: input.courseId ?? null,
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

export async function previewCourseRosterQuizInvites(actor: SessionActor, courseId: string, body: unknown) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertFeature(actor, "training.manage");
  const { courseRosterQuizInviteSchema } = await import("@mf/contracts");
  const input = courseRosterQuizInviteSchema.parse(body);
  return classifyCourseRosterInvites(courseId, input.emails, Boolean(input.resend));
}

export async function sendCourseRosterQuizInvites(actor: SessionActor, courseId: string, body: unknown) {
  if (actor.role === UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有課程管理權限");
  await assertFeature(actor, "training.manage");
  const { courseRosterQuizInviteSchema } = await import("@mf/contracts");
  const input = courseRosterQuizInviteSchema.parse(body);
  const preview = await classifyCourseRosterInvites(courseId, input.emails, Boolean(input.resend));
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const policy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!policy) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "尚未設定測驗門檻");
  const wizardCardId = course.wizardCardId ?? "general";
  const track = course.track ?? TrainingTrack.BASIC;
  const passCount = resolveInvitePassCount(policy.courseQuizDrawCount, policy.courseQuizDrawCount, policy.courseQuizPassCount, null);
  let sent = 0;
  let failed = 0;
  const items: Array<{ email: string; demoInviteUrl?: string }> = [];
  for (const row of preview.pending) {
    const created = await createCourseRosterQuizInvite({
      createdById: actor.id,
      organizationId: row.organizationId,
      email: row.email,
      track,
      wizardCardId,
      drawCount: policy.courseQuizDrawCount,
      passCount,
      courseId,
      resend: Boolean(input.resend),
    });
    if (created.skipped) continue;
    const env = getEnv();
    const job = await prisma.notificationJob.create({
      data: {
        dedupeKey: `quiz-mail:course:${courseId}:${track}:${row.email}:${created.inviteUrl.slice(-12)}`,
        type: NotificationType.QUIZ_INVITE,
        recipientEmail: row.email,
        status: "PENDING",
        subject: `【教育訓練】${course.title}測驗連結`,
        body: ["您好：", "", `請開啟下列連結參加「${course.title}」測驗。`, created.inviteUrl, "", "若無法點擊，請複製完整網址到瀏覽器。"].join("\n"),
      },
    });
    await deliverNotification(env, job.id, ["您好：", "", `請開啟下列連結參加「${course.title}」測驗。`, created.inviteUrl].join("\n"));
    const delivered = await prisma.notificationJob.findUnique({ where: { id: job.id }, select: { status: true } });
    if (delivered?.status === "FAILED") {
      failed += 1;
      continue;
    }
    sent += 1;
    items.push({ email: row.email, demoInviteUrl: created.demoInviteUrl });
  }
  return { ...preview, sent, failed, items };
}

async function classifyCourseRosterInvites(courseId: string, emails: string[], resend: boolean) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到課程");
  const nominees = await prisma.courseCompletionNominee.findMany({ where: { courseId } });
  const guests = await prisma.coursePublicRegistration.findMany({ where: { courseId } });
  const roster = [
    ...nominees.map((row) => ({ email: row.email.trim().toLowerCase(), nameZh: row.nameZh, attended: row.attended, recognizedMinutes: row.recognizedMinutes, organizationId: row.organizationId })),
    ...guests.map((row) => ({ email: row.email.trim().toLowerCase(), nameZh: row.nameZh, attended: row.attended, recognizedMinutes: row.recognizedMinutes, organizationId: null as string | null })),
  ];
  const requested = emails.length ? [...new Set(emails.map((email) => email.trim().toLowerCase()))] : roster.map((row) => row.email);
  const wizardCardId = course.wizardCardId ?? "general";
  const track = course.track ?? TrainingTrack.BASIC;
  const pending: Array<{ email: string; nameZh: string; organizationId: string | null }> = [];
  const alreadySent: Array<{ email: string; nameZh: string; reason: string }> = [];
  const ineligible: Array<{ email: string; nameZh: string; reason: string }> = [];
  for (const email of requested) {
    const person = roster.find((row) => row.email === email);
    if (!person) {
      ineligible.push({ email, nameZh: "", reason: "不在本梯次學員名單" });
      continue;
    }
    if (course.delivery === CourseDelivery.OFFLINE && (!person.attended || person.recognizedMinutes <= 0)) {
      ineligible.push({ email, nameZh: person.nameZh, reason: person.attended ? "已出席但尚未認列完課" : "尚未出席認列" });
      continue;
    }
    const existing = await existingCourseInvites(courseId, email, track, wizardCardId);
    let valid = false;
    for (const row of existing) {
      if (await courseInviteStillValid(row)) {
        valid = true;
        break;
      }
    }
    if (valid && !resend) {
      alreadySent.push({ email, nameZh: person.nameZh, reason: "已有有效邀請" });
      continue;
    }
    pending.push({ email, nameZh: person.nameZh, organizationId: person.organizationId });
  }
  return { courseId, pending, alreadySent, ineligible, resend };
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
}, allowCreate = false) {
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
  const stored = await readStoredQuizProof(invite.id);
  // 已有原檔就重寄同一份；歷史缺檔不在重寄時補造。
  const pdf = stored?.bytes ?? (allowCreate ? await renderTrainingProofPdf(repoRoot(), {
    title: proofLabel,
    proofLabel,
    certificateNo: invite.certificateNo,
    nameZh: invite.nameZh || name,
    nameEn: invite.nameEn || undefined,
    categoryLabel: categoryLabel || undefined,
    trackLabel,
    issuedOn,
    lines: [`成績：${invite.correctCount ?? 0}/${invite.drawCount}`],
  }) : null);
  if (!pdf) return;
  if (!stored) {
    const issuer = await prisma.quizMailInvite.findUniqueOrThrow({
      where: { id: invite.id },
      select: { certificateIssuedById: true, createdById: true },
    });
    await persistQuizProofFile({
      inviteId: invite.id,
      actorId: issuer.certificateIssuedById ?? issuer.createdById,
      certificateNo: invite.certificateNo,
      pdf,
    });
  }
  const mailed = stored ?? await readStoredQuizProof(invite.id);
  const attachment = mailed?.bytes ?? pdf;
  const filename = mailed?.name || `${invite.certificateNo}.pdf`;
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
    { filename, content: attachment, contentType: "application/pdf" },
  ]);
}

async function readStoredQuizProof(inviteId: string) {
  const row = await prisma.quizMailInvite.findUnique({
    where: { id: inviteId },
    include: { proofFile: true },
  });
  if (!row?.proofFile) return null;
  const bytes = await quizProofStorage().read(row.proofFile.storageKey);
  return { bytes, name: row.proofOriginalName || row.proofFile.originalName };
}

async function persistQuizProofFile(input: {
  inviteId: string;
  actorId: string;
  certificateNo: string;
  pdf: Uint8Array;
  originalName?: string;
}) {
  const existing = await prisma.quizMailInvite.findUnique({
    where: { id: input.inviteId },
    include: { proofFile: true },
  });
  if (existing?.proofFileId && existing.proofFile) {
    const bytes = await quizProofStorage().read(existing.proofFile.storageKey);
    return { bytes, name: existing.proofOriginalName || existing.proofFile.originalName };
  }
  const fileId = randomUUID();
  const originalName = input.originalName?.trim() || `${input.certificateNo}.pdf`;
  const storageKey = `quiz-proofs/${input.inviteId}/${fileId}.pdf`;
  const storage = quizProofStorage();
  await storage.save(storageKey, input.pdf);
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
    await prisma.quizMailInvite.update({
      where: { id: input.inviteId },
      data: { proofFileId: fileId, proofOriginalName: originalName },
    });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
  return { bytes: input.pdf, name: originalName };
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
      if (!invite.proofFileId) {
        return presentInvite(invite);
      }
      await sendQuizCertificateMail({
        ...invite,
        certificateNo: invite.certificateNo,
        certificateIssuedAt: invite.certificateIssuedAt,
      }, false);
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
  }, true);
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
  await assertOfficialExamInviteStillOpen(invite);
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

  const examCardId = invite.wizardCardId?.trim() || TRAINING_GENERAL_CATEGORY_ID;
  const bank = await prisma.courseQuestion.findMany({
    where: examBankWhere(invite.track, examCardId),
    orderBy: { sortOrder: "asc" },
  });
  if (bank.length < invite.drawCount) {
    assertBankCount({
      wizardCardId: examCardId,
      track: invite.track,
      bankCount: bank.length,
      drawCount: invite.drawCount,
    });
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
  await assertOfficialExamInviteStillOpen(invite);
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

export async function listQuizProofs(actor: SessionActor) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可查看核發證明");
  if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
  const rows = await prisma.quizMailInvite.findMany({
    where: {
      organizationId: actor.organizationId,
      paymentId: { not: null },
      courseId: null,
      certificateIssuedAt: { not: null },
      certificateNo: { not: null },
      proofFileId: { not: null },
    },
    include: {
      payment: { select: { applicantSnapshot: true } },
      proofFile: { select: { originalName: true } },
    },
    orderBy: { certificateIssuedAt: "asc" },
  });
  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const key = quizProofDedupeKey({
      id: row.id,
      paymentId: row.paymentId,
      rosterMemberId: row.rosterMemberId,
      track: row.track,
    });
    const current = latest.get(key);
    if (!current || (row.certificateIssuedAt && current.certificateIssuedAt && row.certificateIssuedAt > current.certificateIssuedAt)) {
      latest.set(key, row);
    }
  }
  return [...latest.values()]
    .map((row) => {
      const snap = paymentApplicantSnapshotSchema.safeParse(row.payment?.applicantSnapshot);
      const roster = snap.success ? (snap.data.examRoster ?? []) : [];
      const categoryId = row.wizardCardId || "";
      return {
        id: row.id,
        nameZh: quizProofDisplayName({ rosterMemberId: row.rosterMemberId, nameZh: row.nameZh, roster }),
        categoryId,
        categoryName: quizProofCategoryName(categoryId),
        originalName: row.proofOriginalName || row.proofFile?.originalName || `${row.certificateNo}.pdf`,
      };
    })
    .sort((left, right) => quizProofCategoryOrder(left.categoryId) - quizProofCategoryOrder(right.categoryId) || left.nameZh.localeCompare(right.nameZh, "zh-Hant"));
}

export async function readQuizProofDocument(actor: SessionActor, inviteId: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到證明");
  if (!actor.organizationId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到證明");
  const row = await prisma.quizMailInvite.findUnique({
    where: { id: inviteId },
    include: { proofFile: true },
  });
  if (!row || row.organizationId !== actor.organizationId || !row.paymentId || row.courseId || !row.proofFile) {
    throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到證明");
  }
  const bytes = await quizProofStorage().read(row.proofFile.storageKey);
  return { bytes, name: row.proofOriginalName || row.proofFile.originalName };
}

export async function attachQuizProofOriginal(input: {
  inviteId: string;
  actorId: string;
  certificateNo: string;
  pdf: Uint8Array;
  originalName?: string;
}) {
  const invite = await prisma.quizMailInvite.findUnique({ where: { id: input.inviteId } });
  if (!invite || invite.certificateNo !== input.certificateNo || !invite.certificateIssuedAt) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "核發紀錄與原檔編號不一致");
  }
  if (invite.proofFileId) return readStoredQuizProof(invite.id);
  return persistQuizProofFile({
    inviteId: input.inviteId,
    actorId: input.actorId,
    certificateNo: input.certificateNo,
    pdf: input.pdf,
    originalName: input.originalName,
  });
}
