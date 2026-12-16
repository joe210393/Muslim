import { prisma } from "@mf/db/server";
import * as payments from "../modules/payments/service";
import type { SessionActor } from "../middleware/auth";

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: "officer.lin@example.test" },
    include: { features: true },
  });
  if (!user) {
    console.log("missing officer.lin");
    return;
  }
  const featureKeys = user.features.filter((item) => item.enabled).map((item) => item.featureKey);
  console.log({ email: user.email, featureKeys });
  const actor = {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    organizationId: user.organizationId,
    featureKeys,
  } as SessionActor;
  const desk = await payments.paymentDesk(actor);
  console.log({
    awaitingQuote: desk.awaitingQuote.length,
    awaitingPayment: desk.awaitingPayment.length,
    awaitingReconciliation: desk.awaitingReconciliation.length,
    payments: desk.payments.length,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
