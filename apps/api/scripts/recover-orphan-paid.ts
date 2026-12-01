import { prisma } from "@mf/db/server";

async function main() {
  const paid = await prisma.paymentRecord.findMany({
    where: { status: "PAID" },
    orderBy: { accountingConfirmedAt: "desc" },
    take: 120,
    select: {
      id: true,
      organizationId: true,
      organizationName: true,
      planName: true,
      status: true,
      accountingConfirmedAt: true,
      merchantTradeNo: true,
      note: true,
      receiptFileId: true,
    },
  });
  const orgs = [...new Set(paid.map((p) => p.organizationId))];
  const contracts = orgs.length
    ? await prisma.contractRecord.findMany({
      where: { organizationId: { in: orgs }, status: { not: "VOID" } },
      select: { organizationId: true, status: true, contractNo: true },
    })
    : [];
  const withContract = new Set(contracts.map((c) => c.organizationId));
  const lost = paid.filter((p) => !withContract.has(p.organizationId));
  console.log(JSON.stringify({ paidCount: paid.length, contractOrgs: withContract.size, lostCount: lost.length, lost }, null, 2));

  if (process.argv.includes("--apply") && lost.length > 0) {
    const ids = lost.map((item) => item.id);
    const updated = await prisma.paymentRecord.updateMany({
      where: { id: { in: ids }, status: "PAID" },
      data: {
        status: "PAID_PENDING",
        accountingConfirmedAt: null,
        note: "已回復為未核付款（先前誤入帳未發約）",
      },
    });
    console.log(JSON.stringify({ recovered: updated.count, ids }, null, 2));
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
