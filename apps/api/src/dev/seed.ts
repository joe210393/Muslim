import { getEnv, repoRoot } from "../config/env";
import { CONTRACT_TEMPLATE_CODE, DEMO_PASSWORD, DEMO_SOURCE_SYSTEM, OFFICIAL_SERVICE_PLANS_2026, PRODUCT_PLAN_RENAMES, RETIRED_OFFICIAL_SERVICE_PLAN_NAMES, buildDefaultCertificateTemplates, buildDemoDataset, categoryBlueprints, formatContractNo, officialCategoryDefinition, renderContractBody, sha256Hex, taipeiDateLabel, taipeiYear } from "@mf/contracts";
import { ConfigurationStatus, ContractStatus } from "@mf/db/enums";
import { prisma, type Prisma } from "@mf/db/server";
import bcrypt from "bcryptjs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createStorage } from "../storage/storage";
import { ensurePlanWizardCategories } from "../modules/payments/wizard-categories";

const env = getEnv();
const boot = process.argv.includes("--boot");
/** 啟動種子預設不清任何正式資料。只有明確設 ALLOW_DATA_PURGE=true 才允許 boot 清庫。 */
const allowBootPurge = process.env.ALLOW_DATA_PURGE === "true";
const storage = createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
const FULL_APPLICATION_PURGE_MARKER = "APPLICATIONS_FULL_PURGE_20261120";

async function purgeApplicationIds(ids: string[], label: string) {
  if (ids.length === 0) {
    console.info(`${label}：沒有案件可清。`);
    return;
  }
  const attachments = await prisma.applicationAttachment.findMany({
    where: { applicationId: { in: ids } },
    select: { fileId: true },
  });
  const fileIds = [...new Set(attachments.map((item) => item.fileId))];
  await prisma.$transaction([
    prisma.applicationEvent.deleteMany({ where: { applicationId: { in: ids } } }),
    prisma.certification.deleteMany({ where: { applicationId: { in: ids } } }),
    prisma.notificationJob.deleteMany({ where: { applicationId: { in: ids } } }),
    prisma.applicationAttachment.deleteMany({ where: { applicationId: { in: ids } } }),
    prisma.applicationSubmission.deleteMany({ where: { applicationId: { in: ids } } }),
    prisma.auditLog.deleteMany({ where: { entityType: "Application", entityId: { in: ids } } }),
    prisma.application.deleteMany({ where: { id: { in: ids } } }),
  ]);
  if (fileIds.length > 0) {
    const files = await prisma.fileObject.findMany({ where: { id: { in: fileIds } }, select: { id: true, storageKey: true } });
    await prisma.fileObject.deleteMany({ where: { id: { in: fileIds } } });
    for (const file of files) await storage.delete(file.storageKey).catch(() => undefined);
  }
  console.info(`${label}：已清除 ${ids.length} 筆。`);
}

async function maybePurgeAllApplications() {
  if (boot && !allowBootPurge) return false;
  const forcePurgeAll = process.env.PURGE_ALL_APPLICATIONS === "true";
  const alreadyPurged = await prisma.auditLog.findFirst({ where: { action: FULL_APPLICATION_PURGE_MARKER } });
  if (!forcePurgeAll && !(boot && !alreadyPurged)) return false;
  const allCases = await prisma.application.findMany({ select: { id: true } });
  await purgeApplicationIds(allCases.map((item) => item.id), "全部申請案件（草稿／審核中／通過／退件）");
  await prisma.$executeRawUnsafe(`SELECT setval('application_no_seq', 1, false)`);
  if (!alreadyPurged) {
    await prisma.auditLog.create({
      data: {
        actorId: null,
        action: FULL_APPLICATION_PURGE_MARKER,
        entityType: "System",
        entityId: null,
        requestId: FULL_APPLICATION_PURGE_MARKER,
        safeChanges: {
          purgedCount: allCases.length,
          note: "一次性清空全部申請案件；之後新建的案件會保留，除非再設 PURGE_ALL_APPLICATIONS=true",
        },
      },
    });
  }
  return true;
}

const purgedAll = await maybePurgeAllApplications();

const BASIC_PROGRESS_PURGE_MARKER = "BASIC_TRAINING_PROGRESS_PURGE_20261120";
async function maybePurgeBasicTrainingProgress() {
  if (boot && !allowBootPurge) return false;
  const force = process.env.PURGE_BASIC_TRAINING_PROGRESS === "true";
  const already = await prisma.auditLog.findFirst({ where: { action: BASIC_PROGRESS_PURGE_MARKER } });
  if (!force && !(boot && !already)) return false;
  const [progressCount, attemptCount, passCount] = await prisma.$transaction([
    prisma.basicTrainingProgress.deleteMany({}),
    prisma.basicTrainingAttempt.deleteMany({}),
    prisma.userBasicTraining.deleteMany({}),
  ]);
  console.info(
    `已清除業者基礎教育訓練進度：觀看 ${progressCount.count}、測驗 ${attemptCount.count}、通過紀錄 ${passCount.count}。`,
  );
  if (!already) {
    await prisma.auditLog.create({
      data: {
        actorId: null,
        action: BASIC_PROGRESS_PURGE_MARKER,
        entityType: "System",
        entityId: null,
        requestId: BASIC_PROGRESS_PURGE_MARKER,
        safeChanges: {
          progress: progressCount.count,
          attempts: attemptCount.count,
          passed: passCount.count,
          note: "一次性清空業者基礎課觀看／測驗／通過狀態；課程與題庫保留",
        },
      },
    });
  }
  return true;
}

const purgedBasicProgress = await maybePurgeBasicTrainingProgress();

const ACCOUNT_DATA_PURGE_EMAIL = "joe210393@gmail.com";
const ACCOUNT_DATA_PURGE_MARKER = "ACCOUNT_DATA_PURGE_JOE210393_20261122";

async function maybePurgeAccountPlansContractsApplications() {
  if (!boot || !allowBootPurge) return null;
  const already = await prisma.auditLog.findFirst({ where: { action: ACCOUNT_DATA_PURGE_MARKER } });
  if (already) return null;
  const user = await prisma.user.findFirst({
    where: { email: { equals: ACCOUNT_DATA_PURGE_EMAIL, mode: "insensitive" } },
  });
  if (!user) {
    console.info(`找不到 ${ACCOUNT_DATA_PURGE_EMAIL}，這次不清除方案、合約、申請。`);
    return null;
  }
  const orgId = user.organizationId;
  const applications = await prisma.application.findMany({
    where: orgId
      ? { OR: [{ organizationId: orgId }, { createdById: user.id }] }
      : { createdById: user.id },
    select: { id: true },
  });
  const applicationIds = applications.map((item) => item.id);
  const contractWhere = [
    ...(orgId ? [{ organizationId: orgId }] : []),
    ...(applicationIds.length > 0 ? [{ applicationId: { in: applicationIds } }] : []),
  ];
  const contracts = contractWhere.length === 0
    ? []
    : await prisma.contractRecord.findMany({
      where: { OR: contractWhere },
      select: { id: true, faceFileId: true, signatureFileId: true, pdfFileId: true },
    });
  const contractIds = contracts.map((item) => item.id);
  const contractFileIds = [...new Set(contracts.flatMap((item) => [item.faceFileId, item.signatureFileId, item.pdfFileId].filter((id): id is string => Boolean(id))))];
  if (contractIds.length > 0) {
    await prisma.contractRecord.deleteMany({ where: { id: { in: contractIds } } });
    if (contractFileIds.length > 0) {
      const files = await prisma.fileObject.findMany({ where: { id: { in: contractFileIds } }, select: { id: true, storageKey: true } }).catch(() => []);
      await prisma.fileObject.deleteMany({ where: { id: { in: contractFileIds } } }).catch(() => undefined);
      for (const file of files) await storage.delete(file.storageKey).catch(() => undefined);
    }
  }
  const payments = orgId
    ? await prisma.paymentRecord.deleteMany({ where: { organizationId: orgId } })
    : { count: 0 };
  const viewers = await prisma.servicePlanViewer.deleteMany({ where: { userId: user.id } });
  await purgeApplicationIds(applicationIds, `${ACCOUNT_DATA_PURGE_EMAIL} 的申請`);
  await prisma.auditLog.create({
    data: {
      actorId: null,
      action: ACCOUNT_DATA_PURGE_MARKER,
      entityType: "User",
      entityId: user.id,
      requestId: ACCOUNT_DATA_PURGE_MARKER,
      safeChanges: {
        email: ACCOUNT_DATA_PURGE_EMAIL,
        payments: payments.count,
        planViewers: viewers.count,
        contracts: contractIds.length,
        applications: applicationIds.length,
        note: "一次性清除此帳號的方案付款、合約與申請。帳號保留。共用方案目錄不刪。",
      },
    },
  });
  console.info(
    `${ACCOUNT_DATA_PURGE_EMAIL}：已刪方案付款 ${payments.count}、方案可見名單 ${viewers.count}、合約 ${contractIds.length}、申請 ${applicationIds.length}。帳號保留。`,
  );
  return { payments: payments.count, contracts: contractIds.length, applications: applicationIds.length };
}

const purgedAccount = await maybePurgeAccountPlansContractsApplications();

const ONLINE_DATA_PURGE_MARKER = "ONLINE_DATA_PURGE_20261123";

async function maybePurgeOnlineData() {
  if (!boot || !allowBootPurge || env.APP_ENV === "local") return null;
  const already = await prisma.auditLog.findFirst({ where: { action: ONLINE_DATA_PURGE_MARKER } });
  if (already) return null;
  const [userCount, organizationCount, applicationCount, contractCount, paymentCount, fileCount] = await Promise.all([
    prisma.user.count(),
    prisma.organization.count(),
    prisma.application.count(),
    prisma.contractRecord.count(),
    prisma.paymentRecord.count(),
    prisma.fileObject.count(),
  ]);
  const files = await prisma.fileObject.findMany({ select: { storageKey: true } });
  await prisma.$transaction(async (tx) => {
    await tx.applicationEvent.deleteMany();
    await tx.notificationJob.deleteMany();
    await tx.certification.deleteMany();
    await tx.trainingCertificate.deleteMany();
    await tx.enrollment.deleteMany();
    await tx.companyTrainingRequest.deleteMany();
    await tx.applicationAttachment.deleteMany();
    await tx.applicationSubmission.deleteMany();
    await tx.contractRecord.deleteMany();
    await tx.contractSealSetting.deleteMany();
    await tx.servicePlanImage.deleteMany();
    await tx.servicePlanViewer.deleteMany();
    await tx.paymentRecord.deleteMany();
    await tx.servicePlan.deleteMany();
    await tx.siteContent.deleteMany();
    await tx.editorialEntry.deleteMany();
    await tx.course.deleteMany();
    await tx.basicTrainingProgress.deleteMany();
    await tx.basicTrainingAttempt.deleteMany();
    await tx.userBasicTraining.deleteMany();
    await tx.basicTrainingQuestion.deleteMany();
    await tx.basicTrainingModule.deleteMany();
    await tx.trainingPolicy.deleteMany();
    await tx.savedReport.deleteMany();
    await tx.importBatch.deleteMany();
    await tx.userFeature.deleteMany();
    await tx.roleFeature.deleteMany();
    await tx.session.deleteMany();
    await tx.passwordResetToken.deleteMany();
    await tx.application.deleteMany();
    await tx.auditLog.deleteMany();
    await tx.fileObject.deleteMany();
    await tx.user.deleteMany();
    await tx.organization.deleteMany();
    await tx.categoryFormVersion.deleteMany();
    await tx.applicationCategory.deleteMany();
    await tx.integrationSetting.deleteMany();
    await tx.contractTemplate.deleteMany();
    await tx.certificateTemplate.deleteMany();
    for (const blueprint of categoryBlueprints) {
      const category = await tx.applicationCategory.create({
        data: {
          code: blueprint.code,
          name: blueprint.name,
          description: blueprint.description,
          isActive: true,
          displayOrder: blueprint.displayOrder,
          wizardCardId: blueprint.wizardCardId,
        },
      });
      await tx.categoryFormVersion.create({
        data: {
          categoryId: category.id,
          version: 1,
          configurationStatus: ConfigurationStatus.CONFIRMED,
          definition: officialCategoryDefinition(blueprint.code) as Prisma.InputJsonValue,
        },
      });
    }
    for (const plan of OFFICIAL_SERVICE_PLANS_2026) {
      await tx.servicePlan.create({
        data: {
          name: plan.name,
          amount: plan.amount,
          description: plan.description,
          paymentUrl: "",
          isActive: true,
          categoryCode: plan.categoryCode,
          wizardCardId: plan.wizardCardId,
          sizeMatch: plan.sizeMatch,
        },
      });
    }
    await tx.$executeRawUnsafe(`SELECT setval('application_no_seq', 1, false)`);
    await tx.$executeRawUnsafe(`SELECT setval('contract_no_seq', 1, false)`);
    await tx.auditLog.create({
      data: {
        actorId: null,
        action: ONLINE_DATA_PURGE_MARKER,
        entityType: "System",
        entityId: null,
        requestId: ONLINE_DATA_PURGE_MARKER,
        safeChanges: {
          users: userCount,
          organizations: organizationCount,
          applications: applicationCount,
          contracts: contractCount,
          payments: paymentCount,
          files: fileCount,
          note: "一次性清空正式或預發環境既有資料，並改寫成各類目前的申請表。只執行一次。",
        },
      },
    });
  }, { timeout: 120_000 });
  for (const file of files) await storage.delete(file.storageKey).catch(() => undefined);
  console.info(
    `已清空線上資料：帳號 ${userCount}、業者 ${organizationCount}、申請 ${applicationCount}、合約 ${contractCount}、付款 ${paymentCount}、檔案 ${fileCount}。七類申請表已改成目前版本。`,
  );
  return { userCount, organizationCount, applicationCount, contractCount, paymentCount, fileCount };
}

const purgedOnline = await maybePurgeOnlineData();

async function seedCertificateTemplates() {
  const defaults = buildDefaultCertificateTemplates();
  let created = 0;
  let repaired = 0;
  for (const item of defaults) {
    const row = await prisma.certificateTemplate.findUnique({ where: { key: item.key } });
    if (!row) {
      await prisma.certificateTemplate.create({
        data: {
          key: item.key,
          titleZh: item.titleZh,
          titleEn: item.titleEn,
          categoryCode: item.categoryCode,
          matchNote: item.matchNote,
          body: item.body,
          version: 1,
        },
      });
      created += 1;
      continue;
    }
    if (row.body.trim().length < 200 || !row.body.includes("data-certificate-logo")) {
      await prisma.certificateTemplate.update({
        where: { key: row.key },
        data: { body: item.body, titleZh: item.titleZh, titleEn: item.titleEn, matchNote: item.matchNote },
      });
      repaired += 1;
    }
  }
  console.info(`證書範本：新建 ${created}、補回官方內文 ${repaired}、共 ${defaults.length} 份。`);
}

if (boot) await seedCertificateTemplates();

if (boot) {
  const { backfillRenewalApplicationLinks } = await import("../modules/applications/renewal-link");
  const renewal = await backfillRenewalApplicationLinks();
  console.info(`續約前案連結：補連 ${renewal.linked}、效期接續 ${renewal.repaired}。`);
  const { backfillRenewalCompletions } = await import("../modules/platform/renewals");
  const completion = await backfillRenewalCompletions();
  console.info(`續約完成回寫：補連後續案 ${completion.linked}、完成 ${completion.completed}。`);
}

if (boot && env.APP_ENV !== "local") {
  const notes = [
    purgedOnline ? "線上既有資料已清空，申請表已改成各類目前版本" : null,
    purgedAll ? "案件已清空" : null,
    purgedBasicProgress ? "基礎課進度已清空" : null,
    purgedAccount ? `已刪 ${ACCOUNT_DATA_PURGE_EMAIL} 的方案、合約、申請` : null,
    allowBootPurge ? null : "保留既有資料",
    "略過展示帳號",
  ].filter(Boolean);
  console.info(`${env.APP_ENV === "production" ? "正式環境" : "預發環境"}：${notes.join("；")}。`);
  await prisma.$disconnect();
  process.exit(0);
}
if (env.APP_ENV === "production") {
  console.error("拒絕執行：正式環境不寫入展示帳號。");
  process.exit(1);
}
if (!env.DEMO_MODE && !boot) {
  console.error("拒絕執行：請先設 DEMO_MODE=true。一般指令不會寫入展示帳號。");
  process.exit(1);
}

const data = buildDemoDataset();
const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

for (const org of data.organizations) {
  const current = await prisma.organization.findUnique({ where: { taxId: org.taxId } });
  if (current && !current.organizationName.includes("示範")) {
    console.warn(`略過統編 ${org.taxId}，既有資料不是示範業者`);
    continue;
  }
  await prisma.organization.upsert({
    where: { taxId: org.taxId },
    create: { ...org },
    update: {
      organizationName: org.organizationName,
      organizationNameEn: org.organizationNameEn,
      contactName: org.contactName,
      contactPhone: org.contactPhone,
      contactEmail: org.contactEmail,
      address: org.address,
      addressEn: org.addressEn,
      businessRegistrationName: org.businessRegistrationName,
      businessRegistrationAddress: org.businessRegistrationAddress,
      companyScale: org.companyScale,
      categoryStaff: org.categoryStaff,
    },
  });
}

for (const user of data.users) {
  await prisma.user.upsert({
    where: { email: user.email },
    create: { ...user, passwordHash },
    update: { displayName: user.displayName, role: user.role, organizationId: user.organizationId, isActive: user.isActive },
  });
}

for (const category of data.categories) {
  await prisma.applicationCategory.upsert({
    where: { code: category.code },
    create: category,
    update: {
      name: category.name,
      description: category.description,
      isActive: category.isActive,
      displayOrder: category.displayOrder,
      wizardCardId: category.wizardCardId ?? null,
    },
  });
}

{
  // 既有庫：補齊九卡申請表（含 Halal廚房／Halal餐廳），並把舊 CAT_01 併入 CAT_01F。
  for (const blueprint of categoryBlueprints) {
    const existing = await prisma.applicationCategory.findUnique({ where: { code: blueprint.code } });
    if (existing) {
      await prisma.applicationCategory.update({
        where: { id: existing.id },
        data: {
          name: blueprint.name,
          description: blueprint.description,
          displayOrder: blueprint.displayOrder,
          wizardCardId: blueprint.wizardCardId,
          isActive: true,
        },
      });
      continue;
    }
    const created = await prisma.applicationCategory.create({
      data: {
        code: blueprint.code,
        name: blueprint.name,
        description: blueprint.description,
        isActive: true,
        displayOrder: blueprint.displayOrder,
        wizardCardId: blueprint.wizardCardId,
      },
    });
    await prisma.categoryFormVersion.create({
      data: {
        categoryId: created.id,
        version: 1,
        configurationStatus: ConfigurationStatus.CONFIRMED,
        definition: officialCategoryDefinition(blueprint.code) as Prisma.InputJsonValue,
      },
    });
    console.info(`已補上申請類別 ${blueprint.code}（${blueprint.name}）。`);
  }
  const legacy = await prisma.applicationCategory.findUnique({ where: { code: "CAT_01" } });
  const friendly = await prisma.applicationCategory.findUnique({
    where: { code: "CAT_01F" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (legacy && friendly) {
    const legacyVersions = await prisma.categoryFormVersion.findMany({ where: { categoryId: legacy.id }, select: { id: true } });
    const targetVersionId = friendly.versions[0]?.id;
    if (targetVersionId && legacyVersions.length) {
      await prisma.application.updateMany({
        where: { categoryFormVersionId: { in: legacyVersions.map((item) => item.id) } },
        data: { categoryId: friendly.id, categoryFormVersionId: targetVersionId },
      });
    }
    await prisma.application.updateMany({
      where: { categoryId: legacy.id },
      data: { categoryId: friendly.id, ...(targetVersionId ? { categoryFormVersionId: targetVersionId } : {}) },
    });
    await prisma.applicationCategory.update({
      where: { id: legacy.id },
      data: { isActive: false, code: "CAT_01_LEGACY", wizardCardId: null },
    });
    console.info("已將舊 CAT_01 案件併入 CAT_01F，並停用舊類別列。");
  } else if (legacy && !friendly) {
    await prisma.applicationCategory.update({
      where: { id: legacy.id },
      data: {
        code: "CAT_01F",
        name: "穆斯林友善餐廳",
        description: "部分菜單為 Halal，廚具設備與 Halal 備餐有區隔。",
        displayOrder: 3,
        wizardCardId: "frest",
      },
    });
    console.info("已將舊 CAT_01 申請類別改為 CAT_01F（穆斯林友善餐廳）。");
  }
}

{
  let renamed = 0;
  for (const item of PRODUCT_PLAN_RENAMES) {
    const targetExists = await prisma.servicePlan.findFirst({ where: { name: item.to }, select: { id: true } });
    if (targetExists) {
      const retiredOld = await prisma.servicePlan.updateMany({
        where: { name: item.from },
        data: { isActive: false },
      });
      renamed += retiredOld.count;
      continue;
    }
    const hit = await prisma.servicePlan.updateMany({
      where: { name: item.from },
      data: {
        name: item.to,
        description: OFFICIAL_SERVICE_PLANS_2026.find((plan) => plan.name === item.to)?.description,
        categoryCode: "CAT_02",
        isActive: true,
      },
    });
    renamed += hit.count;
  }
  const existingPlans = await prisma.servicePlan.findMany({ select: { id: true, name: true, categoryCode: true, isActive: true } });
  const byName = new Map(existingPlans.map((item) => [item.name, item]));
  let created = 0;
  let linked = 0;
  for (const plan of OFFICIAL_SERVICE_PLANS_2026) {
    const current = byName.get(plan.name);
    if (!current) {
      await prisma.servicePlan.create({
        data: {
          name: plan.name,
          amount: plan.amount,
          description: plan.description,
          paymentUrl: "",
          isActive: true,
          categoryCode: plan.categoryCode,
          wizardCardId: plan.wizardCardId,
          sizeMatch: plan.sizeMatch,
        },
      });
      created += 1;
      continue;
    }
    await prisma.servicePlan.update({
      where: { id: current.id },
      data: {
        amount: plan.amount,
        description: plan.description,
        categoryCode: plan.categoryCode,
        wizardCardId: plan.wizardCardId,
        sizeMatch: plan.sizeMatch,
        isActive: true,
      },
    });
    if (current.categoryCode !== plan.categoryCode) linked += 1;
  }
  const retired = await prisma.servicePlan.updateMany({
    where: { name: { in: [...RETIRED_OFFICIAL_SERVICE_PLAN_NAMES] }, isActive: true },
    data: { isActive: false },
  });
  if (created > 0) console.info(`已補上 ${created} 筆 2026 官方方案目錄。`);
  if (linked > 0) console.info(`已補上 ${linked} 筆方案的對應申請類別。`);
  if (renamed > 0) console.info(`已處理 ${renamed} 筆產品方案更名／併入 Halal產線／食用品。`);
  if (retired.count > 0) console.info(`已停用 ${retired.count} 筆下架方案（印尼／食用品產線等），種子不再重建。`);
}

await ensurePlanWizardCategories();

// 基礎課門檻與模組不依賴展示類別 UUID；類別編號不符而提早結束時也要對齊，避免無必做／無影片自動通過。
if (data.trainingPolicy) {
  const existingPolicy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!existingPolicy) {
    await prisma.trainingPolicy.create({
      data: {
        id: data.trainingPolicy.id,
        requireBasicBeforeApply: data.trainingPolicy.requireBasicBeforeApply,
        quizDrawCount: data.trainingPolicy.quizDrawCount,
        quizPassCount: data.trainingPolicy.quizPassCount,
        privateRequestMinHeadcount: data.trainingPolicy.privateRequestMinHeadcount,
        updatedById: data.trainingPolicy.updatedById,
        version: data.trainingPolicy.version,
      },
    });
  }
}
for (const module of data.basicModules) {
  await prisma.basicTrainingModule.upsert({
    where: { id: module.id },
    create: {
      id: module.id,
      title: module.title,
      description: module.description,
      youtubeUrl: module.youtubeUrl,
      requiredWatchPercent: module.requiredWatchPercent,
      sortOrder: module.sortOrder,
      isRequired: module.isRequired,
      isActive: module.isActive,
      materialFileId: module.materialFileId,
      updatedById: module.updatedById,
      version: module.version,
    },
    update: {
      title: module.title,
      description: module.description,
      youtubeUrl: module.youtubeUrl,
      requiredWatchPercent: module.requiredWatchPercent,
      sortOrder: module.sortOrder,
      isRequired: module.isRequired,
      isActive: module.isActive,
    },
  });
}

const liveCategoryIds = new Set((await prisma.applicationCategory.findMany({ select: { id: true } })).map((item) => item.id));
if (data.categories.some((item) => !liveCategoryIds.has(item.id))) {
  console.info("資料庫裡的類別編號與展示種子不同，略過展示資料，服務繼續啟動。");
  await prisma.$disconnect();
  process.exit(0);
}

for (const version of data.formVersions) {
  const referenced = await prisma.application.count({ where: { categoryFormVersionId: version.id } });
  await prisma.categoryFormVersion.upsert({
    where: { categoryId_version: { categoryId: version.categoryId, version: version.version } },
    create: version,
    update: referenced === 0 ? { definition: version.definition, configurationStatus: version.configurationStatus } : {},
  });
}

{
  // CAT_02：補上產品 1～7 項中英文名稱欄；舊案件仍綁舊版表單。
  const productCategory = await prisma.applicationCategory.findUnique({ where: { code: "CAT_02" } });
  if (productCategory) {
    const newest = await prisma.categoryFormVersion.findFirst({
      where: { categoryId: productCategory.id },
      orderBy: { version: "desc" },
    });
    const definition = newest ? (newest.definition as { fields?: Array<{ key?: string }> }) : null;
    const fields = definition?.fields ?? [];
    const hasProductNames = fields.some((field) => field.key === "productNameZh1");
    const hasProductKind = fields.some((field) => field.key === "applyType");
    if (!hasProductNames || !hasProductKind) {
      const nextVersion = (newest?.version ?? 0) + 1;
      await prisma.categoryFormVersion.create({
        data: {
          categoryId: productCategory.id,
          version: nextVersion,
          configurationStatus: ConfigurationStatus.CONFIRMED,
          definition: officialCategoryDefinition("CAT_02") as Prisma.InputJsonValue,
        },
      });
      console.info(`已新增 CAT_02 申請表第 ${nextVersion} 版（食品／非食品＋產品 1～7 項）。`);
    }
  }
}

{
  // 廚房家族／旅宿：Halal 原物料明細改表格；舊案件仍綁舊版表單。
  for (const code of ["CAT_01K", "CAT_01R", "CAT_01F", "CAT_03"] as const) {
    const category = await prisma.applicationCategory.findUnique({ where: { code } });
    if (!category) continue;
    const newest = await prisma.categoryFormVersion.findFirst({
      where: { categoryId: category.id },
      orderBy: { version: "desc" },
    });
    const fields = (newest?.definition as { fields?: Array<{ key?: string; inputType?: string }> } | null)?.fields ?? [];
    const hasIngredientTable = fields.some((field) => field.key === "ingredientDetail" && field.inputType === "table");
    if (hasIngredientTable) continue;
    const nextVersion = (newest?.version ?? 0) + 1;
    await prisma.categoryFormVersion.create({
      data: {
        categoryId: category.id,
        version: nextVersion,
        configurationStatus: ConfigurationStatus.CONFIRMED,
        definition: officialCategoryDefinition(code) as Prisma.InputJsonValue,
      },
    });
    console.info(`已新增 ${code} 申請表第 ${nextVersion} 版（原物料明細表格）。`);
  }
}

{
  // 舊友善餐廳列上的廚房／餐廳案件遷到對應卡。
  const friendly = await prisma.applicationCategory.findUnique({ where: { code: "CAT_01F" } });
  const kitchen = await prisma.applicationCategory.findUnique({
    where: { code: "CAT_01K" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const restaurant = await prisma.applicationCategory.findUnique({
    where: { code: "CAT_01R" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (friendly && kitchen?.versions[0]) {
    const kitchenApps = await prisma.application.findMany({
      where: { categoryId: friendly.id },
      select: { id: true, formData: true },
    });
    let movedKitchen = 0;
    let movedRest = 0;
    for (const app of kitchenApps) {
      const data = (app.formData ?? {}) as Record<string, unknown>;
      const applyType = typeof data.applyType === "string" ? data.applyType : "";
      const checks = data as Record<string, boolean | undefined>;
      if (applyType === "halal_kitchen" || (checks.checkHalalKitchen && !checks.checkHalalRestaurant && !checks.checkMuslimFriendlyRestaurant)) {
        await prisma.application.update({
          where: { id: app.id },
          data: { categoryId: kitchen.id, categoryFormVersionId: kitchen.versions[0]!.id },
        });
        movedKitchen += 1;
        continue;
      }
      if (restaurant?.versions[0] && (applyType === "halal_restaurant" || checks.checkHalalRestaurant)) {
        await prisma.application.update({
          where: { id: app.id },
          data: { categoryId: restaurant.id, categoryFormVersionId: restaurant.versions[0]!.id },
        });
        movedRest += 1;
      }
    }
    if (movedKitchen || movedRest) {
      console.info(`已將舊 CAT_01／友善餐廳案件遷到對應卡：廚房 ${movedKitchen}、Halal餐廳 ${movedRest}。`);
    }
  }
}

if (!purgedAll) {
  const seededCases = await prisma.application.findMany({
    where: { sourceSystem: DEMO_SOURCE_SYSTEM },
    select: { id: true },
  });
  await purgeApplicationIds(seededCases.map((item) => item.id), "示範案件");
}

// 示範案件只清不重建；案件審查測試資料不由種子寫回。

for (const file of data.files) {
  const exists = await prisma.fileObject.findUnique({ where: { id: file.id } });
  if (exists) continue;
  const bytes = Buffer.from(file.contentBase64, "base64");
  await storage.save(file.storageKey, bytes);
  const { contentBase64: _ignored, ...record } = file;
  await prisma.fileObject.create({ data: { ...record, sha256: await sha256Hex(bytes) } });
}

for (const attachment of data.attachments) {
  await prisma.applicationAttachment.upsert({
    where: { id: attachment.id },
    create: attachment,
    update: {},
  });
}

for (const submission of data.submissions) {
  await prisma.applicationSubmission.upsert({
    where: { applicationId_revision: { applicationId: submission.applicationId, revision: submission.revision } },
    create: { ...submission, payloadSnapshot: submission.payloadSnapshot as Prisma.InputJsonValue },
    update: {},
  });
}

for (const event of data.events) {
  await prisma.applicationEvent.upsert({
    where: { applicationId_requestId: { applicationId: event.applicationId, requestId: event.requestId } },
    create: event,
    update: {},
  });
}

for (const course of data.courses) {
  await prisma.course.upsert({
    where: { id: course.id },
    create: course,
    update: {
      title: course.title,
      description: course.description,
      delivery: course.delivery,
      youtubeUrl: course.youtubeUrl,
      location: course.location,
      startsAt: course.startsAt,
      endsAt: course.endsAt,
      registrationOpensAt: course.registrationOpensAt,
      registrationClosesAt: course.registrationClosesAt,
      capacity: course.capacity,
      durationMinutes: course.durationMinutes,
      requiredAttendanceMinutes: course.requiredAttendanceMinutes,
      status: course.status,
    },
  });
}

for (const enrollment of data.enrollments) {
  await prisma.enrollment.upsert({
    where: { courseId_userId: { courseId: enrollment.courseId, userId: enrollment.userId } },
    create: enrollment,
    update: {},
  });
}

for (const certification of data.certifications) {
  await prisma.certification.upsert({
    where: { applicationId: certification.applicationId },
    create: { ...certification, productAnnex: certification.productAnnex ?? undefined },
    update: {},
  });
}

if (data.trainingPolicy) {
  const existingPolicy = await prisma.trainingPolicy.findFirst({ orderBy: { createdAt: "asc" } });
  if (!existingPolicy) {
    await prisma.trainingPolicy.create({
      data: {
        id: data.trainingPolicy.id,
        requireBasicBeforeApply: data.trainingPolicy.requireBasicBeforeApply,
        quizDrawCount: data.trainingPolicy.quizDrawCount,
        quizPassCount: data.trainingPolicy.quizPassCount,
        privateRequestMinHeadcount: data.trainingPolicy.privateRequestMinHeadcount,
        updatedById: data.trainingPolicy.updatedById,
        version: data.trainingPolicy.version,
      },
    });
  }
}

for (const module of data.basicModules) {
  await prisma.basicTrainingModule.upsert({
    where: { id: module.id },
    create: {
      id: module.id,
      title: module.title,
      description: module.description,
      youtubeUrl: module.youtubeUrl,
      requiredWatchPercent: module.requiredWatchPercent,
      sortOrder: module.sortOrder,
      isRequired: module.isRequired,
      isActive: module.isActive,
      materialFileId: module.materialFileId,
      updatedById: module.updatedById,
      version: module.version,
    },
    update: {
      title: module.title,
      description: module.description,
      youtubeUrl: module.youtubeUrl,
      requiredWatchPercent: module.requiredWatchPercent,
      sortOrder: module.sortOrder,
      isRequired: module.isRequired,
      isActive: module.isActive,
    },
  });
}

for (const question of data.basicQuestions) {
  await prisma.basicTrainingQuestion.upsert({
    where: { id: question.id },
    create: {
      id: question.id,
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      sortOrder: question.sortOrder,
      isActive: question.isActive,
    },
    update: {
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      sortOrder: question.sortOrder,
      isActive: question.isActive,
    },
  });
}

for (const question of data.courseQuestions) {
  await prisma.courseQuestion.upsert({
    where: { id: question.id },
    create: {
      id: question.id,
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      sortOrder: question.sortOrder,
      isActive: question.isActive,
    },
    update: {
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      sortOrder: question.sortOrder,
      isActive: question.isActive,
    },
  });
}

for (const job of data.notificationJobs) {
  await prisma.notificationJob.upsert({
    where: { dedupeKey: job.dedupeKey },
    create: job,
    update: {},
  });
}

for (const log of data.auditLogs) {
  const existing = await prisma.auditLog.findUnique({ where: { id: log.id } });
  if (!existing) await prisma.auditLog.create({ data: { ...log, safeChanges: log.safeChanges as Prisma.InputJsonValue } });
}

const remaining = await prisma.application.findMany({ select: { applicationNo: true } });
const maxApplicationNo = remaining.reduce((max, item) => {
  const sequence = Number(item.applicationNo.split("-").at(-1));
  return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
}, 0);
if (maxApplicationNo === 0) {
  await prisma.$executeRawUnsafe(`SELECT setval('application_no_seq', 1, false)`);
} else {
  await prisma.$executeRawUnsafe(`SELECT setval('application_no_seq', ${maxApplicationNo}, true)`);
}

const { ensureContent } = await import("../modules/platform/content");
await ensureContent();
const demoOrg = data.organizations[0];
const template = await prisma.contractTemplate.findFirst({ where: { code: CONTRACT_TEMPLATE_CODE }, orderBy: { revision: "asc" } });
const adminUser = await prisma.user.findUnique({ where: { email: "admin@example.test" } });
if (demoOrg && template && adminUser) {
  const organization = await prisma.organization.findUnique({ where: { taxId: demoOrg.taxId } });
  const existing = organization
    ? await prisma.contractRecord.findFirst({ where: { organizationId: organization.id, status: { in: [ContractStatus.ISSUED, ContractStatus.SIGNED] } } })
    : null;
  if (organization && organization.id === demoOrg.id && !existing) {
    const year = taipeiYear();
    let sequence = 1;
    let contractNo = formatContractNo(year, sequence);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const taken = await prisma.contractRecord.findUnique({ where: { contractNo } });
      if (!taken) break;
      const rows = await prisma.$queryRawUnsafe<Array<{ nextval: number }>>(`SELECT nextval('contract_no_seq')::int AS nextval`);
      sequence = Math.max(sequence + 1, rows[0]?.nextval ?? sequence + 1);
      contractNo = formatContractNo(year, sequence);
    }
    try {
      await prisma.contractRecord.create({
        data: {
          contractNo,
          organizationId: organization.id,
          templateId: template.id,
          title: template.title,
          bodySnapshot: renderContractBody(template.body, {
            organizationName: organization.organizationName,
            taxId: organization.taxId ?? "",
            contractNo,
            issuedOn: taipeiDateLabel(),
          }),
          status: ContractStatus.ISSUED,
          issuedById: adminUser.id,
        },
      });
      await prisma.$executeRawUnsafe(`SELECT setval('contract_no_seq', GREATEST(${sequence}, (SELECT last_value FROM contract_no_seq)), true)`);
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
      if (code !== "P2002") throw error;
      console.info(`合約編號 ${contractNo} 已存在，略過示範合約。`);
    }
  }
}
await mkdir(path.resolve(repoRoot(), env.UPLOAD_ROOT), { recursive: true });
console.info(`示範帳號已寫入。案件審查的測試案件不會再建立。登入帳號見 README，密碼僅供本地示範。來源=${DEMO_SOURCE_SYSTEM}`);
await prisma.$disconnect();
