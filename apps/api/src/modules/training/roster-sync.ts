import {
  categoryStaffLookupKeys,
  duplicateRosterEmailIssues,
  extraRosterMembers,
  normalizeRosterEmail,
  paymentApplicantSnapshotSchema,
  planWizardCardNeedsKitchenStaff,
  planWizardCardNeedsLodgingStaff,
  requiredRosterMembers,
  syncRequiredRosterFromStaff,
  ErrorCodes,
  type CategoryStaffProfile,
  type ExamRosterMember,
} from "@mf/contracts";
import { prisma } from "@mf/db/server";
import { ApiError } from "../../lib/errors";

function snapshotObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {};
}

function staffForSnapshot(
  staffMap: Record<string, CategoryStaffProfile>,
  categoryCode: string | null | undefined,
): CategoryStaffProfile | null {
  for (const key of categoryStaffLookupKeys(categoryCode ?? "")) {
    const row = staffMap[key];
    if (row) return row;
  }
  return categoryCode ? staffMap[categoryCode] ?? null : null;
}

/** 儲存人員資料後，同步同業者未發證、且由方案角色產生名單的現行應考人。已發證保留核發快照。 */
export async function syncUncertifiedExamRostersFromStaff(
  organizationId: string,
  staffMap: Record<string, CategoryStaffProfile>,
) {
  const payments = await prisma.paymentRecord.findMany({
    where: { organizationId },
    include: {
      contracts: { select: { applicationId: true }, take: 1, orderBy: { updatedAt: "desc" } },
    },
  });
  const now = new Date();
  for (const payment of payments) {
    const parsed = paymentApplicantSnapshotSchema.safeParse(payment.applicantSnapshot);
    if (!parsed.success || parsed.data.examRosterSource !== "staff-roles") continue;
    const applicationId = payment.contracts[0]?.applicationId
      ?? (payment.caseNo
        ? (await prisma.application.findFirst({ where: { applicationNo: payment.caseNo }, select: { id: true } }))?.id ?? null
        : null);
    if (applicationId) {
      const certified = await prisma.certification.findUnique({ where: { applicationId }, select: { id: true } });
      if (certified) continue;
    }
    const cardId = parsed.data.wizardCardId ?? null;
    const staff = staffForSnapshot(staffMap, parsed.data.categoryCode ?? null);
    if (!staff) continue;
    const current = parsed.data.examRoster ?? [];
    const extras = extraRosterMembers(current);
    const required = syncRequiredRosterFromStaff(current, staff, cardId, {
      kitchen: planWizardCardNeedsKitchenStaff(cardId ?? ""),
      lodging: planWizardCardNeedsLodgingStaff(cardId ?? ""),
    });
    const next = [...required, ...extras];
    const duplicates = duplicateRosterEmailIssues(next, cardId);
    if (duplicates.length) {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, duplicates[0]!.message);
    }
    const emailChangedIds = required
      .filter((member) => {
        const prior = requiredRosterMembers(current).find((row) => row.id && row.id === member.id);
        return Boolean(prior && member.id && normalizeRosterEmail(prior.email) !== normalizeRosterEmail(member.email));
      })
      .map((member) => member.id!)
      .filter(Boolean);
    await prisma.paymentRecord.update({
      where: { id: payment.id },
      data: { applicantSnapshot: { ...snapshotObject(payment.applicantSnapshot), examRoster: next } },
    });
    if (emailChangedIds.length) {
      await prisma.quizMailInvite.updateMany({
        where: {
          paymentId: payment.id,
          rosterMemberId: { in: emailChangedIds },
          submittedAt: null,
          expiresAt: { gt: now },
        },
        data: { expiresAt: now },
      });
    }
  }
}

export function assertRosterEmailsUnique(roster: ExamRosterMember[], cardId?: string | null) {
  const duplicates = duplicateRosterEmailIssues(roster, cardId);
  if (duplicates.length) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, duplicates[0]!.message);
  }
}
