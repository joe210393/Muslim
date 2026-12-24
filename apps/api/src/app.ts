import {
  APP_NAME,
  COURSE_VIDEO_MAX_BYTES,
  DEMO_CONTACT_EMAIL,
  decodeUploadedText,
  ATTACHMENT_MIME_TYPES,
  FILE_POLICY,
  ErrorCodes,
  UserRole,
  applicationListQuerySchema,
  applicationPatchSchema,
  assignApplicationSchema,
  attendancePatchSchema,
  courseQuizInviteRedeemSchema,
  courseQuizInviteSendSchema,
  courseRosterQuizInviteSchema,
  courseAttendanceCorrectSchema,
  issueTrainingPaymentSchema,
  quizMailEnterSchema,
  examRosterWriteSchema,
  quizMailInviteSendSchema,
  quizMailRetakeSendSchema,
  quizMailCopyLinkSchema,
  quizMailStartSchema,
  quizMailSubmitSchema,
  watchProgressSchema,
  certificationWriteSchema,
  changePasswordRequestSchema,
  courseWriteSchema,
  createApplicationSchema,
  createStaffUserSchema,
  forgotPasswordRequestSchema,
  loginRequestSchema,
  demoSwitchRequestSchema,
  normalizeCategoryStaffMap,
  normalizeMuslimTeam,
  organizationLookupSchema,
  organizationPatchSchema,
  validateCategoryStaffForCode,
  paginationQuerySchema,
  auditListQuerySchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
  reviewActionSchema,
  saveFieldReviewsSchema,
  saveSiteCheckSchema,
  saveSiteReviewFormSchema,
  updateSiteReviewScheduleSchema,
  submitApplicationSchema,
  updateStaffUserSchema,
  parseCategoryDefinition,
  siteContentWriteSchema,
  contractTemplateCreateSchema,
  contractTemplateWriteSchema,
  certificateTemplateWriteSchema,
  issueContractSchema,
  issuePreparedContractSchema,
  reviseContractSchema,
  voidContractSchema,
  sealReviewContractSchema,
  contractRenewalSchema,
  featureToggleSchema,
  integrationWriteSchema,
  contentSlotSchema,
  savedReportWriteSchema,
  reportPreviewRequestSchema,
  servicePlanWriteSchema,
  servicePlanUpdateSchema,
  paymentRecordWriteSchema,
  mailSendSchema,
  mailTemplateWriteSchema,
  caseInfoCopyWriteSchema,
} from "@mf/contracts";
import { getEnv, publicSiteBaseUrl, repoRoot } from "./config/env";
import { prisma } from "@mf/db/server";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import multer from "multer";
import path from "node:path";
import { z } from "zod";
import { ApiError } from "./lib/errors";
import { errorMiddleware, ok, route } from "./lib/http";
import { csrfGuard, isStaff, loadActor, requireActor, requireRoles } from "./middleware/auth";
import * as admin from "./modules/admin/service";
import * as applications from "./modules/applications/service";
import * as formEditor from "./modules/applications/form-editor";
import * as auth from "./modules/auth/service";
import * as files from "./modules/files/service";
import * as training from "./modules/training/service";
import * as basicTraining from "./modules/training/basic";
import * as quizMail from "./modules/training/quiz-mail";
import { syncUncertifiedExamRostersFromStaff } from "./modules/training/roster-sync";
import * as access from "./modules/platform/access";
import * as siteContent from "./modules/platform/content";
import * as sitePages from "./modules/platform/site-pages";
import * as contracts from "./modules/platform/contracts";
import * as contractSeals from "./modules/platform/contract-seals";
import * as organizationDocuments from "./modules/platform/organization-documents";
import * as operationSettings from "./modules/platform/operation-settings";
import * as caseInfoCopy from "./modules/platform/case-info-copy";
import * as systemConnection from "./modules/platform/system-connection";
import * as certificates from "./modules/platform/certificates";
import * as reports from "./modules/reports/service";
import * as payments from "./modules/payments/service";
import * as renewals from "./modules/platform/renewals";
import * as surveys from "./modules/platform/surveys";
import * as notices from "./modules/notifications/list";
import * as mailDesk from "./modules/notifications/desk";
import { createStorage } from "./storage/storage";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: FILE_POLICY.maxFileBytes } });
const uploadVideo = multer({ storage: multer.memoryStorage(), limits: { fileSize: COURSE_VIDEO_MAX_BYTES } });
const uploadAttachment = multer({ storage: multer.memoryStorage(), limits: { fileSize: COURSE_VIDEO_MAX_BYTES } });

export function createApp() {
  const env = getEnv();
  const storage = createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: env.APP_ENV === "production" ? env.APP_BASE_URL : env.WEB_DEV_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "8mb" }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    const requestId = req.header("x-request-id") ?? crypto.randomUUID();
    Object.assign(req, { requestId });
    res.setHeader("x-request-id", requestId);
    next();
  });

  app.get("/health/live", (_req, res) => res.json({ ok: true }));
  app.get("/health/ready", route(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  }));

  const api = express.Router();
  api.use(csrfGuard);

  api.get("/public-config", route(async (req, res) => {
    const setting = await operationSettings.getOperationSetting();
    ok(res, req, {
      appName: APP_NAME,
      dataMode: "api" as const,
      demoMode: env.DEMO_MODE && req.header("x-mf-gate-channel") !== "owner",
      maxFileBytes: setting.attachmentMaxBytes,
      maxApplicationBytes: Math.max(FILE_POLICY.maxApplicationBytes, setting.attachmentMaxBytes),
      allowedMimeTypes: [...ATTACHMENT_MIME_TYPES],
      contactEmail: DEMO_CONTACT_EMAIL,
      contactNote: "聯絡資訊為占位，正式窗口待確認。",
    });
  }));

  api.get("/auth/csrf", route(async (req, res) => ok(res, req, { csrfToken: auth.setCsrfCookie(res, env) })));
  api.post("/auth/register", route(async (req, res) => ok(res, req, await auth.register(env, res, registerRequestSchema.parse(req.body), req.ip ?? "local"))));
  api.post("/auth/login", route(async (req, res) => ok(res, req, await auth.login(env, res, loginRequestSchema.parse(req.body), req.ip ?? "local", req.header("x-mf-gate-channel") === "owner"))));
  api.post("/auth/demo-switch", route(async (req, res) => {
    ok(res, req, await auth.demoSwitch(env, res, await requireActor(req), demoSwitchRequestSchema.parse(req.body), req.cookies?.mf_session));
  }));
  api.post("/auth/logout", route(async (req, res) => {
    await auth.logout(res, req.cookies?.mf_session);
    ok(res, req, { message: "已登出" });
  }));
  api.get("/auth/me", route(async (req, res) => {
    const actor = await loadActor(req);
    ok(res, req, actor ? await auth.publicUser(actor) : null);
  }));
  api.post("/auth/forgot-password", route(async (req, res) => ok(res, req, await auth.forgotPassword(env, forgotPasswordRequestSchema.parse(req.body), req.ip ?? "local"))));
  api.post("/auth/reset-password", route(async (req, res) => ok(res, req, await auth.resetPassword(resetPasswordRequestSchema.parse(req.body)))));
  api.post("/auth/change-password", route(async (req, res) => ok(res, req, await auth.changePassword(await requireActor(req), changePasswordRequestSchema.parse(req.body)))));

  api.get("/organizations/me", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!actor.organizationId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "此帳號沒有業者資料");
    const org = await prisma.organization.findUnique({ where: { id: actor.organizationId } });
    if (!org) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者資料");
    ok(res, req, {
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
      updatedAt: org.updatedAt.toISOString(),
    });
  }));
  api.patch("/organizations/me", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.APPLICANT]);
    if (!actor.organizationId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者資料");
    const patch = organizationPatchSchema.parse(req.body);
    if (patch.categoryStaff) {
      for (const [code, profile] of Object.entries(patch.categoryStaff)) {
        const issues = validateCategoryStaffForCode(code, profile, { kitchen: code === "CAT_01K" });
        if (issues.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issues.map((item) => item.message).join("、"), issues);
      }
    }
    const org = await prisma.organization.update({
      where: { id: actor.organizationId },
      data: {
        ...(patch.organizationName !== undefined ? { organizationName: patch.organizationName } : {}),
        ...(patch.organizationNameEn !== undefined ? { organizationNameEn: patch.organizationNameEn } : {}),
        ...(patch.taxId !== undefined ? { taxId: patch.taxId || null } : {}),
        ...(patch.contactName !== undefined ? { contactName: patch.contactName } : {}),
        ...(patch.contactPhone !== undefined ? { contactPhone: patch.contactPhone } : {}),
        ...(patch.contactEmail !== undefined ? { contactEmail: patch.contactEmail } : {}),
        ...(patch.address !== undefined ? { address: patch.address } : {}),
        ...(patch.addressEn !== undefined ? { addressEn: patch.addressEn } : {}),
        ...(patch.businessRegistrationName !== undefined ? { businessRegistrationName: patch.businessRegistrationName } : {}),
        ...(patch.businessRegistrationAddress !== undefined ? { businessRegistrationAddress: patch.businessRegistrationAddress } : {}),
        ...(patch.companyScale !== undefined ? { companyScale: patch.companyScale } : {}),
        ...(patch.muslimTeam !== undefined ? { muslimTeam: patch.muslimTeam } : {}),
        ...(patch.categoryStaff !== undefined ? { categoryStaff: patch.categoryStaff } : {}),
        ...(patch.promoIntroZh !== undefined ? { promoIntroZh: patch.promoIntroZh } : {}),
        ...(patch.promoIntroEn !== undefined ? { promoIntroEn: patch.promoIntroEn } : {}),
      },
    });
    if (patch.categoryStaff) {
      await syncUncertifiedExamRostersFromStaff(org.id, normalizeCategoryStaffMap(org.categoryStaff));
    }
    await prisma.auditLog.create({ data: { actorId: actor.id, action: "ORGANIZATION_UPDATE", entityType: "Organization", entityId: org.id, requestId: crypto.randomUUID(), safeChanges: { fields: Object.keys(patch) } } });
    ok(res, req, {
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
      updatedAt: org.updatedAt.toISOString(),
    });
  }));
  api.get("/organizations/me/documents", route(async (req, res) => {
    ok(res, req, await organizationDocuments.listOrganizationDocuments(await requireActor(req)));
  }));
  api.post("/organizations/me/documents", upload.single("file"), route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.APPLICANT]);
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇檔案");
    const label = typeof req.body?.label === "string" ? req.body.label : "";
    const kind = typeof req.body?.kind === "string" ? req.body.kind : undefined;
    ok(res, req, await organizationDocuments.uploadOrganizationDocument(actor, storage, label, req.file, kind));
  }));
  api.delete("/organizations/me/documents/:id", route(async (req, res) => {
    ok(res, req, await organizationDocuments.deleteOrganizationDocument(await requireActor(req), String(req.params.id)));
  }));

  api.get("/application-categories", route(async (req, res) => {
    const categories = await prisma.applicationCategory.findMany({ where: { isActive: true }, include: { versions: { orderBy: { version: "desc" }, take: 1 } }, orderBy: { displayOrder: "asc" } });
    ok(res, req, categories.flatMap((category) => {
      const version = category.versions[0];
      if (!version) return [];
      return [{
        id: category.id,
        code: category.code,
        name: category.name,
        description: category.description,
        isActive: category.isActive,
        displayOrder: category.displayOrder,
        wizardCardId: category.wizardCardId ?? null,
        latestVersion: { id: version.id, version: version.version, configurationStatus: version.configurationStatus, definition: parseCategoryDefinition(version.definition) },
      }];
    }));
  }));

  api.get("/applications", route(async (req, res) => {
    const actor = await requireActor(req);
    const query = applicationListQuerySchema.parse(req.query);
    const result = await applications.listApplications(actor, query);
    ok(res, req, result.items, result.meta);
  }));
  api.post("/applications", route(async (req, res) => {
    const actor = await requireActor(req);
    await access.assertFeature(actor, "applications.create");
    const body = createApplicationSchema.parse(req.body);
    ok(res, req, await applications.createDraft(actor, body.categoryId, body.staff, body.paymentId));
  }));
  api.delete("/applications/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    await access.assertFeature(actor, "applications.create");
    await applications.deleteDraft(actor, storage, String(req.params.id));
    ok(res, req, { deleted: true });
  }));
  api.get("/applications/:id/events", route(async (req, res) => ok(res, req, await applications.listEvents(await requireActor(req), String(req.params.id)))));
  api.get("/applications/:id/submissions", route(async (req, res) => ok(res, req, await applications.listSubmissions(await requireActor(req), String(req.params.id)))));
  api.post("/applications/:id/submit", route(async (req, res) => {
    const actor = await requireActor(req);
    await access.assertFeature(actor, "applications.create");
    const body = submitApplicationSchema.parse(req.body);
    ok(res, req, await applications.submitApplication(env, actor, String(req.params.id), body.expectedVersion, body.requestId));
  }));
  api.post("/applications/:id/resubmit", route(async (req, res) => {
    const actor = await requireActor(req);
    await access.assertFeature(actor, "applications.create");
    const body = submitApplicationSchema.parse(req.body);
    ok(res, req, await applications.resubmitApplication(env, actor, String(req.params.id), body.expectedVersion, body.requestId));
  }));
  api.post("/applications/:id/learning-report", route(async (req, res) => {
    const actor = await requireActor(req);
    await access.assertFeature(actor, "applications.create");
    const body = submitApplicationSchema.parse(req.body);
    ok(res, req, await applications.reportLearningComplete(actor, String(req.params.id), body.expectedVersion, body.requestId));
  }));
  api.post("/applications/:id/attachments", uploadAttachment.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇檔案");
    const requirementKey = String(req.body.requirementKey ?? "");
    ok(res, req, await files.addAttachment(await requireActor(req), storage, String(req.params.id), requirementKey, req.file));
  }));
  api.delete("/applications/:id/attachments/:attachmentId", route(async (req, res) => {
    ok(res, req, await files.removeAttachment(await requireActor(req), String(req.params.id), String(req.params.attachmentId)));
  }));
  api.get("/applications/:id", route(async (req, res) => ok(res, req, await applications.getApplication(await requireActor(req), String(req.params.id)))));
  api.patch("/applications/:id", route(async (req, res) => {
    const saved = await applications.updateDraft(await requireActor(req), String(req.params.id), applicationPatchSchema.parse(req.body));
    ok(res, req, saved);
  }));

  api.get("/files/:fileId/download", route(async (req, res) => {
    const file = await files.readAuthorizedFile(await requireActor(req), storage, String(req.params.fileId));
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.originalName)}"`);
    res.send(Buffer.from(file.bytes));
  }));

  api.get("/courses", route(async (req, res) => ok(res, req, await training.listCourses("public"))));
  api.get("/courses/:id", route(async (req, res) => ok(res, req, await training.getCourse(null, String(req.params.id)))));
  api.post("/courses/:id/public-registrations", route(async (req, res) => ok(res, req, await training.registerPublicCourse(String(req.params.id), req.body))));
  api.post("/courses/:id/enrollments", route(async (req, res) => ok(res, req, await training.enroll(await requireActor(req), String(req.params.id)))));
  api.post("/enrollments/:id/cancel", route(async (req, res) => ok(res, req, await training.cancelEnrollment(await requireActor(req), String(req.params.id)))));
  api.post("/enrollments/:id/watch", route(async (req, res) => ok(res, req, await training.recordWatch(await requireActor(req), String(req.params.id), watchProgressSchema.parse(req.body)))));
  api.get("/enrollments/:id/completion-nominees", route(async (req, res) => ok(res, req, await training.listCourseCompletionNominees(await requireActor(req), String(req.params.id)))));
  api.post("/enrollments/:id/completion-nominees", route(async (req, res) => ok(res, req, await training.submitCourseCompletionNominees(await requireActor(req), String(req.params.id), req.body))));
  api.get("/courses/:id/completion-roster-prefill", route(async (req, res) => {
    const applicationId = typeof req.query.applicationId === "string" ? req.query.applicationId : undefined;
    ok(res, req, await training.completionRosterPrefill(await requireActor(req), String(req.params.id), applicationId));
  }));
  api.get("/training/hour-proofs", route(async (req, res) => ok(res, req, await training.listHourProofs(await requireActor(req)))));
  api.get("/training/hour-proofs/:id/document", route(async (req, res) => {
    const file = await training.readHourProofDocument(await requireActor(req), storage, String(req.params.id));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/training/quiz-proofs", route(async (req, res) => ok(res, req, await quizMail.listQuizProofs(await requireActor(req)))));
  api.get("/training/quiz-proofs/:id/document", route(async (req, res) => {
    const file = await quizMail.readQuizProofDocument(await requireActor(req), String(req.params.id));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/enrollments/:id/video", route(async (req, res) => {
    const file = await training.readCourseVideo(await requireActor(req), storage, String(req.params.id));
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/enrollments/mine", route(async (req, res) => ok(res, req, await training.myEnrollments(await requireActor(req)))));
  api.get("/learning-records/mine", route(async (req, res) => ok(res, req, await training.myEnrollments(await requireActor(req)))));
  api.get("/training/policy", route(async (req, res) => {
    await requireActor(req);
    ok(res, req, await basicTraining.getPolicy());
  }));
  api.get("/training/basic", route(async (req, res) => ok(res, req, await basicTraining.basicStatus(await requireActor(req)))));
  api.get("/training/certificates", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.APPLICANT]);
    ok(res, req, await basicTraining.listMyCertificates(actor));
  }));
  api.post("/training/basic/modules/:moduleId/watch", route(async (req, res) => ok(res, req, await basicTraining.recordModuleWatch(await requireActor(req), String(req.params.moduleId), req.body))));
  api.get("/training/basic/modules/:moduleId/material", route(async (req, res) => {
    const file = await basicTraining.downloadModuleMaterial(await requireActor(req), storage, String(req.params.moduleId));
    res.setHeader("Content-Type", file.mimeType);
    const asciiName = file.name.replace(/[^\x20-\x7e]/g, "_") || "download";
    res.setHeader("Content-Disposition", `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.send(Buffer.from(file.bytes));
  }));
  api.post("/training/enrollments/:enrollmentId/quiz/start", route(async (req, res) => ok(res, req, await training.startCourseQuiz(await requireActor(req), String(req.params.enrollmentId)))));
  api.post("/training/enrollments/:enrollmentId/quiz", route(async (req, res) => ok(res, req, await training.submitCourseQuiz(await requireActor(req), String(req.params.enrollmentId), req.body))));
  api.post("/training/quiz-invites/redeem", route(async (req, res) => ok(res, req, await training.redeemCourseQuizInvite(await requireActor(req), courseQuizInviteRedeemSchema.parse(req.body)))));
  api.get("/public/quiz-mail/:token", route(async (req, res) => ok(res, req, await quizMail.publicQuizMailPreview(String(req.params.token)))));
  api.post("/public/quiz-mail/:token/enter", route(async (req, res) => ok(res, req, await quizMail.publicQuizMailEnter(String(req.params.token), quizMailEnterSchema.parse(req.body)))));
  api.post("/public/quiz-mail/:token/start", route(async (req, res) => ok(res, req, await quizMail.publicQuizMailStart(String(req.params.token), quizMailStartSchema.parse(req.body)))));
  api.post("/public/quiz-mail/:token/submit", route(async (req, res) => ok(res, req, await quizMail.publicQuizMailSubmit(String(req.params.token), quizMailSubmitSchema.parse(req.body)))));
  api.get("/training/quiz-mail", route(async (req, res) => {
    const track = typeof req.query.track === "string" && (req.query.track === "BASIC" || req.query.track === "ADVANCED")
      ? req.query.track
      : undefined;
    ok(res, req, await quizMail.listQuizMailInvites(await requireActor(req), track));
  }));
  api.post("/training/quiz-mail", route(async (req, res) => {
    ok(res, req, await quizMail.sendQuizMailInvites(await requireActor(req), quizMailInviteSendSchema.parse(req.body)));
  }));
  api.post("/training/quiz-mail/retake", route(async (req, res) => {
    ok(res, req, await quizMail.sendQuizMailRetakes(await requireActor(req), quizMailRetakeSendSchema.parse(req.body)));
  }));
  api.post("/training/quiz-mail/copy-link", route(async (req, res) => {
    ok(res, req, await quizMail.copyQuizMailLink(await requireActor(req), quizMailCopyLinkSchema.parse(req.body)));
  }));
  api.patch("/training/quiz-mail/:id/assembled", route(async (req, res) => {
    ok(res, req, await quizMail.setQuizMailAssembled(await requireActor(req), String(req.params.id), req.body));
  }));
  api.post("/training/quiz-mail/:id/certificate", route(async (req, res) => {
    ok(res, req, await quizMail.issueQuizMailCertificate(await requireActor(req), String(req.params.id)));
  }));
  api.get("/admin/training/quiz-mail", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    const track = typeof req.query.track === "string" && (req.query.track === "BASIC" || req.query.track === "ADVANCED")
      ? req.query.track
      : undefined;
    ok(res, req, await quizMail.listQuizMailInvites(actor, track));
  }));
  api.put("/admin/payments/:id/exam-roster", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await quizMail.savePaymentExamRoster(actor, String(req.params.id), examRosterWriteSchema.parse(req.body)));
  }));
  api.post("/admin/training/quiz-mail", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await quizMail.sendQuizMailInvites(actor, quizMailInviteSendSchema.parse(req.body)));
  }));
  api.patch("/admin/training/quiz-mail/:id/assembled", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await quizMail.setQuizMailAssembled(actor, String(req.params.id), req.body));
  }));
  api.post("/admin/training/quiz-mail/:id/certificate", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await quizMail.issueQuizMailCertificate(actor, String(req.params.id)));
  }));
  api.get("/admin/training/payments", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await payments.trainingPaymentDesk(actor));
  }));
  api.post("/admin/training/plans", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await payments.createPlan(actor, servicePlanWriteSchema.parse({ ...req.body, kind: "TRAINING" }), { feature: "training.manage" }));
  }));
  api.post("/admin/training/payments/issue", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await payments.issueTrainingPayment(actor, issueTrainingPaymentSchema.parse(req.body)));
  }));
  api.post("/admin/training/payments/reconcile", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await payments.confirmTrainingReconciliation(actor, req.body));
  }));
  api.get("/courses/:id/material", route(async (req, res) => {
    const file = await training.readCourseMaterial(await requireActor(req), storage, String(req.params.id));
    res.setHeader("Content-Type", file.mimeType);
    const asciiName = file.name.replace(/[^\x20-\x7e]/g, "_") || "download";
    res.setHeader("Content-Disposition", `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/training/authorized-resources", route(async (req, res) => {
    ok(res, req, await training.listAuthorizedResources(await requireActor(req), "portal"));
  }));
  api.get("/training/authorized-resources/:id/download", route(async (req, res) => {
    const file = await training.readAuthorizedResourceFile(await requireActor(req), storage, String(req.params.id));
    res.setHeader("Content-Type", file.mimeType);
    const asciiName = file.name.replace(/[^\x20-\x7e]/g, "_") || "download";
    res.setHeader("Content-Disposition", `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/admin/training/authorized-resources", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await training.listAuthorizedResources(actor, "manage"));
  }));
  api.post("/admin/training/authorized-resources", upload.single("file"), route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇檔案");
    const meta = {
      title: String(req.body?.title ?? ""),
      description: String(req.body?.description ?? ""),
      sortOrder: req.body?.sortOrder != null && req.body.sortOrder !== "" ? Number(req.body.sortOrder) : 0,
      isPublished: req.body?.isPublished === "false" || req.body?.isPublished === false ? false : true,
    };
    ok(res, req, await training.createAuthorizedResource(actor, storage, meta, req.file));
  }));
  api.patch("/admin/training/authorized-resources/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await training.updateAuthorizedResource(actor, String(req.params.id), req.body));
  }));
  api.delete("/admin/training/authorized-resources/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await training.deleteAuthorizedResource(actor, String(req.params.id)));
  }));
  api.post("/training/basic/quiz/start", route(async (req, res) => ok(res, req, await basicTraining.startQuiz(await requireActor(req)))));
  api.post("/training/basic/quiz", route(async (req, res) => ok(res, req, await basicTraining.submitQuiz(await requireActor(req), req.body))));
  api.get("/training/company-requests", route(async (req, res) => ok(res, req, await basicTraining.myCompanyRequests(await requireActor(req)))));
  api.post("/training/company-requests", route(async (req, res) => ok(res, req, await basicTraining.saveCompanyRequest(await requireActor(req), req.body))));
  api.patch("/training/company-requests/:id", route(async (req, res) => ok(res, req, await basicTraining.saveCompanyRequest(await requireActor(req), req.body, String(req.params.id)))));
  api.post("/training/company-requests/:id/submit", route(async (req, res) => {
    const body = z.object({ expectedVersion: z.number().int() }).parse(req.body);
    ok(res, req, await basicTraining.submitCompanyRequest(await requireActor(req), String(req.params.id), body.expectedVersion));
  }));
  api.get("/certifications/mine", route(async (req, res) => ok(res, req, await admin.myCertifications(await requireActor(req)))));
  api.get("/portal/summary", route(async (req, res) => ok(res, req, await admin.summaryFor(await requireActor(req)))));

  api.get("/admin/summary", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await admin.summaryFor(actor));
  }));
  api.get("/admin/reports", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    ok(res, req, await reports.listReports());
  }));
  api.post("/admin/reports/preview", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    ok(res, req, await reports.previewReport(actor, reportPreviewRequestSchema.parse(req.body).selections));
  }));
  api.post("/admin/reports", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    ok(res, req, await reports.saveReport(actor, savedReportWriteSchema.parse(req.body)));
  }));
  api.patch("/admin/reports/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    ok(res, req, await reports.saveReport(actor, savedReportWriteSchema.parse(req.body), z.string().uuid().parse(req.params.id)));
  }));
  api.delete("/admin/reports/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    await reports.deleteReport(actor, z.string().uuid().parse(req.params.id));
    ok(res, req, { message: "已刪除" });
  }));
  api.get("/admin/reports/:id/export", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    res.type("text/csv; charset=utf-8").send(await reports.exportReport(actor, z.string().uuid().parse(req.params.id)));
  }));
  api.get("/admin/applications/export", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    res.type("text/csv").send(await admin.exportApplications(actor));
  }));
  api.get("/admin/applications", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    const result = await applications.listApplications(actor, applicationListQuerySchema.parse(req.query));
    ok(res, req, result.items, result.meta);
  }));
  api.get("/admin/applications/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await applications.getApplication(actor, String(req.params.id)));
  }));
  api.post("/admin/applications/:id/assign", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "applications.decide");
    const body = assignApplicationSchema.parse(req.body);
    ok(res, req, await applications.assignApplication(env, actor, String(req.params.id), body.assignedToId, body.expectedVersion, body.requestId));
  }));
  api.post("/admin/applications/:id/actions", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.initial_review", "applications.site_review", "applications.review", "applications.decide"]);
    ok(res, req, await applications.reviewApplication(env, actor, String(req.params.id), reviewActionSchema.parse(req.body)));
  }));
  api.put("/admin/applications/:id/field-reviews", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.initial_review", "applications.site_review", "applications.review", "applications.decide"]);
    const body = saveFieldReviewsSchema.parse(req.body);
    ok(res, req, await applications.saveFieldReviews(actor, String(req.params.id), body.expectedVersion, body.fieldReviews));
  }));
  api.get("/admin/staff-options", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.initial_review", "applications.site_review", "applications.review", "applications.decide"]);
    ok(res, req, await applications.listStaffOptions());
  }));
  api.put("/admin/applications/:id/site-checks", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.site_review", "applications.review", "applications.decide"]);
    const body = saveSiteCheckSchema.parse(req.body);
    ok(
      res,
      req,
      await applications.saveSiteCheck(
        actor,
        String(req.params.id),
        body.expectedVersion,
        body.requirementKey,
        body.result,
        body.acknowledgerName,
        body.signatureDataUrl,
      ),
    );
  }));
  api.put("/admin/applications/:id/site-review-form", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.site_review", "applications.review", "applications.decide"]);
    const body = saveSiteReviewFormSchema.parse(req.body);
    ok(res, req, await applications.saveSiteReviewForm(actor, String(req.params.id), body));
  }));
  api.put("/admin/applications/:id/site-review-schedule", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.site_review", "applications.review", "applications.decide"]);
    const body = updateSiteReviewScheduleSchema.parse(req.body);
    ok(res, req, await applications.updateSiteReviewSchedule(actor, String(req.params.id), body.expectedVersion, body.siteReviewDate, body.siteReviewSlot, body.siteReviewTime));
  }));
  api.post("/admin/applications/:id/site-photos", uploadAttachment.single("file"), route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有審查權限");
    await access.assertAnyFeature(actor, ["applications.site_review", "applications.review", "applications.decide"]);
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇照片");
    const requirementKey = String(req.body.requirementKey ?? "");
    ok(res, req, await files.addSitePhoto(actor, storage, String(req.params.id), requirementKey, req.file));
  }));
  api.get("/applications/:id/document", route(async (req, res) => {
    const kind = String(req.query.kind ?? "application") === "site-review" ? "site-review" : "application";
    const file = await applications.applicationDocument(await requireActor(req), repoRoot(), String(req.params.id), kind);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/applications/:id/certification/document", route(async (req, res) => {
    const file = await certificates.certificationDocument(await requireActor(req), storage, repoRoot(), String(req.params.id));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/admin/certificate-templates", route(async (req, res) => ok(res, req, await certificates.listCertificateTemplates(await requireActor(req)))));
  api.patch("/admin/certificate-templates/:key", route(async (req, res) => {
    ok(res, req, await certificates.saveCertificateTemplate(await requireActor(req), String(req.params.key), certificateTemplateWriteSchema.parse(req.body)));
  }));
  api.post("/admin/certificate-templates/:key/logo", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    ok(res, req, await certificates.uploadCertificateLogo(await requireActor(req), storage, String(req.params.key), req.file));
  }));
  api.post("/admin/certificate-templates/:key/signature", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    ok(res, req, await certificates.uploadCertificateSignature(await requireActor(req), storage, String(req.params.key), req.file));
  }));
  api.get("/admin/certificate-templates/:key/logo", route(async (req, res) => {
    const file = await certificates.readTemplateMedia(await requireActor(req), storage, String(req.params.key), "logo");
    res.setHeader("Content-Type", file.mimeType);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/admin/certificate-templates/:key/signature", route(async (req, res) => {
    const file = await certificates.readTemplateMedia(await requireActor(req), storage, String(req.params.key), "signature");
    res.setHeader("Content-Type", file.mimeType);
    res.send(Buffer.from(file.bytes));
  }));
  api.post("/admin/applications/:id/certification", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "applications.decide");
    ok(res, req, await admin.upsertCertification(actor, String(req.params.id), certificationWriteSchema.parse(req.body)));
  }));
  api.patch("/admin/applications/:id/certification", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "applications.decide");
    ok(res, req, await admin.upsertCertification(actor, String(req.params.id), certificationWriteSchema.parse(req.body)));
  }));

  api.get("/admin/training/policy", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await basicTraining.getPolicy());
  }));
  api.put("/admin/training/policy", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.savePolicy(actor, req.body));
  }));
  api.put("/admin/training/basic-policy", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveBasicPolicy(actor, req.body));
  }));
  api.put("/admin/training/course-policy", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveCoursePolicy(actor, req.body));
  }));
  api.get("/admin/training/basic-modules", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.adminModules(actor));
  }));
  api.post("/admin/training/basic-modules", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveModule(actor, req.body));
  }));
  api.put("/admin/training/basic-modules/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveModule(actor, req.body, String(req.params.id)));
  }));
  api.post("/admin/training/basic-modules/:id/material", upload.single("file"), route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇教材檔");
    ok(res, req, await basicTraining.uploadModuleMaterial(actor, storage, String(req.params.id), req.file));
  }));
  api.get("/admin/training/question-bank", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.adminQuestionBank(actor));
  }));
  api.put("/admin/training/question-bank", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.replaceQuestionBank(actor, req.body));
  }));
  api.post("/admin/training/question-bank/questions", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveQuestion(actor, req.body));
  }));
  api.put("/admin/training/question-bank/questions/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveQuestion(actor, req.body, String(req.params.id)));
  }));
  api.delete("/admin/training/question-bank/questions/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.deleteQuestion(actor, String(req.params.id)));
  }));
  api.post("/admin/training/question-bank/upload", upload.single("file"), route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請上傳題庫檔");
    ok(res, req, await basicTraining.replaceQuestionBankFromText(actor, decodeUploadedText(req.file.buffer)));
  }));
  api.get("/admin/training/course-question-bank", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.adminCourseQuestionBank(actor));
  }));
  api.put("/admin/training/course-question-bank", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.replaceCourseQuestionBank(actor, req.body));
  }));
  api.post("/admin/training/course-question-bank/questions", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveCourseQuestion(actor, req.body));
  }));
  api.put("/admin/training/course-question-bank/questions/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.saveCourseQuestion(actor, req.body, String(req.params.id)));
  }));
  api.delete("/admin/training/course-question-bank/questions/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.deleteCourseQuestion(actor, String(req.params.id)));
  }));
  api.post("/admin/training/course-question-bank/upload", upload.single("file"), route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請上傳題庫檔");
    ok(res, req, await basicTraining.replaceCourseQuestionBankFromText(actor, decodeUploadedText(req.file.buffer)));
  }));
  api.get("/admin/training/company-requests", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.adminCompanyRequests(actor));
  }));
  api.post("/admin/training/company-requests/:id/review", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.reviewCompanyRequest(actor, String(req.params.id), req.body));
  }));
  api.get("/admin/training/certificates", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.listCertificates(actor));
  }));
  api.post("/admin/training/certificates", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await basicTraining.registerCertificate(actor, req.body));
  }));

  api.get("/admin/courses", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.listCourses("manage"));
  }));
  api.post("/admin/courses", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.saveCourse(actor, courseWriteSchema.parse(req.body)));
  }));
  api.get("/admin/courses/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.getCourse(actor, String(req.params.id)));
  }));
  api.patch("/admin/courses/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.saveCourse(actor, courseWriteSchema.parse(req.body), String(req.params.id)));
  }));
  api.post("/admin/courses/:id/video", uploadVideo.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇影片");
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    const durationSeconds = Number(req.body?.durationSeconds);
    ok(res, req, await training.uploadCourseVideo(actor, storage, String(req.params.id), req.file, durationSeconds));
  }));
  api.post("/admin/courses/:id/material", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇上課資料");
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.uploadCourseMaterial(actor, storage, String(req.params.id), req.file));
  }));
  api.post("/admin/courses/:id/image", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.uploadCourseImage(actor, storage, String(req.params.id), req.file));
  }));
  api.get("/admin/courses/:id/enrollments/export", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "reports.export");
    const items = await training.courseEnrollmentsAll(actor, String(req.params.id));
    const { toCsv } = await import("@mf/contracts");
    res.type("text/csv").send(toCsv(["userName", "userEmail", "status", "attendanceStatus", "attendedMinutes", "recognizedMinutes", "completion", "trainingCertificateNo", "trainingCertificateIssuedOn", "trainingCertificateValidUntil"], items.map((item) => [item.userName, item.userEmail, item.status, item.attendanceStatus, item.attendedMinutes, item.recognizedMinutes, item.completion, item.trainingCertificateNo ?? "", item.trainingCertificateIssuedOn ?? "", item.trainingCertificateValidUntil ?? ""])));
  }));
  api.get("/admin/courses/:id/roster", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.listCourseRosterStats(actor, String(req.params.id)));
  }));
  api.get("/admin/training/students", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.listAllCourseStudents(actor));
  }));
  api.post("/admin/courses/:id/roster/:nomineeId/attend", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.markCourseNomineeAttended(actor, String(req.params.id), String(req.params.nomineeId), storage));
  }));
  api.post("/admin/courses/:id/roster/:nomineeId/attend/correct", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.correctCourseNomineeAttendance(actor, String(req.params.id), String(req.params.nomineeId), courseAttendanceCorrectSchema.parse(req.body)));
  }));
  api.post("/admin/courses/:id/quiz-mail/preview", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await quizMail.previewCourseRosterQuizInvites(actor, String(req.params.id), courseRosterQuizInviteSchema.parse(req.body)));
  }));
  api.post("/admin/courses/:id/quiz-mail", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await quizMail.sendCourseRosterQuizInvites(actor, String(req.params.id), courseRosterQuizInviteSchema.parse(req.body)));
  }));
  api.get("/admin/courses/:id/enrollments", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    const query = paginationQuerySchema.parse(req.query);
    const result = await training.courseEnrollments(actor, String(req.params.id), query.page, query.pageSize);
    ok(res, req, result.items, result.meta);
  }));
  api.patch("/admin/enrollments/:id/attendance", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.updateAttendance(actor, String(req.params.id), attendancePatchSchema.parse(req.body)));
  }));
  api.post("/admin/enrollments/:id/quiz-invite", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await access.assertFeature(actor, "training.manage");
    ok(res, req, await training.sendCourseQuizInvite(actor, String(req.params.id), courseQuizInviteSendSchema.parse(req.body)));
  }));

  api.get("/admin/users", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    const query = paginationQuerySchema.parse(req.query);
    const result = await admin.listUsers(typeof req.query.q === "string" ? req.query.q : undefined, query.page, query.pageSize);
    ok(res, req, result.items, result.meta);
  }));
  api.post("/admin/users", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    ok(res, req, await admin.createStaff(actor, createStaffUserSchema.parse(req.body)));
  }));
  api.patch("/admin/users/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    ok(res, req, await admin.updateStaff(actor, String(req.params.id), updateStaffUserSchema.parse(req.body)));
  }));
  api.get("/admin/organizations", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    const query = paginationQuerySchema.parse(req.query);
    const result = await admin.listOrganizations(typeof req.query.q === "string" ? req.query.q : undefined, query.page, query.pageSize);
    ok(res, req, result.items, result.meta);
  }));
  api.get("/admin/organizations/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    const org = await prisma.organization.findUnique({ where: { id: String(req.params.id) } });
    if (!org) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到業者");
    ok(res, req, { ...org, createdAt: org.createdAt.toISOString(), updatedAt: org.updatedAt.toISOString() });
  }));
  api.get("/admin/organization-profile", route(async (req, res) => {
    ok(res, req, await admin.organizationProfile(await requireActor(req), organizationLookupSchema.parse(req.query)));
  }));
  api.get("/admin/imports/template/:type", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    const type = req.params.type === "APPLICATION_DRAFTS" ? "APPLICATION_DRAFTS" : "ORGANIZATIONS";
    res.type("text/csv").send(admin.importTemplate(type));
  }));
  api.post("/admin/imports/preview", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    const type = req.body?.type === "APPLICATION_DRAFTS" ? "APPLICATION_DRAFTS" : "ORGANIZATIONS";
    ok(res, req, await admin.previewImport(actor, type, String(req.body?.csv ?? "")));
  }));
  api.post("/admin/imports/:id/commit", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "users.manage");
    const body = z.object({ requestId: z.string().uuid() }).parse(req.body);
    ok(res, req, await admin.commitImport(actor, String(req.params.id), body.requestId));
  }));
  api.get("/notifications", route(async (req, res) => {
    ok(res, req, await notices.listOwnNotices(await requireActor(req)));
  }));
  api.get("/admin/mail-templates", route(async (req, res) => {
    ok(res, req, await mailDesk.listMailTemplates(await requireActor(req)));
  }));
  api.patch("/admin/mail-templates/:key", route(async (req, res) => {
    ok(res, req, await mailDesk.saveMailTemplate(await requireActor(req), String(req.params.key), mailTemplateWriteSchema.parse(req.body)));
  }));
  api.post("/admin/notifications/send", route(async (req, res) => {
    ok(res, req, await mailDesk.sendManualMail(await requireActor(req), mailSendSchema.parse(req.body)));
  }));
  api.get("/admin/organizations/:id/notifications", route(async (req, res) => {
    ok(res, req, await mailDesk.listOrganizationNotices(await requireActor(req), String(req.params.id)));
  }));
  api.get("/admin/notifications", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    const keys = await access.enabledFeatureKeys(actor.id, actor.role);
    if (!keys.some((key) => key === "applications.initial_review" || key === "applications.site_review" || key === "applications.review" || key === "applications.decide" || key === "audit.view")) {
      throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號目前沒有此功能");
    }
    ok(res, req, await notices.listStaffNotices());
  }));
  api.get("/admin/audit-logs", route(async (req, res) => {
    const actor = await requireActor(req);
    if (!isStaff(actor.role)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    await access.assertFeature(actor, "audit.view");
    const query = auditListQuerySchema.parse(req.query);
    const result = await admin.listAudit(query.page, query.pageSize, query.category);
    ok(res, req, result.items, result.meta);
  }));
  api.get("/site-content", route(async (req, res) => ok(res, req, await siteContent.publicSite())));
  api.get("/media/:fileId", route(async (req, res) => {
    const file = await siteContent.readSiteImage(await loadActor(req), storage, String(req.params.fileId));
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "private, max-age=60");
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/site-content/media/:fileId", route(async (req, res) => {
    const file = await siteContent.readSiteImage(await loadActor(req), storage, String(req.params.fileId));
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "private, max-age=60");
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/admin/site-content", route(async (req, res) => ok(res, req, await siteContent.adminSite(await requireActor(req)))));
  api.patch("/admin/site-content/:slot", route(async (req, res) => {
    const slot = contentSlotSchema.parse(req.params.slot);
    ok(res, req, await siteContent.updateSite(await requireActor(req), slot, siteContentWriteSchema.parse(req.body)));
  }));
  api.post("/admin/site-content/:slot/image", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    const slot = contentSlotSchema.parse(req.params.slot);
    ok(res, req, await siteContent.uploadSiteImage(await requireActor(req), storage, slot, req.file));
  }));
  api.get("/site-pages", route(async (req, res) => ok(res, req, await sitePages.publicPages())));
  api.get("/admin/site-pages", route(async (req, res) => ok(res, req, await sitePages.adminPages(await requireActor(req)))));
  api.post("/admin/site-pages", route(async (req, res) => ok(res, req, await sitePages.createPage(await requireActor(req), req.body))));
  api.post("/admin/site-pages/reorder", route(async (req, res) => ok(res, req, await sitePages.reorderPages(await requireActor(req), req.body))));
  api.post("/admin/site-pages/images", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    ok(res, req, await sitePages.uploadPageImage(await requireActor(req), storage, req.file));
  }));
  api.patch("/admin/site-pages/:id", route(async (req, res) => ok(res, req, await sitePages.updatePage(await requireActor(req), String(req.params.id), req.body))));
  api.post("/admin/site-pages/:id/publish", route(async (req, res) => ok(res, req, await sitePages.publishPage(await requireActor(req), String(req.params.id), req.body, true))));
  api.post("/admin/site-pages/:id/unpublish", route(async (req, res) => ok(res, req, await sitePages.publishPage(await requireActor(req), String(req.params.id), req.body, false))));
  api.delete("/admin/site-pages/:id", route(async (req, res) => {
    ok(res, req, await sitePages.deletePage(await requireActor(req), String(req.params.id), { expectedVersion: Number(req.query.expectedVersion) }));
  }));
  api.get("/admin/editorial", route(async (req, res) => ok(res, req, await siteContent.adminEntries(await requireActor(req)))));
  api.post("/admin/editorial", route(async (req, res) => ok(res, req, await siteContent.createEntry(await requireActor(req), req.body))));
  api.patch("/admin/editorial/:id", route(async (req, res) => ok(res, req, await siteContent.updateEntry(await requireActor(req), String(req.params.id), req.body))));
  api.delete("/admin/editorial/:id", route(async (req, res) => ok(res, req, await siteContent.deleteEntry(await requireActor(req), String(req.params.id)))));
  api.post("/admin/editorial/:id/image", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    ok(res, req, await siteContent.uploadEntryImage(await requireActor(req), storage, String(req.params.id), req.file));
  }));

  api.get("/contracts/mine", route(async (req, res) => ok(res, req, await contracts.listMyContracts(await requireActor(req)))));
  api.get("/contracts/:id/document", route(async (req, res) => {
    const file = await contracts.readContractPdf(await requireActor(req), storage, repoRoot(), String(req.params.id));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/contracts/:id", route(async (req, res) => ok(res, req, await contracts.getContract(await requireActor(req), String(req.params.id)))));
  api.post("/contracts/:id/renewal", route(async (req, res) => ok(res, req, await contracts.recordRenewal(await requireActor(req), String(req.params.id), contractRenewalSchema.parse(req.body)))));
  api.post("/contracts/:id/upload-signed", upload.single("pdf"), route(async (req, res) => {
    const file = req.file;
    if (!file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請上傳蓋章後的 PDF");
    const expectedVersion = z.coerce.number().int().positive().parse(req.body?.expectedVersion);
    const expectedContentRevision = z.coerce.number().int().positive().parse(req.body?.expectedContentRevision);
    ok(res, req, await contracts.uploadSignedContractPdf(await requireActor(req), storage, String(req.params.id), { expectedVersion, expectedContentRevision }, file));
  }));

  api.get("/admin/contract-templates", route(async (req, res) => ok(res, req, await contracts.listTemplates(await requireActor(req)))));
  api.post("/admin/contract-templates", route(async (req, res) => ok(res, req, await contracts.createTemplate(await requireActor(req), contractTemplateCreateSchema.parse(req.body)))));
  api.post("/admin/contract-templates/:id/versions", route(async (req, res) => ok(res, req, await contracts.createTemplateVersion(await requireActor(req), String(req.params.id), contractTemplateCreateSchema.parse(req.body)))));
  api.post("/admin/contract-templates/:id/activate", route(async (req, res) => ok(res, req, await contracts.activateTemplate(await requireActor(req), String(req.params.id)))));
  api.patch("/admin/contract-templates/:id", route(async (req, res) => ok(res, req, await contracts.saveTemplate(await requireActor(req), String(req.params.id), contractTemplateWriteSchema.parse(req.body)))));
  api.get("/admin/contracts", route(async (req, res) => ok(res, req, await contracts.listAdminContracts(await requireActor(req)))));
  api.get("/admin/contracts/term-mismatches", route(async (req, res) => ok(res, req, await contracts.listContractTermMismatches(await requireActor(req)))));
  api.get("/admin/contracts/issuable-organizations", route(async (req, res) => ok(res, req, await contracts.listIssuableOrganizations(await requireActor(req)))));
  api.post("/admin/contracts", route(async (req, res) => {
    ok(res, req, await contracts.issueContract(await requireActor(req), issueContractSchema.parse(req.body)));
  }));
  api.get("/admin/contracts/:id", route(async (req, res) => ok(res, req, await contracts.getContract(await requireActor(req), String(req.params.id)))));
  api.patch("/admin/contracts/:id", route(async (req, res) => {
    ok(res, req, await contracts.reviseContract(await requireActor(req), String(req.params.id), reviseContractSchema.parse(req.body)));
  }));
  api.post("/admin/contracts/:id/issue", route(async (req, res) => {
    ok(res, req, await contracts.issuePreparedContract(await requireActor(req), String(req.params.id), issuePreparedContractSchema.parse(req.body)));
  }));
  api.post("/admin/contracts/:id/recall", route(async (req, res) => {
    const input = voidContractSchema.parse(req.body);
    ok(res, req, await contracts.recallContract(await requireActor(req), String(req.params.id), input.expectedVersion));
  }));
  api.post("/admin/contracts/:id/confirm-seal", route(async (req, res) => {
    const input = sealReviewContractSchema.parse(req.body);
    ok(res, req, await contracts.confirmContractSeal(await requireActor(req), String(req.params.id), input.expectedVersion, storage));
  }));
  api.post("/admin/contracts/:id/return-seal", route(async (req, res) => {
    ok(res, req, await contracts.returnContractSeal(await requireActor(req), String(req.params.id), req.body));
  }));
  api.get("/admin/contracts/:id/seal-returns/:returnId/document", route(async (req, res) => {
    const file = await contracts.readSealReturnPdf(await requireActor(req), storage, String(req.params.id), String(req.params.returnId));
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.get("/admin/application-categories/:id/form", route(async (req, res) => {
    ok(res, req, await formEditor.getCategoryForm(await requireActor(req), String(req.params.id)));
  }));
  api.put("/admin/application-categories/:id/form-draft", route(async (req, res) => {
    ok(res, req, await formEditor.saveCategoryFormDraft(await requireActor(req), String(req.params.id), req.body));
  }));
  api.post("/admin/application-categories/:id/form-publish", route(async (req, res) => {
    ok(res, req, await formEditor.publishCategoryForm(await requireActor(req), String(req.params.id), req.body));
  }));
  api.get("/admin/system-connection", route(async (req, res) => {
    ok(res, req, await systemConnection.getSystemConnection(await requireActor(req), env));
  }));
  api.patch("/admin/system-connection", route(async (req, res) => {
    ok(res, req, await systemConnection.saveSystemConnection(await requireActor(req), env, req.body));
  }));
  api.get("/operation-settings", route(async (req, res) => {
    await requireActor(req);
    ok(res, req, await operationSettings.getOperationSetting());
  }));
  api.patch("/admin/operation-settings", route(async (req, res) => ok(res, req, await operationSettings.saveOperationSetting(await requireActor(req), req.body))));
  api.get("/case-info-copy", route(async (req, res) => {
    await requireActor(req);
    ok(res, req, await caseInfoCopy.getCaseInfoCopy());
  }));
  api.get("/admin/case-info-copy", route(async (req, res) => {
    ok(res, req, await caseInfoCopy.getAdminCaseInfoCopy(await requireActor(req)));
  }));
  api.patch("/admin/case-info-copy", route(async (req, res) => {
    caseInfoCopyWriteSchema.parse(req.body);
    ok(res, req, await caseInfoCopy.saveCaseInfoCopy(await requireActor(req), req.body));
  }));
  api.get("/contract-seals", route(async (req, res) => ok(res, req, await contractSeals.getContractSeals(await requireActor(req)))));
  api.get("/contract-seals/media/:kind", route(async (req, res) => {
    await requireActor(req);
    const kind = z.enum(["company", "person"]).parse(req.params.kind);
    const file = await contractSeals.readSealMedia(storage, kind);
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "private, max-age=60");
    res.send(Buffer.from(file.bytes));
  }));
  api.post("/admin/contract-seals/:kind", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇印章圖檔");
    const kind = z.enum(["company", "person"]).parse(req.params.kind);
    ok(res, req, await contractSeals.uploadContractSeal(await requireActor(req), storage, kind, req.file));
  }));
  api.patch("/admin/contract-seals/positions", route(async (req, res) => {
    ok(res, req, await contractSeals.updateSealPositions(await requireActor(req), req.body));
  }));

  api.post("/payments/select-plan", route(async (req, res) => {
    ok(res, req, await payments.selectPlan(await requireActor(req), req.body));
  }));
  api.post("/payments/select-plans", route(async (req, res) => {
    ok(res, req, await payments.selectPlans(await requireActor(req), req.body));
  }));
  api.post("/payments/select-plan-wizard", route(async (req, res) => {
    ok(res, req, await payments.selectPlanWizard(await requireActor(req), req.body));
  }));
  api.get("/renewals/mine", route(async (req, res) => {
    ok(res, req, await renewals.listRenewalCases(await requireActor(req)));
  }));
  api.get("/renewals/:id", route(async (req, res) => {
    ok(res, req, await renewals.getRenewalCase(await requireActor(req), String(req.params.id)));
  }));
  api.post("/renewals/:id/intent", route(async (req, res) => {
    ok(res, req, await renewals.decideRenewalIntent(await requireActor(req), String(req.params.id), req.body));
  }));
  api.post("/renewals/:id/survey", route(async (req, res) => {
    ok(res, req, await renewals.saveRenewalSurvey(await requireActor(req), String(req.params.id), req.body));
  }));
  api.get("/admin/renewals", route(async (req, res) => {
    ok(res, req, await renewals.listAdminRenewalCases(await requireActor(req)));
  }));
  api.get("/admin/renewals/:id", route(async (req, res) => {
    ok(res, req, await renewals.adminRenewalSurvey(await requireActor(req), String(req.params.id)));
  }));
  api.get("/surveys/renewal-outcome", route(async (req, res) => {
    await requireActor(req);
    ok(res, req, await surveys.getRenewalSurveyDefinition(false));
  }));
  api.get("/admin/surveys/questions", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await surveys.listSurveyQuestions(actor));
  }));
  api.post("/admin/surveys/questions", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await surveys.createSurveyQuestion(actor, req.body));
  }));
  api.patch("/admin/surveys/questions/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await surveys.updateSurveyQuestion(actor, String(req.params.id), req.body));
  }));
  api.delete("/admin/surveys/questions/:id", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    await surveys.deleteSurveyQuestion(actor, String(req.params.id));
    ok(res, req, { ok: true });
  }));
  api.get("/admin/surveys/definition", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await surveys.getAdminRenewalSurveyDefinition(actor));
  }));
  api.patch("/admin/surveys/definition", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await surveys.saveRenewalSurveyDefinition(actor, req.body));
  }));
  api.get("/admin/surveys/responses", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    ok(res, req, await surveys.listSurveyResponses(actor));
  }));
  api.post("/admin/surveys/data/preview", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    const columns = z.object({ columns: z.array(z.string().min(1)).max(40).default([]) }).parse(req.body).columns;
    ok(res, req, await surveys.surveyDataTable(actor, columns));
  }));
  api.post("/admin/surveys/data/export", route(async (req, res) => {
    const actor = await requireActor(req);
    requireRoles(actor, [UserRole.ADMIN, UserRole.CASE_OFFICER]);
    const columns = z.object({ columns: z.array(z.string().min(1)).max(40).default([]) }).parse(req.body).columns;
    res.type("text/csv; charset=utf-8").send(await surveys.exportSurveyDataCsv(actor, columns));
  }));
  api.post("/payments/pay", route(async (req, res) => {
    const paymentId = z.string().uuid().parse((req.body as { paymentId?: unknown } | undefined)?.paymentId);
    ok(res, req, await payments.markPaidPending(await requireActor(req), paymentId));
  }));
  api.post("/payments/:id/receipt", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇繳費單據");
    ok(res, req, await payments.uploadPaymentReceipt(await requireActor(req), storage, String(req.params.id), req.file));
  }));
  api.get("/payments/:id/receipt", route(async (req, res) => {
    const file = await payments.readPaymentReceipt(await requireActor(req), storage, String(req.params.id));
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"`);
    res.send(Buffer.from(file.bytes));
  }));
  api.post("/payments/checkout", route(async (req, res) => {
    const actor = await requireActor(req);
    const paymentId = z.string().uuid().parse((req.body as { paymentId?: unknown } | undefined)?.paymentId);
    ok(res, req, await payments.startCheckout(actor, paymentId, env));
  }));
  api.post("/payments/ecpay/notify", async (req, res) => {
    try {
      await payments.applyEcpayNotification(env, req.body);
      res.type("text/plain").send("1|OK");
    } catch {
      res.type("text/plain").send("0|Error");
    }
  });
  api.post("/payments/ecpay/result", async (req, res) => {
    const site = publicSiteBaseUrl(env);
    try {
      await payments.applyEcpayNotification(env, req.body);
      res.redirect(303, `${site}/portal/payments?ecpay=received`);
    } catch {
      res.redirect(303, `${site}/portal/payments?ecpay=failed`);
    }
  });
  api.get("/payments", route(async (req, res) => {
    const actor = await requireActor(req);
    if (actor.role !== UserRole.APPLICANT) throw new ApiError(403, ErrorCodes.FORBIDDEN, "沒有此操作的權限");
    ok(res, req, await payments.myPayments(actor));
  }));
  api.get("/admin/payments", route(async (req, res) => ok(res, req, await payments.paymentDesk(await requireActor(req)))));
  api.post("/admin/plans", route(async (req, res) => ok(res, req, await payments.createPlan(await requireActor(req), servicePlanWriteSchema.parse(req.body)))));
  api.patch("/admin/plans/:id", route(async (req, res) => ok(res, req, await payments.updatePlan(await requireActor(req), String(req.params.id), servicePlanUpdateSchema.parse(req.body)))));
  api.delete("/admin/plans/:id", route(async (req, res) => ok(res, req, await payments.deletePlan(await requireActor(req), storage, String(req.params.id)))));
  api.get("/admin/wizard-categories", route(async (req, res) => {
    await requireActor(req);
    ok(res, req, await payments.listWizardCategories(false));
  }));
  api.post("/admin/wizard-categories", route(async (req, res) => ok(res, req, await payments.createWizardCategory(await requireActor(req), req.body))));
  api.patch("/admin/wizard-categories/:id", route(async (req, res) => ok(res, req, await payments.updateWizardCategory(await requireActor(req), String(req.params.id), req.body))));
  api.delete("/admin/wizard-categories/:id", route(async (req, res) => ok(res, req, await payments.deleteWizardCategory(await requireActor(req), String(req.params.id)))));
  api.post("/admin/plans/:id/images", upload.single("file"), route(async (req, res) => {
    if (!req.file) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "請選擇圖片");
    const caption = typeof (req.body as { caption?: unknown })?.caption === "string" ? String((req.body as { caption?: string }).caption) : "";
    ok(res, req, await payments.uploadPlanImage(await requireActor(req), storage, String(req.params.id), req.file, caption));
  }));
  api.delete("/admin/plans/:id/images/:imageId", route(async (req, res) => {
    ok(res, req, await payments.removePlanImage(await requireActor(req), String(req.params.id), String(req.params.imageId)));
  }));
  api.post("/admin/payments/review", route(async (req, res) => ok(res, req, await payments.reviewPayment(await requireActor(req), req.body))));
  api.post("/admin/payments/extend-due", route(async (req, res) => ok(res, req, await payments.extendPaymentDue(await requireActor(req), req.body))));
  api.post("/admin/payments/confirm-reconciliation", route(async (req, res) => ok(res, req, await payments.confirmReconciliation(await requireActor(req), req.body))));
  api.post("/admin/payments/confirm-accounting", route(async (req, res) => ok(res, req, await payments.confirmReconciliation(await requireActor(req), req.body))));
  api.post("/admin/payments/:id/accounting-contract-draft", route(async (req, res) => ok(res, req, await payments.saveAccountingContractDraft(await requireActor(req), String(req.params.id), req.body))));
  api.post("/admin/payments/:id/accounting-contract-confirm", route(async (req, res) => ok(res, req, await payments.confirmAccountingContract(await requireActor(req), String(req.params.id), req.body))));
  api.post("/admin/payments/:id/accounting-notice", route(async (req, res) => ok(res, req, await payments.sendAccountingNotice(await requireActor(req), String(req.params.id), req.body))));
  api.post("/admin/payments", route(async (req, res) => ok(res, req, await payments.recordPayment(await requireActor(req), paymentRecordWriteSchema.parse(req.body)))));

  api.get("/admin/access", route(async (req, res) => {
    const actor = await requireActor(req);
    await access.assertFeature(actor, "users.manage");
    ok(res, req, await access.listAccess());
  }));
  api.patch("/admin/access/features", route(async (req, res) => ok(res, req, await access.updateFeature(await requireActor(req), featureToggleSchema.parse(req.body)))));
  api.patch("/admin/access/integrations", route(async (req, res) => ok(res, req, await access.updateIntegration(await requireActor(req), integrationWriteSchema.parse(req.body)))));

  api.use((req, res) => {
    res.status(404).json({ success: false, error: { code: ErrorCodes.NOT_FOUND, message: "找不到 API" }, requestId: req.header("x-request-id") ?? "unknown" });
  });

  app.use("/api/v1", api);
  app.use(errorMiddleware);
  return app;
}
