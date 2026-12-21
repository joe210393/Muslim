import {
  consecutiveValidityFromEnd,
  contractExpiryDateOnly,
  contractFillSnapshotSchema,
  paymentApplicantSnapshotSchema,
  plannedExpiresOnFromFill,
  resolveContractExpiresOn,
} from "@mf/contracts";
import { prisma } from "@mf/db/server";

export type RenewalPriorLink = {
  priorApplicationId: string;
  priorApplicationNo: string;
  previousEndsOn: string;
  consecutiveValidity: {
    previousEndsOn: string;
    issuedOnDate: string;
    validUntilDate: string;
  };
};

type AppRef = {
  id: string;
  organizationId: string;
  priorApplicationId: string | null;
  sourceSystem: string | null;
  sourceRecordKey: string | null;
};

async function certificateTermMonths() {
  const setting = await prisma.operationSetting.findUnique({
    where: { id: "default" },
    select: { certificateTermMonths: true },
  });
  return setting?.certificateTermMonths ?? 12;
}

async function previousEndsOnForApplication(applicationId: string): Promise<string | null> {
  const [cert, contract] = await Promise.all([
    prisma.certification.findUnique({
      where: { applicationId },
      select: { validUntilDate: true },
    }),
    prisma.contractRecord.findFirst({
      where: { applicationId, status: { not: "VOID" } },
      orderBy: { createdAt: "desc" },
      select: { signedAt: true, fillSnapshot: true },
    }),
  ]);
  const fill = contractFillSnapshotSchema.safeParse(contract?.fillSnapshot);
  return resolveContractExpiresOn({
    signedAt: contract?.signedAt?.toISOString() ?? null,
    certificateValidUntil: cert?.validUntilDate ?? null,
    plannedExpiresOn: fill.success ? plannedExpiresOnFromFill(fill.data) : null,
  });
}

async function priorFromRenewalCaseId(renewalCaseId: string, organizationId: string) {
  const renewal = await prisma.renewalCase.findFirst({
    where: { id: renewalCaseId, organizationId },
    select: { certificationId: true, certificateValidUntil: true, contractId: true },
  });
  if (!renewal) return null;
  if (renewal.certificationId) {
    const cert = await prisma.certification.findUnique({
      where: { id: renewal.certificationId },
      select: { applicationId: true, validUntilDate: true },
    });
    if (cert?.applicationId) {
      return {
        priorApplicationId: cert.applicationId,
        previousEndsOn: (await previousEndsOnForApplication(cert.applicationId)) || cert.validUntilDate || renewal.certificateValidUntil,
      };
    }
  }
  if (renewal.contractId) {
    const contract = await prisma.contractRecord.findUnique({
      where: { id: renewal.contractId },
      select: { applicationId: true, signedAt: true, fillSnapshot: true },
    });
    if (contract?.applicationId) {
      return {
        priorApplicationId: contract.applicationId,
        previousEndsOn: (await previousEndsOnForApplication(contract.applicationId))
          || renewal.certificateValidUntil
          || (contract.signedAt ? contractExpiryDateOnly(contract.signedAt.toISOString()) : null),
      };
    }
  }
  return null;
}

async function paymentRenewalCaseIdForApplication(applicationId: string, organizationId: string) {
  const contract = await prisma.contractRecord.findFirst({
    where: { applicationId, organizationId, paymentId: { not: null }, status: { not: "VOID" } },
    orderBy: { createdAt: "desc" },
    select: { paymentId: true },
  });
  if (!contract?.paymentId) return null;
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: contract.paymentId },
    select: { applicantSnapshot: true },
  });
  const snap = paymentApplicantSnapshotSchema.safeParse(payment?.applicantSnapshot);
  return snap.success ? snap.data.renewalCaseId ?? null : null;
}

async function resolvePriorIds(app: AppRef): Promise<{ priorApplicationId: string; previousEndsOn: string } | null> {
  if (app.priorApplicationId && app.priorApplicationId !== app.id) {
    const previousEndsOn = await previousEndsOnForApplication(app.priorApplicationId);
    if (previousEndsOn) return { priorApplicationId: app.priorApplicationId, previousEndsOn };
  }

  const renewalCaseId = await paymentRenewalCaseIdForApplication(app.id, app.organizationId);
  if (renewalCaseId) {
    const fromCase = await priorFromRenewalCaseId(renewalCaseId, app.organizationId);
    if (fromCase?.priorApplicationId && fromCase.priorApplicationId !== app.id && fromCase.previousEndsOn) {
      return { priorApplicationId: fromCase.priorApplicationId, previousEndsOn: fromCase.previousEndsOn };
    }
  }

  if (app.sourceSystem === "renewal" && app.sourceRecordKey) {
    const contract = await prisma.contractRecord.findUnique({
      where: { id: app.sourceRecordKey },
      select: { applicationId: true, signedAt: true, organizationId: true },
    });
    if (contract?.organizationId === app.organizationId && contract.applicationId && contract.applicationId !== app.id) {
      const previousEndsOn = await previousEndsOnForApplication(contract.applicationId)
        ?? (contract.signedAt ? contractExpiryDateOnly(contract.signedAt.toISOString()) : null);
      if (previousEndsOn) return { priorApplicationId: contract.applicationId, previousEndsOn };
    }
  }
  return null;
}

export async function resolveRenewalPriorLink(app: AppRef): Promise<RenewalPriorLink | null> {
  const prior = await resolvePriorIds(app);
  if (!prior) return null;
  const priorApp = await prisma.application.findUnique({
    where: { id: prior.priorApplicationId },
    select: { id: true, applicationNo: true, organizationId: true },
  });
  if (!priorApp || priorApp.organizationId !== app.organizationId) return null;
  const months = await certificateTermMonths();
  const next = consecutiveValidityFromEnd(prior.previousEndsOn, months);
  if (!next) return null;
  if (!app.priorApplicationId) {
    await prisma.application.update({
      where: { id: app.id },
      data: { priorApplicationId: priorApp.id },
    }).catch(() => undefined);
  }
  return {
    priorApplicationId: priorApp.id,
    priorApplicationNo: priorApp.applicationNo,
    previousEndsOn: prior.previousEndsOn,
    consecutiveValidity: { previousEndsOn: prior.previousEndsOn, ...next },
  };
}

export async function priorApplicationIdForPayment(paymentId: string, organizationId: string): Promise<string | null> {
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    select: { applicantSnapshot: true, organizationId: true },
  });
  if (!payment || payment.organizationId !== organizationId) return null;
  const snap = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
  const renewalCaseId = snap.success ? snap.data.renewalCaseId : undefined;
  if (!renewalCaseId) return null;
  const fromCase = await priorFromRenewalCaseId(renewalCaseId, organizationId);
  return fromCase?.priorApplicationId ?? null;
}

export async function backfillRenewalApplicationLinks(): Promise<{ linked: number; repaired: number }> {
  const apps = await prisma.application.findMany({
    select: {
      id: true,
      organizationId: true,
      priorApplicationId: true,
      sourceSystem: true,
      sourceRecordKey: true,
      applicationNo: true,
    },
  });
  let linked = 0;
  let repaired = 0;
  for (const app of apps) {
    const before = app.priorApplicationId;
    const link = await resolveRenewalPriorLink(app);
    if (!link) continue;
    if (!before) linked += 1;
    try {
      if (await repairOverlappingRenewalValidity(app.id, link)) repaired += 1;
    } catch (error) {
      console.error(`續約效期接續失敗：${app.applicationNo}`, error instanceof Error ? error.message : error);
    }
  }
  return { linked, repaired };
}

async function repairOverlappingRenewalValidity(applicationId: string, link: RenewalPriorLink): Promise<boolean> {
  const cert = await prisma.certification.findUnique({ where: { applicationId } });
  if (!cert || cert.issuedOnDate > link.previousEndsOn) return false;
  const { composeCertificateBody } = await import("../platform/certificates");
  const composed = await composeCertificateBody(applicationId, {
    certificateNo: cert.certificateNo,
    issuedOnDate: link.consecutiveValidity.issuedOnDate,
    validUntilDate: link.consecutiveValidity.validUntilDate,
    templateKey: cert.templateKey ?? undefined,
  });
  await prisma.certification.update({
    where: { id: cert.id },
    data: {
      issuedOnDate: link.consecutiveValidity.issuedOnDate,
      validUntilDate: link.consecutiveValidity.validUntilDate,
      bodyHtml: composed.bodyHtml,
      templateKey: composed.templateKey,
      productAnnex: composed.productAnnex ?? undefined,
    },
  });
  await prisma.renewalCase.updateMany({
    where: { certificationId: cert.id },
    data: {
      certificateIssuedOn: link.consecutiveValidity.issuedOnDate,
      certificateValidUntil: link.consecutiveValidity.validUntilDate,
    },
  });

  const { contractFillSnapshotSchema, refillContractBodyFields } = await import("@mf/contracts");
  const contract = await prisma.contractRecord.findFirst({
    where: { applicationId, status: { not: "VOID" } },
    include: { organization: true },
    orderBy: { createdAt: "desc" },
  });
  if (contract) {
    const previous = contractFillSnapshotSchema.safeParse(contract.fillSnapshot);
    if (previous.success) {
      const issuedOn = previous.data.issuedOn;
      if (!issuedOn || issuedOn <= link.previousEndsOn) {
        const fill = { ...previous.data, issuedOn: link.consecutiveValidity.issuedOnDate };
        const bodySnapshot = refillContractBodyFields(contract.bodySnapshot, {
          organizationName: contract.organization.organizationName,
          taxId: contract.organization.taxId ?? "",
          contractNo: contract.contractNo,
          ...fill,
        });
        await prisma.contractRecord.update({
          where: { id: contract.id },
          data: { fillSnapshot: fill, bodySnapshot },
        });
      }
    }
  }
  console.info(`續約效期已接續前案：${applicationId} → ${link.priorApplicationNo}，起算 ${link.consecutiveValidity.issuedOnDate}`);
  return true;
}
