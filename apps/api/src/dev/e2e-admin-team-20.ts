/**
 * 管理員隊：對 team20-01～20 做真實核帳／發約／審查／發證（與業者隊並行）。
 *
 * 執行：
 *   MAIL_DRIVER=console pnpm --filter @mf/api exec tsx src/dev/e2e-admin-team-20.ts
 *
 * 環境：
 *   ADMIN_E2E_TIMEOUT_MS  最長輪詢時間，預設 45 分鐘
 *   ADMIN_E2E_POLL_MS     輪詢間隔，預設 8 秒
 *   ADMIN_E2E_ONCE=1      只跑一輪不輪詢
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  CONTRACT_TEMPLATE_CODE,
  CONTRACT_TEMPLATE_CODE_PRODUCT,
  CONTRACT_TEMPLATE_CODE_TRAVEL,
  attachmentIsRequired,
  matchCertificateTemplates,
  paymentApplicantSnapshotSchema,
  productCountFromChecks,
  productStandardQuoteAmount,
  productVerificationIssues,
  reviewTargets,
  certificateDefaultUntil,
  contractFillSnapshotSchema,
  plannedExpiresOnFromFill,
  plannedStartsOnFromFill,
  taipeiDateString,
  type FieldReview,
} from "@mf/contracts";
import { ApplicationAction, ApplicationStatus, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { getEnv, repoRoot } from "../config/env";
import type { SessionActor } from "../middleware/auth";
import * as applications from "../modules/applications/service";
import * as payments from "../modules/payments/service";
import * as contracts from "../modules/platform/contracts";
import * as content from "../modules/platform/content";
import * as admin from "../modules/admin/service";
import * as basic from "../modules/training/basic";
import * as training from "../modules/training/service";

const STATUS_PATH = path.resolve(repoRoot(), "tmp/e2e-two-teams-status.json");
const REPORT_PATH = path.resolve(repoRoot(), "tmp/e2e-admin-report.md");
const TEAM_RE = /^team20-(\d{2})@example\.test$/i;
const SIG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const CERT_FALLBACK: Record<string, string> = {
  CAT_01: "MFR_MEAL",
  CAT_02: "HALAL_PRODUCT",
  CAT_03: "MFA_WITH_BREAKFAST",
  CAT_04: "MFS_STORE",
  CAT_05: "MFTA_TRAVEL",
  CAT_06: "MFE_ENVIRONMENT",
  CAT_07: "MFEA_EXPERIENCE",
};

type Finding = {
  severity: "high" | "medium" | "low";
  area: "合約" | "證書" | "訓練" | "申請" | "核帳" | "其他";
  email?: string;
  title: string;
  detail: string;
  repro?: string;
};

type AccountNote = {
  email: string;
  categoryCode?: string;
  steps: string[];
  paymentId?: string;
  contractId?: string;
  applicationId?: string;
  applicationNo?: string;
  certificateNo?: string;
  errors: string[];
};

type StatusFile = {
  startedAt?: string;
  wipe?: unknown;
  password?: string;
  accounts?: Array<Record<string, unknown>>;
  adminNotes?: unknown[];
  findings?: unknown[];
  adminUpdatedAt?: string;
  adminProgress?: Record<string, unknown>;
};

type Runtime = {
  admin: SessionActor;
  officer: SessionActor;
  serviceTplId: string;
  productTplId: string | null;
  travelTplId: string | null;
  findings: Finding[];
  notes: Map<string, AccountNote>;
  supplementBudget: { remaining: number; usedEmails: Set<string> };
  processedQuotes: Set<string>;
  processedReconcile: Set<string>;
  startedContracts: Set<string>;
  reviewedApps: Set<string>;
  certifiedApps: Set<string>;
};

function actorOf(user: { id: string; email: string; displayName: string; role: UserRole; organizationId: string | null }): SessionActor {
  return { id: user.id, email: user.email, displayName: user.displayName, role: user.role, organizationId: user.organizationId, isActive: true };
}

function noteOf(rt: Runtime, email: string): AccountNote {
  let note = rt.notes.get(email);
  if (!note) {
    note = { email, steps: [], errors: [] };
    rt.notes.set(email, note);
  }
  return note;
}

function pushStep(rt: Runtime, email: string, step: string) {
  const note = noteOf(rt, email);
  if (!note.steps.includes(step)) note.steps.push(step);
  console.info(`[admin] ${email} · ${step}`);
}

function addFinding(rt: Runtime, finding: Finding) {
  const key = `${finding.area}|${finding.title}|${finding.email ?? ""}`;
  if (rt.findings.some((item) => `${item.area}|${item.title}|${item.email ?? ""}` === key)) return;
  rt.findings.push(finding);
  console.warn(`[finding:${finding.severity}] ${finding.area} · ${finding.title}${finding.email ? ` · ${finding.email}` : ""}`);
}

function errMsg(error: unknown) {
  if (error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return String(error);
}

function checksFrom(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

function quoteAmountFor(categoryCode: string | null | undefined, planAmount: number, checks: Record<string, boolean>) {
  if (categoryCode === "CAT_02") {
    const count = productCountFromChecks(checks);
    if (count < 1) return { ok: false as const, amount: 0, reason: "CAT_02 未勾選驗證項數 1～7，不可核定報價" };
    const expected = productStandardQuoteAmount(count) ?? 0;
    // 舊分項方案可能已帶金額；仍以項數為準，差太多記 finding 但仍用項數報價
    return { ok: true as const, amount: expected, planAmount, count };
  }
  if (planAmount <= 0) return { ok: false as const, amount: 0, reason: `${categoryCode ?? "?"} 方案金額為 0，需人工確認，不可略過` };
  return { ok: true as const, amount: planAmount, planAmount, count: 0 };
}

function emptyContractChecks() {
  return {
    checkHalalKitchen: false,
    checkHalalRestaurant: false,
    checkMuslimFriendlyRestaurant: false,
    checkMealBreakfast: false,
    checkMealLunch: false,
    checkMealDinner: false,
    checkMealDrink: false,
    checkMealSnack: false,
    checkFullHalalKitchen: false,
    checkPartialKitchen: false,
    checkRestaurantRestroom: false,
    lodgingWithBreakfast: false,
    lodgingWithoutBreakfast: false,
    itemBreakfast: false,
    itemGuestRoom: false,
    productFood: false,
    productNonFood: false,
    productCount1: false,
    productCount2: false,
    productCount3: false,
    productCount4: false,
    productCount5: false,
    productCount6: false,
    productCount7: false,
    checkExperience: false,
    checkExperienceWithFood: false,
    checkExperienceWithoutFood: false,
    checkEnvironment: false,
    checkShop: false,
  };
}

function contractPayloadFromChecks(checks: Record<string, boolean>) {
  const base = emptyContractChecks();
  for (const key of Object.keys(base) as Array<keyof typeof base>) {
    if (checks[key] === true) base[key] = true;
  }
  return base;
}

function productNamesFor(orgName: string, count: number) {
  const names: Record<string, string> = {};
  for (let i = 1; i <= Math.max(count, 0); i += 1) {
    names[`productNameZh${i}`] = `${orgName}產品${i}`;
    names[`productNameEn${i}`] = `${orgName} Product ${i}`.replace(/[^\w\s-]/g, "").slice(0, 80) || `Product ${i}`;
  }
  return names;
}

function inspectApplicationIssues(app: Awaited<ReturnType<typeof applications.getApplication>>) {
  const issues: Array<{ key: string; reason: string }> = [];
  const form = (app.formData ?? {}) as Record<string, unknown>;
  const definition = app.definition;
  const attached = new Set((app.attachments ?? []).map((row: { requirementKey: string }) => row.requirementKey));

  if (!String(app.siteName ?? "").trim()) issues.push({ key: "siteName", reason: "場域／單位名稱空白" });
  if (definition.fields.some((field) => field.key === "certificateNameEn") && !String(form.certificateNameEn ?? "").trim()) {
    issues.push({ key: "certificateNameEn", reason: "英文名稱未填" });
  }
  if (app.categoryCode === "CAT_02") {
    const count = productCountFromChecks(checksFrom(form));
    for (let i = 1; i <= Math.max(count, 1); i += 1) {
      if (!String(form[`productNameZh${i}`] ?? "").trim()) issues.push({ key: `productNameZh${i}`, reason: `產品${i}中文品名空白` });
      if (!String(form[`productNameEn${i}`] ?? "").trim()) issues.push({ key: `productNameEn${i}`, reason: `產品${i}英文品名空白` });
    }
  }
  if (form.hasMeat === true || form.usesMeat === true || form.meatUsed === true) {
    if (!attached.has("meat_certificate") && definition.attachmentRequirements.some((item) => item.key === "meat_certificate")) {
      issues.push({ key: "attachment:meat_certificate", reason: "勾選使用肉品但未附肉品證明" });
    }
  }
  for (const req of definition.attachmentRequirements) {
    if (req.group === "checklist") continue;
    if (!attachmentIsRequired(req, form)) continue;
    if (!attached.has(req.key) && issues.length < 3) {
      issues.push({ key: `attachment:${req.key}`, reason: `缺少必要附件「${req.label}」` });
    }
  }
  // 若沒有硬傷，仍可挑一項「認真審」的弱點（英文地址）
  if (issues.length === 0 && definition.fields.some((field) => field.key === "certificateAddressEn") && !String(form.certificateAddressEn ?? "").trim()) {
    issues.push({ key: "certificateAddressEn", reason: "英文地址未填，證書英文欄會空白" });
  }
  return issues;
}

async function readStatus(): Promise<StatusFile> {
  try {
    const raw = await readFile(STATUS_PATH, "utf8");
    return JSON.parse(raw) as StatusFile;
  } catch {
    return { accounts: [], adminNotes: [], findings: [] };
  }
}

async function writeStatus(rt: Runtime, extra?: Partial<StatusFile>) {
  await mkdir(path.dirname(STATUS_PATH), { recursive: true });
  const current = await readStatus();
  const adminNotes = [...rt.notes.values()].map((note) => ({
    email: note.email,
    categoryCode: note.categoryCode,
    steps: note.steps,
    paymentId: note.paymentId,
    contractId: note.contractId,
    applicationId: note.applicationId,
    applicationNo: note.applicationNo,
    certificateNo: note.certificateNo,
    errors: note.errors,
  }));
  const mergedFindings: Finding[] = [];
  const seen = new Set<string>();
  for (const item of [...((current.findings as Finding[]) ?? []), ...rt.findings]) {
    if (!item || typeof item !== "object" || !("title" in item)) continue;
    const key = `${(item as Finding).area ?? ""}|${(item as Finding).title}|${(item as Finding).email ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    mergedFindings.push(item as Finding);
  }
  const payload: StatusFile = {
    ...current,
    ...extra,
    adminNotes,
    findings: mergedFindings,
    adminUpdatedAt: new Date().toISOString(),
    adminProgress: {
      quotes: rt.processedQuotes.size,
      reconciles: rt.processedReconcile.size,
      contracts: rt.startedContracts.size,
      reviewed: rt.reviewedApps.size,
      certified: rt.certifiedApps.size,
      findings: rt.findings.length,
      supplementsLeft: rt.supplementBudget.remaining,
    },
  };
  await writeFile(STATUS_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

async function writeReport(rt: Runtime) {
  await mkdir(path.dirname(REPORT_PATH), { recursive: true });
  const byArea = (area: Finding["area"]) => rt.findings.filter((item) => item.area === area);
  const lines: string[] = [];
  lines.push(`# 管理員隊 E2E 報告（team20）`);
  lines.push("");
  lines.push(`更新時間：${new Date().toISOString()}`);
  lines.push("");
  lines.push(`## 總結`);
  lines.push("");
  lines.push(`- 已處理報價：${rt.processedQuotes.size}`);
  lines.push(`- 已核帳／發約：${rt.processedReconcile.size}／${rt.startedContracts.size}`);
  lines.push(`- 已審查案件：${rt.reviewedApps.size}`);
  lines.push(`- 已發證：${rt.certifiedApps.size}`);
  lines.push(`- 初審補件預算剩餘：${rt.supplementBudget.remaining}`);
  lines.push(`- findings：${rt.findings.length}`);
  lines.push("");
  lines.push(`### 依環節`);
  for (const area of ["合約", "證書", "訓練", "申請", "核帳", "其他"] as const) {
    const rows = byArea(area);
    lines.push(`- **${area}**：${rows.length ? rows.map((r) => `[${r.severity}] ${r.title}`).join("；") : "本次未發現（或尚未測到）"}`);
  }
  lines.push("");
  lines.push(`## Findings（嚴重度與重現）`);
  lines.push("");
  if (rt.findings.length === 0) {
    lines.push("尚無 findings（可能業者尚未進件或流程未跑完）。");
  } else {
    for (const [index, finding] of rt.findings.entries()) {
      lines.push(`### ${index + 1}. [${finding.severity}] ${finding.area} — ${finding.title}`);
      if (finding.email) lines.push(`- 帳號：\`${finding.email}\``);
      lines.push(`- 說明：${finding.detail}`);
      if (finding.repro) lines.push(`- 重現：${finding.repro}`);
      lines.push("");
    }
  }
  lines.push(`## 各帳進度`);
  lines.push("");
  const notes = [...rt.notes.values()].sort((a, b) => a.email.localeCompare(b.email));
  for (const note of notes) {
    lines.push(`### ${note.email}`);
    lines.push(`- 類別：${note.categoryCode ?? "—"}`);
    lines.push(`- 步驟：${note.steps.join(" → ") || "—"}`);
    lines.push(`- 付款／合約／案件／證書：${note.paymentId ?? "—"}／${note.contractId ?? "—"}／${note.applicationNo ?? note.applicationId ?? "—"}／${note.certificateNo ?? "—"}`);
    if (note.errors.length) lines.push(`- 錯誤：${note.errors.join("；")}`);
    lines.push("");
  }
  await writeFile(REPORT_PATH, `${lines.join("\n")}\n`, "utf8");
}

async function initRuntime(): Promise<Runtime> {
  getEnv();
  await content.ensureContent();
  const adminUser = await prisma.user.findUnique({ where: { email: "admin@example.test" } });
  const officer = await prisma.user.findUnique({ where: { email: "officer.lin@example.test" } });
  if (!adminUser || !officer) throw new Error("找不到 admin@example.test 或 officer.lin@example.test");
  const serviceTpl = await prisma.contractTemplate.findFirst({ where: { code: CONTRACT_TEMPLATE_CODE }, orderBy: { revision: "desc" } });
  const productTpl = await prisma.contractTemplate.findFirst({ where: { code: CONTRACT_TEMPLATE_CODE_PRODUCT }, orderBy: { revision: "desc" } });
  const travelTpl = await prisma.contractTemplate.findFirst({ where: { code: CONTRACT_TEMPLATE_CODE_TRAVEL }, orderBy: { revision: "desc" } });
  if (!serviceTpl) throw new Error("缺少場域合約範本 HALAL_SERVICE_V1");
  const rt: Runtime = {
    admin: actorOf(adminUser),
    officer: actorOf(officer),
    serviceTplId: serviceTpl.id,
    productTplId: productTpl?.id ?? null,
    travelTplId: travelTpl?.id ?? null,
    findings: [],
    notes: new Map(),
    supplementBudget: { remaining: 5, usedEmails: new Set() },
    processedQuotes: new Set(),
    processedReconcile: new Set(),
    startedContracts: new Set(),
    reviewedApps: new Set(),
    certifiedApps: new Set(),
  };
  if (!productTpl) {
    addFinding(rt, {
      severity: "high",
      area: "合約",
      title: "資料庫缺少 HALAL_PRODUCT_CONTRACT_V1",
      detail: "ensureContent 後仍找不到產品合約範本，CAT_02 發約會被迫選錯範本或失敗。",
      repro: "wipe 後查 contract_templates；發 CAT_02 核帳並發約時選產品範本",
    });
  }
  return rt;
}

async function teamUsers() {
  const users = await prisma.user.findMany({
    where: { email: { startsWith: "team20-" }, role: UserRole.APPLICANT },
    include: { organization: true },
    orderBy: { email: "asc" },
  });
  return users.filter((user) => TEAM_RE.test(user.email));
}

async function processQuotes(rt: Runtime) {
  const board = await payments.paymentDesk(rt.admin);
  for (const row of board.awaitingQuote) {
    if (rt.processedQuotes.has(row.id)) continue;
    const orgUsers = await prisma.user.findMany({ where: { organizationId: row.organizationId, role: UserRole.APPLICANT } });
    const email = orgUsers.find((user) => TEAM_RE.test(user.email))?.email;
    if (!email) continue;
    const full = await prisma.paymentRecord.findUnique({ where: { id: row.id }, include: { plan: true } });
    if (!full || full.status !== "QUOTED") continue;
    const snap = paymentApplicantSnapshotSchema.safeParse(full.applicantSnapshot);
    const checks = snap.success ? checksFrom(snap.data.verificationChecks) : {};
    const categoryCode = snap.success ? snap.data.categoryCode : full.plan.categoryCode;
    noteOf(rt, email).categoryCode = categoryCode ?? undefined;
    noteOf(rt, email).paymentId = full.id;

    if (categoryCode === "CAT_02") {
      const productIssues = productVerificationIssues(checks, full.planName);
      if (productIssues.length) {
        addFinding(rt, {
          severity: "medium",
          area: "核帳",
          email,
          title: "CAT_02 報價快照缺食品類型或項數",
          detail: productIssues.map((item) => item.message).join("；"),
          repro: "業者選 Halal 產品方案時未勾 productFood/NonFood 或 productCount1～7",
        });
        try {
          await payments.reviewPayment(rt.admin, {
            paymentId: full.id,
            expectedStatus: "QUOTED",
            decision: "REJECT_QUOTE",
            note: productIssues.map((item) => item.message).join("；").slice(0, 200),
          });
          pushStep(rt, email, "報價駁回（CAT_02 勾選不全）");
          rt.processedQuotes.add(full.id);
        } catch (error) {
          noteOf(rt, email).errors.push(`駁回報價失敗：${errMsg(error)}`);
        }
        continue;
      }
    }

    const quoted = quoteAmountFor(categoryCode, full.amount, checks);
    if (!quoted.ok) {
      addFinding(rt, {
        severity: "high",
        area: "核帳",
        email,
        title: "無法核定報價（金額／項數不合理）",
        detail: quoted.reason,
        repro: `付款 ${full.id} 狀態 QUOTED，planAmount=${full.amount}`,
      });
      noteOf(rt, email).errors.push(quoted.reason);
      continue;
    }
    if (categoryCode === "CAT_02" && full.amount === 0) {
      // 這是預期：單一產品方案金額 0，由管理員依項數報價；不可略過
      pushStep(rt, email, `CAT_02 依 ${quoted.count} 項報價 NT$${quoted.amount}`);
    } else if (categoryCode === "CAT_02" && full.amount > 0 && full.amount !== quoted.amount) {
      addFinding(rt, {
        severity: "low",
        area: "核帳",
        email,
        title: "CAT_02 方案表列金額與項數報價不一致",
        detail: `plan/list amount=${full.amount}，依項數標準報價 ${quoted.amount}；已採用項數報價`,
      });
    }

    try {
      await payments.reviewPayment(rt.admin, {
        paymentId: full.id,
        expectedStatus: "QUOTED",
        decision: "APPROVE_QUOTE",
        amount: quoted.amount,
        note: categoryCode === "CAT_02" ? `依 ${quoted.count} 項核定` : "核定報價",
      });
      if (quoted.amount === 0) {
        addFinding(rt, {
          severity: "high",
          area: "核帳",
          email,
          title: "報價核定成 0 元（免費開通）",
          detail: "流程允許 amount=0 直接 PAID；本案不應略過檢查。已記錄。",
          repro: "APPROVE_QUOTE amount=0",
        });
      }
      pushStep(rt, email, `核定報價 NT$${quoted.amount}`);
      rt.processedQuotes.add(full.id);
    } catch (error) {
      noteOf(rt, email).errors.push(`核定報價失敗：${errMsg(error)}`);
      addFinding(rt, {
        severity: "high",
        area: "核帳",
        email,
        title: "核定報價 API 失敗",
        detail: errMsg(error),
      });
    }
  }
}

async function processIssueContracts(rt: Runtime) {
  const board = await payments.paymentDesk(rt.admin);
  for (const row of board.awaitingReconciliation) {
    if (rt.processedReconcile.has(row.id) || rt.startedContracts.has(row.id)) continue;
    const orgUsers = await prisma.user.findMany({ where: { organizationId: row.organizationId, role: UserRole.APPLICANT } });
    const email = orgUsers.find((user) => TEAM_RE.test(user.email))?.email;
    if (!email) continue;
    const full = await prisma.paymentRecord.findUnique({
      where: { id: row.id },
      include: { plan: true, organization: true },
    });
    if (!full || full.status !== "PAID_PENDING") continue;
    const snap = paymentApplicantSnapshotSchema.safeParse(full.applicantSnapshot);
    const checks = snap.success ? checksFrom(snap.data.verificationChecks) : {};
    const categoryCode = snap.success ? snap.data.categoryCode : full.plan.categoryCode;
    noteOf(rt, email).categoryCode = categoryCode ?? undefined;
    noteOf(rt, email).paymentId = full.id;

    const org = full.organization;
    const siteName = org.organizationName?.trim();
    const feeAmount = String(full.amount);
    if (!siteName) {
      addFinding(rt, {
        severity: "high",
        area: "合約",
        email,
        title: "核帳發約時場域名空白",
        detail: "organizationName 空白，黃底 siteName 無法合理填寫，拒絕硬發。",
      });
      continue;
    }
    if (!feeAmount || feeAmount === "0") {
      addFinding(rt, {
        severity: "high",
        area: "合約",
        email,
        title: "費用總金額為 0，拒絕硬發合約",
        detail: `payment.amount=${full.amount}`,
        repro: "PAID_PENDING 核帳並發約",
      });
      continue;
    }

    let templateId = rt.serviceTplId;
    let templateCode = CONTRACT_TEMPLATE_CODE;
    if (categoryCode === "CAT_02") {
      if (!rt.productTplId) {
        await content.ensureContent();
        const again = await prisma.contractTemplate.findFirst({ where: { code: CONTRACT_TEMPLATE_CODE_PRODUCT }, orderBy: { revision: "desc" } });
        rt.productTplId = again?.id ?? null;
      }
      if (!rt.productTplId) {
        addFinding(rt, {
          severity: "high",
          area: "合約",
          email,
          title: "CAT_02 缺少產品合約範本，拒絕改用場域約硬發",
          detail: "應使用 HALAL_PRODUCT_CONTRACT_V1",
          repro: "核帳並發約選範本",
        });
        continue;
      }
      templateId = rt.productTplId;
      templateCode = CONTRACT_TEMPLATE_CODE_PRODUCT;
      const productIssues = productVerificationIssues(checks, full.planName);
      if (productIssues.length) {
        addFinding(rt, {
          severity: "high",
          area: "合約",
          email,
          title: "CAT_02 合約勾選不合理，拒絕發約",
          detail: productIssues.map((item) => item.message).join("；"),
        });
        continue;
      }
    } else if (categoryCode === "CAT_05") {
      if (!rt.travelTplId) {
        await content.ensureContent();
        const again = await prisma.contractTemplate.findFirst({ where: { code: CONTRACT_TEMPLATE_CODE_TRAVEL }, orderBy: { revision: "desc" } });
        rt.travelTplId = again?.id ?? null;
      }
      if (!rt.travelTplId) {
        addFinding(rt, {
          severity: "high",
          area: "合約",
          email,
          title: "CAT_05 缺少旅行社合約範本，拒絕改用場域約硬發",
          detail: "應使用 HALAL_TRAVEL_CONTRACT_V1",
        });
        continue;
      }
      templateId = rt.travelTplId;
      templateCode = CONTRACT_TEMPLATE_CODE_TRAVEL;
    } else if (!Object.values(checks).some(Boolean)) {
      addFinding(rt, {
        severity: "medium",
        area: "合約",
        email,
        title: "發約時 verificationChecks 全空",
        detail: "付款快照沒有勾選，合約黃底勾選可能全空。仍嘗試依類別最小勾選補上以便流程繼續，並記 finding。",
      });
      // 最小合理勾選，避免硬發全空白
      if (categoryCode === "CAT_01") checks.checkMuslimFriendlyRestaurant = true;
      if (categoryCode === "CAT_03") {
        checks.lodgingWithBreakfast = true;
        checks.itemBreakfast = true;
      }
      if (categoryCode === "CAT_04") checks.checkShop = true;
      if (categoryCode === "CAT_05") checks.checkExperience = true;
      if (categoryCode === "CAT_06") checks.checkEnvironment = true;
      if (categoryCode === "CAT_07") {
        checks.checkExperience = true;
        checks.checkExperienceWithFood = true;
      }
    }

    const count = categoryCode === "CAT_02" ? productCountFromChecks(checks) : 0;
    const productNames = categoryCode === "CAT_02" ? productNamesFor(siteName, count) : {};
    if (categoryCode === "CAT_02" && count >= 1) {
      // 發約階段申請單尚未建立，品名只能管理員暫填；檢查系統是否能帶進合約正文
      pushStep(rt, email, `CAT_02 發約暫填 ${count} 項品名`);
    }

    try {
      const issued = await contracts.issueContract(rt.admin, {
        organizationId: org.id,
        templateId,
        paymentId: full.id,
        reconcileNote: `team20 核帳 ${email}`,
        applicationId: null,
        siteName,
        feeAmount,
        ...contractPayloadFromChecks(checks),
        ...productNames,
        partyBName: org.organizationName,
        partyBAddress: org.address ?? "",
        partyBOwner: org.contactName ?? "",
        partyBTaxId: org.taxId ?? "",
      });
      rt.processedReconcile.add(full.id);
      rt.startedContracts.add(full.id);
      noteOf(rt, email).contractId = issued.id;
      pushStep(rt, email, `核帳並發約 ${issued.contractNo}（${templateCode}）`);

      const detail = await contracts.getContract(rt.admin, issued.id);
      const body = detail.body ?? "";
      const fill = detail.fill;
      if (!fill?.siteName?.trim()) {
        addFinding(rt, {
          severity: "high",
          area: "合約",
          email,
          title: "發出後 fill.siteName 空白",
          detail: "黃底場域名未進快照",
        });
      }
      if (!String(fill?.feeAmount ?? "").trim() || fill?.feeAmount === "0") {
        addFinding(rt, {
          severity: "high",
          area: "合約",
          email,
          title: "發出後費用欄空白或為 0",
          detail: `feeAmount=${fill?.feeAmount ?? ""}`,
        });
      }
      if (!body.includes(siteName) && !body.includes(feeAmount)) {
        addFinding(rt, {
          severity: "high",
          area: "合約",
          email,
          title: "合約正文未帶入場域名／費用",
          detail: "render 後 body 找不到 siteName 或 feeAmount",
        });
      }
      if (categoryCode === "CAT_02") {
        const tpl = await prisma.contractTemplate.findUnique({ where: { id: templateId } });
        if (tpl?.code !== CONTRACT_TEMPLATE_CODE_PRODUCT) {
          addFinding(rt, {
            severity: "high",
            area: "合約",
            email,
            title: "CAT_02 合約範本選錯",
            detail: `實際 code=${tpl?.code}`,
          });
        }
        for (let i = 1; i <= count; i += 1) {
          const zh = productNames[`productNameZh${i}`];
          if (zh && !body.includes(zh)) {
            addFinding(rt, {
              severity: "high",
              area: "合約",
              email,
              title: "產品品名未進合約正文",
              detail: `productNameZh${i}=${zh} 不在 bodySnapshot`,
              repro: "CAT_02 核帳發約後檢查合約預覽／PDF 品項表",
            });
          }
        }
        if (body.includes("data-contract-field=\"productNameZh1\"")) {
          addFinding(rt, {
            severity: "high",
            area: "合約",
            email,
            title: "合約仍殘留未替換的黃底品名欄位",
            detail: "body 含 data-contract-field=productNameZh1",
          });
        }
      }
    } catch (error) {
      noteOf(rt, email).errors.push(`發約失敗：${errMsg(error)}`);
      addFinding(rt, {
        severity: "high",
        area: "合約",
        email,
        title: "核帳並發約失敗",
        detail: errMsg(error),
        repro: "issueContract + paymentId（PAID_PENDING→PAID 耦合）",
      });
      // 探測：單獨核帳是否可行（付款與發約耦合）
      try {
        await payments.confirmReconciliation(rt.admin, { paymentId: full.id, note: "e2e 探測單獨核帳" });
        addFinding(rt, {
          severity: "medium",
          area: "核帳",
          email,
          title: "發約失敗後仍可單獨核帳",
          detail: "issueContract 失敗但 confirmReconciliation 成功；需確認業者是否卡在已核帳無合約。",
        });
        rt.processedReconcile.add(full.id);
        pushStep(rt, email, "單獨核帳（發約失敗後探測）");
      } catch (reconcileError) {
        addFinding(rt, {
          severity: "medium",
          area: "核帳",
          email,
          title: "發約失敗且單獨核帳也失敗",
          detail: `issue=${errMsg(error)}；reconcile=${errMsg(reconcileError)}`,
        });
      }
    }
  }
}

async function confirmSignedContracts(rt: Runtime) {
  const rows = await prisma.contractRecord.findMany({
    where: {
      organization: { users: { some: { email: { startsWith: "team20-" } } } },
    },
    include: { organization: { include: { users: true } } },
    orderBy: { updatedAt: "desc" },
  });
  for (const row of rows) {
    const email = row.organization.users.find((user) => TEAM_RE.test(user.email))?.email;
    if (!email) continue;
    noteOf(rt, email).contractId = row.id;
    if (row.status === "SIGNED") {
      pushStep(rt, email, `合約已簽署 ${row.contractNo}`);
    } else if (row.status === "PENDING_SEAL") {
      const officer = rt.officer ?? rt.admin;
      if (officer) {
        await contracts.confirmContractSeal(officer, row.id, row.version);
        pushStep(rt, email, `承辦已確認用印 ${row.contractNo}`);
      } else {
        pushStep(rt, email, `等待確認用印（${row.contractNo}）`);
      }
    } else if (row.status === "ISSUED") {
      pushStep(rt, email, `等待業者上傳簽約（${row.contractNo}）`);
    } else {
      pushStep(rt, email, `合約狀態 ${row.status}`);
    }
  }
}

async function checkBasicAndApps(rt: Runtime) {
  const users = await teamUsers();
  for (const user of users) {
    const email = user.email;
    const applicant = actorOf(user);
    try {
      const status = await basic.basicStatus(applicant);
      if (status.passed) pushStep(rt, email, "基礎課已通過");
      else pushStep(rt, email, "基礎課尚未通過");
    } catch (error) {
      noteOf(rt, email).errors.push(`查基礎課失敗：${errMsg(error)}`);
    }

    const apps = await prisma.application.findMany({
      where: { organizationId: user.organizationId! },
      orderBy: { updatedAt: "desc" },
      take: 3,
    });
    if (apps[0]) {
      noteOf(rt, email).applicationId = apps[0].id;
      noteOf(rt, email).applicationNo = apps[0].applicationNo;
      noteOf(rt, email).categoryCode = noteOf(rt, email).categoryCode;
      pushStep(rt, email, `案件 ${apps[0].applicationNo}＝${apps[0].status}`);
    }
  }
}

async function requestInitialSupplement(
  rt: Runtime,
  email: string,
  app: Awaited<ReturnType<typeof applications.getApplication>>,
  issues: Array<{ key: string; reason: string }>,
) {
  const targets = reviewTargets(app.definition);
  const allowed = new Set(targets.map((item) => item.key));
  const picked = issues.filter((item) => allowed.has(item.key)).slice(0, 3);
  if (picked.length === 0) {
    const fallback = targets.find((item) => item.key.startsWith("attachment:")) ?? targets[0];
    if (!fallback) return false;
    picked.push({ key: fallback.key, reason: "請補齊送件資料（示範真實補件理由）" });
  }
  const fieldReviews: FieldReview[] = targets.map((target) => {
    const hit = picked.find((item) => item.key === target.key);
    return {
      key: target.key,
      needsSupplement: Boolean(hit),
      publicComment: hit?.reason ?? "",
      internalNote: hit ? "e2e 初審補件" : "",
    };
  });
  try {
    await applications.reviewApplication(getEnv(), rt.officer, app.id, {
      action: ApplicationAction.REQUEST_SUPPLEMENT,
      expectedVersion: app.version,
      requestId: randomUUID(),
      fieldReviews,
      publicComment: picked.map((item) => item.reason).join("；"),
    });
    pushStep(rt, email, `初審要求補件：${picked.map((item) => item.reason).join("／")}`);
    rt.supplementBudget.remaining -= 1;
    rt.supplementBudget.usedEmails.add(email);
    return true;
  } catch (error) {
    const message = errMsg(error);
    noteOf(rt, email).errors.push(`初審補件失敗：${message}`);
    addFinding(rt, {
      severity: "high",
      area: "申請",
      email,
      title: "初審 REQUEST_SUPPLEMENT 失敗",
      detail: message,
      repro: "案件審查於 INITIAL_REVIEW 勾選欄位補件並送出；若錯誤為「請先把沒通過的附件標出來」代表初審補件被複審 siteChecks 邏輯誤擋",
    });
    return false;
  }
}

async function passSecondWithSiteChecks(rt: Runtime, email: string, appId: string) {
  let current = await applications.getApplication(rt.officer, appId);
  if (current.status !== ApplicationStatus.SECOND_REVIEW) return current;
  const checkable = current.definition.attachmentRequirements.filter((item) => item.group !== "checklist");
  for (const req of checkable) {
    current = await applications.getApplication(rt.officer, appId);
    try {
      current = await applications.saveSiteCheck(rt.officer, appId, current.version, req.key, "pass", current.organizationName || "業者簽名", SIG);
    } catch (error) {
      noteOf(rt, email).errors.push(`現場複審標記 ${req.key} 失敗：${errMsg(error)}`);
      addFinding(rt, {
        severity: "high",
        area: "申請",
        email,
        title: "現場複審附件無法標通過",
        detail: `${req.key}: ${errMsg(error)}`,
      });
      return current;
    }
  }
  current = await applications.getApplication(rt.officer, appId);
  try {
    current = await applications.reviewApplication(getEnv(), rt.officer, appId, {
      action: ApplicationAction.PASS_SECOND,
      expectedVersion: current.version,
      requestId: randomUUID(),
      internalNote: `${email} 現場複審通過`,
    });
    pushStep(rt, email, "複審 PASS_SECOND");
  } catch (error) {
    noteOf(rt, email).errors.push(`PASS_SECOND 失敗：${errMsg(error)}`);
    addFinding(rt, {
      severity: "high",
      area: "申請",
      email,
      title: "PASS_SECOND 失敗",
      detail: errMsg(error),
    });
  }
  return current;
}

async function processApplications(rt: Runtime) {
  const users = await teamUsers();
  for (const user of users) {
    const email = user.email;
    const apps = await prisma.application.findMany({
      where: { organizationId: user.organizationId!, status: { not: ApplicationStatus.DRAFT } },
      orderBy: { updatedAt: "desc" },
      take: 1,
    });
    const appRow = apps[0];
    if (!appRow) continue;
    noteOf(rt, email).applicationId = appRow.id;
    noteOf(rt, email).applicationNo = appRow.applicationNo;

    let current = await applications.getApplication(rt.admin, appRow.id);
    noteOf(rt, email).categoryCode = current.categoryCode;

    // 派案
    if (current.status === ApplicationStatus.SUBMITTED && !current.assignedToId) {
      try {
        current = await applications.assignApplication(getEnv(), rt.admin, current.id, rt.officer.id, current.version, randomUUID());
        pushStep(rt, email, "派案給 officer.lin");
      } catch (error) {
        noteOf(rt, email).errors.push(`派案失敗：${errMsg(error)}`);
        continue;
      }
    }

    if (current.status === ApplicationStatus.SUBMITTED && current.assignedToId === rt.officer.id) {
      try {
        current = await applications.reviewApplication(getEnv(), rt.officer, current.id, {
          action: ApplicationAction.START_REVIEW,
          expectedVersion: current.version,
          requestId: randomUUID(),
          internalNote: `${email} 開始初審`,
        });
        pushStep(rt, email, "START_REVIEW");
      } catch (error) {
        noteOf(rt, email).errors.push(`開始初審失敗：${errMsg(error)}`);
        continue;
      }
    }

    if (current.status === ApplicationStatus.INITIAL_REVIEW) {
      const issues = inspectApplicationIssues(current);
      const wantSupplement =
        rt.supplementBudget.remaining > 0 &&
        !rt.supplementBudget.usedEmails.has(email) &&
        (issues.length > 0 || [...rt.notes.values()].filter((n) => n.steps.some((s) => s.includes("初審要求補件"))).length < 5);

      if (wantSupplement) {
        const used = await requestInitialSupplement(rt, email, current, issues.length ? issues : [{ key: "applicationDescription", reason: "申請說明請補充具體作業流程與清真管控方式" }]);
        if (used) {
          rt.reviewedApps.add(current.id);
          continue;
        }
        // 初審補件失敗則改走通過，並保留 finding
      }

      const siteDate = new Date(Date.now() + (2 + (Number(email.match(/(\d{2})@/)?.[1] ?? "1") % 5)) * 86400000)
        .toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
      try {
        current = await applications.reviewApplication(getEnv(), rt.officer, current.id, {
          action: ApplicationAction.PASS_INITIAL,
          expectedVersion: current.version,
          requestId: randomUUID(),
          internalNote: `${email} 初審通過`,
          siteReviewerId: rt.officer.id,
          siteReviewDate: siteDate,
          siteReviewSlot: Number(email.match(/(\d{2})@/)?.[1] ?? "1") % 2 === 0 ? "AFTERNOON" : "MORNING",
        });
        pushStep(rt, email, `初審通過，複審預約 ${siteDate}`);
        rt.reviewedApps.add(current.id);
      } catch (error) {
        noteOf(rt, email).errors.push(`PASS_INITIAL 失敗：${errMsg(error)}`);
        addFinding(rt, {
          severity: "high",
          area: "申請",
          email,
          title: "PASS_INITIAL 失敗",
          detail: errMsg(error),
        });
        continue;
      }
    }

    if (current.status === ApplicationStatus.NEED_SUPPLEMENT) {
      pushStep(rt, email, "等待業者補件後再審");
      continue;
    }

    if (current.status === ApplicationStatus.SUPPLEMENT_REVIEW) {
      try {
        current = await applications.reviewApplication(getEnv(), rt.admin, current.id, {
          action: ApplicationAction.ACCEPT_SUPPLEMENT,
          expectedVersion: current.version,
          requestId: randomUUID(),
          internalNote: "補件核可，回到原審查階段",
        });
        pushStep(rt, email, `補件核可 → ${current.status}`);
      } catch (error) {
        noteOf(rt, email).errors.push(`ACCEPT_SUPPLEMENT 失敗：${errMsg(error)}`);
        continue;
      }
    }

    // 補件後回到初審
    if (current.status === ApplicationStatus.INITIAL_REVIEW && rt.supplementBudget.usedEmails.has(email)) {
      // already handled above on next loop; fallthrough if still initial after resubmit
    }

    if (current.status === ApplicationStatus.SECOND_REVIEW) {
      current = await passSecondWithSiteChecks(rt, email, current.id);
    }

    if (current.status === ApplicationStatus.FINAL_REVIEW) {
      try {
        current = await applications.reviewApplication(getEnv(), rt.admin, current.id, {
          action: ApplicationAction.APPROVE,
          expectedVersion: current.version,
          requestId: randomUUID(),
          publicComment: `${current.organizationName} 核定通過（team20 e2e）。`,
        });
        pushStep(rt, email, "管理員 APPROVE");
      } catch (error) {
        noteOf(rt, email).errors.push(`APPROVE 失敗：${errMsg(error)}`);
        addFinding(rt, {
          severity: "high",
          area: "申請",
          email,
          title: "APPROVE 失敗",
          detail: errMsg(error),
        });
        continue;
      }
    }

    if (current.status === ApplicationStatus.APPROVED && !rt.certifiedApps.has(current.id)) {
      await issueCertificate(rt, email, current.id);
    }
  }
}

async function ensureIssuedPreparedContract(rt: Runtime, applicationId: string) {
  const prepared = await prisma.contractRecord.findFirst({
    where: { applicationId, status: "PREPARED" },
    orderBy: { createdAt: "desc" },
  });
  if (!prepared) return;
  const fill = contractFillSnapshotSchema.safeParse(prepared.fillSnapshot);
  const issuedOn = fill.success && fill.data.issuedOn ? fill.data.issuedOn : taipeiDateString();
  const startsOn = (fill.success ? plannedStartsOnFromFill(fill.data) : null) || issuedOn;
  const expiresOn = (fill.success ? plannedExpiresOnFromFill(fill.data) : null) || certificateDefaultUntil(startsOn, 12);
  await contracts.issuePreparedContract(rt.admin, prepared.id, {
    expectedVersion: prepared.version,
    issuedOn,
    startsOn,
    expiresOn,
  });
}

async function issueCertificate(rt: Runtime, email: string, applicationId: string) {
  const app = await applications.getApplication(rt.admin, applicationId);
  if (app.status !== ApplicationStatus.APPROVED) return;
  if (app.certificateNo) {
    noteOf(rt, email).certificateNo = app.certificateNo;
    rt.certifiedApps.add(applicationId);
    pushStep(rt, email, `已有證書 ${app.certificateNo}`);
    return;
  }
  await ensureIssuedPreparedContract(rt, applicationId);
  const signed = await prisma.contractRecord.findFirst({
    where: { applicationId, status: { in: ["SIGNED", "RENEWED"] } },
    select: { id: true },
  });
  if (!signed) {
    pushStep(rt, email, "等待合約確認簽約後再發證");
    return;
  }
  const form = (app.formData ?? {}) as Record<string, unknown>;
  const matched = matchCertificateTemplates({
    categoryCode: app.categoryCode,
    applyType: typeof form.applyType === "string" ? form.applyType : null,
    mealBreakfast: form.mealBreakfast === true,
    mealLunch: form.mealLunch === true,
    mealDinner: form.mealDinner === true,
    mealDrink: form.mealDrink === true,
    mealSnack: form.mealSnack === true,
  });
  const templateKey = matched[0]?.key ?? CERT_FALLBACK[app.categoryCode];
  if (!templateKey) {
    addFinding(rt, {
      severity: "high",
      area: "證書",
      email,
      title: "找不到對應證書 templateKey",
      detail: `category=${app.categoryCode}`,
    });
    return;
  }
  const serial = email.match(/team20-(\d{2})/i)?.[1] ?? "00";
  const certificateNo = `T20-${app.categoryCode}-${serial}`;
  const issuedOnDate = app.consecutiveValidity?.issuedOnDate ?? taipeiDateString();
  try {
    const saved = await admin.upsertCertification(rt.admin, applicationId, {
      certificateNo,
      issuedOnDate,
      templateKey,
    });
    noteOf(rt, email).certificateNo = saved.certificateNo;
    rt.certifiedApps.add(applicationId);
    pushStep(rt, email, `發證 ${saved.certificateNo}（${saved.templateKey ?? templateKey}）`);

    if (saved.templateKey && saved.templateKey !== templateKey) {
      addFinding(rt, {
        severity: "high",
        area: "證書",
        email,
        title: "證書 templateKey 與預期不符",
        detail: `預期 ${templateKey}，實際 ${saved.templateKey}`,
      });
    }
    if (app.categoryCode === "CAT_02" && saved.templateKey !== "HALAL_PRODUCT") {
      addFinding(rt, {
        severity: "high",
        area: "證書",
        email,
        title: "CAT_02 證書類別不符",
        detail: `templateKey=${saved.templateKey}`,
      });
    }
    if (!saved.certificateNo || !saved.validUntilDate) {
      addFinding(rt, {
        severity: "high",
        area: "證書",
        email,
        title: "證書號碼或效期空白",
        detail: JSON.stringify({ certificateNo: saved.certificateNo, validUntilDate: saved.validUntilDate }),
      });
    }
    // 抽查 body 是否含場域名
    const cert = await prisma.certification.findUnique({ where: { applicationId } });
    if (cert?.bodyHtml && app.siteName && !cert.bodyHtml.includes(app.siteName)) {
      addFinding(rt, {
        severity: "medium",
        area: "證書",
        email,
        title: "證書正文未含場域／單位名稱",
        detail: `siteName=${app.siteName}`,
      });
    }
  } catch (error) {
    noteOf(rt, email).errors.push(`發證失敗：${errMsg(error)}`);
    addFinding(rt, {
      severity: "high",
      area: "證書",
      email,
      title: "發證失敗",
      detail: errMsg(error),
    });
  }
}

async function spotCheckTraining(rt: Runtime) {
  const users = await teamUsers();
  if (users.length === 0) return;
  // 專班
  try {
    const requests = await basic.adminCompanyRequests(rt.admin);
    const teamOrgIds = new Set(users.map((user) => user.organizationId));
    for (const row of requests.filter((item) => teamOrgIds.has(item.organizationId))) {
      const email = users.find((user) => user.organizationId === row.organizationId)?.email;
      if (row.status === "SUBMITTED") {
        try {
          await basic.reviewCompanyRequest(rt.admin, row.id, {
            action: "APPROVE",
            adminNote: "team20 抽查核准專班",
            expectedVersion: row.version,
          });
          if (email) pushStep(rt, email, "專班申請已核准");
        } catch (error) {
          addFinding(rt, {
            severity: "medium",
            area: "訓練",
            email,
            title: "專班審核失敗",
            detail: errMsg(error),
          });
        }
      }
    }
  } catch (error) {
    addFinding(rt, {
      severity: "low",
      area: "訓練",
      title: "讀取專班清單失敗",
      detail: errMsg(error),
    });
  }

  // 報名抽查：任取有 CONFIRMED 報名的 team20，嘗試登錄出席
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: { user: { email: { startsWith: "team20-" } }, status: "CONFIRMED" },
      include: { course: true, user: true },
      take: 5,
      orderBy: { enrolledAt: "desc" },
    });
    for (const enrollment of enrollments) {
      const email = enrollment.user.email;
      if (enrollment.course.delivery === "ONLINE") {
        pushStep(rt, email, `抽查線上課程報名 ${enrollment.course.title}（watched=${enrollment.watchedSeconds}s）`);
        continue;
      }
      if (enrollment.attendanceStatus !== "NOT_RECORDED") {
        pushStep(rt, email, `訓練出席已登錄 ${enrollment.attendanceStatus}`);
        continue;
      }
      try {
        await training.updateAttendance(rt.admin, enrollment.id, {
          expectedVersion: enrollment.version,
          attendanceStatus: "PRESENT",
          attendedMinutes: Math.max(enrollment.course.durationMinutes || 60, 60),
        });
        pushStep(rt, email, `抽查完成線下出席 ${enrollment.course.title}`);
      } catch (error) {
        addFinding(rt, {
          severity: "medium",
          area: "訓練",
          email,
          title: "教育訓練出席登錄失敗",
          detail: errMsg(error),
          repro: `enrollment ${enrollment.id} updateAttendance`,
        });
      }
    }
  } catch (error) {
    addFinding(rt, {
      severity: "low",
      area: "訓練",
      title: "查詢課程報名失敗",
      detail: errMsg(error),
    });
  }
}

async function tick(rt: Runtime) {
  await processQuotes(rt);
  await processIssueContracts(rt);
  await confirmSignedContracts(rt);
  await checkBasicAndApps(rt);
  await processApplications(rt);
  await spotCheckTraining(rt);
  await writeStatus(rt);
  await writeReport(rt);
}

function allVendorsDone(rt: Runtime, vendorCount: number) {
  if (vendorCount < 20) return false;
  // 粗略：20 帳都至少有步驟，且沒有卡在待處理報價／未核付款／未審案件太久時由 timeout 收尾
  const notes = [...rt.notes.values()];
  if (notes.length < 20) return false;
  const certifiedOrApproved = notes.filter((note) => note.certificateNo || note.steps.some((step) => step.includes("APPROVE") || step.includes("發證"))).length;
  return certifiedOrApproved >= 15 && rt.findings.length >= 0;
}

async function main() {
  const timeoutMs = Number(process.env.ADMIN_E2E_TIMEOUT_MS ?? 45 * 60_000);
  const pollMs = Number(process.env.ADMIN_E2E_POLL_MS ?? 8_000);
  const once = process.env.ADMIN_E2E_ONCE === "1";
  const rt = await initRuntime();
  console.info(`管理員隊啟動。產品合約範本=${rt.productTplId ? "有" : "無"}；報告=${REPORT_PATH}`);
  await writeStatus(rt, { adminNotes: [] });
  const started = Date.now();

  while (true) {
    await tick(rt);
    const vendors = await teamUsers();
    console.info(
      `[admin] round vendors=${vendors.length} quotes=${rt.processedQuotes.size} contracts=${rt.startedContracts.size} reviewed=${rt.reviewedApps.size} certs=${rt.certifiedApps.size} findings=${rt.findings.length}`,
    );
    if (once) break;
    if (allVendorsDone(rt, vendors.length) && Date.now() - started > 60_000) {
      console.info("多數案件已核定／發證，結束輪詢");
      break;
    }
    if (Date.now() - started > timeoutMs) {
      addFinding(rt, {
        severity: "medium",
        area: "其他",
        title: "管理員隊輪詢逾時",
        detail: `timeout=${timeoutMs}ms；vendors=${vendors.length}；certs=${rt.certifiedApps.size}`,
      });
      await writeStatus(rt);
      await writeReport(rt);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  // 最終總結 finding：產品範本、初審補件
  if (rt.supplementBudget.remaining === 5) {
    addFinding(rt, {
      severity: "medium",
      area: "申請",
      title: "未完成至少 5 件初審補件",
      detail: "可能業者尚未送件，或初審 REQUEST_SUPPLEMENT 被 API 擋下",
    });
  }
  await writeStatus(rt);
  await writeReport(rt);
  console.info(`完成。findings=${rt.findings.length}；報告 ${REPORT_PATH}`);
}

main().catch(async (error) => {
  console.error(error);
  try {
    await mkdir(path.dirname(REPORT_PATH), { recursive: true });
    await writeFile(REPORT_PATH, `# 管理員隊失敗\n\n${errMsg(error)}\n`, "utf8");
  } catch {
    // ignore
  }
  process.exitCode = 1;
});
