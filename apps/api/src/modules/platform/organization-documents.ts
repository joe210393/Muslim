import {
  ErrorCodes,
  UserRole,
  detectAttachmentSignature,
  extensionForMime,
  formatByteLimit,
  isAttachmentMimeType,
  kindFromOrganizationDocumentLabel,
  labelForOrganizationDocumentKind,
  organizationDocumentKindSchema,
  organizationDocumentLabelSchema,
  safeDisplayName,
  sha256Hex,
} from "@mf/contracts";
import { OrganizationDocumentKind } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import type { StorageAdapter } from "../../storage/storage";
import { assertIntegration } from "./access";
import { getOperationSetting } from "./operation-settings";

const MAX_ORG_DOCUMENTS = 32;

function mapDoc(row: {
  id: string;
  organizationId: string;
  fileId: string;
  label: string;
  kind: OrganizationDocumentKind;
  createdAt: Date;
  file: { originalName: string; mimeType: string; sizeBytes: number };
}) {
  return {
    id: row.id,
    organizationId: row.organizationId,
    fileId: row.fileId,
    label: row.label,
    kind: row.kind,
    originalName: row.file.originalName,
    mimeType: row.file.mimeType,
    sizeBytes: row.file.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listOrganizationDocuments(actor: SessionActor) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以管理單位檔案");
  }
  const rows = await prisma.organizationDocument.findMany({
    where: { organizationId: actor.organizationId },
    include: { file: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapDoc);
}

export async function uploadOrganizationDocument(
  actor: SessionActor,
  storage: StorageAdapter,
  labelRaw: string,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  kindRaw?: string,
) {
  await assertIntegration("media");
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以上傳單位檔案");
  }
  const label = organizationDocumentLabelSchema.parse(labelRaw);
  const kind = kindRaw
    ? organizationDocumentKindSchema.parse(kindRaw)
    : kindFromOrganizationDocumentLabel(label);
  const resolvedLabel = kind === OrganizationDocumentKind.OTHER || kind === OrganizationDocumentKind.PROMO_PHOTO
    ? (kind === OrganizationDocumentKind.PROMO_PHOTO ? (label || labelForOrganizationDocumentKind(kind)) : label)
    : labelForOrganizationDocumentKind(kind);
  const count = await prisma.organizationDocument.count({ where: { organizationId: actor.organizationId } });
  if (count >= MAX_ORG_DOCUMENTS) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `單位檔案最多 ${MAX_ORG_DOCUMENTS} 份`);
  }
  const setting = await getOperationSetting();
  const maxFileBytes = setting.attachmentMaxBytes;
  if (file.size > maxFileBytes) throw new ApiError(413, ErrorCodes.FILE_TOO_LARGE, `檔案超過 ${formatByteLimit(maxFileBytes)}`);
  const bytes = new Uint8Array(file.buffer);
  const signature = detectAttachmentSignature(bytes);
  if (!signature || !isAttachmentMimeType(file.mimetype) || signature !== file.mimetype || signature.startsWith("video/")) {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "單位檔案只接受 PDF、JPEG、PNG，且內容需與格式一致");
  }
  if (kind === OrganizationDocumentKind.PROMO_PHOTO && signature === "application/pdf") {
    throw new ApiError(400, ErrorCodes.UNSUPPORTED_FILE_TYPE, "宣傳照片只接受 JPEG 或 PNG");
  }
  const fileId = randomUUID();
  const storageKey = `organizations/${actor.organizationId}/${fileId}.${extensionForMime(signature)}`;
  await storage.save(storageKey, bytes);
  try {
    const created = await prisma.$transaction(async (tx) => {
      if (kind === OrganizationDocumentKind.BUSINESS_REGISTRATION || kind === OrganizationDocumentKind.INDUSTRY_LICENSE) {
        await tx.organizationDocument.deleteMany({
          where: { organizationId: actor.organizationId!, kind },
        });
      }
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
      return tx.organizationDocument.create({
        data: {
          organizationId: actor.organizationId!,
          fileId: stored.id,
          label: resolvedLabel,
          kind,
        },
        include: { file: true },
      });
    });
    await prisma.auditLog.create({
      data: {
        actorId: actor.id,
        action: "ORGANIZATION_DOCUMENT_UPLOAD",
        entityType: "OrganizationDocument",
        entityId: created.id,
        requestId: randomUUID(),
        safeChanges: { label: resolvedLabel, kind, fileId },
      },
    });
    return mapDoc(created);
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }
}

export async function deleteOrganizationDocument(actor: SessionActor, documentId: string) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "只有業者可以刪除單位檔案");
  }
  const row = await prisma.organizationDocument.findFirst({
    where: { id: documentId, organizationId: actor.organizationId },
  });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到單位檔案");
  await prisma.organizationDocument.delete({ where: { id: row.id } });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "ORGANIZATION_DOCUMENT_DELETE",
      entityType: "OrganizationDocument",
      entityId: row.id,
      requestId: randomUUID(),
      safeChanges: { fileId: row.fileId, kind: row.kind },
    },
  });
  return { removed: true };
}
