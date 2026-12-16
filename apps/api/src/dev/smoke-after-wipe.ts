/**
 * 清空後抽查：註冊 → 選方案 → 報價 → 上傳單據 → 核帳分派 → 確認合約(PREPARED) → 基礎課通過 → 建申請。
 *
 *   pnpm --filter @mf/api exec tsx src/dev/smoke-after-wipe.ts
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Response } from "express";
import {
  DEMO_PASSWORD,
  ORGANIZATION_DOCUMENT_KIND_LABELS,
  type CategoryStaffProfile,
} from "@mf/contracts";
import { OrganizationDocumentKind, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { getEnv, repoRoot } from "../config/env";
import { createStorage } from "../storage/storage";
import { ApiError } from "../lib/errors";
import type { SessionActor } from "../middleware/auth";
import * as auth from "../modules/auth/service";
import * as payments from "../modules/payments/service";
import * as contracts from "../modules/platform/contracts";
import * as applications from "../modules/applications/service";
import * as organizationDocuments from "../modules/platform/organization-documents";

const PASSWORD = DEMO_PASSWORD;
const REPORT = path.resolve(repoRoot(), "tmp/smoke-after-wipe.md");

function stubRes(): Response {
  return {
    cookie() {
      return this;
    },
    clearCookie() {
      return this;
    },
  } as unknown as Response;
}

function actorOf(user: {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  organizationId: string | null;
}): SessionActor {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    organizationId: user.organizationId,
    isActive: true,
  };
}

function errMessage(error: unknown) {
  if (error instanceof ApiError) {
    const fields = error.fieldErrors?.map((item) => `${item.path}: ${item.message}`).join("; ");
    return fields ? `${error.message} (${fields})` : error.message;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

function pdfBytes(label: string) {
  const body = `%PDF-1.4\n1 0 obj<</Length ${label.length}>>stream\n${label}\nendstream\nendobj\ntrailer<<>>\n%%EOF\n`;
  return Buffer.from(body.padEnd(220, " "));
}

async function loginAs(env: ReturnType<typeof getEnv>, email: string) {
  await auth.login(env, stubRes(), { email, password: PASSWORD }, "smoke");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return actorOf(user);
}

async function main() {
  const env = getEnv();
  const storage = createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
  const steps: string[] = [];
  const problems: string[] = [];
  const taxId = String(80000000 + (Date.now() % 9999999)).padStart(8, "0").slice(0, 8);
  const email = `smoke.${Date.now()}@example.test`;

  let applicant: SessionActor | null = null;
  try {
    const registered = await auth.register(
      env,
      stubRes(),
      {
        displayName: "王抽查",
        email,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        organizationName: "抽查友善餐廳",
        organizationNameEn: "Smoke Friendly Restaurant",
        taxId,
        contactPhone: "0912345678",
        address: "台北市大安區抽查路1號",
        addressEn: "1 Smoke Rd., Da’an Dist., Taipei City, Taiwan",
        businessRegistrationName: "抽查友善餐廳營業登記",
        businessRegistrationAddress: "台北市大安區抽查路1號",
      },
      "smoke-wipe",
    );
    applicant = actorOf(registered.user as never);
    steps.push(`註冊 ${email}`);
  } catch (error) {
    problems.push(`註冊失敗：${errMessage(error)}`);
  }

  if (applicant) {
    try {
      await organizationDocuments.uploadOrganizationDocument(
        applicant,
        storage,
        ORGANIZATION_DOCUMENT_KIND_LABELS.BUSINESS_REGISTRATION,
        { originalname: "business-reg.pdf", mimetype: "application/pdf", size: 220, buffer: pdfBytes("business-reg") },
        OrganizationDocumentKind.BUSINESS_REGISTRATION,
      );
      await organizationDocuments.uploadOrganizationDocument(
        applicant,
        storage,
        ORGANIZATION_DOCUMENT_KIND_LABELS.INDUSTRY_LICENSE,
        { originalname: "industry.pdf", mimetype: "application/pdf", size: 220, buffer: pdfBytes("industry") },
        OrganizationDocumentKind.INDUSTRY_LICENSE,
      );
      steps.push("上傳營業登記／行業許可");
    } catch (error) {
      problems.push(`單位檔失敗：${errMessage(error)}`);
    }
  }

  let paymentId = "";
  let planId = "";
  if (applicant) {
    try {
      const categories = await payments.listWizardCategories(true);
      const kitchen = categories.find((item) => item.slug === "kitchen") ?? categories.find((item) => item.categoryCode === "CAT_01");
      if (!kitchen) throw new Error("沒有廚房／餐廳類別");
      const plan = await prisma.servicePlan.findFirst({
        where: { isActive: true, kind: "VERIFICATION", wizardCardId: kitchen.slug, amount: { gt: 0 } },
        orderBy: { amount: "asc" },
      });
      if (!plan) throw new Error(`找不到 ${kitchen.slug} 付費方案`);
      planId = plan.id;
      const size = kitchen.fields.find((field) => field.key === "size")?.options?.[0] ?? "40人以下";
      const staff: CategoryStaffProfile = {
        companyScale: "小型（未滿 20 人）",
        supervisorName: "王監督",
        supervisorTitle: "驗證監督主管",
        supervisorPhone: "0911111111",
        supervisorEmail: "sup@example.test",
        liaisonName: "李窗口",
        liaisonTitle: "驗證業務窗口",
        liaisonPhone: "0922222222",
        liaisonEmail: "win@example.test",
        managerName: kitchen.requireKitchenStaff ? "陳主管" : "",
        managerTitle: kitchen.requireKitchenStaff ? "餐廳主管" : "",
        managerPhone: kitchen.requireKitchenStaff ? "0933333333" : "",
        managerEmail: kitchen.requireKitchenStaff ? "mgr@example.test" : "",
        chefName: kitchen.requireKitchenStaff ? "林廚師" : "",
        chefTitle: kitchen.requireKitchenStaff ? "主廚" : "",
        chefPhone: kitchen.requireKitchenStaff ? "0944444444" : "",
        chefEmail: kitchen.requireKitchenStaff ? "chef@example.test" : "",
        roomManagerName: "",
        roomManagerTitle: "",
        roomManagerPhone: "",
        roomManagerEmail: "",
      };
      const saved = await payments.selectPlanWizard(applicant, {
        cardId: kitchen.slug,
        details: {
          venue: "抽查廚房場域",
          meals: ["午餐"],
          size,
          bf: "",
          food: "",
          products: [],
        },
        staff,
        identity: { kind: "normal" },
        organization: {
          organizationName: "抽查友善餐廳",
          organizationNameEn: "Smoke Friendly Restaurant",
          taxId,
          contactName: "王抽查",
          contactPhone: "0912345678",
          address: "台北市大安區抽查路1號",
          addressEn: "1 Smoke Rd., Da’an Dist., Taipei City, Taiwan",
          businessRegistrationName: "抽查友善餐廳營業登記",
          businessRegistrationAddress: "台北市大安區抽查路1號",
        },
        hasBusinessRegistrationDoc: true,
        hasIndustryLicenseDoc: true,
      });
      paymentId = saved.id;
      steps.push(`選方案 → ${saved.status}／${saved.planName}／$${saved.amount}`);
      if (saved.status !== "QUOTED") problems.push(`選方案應為 QUOTED，實際 ${saved.status}`);
    } catch (error) {
      problems.push(`選方案失敗：${errMessage(error)}`);
    }
  }

  let admin: SessionActor | null = null;
  try {
    admin = await loginAs(env, "admin@example.test");
    steps.push("管理員登入");
  } catch (error) {
    problems.push(`管理員登入失敗：${errMessage(error)}`);
  }

  if (admin && paymentId) {
    try {
      const quoted = await payments.reviewPayment(admin, {
        paymentId,
        decision: "APPROVE_QUOTE",
        expectedStatus: "QUOTED",
        amount: 1,
        note: "抽查報價",
      });
      steps.push(`報價核准 → ${quoted.status}／$${quoted.amount}`);
      if (quoted.status !== "PENDING") problems.push(`報價後應為 PENDING，實際 ${quoted.status}`);
    } catch (error) {
      problems.push(`報價失敗：${errMessage(error)}`);
    }
  }

  if (applicant && paymentId) {
    try {
      const uploaded = await payments.uploadPaymentReceipt(applicant, storage, paymentId, {
        originalname: "receipt-smoke.pdf",
        mimetype: "application/pdf",
        size: 220,
        buffer: pdfBytes("receipt"),
      });
      steps.push(`上傳單據 → ${uploaded.status}`);
      if (uploaded.status !== "PAID_PENDING") problems.push(`上傳後應為 PAID_PENDING，實際 ${uploaded.status}`);
    } catch (error) {
      problems.push(`上傳單據失敗：${errMessage(error)}`);
    }
  }

  let reconciler = admin;
  try {
    reconciler = await loginAs(env, "accountant@example.test");
    steps.push("會計登入");
  } catch (error) {
    steps.push(`會計登入略過（改用管理員）：${errMessage(error)}`);
  }

  if (reconciler && paymentId) {
    try {
      const paid = await payments.confirmReconciliation(reconciler, { paymentId, note: "抽查核帳" });
      steps.push(`核帳 → ${paid.status}／承辦=${paid.assignedOfficerName ?? "無"}`);
      if (paid.status !== "PAID") problems.push(`核帳後應為 PAID，實際 ${paid.status}`);
      if (!paid.assignedOfficerId) problems.push("核帳後未分派承辦");
    } catch (error) {
      problems.push(`核帳失敗：${errMessage(error)}`);
    }
  }

  let preparedId = "";
  if (admin && paymentId && applicant?.organizationId) {
    try {
      const templates = await contracts.listTemplates(admin);
      const template = templates[0];
      if (!template) throw new Error("沒有合約範本");
      const prepared = await contracts.issueContract(admin, {
        organizationId: applicant.organizationId,
        templateId: template.id,
        paymentId,
        siteName: "抽查廚房場域",
        feeAmount: "1",
        checkHalalKitchen: true,
        partyBName: "抽查友善餐廳",
        partyBAddress: "台北市大安區抽查路1號",
        partyBOwner: "王抽查",
        partyBTaxId: taxId,
      });
      preparedId = prepared.id;
      steps.push(`確認合約 → ${prepared.status}`);
      if (prepared.status !== "PREPARED") problems.push(`確認合約應為 PREPARED，實際 ${prepared.status}`);
      const mine = await contracts.listMyContracts(applicant);
      if (mine.some((item) => item.id === prepared.id)) problems.push("業者不應看到 PREPARED 合約");
      else steps.push("業者列表正確排除 PREPARED");
    } catch (error) {
      problems.push(`確認合約失敗：${errMessage(error)}`);
    }
  }

  if (applicant) {
    try {
      const modules = await prisma.basicTrainingModule.findMany({ orderBy: { sortOrder: "asc" } });
      for (const mod of modules) {
        await prisma.basicTrainingProgress.upsert({
          where: { userId_moduleId: { userId: applicant.id, moduleId: mod.id } },
          create: {
            userId: applicant.id,
            moduleId: mod.id,
            watchedSeconds: 9999,
            videoDurationSeconds: 60,
            completedAt: new Date(),
          },
          update: { watchedSeconds: 9999, videoDurationSeconds: 60, completedAt: new Date() },
        });
      }
      await prisma.userBasicTraining.upsert({
        where: { userId: applicant.id },
        create: { userId: applicant.id, passedAt: new Date() },
        update: { passedAt: new Date() },
      });
      steps.push("基礎課進度標記通過（抽查用）");
    } catch (error) {
      problems.push(`基礎課標記失敗：${errMessage(error)}`);
    }
  }

  if (applicant) {
    try {
      const cat = await prisma.applicationCategory.findFirst({
        where: { code: { in: ["CAT_01K", "CAT_01F", "CAT_01"] }, isActive: true },
        orderBy: { displayOrder: "asc" },
      });
      if (!cat) throw new Error("找不到廚房／餐廳申請類別");
      const staff: CategoryStaffProfile = {
        companyScale: "小型（未滿 20 人）",
        supervisorName: "王監督",
        supervisorTitle: "驗證監督主管",
        supervisorPhone: "0911111111",
        supervisorEmail: "sup@example.test",
        liaisonName: "李窗口",
        liaisonTitle: "驗證業務窗口",
        liaisonPhone: "0922222222",
        liaisonEmail: "win@example.test",
        managerName: "陳主管",
        managerTitle: "餐廳主管",
        managerPhone: "0933333333",
        managerEmail: "mgr@example.test",
        chefName: "林廚師",
        chefTitle: "主廚",
        chefPhone: "0944444444",
        chefEmail: "chef@example.test",
        roomManagerName: "",
        roomManagerTitle: "",
        roomManagerPhone: "",
        roomManagerEmail: "",
      };
      const draft = await applications.createDraft(applicant, cat.id, staff);
      steps.push(`建立申請草稿 → ${draft.applicationNo}／siteName=${draft.siteName ?? ""}`);
      if (draft.siteName !== "抽查廚房場域") {
        problems.push(`草稿 siteName 應帶場域名稱，實際「${draft.siteName ?? ""}」`);
      }
      const linked = await prisma.contractRecord.findFirst({ where: { applicationId: draft.id, status: "PREPARED" } });
      if (!linked) problems.push("草稿未綁到 PREPARED 合約");
      else steps.push(`草稿已綁 PREPARED（${linked.contractNo}）`);
    } catch (error) {
      problems.push(`建立申請失敗：${errMessage(error)}`);
    }
  }

  const body = [
    "# 清空後抽查",
    "",
    `時間：${new Date().toISOString()}`,
    `帳號：${email}`,
    `統編：${taxId}`,
    `planId：${planId || "—"}`,
    `paymentId：${paymentId || "—"}`,
    `preparedId：${preparedId || "—"}`,
    "",
    "## 步驟",
    ...steps.map((item) => `- ${item}`),
    "",
    "## 問題",
    ...(problems.length ? problems.map((item) => `- ${item}`) : ["- （無）"]),
    "",
  ].join("\n");
  await mkdir(path.dirname(REPORT), { recursive: true });
  await writeFile(REPORT, body, "utf8");
  console.log(body);
  if (problems.length) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
