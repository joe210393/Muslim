import {
  ErrorCodes,
  INTEGRATION_DEFAULTS,
  PLATFORM_FEATURES,
  STAFF_FEATURES,
  UserRole,
  defaultFeatureEnabled,
  type FeatureToggle,
  type IntegrationWrite,
  type PlatformFeatureKey,
} from "@mf/contracts";
import { prisma } from "@mf/db/server";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";

let pending: Promise<void> | null = null;

export function ensurePlatform(): Promise<void> {
  pending ??= writeDefaults().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

/** 示範專職帳固定權限（與 ensure-demo-switch-accounts／mock 對齊）。 */
const DEMO_STAFF_FEATURE_KEYS: Record<string, readonly string[]> = {
  "accountant@example.test": ["payments.reconcile", "reports.export"],
  "officer.lin@example.test": ["applications.initial_review", "payments.quote", "contracts.issue", "reports.export"],
  "officer.chen@example.test": ["applications.site_review", "applications.decide", "contracts.issue", "reports.export"],
};

async function repairDemoStaffFeatures() {
  const emails = Object.keys(DEMO_STAFF_FEATURE_KEYS);
  const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } });
  for (const user of users) {
    const keys = DEMO_STAFF_FEATURE_KEYS[user.email];
    if (!keys) continue;
    for (const feature of PLATFORM_FEATURES) {
      const enabled = keys.includes(feature.key);
      await prisma.userFeature.upsert({
        where: { userId_featureKey: { userId: user.id, featureKey: feature.key } },
        create: { userId: user.id, featureKey: feature.key, enabled },
        update: { enabled },
      });
    }
  }
}

async function writeDefaults() {
  for (const item of INTEGRATION_DEFAULTS) {
    await prisma.integrationSetting.upsert({
      where: { key: item.key },
      create: { ...item },
      update: {},
    });
  }
  const users = await prisma.user.findMany({ select: { id: true, role: true } });
  for (const user of users) await ensureUserFeatures(user.id, user.role);
  await repairDemoStaffFeatures();
}

export async function ensureUserFeatures(userId: string, role: UserRole) {
  const existing = await prisma.userFeature.findMany({ where: { userId }, select: { featureKey: true, enabled: true } });
  const have = new Set(existing.map((row) => row.featureKey));
  const manageEnabled = existing.some((row) => row.featureKey === "payments.manage" && row.enabled);
  const legacyReviewEnabled = existing.some((row) => row.featureKey === "applications.review" && row.enabled);
  // 已有專屬權限列的帳號（如會計）補新鍵時預設關閉，避免誤開承辦預設的初審／複審。
  const useRoleDefaults = existing.length === 0;
  const missing = PLATFORM_FEATURES.filter((feature) => !have.has(feature.key));
  if (missing.length > 0) {
    await prisma.userFeature.createMany({
      data: missing.map((feature) => {
        // 舊版「方案報價與核帳」單一鍵：有 payments.manage 時補齊報價／核帳。
        const backfillFromManage =
          manageEnabled && (feature.key === "payments.quote" || feature.key === "payments.reconcile");
        // 舊「審查申請」拆成初審／複審。
        const backfillFromReview =
          legacyReviewEnabled
          && (feature.key === "applications.initial_review" || feature.key === "applications.site_review");
        return {
          userId,
          featureKey: feature.key,
          enabled: backfillFromManage || backfillFromReview || (useRoleDefaults && defaultFeatureEnabled(role, feature.key)),
        };
      }),
      skipDuplicates: true,
    });
  }
  // 列已存在但關閉時：若舊 review 仍開，強制補開拆分鍵。
  if (legacyReviewEnabled) {
    for (const key of ["applications.initial_review", "applications.site_review"] as const) {
      await prisma.userFeature.upsert({
        where: { userId_featureKey: { userId, featureKey: key } },
        create: { userId, featureKey: key, enabled: true },
        update: { enabled: true },
      });
    }
  }
}

export async function enabledFeatureKeys(userId: string, role: UserRole): Promise<PlatformFeatureKey[]> {
  await ensureUserFeatures(userId, role);
  const rows = await prisma.userFeature.findMany({ where: { userId, enabled: true } });
  return rows.map((row) => row.featureKey as PlatformFeatureKey);
}

export async function actorHasFeature(actor: SessionActor, featureKey: PlatformFeatureKey) {
  await ensurePlatform();
  const keys = await enabledFeatureKeys(actor.id, actor.role);
  return keys.includes(featureKey);
}

export async function assertFeature(actor: SessionActor, featureKey: PlatformFeatureKey) {
  await ensurePlatform();
  const keys = await enabledFeatureKeys(actor.id, actor.role);
  if (!keys.includes(featureKey)) throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號目前沒有此功能");
}

/** 03 本案作業：沿用 payments.reconcile，不另開合約管理角色。 */
export async function assertCaseReconcile(actor: SessionActor) {
  await assertFeature(actor, "payments.reconcile");
}

export async function assertAnyFeature(actor: SessionActor, featureKeys: readonly PlatformFeatureKey[]) {
  await ensurePlatform();
  const keys = await enabledFeatureKeys(actor.id, actor.role);
  if (!featureKeys.some((key) => keys.includes(key))) {
    throw new ApiError(403, ErrorCodes.FORBIDDEN, "這個帳號目前沒有此功能");
  }
}

export async function assertIntegration(key: "email" | "payment" | "media" | "signature") {
  await ensurePlatform();
  const row = await prisma.integrationSetting.findUnique({ where: { key } });
  if (row && !row.enabled) throw new ApiError(403, ErrorCodes.FORBIDDEN, `${row.label}尚未啟用`);
}

export async function listAccess() {
  await ensurePlatform();
  const [users, features, integrations] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.userFeature.findMany(),
    prisma.integrationSetting.findMany(),
  ]);
  const labels = new Map(STAFF_FEATURES.map((item) => [item.key, item.label]));
  return {
    accounts: users.filter((user) => user.role !== UserRole.APPLICANT).map((user) => ({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role === UserRole.ADMIN ? "ADMIN" : "CASE_OFFICER",
      isActive: user.isActive,
      features: STAFF_FEATURES.map((feature) => ({
        featureKey: feature.key,
        label: labels.get(feature.key) ?? feature.key,
        enabled: features.find((item) => item.userId === user.id && item.featureKey === feature.key)?.enabled ?? false,
      })),
    })),
    integrations: integrations
      .map((item) => ({ key: item.key, label: item.label, provider: item.provider, enabled: item.enabled, note: item.note }))
      .sort((a, b) => a.label.localeCompare(b.label, "zh-Hant")),
  };
}

export async function updateFeature(actor: SessionActor, input: FeatureToggle) {
  await assertFeature(actor, "users.manage");
  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user || user.role === UserRole.APPLICANT) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到員工帳號。業者功能是固定的，不能在這裡調整");
  if (input.featureKey === "users.manage" && !input.enabled) {
    const others = await prisma.userFeature.count({
      where: { featureKey: "users.manage", enabled: true, userId: { not: user.id }, user: { isActive: true } },
    });
    if (others === 0) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "不能關閉最後一個帳號的帳號管理，否則無法再改權限");
  }
  await ensureUserFeatures(user.id, user.role);
  const saved = await prisma.userFeature.update({
    where: { userId_featureKey: { userId: user.id, featureKey: input.featureKey } },
    data: { enabled: input.enabled },
  });
  // 身分（管理員／承辦）只由權限管理明確設定，不因功能開關自動升／降。
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "FEATURE_UPDATE",
      entityType: "UserFeature",
      entityId: saved.id,
      requestId: crypto.randomUUID(),
      safeChanges: { userId: user.id, featureKey: input.featureKey, enabled: input.enabled },
    },
  });
  return { userId: saved.userId, featureKey: saved.featureKey, enabled: saved.enabled };
}

export async function updateIntegration(actor: SessionActor, input: IntegrationWrite) {
  await assertFeature(actor, "integrations.edit");
  const saved = await prisma.integrationSetting.update({
    where: { key: input.key },
    data: { provider: input.provider, enabled: input.enabled, note: input.note },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "INTEGRATION_UPDATE",
      entityType: "IntegrationSetting",
      requestId: crypto.randomUUID(),
      safeChanges: { key: input.key, provider: input.provider, enabled: input.enabled },
    },
  });
  return { key: saved.key, label: saved.label, provider: saved.provider, enabled: saved.enabled, note: saved.note };
}
