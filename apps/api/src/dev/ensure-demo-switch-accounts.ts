/**
 * 本機／展示用：補齊快速切帳帳號（初審承辦、複審承辦、管理員、業者 1–200）。
 * 業者單位資料含中英欄位、8 碼統編、兩份證明文件（可重跑修復既有帳號）。
 *
 *   DEMO_MODE=true DATABASE_URL=... pnpm --filter @mf/api exec tsx src/dev/ensure-demo-switch-accounts.ts
 */
import {
  DEMO_PASSWORD,
  ORGANIZATION_DOCUMENT_KIND_LABELS,
  PLATFORM_FEATURES,
  defaultFeatureEnabled,
  sha256Hex,
} from "@mf/contracts";
import { OrganizationDocumentKind, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import bcrypt from "bcryptjs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { getEnv, repoRoot } from "../config/env";
import { ensureDemoSwitchStaffAccounts } from "./ensure-demo-switch-staff";

function pdfBytes(label: string) {
  const body = Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%% ${label}\n`, "utf8");
  return body;
}

function applicantTaxId(n: number) {
  return `88${String(n).padStart(6, "0")}`;
}

function applicantPhone(n: number) {
  return `0912${String(n).padStart(6, "0")}`;
}

async function ensureUser(input: {
  email: string;
  displayName: string;
  role: UserRole;
  organizationId?: string | null;
  features: string[];
  forceFeatures?: boolean;
}) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    // 切帳列固定用 DEMO_PASSWORD；既有帳也一律重設，避免線上舊雜湊對不上。
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        displayName: input.displayName,
        role: input.role,
        isActive: true,
        passwordHash,
        organizationId: input.organizationId ?? null,
      },
    });
    for (const feature of PLATFORM_FEATURES) {
      const enabled = input.features.includes(feature.key);
      await prisma.userFeature.upsert({
        where: { userId_featureKey: { userId: existing.id, featureKey: feature.key } },
        create: { userId: existing.id, featureKey: feature.key, enabled },
        update: input.forceFeatures ? { enabled } : {},
      });
    }
    return { id: existing.id, email: input.email, created: false };
  }
  const user = await prisma.user.create({
    data: {
      email: input.email,
      displayName: input.displayName,
      role: input.role,
      organizationId: input.organizationId ?? null,
      passwordHash,
      isActive: true,
      features: {
        create: PLATFORM_FEATURES.map((feature) => ({
          featureKey: feature.key,
          enabled: input.features.includes(feature.key),
        })),
      },
    },
  });
  return { id: user.id, email: user.email, created: true };
}

async function ensureOrgDoc(input: {
  organizationId: string;
  userId: string;
  kind: OrganizationDocumentKind;
  uploadRoot: string;
}) {
  const existing = await prisma.organizationDocument.findFirst({
    where: { organizationId: input.organizationId, kind: input.kind },
    select: { id: true },
  });
  if (existing) return false;

  const buffer = pdfBytes(`${input.kind}-${input.organizationId}`);
  const digest = await sha256Hex(buffer);
  const fileId = crypto.randomUUID();
  const storageKey = `demo-org-docs/${input.organizationId}/${input.kind}.pdf`;
  const abs = path.join(input.uploadRoot, storageKey);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buffer);

  await prisma.fileObject.create({
    data: {
      id: fileId,
      uploadedById: input.userId,
      storageKey,
      originalName: `${input.kind.toLowerCase()}.pdf`,
      mimeType: "application/pdf",
      sizeBytes: buffer.length,
      sha256: digest,
    },
  });
  await prisma.organizationDocument.create({
    data: {
      organizationId: input.organizationId,
      fileId,
      label: ORGANIZATION_DOCUMENT_KIND_LABELS[input.kind],
      kind: input.kind,
    },
  });
  return true;
}

async function ensureApplicant(n: number, uploadRoot: string) {
  const email = `applicant${String(n).padStart(3, "0")}@example.test`;
  const taxId = applicantTaxId(n);
  const orgFields = {
    organizationName: `示範業者 ${n}`,
    organizationNameEn: `Demo Vendor ${n}`,
    taxId,
    contactName: `申請人${n}`,
    contactPhone: applicantPhone(n),
    contactEmail: email,
    address: `台北市示範區示範路 ${n} 號`,
    addressEn: `No. ${n}, Demo Rd., Demo Dist., Taipei City, Taiwan`,
    businessRegistrationName: `示範業者 ${n}`,
    businessRegistrationAddress: `台北市示範區示範路 ${n} 號`,
    companyScale: "中型（示範）",
  };

  let user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, organizationId: true },
  });

  let orgId = user?.organizationId ?? null;
  let created = false;

  if (!orgId) {
    const collide = await prisma.organization.findUnique({ where: { taxId }, select: { id: true } });
    if (collide) {
      orgId = collide.id;
      await prisma.organization.update({ where: { id: orgId }, data: orgFields });
    } else {
      const org = await prisma.organization.create({ data: orgFields });
      orgId = org.id;
    }
  } else {
    await prisma.organization.update({ where: { id: orgId }, data: orgFields });
  }

  {
    const made = await ensureUser({
      email,
      displayName: `示範業者${n}申請人`,
      role: UserRole.APPLICANT,
      organizationId: orgId,
      features: PLATFORM_FEATURES.filter((item) => defaultFeatureEnabled(UserRole.APPLICANT, item.key)).map((item) => item.key),
      forceFeatures: true,
    });
    user = { id: made.id, organizationId: orgId };
    created = made.created;
  }

  const biz = await ensureOrgDoc({
    organizationId: orgId!,
    userId: user!.id,
    kind: OrganizationDocumentKind.BUSINESS_REGISTRATION,
    uploadRoot,
  });
  const lic = await ensureOrgDoc({
    organizationId: orgId!,
    userId: user!.id,
    kind: OrganizationDocumentKind.INDUSTRY_LICENSE,
    uploadRoot,
  });

  return { email, created, repairedDocs: Number(biz) + Number(lic) };
}

async function main() {
  const env = getEnv();
  if (!env.DEMO_MODE) {
    throw new Error("拒絕執行：請設 DEMO_MODE=true。");
  }
  const uploadRoot = path.resolve(repoRoot(), env.UPLOAD_ROOT);
  await ensureDemoSwitchStaffAccounts();

  let created = 0;
  let repairedDocs = 0;
  for (let n = 1; n <= 200; n += 1) {
    const row = await ensureApplicant(n, uploadRoot);
    if (row.created) created += 1;
    repairedDocs += row.repairedDocs;
  }

  const sample = await prisma.user.findUnique({
    where: { email: "applicant001@example.test" },
    include: {
      organization: {
        include: { documents: { select: { kind: true, label: true } } },
      },
    },
  });

  console.log(JSON.stringify({
    password: DEMO_PASSWORD,
    createdApplicants: created,
    repairedDocs,
    sample: sample?.organization
      ? {
          email: sample.email,
          organizationName: sample.organization.organizationName,
          organizationNameEn: sample.organization.organizationNameEn,
          addressEn: sample.organization.addressEn,
          taxId: sample.organization.taxId,
          docs: sample.organization.documents.map((item) => item.kind),
        }
      : null,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
