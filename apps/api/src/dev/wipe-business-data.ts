/**
 * 清空業者／付款／合約／申請等業務資料，不重建。
 * 保留 admin、officer 與站台／方案／基礎課設定。
 *
 *   CONFIRM_WIPE=yes pnpm --filter @mf/api exec tsx src/dev/wipe-business-data.ts
 */
import { UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";

async function wipe(keepIds: string[]) {
  await prisma.$transaction([
    prisma.courseQuizAttempt.deleteMany(),
    prisma.courseQuizInvite.deleteMany(),
    prisma.quizMailInvite.deleteMany(),
    prisma.trainingCertificate.deleteMany(),
    prisma.enrollment.deleteMany(),
    prisma.notificationJob.deleteMany(),
    prisma.applicationEvent.deleteMany(),
    prisma.applicationSubmission.deleteMany(),
    prisma.applicationAttachment.deleteMany(),
    prisma.certification.deleteMany(),
    prisma.companyTrainingRequest.deleteMany(),
    prisma.contractRecord.deleteMany(),
    prisma.paymentRecord.deleteMany(),
    prisma.application.deleteMany(),
    prisma.organizationDocument.deleteMany(),
    prisma.course.deleteMany(),
    prisma.importBatch.deleteMany(),
    prisma.savedReport.deleteMany(),
    prisma.renewalSurveyResponse.deleteMany(),
    prisma.renewalCase.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.userBasicTraining.deleteMany(),
    prisma.basicTrainingAttempt.deleteMany(),
    prisma.basicTrainingProgress.deleteMany(),
  ]);
  await prisma.$executeRawUnsafe(`
    DELETE FROM file_objects f
    WHERE NOT EXISTS (SELECT 1 FROM site_contents s WHERE s.image_file_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM editorial_entries e WHERE e.image_file_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM basic_training_modules m WHERE m.material_file_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM contract_seal_settings c WHERE c.company_seal_file_id = f.id OR c.person_seal_file_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM service_plan_images p WHERE p.file_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM courses c WHERE c.video_file_id = f.id OR c.image_file_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM organization_documents d WHERE d.file_id = f.id)
  `);
  await prisma.fileObject.updateMany({ where: { uploadedById: { notIn: keepIds } }, data: { uploadedById: keepIds[0] } });
  await prisma.user.deleteMany({ where: { id: { notIn: keepIds } } });
  await prisma.organization.deleteMany({ where: { users: { none: {} } } });
  await prisma.$executeRawUnsafe(`SELECT setval('application_no_seq', 1, false)`);
  await prisma.$executeRawUnsafe(`SELECT setval('contract_no_seq', 1, false)`).catch(() => undefined);
}

async function main() {
  if (process.env.CONFIRM_WIPE !== "yes") {
    throw new Error("請設 CONFIRM_WIPE=yes 再執行。");
  }
  const keep = await prisma.user.findMany({
    where: { email: { in: ["admin@example.test", "officer.lin@example.test"] } },
    select: { id: true, email: true },
  });
  if (keep.length === 0) throw new Error("找不到要保留的管理員／承辦帳號。");
  const keepIds = keep.map((row) => row.id);
  console.log("清除業者／付款／合約／申請／證書…保留：", keep.map((row) => row.email).join(", "));
  await wipe(keepIds);
  const [vendors, payments, contracts, apps] = await Promise.all([
    prisma.user.count({ where: { role: UserRole.APPLICANT } }),
    prisma.paymentRecord.count(),
    prisma.contractRecord.count(),
    prisma.application.count(),
  ]);
  console.log(JSON.stringify({ vendors, payments, contracts, apps }, null, 2));
  console.log("已清空。請自行註冊跑流程。若瀏覽器是 mock，請清 IndexedDB「mf-demo」。");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
