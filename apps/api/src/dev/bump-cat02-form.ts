import { officialCategoryDefinition, parseCategoryDefinition } from "@mf/contracts";
import { ConfigurationStatus } from "@mf/db/enums";
import { prisma, type Prisma } from "@mf/db/server";

const cat = await prisma.applicationCategory.findUnique({ where: { code: "CAT_02" } });
if (!cat) throw new Error("找不到 CAT_02");
const newest = await prisma.categoryFormVersion.findFirst({
  where: { categoryId: cat.id },
  orderBy: { version: "desc" },
});
const nextDefinition = officialCategoryDefinition("CAT_02");
parseCategoryDefinition(nextDefinition);
const fields = ((newest?.definition as { fields?: Array<{ key?: string }> } | null)?.fields ?? []).map((field) => field.key);
const ok = fields.includes("productNameZh1") && fields.includes("applyType") && fields.includes("productCount1");
console.log({ version: newest?.version ?? 0, ok, fieldCount: fields.length });
if (!ok) {
  const next = (newest?.version ?? 0) + 1;
  await prisma.categoryFormVersion.create({
    data: {
      categoryId: cat.id,
      version: next,
      configurationStatus: ConfigurationStatus.CONFIRMED,
      definition: nextDefinition as Prisma.InputJsonValue,
    },
  });
  console.log(`已新增 CAT_02 第 ${next} 版`);
}
await prisma.$disconnect();
