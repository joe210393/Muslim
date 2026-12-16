import { prisma } from "@mf/db/server";
import * as payments from "../modules/payments/service";
import * as contracts from "../modules/platform/contracts";
import type { SessionActor } from "../middleware/auth";

async function actorFor(email: string): Promise<SessionActor> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    include: { features: true },
  });
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    organizationId: user.organizationId,
    featureKeys: user.features.filter((item) => item.enabled).map((item) => item.featureKey),
  } as SessionActor;
}

async function check(email: string) {
  const actor = await actorFor(email);
  const desk = await payments.paymentDesk(actor);
  const list = await contracts.listAdminContracts(actor);
  return {
    email,
    featureKeys: actor.featureKeys,
    quote: desk.awaitingQuote.length,
    reconcile: desk.awaitingReconciliation.length,
    contracts: list.length,
  };
}

async function main() {
  const rows = [];
  for (const email of [
    "officer.lin@example.test",
    "accountant@example.test",
    "officer.chen@example.test",
    "admin@example.test",
  ]) {
    try {
      rows.push(await check(email));
    } catch (error) {
      rows.push({
        email,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  console.log(JSON.stringify(rows, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
