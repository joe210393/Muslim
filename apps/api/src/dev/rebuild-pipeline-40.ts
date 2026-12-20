/**
 * 清除舊邏輯示範業務資料，依目前流程重建 40 筆。
 *
 * 執行：
 *   CONFIRM_REBUILD=yes MAIL_DRIVER=console pnpm --filter @mf/api exec tsx src/dev/rebuild-pipeline-40.ts
 *
 * 保留：admin@example.test、officer.lin@example.test、類別／方案／範本／基礎課／內容設定。
 * 清除：其他業者帳號、付款、合約、申請、證書、報名、審計等業務紀錄。
 */
import { writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  DEMO_PASSWORD,
  PLATFORM_FEATURES,
  VERIFICATION_EXCLUSIVE,
  VERIFICATION_PICK_KEYS,
  attachmentIsRequired,
  defaultFeatureEnabled,
  matchCertificateTemplates,
  parseCategoryDefinition,
  reviewTargets,
  validateSubmit,
  type CategoryDefinition,
  type FieldReview,
} from "@mf/contracts";
import { ApplicationAction, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import bcrypt from "bcryptjs";
import { getEnv, repoRoot } from "../config/env";
import { createStorage } from "../storage/storage";
import * as applications from "../modules/applications/service";
import * as payments from "../modules/payments/service";
import * as basic from "../modules/training/basic";
import * as contracts from "../modules/platform/contracts";
import * as admin from "../modules/admin/service";
import * as files from "../modules/files/service";
import type { SessionActor } from "../middleware/auth";

const SCENARIOS: Array<[string, number]> = [
  ["只註冊", 4],
  ["未付款", 5],
  ["未核付款", 5],
  ["未核合約", 4],
  ["已簽約基礎課未完成", 3],
  ["未申請草稿", 3],
  ["未核申請", 4],
  ["未核補件", 3],
  ["未核複審", 3],
  ["未核證書", 2],
  ["核發證書", 2],
  ["續約提醒", 2],
];

const CITIES = ["台北市中山區", "新北市板橋區", "桃園市中壢區", "台中市西區", "台南市中西區", "高雄市前金區", "基隆市仁愛區", "新竹市東區"];
const BRANDS = ["星河", "月灣", "青禾", "山風", "海鹽", "木棉", "石階", "竹影", "晴川", "野溪", "松子", "潮聲"];

type Row = {
  no: number;
  email: string;
  organizationName: string;
  taxId: string;
  scenario: string;
  paymentStatus: string;
  contractStatus: string;
  applicationNo: string;
  applicationStatus: string;
  certificateNo: string;
};

function expandScenarios() {
  const rows = SCENARIOS.flatMap(([name, count]) => Array.from({ length: count }, () => name));
  if (rows.length !== 40) throw new Error(`情境數量是 ${rows.length}，不是 40`);
  return rows;
}

function actorOf(user: { id: string; email: string; displayName: string; role: UserRole; organizationId: string | null }): SessionActor {
  return { id: user.id, email: user.email, displayName: user.displayName, role: user.role, organizationId: user.organizationId, isActive: true };
}

function pdfBytes(label: string) {
  const body = `%PDF-1.4\n1 0 obj<</Length ${label.length}>>stream\n${label}\nendstream\nendobj\ntrailer<<>>\n%%EOF\n`;
  return Buffer.from(body.padEnd(140, " "));
}

function pngBytes() {
  return Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
}

function fillForm(definition: CategoryDefinition, index: number) {
  const data: Record<string, string | number | boolean | null> = {};
  for (const field of definition.fields) {
    if (field.inputType === "checkbox") data[field.key] = false;
    else if (field.inputType === "select") data[field.key] = field.options?.[index % (field.options.length || 1)]?.value ?? "";
    else if (field.inputType === "number") data[field.key] = 8 + (index % 30);
    else if (field.inputType === "date") data[field.key] = "2026-12-15";
    else data[field.key] = `${field.label}的示範內容，第 ${index + 1} 家。`;
  }
  if (definition.fields.some((field) => VERIFICATION_PICK_KEYS.includes(field.key as (typeof VERIFICATION_PICK_KEYS)[number]))) {
    const key = VERIFICATION_PICK_KEYS[index % VERIFICATION_PICK_KEYS.length]!;
    if (definition.fields.some((field) => field.key === key)) data[key] = true;
  }
  for (const [left, right] of VERIFICATION_EXCLUSIVE) {
    if (data[left] === true && data[right] === true) data[right] = false;
  }
  if (definition.fields.some((field) => field.key === "productNameZh1")) {
    data.productCount1 = true;
    data.productNameZh1 = `示範產品 ${index + 1}`;
    data.productNameEn1 = `Demo Product ${index + 1}`;
  }
  return data;
}

function contractChecks(code: string) {
  return {
    checkHalalKitchen: false,
    checkHalalRestaurant: false,
    checkMuslimFriendlyRestaurant: code === "CAT_01",
    checkMealBreakfast: code === "CAT_01",
    checkMealLunch: code === "CAT_01",
    checkMealDinner: false,
    checkMealDrink: false,
    checkMealSnack: false,
    checkFullHalalKitchen: false,
    checkPartialKitchen: false,
    checkRestaurantRestroom: false,
    lodgingWithBreakfast: code === "CAT_03",
    lodgingWithoutBreakfast: false,
    itemBreakfast: code === "CAT_03",
    itemGuestRoom: code === "CAT_03",
    productFood: code === "CAT_02",
    productNonFood: false,
    productCount1: code === "CAT_02",
    productCount2: false,
    productCount3: false,
    productCount4: false,
    productCount5: false,
    productCount6: false,
    productCount7: false,
    checkExperience: code === "CAT_05" || code === "CAT_07",
    checkExperienceWithFood: code === "CAT_07",
    checkExperienceWithoutFood: false,
    checkEnvironment: code === "CAT_06",
    checkShop: code === "CAT_04",
  };
}

async function wipe(keepIds: string[]) {
  await prisma.$transaction([
    prisma.courseQuizAttempt.deleteMany(),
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

async function watchModule(user: SessionActor, moduleId: string, seconds: number) {
  await basic.recordModuleWatch(user, moduleId, { watchedSeconds: 2, videoDurationSeconds: seconds });
  await prisma.basicTrainingProgress.update({
    where: { userId_moduleId: { userId: user.id, moduleId } },
    data: { watchUpdatedAt: new Date(Date.now() - 180_000) },
  });
  await basic.recordModuleWatch(user, moduleId, { watchedSeconds: seconds, videoDurationSeconds: seconds });
}

async function passBasic(user: SessionActor, moduleIds: string[]) {
  // 驗證須知：看完必做影片即通過，不需考試
  for (const moduleId of moduleIds) await watchModule(user, moduleId, 60);
  await basic.basicStatus(user);
}

async function uploadReceipt(applicant: SessionActor, storage: ReturnType<typeof createStorage>, paymentId: string, label: string) {
  const buffer = pdfBytes(`receipt-${label}`);
  return payments.uploadPaymentReceipt(applicant, storage, paymentId, {
    originalname: `receipt-${label}.pdf`,
    mimetype: "application/pdf",
    size: buffer.length,
    buffer,
  });
}

async function main() {
  if (process.env.CONFIRM_REBUILD !== "yes" || process.env.MAIL_DRIVER !== "console") {
    throw new Error("請用 CONFIRM_REBUILD=yes 與 MAIL_DRIVER=console 執行，避免清錯資料或寄出真實郵件");
  }
  const env = getEnv();
  if (env.MAIL_DRIVER !== "console") throw new Error("郵件驅動不是 console，已停止");
  const storage = createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
  const scenarios = expandScenarios();
  const adminUser = await prisma.user.findUnique({ where: { email: "admin@example.test" } });
  const officer = await prisma.user.findUnique({ where: { email: "officer.lin@example.test" } });
  if (!adminUser || !officer) throw new Error("找不到 admin@example.test 或 officer.lin@example.test，請先跑 pnpm db:seed");
  const adminActor = actorOf(adminUser);
  const officerActor = actorOf(officer);

  console.info("清除舊業者／付款／合約／申請…");
  await wipe([adminUser.id, officer.id]);

  const categories = await prisma.applicationCategory.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const plans = await prisma.servicePlan.findMany({ where: { isActive: true, amount: { gt: 0 } }, orderBy: { amount: "asc" } });
  const template = await prisma.contractTemplate.findFirst({ orderBy: { updatedAt: "desc" } });
  const modules = await prisma.basicTrainingModule.findMany({ where: { isActive: true, isRequired: true }, orderBy: { sortOrder: "asc" } });
  if (!template) throw new Error("沒有合約範本");
  if (plans.length === 0) throw new Error("沒有付費方案");
  if (categories.length === 0) throw new Error("沒有申請類別");

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const report: Row[] = [];

  for (let index = 0; index < scenarios.length; index += 1) {
    const scenario = scenarios[index]!;
    const serial = String(index + 1).padStart(3, "0");
    const category = categories[index % categories.length]!;
    const city = CITIES[index % CITIES.length]!;
    const brand = `${BRANDS[index % BRANDS.length]}${BRANDS[(index * 3) % BRANDS.length]}`;
    const organizationName = `${brand}${category.name}示範店`;
    const taxId = String(87000001 + index);
    const email = `vendor${serial}@example.test`;
    const displayName = `${brand}窗口`;
    const phone = `09${String(20000000 + index).slice(0, 8)}`;
    const address = `${city}示範路 ${index + 1} 號`;
    const plan = plans[index % plans.length]!;
    const organization = await prisma.organization.create({
      data: { organizationName, taxId, contactName: displayName, contactPhone: phone, contactEmail: email, address },
    });
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName,
        role: UserRole.APPLICANT,
        organizationId: organization.id,
        features: {
          create: PLATFORM_FEATURES.map((feature) => ({
            featureKey: feature.key,
            enabled: defaultFeatureEnabled(UserRole.APPLICANT, feature.key),
          })),
        },
      },
    });
    const applicant = actorOf(user);
    const row: Row = {
      no: index + 1,
      email,
      organizationName,
      taxId,
      scenario,
      paymentStatus: "",
      contractStatus: "",
      applicationNo: "",
      applicationStatus: "",
      certificateNo: "",
    };

    const needsPayment = scenario !== "只註冊";
    let paymentId: string | null = null;
    if (needsPayment) {
      const payment = await payments.selectPlan(applicant, { planId: plan.id });
      paymentId = payment.id;
      row.paymentStatus = payment.status;
      if (scenario !== "未付款") {
        const uploaded = await uploadReceipt(applicant, storage, payment.id, serial);
        paymentId = uploaded.id;
        row.paymentStatus = uploaded.status;
      }
    }

    const needsContract = !["只註冊", "未付款", "未核付款"].includes(scenario);
    let contractId: string | null = null;
    if (needsContract && paymentId) {
      const issued = await contracts.issueContract(adminActor, {
        organizationId: organization.id,
        templateId: template.id,
        paymentId,
        reconcileNote: `示範核帳 ${serial}`,
        applicationId: null,
        siteName: `${brand}場域`,
        feeAmount: String(plan.amount),
        ...contractChecks(category.code),
        partyBName: organizationName,
        partyBAddress: address,
        partyBOwner: displayName,
        partyBTaxId: taxId,
      });
      contractId = issued.id;
      row.paymentStatus = "PAID";
      row.contractStatus = issued.status;
      if (scenario !== "未核合約") {
        await contracts.readContractPdf(applicant, storage, repoRoot(), issued.id);
        const freshIssued = await prisma.contractRecord.findUniqueOrThrow({ where: { id: issued.id } });
        await contracts.uploadSignedContractPdf(
          applicant,
          storage,
          issued.id,
          { expectedVersion: freshIssued.version, expectedContentRevision: freshIssued.contentRevision },
          { buffer: pdfBytes(issued.contractNo), mimetype: "application/pdf", originalname: `${issued.contractNo}.pdf` },
        );
        const pendingSeal = await prisma.contractRecord.findUniqueOrThrow({ where: { id: issued.id } });
        await contracts.confirmContractSeal(adminActor, pendingSeal.id, pendingSeal.version);
        row.contractStatus = "SIGNED";
        if (scenario === "續約提醒") {
          await prisma.contractRecord.update({
            where: { id: issued.id },
            data: { signedAt: new Date(Date.now() - 340 * 24 * 60 * 60 * 1000) },
          });
        }
      }
    }

    if (scenario === "已簽約基礎課未完成" && modules[0]) {
      await watchModule(applicant, modules[0].id, 60);
    }

    const needsPassBasic = [
      "未申請草稿",
      "未核申請",
      "未核補件",
      "未核複審",
      "未核證書",
      "核發證書",
      "續約提醒",
    ].includes(scenario);
    if (needsPassBasic && modules.length > 0) {
      await passBasic(applicant, modules.map((item) => item.id));
    }

    const needsApplication = [
      "未申請草稿",
      "未核申請",
      "未核補件",
      "未核複審",
      "未核證書",
      "核發證書",
      "續約提醒",
    ].includes(scenario);
    if (needsApplication) {
      const definition = parseCategoryDefinition(category.versions[0]!.definition);
      const formData = fillForm(definition, index);
      const draft = await applications.createDraft(applicant, category.id, {
  companyScale: "中型（示範）",
  supervisorName: "監督示範",
  supervisorTitle: "驗證監督主管",
  supervisorPhone: "0912000001",
  supervisorEmail: "supervisor@example.test",
  liaisonName: "窗口示範",
  liaisonTitle: "驗證業務窗口",
  liaisonPhone: "0912000002",
  liaisonEmail: "liaison@example.test",
  managerName: "餐廳主管示範",
  managerTitle: "餐廳主管",
  managerPhone: "0912000003",
  managerEmail: "manager@example.test",
  chefName: "廚師示範",
  chefTitle: "主廚",
  chefPhone: "0912000004",
  chefEmail: "chef@example.test",
  roomManagerName: "客房主管示範",
  roomManagerTitle: "客房主管",
  roomManagerPhone: "0912000005",
  roomManagerEmail: "room@example.test",
});
      const siteName = `${brand}場域`;
      const saved = await applications.updateDraft(applicant, draft.id, {
        expectedVersion: draft.version,
        organizationName,
        taxId,
        contactName: displayName,
        contactPhone: phone,
        contactEmail: email,
        organizationAddress: address,
        businessRegistrationName: `${organizationName}營業登記`,
        businessRegistrationAddress: address,
        siteName,
        siteAddress: address,
        applicationDescription: `${organizationName}申請${category.name}。第 ${index + 1} 家示範說明，地址在${address}。`,
        declarationAccepted: scenario !== "未申請草稿",
        formData,
      });
      row.applicationNo = draft.applicationNo;
      row.applicationStatus = "DRAFT";

      if (scenario !== "未申請草稿") {
        let version = saved.version;
        for (const requirement of definition.attachmentRequirements) {
          if (!attachmentIsRequired(requirement, formData)) continue;
          const image = requirement.accept === "image";
          const buffer = image ? pngBytes() : pdfBytes(`${organizationName}-${requirement.key}`);
          await files.addAttachment(applicant, storage, draft.id, requirement.key, {
            originalname: image ? `${requirement.key}.png` : `${requirement.key}.pdf`,
            mimetype: image ? "image/png" : "application/pdf",
            size: buffer.length,
            buffer,
          });
        }
        const issues = validateSubmit({
          organizationName,
          taxId,
          contactName: displayName,
          contactPhone: phone,
          contactEmail: email,
          organizationAddress: address,
          businessRegistrationName: `${organizationName}營業登記`,
          businessRegistrationAddress: address,
          siteName,
          siteAddress: address,
          applicationDescription: "check",
          declarationAccepted: true,
          formData,
        }, definition, definition.attachmentRequirements.filter((item) => attachmentIsRequired(item, formData)).map((item) => item.key));
        if (issues.length) throw new Error(`${email} 送件前仍缺 ${issues.map((item) => item.message).join("、")}`);

        let current = await applications.submitApplication(env, applicant, draft.id, version, randomUUID());
        row.applicationNo = current.applicationNo;
        row.applicationStatus = current.status;

        if (scenario !== "未核申請" || index % 2 === 1) {
          current = await applications.assignApplication(env, adminActor, current.id, officer.id, current.version, randomUUID());
          current = await applications.reviewApplication(env, officerActor, current.id, {
            action: ApplicationAction.START_REVIEW,
            expectedVersion: current.version,
            requestId: randomUUID(),
            internalNote: `${organizationName}開始初審`,
          });
          row.applicationStatus = current.status;
        }

        if (scenario === "未核補件") {
          const target = reviewTargets(definition)[0];
          const fieldReviews: FieldReview[] = target
            ? [{ key: target.key, needsSupplement: true, publicComment: `請補${target.label}`, internalNote: "" }]
            : [];
          current = await applications.reviewApplication(env, officerActor, current.id, {
            action: ApplicationAction.REQUEST_SUPPLEMENT,
            expectedVersion: current.version,
            requestId: randomUUID(),
            fieldReviews,
          });
          row.applicationStatus = current.status;
        }

        if (["未核複審", "未核證書", "核發證書", "續約提醒"].includes(scenario)) {
          current = await applications.reviewApplication(env, officerActor, current.id, {
            action: ApplicationAction.PASS_INITIAL,
            expectedVersion: current.version,
            requestId: randomUUID(),
            internalNote: `${organizationName}初審通過`,
            siteReviewerId: officer.id,
            siteReviewDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" }),
            siteReviewSlot: "MORNING" as const,
          });
          row.applicationStatus = current.status;
        }

        if (["未核證書", "核發證書", "續約提醒"].includes(scenario)) {
          current = await applications.reviewApplication(env, officerActor, current.id, {
            action: ApplicationAction.PASS_SECOND,
            expectedVersion: current.version,
            requestId: randomUUID(),
            internalNote: `${organizationName}複審通過`,
          });
          current = await applications.reviewApplication(env, adminActor, current.id, {
            action: ApplicationAction.APPROVE,
            expectedVersion: current.version,
            requestId: randomUUID(),
            publicComment: `${organizationName}核定通過。`,
          });
          row.applicationStatus = current.status;
        }

        if (scenario === "未核複審" && current.status === "SECOND_REVIEW") {
          // stay in second review
        }

        if (["核發證書", "續約提醒"].includes(scenario) && current.status === "APPROVED") {
          const certificateNo = `MF-CERT-${serial}`;
          const matched = matchCertificateTemplates({
            categoryCode: category.code,
            applyType: typeof formData.applyType === "string" ? formData.applyType : null,
            mealBreakfast: formData.mealBreakfast === true,
            mealLunch: formData.mealLunch === true,
            mealDinner: formData.mealDinner === true,
            mealDrink: formData.mealDrink === true,
            mealSnack: formData.mealSnack === true,
          });
          const fallback: Record<string, string> = {
            CAT_01: "MFR_MEAL",
            CAT_02: "HALAL_PRODUCT",
            CAT_03: "MFA_WITH_BREAKFAST",
            CAT_04: "MFS_STORE",
            CAT_05: "MFTA_TRAVEL",
            CAT_06: "MFE_ENVIRONMENT",
            CAT_07: "MFEA_EXPERIENCE",
          };
          const savedCertificate = await admin.upsertCertification(adminActor, current.id, {
            certificateNo,
            issuedOnDate: "2026-11-01",
            validUntilDate: scenario === "續約提醒" ? "2026-12-20" : "2027-10-31",
            templateKey: matched[0]?.key ?? fallback[category.code],
          });
          row.certificateNo = savedCertificate.certificateNo;

          // 發證後若合約仍綁申請，補上 applicationId（示範用：保留既有合約狀態）
          if (contractId) {
            await prisma.contractRecord.update({
              where: { id: contractId },
              data: { applicationId: current.id },
            }).catch(() => undefined);
          }
        }
      }
    }

    report.push(row);
    console.info(`[${serial}] ${scenario} · ${email} · 付款=${row.paymentStatus || "—"} · 合約=${row.contractStatus || "—"} · 案件=${row.applicationStatus || "—"}`);
  }

  const out = path.resolve(repoRoot(), "docs/pipeline-40-report.json");
  await writeFile(out, JSON.stringify({ createdAt: new Date().toISOString(), total: report.length, scenarios: SCENARIOS, rows: report }, null, 2));
  console.info(`完成 40 筆。報告：${out}`);
  console.info("業者登入：vendor001@example.test … vendor040@example.test，密碼 Demo1234!");
  console.info("若瀏覽器仍是 mock，請清掉 IndexedDB「mf-demo」或按展示模式重設。");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
