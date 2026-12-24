import {
  ApplicationStatus,
  ErrorCodes,
  FILE_POLICY,
  UserRole,
  canDownloadApplicationFile,
  canEditApplicationContent,
  canViewApplication,
  COURSE_VIDEO_MAX_BYTES,
  detectAttachmentSignature,
  detectFileSignature,
  extensionForMime,
  formatByteLimit,
  hasSiteReviewFeature,
  isAttachmentMimeType,
  isSiteEvidenceRequirementKey,
  parseCategoryDefinition,
  safeDisplayName,
  sha256Hex,
} from "@mf/contracts";
import { enabledFeatureKeys } from "../platform/access";
import { prisma } from "@mf/db/server";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { assertIntegration } from "../platform/access";
import { getOperationSetting } from "../platform/operation-settings";

async function uploadLimits() {
  const setting = await getOperationSetting();
  return {
    maxFileBytes: setting.attachmentMaxBytes,
    maxApplicationBytes: Math.max(FILE_POLICY.maxApplicationBytes, setting.attachmentMaxBytes),
  };
}

export async function addAttachment(actor: SessionActor, storage: StorageAdapter, applicationId: string, requirementKey: string, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }) {
  await assertIntegration("media");
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { categoryFormVersion: true, attachments: { where: { removedAt: null }, include: { file: true } } },
  });
  if (!app || !canEditApplicationContent(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到可編輯的案件");
  const { assertApplicantDraftCaseUnlocked } = await import("../applications/service");
  await assertApplicantDraftCaseUnlocked(actor, app);
  const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
  const requirement = definition.attachmentRequirements.find((item) => item.key === requirementKey);
  if (!requirement) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此表單版本沒有這個附件項目");
  const limits = await uploadLimits();
  if (file.size > limits.maxFileBytes) throw new ApiError(413, ErrorCodes.FILE_TOO_LARGE, `檔案超過 ${formatByteLimit(limits.maxFileBytes)}`);
  const bytes = new Uint8Array(file.buffer);
  const signature = detectAttachmentSignature(bytes);
  if (!signature || !isAttachmentMimeType(file.mimetype) || signature !== file.mimetype) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "只接受 PDF、JPEG、PNG、MP4、WebM，且內容需與格式一致");
  }
  if (requirement.accept === "image" && !signature.startsWith("image/")) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "這個照片欄只接受 JPEG 或 PNG");
  }
  const used = app.attachments.reduce((sum, item) => sum + item.file.sizeBytes, 0);
  if (used + file.size > limits.maxApplicationBytes) throw new ApiError(413, ErrorCodes.FILE_TOO_LARGE, `本案附件合計超過 ${formatByteLimit(limits.maxApplicationBytes)}`);
  const fileId = randomUUID();
  const storageKey = `applications/${applicationId}/${fileId}.${extensionForMime(signature)}`;
  await storage.save(storageKey, bytes);
  try {
    const sameKey = app.attachments.filter((item) => item.requirementKey === requirementKey && !item.capturedOnSite);
    if (sameKey.length >= FILE_POLICY.maxImagesPerRequirement) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `這個項目最多 ${FILE_POLICY.maxImagesPerRequirement} 個檔案`);
    }
    const created = await prisma.$transaction(async (tx) => {
      const stored = await tx.fileObject.create({
        data: {
          id: fileId,
          uploadedById: actor.id,
          storageKey,
          originalName: safeDisplayName(file.originalname),
          mimeType: signature,
          sizeBytes: file.size,
          sha256: await sha256Hex(bytes),
        },
      });
      const created = await tx.applicationAttachment.create({
        data: { applicationId, fileId: stored.id, requirementKey },
      });
      await tx.application.update({
        where: { id: applicationId },
        data: { declarationAccepted: false, version: { increment: 1 } },
      });
      return created;
    });
    return { id: created.id, fileId, requirementKey, originalName: safeDisplayName(file.originalname), mimeType: signature, sizeBytes: file.size };
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
}

export async function removeAttachment(actor: SessionActor, applicationId: string, attachmentId: string) {
  const app = await prisma.application.findUnique({ where: { id: applicationId } });
  if (!app || !canEditApplicationContent(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到可編輯的案件");
  const { assertApplicantDraftCaseUnlocked } = await import("../applications/service");
  await assertApplicantDraftCaseUnlocked(actor, app);
  const attachment = await prisma.applicationAttachment.findFirst({ where: { id: attachmentId, applicationId, removedAt: null } });
  if (!attachment) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到附件");
  if (attachment.capturedOnSite) throw new ApiError(403, ErrorCodes.FORBIDDEN, "不能移除現場拍攝的照片");
  await prisma.applicationAttachment.update({ where: { id: attachment.id }, data: { removedAt: new Date() } });
  await prisma.application.update({
    where: { id: applicationId },
    data: { declarationAccepted: false, version: { increment: 1 } },
  });
  return { removed: true };
}

export async function addSitePhoto(actor: SessionActor, storage: StorageAdapter, applicationId: string, requirementKey: string, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }) {
  await assertIntegration("media");
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { categoryFormVersion: true, attachments: { where: { removedAt: null }, include: { file: true } } },
  });
  if (!app || !canViewApplication(actor, app)) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到案件");
  if (app.status !== ApplicationStatus.SECOND_REVIEW) throw new ApiError(409, ErrorCodes.INVALID_TRANSITION, "目前不是現場複審");
  if (actor.role !== UserRole.ADMIN) {
    const keys = await enabledFeatureKeys(actor.id, actor.role);
    if (!hasSiteReviewFeature(keys)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號沒有複審權限");
  }
  const definition = parseCategoryDefinition(app.categoryFormVersion.definition);
  const requirement = definition.attachmentRequirements.find((item) => item.key === requirementKey);
  if ((!requirement || requirement.group === "checklist") && !isSiteEvidenceRequirementKey(requirementKey)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "只能在送件附件項目、本案檢查表或逐項佐證上傳");
  }
  const limits = await uploadLimits();
  const bytes = new Uint8Array(file.buffer);
  const signature = detectAttachmentSignature(bytes);
  const video = signature === "video/mp4" || signature === "video/webm";
  const maxBytes = video ? Math.max(limits.maxFileBytes, COURSE_VIDEO_MAX_BYTES) : limits.maxFileBytes;
  if (file.size > maxBytes) throw new ApiError(413, ErrorCodes.FILE_TOO_LARGE, `檔案超過 ${formatByteLimit(maxBytes)}`);
  if (!signature || signature !== file.mimetype) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "現場佐證接受 JPEG、PNG、PDF、MP4 或 WebM");
  }
  const sitePhotos = app.attachments.filter((item) => item.requirementKey === requirementKey && item.capturedOnSite);
  if (sitePhotos.length >= FILE_POLICY.maxImagesPerRequirement) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `這個項目的現場照片最多 ${FILE_POLICY.maxImagesPerRequirement} 張`);
  const used = app.attachments.reduce((sum, item) => sum + item.file.sizeBytes, 0);
  if (used + file.size > limits.maxApplicationBytes) throw new ApiError(413, ErrorCodes.FILE_TOO_LARGE, `本案附件合計超過 ${formatByteLimit(limits.maxApplicationBytes)}`);
  const fileId = randomUUID();
  const storageKey = `applications/${applicationId}/${fileId}.${extensionForMime(signature)}`;
  await storage.save(storageKey, bytes);
  try {
    const stored = await prisma.fileObject.create({
      data: {
        id: fileId,
        uploadedById: actor.id,
        storageKey,
        originalName: safeDisplayName(file.originalname),
        mimeType: signature,
        sizeBytes: file.size,
        sha256: await sha256Hex(bytes),
      },
    });
    await prisma.applicationAttachment.create({
      data: { applicationId, fileId: stored.id, requirementKey, capturedOnSite: true },
    });
    const { invalidateSiteReviewSignatures } = await import("../applications/service");
    await invalidateSiteReviewSignatures(applicationId, requirementKey).catch(() => undefined);
    return { id: stored.id, fileId, requirementKey };
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
}

export async function readAuthorizedFile(actor: SessionActor, storage: StorageAdapter, fileId: string) {
  const file = await prisma.fileObject.findUnique({
    where: { id: fileId },
    include: {
      attachments: { include: { application: true } },
      organizationDocuments: { select: { organizationId: true } },
    },
  });
  if (!file) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到檔案");
  const viaApplication = file.attachments.some((item) => canDownloadApplicationFile(actor, item.application));
  const viaOrganization = file.organizationDocuments.some((item) => {
    if (actor.role === UserRole.APPLICANT) return actor.organizationId === item.organizationId;
    return actor.role === UserRole.ADMIN || actor.role === UserRole.CASE_OFFICER;
  });
  if (!viaApplication && !viaOrganization) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到檔案");
  const bytes = await storage.read(file.storageKey);
  return { bytes, mimeType: file.mimeType, originalName: file.originalName };
}
