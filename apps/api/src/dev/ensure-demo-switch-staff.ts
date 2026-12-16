/**
 * 本機切帳用員工帳（管理員／初審承辦／複審承辦等）。
 * DEMO_MODE 下登入或啟動時可呼叫，缺帳就建、密碼一律重設為 DEMO_PASSWORD。
 */
import { DEMO_PASSWORD, PLATFORM_FEATURES, defaultFeatureEnabled } from "@mf/contracts";
import { UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import bcrypt from "bcryptjs";

export type DemoSwitchStaffSpec = {
  email: string;
  displayName: string;
  role: UserRole;
  features: string[];
};

export function demoSwitchStaffSpecs(): DemoSwitchStaffSpec[] {
  const adminFeatures = PLATFORM_FEATURES
    .filter((item) => defaultFeatureEnabled(UserRole.ADMIN, item.key))
    .map((item) => item.key);
  return [
    {
      email: "admin@example.test",
      displayName: "系統管理員（示範）",
      role: UserRole.ADMIN,
      features: adminFeatures,
    },
    {
      email: "officer.lin@example.test",
      displayName: "承辦人林示範",
      role: UserRole.CASE_OFFICER,
      // 初審承辦：報價＋確認合約＋初審（核帳後可能分派到此人）。
      features: ["applications.initial_review", "payments.quote", "contracts.issue", "reports.export"],
    },
    {
      email: "officer.chen@example.test",
      displayName: "承辦人陳示範",
      role: UserRole.CASE_OFFICER,
      // 複審＋核定／發證＋確認合約（核帳 round-robin 也可能分派到此人）。
      features: ["applications.site_review", "applications.decide", "contracts.issue", "reports.export"],
    },
    {
      email: "accountant@example.test",
      displayName: "會計示範",
      role: UserRole.CASE_OFFICER,
      // 只核帳；不可確認合約、不可被當成驗證承辦分派。
      features: ["payments.reconcile", "reports.export"],
    },
  ];
}

const switchEmailSet = new Set(demoSwitchStaffSpecs().map((item) => item.email));

export function isDemoSwitchStaffEmail(email: string) {
  return switchEmailSet.has(email.trim().toLowerCase());
}

export async function ensureDemoSwitchStaffUser(spec: DemoSwitchStaffSpec) {
  const email = spec.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        displayName: spec.displayName,
        role: spec.role,
        isActive: true,
        passwordHash,
        organizationId: null,
      },
    });
    for (const feature of PLATFORM_FEATURES) {
      const enabled = spec.features.includes(feature.key);
      await prisma.userFeature.upsert({
        where: { userId_featureKey: { userId: existing.id, featureKey: feature.key } },
        create: { userId: existing.id, featureKey: feature.key, enabled },
        update: { enabled },
      });
    }
    return { id: existing.id, email, created: false };
  }
  const user = await prisma.user.create({
    data: {
      email,
      displayName: spec.displayName,
      role: spec.role,
      organizationId: null,
      passwordHash,
      isActive: true,
      features: {
        create: PLATFORM_FEATURES.map((feature) => ({
          featureKey: feature.key,
          enabled: spec.features.includes(feature.key),
        })),
      },
    },
  });
  return { id: user.id, email: user.email, created: true };
}

/** 補齊本機切帳列會用到的員工帳（含林／陳／會計）。 */
export async function ensureDemoSwitchStaffAccounts() {
  const results = [];
  for (const spec of demoSwitchStaffSpecs()) {
    results.push(await ensureDemoSwitchStaffUser(spec));
  }
  return results;
}

/** 登入前：切帳員工用示範密碼則補齊／重設；業者 applicantNNN 亦同。 */
export async function ensureDemoSwitchStaffForLogin(email: string, password: string) {
  if (password !== DEMO_PASSWORD) return;
  const normalized = email.trim().toLowerCase();
  const spec = demoSwitchStaffSpecs().find((item) => item.email === normalized);
  if (spec) {
    await ensureDemoSwitchStaffUser(spec);
    return;
  }
  const applicant = /^applicant(\d{3})@example\.test$/.exec(normalized);
  if (!applicant) return;
  const n = Number(applicant[1]);
  if (!Number.isInteger(n) || n < 1 || n > 200) return;
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const existing = await prisma.user.findUnique({ where: { email: normalized }, select: { id: true } });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash, isActive: true, displayName: `示範業者${n}申請人` },
    });
  }
}
