import { prisma } from "@mf/db/server";
import * as payments from "../modules/payments/service";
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

async function main() {
  const actor = await actorFor("officer.lin@example.test");
  console.log({ email: actor.email, featureKeys: actor.featureKeys });
  const desk = await payments.paymentDesk(actor);
  const quoted = desk.awaitingQuote[0];
  console.log({ quotedCount: desk.awaitingQuote.length, firstId: quoted?.id, status: quoted?.status });
  if (!quoted) {
    console.log("no quoted payment to approve");
    return;
  }
  // dry: only assert gate by calling review with bad expected would fail differently;
  // just ensure APPROVE path permission check passes by attempting with wrong expectedStatus catch
  try {
    await payments.reviewPayment(actor, {
      paymentId: quoted.id,
      decision: "APPROVE_QUOTE",
      expectedStatus: "PENDING", // wrong on purpose — should fail INVALID_TRANSITION after feature check
      amount: quoted.amount || 1000,
      note: "permission-check",
    });
  } catch (error) {
    const err = error as { status?: number; code?: string; message?: string };
    console.log({ afterFeatureGate: { status: err.status, code: err.code, message: err.message } });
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
