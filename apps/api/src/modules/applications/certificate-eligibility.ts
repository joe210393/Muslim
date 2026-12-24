import {
  OrganizationDocumentKind,
  evaluateCertificateEligibility,
  paymentApplicantSnapshotSchema,
  type ApplicationListItem,
  type CertificateEligibility,
} from "@mf/contracts";
import { prisma } from "@mf/db/server";

type EligibilityTarget = {
  id: string;
  applicationNo: string;
  organizationId: string;
  category?: { wizardCardId?: string | null } | null;
  status: string;
  certification?: unknown;
};

export async function loadCertificateEligibility(app: EligibilityTarget): Promise<CertificateEligibility> {
  const map = await loadCertificateEligibilityMap([app]);
  return map.get(app.id) ?? evaluateCertificateEligibility({
    roster: [],
    records: [],
    organization: {},
    promoPhotoCount: 0,
    hasBusinessRegistration: false,
    hasIndustryLicense: false,
  });
}

export async function loadCertificateEligibilityMap(apps: EligibilityTarget[]): Promise<Map<string, CertificateEligibility>> {
  const result = new Map<string, CertificateEligibility>();
  if (apps.length === 0) return result;
  const caseNos = [...new Set(apps.map((item) => item.applicationNo))];
  const orgIds = [...new Set(apps.map((item) => item.organizationId))];
  const [payments, organizations, documents, invites] = await Promise.all([
    prisma.paymentRecord.findMany({
      where: { caseNo: { in: caseNos } },
      select: { id: true, caseNo: true, applicantSnapshot: true },
    }),
    prisma.organization.findMany({
      where: { id: { in: orgIds } },
      select: {
        id: true,
        organizationName: true,
        contactName: true,
        contactPhone: true,
        contactEmail: true,
        address: true,
        promoIntroZh: true,
        promoIntroEn: true,
      },
    }),
    prisma.organizationDocument.findMany({
      where: {
        organizationId: { in: orgIds },
        kind: { in: [OrganizationDocumentKind.PROMO_PHOTO, OrganizationDocumentKind.BUSINESS_REGISTRATION, OrganizationDocumentKind.INDUSTRY_LICENSE] },
      },
      select: { organizationId: true, kind: true },
    }),
    prisma.quizMailInvite.findMany({
      where: {
        OR: [
          { applicationId: { in: apps.map((item) => item.id) } },
          { paymentId: { in: [] as string[] } },
        ],
      },
      select: {
        recipientEmail: true,
        nameZh: true,
        passed: true,
        paymentId: true,
        applicationId: true,
        wizardCardId: true,
        rosterMemberId: true,
        roleKey: true,
      },
    }),
  ]);
  const paymentByCase = new Map(payments.filter((row) => row.caseNo).map((row) => [row.caseNo!, row]));
  const paymentIds = payments.map((row) => row.id);
  const extraInvites = paymentIds.length
    ? await prisma.quizMailInvite.findMany({
      where: { paymentId: { in: paymentIds } },
      select: {
        recipientEmail: true,
        nameZh: true,
        passed: true,
        paymentId: true,
        applicationId: true,
        wizardCardId: true,
        rosterMemberId: true,
        roleKey: true,
      },
    })
    : [];
  const allInvites = [...invites, ...extraInvites];
  const orgById = new Map(organizations.map((row) => [row.id, row]));

  for (const app of apps) {
    const payment = paymentByCase.get(app.applicationNo);
    const snap = paymentApplicantSnapshotSchema.safeParse(payment?.applicantSnapshot);
    const org = orgById.get(app.organizationId);
    const docs = documents.filter((row) => row.organizationId === app.organizationId);
    const records = allInvites
      .filter((row) => row.paymentId === payment?.id || row.applicationId === app.id)
      .map((row) => ({
        email: row.recipientEmail,
        nameZh: row.nameZh,
        passed: row.passed,
        paymentId: row.paymentId,
        applicationId: row.applicationId,
        wizardCardId: row.wizardCardId,
        rosterMemberId: row.rosterMemberId,
        roleKey: row.roleKey,
      }));
    result.set(app.id, evaluateCertificateEligibility({
      roster: snap.success ? snap.data.examRoster : [],
      records,
      paymentId: payment?.id ?? null,
      applicationId: app.id,
      wizardCardId: (snap.success ? snap.data.wizardCardId : null) ?? app.category?.wizardCardId ?? null,
      organization: org ?? {},
      promoPhotoCount: docs.filter((row) => row.kind === OrganizationDocumentKind.PROMO_PHOTO).length,
      hasBusinessRegistration: docs.some((row) => row.kind === OrganizationDocumentKind.BUSINESS_REGISTRATION),
      hasIndustryLicense: docs.some((row) => row.kind === OrganizationDocumentKind.INDUSTRY_LICENSE),
    }));
  }
  return result;
}

export function eligibilityListFields(eligibility: CertificateEligibility, input: { status: string; certified: boolean; signed: boolean; learningReportedAt?: string | null }) {
  const afterPass = input.status === "APPROVED";
  const reported = Boolean(input.learningReportedAt);
  const blockers = [...eligibility.blockers];
  if (afterPass && !input.certified && !reported) blockers.push("尚未回報學習完成");
  if (afterPass && !input.certified && !input.signed) blockers.push("本案合約尚未核定用印");
  return {
    learningComplete: afterPass ? eligibility.learningComplete : undefined,
    learningReportedAt: input.learningReportedAt ?? null,
    certificateEligible: afterPass && !input.certified && input.signed && reported && eligibility.learningComplete,
    learningBlockers: afterPass && !input.certified ? blockers : [],
    examRequired: eligibility.examRequired,
    examPassed: eligibility.examPassed,
    examPassedNames: eligibility.examPassedNames,
  } satisfies Partial<ApplicationListItem>;
}

export function issueSnapshotOf(eligibility: CertificateEligibility, extra: Record<string, unknown>) {
  return {
    capturedAt: new Date().toISOString(),
    examRequired: eligibility.examRequired,
    examPassed: eligibility.examPassed,
    examPassedNames: eligibility.examPassedNames,
    promoPhotoCount: eligibility.promoPhotoCount,
    promoIntroZhLength: eligibility.promoIntroZhLength,
    promoIntroEnLength: eligibility.promoIntroEnLength,
    blockers: eligibility.blockers,
    ...extra,
  };
}
