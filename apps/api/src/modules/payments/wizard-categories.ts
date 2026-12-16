import {
  ErrorCodes,
  defaultPlanWizardCategorySeeds,
  normalizePlanWizardEditableFields,
  planWizardCategoryUpdateSchema,
  planWizardCategoryWriteSchema,
  type PlanWizardCategoryItem,
  type PlanWizardCategoryUpdate,
  type PlanWizardCategoryWrite,
} from "@mf/contracts";
import { Prisma, prisma } from "@mf/db/server";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { assertFeature } from "../platform/access";

function presentCategory(row: {
  id: string;
  slug: string;
  name: string;
  description: string;
  categoryCode: string;
  sortOrder: number;
  isActive: boolean;
  fields: unknown;
  requireKitchenStaff: boolean;
  requireLodgingStaff: boolean;
  version: number;
  updatedAt: Date;
}): PlanWizardCategoryItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    categoryCode: row.categoryCode as PlanWizardCategoryItem["categoryCode"],
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    fields: normalizePlanWizardEditableFields(row.fields),
    requireKitchenStaff: row.requireKitchenStaff,
    requireLodgingStaff: row.requireLodgingStaff,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 空表時灌入示意九卡；已有資料只補齊旅宿客房主管旗標等必要修正。 */
export async function ensurePlanWizardCategories() {
  const count = await prisma.planWizardCategory.count();
  if (count === 0) {
    const seeds = defaultPlanWizardCategorySeeds();
    for (const seed of seeds) {
      await prisma.planWizardCategory.create({
        data: {
          slug: seed.slug,
          name: seed.name,
          description: seed.description,
          categoryCode: seed.categoryCode,
          sortOrder: seed.sortOrder,
          isActive: seed.isActive,
          fields: seed.fields as Prisma.InputJsonValue,
          requireKitchenStaff: seed.requireKitchenStaff,
          requireLodgingStaff: seed.requireLodgingStaff,
        },
      });
    }
    return;
  }
  // 舊種子 hotel 的 requireLodgingStaff 誤為 false，畫面不出客房主管卻仍被 CAT_03 驗證擋下。
  await prisma.planWizardCategory.updateMany({
    where: {
      OR: [{ slug: "hotel" }, { categoryCode: "CAT_03" }],
      requireLodgingStaff: false,
    },
    data: { requireLodgingStaff: true },
  });
}

export async function listWizardCategories(activeOnly = false): Promise<PlanWizardCategoryItem[]> {
  await ensurePlanWizardCategories();
  const rows = await prisma.planWizardCategory.findMany({
    where: activeOnly ? { isActive: true } : undefined,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map(presentCategory);
}

export async function createWizardCategory(actor: SessionActor, input: unknown) {
  await assertFeature(actor, "payments.manage");
  const parsed = planWizardCategoryWriteSchema.parse(input) as PlanWizardCategoryWrite;
  await ensurePlanWizardCategories();
  const exists = await prisma.planWizardCategory.findUnique({ where: { slug: parsed.slug } });
  if (exists) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `類別代碼「${parsed.slug}」已存在`);
  const saved = await prisma.planWizardCategory.create({
    data: {
      slug: parsed.slug,
      name: parsed.name,
      description: parsed.description,
      categoryCode: parsed.categoryCode,
      sortOrder: parsed.sortOrder,
      isActive: parsed.isActive,
      fields: parsed.fields as Prisma.InputJsonValue,
      requireKitchenStaff: parsed.requireKitchenStaff,
      requireLodgingStaff: parsed.requireLodgingStaff,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "WIZARD_CATEGORY_CREATE",
      entityType: "PlanWizardCategory",
      entityId: saved.id,
      requestId: crypto.randomUUID(),
      safeChanges: { slug: saved.slug, name: saved.name, fieldCount: parsed.fields.length },
    },
  });
  return presentCategory(saved);
}

export async function updateWizardCategory(actor: SessionActor, id: string, input: unknown) {
  await assertFeature(actor, "payments.manage");
  const parsed = planWizardCategoryUpdateSchema.parse(input) as PlanWizardCategoryUpdate;
  const { expectedVersion, ...data } = parsed;
  const current = await prisma.planWizardCategory.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到驗證類別");
  if (current.slug !== data.slug) {
    const clash = await prisma.planWizardCategory.findUnique({ where: { slug: data.slug } });
    if (clash) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `類別代碼「${data.slug}」已存在`);
  }
  const changed = await prisma.planWizardCategory.updateMany({
    where: { id, version: expectedVersion },
    data: {
      slug: data.slug,
      name: data.name,
      description: data.description,
      categoryCode: data.categoryCode,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
      fields: data.fields as Prisma.InputJsonValue,
      requireKitchenStaff: data.requireKitchenStaff,
      requireLodgingStaff: data.requireLodgingStaff,
      version: { increment: 1 },
    },
  });
  if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "類別已被更新，請重新載入");
  if (current.slug !== data.slug) {
    await prisma.servicePlan.updateMany({
      where: { wizardCardId: current.slug },
      data: { wizardCardId: data.slug },
    });
  }
  const saved = await prisma.planWizardCategory.findUniqueOrThrow({ where: { id } });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "WIZARD_CATEGORY_UPDATE",
      entityType: "PlanWizardCategory",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { slug: saved.slug, name: saved.name, fieldCount: data.fields.length },
    },
  });
  return presentCategory(saved);
}

export async function deleteWizardCategory(actor: SessionActor, id: string) {
  await assertFeature(actor, "payments.manage");
  const current = await prisma.planWizardCategory.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到驗證類別");
  const linked = await prisma.servicePlan.count({ where: { wizardCardId: current.slug } });
  if (linked > 0) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `還有 ${linked} 筆方案使用此類別，請先改方案或隱藏類別`);
  }
  await prisma.planWizardCategory.delete({ where: { id } });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "WIZARD_CATEGORY_DELETE",
      entityType: "PlanWizardCategory",
      entityId: id,
      requestId: crypto.randomUUID(),
      safeChanges: { slug: current.slug, name: current.name },
    },
  });
  return { id };
}
