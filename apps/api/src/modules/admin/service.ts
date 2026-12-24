import {
  ApplicationStatus,
  CourseStatus,
  ErrorCodes,
  ImportBatchStatus,
  ImportBatchType,
  UserRole,
  certificationValidity,
  findCertificateTemplateDef,
  normalizeCategoryStaffMap,
  normalizeMuslimTeam,
  pageMeta,
  auditActionsIn,
  auditActionsOutsideSystem,
  auditRetentionCutoff,
  type AuditCategory,
  parseCsv,
  rowsToObjects,
  toCsv,
  validateDraft,
  parseCategoryDefinition,
  formatApplicationNo,
  sha256Hex,
  taipeiYear,
  type DashboardCounts,
  type OrganizationLookup,
  type OrganizationProfile,
  PLATFORM_FEATURES,
  STAFF_FEATURES,
} from "@mf/contracts";
import { prisma, type Prisma } from "@mf/db/server";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { ApiError, isUniqueViolation } from "../../lib/errors";
import { fieldFailure } from "../../lib/http";
import type { SessionActor } from "../../middleware/auth";
import { officerCaseWhere } from "../applications/service";
import { assertFeature, ensureUserFeatures } from "../platform/access";

async function countStatus(where: Prisma.ApplicationWhereInput) {
  const grouped = await prisma.application.groupBy({ by: ["status"], where, _count: { _all: true } });
  const map = new Map(grouped.map((item) => [item.status, item._count._all]));
  const pick = (status: ApplicationStatus) => map.get(status) ?? 0;
  const upcomingRows = await prisma.course.findMany({
    where: { status: CourseStatus.PUBLISHED, startsAt: { gt: new Date() } },
    orderBy: { startsAt: "asc" },
    take: 3,
  });
  const counts: DashboardCounts = {
    draft: pick(ApplicationStatus.DRAFT),
    submitted: pick(ApplicationStatus.SUBMITTED),
    initialReview: pick(ApplicationStatus.INITIAL_REVIEW),
    secondReview: pick(ApplicationStatus.SECOND_REVIEW),
    finalReview: pick(ApplicationStatus.FINAL_REVIEW),
    needSupplement: pick(ApplicationStatus.SUPPLEMENT_REVIEW),
    approved: pick(ApplicationStatus.APPROVED),
    rejected: pick(ApplicationStatus.REJECTED),
    upcomingCourses: await prisma.course.count({ where: { status: CourseStatus.PUBLISHED, startsAt: { gt: new Date() } } }),
    upcoming: upcomingRows.map((course) => ({
      id: course.id,
      title: course.title,
      startsAt: course.startsAt.toISOString(),
      location: course.location,
    })),
  };
  return counts;
}

export function summaryFor(actor: SessionActor) {
  if (actor.role === UserRole.APPLICANT) return countStatus({ organizationId: actor.organizationId ?? undefined });
  if (actor.role === UserRole.CASE_OFFICER) return countStatus(officerCaseWhere(actor.id));
  return countStatus({});
}

export async function listUsers(query: string | undefined, page: number, pageSize: number) {
  const where = query
    ? { OR: [{ email: { contains: query, mode: "insensitive" as const } }, { displayName: { contains: query, mode: "insensitive" as const } }] }
    : {};
  const [total, rows] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, include: { organization: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return {
    items: rows.map((user) => ({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      organizationId: user.organizationId,
      organizationName: user.organization?.organizationName ?? null,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    })),
    meta: pageMeta(page, pageSize, total),
  };
}

export async function createStaff(actor: SessionActor, input: { email: string; displayName: string; password: string; role?: "CASE_OFFICER" | "ADMIN"; features: string[] }) {
  await assertFeature(actor, "users.manage");
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "Email 已存在");
  const role = input.role === "ADMIN" ? UserRole.ADMIN : UserRole.CASE_OFFICER;
  // 管理員預設開通全部員工功能（可覆寫一切）；承辦只開勾選項。
  const enabled = new Set(role === UserRole.ADMIN ? STAFF_FEATURES.map((item) => item.key) : input.features);
  const user = await prisma.user.create({
    data: {
      email,
      displayName: input.displayName,
      passwordHash: await bcrypt.hash(input.password, 10),
      role,
      features: {
        create: PLATFORM_FEATURES.map((feature) => ({ featureKey: feature.key, enabled: enabled.has(feature.key) })),
      },
    },
  });
  await prisma.auditLog.create({
    data: { actorId: actor.id, action: "USER_CREATE", entityType: "User", entityId: user.id, requestId: user.id, safeChanges: { email, role, features: [...enabled] } },
  });
  return { id: user.id, email: user.email, role: user.role };
}

export async function updateStaff(actor: SessionActor, id: string, input: { displayName?: string; role?: "CASE_OFFICER" | "ADMIN"; isActive?: boolean }) {
  await assertFeature(actor, "users.manage");
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.role === UserRole.APPLICANT) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到內部帳號");
  const nextRole = input.role ?? user.role;
  const nextActive = input.isActive ?? user.isActive;
  if (user.role === UserRole.ADMIN && user.isActive && (nextRole !== UserRole.ADMIN || !nextActive)) {
    const others = await prisma.user.count({ where: { role: UserRole.ADMIN, isActive: true, id: { not: user.id } } });
    if (others === 0) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "不能停用或調降最後一位管理員");
  }
  const updated = await prisma.user.update({
    where: { id },
    data: { displayName: input.displayName ?? user.displayName, role: nextRole, isActive: nextActive },
  });
  // 升為管理員時補齊員工功能，確保可覆寫各模組。
  if (nextRole === UserRole.ADMIN && user.role !== UserRole.ADMIN) {
    await ensureUserFeatures(id, UserRole.ADMIN);
    await prisma.userFeature.updateMany({
      where: { userId: id, featureKey: { in: STAFF_FEATURES.map((item) => item.key) } },
      data: { enabled: true },
    });
  }
  if (!updated.isActive) await prisma.session.deleteMany({ where: { userId: id } });
  await prisma.auditLog.create({
    data: { actorId: actor.id, action: "USER_UPDATE", entityType: "User", entityId: id, requestId: id, safeChanges: { role: updated.role, isActive: updated.isActive } },
  });
  return { id: updated.id, isActive: updated.isActive, role: updated.role };
}

export async function listOrganizations(query: string | undefined, page: number, pageSize: number) {
  const where = query
    ? { OR: [{ organizationName: { contains: query, mode: "insensitive" as const } }, { taxId: { contains: query } }] }
    : {};
  const [total, rows] = await prisma.$transaction([
    prisma.organization.count({ where }),
    prisma.organization.findMany({ where, orderBy: { organizationName: "asc" }, skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return {
    items: rows.map((org) => ({
      id: org.id,
      organizationName: org.organizationName,
      organizationNameEn: org.organizationNameEn,
      taxId: org.taxId,
      contactName: org.contactName,
      contactPhone: org.contactPhone,
      contactEmail: org.contactEmail,
      address: org.address,
      addressEn: org.addressEn,
      businessRegistrationName: org.businessRegistrationName,
      businessRegistrationAddress: org.businessRegistrationAddress,
      companyScale: org.companyScale,
      muslimTeam: normalizeMuslimTeam(org.muslimTeam),
      categoryStaff: normalizeCategoryStaffMap(org.categoryStaff),
      promoIntroZh: org.promoIntroZh,
      promoIntroEn: org.promoIntroEn,
      createdAt: org.createdAt.toISOString(),
      updatedAt: org.updatedAt.toISOString(),
    })),
    meta: pageMeta(page, pageSize, total),
  };
}

const PROFILE_WIDE_FEATURES = [
  "users.manage",
  "payments.quote",
  "payments.reconcile",
  "payments.manage",
  "contracts.issue",
  "training.manage",
] as const;

/** 後台點業者名稱看的資料。承辦若只有審查權限，只能看有自己可見案件的業者，案件也只列可見的。 */
export async function organizationProfile(actor: SessionActor, lookup: OrganizationLookup): Promise<OrganizationProfile> {
  if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.CASE_OFFICER) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
  const { enabledFeatureKeys } = await import("../platform/access");
  const { officerCaseWhere } = await import("../applications/service");
  const keys = await enabledFeatureKeys(actor.id, actor.role);
  const wide = PROFILE_WIDE_FEATURES.some((key) => keys.includes(key));
  const reviews = keys.includes("applications.initial_review") || keys.includes("applications.site_review") || keys.includes("applications.review") || keys.includes("applications.decide");
  if (!wide && !reviews) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號目前沒有此功能");

  let organizationId = lookup.organizationId ?? null;
  if (lookup.userId) {
    const user = await prisma.user.findUnique({ where: { id: lookup.userId }, select: { organizationId: true, role: true } });
    organizationId = user?.role === UserRole.APPLICANT ? user.organizationId : null;
  }
  if (lookup.applicationId) {
    const app = await prisma.application.findUnique({ where: { id: lookup.applicationId }, select: { organizationId: true } });
    organizationId = app?.organizationId ?? null;
  }
  if (!organizationId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");

  const limited = !wide && actor.role === UserRole.CASE_OFFICER;
  const appWhere: Prisma.ApplicationWhereInput = limited ? { AND: [{ organizationId }, officerCaseWhere(actor.id)] } : { organizationId };
  const [org, accounts, applications, payments, contracts, documents] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId } }),
    prisma.user.findMany({ where: { organizationId, role: UserRole.APPLICANT }, orderBy: { createdAt: "asc" }, select: { id: true, email: true, displayName: true, isActive: true, createdAt: true } }),
    prisma.application.findMany({ where: appWhere, orderBy: { updatedAt: "desc" }, take: 20, select: { id: true, applicationNo: true, status: true, updatedAt: true, category: { select: { name: true } } } }),
    prisma.paymentRecord.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, planName: true, amount: true, status: true, createdAt: true } }),
    prisma.contractRecord.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, contractNo: true, title: true, status: true, pdfFileId: true, officialPdfFileId: true } }),
    prisma.organizationDocument.findMany({
      where: { organizationId },
      include: { file: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  if (!org) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  if (limited && applications.length === 0) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
  const visibleAppIds = applications.map((app) => app.id);
  const certifications = visibleAppIds.length
    ? await prisma.certification.findMany({
        where: { applicationId: { in: visibleAppIds } },
        orderBy: { registeredAt: "desc" },
        take: 20,
        select: {
          id: true,
          applicationId: true,
          certificateNo: true,
          issuedOnDate: true,
          startsOnDate: true,
          validUntilDate: true,
          application: { select: { applicationNo: true, category: { select: { name: true } } } },
        },
      })
    : [];
  return {
    organization: {
      id: org.id,
      organizationName: org.organizationName,
      organizationNameEn: org.organizationNameEn,
      taxId: org.taxId,
      contactName: org.contactName,
      contactPhone: org.contactPhone,
      contactEmail: org.contactEmail,
      address: org.address,
      addressEn: org.addressEn,
      businessRegistrationName: org.businessRegistrationName,
      businessRegistrationAddress: org.businessRegistrationAddress,
      companyScale: org.companyScale,
      muslimTeam: normalizeMuslimTeam(org.muslimTeam),
      categoryStaff: normalizeCategoryStaffMap(org.categoryStaff),
      promoIntroZh: org.promoIntroZh,
      promoIntroEn: org.promoIntroEn,
      createdAt: org.createdAt.toISOString(),
      updatedAt: org.updatedAt.toISOString(),
    },
    accounts: accounts.map((user) => ({ ...user, createdAt: user.createdAt.toISOString() })),
    applications: applications.map((app) => ({ id: app.id, applicationNo: app.applicationNo, categoryName: app.category.name, status: app.status, updatedAt: app.updatedAt.toISOString() })),
    payments: payments.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    contracts: contracts.map((row) => ({
      id: row.id,
      contractNo: row.contractNo,
      title: row.title,
      status: row.status,
      hasPdf: Boolean(row.pdfFileId || row.officialPdfFileId),
    })),
    certifications: certifications.map((row) => ({
      id: row.id,
      applicationId: row.applicationId,
      applicationNo: row.application.applicationNo,
      categoryName: row.application.category.name,
      certificateNo: row.certificateNo,
      issuedOnDate: row.issuedOnDate,
      startsOnDate: row.startsOnDate,
      validUntilDate: row.validUntilDate,
    })),
    documents: documents.map((row) => ({
      id: row.id,
      fileId: row.fileId,
      label: row.label,
      kind: row.kind,
      originalName: row.file.originalName,
      mimeType: row.file.mimeType,
      sizeBytes: row.file.sizeBytes,
      createdAt: row.createdAt.toISOString(),
    })),
    applicationsLimited: limited,
  };
}

export async function upsertCertification(actor: SessionActor, applicationId: string, input: { certificateNo: string; issuedOnDate: string; startsOnDate?: string; validUntilDate?: string; templateKey?: string }) {
  const { assertCertificationDates, composeCertificateBody } = await import("../platform/certificates");
  const { certificateDefaultUntil, validateCertificationDates } = await import("@mf/contracts");
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { id: true, applicationNo: true, organizationId: true, priorApplicationId: true, sourceSystem: true, sourceRecordKey: true, status: true, formData: true },
  });
  if (!app) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  const signed = await prisma.contractRecord.findFirst({
    where: {
      applicationId,
      organizationId: app.organizationId,
      status: { in: ["SIGNED", "RENEWED"] },
    },
    select: { id: true, fillSnapshot: true, applicationId: true },
  });
  const existing = await prisma.certification.findUnique({ where: { applicationId } });
  if (!signed || signed.applicationId !== applicationId) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "請先完成簽約確認後再核發證書");
  }
  if (app.status !== ApplicationStatus.APPROVED && !existing) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "現場查核核定後才能核發證書");
  }
  const { loadCertificateEligibility, issueSnapshotOf } = await import("../applications/certificate-eligibility");
  const eligibility = existing ? null : await loadCertificateEligibility(app);
  if (!existing && eligibility && !eligibility.learningComplete) {
    throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, eligibility.blockers[0] ?? "尚未完成考試或單位資料，不能發證");
  }
  if (!existing) {
    const reported = await prisma.application.findUnique({ where: { id: applicationId }, select: { learningReportedAt: true } });
    if (!reported?.learningReportedAt) {
      throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "業者尚未回報學習完成，不能發證");
    }
  }
  if (!existing) {
    const { certificatePrintFieldIssues } = await import("@mf/contracts");
    const form = app.formData && typeof app.formData === "object" && !Array.isArray(app.formData)
      ? app.formData as Record<string, unknown>
      : {};
    const printIssues = certificatePrintFieldIssues(form);
    if (printIssues.length) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, printIssues[0]!.message);
    }
  }
  if (existing) {
    const storedStartsOn = existing.startsOnDate || existing.issuedOnDate;
    if (input.startsOnDate && input.startsOnDate !== storedStartsOn) {
      throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "已核發證書的生效日期不可直接修改");
    }
    if (input.validUntilDate && input.validUntilDate !== existing.validUntilDate) {
      throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "已核發證書的到期日期不可直接修改");
    }
  }
  const resolvedStartsOn = existing
    ? (existing.startsOnDate || existing.issuedOnDate)
    : (input.startsOnDate || input.issuedOnDate);
  const resolvedUntil = existing
    ? existing.validUntilDate
    : (input.validUntilDate || certificateDefaultUntil(resolvedStartsOn, 12));
  if (!resolvedUntil) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇證書到期日");
  const dateIssues = validateCertificationDates(input.issuedOnDate, resolvedUntil);
  if (dateIssues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, dateIssues[0]!.message);
  if (resolvedStartsOn > resolvedUntil) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "到期日不可早於生效日");
  assertCertificationDates(input.issuedOnDate, resolvedUntil, resolvedStartsOn);
  {
    const { resolveRenewalPriorLink } = await import("../applications/renewal-link");
    const { renewalCertificateStartIssue } = await import("@mf/contracts");
    const link = await resolveRenewalPriorLink(app);
    const issue = link ? renewalCertificateStartIssue(input.issuedOnDate, link.previousEndsOn) : null;
    if (issue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issue);
  }
  const taken = await prisma.certification.findUnique({ where: { certificateNo: input.certificateNo }, select: { applicationId: true } });
  if (taken && taken.applicationId !== applicationId) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "此證書編號已使用，請更換編號。");
  }
  const composed = await composeCertificateBody(applicationId, {
    certificateNo: input.certificateNo,
    issuedOnDate: input.issuedOnDate,
    validUntilDate: resolvedUntil,
    templateKey: input.templateKey,
  });
  let saved;
  try {
    saved = await prisma.$transaction(async (tx) => {
    if (!existing) {
      const latest = await loadCertificateEligibility({
        id: app.id,
        applicationNo: (await tx.application.findUnique({ where: { id: applicationId }, select: { applicationNo: true } }))!.applicationNo,
        organizationId: app.organizationId,
        status: app.status,
      });
      if (!latest.learningComplete) {
        throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, latest.blockers[0] ?? "尚未完成考試或單位資料，不能發證");
      }
      const latestApp = await tx.application.findUnique({ where: { id: applicationId }, select: { learningReportedAt: true, status: true } });
      if (!latestApp?.learningReportedAt) {
        throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "業者尚未回報學習完成，不能發證");
      }
      if (latestApp.status !== ApplicationStatus.APPROVED) {
        throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "現場查核核定後才能核發證書");
      }
    }
    const duplicate = await tx.certification.findUnique({ where: { applicationId } });
    if (!existing && duplicate) {
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "這件已經核發證書");
    }
    return tx.certification.upsert({
    where: { applicationId },
    create: {
      applicationId,
      certificateNo: input.certificateNo,
      issuedOnDate: input.issuedOnDate,
      startsOnDate: resolvedStartsOn,
      validUntilDate: resolvedUntil,
      templateKey: composed.templateKey,
      bodyHtml: composed.bodyHtml,
      productAnnex: composed.productAnnex ?? undefined,
      issueSnapshot: eligibility ? issueSnapshotOf(eligibility, { applicationId }) : undefined,
      registeredById: actor.id,
    },
    update: {
      certificateNo: input.certificateNo,
      issuedOnDate: input.issuedOnDate,
      templateKey: composed.templateKey,
      bodyHtml: composed.bodyHtml,
      productAnnex: composed.productAnnex ?? undefined,
      registeredById: actor.id,
    },
    });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "此證書編號已使用，請更換編號。");
    }
    throw error;
  }
  await prisma.auditLog.create({
    data: { actorId: actor.id, action: "CERTIFICATION_SAVE", entityType: "Certification", entityId: saved.id, requestId: saved.id, safeChanges: { certificateNo: saved.certificateNo, templateKey: composed.templateKey, startsOnDate: saved.startsOnDate, validUntilDate: saved.validUntilDate } },
  });
  // 續約提醒改以合約到期日為準；證書只同步編號與核發日，不反向改寫合約效期。
  await prisma.renewalCase.updateMany({
    where: { certificationId: saved.id },
    data: {
      certificateNo: saved.certificateNo,
      certificateIssuedOn: saved.issuedOnDate,
      certificateValidUntil: saved.validUntilDate,
    },
  });
  const { completeRenewalForSuccessor } = await import("../platform/renewals");
  await completeRenewalForSuccessor(applicationId);
  const validity = certificationValidity(saved);
  return {
    id: saved.id,
    applicationId,
    applicationNo: composed.app.applicationNo,
    organizationName: composed.app.organization.organizationName,
    certificateNo: saved.certificateNo,
    issuedOnDate: saved.issuedOnDate,
    startsOnDate: saved.startsOnDate,
    validUntilDate: saved.validUntilDate,
    templateKey: saved.templateKey,
    templateTitle: composed.templateTitle,
    bodyHtml: saved.bodyHtml,
    hasDocument: Boolean(saved.bodyHtml),
    isCurrent: validity.isCurrent,
    validityLabel: validity.label,
    registeredAt: saved.registeredAt.toISOString(),
  };
}

export async function myCertifications(actor: SessionActor) {
  // 清單只回已正式核發的驗證證書與起迄；下載另由 certificationDocument 逐案核對。
  if (actor.role === UserRole.APPLICANT && !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有所屬業者");
  }
  const rows = await prisma.certification.findMany({
    where: { application: { organizationId: actor.organizationId ?? "00000000-0000-0000-0000-000000000000" } },
    include: { application: { include: { organization: true } } },
    orderBy: { registeredAt: "desc" },
  });
  return rows.map((row) => {
    const validity = certificationValidity(row);
    return {
      id: row.id,
      applicationId: row.applicationId,
      applicationNo: row.application.applicationNo,
      organizationName: row.application.organization.organizationName,
      certificateNo: row.certificateNo,
      issuedOnDate: row.issuedOnDate,
      startsOnDate: row.startsOnDate,
      validUntilDate: row.validUntilDate,
      templateKey: row.templateKey,
      templateTitle: row.templateKey ? findCertificateTemplateDef(row.templateKey)?.titleZh ?? null : null,
      bodyHtml: row.bodyHtml,
      hasDocument: Boolean(row.bodyHtml),
      isCurrent: validity.isCurrent,
      validityLabel: validity.label,
      registeredAt: row.registeredAt.toISOString(),
    };
  });
}

const orgHeaders = ["organizationName", "taxId", "contactName", "contactPhone", "contactEmail", "address"];
const draftHeaders = ["taxId", "categoryCode", "siteName", "siteAddress", "applicationDescription", "sourceRecordKey"];

export function importTemplate(type: "ORGANIZATIONS" | "APPLICATION_DRAFTS") {
  return toCsv(type === "ORGANIZATIONS" ? orgHeaders : draftHeaders, []);
}

export async function previewImport(actor: SessionActor, type: ImportBatchType, csvText: string) {
  const digest = createHash("sha256").update(csvText).digest("hex");
  const { headers, records } = rowsToObjects(parseCsv(csvText));
  const expected = type === ImportBatchType.ORGANIZATIONS ? orgHeaders : draftHeaders;
  const rows = [];
  for (const [index, record] of records.entries()) {
    const messages: string[] = [];
    if (expected.some((header) => !headers.includes(header))) messages.push(`標題需包含：${expected.join(", ")}`);
    if (type === ImportBatchType.ORGANIZATIONS) {
      if (!/^\d{8}$/.test(record.taxId ?? "")) messages.push("taxId 暫定需為 8 位數字");
      if (!record.organizationName) messages.push("organizationName 必填");
    } else if (!record.taxId || !record.categoryCode || !record.sourceRecordKey) {
      messages.push("taxId、categoryCode、sourceRecordKey 必填");
    }
    rows.push({ rowNumber: index + 2, ok: messages.length === 0, messages, preview: record });
  }
  const batch = await prisma.importBatch.create({
    data: {
      type,
      fileDigest: digest,
      createdById: actor.id,
      status: ImportBatchStatus.PREVIEWED,
      rowCount: records.length,
      resultSummary: { rows, records, ready: rows.every((row) => row.ok) && records.length > 0 },
    },
  });
  return { id: batch.id, type, status: batch.status, rowCount: records.length, errorCount: rows.filter((row) => !row.ok).length, rows };
}

export async function commitImport(actor: SessionActor, id: string, requestId: string) {
  const existing = await prisma.importBatch.findUnique({ where: { id } });
  if (!existing || existing.createdById !== actor.id) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到匯入批次");
  if (existing.status === ImportBatchStatus.COMMITTED && existing.commitKey === requestId) {
    return existing.resultSummary;
  }
  if (existing.status === ImportBatchStatus.COMMITTED) throw new ApiError(409, ErrorCodes.VALIDATION_ERROR, "此批次已匯入");
  const summary = existing.resultSummary as { ready?: boolean; records?: Record<string, string>[] };
  if (!summary.ready || !summary.records) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "預覽仍有錯誤，尚未寫入");
  try {
    await prisma.$transaction(async (tx) => {
      if (existing.type === ImportBatchType.ORGANIZATIONS) {
        for (const record of summary.records ?? []) {
          await tx.organization.create({
            data: {
              organizationName: record.organizationName ?? "",
              taxId: record.taxId,
              contactName: record.contactName || null,
              contactPhone: record.contactPhone || null,
              contactEmail: record.contactEmail || null,
              address: record.address || null,
            },
          });
        }
      } else {
        for (const record of summary.records ?? []) {
          const organization = await tx.organization.findUnique({ where: { taxId: record.taxId ?? "" } });
          const category = await tx.applicationCategory.findUnique({
            where: { code: record.categoryCode ?? "" },
            include: { versions: { orderBy: { version: "desc" }, take: 1 } },
          });
          const version = category?.versions[0];
          if (!organization || !version) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `找不到業者或類別：${record.taxId} / ${record.categoryCode}`);
          const owner = await tx.user.findFirst({ where: { organizationId: organization.id, role: UserRole.APPLICANT } });
          if (!owner) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此業者尚無申請人帳號，不能建立草稿");
          const rows = await tx.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('application_no_seq')::int AS nextval`);
          const definition = parseCategoryDefinition(version.definition);
          const content = {
            organizationName: organization.organizationName,
            taxId: organization.taxId,
            contactName: organization.contactName,
            contactPhone: organization.contactPhone,
            contactEmail: organization.contactEmail,
            organizationAddress: organization.address,
            businessRegistrationName: organization.businessRegistrationName,
            businessRegistrationAddress: organization.businessRegistrationAddress,
            siteName: record.siteName || null,
            siteAddress: record.siteAddress || null,
            applicationDescription: record.applicationDescription || null,
            declarationAccepted: false,
            formData: {},
          };
          const issues = validateDraft(content, definition);
          if (issues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issues.map((issue) => issue.message).join("；"));
          await tx.application.create({
            data: {
              applicationNo: formatApplicationNo(taipeiYear(), rows[0]?.nextval ?? 0),
              organizationId: organization.id,
              createdById: owner.id,
              categoryId: category.id,
              categoryFormVersionId: version.id,
              status: ApplicationStatus.DRAFT,
              organizationNameSnapshot: content.organizationName,
              taxIdSnapshot: content.taxId,
              contactNameSnapshot: content.contactName,
              contactPhoneSnapshot: content.contactPhone,
              contactEmailSnapshot: content.contactEmail,
              organizationAddressSnapshot: content.organizationAddress,
              businessRegistrationNameSnapshot: content.businessRegistrationName,
              businessRegistrationAddressSnapshot: content.businessRegistrationAddress,
              siteName: content.siteName,
              siteAddress: content.siteAddress,
              applicationDescription: content.applicationDescription,
              sourceSystem: "CSV_IMPORT",
              sourceRecordKey: record.sourceRecordKey,
              formData: {},
            },
          });
        }
      }
      await tx.importBatch.update({
        where: { id },
        data: { status: ImportBatchStatus.COMMITTED, commitKey: requestId, resultSummary: { ...summary, committed: summary.records?.length ?? 0 } },
      });
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "整批未匯入。請確認統編、類別與 sourceRecordKey 沒有重複。");
  }
  await prisma.auditLog.create({
    data: { actorId: actor.id, action: "IMPORT_COMMIT", entityType: "ImportBatch", entityId: id, requestId, safeChanges: { type: existing.type, rowCount: existing.rowCount } },
  });
  const saved = await prisma.importBatch.findUnique({ where: { id } });
  return saved?.resultSummary ?? { committed: 0 };
}

export async function exportApplications(actor: SessionActor) {
  const where = actor.role === UserRole.ADMIN ? {} : officerCaseWhere(actor.id);
  const rows = await prisma.application.findMany({ where, include: { organization: true, category: true }, orderBy: { applicationNo: "asc" }, take: 5000 });
  await prisma.auditLog.create({
    data: { actorId: actor.id, action: "EXPORT_APPLICATIONS", entityType: "Application", requestId: await sha256Hex(`${actor.id}:${rows.length}`), safeChanges: { count: rows.length } },
  });
  return toCsv(
    ["applicationNo", "organizationName", "taxId", "categoryCode", "status", "submittedAt"],
    rows.map((row) => [row.applicationNo, row.organization.organizationName, row.taxIdSnapshot ?? "", row.category.code, row.status, row.submittedAt?.toISOString() ?? ""]),
  );
}

export async function listAudit(page: number, pageSize: number, category?: string) {
  const cutoff = auditRetentionCutoff();
  await prisma.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
  const where = auditWhere(category, cutoff);
  const [total, rows] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, include: { actor: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorName: row.actor?.displayName ?? null,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      requestId: row.requestId,
      safeChanges: (row.safeChanges ?? {}) as Record<string, unknown>,
      createdAt: row.createdAt.toISOString(),
    })),
    meta: pageMeta(page, pageSize, total),
  };
}

function auditWhere(category: string | undefined, cutoff: Date): Prisma.AuditLogWhereInput {
  const createdAt = { gte: cutoff };
  if (!category) return { createdAt };
  if (category === "SYSTEM") return { createdAt, action: { notIn: auditActionsOutsideSystem() } };
  return { createdAt, action: { in: auditActionsIn(category as AuditCategory) } };
}
