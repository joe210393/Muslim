/**
 * 一次性：把示範業者 1（統編 88000001）的證書／合約效期調到 2026-12-31，方便測續約。
 * 用法：DEMO_MODE=true pnpm --filter @mf/api exec tsx src/dev/patch-demo-org1-renewal-dates.ts
 */
import { getEnv } from "../config/env";
import { prisma } from "@mf/db/server";

const TARGET_UNTIL = "2026-12-31";
/** 簽署日設為到期前約一年，保留「簽署＋365≈到期」的舊語意；有證書時續約以證書為準。 */
const SIGNED_AT = new Date("2025-12-31T04:00:00.000Z");
const ISSUED_ON = "2025-12-31";

async function main() {
  const env = getEnv();
  if (!env.DEMO_MODE) throw new Error("拒絕執行：請設 DEMO_MODE=true");

  const org = await prisma.organization.findFirst({
    where: { OR: [{ taxId: "88000001" }, { organizationName: "示範業者 1" }] },
  });
  if (!org) {
    console.error("找不到示範業者 1（taxId=88000001）");
    process.exit(1);
  }
  console.log(`組織：${org.organizationName} / ${org.taxId} / ${org.id}`);

  const certs = await prisma.certification.findMany({
    where: { application: { organizationId: org.id } },
  });
  for (const cert of certs) {
    await prisma.certification.update({
      where: { id: cert.id },
      data: { issuedOnDate: ISSUED_ON, validUntilDate: TARGET_UNTIL },
    });
    console.log(`證書 ${cert.certificateNo}: ${ISSUED_ON}～${TARGET_UNTIL}`);
  }

  const contracts = await prisma.contractRecord.findMany({
    where: { organizationId: org.id, status: { in: ["SIGNED", "RENEWED", "ISSUED"] } },
  });
  for (const row of contracts) {
    await prisma.contractRecord.update({
      where: { id: row.id },
      data: {
        status: row.status === "ISSUED" ? "SIGNED" : row.status,
        signedAt: SIGNED_AT,
      },
    });
    console.log(`合約 ${row.contractNo}: signedAt=${SIGNED_AT.toISOString()} status→${row.status === "ISSUED" ? "SIGNED" : row.status}`);
  }

  try {
    const renewals = await prisma.renewalCase.updateMany({
      where: { organizationId: org.id },
      data: {
        certificateIssuedOn: ISSUED_ON,
        certificateValidUntil: TARGET_UNTIL,
        intentStatus: "PENDING_REMIND",
        nextRemindOn: null,
        declineReason: null,
      },
    });
    console.log(`已更新續約案件 ${renewals.count} 筆效期`);
  } catch (error) {
    console.warn("renewal_cases 尚不存在或未 migrate，已略過（證書／合約已改）。", error instanceof Error ? error.message : error);
  }

  if (!certs.length) {
    console.warn("此業者尚無證書：續約清單以證書為主，請先核發證書（到期日填 2026-12-31）。");
  }
  if (!contracts.length) {
    console.warn("此業者尚無已簽／已發合約。");
  }
  console.log("完成。請業者硬重新整理「續約提醒」。");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
