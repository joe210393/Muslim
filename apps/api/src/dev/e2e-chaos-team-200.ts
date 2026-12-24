/**
 * 第六隊：混沌／對抗隊 — 對 team200 帳號施作「不按常理」劇本卡。
 *
 *   MAIL_DRIVER=console CHAOS_E2E_TIMEOUT_MS=10800000 pnpm --filter @mf/api exec tsx src/dev/e2e-chaos-team-200.ts
 *
 * 報告：tmp/e2e-chaos-200-report.md
 *
 * 期望不符 → finding（high）。產品尚未定義的「送件後撤回」驗的是明確拒絕，不是取消成功。
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApplicationStatus, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { getEnv, repoRoot } from "../config/env";
import { ApiError } from "../lib/errors";
import type { SessionActor } from "../middleware/auth";
import * as applications from "../modules/applications/service";
import * as payments from "../modules/payments/service";
import { createStorage } from "../storage/storage";

const STATUS_PATH = path.resolve(repoRoot(), "tmp/e2e-team200-status.json");
const REPORT_PATH = path.resolve(repoRoot(), "tmp/e2e-chaos-200-report.md");
const FINDINGS_PATH = path.resolve(repoRoot(), "tmp/e2e-chaos-200-findings.json");
const TARGET = Number(process.env.CHAOS_E2E_TARGET_VENDORS ?? 200);
const SAMPLE_PER_CARD = Number(process.env.CHAOS_E2E_SAMPLE ?? 12);

type Severity = "high" | "medium" | "low";
type Finding = {
  severity: Severity;
  card: string;
  email: string;
  applicationNo?: string;
  title: string;
  detail: string;
  rule: string;
};

type CardResult = {
  card: string;
  intent: string;
  expectation: string;
  attempted: number;
  passed: number;
  skipped: number;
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
  return `${item.card}|${item.rule}|${item.email}|${item.applicationNo ?? ""}|${item.title}`;
}

function errStatus(error: unknown): number | null {
  if (error instanceof ApiError) return error.status;
  return null;
}

function errMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function readStatus(): Promise<StatusFile> {
  try {
    return JSON.parse(await readFile(STATUS_PATH, "utf8")) as StatusFile;
  } catch {
    return {};
  }
}

async function writeReport(
  findings: Finding[],
  cards: CardResult[],
  stats: Record<string, number>,
  status: StatusFile,
) {
  const bySev = { high: 0, medium: 0, low: 0 };
  for (const item of findings) bySev[item.severity] += 1;
  const lines = [
    `# 混沌隊報告（team200）`,
    "",
    `更新時間：${new Date().toISOString()}`,
    "",
    `## 總結`,
    "",
    `- 已掃描業者：${stats.vendors ?? 0}`,
    `- 劇本卡通過／嘗試：${stats.passed ?? 0}／${stats.attempted ?? 0}`,
    `- findings：${findings.length}（high=${bySev.high} medium=${bySev.medium} low=${bySev.low}）`,
    `- 業者隊 phase：${status.phase ?? "—"}`,
    "",
    `## 劇本卡結算`,
    "",
    `| 卡 | 意圖 | 期望 | 嘗試 | 通過 | 略過 |`,
    `|---|---|---|---:|---:|---:|`,
  ];
  for (const card of cards) {
    lines.push(
      `| ${card.card} | ${card.intent} | ${card.expectation} | ${card.attempted} | ${card.passed} | ${card.skipped} |`,
    );
  }
  lines.push("", `## Findings`, "");
  if (!findings.length) {
    lines.push("尚無混沌劇本期望不符。");
  } else {
    for (const item of findings.sort((a, b) => a.severity.localeCompare(b.severity) || a.email.localeCompare(b.email))) {
      lines.push(`### [${item.severity}] ${item.card}｜${item.title}`);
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
    `${JSON.stringify({ updatedAt: new Date().toISOString(), stats, cards, findings }, null, 2)}\n`,
    "utf8",
  );
}

async function applicantFinished(status: StatusFile) {
  if (status.phase === "finished") return true;
  const accounts = status.accounts ?? [];
  if (accounts.length < TARGET) return false;
  return accounts.every((row) => row.step === "done" || row.step === "failed");
}

async function teamVendors() {
  return prisma.user.findMany({
    where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" }, isActive: true },
    orderBy: { email: "asc" },
  });
}

/** A. 申請錯要改：只動「續約草稿」或「主流程已結束後的退件重申請」 */
async function cardWrongDraft(
  storage: ReturnType<typeof createStorage>,
  push: (item: Finding) => void,
  applicantDone: boolean,
): Promise<CardResult> {
  const card = "A-wrong-draft";
  const result: CardResult = {
    card,
    intent: "申請錯要改（草稿刪掉重來／退件後重申請）",
    expectation: "deleteDraft 成功並鬆綁合約；續約可再開；退件後可 createDraft",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };

  // 1) 續約草稿：刪掉後用 openRenewalDraft 重建（不碰驗證主路徑）
  const renewalDrafts = await prisma.application.findMany({
    where: {
      status: ApplicationStatus.DRAFT,
      sourceSystem: "renewal",
      createdBy: { email: { startsWith: "team200-" } },
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
    },
    orderBy: { updatedAt: "asc" },
    take: SAMPLE_PER_CARD,
  });

  for (const row of renewalDrafts) {
    if (!row.createdBy.organizationId || !row.sourceRecordKey) continue;
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    try {
      const contractId = row.sourceRecordKey;
      await applications.deleteDraft(actor, storage, row.id);
      const still = await prisma.application.findUnique({ where: { id: row.id }, select: { id: true } });
      if (still) {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "續約草稿刪除後仍存在",
          detail: `id=${row.id}`,
          rule: "delete-renewal-draft-gone",
        });
        continue;
      }
      const again = await applications.openRenewalDraft(actor, contractId, row.categoryId, null);
      if (!again?.id) {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "刪續約草稿後無法再開",
          detail: `contractId=${contractId}`,
          rule: "reopen-renewal-draft",
        });
        continue;
      }
      result.passed += 1;
    } catch (error) {
      push({
        severity: "high",
        card,
        email: row.createdBy.email,
        applicationNo: row.applicationNo,
        title: "續約草稿刪改劇本失敗",
        detail: errMessage(error),
        rule: "renewal-wrong-draft-flow",
      });
    }
  }

  // 2) 主流程結束後：退件案應能重建驗證草稿（測申請錯／被退後重來）
  if (applicantDone) {
    const rejected = await prisma.application.findMany({
      where: {
        status: ApplicationStatus.REJECTED,
        createdBy: { email: { startsWith: "team200-" } },
        NOT: { sourceSystem: "renewal" },
      },
      include: {
        createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: SAMPLE_PER_CARD,
    });
    const seenOrgCat = new Set<string>();
    for (const row of rejected) {
      if (!row.createdBy.organizationId) continue;
      const key = `${row.createdBy.organizationId}:${row.categoryId}`;
      if (seenOrgCat.has(key)) continue;
      seenOrgCat.add(key);
      // 若已有同業者同類別非退件案，略過
      const blocking = await prisma.application.findFirst({
        where: {
          organizationId: row.createdBy.organizationId,
          categoryId: row.categoryId,
          status: { not: ApplicationStatus.REJECTED },
          NOT: { sourceSystem: "renewal", status: ApplicationStatus.DRAFT },
        },
        select: { id: true },
      });
      if (blocking) continue;

      result.attempted += 1;
      const actor = actorOf(row.createdBy);
      try {
        const created = await applications.createDraft(actor, row.categoryId);
        const bound = await prisma.contractRecord.findFirst({
          where: { applicationId: created.id },
          select: { id: true },
        });
        if (!bound) {
          push({
            severity: "medium",
            card,
            email: row.createdBy.email,
            applicationNo: created.applicationNo,
            title: "退件後重建草稿但未綁到合約",
            detail: `draft=${created.id}`,
            rule: "reject-recreate-bind",
          });
        }
        await applications.deleteDraft(actor, storage, created.id);
        result.passed += 1;
      } catch (error) {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "退件後無法重建驗證草稿",
          detail: errMessage(error),
          rule: "reject-recreate-draft",
        });
      }
    }
  }

  if (!result.attempted) result.skipped = 1;
  return result;
}

/** B. 送出以後要取消：現況應明確拒絕（無撤回 API；deleteDraft 對非草稿應 409） */
async function cardCancelAfterSubmit(push: (item: Finding) => void, storage: ReturnType<typeof createStorage>): Promise<CardResult> {
  const card = "B-cancel-after-submit";
  const result: CardResult = {
    card,
    intent: "送件後要取消／撤回",
    expectation: "deleteDraft 回 4xx；案件狀態不變",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  const rows = await prisma.application.findMany({
    where: {
      status: {
        in: [
          ApplicationStatus.SUBMITTED,
          ApplicationStatus.INITIAL_REVIEW,
          ApplicationStatus.NEED_SUPPLEMENT,
          ApplicationStatus.SUPPLEMENT_REVIEW,
          ApplicationStatus.SECOND_REVIEW,
          ApplicationStatus.FINAL_REVIEW,
          ApplicationStatus.APPROVED,
        ],
      },
      createdBy: { email: { startsWith: "team200-" } },
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: SAMPLE_PER_CARD,
  });
  if (!rows.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of rows) {
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    const before = row.status;
    try {
      await applications.deleteDraft(actor, storage, row.id);
      const after = await prisma.application.findUnique({ where: { id: row.id }, select: { status: true } });
      push({
        severity: "high",
        card,
        email: row.createdBy.email,
        applicationNo: row.applicationNo,
        title: "送件後 deleteDraft 竟成功（應拒絕）",
        detail: `before=${before} after=${after?.status ?? "deleted"}`,
        rule: "no-silent-cancel-after-submit",
      });
    } catch (error) {
      const status = errStatus(error);
      const after = await prisma.application.findUnique({ where: { id: row.id }, select: { status: true } });
      // deleteDraft 明確拒絕即可；並行管理員推進審查造成的狀態變化不算撤回副作用
      if (status !== null && status >= 400 && status < 500) {
        if (after?.status !== before && !/只有草稿可以刪除|INVALID_TRANSITION/.test(errMessage(error))) {
          push({
            severity: "high",
            card,
            email: row.createdBy.email,
            applicationNo: row.applicationNo,
            title: "拒絕撤回後狀態仍被改動",
            detail: `before=${before} after=${after?.status} err=${errMessage(error)}`,
            rule: "status-stable-on-cancel-reject",
          });
          continue;
        }
        result.passed += 1;
      } else {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "送件後取消未回明確 4xx",
          detail: errMessage(error),
          rule: "cancel-must-4xx",
        });
      }
    }
  }
  return result;
}

/** C. 不完整送件應擋 */
async function cardIncompleteSubmit(push: (item: Finding) => void): Promise<CardResult> {
  const card = "C-incomplete-submit";
  const result: CardResult = {
    card,
    intent: "故意送不完整草稿",
    expectation: "submitApplication 驗證失敗／4xx；維持 DRAFT",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  const env = getEnv();
  const drafts = await prisma.application.findMany({
    where: {
      status: ApplicationStatus.DRAFT,
      createdBy: { email: { startsWith: "team200-" } },
      sourceSystem: "renewal",
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
    },
    take: SAMPLE_PER_CARD,
  });
  if (!drafts.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of drafts) {
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    try {
      // 清掉聲明與描述後硬送
      const patched = await applications.updateDraft(actor, row.id, {
        expectedVersion: row.version,
        declarationAccepted: false,
        applicationDescription: "",
      });
      try {
        await applications.submitApplication(env, actor, row.id, patched.version, randomUUID());
        const after = await prisma.application.findUnique({ where: { id: row.id }, select: { status: true } });
        if (after?.status !== ApplicationStatus.DRAFT) {
          push({
            severity: "high",
            card,
            email: row.createdBy.email,
            applicationNo: row.applicationNo,
            title: "不完整草稿竟送件成功",
            detail: `status=${after?.status}`,
            rule: "incomplete-must-block",
          });
        } else {
          result.passed += 1;
        }
      } catch (error) {
        const after = await prisma.application.findUnique({ where: { id: row.id }, select: { status: true } });
        if (after?.status !== ApplicationStatus.DRAFT) {
          push({
            severity: "high",
            card,
            email: row.createdBy.email,
            applicationNo: row.applicationNo,
            title: "擋下送件後狀態卻離開 DRAFT",
            detail: `status=${after?.status} err=${errMessage(error)}`,
            rule: "incomplete-stay-draft",
          });
        } else {
          result.passed += 1;
        }
      }
    } catch (error) {
      push({
        severity: "medium",
        card,
        email: row.createdBy.email,
        applicationNo: row.applicationNo,
        title: "不完整送件劇本前置失敗",
        detail: errMessage(error),
        rule: "incomplete-setup",
      });
    }
  }
  return result;
}

/** D. 過期 expectedVersion */
async function cardStaleVersion(push: (item: Finding) => void): Promise<CardResult> {
  const card = "D-stale-version";
  const result: CardResult = {
    card,
    intent: "用舊 version 存檔",
    expectation: "409 VERSION_CONFLICT；資料不被舊寫入覆蓋",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  const drafts = await prisma.application.findMany({
    where: {
      status: ApplicationStatus.DRAFT,
      createdBy: { email: { startsWith: "team200-" } },
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
    },
    take: SAMPLE_PER_CARD,
  });
  if (!drafts.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of drafts) {
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    const marker = `chaos-stale-${Date.now()}`;
    try {
      await applications.updateDraft(actor, row.id, {
        expectedVersion: Math.max(0, row.version - 1),
        applicationDescription: marker,
      });
      const after = await prisma.application.findUnique({
        where: { id: row.id },
        select: { applicationDescription: true, version: true },
      });
      if (after?.applicationDescription === marker) {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "過期 version 仍寫入成功",
          detail: `version before=${row.version} after=${after.version}`,
          rule: "stale-version-must-409",
        });
      } else {
        // 沒丟錯但也沒寫入？仍算異常
        push({
          severity: "medium",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "過期 version 未拋錯也未寫入（行為含糊）",
          detail: `desc=${after?.applicationDescription ?? ""}`,
          rule: "stale-version-ambiguous",
        });
      }
    } catch (error) {
      const status = errStatus(error);
      if (status === 409) result.passed += 1;
      else {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "過期 version 未回 409",
          detail: errMessage(error),
          rule: "stale-version-must-409",
        });
      }
    }
  }
  return result;
}

/** E. 同一 requestId 重送送件（冪等） */
async function cardDuplicateRequestId(push: (item: Finding) => void): Promise<CardResult> {
  const card = "E-dup-request-id";
  const result: CardResult = {
    card,
    intent: "同一 requestId 重送送件",
    expectation: "第二次冪等回放或明確衝突；不雙寫事件",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  const env = getEnv();
  // 找剛送件的案，用已存在的 SUBMIT requestId 再呼叫一次不可行；改對 DRAFT 完整案做雙送
  // 這裡改驗：已送件案件再 submit → 應 409
  const submitted = await prisma.application.findMany({
    where: {
      status: { in: [ApplicationStatus.SUBMITTED, ApplicationStatus.INITIAL_REVIEW, ApplicationStatus.APPROVED] },
      createdBy: { email: { startsWith: "team200-" } },
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
      events: { where: { action: "SUBMIT" }, orderBy: { createdAt: "asc" }, take: 1 },
    },
    take: SAMPLE_PER_CARD,
  });
  if (!submitted.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of submitted) {
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    const requestId = row.events[0]?.requestId ?? randomUUID();
    const eventsBefore = await prisma.applicationEvent.count({ where: { applicationId: row.id } });
    try {
      await applications.submitApplication(env, actor, row.id, row.version, requestId);
      const eventsAfter = await prisma.applicationEvent.count({ where: { applicationId: row.id } });
      if (eventsAfter > eventsBefore + 0) {
        // 若狀態仍不變且事件沒多，算冪等；若多了算失敗
        if (eventsAfter > eventsBefore) {
          push({
            severity: "high",
            card,
            email: row.createdBy.email,
            applicationNo: row.applicationNo,
            title: "非草稿重送產生額外事件",
            detail: `events ${eventsBefore}→${eventsAfter}`,
            rule: "no-extra-submit-events",
          });
          continue;
        }
      }
      result.passed += 1;
    } catch (error) {
      const status = errStatus(error);
      const eventsAfter = await prisma.applicationEvent.count({ where: { applicationId: row.id } });
      if (eventsAfter !== eventsBefore) {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "重送失敗卻寫入事件",
          detail: `events ${eventsBefore}→${eventsAfter} err=${errMessage(error)}`,
          rule: "failed-submit-no-event",
        });
      } else if (status !== null && status >= 400 && status < 500) {
        result.passed += 1;
      } else {
        push({
          severity: "medium",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "非草稿重送未回明確 4xx",
          detail: errMessage(error),
          rule: "resubmit-must-4xx",
        });
      }
    }
  }
  return result;
}

/**
 * F. 逾期未繳 → VOID
 * 只在業者主流程結束後執行，且只動「仍為 PENDING、且該業者已無進行中申請」的殘單，避免誤殺主路徑。
 */
async function cardOverdueVoid(push: (item: Finding) => void, applicantDone: boolean): Promise<CardResult> {
  const card = "F-overdue-void";
  const result: CardResult = {
    card,
    intent: "匯款單逾期不繳",
    expectation: "expireOverduePayments 後變 VOID",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  if (!applicantDone) {
    result.skipped = 1;
    return result;
  }
  const pending = await prisma.paymentRecord.findMany({
    where: {
      status: "PENDING",
      organization: { users: { some: { email: { startsWith: "team200-" } } } },
    },
    include: { organization: { include: { users: { where: { role: UserRole.APPLICANT }, take: 1 } } } },
    take: Math.min(3, SAMPLE_PER_CARD),
  });
  if (!pending.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of pending) {
    const email = row.organization.users[0]?.email ?? "team200-unknown";
    const openApp = await prisma.application.count({
      where: {
        organizationId: row.organizationId,
        status: {
          in: [
            ApplicationStatus.DRAFT,
            ApplicationStatus.SUBMITTED,
            ApplicationStatus.INITIAL_REVIEW,
            ApplicationStatus.NEED_SUPPLEMENT,
            ApplicationStatus.SUPPLEMENT_REVIEW,
            ApplicationStatus.SECOND_REVIEW,
            ApplicationStatus.FINAL_REVIEW,
          ],
        },
      },
    });
    if (openApp > 0) {
      result.skipped += 1;
      continue;
    }
    result.attempted += 1;
    try {
      await prisma.paymentRecord.update({
        where: { id: row.id },
        data: { dueAt: new Date(Date.now() - 60_000) },
      });
      await payments.expireOverduePayments(new Date());
      const again = await prisma.paymentRecord.findUnique({ where: { id: row.id }, select: { status: true } });
      if (again?.status === "VOID") result.passed += 1;
      else {
        push({
          severity: "high",
          card,
          email,
          title: "逾期付款未變 VOID",
          detail: `paymentId=${row.id} status=${again?.status}`,
          rule: "overdue-must-void",
        });
      }
    } catch (error) {
      push({
        severity: "high",
        card,
        email,
        title: "逾期作廢劇本失敗",
        detail: errMessage(error),
        rule: "overdue-void-flow",
      });
    }
  }
  if (!result.attempted && !result.skipped) result.skipped = 1;
  return result;
}

/** G. 續約草稿丟著不送：不應鎖死同類別（若有可建名額應可建；至少列表不炸） */
async function cardRenewalDraftAbandon(push: (item: Finding) => void): Promise<CardResult> {
  const card = "G-renewal-draft-abandon";
  const result: CardResult = {
    card,
    intent: "續約草稿開了不送",
    expectation: "會員申請列表可讀；續約 DRAFT 不佔驗證方案名額邏輯不炸",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  const renewals = await prisma.application.findMany({
    where: {
      status: ApplicationStatus.DRAFT,
      sourceSystem: "renewal",
      createdBy: { email: { startsWith: "team200-" } },
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
    },
    take: SAMPLE_PER_CARD,
  });
  if (!renewals.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of renewals) {
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    try {
      const list = await applications.listApplications(actor, { page: 1, pageSize: 50 });
      if (!Array.isArray(list.items)) {
        push({
          severity: "high",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "有續約草稿時申請列表異常",
          detail: "items 非陣列",
          rule: "list-with-renewal-draft",
        });
        continue;
      }
      result.passed += 1;
    } catch (error) {
      push({
        severity: "high",
        card,
        email: row.createdBy.email,
        applicationNo: row.applicationNo,
        title: "有續約草稿時申請列表失敗",
        detail: errMessage(error),
        rule: "list-with-renewal-draft",
      });
    }
  }
  return result;
}

/** H. 亂改已核定案內容 */
async function cardEditApproved(push: (item: Finding) => void): Promise<CardResult> {
  const card = "H-edit-approved";
  const result: CardResult = {
    card,
    intent: "已核定還想改表單",
    expectation: "updateDraft 拒絕；狀態不變",
    attempted: 0,
    passed: 0,
    skipped: 0,
  };
  const rows = await prisma.application.findMany({
    where: {
      status: ApplicationStatus.APPROVED,
      createdBy: { email: { startsWith: "team200-" } },
    },
    include: {
      createdBy: { select: { id: true, email: true, role: true, organizationId: true, displayName: true, isActive: true } },
    },
    take: SAMPLE_PER_CARD,
  });
  if (!rows.length) {
    result.skipped = 1;
    return result;
  }
  for (const row of rows) {
    result.attempted += 1;
    const actor = actorOf(row.createdBy);
    try {
      await applications.updateDraft(actor, row.id, {
        expectedVersion: row.version,
        applicationDescription: "chaos-edit-approved",
      });
      push({
        severity: "high",
        card,
        email: row.createdBy.email,
        applicationNo: row.applicationNo,
        title: "已核定案竟可 updateDraft",
        detail: `applicationId=${row.id}`,
        rule: "approved-immutable",
      });
    } catch (error) {
      const status = errStatus(error);
      if (status !== null && status >= 400 && status < 500) result.passed += 1;
      else {
        push({
          severity: "medium",
          card,
          email: row.createdBy.email,
          applicationNo: row.applicationNo,
          title: "改核定案未回明確 4xx",
          detail: errMessage(error),
          rule: "approved-edit-4xx",
        });
      }
    }
  }
  return result;
}

async function runPass(applicantDone: boolean, seen: Set<string>) {
  const storage = createStorage(path.resolve(repoRoot(), getEnv().UPLOAD_ROOT));
  const findings: Finding[] = [];
  const push = (item: Finding) => {
    const key = findingKey(item);
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(item);
  };

  const cards: CardResult[] = [];
  // 非破壞：可與主路徑並行
  cards.push(await cardCancelAfterSubmit(push, storage));
  cards.push(await cardDuplicateRequestId(push));
  cards.push(await cardEditApproved(push));
  cards.push(await cardStaleVersion(push));
  cards.push(await cardIncompleteSubmit(push));
  cards.push(await cardRenewalDraftAbandon(push));
  // 可能改資料：續約草稿刪改安全；退件重建／逾期作廢等主流程結束
  cards.push(await cardWrongDraft(storage, push, applicantDone));
  cards.push(await cardOverdueVoid(push, applicantDone));

  const attempted = cards.reduce((sum, row) => sum + row.attempted, 0);
  const passed = cards.reduce((sum, row) => sum + row.passed, 0);
  return { findings, cards, attempted, passed };
}

async function main() {
  getEnv();
  const timeoutMs = Number(process.env.CHAOS_E2E_TIMEOUT_MS ?? 180 * 60_000);
  const pollMs = Number(process.env.CHAOS_E2E_POLL_MS ?? 10_000);
  const started = Date.now();
  const seen = new Set<string>();
  const allFindings: Finding[] = [];
  let lastCards: CardResult[] = [];
  let totals = { attempted: 0, passed: 0 };
  console.info(`混沌隊啟動（目標 ${TARGET} 帳，每卡抽樣 ${SAMPLE_PER_CARD}）。報告=${REPORT_PATH}`);

  const renewalWaitMs = Number(process.env.CHAOS_E2E_RENEWAL_WAIT_MS ?? 10 * 60_000);
  let waitingRenewalsSince: number | null = null;
  while (true) {
    const status = await readStatus();
    const vendors = await teamVendors();
    const finished = await applicantFinished(status);
    const renewalDrafts = await prisma.application.count({
      where: { status: ApplicationStatus.DRAFT, sourceSystem: "renewal", createdBy: { email: { startsWith: "team200-" } } },
    });
    // 主流程結束後等劇情隊開出續約草稿，才做 A／C／D／G
    const readyForDestructive = finished && (renewalDrafts >= 5 || (waitingRenewalsSince !== null && Date.now() - waitingRenewalsSince > renewalWaitMs));
    if (finished && waitingRenewalsSince === null) waitingRenewalsSince = Date.now();

    const pass = await runPass(readyForDestructive, seen);
    allFindings.push(...pass.findings);
    lastCards = pass.cards;
    totals = { attempted: pass.attempted, passed: pass.passed };
    const stats = {
      vendors: vendors.length,
      attempted: totals.attempted,
      passed: totals.passed,
      findings: allFindings.length,
      renewalDrafts,
    };
    await writeReport(allFindings, lastCards, stats, status);
    console.info(
      `[chaos] vendors=${vendors.length} pass=${totals.passed}/${totals.attempted} findings=${allFindings.length} phase=${status.phase ?? "—"} finished=${finished} renewDrafts=${renewalDrafts} destructive=${readyForDestructive}`,
    );

    if (readyForDestructive && vendors.length >= TARGET) {
      const final = await runPass(true, seen);
      allFindings.push(...final.findings);
      lastCards = final.cards;
      totals = { attempted: final.attempted, passed: final.passed };
      await writeReport(
        allFindings,
        lastCards,
        { vendors: vendors.length, ...totals, findings: allFindings.length, renewalDrafts },
        await readStatus(),
      );
      console.info(`混沌隊終輪完成。findings=${allFindings.length}`);
      break;
    }
    if (Date.now() - started > timeoutMs) {
      console.info(`混沌隊逾時結束。findings=${allFindings.length}`);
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
      await writeFile(REPORT_PATH, `# 混沌隊失敗\n\n${error instanceof Error ? error.message : String(error)}\n`, "utf8");
    } catch {
      // ignore
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
