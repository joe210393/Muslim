/**
 * 本機一次性：清「來就補多媒體行銷」的申請／付款／合約與類別人員資料。
 * 保留帳號、單位資料與工商登記檔案。
 *
 *   pnpm --filter @mf/api exec tsx src/dev/purge-laijubu-cases.ts
 */
import { getEnv, repoRoot } from "../config/env";
import { prisma } from "@mf/db/server";
import path from "node:path";
import { createStorage } from "../storage/storage";

const TAX_ID = "91643636";
const ORG_NAME = "來就補多媒體行銷";

async function main() {
  const env = getEnv();
  if (env.APP_ENV !== "local") {
    throw new Error(`拒絕執行：APP_ENV=${env.APP_ENV}（僅本機）`);
  }
  const storage = createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
  const org = await prisma.organization.findFirst({
    where: { OR: [{ taxId: TAX_ID }, { organizationName: ORG_NAME }] },
  });
  if (!org) throw new Error(`找不到業者 ${ORG_NAME} / ${TAX_ID}`);

  const apps = await prisma.application.findMany({
    where: { organizationId: org.id },
    select: { id: true, applicationNo: true, status: true },
  });
  const appIds = apps.map((row) => row.id);

  const contracts = await prisma.contractRecord.findMany({
    where: {
      OR: [
        { organizationId: org.id },
        ...(appIds.length ? [{ applicationId: { in: appIds } }] : []),
      ],
    },
    select: { id: true, contractNo: true, faceFileId: true, signatureFileId: true, pdfFileId: true },
  });
  const contractIds = contracts.map((row) => row.id);
  const contractFileIds = [
    ...new Set(
      contracts.flatMap((row) => [row.faceFileId, row.signatureFileId, row.pdfFileId].filter((id): id is string => Boolean(id))),
    ),
  ];

  const attachmentFileIds = appIds.length
    ? (
        await prisma.applicationAttachment.findMany({
          where: { applicationId: { in: appIds } },
          select: { fileId: true },
        })
      ).map((row) => row.fileId)
    : [];

  const users = await prisma.user.findMany({
    where: { organizationId: org.id },
    select: { id: true },
  });
  const userIds = users.map((row) => row.id);

  await prisma.$transaction(async (tx) => {
    if (appIds.length) {
      await tx.applicationEvent.deleteMany({ where: { applicationId: { in: appIds } } });
      await tx.certification.deleteMany({ where: { applicationId: { in: appIds } } });
      await tx.notificationJob.deleteMany({ where: { applicationId: { in: appIds } } });
      await tx.applicationAttachment.deleteMany({ where: { applicationId: { in: appIds } } });
      await tx.applicationSubmission.deleteMany({ where: { applicationId: { in: appIds } } });
      await tx.auditLog.deleteMany({ where: { entityType: "Application", entityId: { in: appIds } } });
      await tx.application.deleteMany({ where: { id: { in: appIds } } });
    }
    if (contractIds.length) {
      await tx.contractRecord.deleteMany({ where: { id: { in: contractIds } } });
    }
    const payments = await tx.paymentRecord.deleteMany({ where: { organizationId: org.id } });
    const viewers = userIds.length
      ? await tx.servicePlanViewer.deleteMany({ where: { userId: { in: userIds } } })
      : { count: 0 };
    if (userIds.length) {
      await tx.basicTrainingProgress.deleteMany({ where: { userId: { in: userIds } } });
      await tx.basicTrainingAttempt.deleteMany({ where: { userId: { in: userIds } } });
      await tx.userBasicTraining.deleteMany({ where: { userId: { in: userIds } } });
    }
    await tx.organization.update({
      where: { id: org.id },
      data: { companyScale: null, categoryStaff: {} },
    });
    console.info(
      JSON.stringify(
        {
          organizationId: org.id,
          organizationName: org.organizationName,
          applications: apps,
          contracts: contracts.map((row) => ({ id: row.id, contractNo: row.contractNo })),
          paymentsDeleted: payments.count,
          planViewersDeleted: viewers.count,
          categoryStaffCleared: true,
        },
        null,
        2,
      ),
    );
  });

  const fileIds = [...new Set([...attachmentFileIds, ...contractFileIds])];
  if (fileIds.length) {
    const files = await prisma.fileObject.findMany({ where: { id: { in: fileIds } }, select: { id: true, storageKey: true } });
    await prisma.fileObject.deleteMany({ where: { id: { in: fileIds } } }).catch(() => undefined);
    for (const file of files) await storage.delete(file.storageKey).catch(() => undefined);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
