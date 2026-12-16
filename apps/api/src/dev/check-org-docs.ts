import { prisma } from "@mf/db/server";

async function main() {
  const orgs = await prisma.organization.count();
  const apps = await prisma.user.count({ where: { role: "APPLICANT" } });
  const docs = await prisma.organizationDocument.groupBy({ by: ["kind"], _count: true });
  const withBiz = await prisma.organization.count({
    where: { documents: { some: { kind: "BUSINESS_REGISTRATION" } }, users: { some: { role: "APPLICANT" } } },
  });
  const withLic = await prisma.organization.count({
    where: { documents: { some: { kind: "INDUSTRY_LICENSE" } }, users: { some: { role: "APPLICANT" } } },
  });
  const missingCount = await prisma.organization.count({
    where: {
      OR: [
        { documents: { none: { kind: "BUSINESS_REGISTRATION" } } },
        { documents: { none: { kind: "INDUSTRY_LICENSE" } } },
      ],
      users: { some: { role: "APPLICANT" } },
    },
  });
  const sampleMissing = await prisma.organization.findMany({
    where: {
      OR: [
        { documents: { none: { kind: "BUSINESS_REGISTRATION" } } },
        { documents: { none: { kind: "INDUSTRY_LICENSE" } } },
      ],
      users: { some: { role: "APPLICANT" } },
    },
    select: {
      organizationName: true,
      taxId: true,
      documents: { select: { kind: true } },
    },
    take: 10,
  });
  console.log(JSON.stringify({ orgs, apps, docs, withBiz, withLic, missingCount, sampleMissing }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
