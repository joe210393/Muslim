/**
 * 流程檢視隊：針對 team200 每一案核對設計流程是否正確（與業者／管理員隊並行）。
 *
 *   MAIL_DRIVER=console REVIEW_E2E_TIMEOUT_MS=10800000 pnpm --filter @mf/api exec tsx src/dev/e2e-review-team-200.ts
 *
 * 狀態：讀 tmp/e2e-team200-status.json
 * 報告：tmp/e2e-review-200-report.md
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  CONTRACT_TEMPLATE_CODE,
  CONTRACT_TEMPLATE_CODE_PRODUCT,
  CONTRACT_TEMPLATE_CODE_TRAVEL,
  paymentApplicantSnapshotSchema,
  productCountFromChecks,
  productStandardQuoteAmount,
} from "@mf/contracts";
import { ApplicationStatus, PlanKind, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { repoRoot } from "../config/env";

const STATUS_PATH = path.resolve(repoRoot(), "tmp/e2e-team200-status.json");
const REPORT_PATH = path.resolve(repoRoot(), "tmp/e2e-review-200-report.md");
const FINDINGS_PATH = path.resolve(repoRoot(), "tmp/e2e-review-200-findings.json");
const TEAM_RE = /^team200-(\d{3})@example\.test$/i;
const TARGET = Number(process.env.REVIEW_E2E_TARGET_VENDORS ?? 200);

type Severity = "high" | "medium" | "low";
type Finding = {
  severity: Severity;
  area: "付款" | "合約" | "申請" | "證書" | "訓練" | "測驗" | "續約" | "流程順序" | "其他";
  email: string;
  applicationNo?: string;
  title: string;
  detail: string;
  rule: string;
};

type StatusFile = {
  phase?: string;
  team?: string;
  accounts?: Array<{ email?: string; step?: string; scenario?: string; categoryCode?: string }>;
  adminProgress?: Record<string, unknown>;
  adminUpdatedAt?: string;
};

function expectedTemplate(categoryCode: string | null | undefined) {
  if (categoryCode === "CAT_02") return CONTRACT_TEMPLATE_CODE_PRODUCT;
  if (categoryCode === "CAT_05") return CONTRACT_TEMPLATE_CODE_TRAVEL;
  return CONTRACT_TEMPLATE_CODE;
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

async function auditOnce(seen: Set<string>, opts?: { finalPass?: boolean }): Promise<{ findings: Finding[]; stats: Record<string, number> }> {
  const finalPass = Boolean(opts?.finalPass);
  const findings: Finding[] = [];
  const push = (item: Finding) => {
    const key = findingKey(item);
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(item);
  };

  const vendors = await prisma.user.findMany({
    where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" } },
    include: { organization: true },
    orderBy: { email: "asc" },
  });

  const orgIds = vendors.map((row) => row.organizationId).filter((id): id is string => Boolean(id));
  const [payments, contracts, apps, trainings, templates] = await Promise.all([
    prisma.paymentRecord.findMany({
      where: { organizationId: { in: orgIds }, kind: PlanKind.VERIFICATION },
      include: { plan: { select: { categoryCode: true, name: true, amount: true } }, contracts: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.contractRecord.findMany({
      where: { organizationId: { in: orgIds } },
      include: { template: { select: { code: true, title: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.application.findMany({
      where: { organizationId: { in: orgIds } },
      include: {
        category: { select: { code: true, name: true } },
        certification: true,
        events: { orderBy: { createdAt: "asc" }, select: { action: true, createdAt: true, toStatus: true } },
        contracts: { select: { id: true, paymentId: true, status: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.userBasicTraining.findMany({
      where: { userId: { in: vendors.map((row) => row.id) } },
      select: { userId: true, passedAt: true },
    }),
    prisma.contractTemplate.findMany({ select: { id: true, code: true } }),
  ]);

  const templateCodeById = new Map(templates.map((row) => [row.id, row.code]));
  const trainingByUser = new Map(trainings.map((row) => [row.userId, row]));
  const vendorsByOrg = new Map(vendors.map((row) => [row.organizationId!, row]));
  const paymentsByOrg = new Map<string, typeof payments>();
  for (const row of payments) {
    const list = paymentsByOrg.get(row.organizationId) ?? [];
    list.push(row);
    paymentsByOrg.set(row.organizationId, list);
  }
  const contractsByOrg = new Map<string, typeof contracts>();
  for (const row of contracts) {
    const list = contractsByOrg.get(row.organizationId) ?? [];
    list.push(row);
    contractsByOrg.set(row.organizationId, list);
  }
  const appsByOrg = new Map<string, typeof apps>();
  for (const row of apps) {
    const list = appsByOrg.get(row.organizationId) ?? [];
    list.push(row);
    appsByOrg.set(row.organizationId, list);
  }

  for (const vendor of vendors) {
    const email = vendor.email;
    const orgId = vendor.organizationId!;
    const orgPayments = paymentsByOrg.get(orgId) ?? [];
    const orgContracts = contractsByOrg.get(orgId) ?? [];
    const orgApps = appsByOrg.get(orgId) ?? [];

    for (const payment of orgPayments) {
      const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
      const categoryCode = snap.success ? snap.data.categoryCode : payment.plan.categoryCode;
      const linked = orgContracts.filter((item) => item.paymentId === payment.id && item.status !== "VOID");

      if (payment.status === "PAID" && payment.paymentMethod === "FREE" && payment.kind === PlanKind.VERIFICATION) {
        push({
          severity: "high",
          area: "付款",
          email,
          title: "驗證方案被當成免費直接 PAID",
          detail: `payment=${payment.id} plan=${payment.planName} amount=${payment.amount}；驗證金額 0 應走報價，不可 FREE 開通`,
          rule: "verification-not-free-paid",
        });
      }

      if (finalPass && payment.status === "PAID" && linked.length === 0) {
        const relatedApp = orgApps.find((app) => app.category.code === categoryCode);
        if (relatedApp && relatedApp.status !== ApplicationStatus.DRAFT) {
          push({
            severity: "high",
            area: "合約",
            email,
            applicationNo: relatedApp.applicationNo,
            title: "已付款且已有申請，但付款未綁有效合約",
            detail: `payment=${payment.id} category=${categoryCode} appStatus=${relatedApp.status}`,
            rule: "paid-needs-contract",
          });
        }
      }

      if (payment.status === "PAID" && categoryCode === "CAT_02") {
        const checks = snap.success ? (snap.data.verificationChecks ?? {}) : {};
        const count = productCountFromChecks(checks as Record<string, boolean>);
        const expected = productStandardQuoteAmount(count);
        if (count >= 1 && expected != null && payment.amount !== expected) {
          push({
            severity: "medium",
            area: "付款",
            email,
            title: "CAT_02 核帳金額與項數不符",
            detail: `amount=${payment.amount}，項數=${count}，預期 ${expected}`,
            rule: "cat02-amount-by-count",
          });
        }
      }

      for (const contract of linked) {
        const code = contract.template?.code ?? templateCodeById.get(contract.templateId) ?? "";
        const expected = expectedTemplate(categoryCode);
        if (code && code !== expected) {
          push({
            severity: "high",
            area: "合約",
            email,
            title: "合約範本與類別不符",
            detail: `category=${categoryCode} template=${code} expected=${expected} contract=${contract.contractNo}`,
            rule: "contract-template-by-category",
          });
        }
      }
    }

    const passedAt = trainingByUser.get(vendor.id)?.passedAt ?? null;

    for (const app of orgApps) {
      const categoryCode = app.category.code;
      const matchingPayments = orgPayments.filter((payment) => {
        const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
        if (snap.success && snap.data.categoryCode === categoryCode) return true;
        return payment.plan.categoryCode === categoryCode;
      });
      const paid = matchingPayments.filter((item) => item.status === "PAID");
      const signedForApp = orgContracts.filter(
        (item) =>
          (item.applicationId === app.id || paid.some((payment) => payment.id === item.paymentId))
          && (item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED"),
      );

      if (app.status !== ApplicationStatus.DRAFT && paid.length === 0) {
        push({
          severity: "high",
          area: "申請",
          email,
          applicationNo: app.applicationNo,
          title: "申請無對應已付款方案",
          detail: `category=${categoryCode} status=${app.status}`,
          rule: "app-needs-paid-plan",
        });
      }

      if (app.submittedAt && signedForApp.length === 0) {
        push({
          severity: "high",
          area: "流程順序",
          email,
          applicationNo: app.applicationNo,
          title: "已送件但找不到對應已簽約約",
          detail: `category=${categoryCode}`,
          rule: "submit-requires-signed-contract",
        });
      }

      if (app.submittedAt && signedForApp[0] && signedForApp[0].signedAt && app.createdAt < signedForApp[0].signedAt) {
        // 草稿可在簽約後建立；若建立早於簽約則順序錯誤
        push({
          severity: "medium",
          area: "流程順序",
          email,
          applicationNo: app.applicationNo,
          title: "申請草稿建立時間早於合約簽署",
          detail: `appCreated=${app.createdAt.toISOString()} signedAt=${signedForApp[0].signedAt.toISOString()}`,
          rule: "draft-after-sign",
        });
      }

      if (app.submittedAt && !passedAt) {
        push({
          severity: "high",
          area: "訓練",
          email,
          applicationNo: app.applicationNo,
          title: "已送件但基礎課未通過",
          detail: "設計上需基礎課通過後才能申請／送件",
          rule: "basic-before-submit",
        });
      }

      if (app.submittedAt && passedAt && passedAt > app.submittedAt) {
        push({
          severity: "medium",
          area: "流程順序",
          email,
          applicationNo: app.applicationNo,
          title: "基礎課通過時間晚於送件",
          detail: `submittedAt=${app.submittedAt.toISOString()} passedAt=${passedAt.toISOString()}`,
          rule: "basic-before-submit-time",
        });
      }

      const bound = orgContracts.filter((item) => item.applicationId === app.id && item.status !== "VOID");
      if (app.status !== ApplicationStatus.DRAFT && app.status !== ApplicationStatus.REJECTED && bound.length === 0 && signedForApp.length > 0) {
        push({
          severity: "low",
          area: "合約",
          email,
          applicationNo: app.applicationNo,
          title: "合約尚未寫入 applicationId（同業者同類別應已回填）",
          detail: "建議建立草稿時綁約，避免一業者多案錯配",
          rule: "contract-application-bind",
        });
      }

      if (finalPass && app.status === ApplicationStatus.APPROVED && !app.certification) {
        push({
          severity: "medium",
          area: "證書",
          email,
          applicationNo: app.applicationNo,
          title: "已核定尚未發證",
          detail: `decidedAt=${app.decidedAt?.toISOString() ?? "—"}`,
          rule: "approved-needs-cert",
        });
      }

      if (app.status === ApplicationStatus.REJECTED && app.certification) {
        push({
          severity: "high",
          area: "證書",
          email,
          applicationNo: app.applicationNo,
          title: "退件案件卻有證書",
          detail: `certificateNo=${app.certification.certificateNo}`,
          rule: "rejected-no-cert",
        });
      }

      if (app.certification && categoryCode === "CAT_02" && app.certification.templateKey && app.certification.templateKey !== "HALAL_PRODUCT") {
        push({
          severity: "high",
          area: "證書",
          email,
          applicationNo: app.applicationNo,
          title: "CAT_02 證書範本不正確",
          detail: `templateKey=${app.certification.templateKey}`,
          rule: "cat02-cert-template",
        });
      }

      const actions = app.events.map((item) => item.action);
      if (app.submittedAt && !actions.some((action) => action.includes("SUBMIT"))) {
        push({
          severity: "low",
          area: "申請",
          email,
          applicationNo: app.applicationNo,
          title: "已送件但事件歷程缺少 SUBMIT",
          detail: `events=${actions.join(",") || "—"}`,
          rule: "event-has-submit",
        });
      }

      if (
        (app.status === ApplicationStatus.APPROVED || app.status === ApplicationStatus.REJECTED)
        && !actions.some((action) => action.includes("APPROVE") || action.includes("REJECT"))
      ) {
        push({
          severity: "medium",
          area: "申請",
          email,
          applicationNo: app.applicationNo,
          title: "終態案件缺少核定／退件事件",
          detail: `status=${app.status} events=${actions.join(",") || "—"}`,
          rule: "event-has-decision",
        });
      }

      // 設計流程：一案的付款類別必須一致
      if (paid.length > 0) {
        const mismatch = paid.find((payment) => {
          const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
          const code = snap.success ? snap.data.categoryCode : payment.plan.categoryCode;
          return code && code !== categoryCode;
        });
        if (mismatch) {
          push({
            severity: "high",
            area: "申請",
            email,
            applicationNo: app.applicationNo,
            title: "申請類別與付款快照類別不一致",
            detail: `app=${categoryCode} payment=${mismatch.id}`,
            rule: "app-payment-category-match",
          });
        }
      }
    }

    // 同一 payment 不可綁多份有效約
    for (const payment of orgPayments) {
      const linked = orgContracts.filter((item) => item.paymentId === payment.id && item.status !== "VOID");
      if (linked.length > 1) {
        push({
          severity: "high",
          area: "合約",
          email,
          title: "同一付款綁多份有效合約",
          detail: `payment=${payment.id} contracts=${linked.map((item) => item.contractNo).join(",")}`,
          rule: "one-payment-one-contract",
        });
      }
    }
  }

  if (finalPass) {
    for (const vendor of vendors) {
      if (!TEAM_RE.test(vendor.email)) continue;
      const orgPayments = paymentsByOrg.get(vendor.organizationId!) ?? [];
      if (orgPayments.length === 0) {
        push({
          severity: "medium",
          area: "流程順序",
          email: vendor.email,
          title: "業者無任何驗證付款",
          detail: "註冊後應至少選過一案方案",
          rule: "vendor-has-payment",
        });
      }
    }
  }

  if (finalPass) {
    const [quizInvites, quizSubmitted, quizPassed, renewalJobs, renewed, notRenewed, storyNews] = await Promise.all([
      prisma.quizMailInvite.count(),
      prisma.quizMailInvite.count({ where: { submittedAt: { not: null } } }),
      prisma.quizMailInvite.count({ where: { passed: true } }),
      prisma.notificationJob.count({ where: { type: "RENEWAL", recipientEmail: { contains: "team200-" } } }),
      prisma.contractRecord.count({
        where: { status: "RENEWED", organization: { users: { some: { email: { startsWith: "team200-" } } } } },
      }),
      prisma.contractRecord.count({
        where: { status: "NOT_RENEWED", organization: { users: { some: { email: { startsWith: "team200-" } } } } },
      }),
      prisma.editorialEntry.count({ where: { slug: { startsWith: "e2e-renewal-story-" } } }),
    ]);

    if (quizInvites > 0 && quizSubmitted < 10) {
      push({
        severity: "high",
        area: "測驗",
        email: "team200-*",
        title: "線上測驗作答覆蓋不足",
        detail: `邀約 ${quizInvites}、已交卷 ${quizSubmitted}、及格 ${quizPassed}（終局至少應有 10 份交卷）`,
        rule: "quiz-mail-submitted-coverage",
      });
    }
    if (quizSubmitted > 0 && quizPassed === 0) {
      push({
        severity: "high",
        area: "測驗",
        email: "team200-*",
        title: "線上測驗無及格紀錄",
        detail: `已交卷 ${quizSubmitted} 但及格 0`,
        rule: "quiz-mail-pass-rate",
      });
    }
    if (renewalJobs < 1) {
      push({
        severity: "high",
        area: "續約",
        email: "team200-*",
        title: "缺少續約提醒通知",
        detail: `RENEWAL notificationJob=${renewalJobs}`,
        rule: "renewal-notice-exists",
      });
    }
    if (renewed + notRenewed < 10) {
      push({
        severity: "high",
        area: "續約",
        email: "team200-*",
        title: "續約決策覆蓋不足",
        detail: `已續約 ${renewed}、未續約 ${notRenewed}`,
        rule: "renewal-decision-coverage",
      });
    }
    if (storyNews < 1) {
      push({
        severity: "medium",
        area: "其他",
        email: "admin@example.test",
        title: "劇情最新消息未建立",
        detail: "找不到 e2e-renewal-story-* 文稿",
        rule: "story-renewal-news",
      });
    }
  }

  void vendorsByOrg;
  return {
    findings,
    stats: {
      vendors: vendors.length,
      payments: payments.length,
      contracts: contracts.length,
      apps: apps.length,
      approved: apps.filter((item) => item.status === ApplicationStatus.APPROVED).length,
      rejected: apps.filter((item) => item.status === ApplicationStatus.REJECTED).length,
      certified: apps.filter((item) => Boolean(item.certification)).length,
      findings: findings.length,
      findingsTotal: seen.size,
    },
  };
}

async function writeReport(allFindings: Finding[], stats: Record<string, number>, status: StatusFile) {
  const lines: string[] = [];
  lines.push(`# 流程檢視隊報告（team200）`);
  lines.push("");
  lines.push(`更新時間：${new Date().toISOString()}`);
  lines.push("");
  lines.push(`## 總結`);
  lines.push("");
  lines.push(`- 業者／付款／合約／申請：${stats.vendors}/${stats.payments}/${stats.contracts}/${stats.apps}`);
  lines.push(`- 核定／退件／發證：${stats.approved}/${stats.rejected}/${stats.certified}`);
  lines.push(`- 本輪新 findings：${stats.findings}；累計 unique：${stats.findingsTotal}`);
  lines.push(`- 業者隊 phase：${status.phase ?? "—"}；管理員更新：${status.adminUpdatedAt ?? "—"}`);
  lines.push("");
  const bySev = { high: 0, medium: 0, low: 0 };
  for (const item of allFindings) bySev[item.severity] += 1;
  lines.push(`- 嚴重度：high=${bySev.high} medium=${bySev.medium} low=${bySev.low}`);
  lines.push("");
  lines.push(`## Findings`);
  lines.push("");
  if (!allFindings.length) {
    lines.push("尚無流程設計問題。");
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
  await writeFile(FINDINGS_PATH, `${JSON.stringify({ updatedAt: new Date().toISOString(), stats, findings: allFindings }, null, 2)}\n`, "utf8");
}

async function applicantFinished(status: StatusFile) {
  if (status.phase === "finished") return true;
  const accounts = status.accounts ?? [];
  if (accounts.length < TARGET) return false;
  return accounts.every((row) => row.step === "done" || row.step === "failed");
}

async function appsOpen() {
  // 只計各業者最新非草稿案；續約產生的舊補件／送件不擋結束
  const vendors = await prisma.user.findMany({
    where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" } },
    select: { organizationId: true },
  });
  const openStatuses = new Set<ApplicationStatus>([
    ApplicationStatus.DRAFT,
    ApplicationStatus.SUBMITTED,
    ApplicationStatus.INITIAL_REVIEW,
    ApplicationStatus.NEED_SUPPLEMENT,
    ApplicationStatus.SUPPLEMENT_REVIEW,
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
    // 無非草稿案但有草稿也算 open；否則看最新非草稿
    if (!latest) {
      const draft = await prisma.application.count({
        where: { organizationId: vendor.organizationId, status: ApplicationStatus.DRAFT },
      });
      if (draft > 0) open += 1;
      continue;
    }
    if (openStatuses.has(latest.status)) open += 1;
  }
  return open;
}

async function main() {
  const timeoutMs = Number(process.env.REVIEW_E2E_TIMEOUT_MS ?? 180 * 60_000);
  const pollMs = Number(process.env.REVIEW_E2E_POLL_MS ?? 8_000);
  const started = Date.now();
  const seen = new Set<string>();
  const allFindings: Finding[] = [];
  console.info(`流程檢視隊啟動（目標 ${TARGET} 帳）。報告=${REPORT_PATH}`);

  while (true) {
    const status = await readStatus();
    const { findings, stats } = await auditOnce(seen);
    allFindings.push(...findings);
    await writeReport(allFindings, stats, status);
    console.info(
      `[review] vendors=${stats.vendors} apps=${stats.apps} approved=${stats.approved} certs=${stats.certified} newFindings=${findings.length} total=${allFindings.length} phase=${status.phase ?? "—"}`,
    );

    const finished = await applicantFinished(status);
    const open = await appsOpen();
    const vendorsReady = Number(stats.vendors ?? 0) >= TARGET;
    const [renewedNow, notRenewedNow, renewalJobsNow] = await Promise.all([
      prisma.contractRecord.count({
        where: { status: "RENEWED", organization: { users: { some: { email: { startsWith: "team200-" } } } } },
      }),
      prisma.contractRecord.count({
        where: { status: "NOT_RENEWED", organization: { users: { some: { email: { startsWith: "team200-" } } } } },
      }),
      prisma.notificationJob.count({ where: { type: "RENEWAL", recipientEmail: { contains: "team200-" } } }),
    ]);
    // 等劇情隊續約落地，避免終局誤判「缺少續約」
    const renewalsReady = renewedNow + notRenewedNow >= 10 && renewalJobsNow >= 1;
    const waitedLongEnough = Date.now() - started > 120_000;
    if (finished && vendorsReady && open === 0 && Date.now() - started > 30_000 && (renewalsReady || waitedLongEnough)) {
      const finalPass = await auditOnce(seen, { finalPass: true });
      allFindings.push(...finalPass.findings);
      await writeReport(allFindings, finalPass.stats, await readStatus());
      console.info(`流程檢視結束。findings=${allFindings.length}`);
      break;
    }
    if (Date.now() - started > timeoutMs) {
      console.info(`流程檢視逾時結束。findings=${allFindings.length}`);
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
      await writeFile(REPORT_PATH, `# 流程檢視隊失敗\n\n${error instanceof Error ? error.message : String(error)}\n`, "utf8");
    } catch {
      // ignore
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
