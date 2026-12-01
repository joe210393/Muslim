import {
  ApplicationAction,
  ApplicationStatus,
  ConfigurationStatus,
  ErrorCodes,
  UserRole,
  canEditApplicationContent,
  canViewApplication,
  commentRequirement,
  formatApplicationNo,
  pageMeta,
  parseCategoryDefinition,
  parseSiteChecks,
  siteCheckAcknowledged,
  checkFieldReviews,
  reviewTargets,
  resolveTransition,
  customerNotice,
  sha256Hex,
  siteReviewAtFromDateSlot,
  snapshotPayload,
  taipeiYear,
  validateDraft,
  validateSubmit,
  type ApplicationPatch,
  type FieldReview,
  type SiteReviewSlot,
} from "@mf/contracts";
import { randomUUID } from "node:crypto";
import { ContractStatus } from "@mf/db/enums";
import { Prisma, prisma } from "@mf/db/server";
import type { Env } from "../../config/env";
import { ApiError } from "../../lib/errors";
import { fieldFailure } from "../../lib/http";
import type { SessionActor as Actor } from "../../middleware/auth";
import { deliverNotification } from "../notifications/mailer";
import { loadMailTemplates } from "../notifications/desk";
import type { StorageAdapter } from "../../storage/storage";

type Tx = Prisma.TransactionClient;

const listInclude = { organization: true, category: true, assignedTo: true, siteReviewer: true, certification: { select: { certificateNo: true, issuedOnDate: true, validUntilDate: true, templateKey: true } } } satisfies Prisma.ApplicationInclude;

async function assertSignedContract(organizationId: string) {
  const signed = await prisma.contractRecord.findFirst({
    where: { organizationId, status: { in: [ContractStatus.SIGNED, ContractStatus.RENEWED] } },
    select: { id: true },
  });
  if (!signed) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "請先完成合約簽署後，才能建立驗證申請");
  }
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function asFormData(value: unknown): Record<string, string | number | boolean | null> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string | number | boolean | null> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === null || typeof item === "string" || typeof item === "number" || typeof item === "boolean") result[key] = item;
  }
  return result;
}

function presentFieldReviews(value: unknown, includeInternal: boolean): FieldReview[] {
  if (!Array.isArray(value)) return [];
  const rows: FieldReview[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.key !== "string") continue;
    rows.push({
      key: row.key,
      needsSupplement: row.needsSupplement === true,
      publicComment: typeof row.publicComment === "string" ? row.publicComment : "",
      internalNote: includeInternal && typeof row.internalNote === "string" ? row.internalNote : "",
    });
  }
  return rows;
}

function contentOf(app: {
  organizationNameSnapshot: string | null;
  taxIdSnapshot: string | null;
  contactNameSnapshot: string | null;
  contactPhoneSnapshot: string | null;
  contactEmailSnapshot: string | null;
  organizationAddressSnapshot: string | null;
  siteName: string | null;
  siteAddress: string | null;
  applicationDescription: string | null;
  declarationAccepted: boolean;
  formData: unknown;
}) {
  return {
    organizationName: app.organizationNameSnapshot,
    taxId: app.taxIdSnapshot,
    contactName: app.contactNameSnapshot,
    contactPhone: app.contactPhoneSnapshot,
    contactEmail: app.contactEmailSnapshot,
    organizationAddress: app.organizationAddressSnapshot,
    siteName: app.siteName,
    siteAddress: app.siteAddress,
    applicationDescription: app.applicationDescription,
    declarationAccepted: app.declarationAccepted,
    formData: asFormData(app.formData),
  };
}

export function toListItem(app: Prisma.ApplicationGetPayload<{ include: typeof listInclude }>, actor?: Actor) {
  const staff = !actor || actor.role !== UserRole.APPLICANT;
  return {
    id: app.id,
    applicationNo: app.applicationNo,
    organizationId: app.organizationId,
    organizationName: app.organization.organizationName,
    taxId: app.organization.taxId ?? null,
    categoryId: app.categoryId,
    categoryCode: app.category.code,
    categoryName: app.category.name,
    status: app.status,
    assignedToId: app.assignedToId,
    assignedToName: app.assignedTo?.displayName ?? null,
    siteReviewerId: staff ? app.siteReviewerId : null,
    siteReviewerName: staff ? app.siteReviewer?.displayName ?? null : null,
    siteReviewScheduledAt: staff ? iso(app.siteReviewScheduledAt) : null,
    certificateNo: app.certification?.certificateNo ?? null,
    issuedOnDate: app.certification?.issuedOnDate ?? null,
    validUntilDate: app.certification?.validUntilDate ?? null,
    templateKey: app.certification?.templateKey ?? null,
    version: app.version,
    submittedAt: iso(app.submittedAt),
    updatedAt: app.updatedAt.toISOString(),
    createdAt: app.createdAt.toISOString(),
  };
}

async function nextApplicationNo(tx: Tx): Promise<string> {
  const rows = await tx.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('application_no_seq')::int AS nextval`);
  const sequence = rows[0]?.nextval;
  if (!sequence) throw new Error("無法取得案件編號");
  return formatApplicationNo(taipeiYear(), sequence);
}

export function officerCaseWhere(actorId: string): Prisma.ApplicationWhereInput {
  return {
    OR: [
      { assignedToId: actorId },
      { siteReviewerId: actorId },
      { assignedToId: null, status: { not: ApplicationStatus.DRAFT } },
    ],
  };
}

function scopeWhere(actor: Actor): Prisma.ApplicationWhereInput {
  if (actor.role === UserRole.ADMIN) return {};
  if (actor.role === UserRole.APPLICANT) return { organizationId: actor.organizationId ?? "00000000-0000-0000-0000-000000000000" };
  return officerCaseWhere(actor.id);
}

export async function listApplications(actor: Actor, query: { q?: string; status?: string; categoryId?: string; assignedToId?: string; certification?: "pending" | "issued"; page: number; pageSize: number }) {
  const where: Prisma.ApplicationWhereInput = { ...scopeWhere(actor) };
  if (query.status) where.status = query.status as never;
  if (query.certification === "pending") where.certification = { is: null };
  if (query.certification === "issued") where.certification = { isNot: null };
  if (query.categoryId) where.categoryId = query.categoryId;
  if (actor.role === UserRole.ADMIN && query.assignedToId) where.assignedToId = query.assignedToId;
  if (query.q) {
    where.OR = [
      { applicationNo: { contains: query.q, mode: "insensitive" } },
      { organization: { organizationName: { contains: query.q, mode: "insensitive" } } },
    ];
  }
  const [total, rows] = await prisma.$transaction([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      include: listInclude,
      orderBy: { updatedAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return { items: rows.map((row) => toListItem(row, actor)), meta: pageMeta(query.page, query.pageSize, total) };
}

export async function getApplication(actor: Actor, id: string) {
  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      ...listInclude,
      categoryFormVersion: true,
      attachments: { where: { removedAt: null }, include: { file: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
  const staff = actor.role !== UserRole.APPLICANT;
  return {
    ...toListItem(app, actor),
    ...contentOf(app),
    categoryFormVersionId: app.categoryFormVersionId,
    formVersion: app.categoryFormVersion.version,
    configurationStatus: app.categoryFormVersion.configurationStatus,
    definition,
    resumeStatus: app.resumeStatus,
    createdById: app.createdById,
    sourceSystem: app.sourceSystem,
    sourceRecordKey: app.sourceRecordKey,
    decidedAt: iso(app.decidedAt),
    attachments: app.attachments.filter((item) => staff || !item.capturedOnSite).map((item) => ({
      id: item.id,
      requirementKey: item.requirementKey,
      fileId: item.fileId,
      originalName: item.file.originalName,
      mimeType: item.file.mimeType,
      sizeBytes: item.file.sizeBytes,
      capturedOnSite: item.capturedOnSite,
      createdAt: item.createdAt.toISOString(),
    })),
    fieldReviews: presentFieldReviews(app.fieldReviews, staff),
    siteChecks: staff ? parseSiteChecks(app.siteChecks) : [],
  };
}

export async function createDraft(actor: Actor, categoryId: string) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以建立申請");
  }
  const { assertServiceUnlocked } = await import("../payments/service");
  await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能建立驗證申請");
  await assertSignedContract(actor.organizationId);
  const { assertBasicTrainingGate } = await import("../training/basic");
  await assertBasicTrainingGate(actor);
  const [category, organization] = await Promise.all([
    prisma.applicationCategory.findUnique({
      where: { id: categoryId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
    prisma.organization.findUnique({ where: { id: actor.organizationId } }),
  ]);
  const version = category?.versions[0];
  if (!category || !category.isActive || !version) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到申請類別");
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者資料");
  const created = await prisma.$transaction(async (tx) => {
    const applicationNo = await nextApplicationNo(tx);
    return tx.application.create({
      data: {
        applicationNo,
        organizationId: organization.id,
        createdById: actor.id,
        categoryId: category.id,
        categoryFormVersionId: version.id,
        status: ApplicationStatus.DRAFT,
        organizationNameSnapshot: organization.organizationName,
        taxIdSnapshot: organization.taxId,
        contactNameSnapshot: organization.contactName,
        contactPhoneSnapshot: organization.contactPhone,
        contactEmailSnapshot: organization.contactEmail,
        organizationAddressSnapshot: organization.address,
        declarationAccepted: false,
        formData: {},
      },
      include: listInclude,
    });
  });
  return getApplication(actor, created.id);
}

/** 續約成功後另開一筆草稿，綁定該類別目前正式版本。舊案件的表單版本不變。 */
export async function openRenewalDraft(actor: Actor, contractId: string, categoryId: string, sourceApplicationId: string | null) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以建立續約申請");
  }
  const existing = await prisma.application.findFirst({
    where: { sourceSystem: "renewal", sourceRecordKey: contractId },
  });
  if (existing) return { id: existing.id, applicationNo: existing.applicationNo };
  const { assertServiceUnlocked } = await import("../payments/service");
  await assertServiceUnlocked(actor, "續約已登記。新版申請要先完成方案付款與核帳才能建立");
  await assertSignedContract(actor.organizationId);
  const { assertBasicTrainingGate } = await import("../training/basic");
  await assertBasicTrainingGate(actor);
  const [category, organization, source] = await Promise.all([
    prisma.applicationCategory.findUnique({
      where: { id: categoryId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
    prisma.organization.findUnique({ where: { id: actor.organizationId } }),
    sourceApplicationId ? prisma.application.findUnique({ where: { id: sourceApplicationId } }) : Promise.resolve(null),
  ]);
  const version = category?.versions[0];
  if (!category || !category.isActive || !version) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到申請類別");
  if (!organization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者資料");
  const definition = parseCategoryDefinition(version.definition);
  const allowed = new Set(definition.fields.map((field) => field.key));
  const copied = Object.fromEntries(Object.entries(asFormData(source?.formData)).filter(([key]) => allowed.has(key)));
  try {
    const created = await prisma.$transaction(async (tx) => {
      const applicationNo = await nextApplicationNo(tx);
      return tx.application.create({
        data: {
          applicationNo,
          organizationId: organization.id,
          createdById: actor.id,
          categoryId: category.id,
          categoryFormVersionId: version.id,
          status: ApplicationStatus.DRAFT,
          organizationNameSnapshot: organization.organizationName,
          taxIdSnapshot: organization.taxId,
          contactNameSnapshot: organization.contactName,
          contactPhoneSnapshot: organization.contactPhone,
          contactEmailSnapshot: organization.contactEmail,
          organizationAddressSnapshot: organization.address,
          siteName: source?.siteName ?? null,
          siteAddress: source?.siteAddress ?? null,
          applicationDescription: "續約申請，使用目前正式的表單版本。先前的案件維持原版本。",
          declarationAccepted: false,
          formData: copied,
          sourceSystem: "renewal",
          sourceRecordKey: contractId,
        },
      });
    });
    return { id: created.id, applicationNo: created.applicationNo };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await prisma.application.findFirst({ where: { sourceSystem: "renewal", sourceRecordKey: contractId } });
      if (again) return { id: again.id, applicationNo: again.applicationNo };
    }
    throw error;
  }
}

export async function deleteDraft(actor: Actor, storage: StorageAdapter, id: string) {
  if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以刪除草稿");
  const app = await prisma.application.findUnique({
    where: { id },
    include: { attachments: { include: { file: true } } },
  });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  if (app.status !== ApplicationStatus.DRAFT) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "只有草稿可以刪除");
  await prisma.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "DELETE_DRAFT",
        entityType: "Application",
        entityId: id,
        requestId: randomUUID(),
        safeChanges: { applicationNo: app.applicationNo },
      },
    });
    await tx.applicationEvent.deleteMany({ where: { applicationId: id } });
    await tx.certification.deleteMany({ where: { applicationId: id } });
    await tx.notificationJob.deleteMany({ where: { applicationId: id } });
    await tx.applicationAttachment.deleteMany({ where: { applicationId: id } });
    await tx.applicationSubmission.deleteMany({ where: { applicationId: id } });
    await tx.application.delete({ where: { id } });
    if (app.attachments.length > 0) {
      await tx.fileObject.deleteMany({ where: { id: { in: app.attachments.map((item) => item.fileId) } } });
    }
  });
  for (const item of app.attachments) await storage.delete(item.file.storageKey).catch(() => undefined);
}

export async function updateDraft(actor: Actor, id: string, patch: ApplicationPatch) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id }, include: { categoryFormVersion: true, attachments: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (!canEditApplicationContent(actor, app)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "目前狀態不能修改申請內容");
    if (app.version !== patch.expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    let categoryFormVersionId = app.categoryFormVersionId;
    let definition = parseCategoryDefinition(app.categoryFormVersion.definition);
    let formData = patch.formData ?? asFormData(app.formData);
    if (patch.categoryId && patch.categoryId !== app.categoryId) {
      if (app.status !== ApplicationStatus.DRAFT) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "送件後不能變更類別");
      const category = await tx.applicationCategory.findUnique({
        where: { id: patch.categoryId },
        include: { versions: { orderBy: { version: "desc" }, take: 1 } },
      });
      const version = category?.versions[0];
      if (!category || !version) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到申請類別");
      categoryFormVersionId = version.id;
      definition = parseCategoryDefinition(version.definition);
      const allowed = new Set(definition.fields.map((field) => field.key));
      formData = Object.fromEntries(Object.entries(formData).filter(([key]) => allowed.has(key)));
      const allowedFiles = new Set(definition.attachmentRequirements.map((item) => item.key));
      await tx.applicationAttachment.updateMany({
        where: { applicationId: id, removedAt: null, requirementKey: { notIn: [...allowedFiles] } },
        data: { removedAt: new Date() },
      });
    }
    const next = {
      ...contentOf(app),
      ...(patch.organizationName !== undefined ? { organizationName: patch.organizationName } : {}),
      ...(patch.taxId !== undefined ? { taxId: patch.taxId } : {}),
      ...(patch.contactName !== undefined ? { contactName: patch.contactName } : {}),
      ...(patch.contactPhone !== undefined ? { contactPhone: patch.contactPhone } : {}),
      ...(patch.contactEmail !== undefined ? { contactEmail: patch.contactEmail } : {}),
      ...(patch.organizationAddress !== undefined ? { organizationAddress: patch.organizationAddress } : {}),
      ...(patch.siteName !== undefined ? { siteName: patch.siteName } : {}),
      ...(patch.siteAddress !== undefined ? { siteAddress: patch.siteAddress } : {}),
      ...(patch.applicationDescription !== undefined ? { applicationDescription: patch.applicationDescription } : {}),
      ...(patch.declarationAccepted !== undefined ? { declarationAccepted: patch.declarationAccepted } : {}),
      formData,
    };
    const issues = validateDraft(next, definition);
    if (issues.length) fieldFailure(issues);
    const updated = await tx.application.updateMany({
      where: { id, version: patch.expectedVersion },
      data: {
        categoryId: patch.categoryId ?? app.categoryId,
        categoryFormVersionId,
        organizationNameSnapshot: next.organizationName,
        taxIdSnapshot: next.taxId,
        contactNameSnapshot: next.contactName,
        contactPhoneSnapshot: next.contactPhone,
        contactEmailSnapshot: next.contactEmail,
        organizationAddressSnapshot: next.organizationAddress,
        siteName: next.siteName,
        siteAddress: next.siteAddress,
        applicationDescription: next.applicationDescription,
        declarationAccepted: next.declarationAccepted,
        formData: next.formData,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    return { version: app.version + 1, updatedAt: new Date().toISOString() };
  });
}

async function writeSubmission(env: Env, actor: Actor, id: string, action: typeof ApplicationAction.SUBMIT | typeof ApplicationAction.RESUBMIT, expectedVersion: number, requestId: string) {
  if (action === ApplicationAction.SUBMIT) {
    const { assertServiceUnlocked } = await import("../payments/service");
    await assertServiceUnlocked(actor, "請先完成方案付款與核帳後，才能送出驗證申請");
    if (!actor.organizationId) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以送出驗證申請");
    await assertSignedContract(actor.organizationId);
    const { assertBasicTrainingGate } = await import("../training/basic");
    await assertBasicTrainingGate(actor);
  }
  const requestHash = await sha256Hex(JSON.stringify({ action, expectedVersion, id }));
  const templates = await loadMailTemplates().catch(() => undefined);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId } } });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "相同 requestId 的內容不一致");
      return { replay: true as const, jobId: null, email: null };
    }
    const app = await tx.application.findUnique({
      where: { id },
      include: { categoryFormVersion: true, attachments: { where: { removedAt: null } }, createdBy: true },
    });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    const transition = resolveTransition({
      action,
      status: app.status,
      resumeStatus: app.resumeStatus,
      role: actor.role,
      isAssignee: app.assignedToId === actor.id,
      isSiteReviewer: app.siteReviewerId === actor.id,
      hasAssignee: Boolean(app.assignedToId),
    });
    if (!transition.ok) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, transition.message);
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
    if (app.categoryFormVersion.configurationStatus !== ConfigurationStatus.CONFIRMED && !env.DEMO_MODE) {
      throw new ApiError(409, ErrorCodes.CATEGORY_NOT_CONFIRMED, "此類別仍是示範或未確認設定，正式環境不能送件");
    }
    const content = contentOf(app);
    const issues = validateSubmit(content, definition, app.attachments.filter((item) => !item.capturedOnSite).map((item) => item.requirementKey));
    if (issues.length) fieldFailure(issues);
    const revision = (await tx.applicationSubmission.count({ where: { applicationId: id } })) + 1;
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion, status: app.status },
      data: {
        status: transition.toStatus,
        resumeStatus: transition.nextResumeStatus,
        version: { increment: 1 },
        submittedAt: app.submittedAt ?? new Date(),
      },
    });
    if (changed.count !== 1) {
      const raced = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId } } });
      if (raced?.requestHash === requestHash) return { replay: true as const, jobId: null, email: null };
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    }
    const submission = await tx.applicationSubmission.create({
      data: {
        applicationId: id,
        revision,
        submittedById: actor.id,
        submittedAt: new Date(),
        formVersionId: app.categoryFormVersionId,
        payloadSnapshot: snapshotPayload(content, app.categoryFormVersionId) as Prisma.InputJsonValue,
        attachmentIdsSnapshot: app.attachments.map((item) => item.id),
      },
    });
    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        submissionId: submission.id,
        actorId: actor.id,
        action,
        fromStatus: app.status,
        toStatus: transition.toStatus,
        requestId,
        requestHash,
      },
    });
    const notice = customerNotice({
      action,
      applicationNo: app.applicationNo,
      toStatus: transition.toStatus,
      publicComment: null,
      templates,
    });
    const job = await tx.notificationJob.create({
      data: {
        dedupeKey: `submission:${id}:${revision}`,
        type: notice.type,
        subject: notice.subject,
        body: notice.body,
        recipientUserId: actor.id,
        recipientEmail: actor.email,
        applicationId: id,
        status: "PENDING",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action,
        entityType: "Application",
        entityId: id,
        requestId,
        safeChanges: { fromStatus: app.status, toStatus: transition.toStatus, revision },
      },
    });
    return { replay: false as const, jobId: job.id, email: actor.email };
  });
  if (result.jobId) await deliverNotification(env, result.jobId, `案件已更新，請登入查看。`);
  return getApplication(actor, id);
}

export function submitApplication(env: Env, actor: Actor, id: string, expectedVersion: number, requestId: string) {
  return writeSubmission(env, actor, id, ApplicationAction.SUBMIT, expectedVersion, requestId);
}

export function resubmitApplication(env: Env, actor: Actor, id: string, expectedVersion: number, requestId: string) {
  return writeSubmission(env, actor, id, ApplicationAction.RESUBMIT, expectedVersion, requestId);
}

export async function listEvents(actor: Actor, id: string) {
  const app = await prisma.application.findUnique({ where: { id } });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const events = await prisma.applicationEvent.findMany({
    where: { applicationId: id },
    include: { actor: true },
    orderBy: { createdAt: "asc" },
  });
  const showInternal = actor.role !== UserRole.APPLICANT;
  return events.map((event) => ({
    id: event.id,
    action: event.action,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    publicComment: event.publicComment,
    internalNote: showInternal ? event.internalNote : null,
    actorId: event.actorId,
    actorName: event.actor.displayName,
    createdAt: event.createdAt.toISOString(),
  }));
}

export async function listSubmissions(actor: Actor, id: string) {
  const app = await prisma.application.findUnique({ where: { id } });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const rows = await prisma.applicationSubmission.findMany({ where: { applicationId: id }, orderBy: { revision: "asc" } });
  return rows.map((row) => ({
    id: row.id,
    revision: row.revision,
    submittedAt: row.submittedAt.toISOString(),
    formVersionId: row.formVersionId,
    payloadSnapshot: row.payloadSnapshot as Record<string, unknown>,
    attachmentIdsSnapshot: Array.isArray(row.attachmentIdsSnapshot) ? row.attachmentIdsSnapshot.map(String) : [],
  }));
}

export async function assignApplication(env: Env, actor: Actor, id: string, assignedToId: string, expectedVersion: number, requestId: string) {
  if (actor.role !== UserRole.ADMIN) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有管理員可以派案");
  const requestHash = await sha256Hex(JSON.stringify({ action: "ASSIGN", assignedToId, expectedVersion }));
  const templates = await loadMailTemplates().catch(() => undefined);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId } } });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "相同 requestId 的內容不一致");
      return { jobId: null as string | null };
    }
    const assignee = await tx.user.findUnique({ where: { id: assignedToId } });
    if (!assignee || !assignee.isActive || (assignee.role !== UserRole.CASE_OFFICER && assignee.role !== UserRole.ADMIN)) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "承辦人必須是啟用中的承辦或管理員");
    }
    const app = await tx.application.findUnique({ where: { id }, include: { createdBy: true } });
    if (!app) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (app.status === ApplicationStatus.DRAFT) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "草稿尚未送件，不能派案");
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion },
      data: { assignedToId, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const publicComment = `已指派承辦：${assignee.displayName}`;
    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        actorId: actor.id,
        action: ApplicationAction.ASSIGN,
        fromStatus: app.status,
        toStatus: app.status,
        publicComment,
        requestId,
        requestHash,
      },
    });
    const notice = customerNotice({
      action: ApplicationAction.ASSIGN,
      applicationNo: app.applicationNo,
      toStatus: app.status,
      publicComment,
      templates,
    });
    const job = await tx.notificationJob.create({
      data: {
        dedupeKey: `ASSIGN:${id}:${requestId}`,
        type: notice.type,
        subject: notice.subject,
        body: notice.body,
        recipientUserId: app.createdById,
        recipientEmail: app.createdBy.email,
        applicationId: id,
        status: "PENDING",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "ASSIGN",
        entityType: "Application",
        entityId: id,
        requestId,
        safeChanges: { assignedToId },
      },
    });
    return { jobId: job.id };
  });
  if (result.jobId) await deliverNotification(env, result.jobId);
  return getApplication(actor, id);
}

export async function saveFieldReviews(actor: Actor, id: string, expectedVersion: number, fieldReviews: FieldReview[]) {
  await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id }, include: { categoryFormVersion: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    const canMark = actor.role === UserRole.ADMIN || app.assignedToId === actor.id;
    if (!canMark) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有指派承辦或管理員可以寫審查意見");
    if (app.status !== ApplicationStatus.INITIAL_REVIEW && app.status !== ApplicationStatus.SECOND_REVIEW && app.status !== ApplicationStatus.FINAL_REVIEW) {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "目前階段不能勾選補件");
    }
    if (app.status === ApplicationStatus.FINAL_REVIEW && actor.role !== UserRole.ADMIN) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "待核定階段只有管理員可以要求補件");
    }
    const checked = checkFieldReviews(ApplicationAction.PASS_INITIAL, reviewTargets(parseCategoryDefinition(app.categoryFormVersion.definition)), fieldReviews);
    if (!checked.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, checked.message);
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion },
      data: { fieldReviews: fieldReviews as Prisma.InputJsonValue, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
  });
  return getApplication(actor, id);
}

export async function reviewApplication(
  env: Env,
  actor: Actor,
  id: string,
  input: {
    action: string;
    expectedVersion: number;
    requestId: string;
    publicComment?: string;
    internalNote?: string;
    fieldReviews?: FieldReview[];
    siteReviewerId?: string;
    siteReviewDate?: string;
    siteReviewSlot?: SiteReviewSlot;
  },
) {
  const action = input.action as ApplicationAction;
  const requestHash = await sha256Hex(JSON.stringify(input));
  const templates = await loadMailTemplates().catch(() => undefined);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.applicationEvent.findUnique({ where: { applicationId_requestId: { applicationId: id, requestId: input.requestId } } });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "相同 requestId 的內容不一致");
      return { jobId: null as string | null };
    }
    const app = await tx.application.findUnique({ where: { id }, include: { createdBy: true, categoryFormVersion: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    const reviews = input.fieldReviews ?? presentFieldReviews(app.fieldReviews, true);
    const checked = checkFieldReviews(action, reviewTargets(parseCategoryDefinition(app.categoryFormVersion.definition)), reviews);
    if (!checked.ok) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, checked.message);
    const publicComment = checked.publicComment ?? input.publicComment;
    const transition = resolveTransition({
      action,
      status: app.status,
      resumeStatus: app.resumeStatus,
      role: actor.role,
      isAssignee: app.assignedToId === actor.id,
      isSiteReviewer: app.siteReviewerId === actor.id,
      hasAssignee: Boolean(app.assignedToId),
    });
    if (!transition.ok) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, transition.message);
    const requirement = commentRequirement(action);
    if (requirement === "public" && !publicComment?.trim()) fieldFailure([{ path: "publicComment", message: "請填寫公開意見" }]);
    const hasInternal = Boolean(input.internalNote?.trim() || reviews.some((item) => item.internalNote.trim()));
    if (requirement === "review" && !publicComment?.trim() && !hasInternal) {
      fieldFailure([{ path: "publicComment", message: "請填寫審查意見" }]);
    }
    if (action === ApplicationAction.PASS_SECOND || action === ApplicationAction.REQUEST_SUPPLEMENT) {
      const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
      const checkable = definition.attachmentRequirements.filter((item) => item.group !== "checklist");
      const checks = parseSiteChecks(app.siteChecks);
      if (action === ApplicationAction.PASS_SECOND) {
        const missing = checkable.filter((item) => {
          const check = checks.find((row) => row.key === item.key);
          return !check || check.result !== "pass" || !siteCheckAcknowledged(check);
        });
        if (missing.length > 0) {
          throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "複審通過前，每項附件都要標通過，並請業者簽名表示已告知");
        }
      }
      if (action === ApplicationAction.REQUEST_SUPPLEMENT) {
        const failed = checks.filter((row) => row.result === "fail");
        if (failed.length === 0) {
          throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請先把沒通過的附件標出來");
        }
        if (failed.some((row) => !siteCheckAcknowledged(row))) {
          throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "沒通過的項目都要請業者簽名，表示已告知結果");
        }
      }
    }
    let nextSiteReviewerId = app.siteReviewerId;
    let nextSiteReviewScheduledAt = app.siteReviewScheduledAt;
    let assignmentNote: string | null = null;
    if (action === ApplicationAction.PASS_INITIAL) {
      if (!input.siteReviewerId) fieldFailure([{ path: "siteReviewerId", message: "請指定複審人員" }]);
      if (!input.siteReviewDate) fieldFailure([{ path: "siteReviewDate", message: "請選擇複審日期" }]);
      if (!input.siteReviewSlot) fieldFailure([{ path: "siteReviewSlot", message: "請選擇上午或下午" }]);
      let scheduledIso: string;
      try {
        scheduledIso = siteReviewAtFromDateSlot(input.siteReviewDate, input.siteReviewSlot);
      } catch (error) {
        fieldFailure([{ path: "siteReviewDate", message: error instanceof Error ? error.message : "複審時間格式不正確" }]);
        throw new Error("unreachable");
      }
      const reviewer = await tx.user.findUnique({ where: { id: input.siteReviewerId } });
      if (!reviewer || !reviewer.isActive || reviewer.role === UserRole.APPLICANT) {
        fieldFailure([{ path: "siteReviewerId", message: "請指定在職的複審人員" }]);
        throw new Error("unreachable");
      }
      nextSiteReviewerId = reviewer.id;
      nextSiteReviewScheduledAt = new Date(scheduledIso);
      const slotLabel = input.siteReviewSlot === "MORNING" ? "上午" : "下午";
      assignmentNote = `已指定複審：${reviewer.displayName}（預約 ${input.siteReviewDate} ${slotLabel}）`;
    }
    const visibleComment = [publicComment?.trim(), assignmentNote].filter(Boolean).join("\n");
    const changed = await tx.application.updateMany({
      where: { id, version: input.expectedVersion, status: app.status },
      data: {
        status: transition.toStatus,
        resumeStatus: transition.nextResumeStatus,
        fieldReviews: reviews as Prisma.InputJsonValue,
        siteReviewerId: nextSiteReviewerId,
        siteReviewScheduledAt: nextSiteReviewScheduledAt,
        version: { increment: 1 },
        decidedAt: transition.toStatus === ApplicationStatus.APPROVED || transition.toStatus === ApplicationStatus.REJECTED ? new Date() : app.decidedAt,
      },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        actorId: actor.id,
        action,
        fromStatus: app.status,
        toStatus: transition.toStatus,
        publicComment: visibleComment || null,
        internalNote: input.internalNote?.trim() || null,
        requestId: input.requestId,
        requestHash,
      },
    });
    let jobId: string | null = null;
    const notice = customerNotice({
      action,
      applicationNo: app.applicationNo,
      toStatus: transition.toStatus,
      publicComment: visibleComment || null,
      templates,
    });
    const job = await tx.notificationJob.create({
      data: {
        dedupeKey: `${action}:${id}:${input.requestId}`,
        type: notice.type,
        subject: notice.subject,
        body: notice.body,
        recipientUserId: app.createdById,
        recipientEmail: app.createdBy.email,
        applicationId: id,
        status: "PENDING",
      },
    });
    jobId = job.id;
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action,
        entityType: "Application",
        entityId: id,
        requestId: input.requestId,
        safeChanges: {
          fromStatus: app.status,
          toStatus: transition.toStatus,
          siteReviewerId: nextSiteReviewerId,
          siteReviewScheduledAt: nextSiteReviewScheduledAt?.toISOString() ?? null,
        },
      },
    });
    return { jobId };
  });
  if (result.jobId) await deliverNotification(env, result.jobId, "請登入系統查看案件，信件失敗不影響審核結果。");
  return getApplication(actor, id);
}

/** 複審中可調整預約時間；複審人員或管理員。 */
export async function updateSiteReviewSchedule(
  actor: Actor,
  id: string,
  expectedVersion: number,
  siteReviewDate: string,
  siteReviewSlot: SiteReviewSlot,
) {
  let scheduledAt: Date;
  try {
    scheduledAt = new Date(siteReviewAtFromDateSlot(siteReviewDate, siteReviewSlot));
  } catch (error) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, error instanceof Error ? error.message : "複審時間格式不正確");
  }
  await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (app.status !== ApplicationStatus.SECOND_REVIEW) {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "只有複審中可以調整複審時間");
    }
    if (actor.role !== UserRole.ADMIN && app.siteReviewerId !== actor.id) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有指定的複審人員或管理員可以調整複審時間");
    }
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion, status: ApplicationStatus.SECOND_REVIEW },
      data: { siteReviewScheduledAt: scheduledAt, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SITE_REVIEW_SCHEDULE_UPDATE",
        entityType: "Application",
        entityId: id,
        requestId: randomUUID(),
        safeChanges: {
          siteReviewScheduledAt: scheduledAt.toISOString(),
          siteReviewDate,
          siteReviewSlot,
        },
      },
    });
  });
  return getApplication(actor, id);
}

export async function listStaffOptions() {
  return prisma.user.findMany({
    where: { isActive: true, role: { in: [UserRole.CASE_OFFICER, UserRole.ADMIN] } },
    select: { id: true, displayName: true, role: true },
    orderBy: { displayName: "asc" },
  });
}

export async function saveSiteCheck(
  actor: Actor,
  id: string,
  expectedVersion: number,
  requirementKey: string,
  result: "pass" | "fail",
  acknowledgerName: string,
  signatureDataUrl: string,
) {
  await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id }, include: { categoryFormVersion: true } });
    if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
    if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "目前不是現場複審");
    if (actor.role !== UserRole.ADMIN && app.siteReviewerId !== actor.id) throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有指定的複審人員或管理員可以登錄現場結果");
    const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
    const requirement = definition.attachmentRequirements.find((item) => item.key === requirementKey);
    if (!requirement || requirement.group === "checklist") throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "這個項目不能標通過或沒通過");
    if (app.version !== expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
    const name = acknowledgerName.trim();
    if (!name) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請填業者簽名姓名");
    if (!signatureDataUrl.startsWith("data:image/png;base64,")) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請業者完成手寫簽名");
    }
    const checks = parseSiteChecks(app.siteChecks).filter((item) => item.key !== requirementKey);
    checks.push({
      key: requirementKey,
      result,
      acknowledgerName: name,
      acknowledgedAt: new Date().toISOString(),
      signatureDataUrl,
    });
    const changed = await tx.application.updateMany({
      where: { id, version: expectedVersion, status: ApplicationStatus.SECOND_REVIEW },
      data: { siteChecks: checks as Prisma.InputJsonValue, version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "資料已被更新，請重新載入");
  });
  return getApplication(actor, id);
}

export type { Actor };
