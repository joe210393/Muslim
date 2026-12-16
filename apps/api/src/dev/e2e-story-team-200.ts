/**
 * 第四隊：劇情內容設定＋線上測驗作答＋續約／續約提醒。
 *
 *   MAIL_DRIVER=console STORY_E2E_TIMEOUT_MS=10800000 pnpm --filter @mf/api exec tsx src/dev/e2e-story-team-200.ts
 *
 * 報告：tmp/e2e-story-200-report.md
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { CONTRACT_TERM_DAYS, isContractRenewalDue } from "@mf/contracts";
import { ContentSlot, EditorialKind, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { getEnv, repoRoot } from "../config/env";
import type { SessionActor } from "../middleware/auth";
import * as content from "../modules/platform/content";
import * as contracts from "../modules/platform/contracts";
import * as operation from "../modules/platform/operation-settings";
import * as quizMail from "../modules/training/quiz-mail";
import * as training from "../modules/training/service";
import { ensureRenewalNotices } from "../modules/notifications/desk";

const STATUS_PATH = path.resolve(repoRoot(), "tmp/e2e-team200-status.json");
const REPORT_PATH = path.resolve(repoRoot(), "tmp/e2e-story-200-report.md");
const TARGET = Number(process.env.STORY_E2E_TARGET_VENDORS ?? 200);
const RENEWAL_SAMPLE = Number(process.env.STORY_E2E_RENEWAL_SAMPLE ?? 40);
const QUIZ_ONLINE_ORGS = Number(process.env.STORY_E2E_ONLINE_QUIZ_ORGS ?? 25);

type StatusFile = {
  phase?: string;
  accounts?: Array<{ email?: string; step?: string }>;
};

type Stats = {
  storyUpdated: number;
  quizMailCompleted: number;
  quizMailPassed: number;
  quizCertIssued: number;
  courseQuizFixed: number;
  onlineInvitesSent: number;
  renewalsBackdated: number;
  renewalNotices: number;
  renewed: number;
  notRenewed: number;
  renewalDrafts: number;
  errors: string[];
  notes: string[];
};

function actorOf(user: { id: string; email: string; role: UserRole; organizationId: string | null; displayName: string; isActive?: boolean }): SessionActor {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    displayName: user.displayName,
    isActive: user.isActive ?? true,
  };
}

async function readStatus(): Promise<StatusFile> {
  try {
    return JSON.parse(await readFile(STATUS_PATH, "utf8")) as StatusFile;
  } catch {
    return {};
  }
}

function extractQuizToken(body: string): string | null {
  const match = body.match(/\/quiz\/([A-Za-z0-9\-_]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function writeReport(stats: Stats, status: StatusFile) {
  const lines = [
    `# 劇情／測驗／續約隊報告（team200）`,
    "",
    `更新時間：${new Date().toISOString()}`,
    "",
    `## 總結`,
    "",
    `- 劇情內容更新：${stats.storyUpdated}`,
    `- 測驗信作答／及格／發證：${stats.quizMailCompleted}／${stats.quizMailPassed}／${stats.quizCertIssued}`,
    `- 課程測驗補答及格：${stats.courseQuizFixed}`,
    `- 業者線上邀測驗：${stats.onlineInvitesSent}`,
    `- 續約回填／提醒信／已續約／未續約／續約草稿：${stats.renewalsBackdated}／${stats.renewalNotices}／${stats.renewed}／${stats.notRenewed}／${stats.renewalDrafts}`,
    `- 業者隊 phase：${status.phase ?? "—"}`,
    "",
    `## 備註`,
    "",
    ...(stats.notes.slice(-40).map((item) => `- ${item}`)),
    "",
    `## 錯誤`,
    "",
    ...(stats.errors.length ? stats.errors.slice(-40).map((item) => `- ${item}`) : ["- （無）"]),
    "",
  ];
  await mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await writeFile(REPORT_PATH, `${lines.join("\n")}\n`, "utf8");
}

async function setupStory(admin: SessionActor, stats: Stats) {
  await content.ensureContent();
  const site = await content.adminSite(admin);
  const stamp = new Date().toISOString().slice(0, 10);
  const targetSlots = new Set<ContentSlot>([
    ContentSlot.HOME_BANNER,
    ContentSlot.HOME_HERO,
    ContentSlot.TRAINING,
    ContentSlot.VERIFICATION,
    ContentSlot.FAQ,
  ]);
  for (const row of site) {
    if (!targetSlots.has(row.slot as ContentSlot)) continue;
    try {
      const bodyBase = String(row.body || "").replace(/\n\n【劇情隊】[\s\S]*$/, "");
      await content.updateSite(admin, row.slot as ContentSlot, {
        expectedVersion: Number(row.version) || 1,
        eyebrow: row.eyebrow || "劇情",
        title: row.title.includes("（劇情") ? row.title : `${row.title}（劇情 ${stamp}）`,
        subtitle: row.subtitle || "E2E 劇情隊更新",
        body: `${bodyBase}\n\n【劇情隊】本輪已注入續約提醒與線上測驗情境說明（${stamp}）。`.slice(0, 4000),
        ctaLabel: row.ctaLabel || "了解更多",
        ctaHref: row.ctaHref || "/verification",
        secondaryCtaLabel: row.secondaryCtaLabel || "",
        secondaryCtaHref: row.secondaryCtaHref || "",
        youtubeUrl: row.youtubeUrl || "",
        isPublished: true,
      });
      stats.storyUpdated += 1;
      stats.notes.push(`已更新站台 ${row.slot}`);
    } catch (error) {
      stats.errors.push(`更新站台 ${row.slot}：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  try {
    await content.createEntry(admin, {
      kind: EditorialKind.NEWS,
      slug: `e2e-renewal-story-${stamp.replaceAll("-", "")}`,
      groupLabel: "",
      title: "【劇情】驗證效期將屆，請留意續約提醒",
      summary: "系統會在到期前依設定天數寄出續約提醒，業者可登記已續約或未續約。",
      body: "本則由 E2E 劇情隊建立，用來驗證最新消息發布、續約提醒文案與前台列表。正式環境請改為甲方核定內容。",
      note: "E2E only",
      youtubeUrl: "",
      publishedOn: stamp,
      sortOrder: 0,
      isPublished: true,
    });
    stats.storyUpdated += 1;
    stats.notes.push("已新增續約劇情最新消息");
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (!/Unique constraint|已存在|重複/.test(msg)) stats.errors.push(`新增 NEWS：${msg}`);
    else stats.notes.push("續約劇情最新消息已存在，略過");
  }

  try {
    await content.createEntry(admin, {
      kind: EditorialKind.FAQ,
      slug: `e2e-online-quiz-${stamp.replaceAll("-", "")}`,
      groupLabel: "訓練",
      title: "線上測驗連結怎麼用？",
      summary: "",
      body: "收到測驗信後開啟連結，輸入信箱與姓名即可作答；通過後管理員可核發訓練證書。本則為 E2E 劇情隊建立。",
      note: "E2E only",
      youtubeUrl: "",
      publishedOn: null,
      sortOrder: 90,
      isPublished: true,
    });
    stats.storyUpdated += 1;
    stats.notes.push("已新增線上測驗 FAQ");
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (!/Unique constraint|已存在|重複/.test(msg)) stats.errors.push(`新增 FAQ：${msg}`);
    else stats.notes.push("線上測驗 FAQ 已存在，略過");
  }

  try {
    const setting = await operation.getOperationSetting();
    await operation.saveOperationSetting(admin, {
      expectedVersion: setting.version,
      renewalReminderDays: 60,
    });
    stats.notes.push("續約提醒天數確認為 60");
  } catch (error) {
    stats.errors.push(`續約提醒設定：${error instanceof Error ? error.message : String(error)}`);
  }
}

async function completeQuizMailInvites(admin: SessionActor, stats: Stats) {
  const jobs = await prisma.notificationJob.findMany({
    where: { type: "QUIZ_INVITE", body: { contains: "/quiz/" } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  for (const job of jobs) {
    const token = extractQuizToken(job.body);
    const email = job.recipientEmail;
    if (!token || !email) continue;
    const invite = await prisma.quizMailInvite.findFirst({
      where: { recipientEmail: email.toLowerCase(), submittedAt: null },
      orderBy: { createdAt: "desc" },
    });
    // 即使找不到未交卷，也可能已作答；略過已交卷
    if (!invite) continue;
    try {
      await quizMail.publicQuizMailEnter(token, { email });
      const started = await quizMail.publicQuizMailStart(token, {
        email,
        nameZh: "劇情學員",
        nameEn: "Story Learner",
      });
      const ids = (started.questions ?? []).map((q: { id: string }) => q.id);
      const rows = await prisma.courseQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, correctIndex: true } });
      const correct = new Map(rows.map((item) => [item.id, item.correctIndex]));
      const answers = ids.map((id) => ({ questionId: id, selectedIndex: correct.get(id) ?? 0 }));
      const result = await quizMail.publicQuizMailSubmit(token, { email, answers });
      stats.quizMailCompleted += 1;
      if (result.passed) stats.quizMailPassed += 1;
      stats.notes.push(`測驗信 ${email} passed=${result.passed} correct=${result.correctCount}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes("已交卷") && !msg.includes("已過期")) stats.errors.push(`測驗信 ${email}：${msg}`);
    }
  }

  const passed = await prisma.quizMailInvite.findMany({
    where: { passed: true, submittedAt: { not: null }, certificateIssuedAt: null },
    take: 80,
    orderBy: { submittedAt: "asc" },
    include: { createdBy: true },
  });
  for (const invite of passed) {
    try {
      // 業者寄出的線上邀約須由該業者核發；管理員寄出的由 admin 核發
      const issuer =
        invite.createdBy && invite.createdBy.role === UserRole.APPLICANT ? actorOf(invite.createdBy) : admin;
      await quizMail.issueQuizMailCertificate(issuer, invite.id);
      stats.quizCertIssued += 1;
    } catch (error) {
      stats.errors.push(`測驗發證 ${invite.recipientEmail}：${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

async function fixCourseQuizzes(stats: Stats) {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      status: "CONFIRMED",
      quizPassedAt: null,
      user: { email: { startsWith: "team200-" } },
    },
    include: { user: true, course: true },
    take: 80,
  });
  for (const enrollment of enrollments) {
    try {
      const actor = actorOf(enrollment.user);
      // 線上須先有足夠觀看秒數
      if (enrollment.course.delivery === "ONLINE") {
        await training.recordWatch(actor, enrollment.id, {
          expectedVersion: enrollment.version,
          watchedSeconds: Math.max(enrollment.watchedSeconds, (enrollment.course.durationMinutes || 60) * 60),
        }).catch(() => undefined);
      }
      const started = await training.startCourseQuiz(actor, enrollment.id);
      const ids = (started.questions ?? []).map((q: { id: string }) => q.id);
      const rows = await prisma.courseQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, correctIndex: true } });
      const correct = new Map(rows.map((item) => [item.id, item.correctIndex]));
      const answers = ids.map((id) => ({ questionId: id, selectedIndex: correct.get(id) ?? 0 }));
      const result = await training.submitCourseQuiz(actor, enrollment.id, { attemptId: started.attemptId, answers });
      if (result.passed) {
        stats.courseQuizFixed += 1;
        stats.notes.push(`課程測驗及格 ${enrollment.user.email} ${enrollment.course.title}`);
      } else {
        stats.errors.push(`課程測驗未及格 ${enrollment.user.email} correct=${result.correctCount}`);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes("已通過測驗")) stats.errors.push(`課程測驗 ${enrollment.user.email}：${msg}`);
    }
  }
}

async function sendApplicantOnlineQuizzes(stats: Stats) {
  const paidUsers = await prisma.user.findMany({
    where: {
      role: UserRole.APPLICANT,
      email: { startsWith: "team200-" },
      organization: { payments: { some: { status: "PAID", kind: "VERIFICATION" } } },
    },
    include: { organization: true },
    orderBy: { email: "asc" },
    take: QUIZ_ONLINE_ORGS,
  });
  for (const user of paidUsers) {
    try {
      const learner = `learner-${user.email.split("@")[0]}@example.test`;
      const sent = await quizMail.sendQuizMailInvites(actorOf(user), {
        emails: [learner],
        drawCount: 5,
        passCount: 3,
        track: "BASIC",
        wizardCardId: "kitchen",
      });
      stats.onlineInvitesSent += 1;
      const url = sent.items?.[0]?.demoInviteUrl;
      const token = url ? extractQuizToken(url) : null;
      if (!token) continue;
      await quizMail.publicQuizMailEnter(token, { email: learner });
      const started = await quizMail.publicQuizMailStart(token, {
        email: learner,
        nameZh: "公司學員",
        nameEn: "Company Learner",
      });
      const ids = (started.questions ?? []).map((q: { id: string }) => q.id);
      const rows = await prisma.courseQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, correctIndex: true } });
      const correct = new Map(rows.map((item) => [item.id, item.correctIndex]));
      const answers = ids.map((id) => ({ questionId: id, selectedIndex: correct.get(id) ?? 0 }));
      const result = await quizMail.publicQuizMailSubmit(token, { email: learner, answers });
      stats.quizMailCompleted += 1;
      if (result.passed) stats.quizMailPassed += 1;
      stats.notes.push(`業者線上邀測 ${user.email} → ${learner} passed=${result.passed}`);
    } catch (error) {
      stats.errors.push(`業者線上邀測 ${user.email}：${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

async function driveRenewals(stats: Stats) {
  const signed = await prisma.contractRecord.findMany({
    where: {
      status: "SIGNED",
      signedAt: { not: null },
      organization: { users: { some: { email: { startsWith: "team200-" } } } },
    },
    include: {
      organization: { include: { users: { where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" } }, take: 1 } } },
    },
    orderBy: { createdAt: "asc" },
  });
  if (signed.length < 20) return;

  const reminderDays = (await operation.getOperationSetting()).renewalReminderDays;
  const needBackdate = signed
    .filter((row) => row.signedAt && !isContractRenewalDue(row.signedAt.toISOString(), new Date(), reminderDays))
    .slice(0, RENEWAL_SAMPLE);

  if (needBackdate.length) {
    const daysAgo = CONTRACT_TERM_DAYS - Math.min(45, Math.max(15, reminderDays - 10));
    const backdated = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
    await prisma.contractRecord.updateMany({
      where: { id: { in: needBackdate.map((row) => row.id) } },
      data: { signedAt: backdated },
    });
    stats.renewalsBackdated += needBackdate.length;
    stats.notes.push(`已回填 ${needBackdate.length} 份合約 signedAt → ${backdated.toISOString()}（剩餘約 ${CONTRACT_TERM_DAYS - daysAgo} 天）`);
  }

  await ensureRenewalNotices();
  const notices = await prisma.notificationJob.count({
    where: { type: "RENEWAL", recipientEmail: { contains: "team200-" } },
  });
  stats.renewalNotices = notices;

  const due = await prisma.contractRecord.findMany({
    where: {
      status: "SIGNED",
      signedAt: { not: null },
      organization: { users: { some: { email: { startsWith: "team200-" } } } },
    },
    include: {
      organization: { include: { users: { where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" } }, take: 1 } } },
    },
    orderBy: { createdAt: "asc" },
    take: RENEWAL_SAMPLE,
  });

  let i = 0;
  for (const contract of due) {
    if (!contract.signedAt || !isContractRenewalDue(contract.signedAt.toISOString(), new Date(), reminderDays)) continue;
    const user = contract.organization.users[0];
    if (!user) continue;
    const decision = i % 4 === 0 ? "NOT_RENEWED" : "RENEWED";
    i += 1;
    try {
      const saved = await contracts.recordRenewal(actorOf(user), contract.id, {
        decision,
        expectedVersion: contract.version,
      });
      if (decision === "RENEWED") {
        stats.renewed += 1;
        if (saved.renewalApplicationId) stats.renewalDrafts += 1;
        stats.notes.push(`續約 ${user.email} ${contract.contractNo} → ${saved.renewalApplicationNo ?? saved.renewalNote ?? "ok"}`);
      } else {
        stats.notRenewed += 1;
        stats.notes.push(`未續約 ${user.email} ${contract.contractNo}`);
      }
    } catch (error) {
      stats.errors.push(`續約 ${user.email} ${contract.contractNo}：${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

async function applicantFinished(status: StatusFile) {
  if (status.phase === "finished") return true;
  const accounts = status.accounts ?? [];
  if (accounts.length < TARGET) return false;
  return accounts.every((row) => row.step === "done" || row.step === "failed");
}

async function main() {
  getEnv();
  const timeoutMs = Number(process.env.STORY_E2E_TIMEOUT_MS ?? 180 * 60_000);
  const pollMs = Number(process.env.STORY_E2E_POLL_MS ?? 6_000);
  const adminUser = await prisma.user.findUnique({ where: { email: "admin@example.test" } });
  if (!adminUser) throw new Error("找不到 admin@example.test");
  const admin = actorOf(adminUser);
  const stats: Stats = {
    storyUpdated: 0,
    quizMailCompleted: 0,
    quizMailPassed: 0,
    quizCertIssued: 0,
    courseQuizFixed: 0,
    onlineInvitesSent: 0,
    renewalsBackdated: 0,
    renewalNotices: 0,
    renewed: 0,
    notRenewed: 0,
    renewalDrafts: 0,
    errors: [],
    notes: [],
  };
  console.info(`劇情隊啟動。報告=${REPORT_PATH}`);
  await setupStory(admin, stats);
  await writeReport(stats, await readStatus());

  const started = Date.now();
  let onlineSent = false;
  let renewalsDone = false;
  let renewalDraftPass = false;
  let storyRetried = false;

  while (true) {
    const status = await readStatus();
    if (!storyRetried && stats.storyUpdated < 5) {
      await setupStory(admin, stats);
      storyRetried = true;
    }
    await completeQuizMailInvites(admin, stats);
    await fixCourseQuizzes(stats);

    const vendors = await prisma.user.count({ where: { role: UserRole.APPLICANT, email: { startsWith: "team200-" } } });
    const paidCount = await prisma.paymentRecord.count({ where: { status: "PAID", kind: "VERIFICATION" } });
    if (!onlineSent && paidCount >= 30) {
      const existingOnline = await prisma.quizMailInvite.count({
        where: { recipientEmail: { startsWith: "learner-team200-" } },
      });
      if (existingOnline >= QUIZ_ONLINE_ORGS) {
        onlineSent = true;
        stats.onlineInvitesSent = Math.max(stats.onlineInvitesSent, existingOnline);
      } else {
        await sendApplicantOnlineQuizzes(stats);
        onlineSent = true;
      }
    }

    const finished = await applicantFinished(status);
    // 等業者主流程結束再動續約，避免把仍需 SIGNED 的合約提早改成 RENEWED／NOT_RENEWED
    if (!renewalsDone && finished && vendors >= TARGET) {
      const signedCount = await prisma.contractRecord.count({
        where: { status: "SIGNED", signedAt: { not: null }, organization: { users: { some: { email: { startsWith: "team200-" } } } } },
      });
      if (signedCount >= 40) {
        await driveRenewals(stats);
        renewalsDone = true;
      }
    }
    if (!renewalDraftPass && renewalsDone) {
      const approved = await prisma.application.count({
        where: { status: "APPROVED", createdBy: { email: { startsWith: "team200-" } } },
      });
      if (approved >= 40) {
        // 核定後再跑一輪，讓「已續約」能開出續約草稿
        await driveRenewals(stats);
        renewalDraftPass = true;
      }
    }

    await writeReport(stats, status);
    console.info(
      `[story] story=${stats.storyUpdated} quizDone=${stats.quizMailCompleted}/${stats.quizMailPassed} courseFix=${stats.courseQuizFixed} renew=${stats.renewed}/${stats.notRenewed} drafts=${stats.renewalDrafts} notices=${stats.renewalNotices} phase=${status.phase ?? "—"}`,
    );

    const quizReady = stats.quizMailCompleted >= 10 || (finished && Date.now() - started > 120_000);
    if (finished && onlineSent && renewalsDone && renewalDraftPass && quizReady && Date.now() - started > 25_000) {
      await completeQuizMailInvites(admin, stats);
      await fixCourseQuizzes(stats);
      await writeReport(stats, await readStatus());
      console.info(`劇情隊結束。errors=${stats.errors.length}`);
      break;
    }
    if (Date.now() - started > timeoutMs) {
      stats.errors.push("劇情隊逾時結束");
      await writeReport(stats, await readStatus());
      console.info("劇情隊逾時結束");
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
      await writeFile(REPORT_PATH, `# 劇情隊失敗\n\n${error instanceof Error ? error.message : String(error)}\n`, "utf8");
    } catch {
      // ignore
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
