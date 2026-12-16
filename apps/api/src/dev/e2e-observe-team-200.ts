/**
 * 第五隊：以業者使用者視角呼叫會員區 API，觀察資料是否一致、畫面會不會卡死。
 *
 *   MAIL_DRIVER=console OBSERVE_E2E_TIMEOUT_MS=10800000 pnpm --filter @mf/api exec tsx src/dev/e2e-observe-team-200.ts
 *
 * 報告：tmp/e2e-observe-200-report.md
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApplicationStatus, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { repoRoot } from "../config/env";
import type { SessionActor } from "../middleware/auth";
import * as applications from "../modules/applications/service";
import * as contracts from "../modules/platform/contracts";
import * as payments from "../modules/payments/service";
import * as basic from "../modules/training/basic";
const STATUS_PATH = path.resolve(repoRoot(), "tmp/e2e-team200-status.json");
const REPORT_PATH = path.resolve(repoRoot(), "tmp/e2e-observe-200-report.md");
const FINDINGS_PATH = path.resolve(repoRoot(), "tmp/e2e-observe-200-findings.json");
const TARGET = Number(process.env.OBSERVE_E2E_TARGET_VENDORS ?? 200);

type Severity = "high" | "medium" | "low";
type Finding = {
  severity: Severity;
  area: "付款" | "合約" | "申請" | "證書" | "訓練" | "通知" | "會員區" | "其他";
  email: string;
  applicationNo?: string;
  title: string;
  detail: string;
  rule: string;
};

type StatusFile = {
  phase?: string;
  accounts?: Array<{ email?: string; step?: string }>;
};

function actorOf(user: {
  id: string;
  email: string;
  role: UserRole;
  organizationId: string | null;
  displayName: string;
  isActive: boolean;
}): SessionActor {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    displayName: user.displayName,
    isActive: user.isActive,
  };
}

function findingKey(item: Finding) {
  return `${item.area}|${item.title}|${item.email}|${item.applicationNo ?? ""}|${item.rule}`;
}

async function readStatus(): Promise<StatusFile> {
  try {
    return JSON.parse(await readFile(STATUS_PATH, "utf8")) as StatusFile;
  } catch {
    return {};
  }
}

async function writeReport(allFindings: Finding[], stats: Record<string, number>, status: StatusFile) {
  const bySev = { high: 0, medium: 0, low: 0 };
  for (const item of allFindings) bySev[item.severity] += 1;
  const lines = [
    `# 業者視角觀察隊報告（team200）`,
    "",
    `更新時間：${new Date().toISOString()}`,
    "",
    `## 總結`,
    "",
    `- 已觀察業者：${stats.vendorsObserved ?? 0}`,
    `- API 呼叫成功／失敗：${stats.apiOk ?? 0}／${stats.apiFail ?? 0}`,
    `- 本輪新 findings：${stats.findings ?? 0}；累計 unique：${stats.findingsTotal ?? 0}`,
    `- 嚴重度：high=${bySev.high} medium=${bySev.medium} low=${bySev.low}`,
    `- 業者隊 phase：${status.phase ?? "—"}`,
    "",
    `## Findings`,
    "",
  ];
  if (!allFindings.length) {
    lines.push("尚無業者視角問題。");
  } else {
    for (const item of allFindings.sort((a, b) => a.severity.localeCompare(b.severity) || a.email.localeCompare(b.email))) {
      lines.push(`### [${item.severity}] ${item.area}｜${item.title}`);
      lines.push(`- 帳號：${item.email}${item.applicationNo ? `／${item.applicationNo}` : ""}`);
      lines.push(`- 規則：\`${item.rule}\``);
      lines.push(`- 說明：${item.detail}`);
      lines.push("");
    }
  }
  await mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await writeFile(REPORT_PATH, `${lines.join("\n")}\n`, "utf8");
  await writeFile(
    FINDINGS_PATH,
    `${JSON.stringify({ updatedAt: new Date().toISOString(), stats, findings: allFindings }, null, 2)}\n`,
    "utf8",
  );
}

async function observeVendor(
  user: {
    id: string;
    email: string;
    role: UserRole;
    organizationId: string | null;
    displayName: string;
    isActive: boolean;
  },
  push: (item: Finding) => void,
  counters: { apiOk: number; apiFail: number },
) {
  if (!user.organizationId) {
    push({
      severity: "high",
      area: "會員區",
      email: user.email,
      title: "帳號沒有所屬業者",
      detail: "業者登入後應有 organizationId",
      rule: "vendor-has-org",
    });
    return;
  }
  const actor = actorOf(user);
  const email = user.email;

  const call = async <T>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    try {
      const result = await fn();
      counters.apiOk += 1;
      return result;
    } catch (error) {
      counters.apiFail += 1;
      push({
        severity: "high",
        area: "會員區",
        email,
        title: `會員區 API 失敗：${label}`,
        detail: error instanceof Error ? error.message : String(error),
        rule: `api-${label}`,
      });
      return null;
    }
  };

  const payDesk = await call("myPayments", () => payments.myPayments(actor));
  const myContracts = await call("listMyContracts", () => contracts.listMyContracts(actor));
  const appList = await call("listApplications", () =>
    applications.listApplications(actor, { page: 1, pageSize: 50 }),
  );
  const basicDesk = await call("basicStatus", () => basic.basicStatus(actor));

  if (!payDesk || !myContracts || !appList || !basicDesk) return;

  const verificationPays = payDesk.payments.filter((row) => row.kind === "VERIFICATION");
  const paid = verificationPays.filter((row) => row.status === "PAID");
  const quoted = verificationPays.filter((row) => row.status === "QUOTED");

  // 通知：已送件後業者收件匣應有至少一封（不走需 users.manage 的組織通知 API）
  const submittedCount = appList.items.filter((item) => item.submittedAt || item.status !== ApplicationStatus.DRAFT).length;
  if (submittedCount > 0) {
    const myNotices = await prisma.notificationJob.count({
      where: { recipientUserId: user.id, type: { not: "PASSWORD_RESET" } },
    });
    if (myNotices === 0) {
      push({
        severity: "medium",
        area: "通知",
        email,
        title: "已有案件但業者收件匣沒有通知",
        detail: `非草稿案件 ${submittedCount}`,
        rule: "notices-after-submit",
      });
    }
  }

  // 報價中金額應被遮蔽為 0（業者視角）
  for (const row of quoted) {
    if (row.amount !== 0) {
      push({
        severity: "high",
        area: "付款",
        email,
        title: "報價中仍顯示金額",
        detail: `${row.planName} status=QUOTED amount=${row.amount}`,
        rule: "quoted-amount-hidden",
      });
    }
  }

  // 已付款應能在我的付款看到
  const dbPaid = await prisma.paymentRecord.count({
    where: { organizationId: user.organizationId, status: "PAID", kind: "VERIFICATION" },
  });
  if (dbPaid > 0 && paid.length === 0) {
    push({
      severity: "high",
      area: "付款",
      email,
      title: "已核帳付款未出現在我的付款",
      detail: `DB PAID=${dbPaid}；myPayments PAID=${paid.length}`,
      rule: "paid-visible-in-my-payments",
    });
  }

  // 待簽／已簽約約應出現在我的合約
  const actionable = myContracts.filter((row) =>
    ["ISSUED", "SIGNED", "RENEWED", "NOT_RENEWED"].includes(row.status),
  );
  const dbContracts = await prisma.contractRecord.count({
    where: {
      organizationId: user.organizationId,
      status: { in: ["ISSUED", "SIGNED", "RENEWED", "NOT_RENEWED"] },
    },
  });
  if (dbContracts > 0 && actionable.length === 0) {
    push({
      severity: "high",
      area: "合約",
      email,
      title: "我的合約看不到已發／已簽合約",
      detail: `DB=${dbContracts}；listMyContracts actionable=${actionable.length}`,
      rule: "contracts-visible",
    });
  }

  // ISSUED 應可開詳情（下載／上傳蓋章入口）
  for (const row of myContracts.filter((item) => item.status === "ISSUED").slice(0, 3)) {
    const detail = await call(`getContract:${row.contractNo}`, () => contracts.getContract(actor, row.id));
    if (detail && !detail.body) {
      push({
        severity: "medium",
        area: "合約",
        email,
        title: "待簽合約沒有正文",
        detail: row.contractNo,
        rule: "issued-contract-has-body",
      });
    }
  }

  // 基礎課：已付款且已解鎖時，應能看到模組清單（未解鎖回空陣列是設計行為）
  if (paid.length > 0 && payDesk.serviceUnlocked && !basicDesk.passed && !(basicDesk.modules?.length > 0)) {
    push({
      severity: "medium",
      area: "訓練",
      email,
      title: "已解鎖但基礎課沒有模組可看",
      detail: `passed=${basicDesk.passed} modules=${basicDesk.modules?.length ?? 0}`,
      rule: "basic-modules-after-unlock",
    });
  }

  // 申請列表：終態案若已發證，業者應看得到證書資訊
  for (const item of appList.items) {
    if (item.status !== ApplicationStatus.APPROVED) continue;
    if (item.certificateNo) continue;
    const detail = await call(`getApplication:${item.applicationNo}`, () => applications.getApplication(actor, item.id));
    if (!detail) continue;
    const dbCert = await prisma.certification.findUnique({ where: { applicationId: item.id }, select: { certificateNo: true } });
    if (dbCert && !detail.certificateNo) {
      push({
        severity: "high",
        area: "證書",
        email,
        applicationNo: item.applicationNo,
        title: "已發證但業者案件詳情看不到證書",
        detail: `DB certificateNo=${dbCert.certificateNo}`,
        rule: "cert-visible-to-applicant",
      });
    }
  }

  // 服務解鎖：有 PAID 時 serviceUnlocked 應為 true
  if (paid.length > 0 && payDesk.serviceUnlocked !== true) {
    push({
      severity: "high",
      area: "付款",
      email,
      title: "已付款但 serviceUnlocked 仍為 false",
      detail: `PAID=${paid.length}`,
      rule: "service-unlocked-after-paid",
    });
  }

  // 續約提醒：若我的合約有 RENEWED／NOT_RENEWED 或效期內，通知匣不應整批炸掉（已在 call 檢查）
  const renewalLike = myContracts.filter((row) => row.status === "RENEWED" || row.status === "NOT_RENEWED");
  if (renewalLike.length > 0) {
    // 低嚴重度紀錄：業者看得到續約狀態
    // no-op finding；改用 stats note via absence of high findings
  }
}

async function auditOnce(seen: Set<string>): Promise<{ findings: Finding[]; stats: Record<string, number> }> {
  const findings: Finding[] = [];
  const push = (item: Finding) => {
    const key = findingKey(item);
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(item);
  };
  const counters = { apiOk: 0, apiFail: 0 };
  const vendors = await prisma.user.findMany({
    where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" }, isActive: true },
    orderBy: { email: "asc" },
  });

  const concurrency = Number(process.env.OBSERVE_E2E_CONCURRENCY ?? 8);
  for (let i = 0; i < vendors.length; i += concurrency) {
    const chunk = vendors.slice(i, i + concurrency);
    await Promise.all(chunk.map((user) => observeVendor(user, push, counters)));
  }

  return {
    findings,
    stats: {
      vendorsObserved: vendors.length,
      apiOk: counters.apiOk,
      apiFail: counters.apiFail,
      findings: findings.length,
      findingsTotal: seen.size,
    },
  };
}

async function applicantFinished(status: StatusFile) {
  if (status.phase === "finished") return true;
  const accounts = status.accounts ?? [];
  if (accounts.length < TARGET) return false;
  return accounts.every((row) => row.step === "done" || row.step === "failed");
}

async function latestOpenCount() {
  const vendors = await prisma.user.findMany({
    where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" } },
    select: { organizationId: true },
  });
  const openStatuses = new Set<ApplicationStatus>([
    ApplicationStatus.DRAFT,
    ApplicationStatus.SUBMITTED,
    ApplicationStatus.INITIAL_REVIEW,
    ApplicationStatus.NEED_SUPPLEMENT,
    ApplicationStatus.SECOND_REVIEW,
    ApplicationStatus.FINAL_REVIEW,
  ]);
  let open = 0;
  for (const vendor of vendors) {
    if (!vendor.organizationId) continue;
    const latest = await prisma.application.findFirst({
      where: { organizationId: vendor.organizationId, status: { not: ApplicationStatus.DRAFT } },
      orderBy: { updatedAt: "desc" },
      select: { status: true },
    });
    if (!latest) continue;
    if (openStatuses.has(latest.status)) open += 1;
  }
  return open;
}

async function main() {
  const timeoutMs = Number(process.env.OBSERVE_E2E_TIMEOUT_MS ?? 180 * 60_000);
  const pollMs = Number(process.env.OBSERVE_E2E_POLL_MS ?? 12_000);
  const started = Date.now();
  const seen = new Set<string>();
  const allFindings: Finding[] = [];
  console.info(`業者視角觀察隊啟動（目標 ${TARGET} 帳）。報告=${REPORT_PATH}`);

  while (true) {
    const status = await readStatus();
    const { findings, stats } = await auditOnce(seen);
    allFindings.push(...findings);
    await writeReport(allFindings, stats, status);
    console.info(
      `[observe] vendors=${stats.vendorsObserved} apiOk=${stats.apiOk} apiFail=${stats.apiFail} newFindings=${findings.length} total=${allFindings.length} phase=${status.phase ?? "—"}`,
    );

    const finished = await applicantFinished(status);
    const open = await latestOpenCount();
    const vendorsReady = Number(stats.vendorsObserved ?? 0) >= TARGET;
    if (finished && vendorsReady && open === 0 && Date.now() - started > 30_000) {
      const finalPass = await auditOnce(seen);
      allFindings.push(...finalPass.findings);
      await writeReport(allFindings, finalPass.stats, await readStatus());
      console.info(`業者視角觀察結束。findings=${allFindings.length}`);
      break;
    }
    if (Date.now() - started > timeoutMs) {
      console.info(`業者視角觀察逾時結束。findings=${allFindings.length}`);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

main()
  .catch(async (error) => {
    console.error(error);
    try {
      await mkdir(path.dirname(REPORT_PATH), { recursive: true });
      await writeFile(REPORT_PATH, `# 業者視角觀察隊失敗\n\n${error instanceof Error ? error.message : String(error)}\n`, "utf8");
    } catch {
      // ignore
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
