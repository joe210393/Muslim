/**
 * 刪除全部申請／付款／合約／證書等流程資料，保留所有帳號與單位資料。
 *
 *   CONFIRM_WIPE_APPS=yes pnpm --filter @mf/api exec tsx src/dev/wipe-applications-keep-accounts.ts
 */
import "../config/env";
import { prisma } from "@mf/db/server";

async function main() {
  if (process.env.CONFIRM_WIPE_APPS !== "yes") {
    throw new Error("請設 CONFIRM_WIPE_APPS=yes 再執行。");
  }
  const before = await prisma.application.count();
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
    prisma.importBatch.deleteMany(),
    prisma.savedReport.deleteMany(),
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
  await prisma.$executeRawUnsafe(`SELECT setval('application_no_seq', 1, false)`);
  await prisma.$executeRawUnsafe(`SELECT setval('contract_no_seq', 1, false)`).catch(() => undefined);
  const [apps, payments, contracts, users, orgs] = await Promise.all([
    prisma.application.count(),
    prisma.paymentRecord.count(),
    prisma.contractRecord.count(),
    prisma.user.count(),
    prisma.organization.count(),
  ]);
  console.log(JSON.stringify({ wipedApplications: before, remaining: { apps, payments, contracts, users, orgs } }, null, 2));
  console.log("已清空申請／付款／合約等流程資料；帳號與單位保留。");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
