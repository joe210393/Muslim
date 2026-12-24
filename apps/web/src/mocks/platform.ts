import {
  CONTRACT_TEMPLATE_CODE,
  CONTRACT_TEMPLATE_CODE_PRODUCT,
  CONTRACT_TEMPLATE_CODE_TRAVEL,
  contractTemplateCodeForCategory,
  isOfficialContractTemplateCode,
  resolveContractCategoryCode,
  OFFICIAL_PRODUCT_CONTRACT_BODY,
  OFFICIAL_PRODUCT_CONTRACT_TITLE,
  OFFICIAL_TRAVEL_CONTRACT_BODY,
  OFFICIAL_TRAVEL_CONTRACT_TITLE,
  ContentSlot,
  ContractStatus,
  DEFAULT_CONTRACT_BODY,
  DEFAULT_CONTRACT_TITLE,
  DEFAULT_EDITORIAL,
  DEFAULT_SITE_CONTENT,
  EditorialKind,
  INTEGRATION_DEFAULTS,
  PLATFORM_FEATURES,
  STAFF_FEATURES,
  UserRole,
  editorialCreateSchema,
  editorialUpdateSchemaFor,
  CONTRACT_PAGE_HEIGHT,
  CONTRACT_PAGE_WIDTH,
  defaultFeatureEnabled,
  isInTaipeiMonth,
  OFFICIAL_SERVICE_PLANS_2026,
  productVerificationIssues,
  issueTrainingPaymentSchema,
  paymentActionSchema,
  paymentDueAt,
  paymentDueAtOnDate,
  paymentExtendDueSchema,
  paymentRecordWriteSchema,
  paymentReviewSchema,
  taipeiDateString,
  isLaterPaymentDueOn,
  isPaymentOverdue,
  paymentAwaitsReceipt,
  paymentAccountingReadyToNotify,
  paymentPipelineUnlocked,
  paymentPipelineUnlockInput,
  paymentStaysInAccountingQueue,
  paymentAccountingDraftSchema,
  paymentAccountingConfirmContractSchema,
  paymentAccountingNoticeSchema,
  receiptReturnDueAt,
  remittanceSlipNo,
  type PaymentItem,
  planIsVisibleToUser,
  redactCatalogPriceText,
  contractChecksForCategory,
  hasAnyContractCheck,
  normalizeCategoryStaffMap,
  defaultPlanWizardCategorySeeds,
  identitySkipsPayment,
  initialWizardPaymentAmount,
  isPlanWizardPresetCardId,
  normalizePlanWizardConfig,
  normalizePlanWizardEditableFields,
  pickWizardServicePlan,
  planWizardCategoryUpdateSchema,
  planWizardCategoryWriteSchema,
  planWizardIdentityLabel,
  planWizardSummaryLabel,
  type PlanWizardCategoryItem,
  selectPlanSchema,
  selectPlansSchema,
  selectPlanWizardSchema,
  buildRequiredExamRoster,
  planWizardCardNeedsKitchenStaff,
  planWizardCardNeedsLodgingStaff,
  computeRenewalDiff,
  daysUntilDateOnly,
  verificationChecksFromWizard,
  servicePlanUpdateSchema,
  servicePlanWriteSchema,
  validateCategoryStaffForCode,
  type CategoryStaffProfile,
  taipeiMonthTitle,
  paintContract,
  paintCertificate,
  paintProductAnnex,
  pngPagesToPdf,
  type PdfTextRun,
  type ProductAnnexItem,
  detectFileSignature,
  formatContractNo,
  formatApplicationNo,
  contractTermFromConfirmDate,
  taipeiConfirmDate,
  contractOfficialBodyIssue,
  ensureContractHtml,
  ensureCertificateHtml,
  resolveContractExpiresOn,
  applyContractRemittanceToBody,
  ensureIssuedContractRemittance,
  contractPrepareRemittanceIssue,
  applyContractTermDatesToBody,
  prepareBlankIssuedContractBody,
  contractTermDateIssue,
  returnContractSealSchema,
  plannedExpiresOnFromFill,
  applyCertificateSignature,
  DEFAULT_AUDITOR_SIGNATURE_PATH,
  buildDefaultCertificateTemplates,
  applicationNeedsContract,
  isOpenApplicationForContract,
  issuableApplicationLabel,
  contractSealPositionsSchema,
  operationSettingWriteSchema,
  caseInfoCopyWriteSchema,
  CASE_INFO_COPY_DEFAULTS,
  CASE_INFO_COPY_SLOTS,
  isCaseInfoCopyKey,
  normalizeCaseInfoCopyOverrides,
  resolveCaseInfoCopies,
  validateCaseInfoCopyText,
  systemConnectionWriteSchema,
  normalizeSealLayout,
  stampOwnerSealsOnPdf,
  contractFillSnapshotSchema,
  renderContractBody,
  reviseContractSchema,
  type ContractFillSnapshot,
  sha256Hex,
  taipeiDateLabel,
  taipeiYear,
  type CertificateTemplateKey,
  type CertificateTemplateRow,
  type DemoDataset,
} from "@mf/contracts";
// CertificateTemplateRow used by ensure/list/save helpers
import { ZodError } from "zod";
import { ClientError, type AccessSettings, type AdminEditorialEntry, type AdminSiteSlot, type ContractItem, type SiteSlotInput } from "../services/types";

export type PlatformState = {
  contents: Array<AdminSiteSlot & { imageFileId: string | null }>;
  entries: Array<AdminEditorialEntry & { imageFileId: string | null }>;
  sitePages?: import("./site-pages").MockSitePage[];
  template: { id: string; code: string; title: string; body: string; revision?: number; version: number; isActive?: boolean; updatedAt: string };
  templates?: Array<{ id: string; code: string; title: string; body: string; revision: number; version: number; isActive: boolean; updatedAt: string }>;
  contracts: Array<Omit<ContractItem, "hasSignature" | "hasFace" | "hasPdf" | "expiresOn" | "certificateValidUntil"> & { body: string; templateId: string; applicationId?: string | null; paymentId?: string | null; fill?: ContractFillSnapshot | null; faceFileId: string | null; signatureFileId: string | null; pdfFileId: string | null; officialPdfFileId?: string | null }>;
  features: Array<{ userId: string; featureKey: string; label: string; enabled: boolean }>;
  integrations: AccessSettings["integrations"];
  contractSequence: number;
  reports: Array<{ id: string; name: string; selections: Array<{ source: "APPLICATION" | "ORGANIZATION" | "ENROLLMENT" | "CONTRACT"; fieldKeys: string[] }>; chartKind: "table" | "bar" | "pie"; chartField: string; version: number; updatedAt: string; createdById: string }>;
  plans: Array<{
    id: string;
    name: string;
    amount: number;
    description: string;
    paymentUrl: string;
    isActive: boolean;
    kind?: "VERIFICATION" | "TRAINING";
    categoryCode?: "CAT_01" | "CAT_02" | "CAT_03" | "CAT_04" | "CAT_05" | "CAT_06" | "CAT_07" | null;
    wizardCardId?: string | null;
    sizeMatch?: string | null;
    wizardConfig?: import("@mf/contracts").PlanWizardConfig | null;
    version: number;
    updatedAt: string;
    images: Array<{ id: string; fileId: string; caption: string; sortOrder: number; imageUrl: string | null }>;
    visibleUserIds: string[];
  }>;
  wizardCategories: PlanWizardCategoryItem[];
  organizationDocuments: Array<{
    id: string;
    organizationId: string;
    fileId: string;
    label: string;
    kind?: "BUSINESS_REGISTRATION" | "INDUSTRY_LICENSE" | "OTHER" | "PROMO_PHOTO";
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    organizationId: string;
    organizationName: string;
    planId: string;
    planName: string;
    amount: number;
    kind?: "VERIFICATION" | "TRAINING";
    paidAt: string | null;
    quoteConfirmedAt?: string | null;
    accountingConfirmedAt?: string | null;
    createdAt?: string;
    note: string;
    status?: "QUOTED" | "PENDING" | "RECEIPT_RETURNED" | "PAID_PENDING" | "PAID" | "VOID";
    paymentMethod?: string;
    slipNo?: string | null;
    dueAt?: string | null;
    receiptFileId?: string | null;
    receiptName?: string | null;
    voidedAt?: string | null;
    voidReason?: string;
    applicantSnapshot?: import("@mf/contracts").PaymentApplicantSnapshot | null;
    remittanceSnapshot?: import("@mf/contracts").RemittanceSnapshot | null;
    assignedOfficerId?: string | null;
    caseNo?: string | null;
    noticeStatus?: "PENDING" | "SENT" | "FAILED" | "MOCKED" | null;
    noticeRequired?: boolean;
    noticeBody?: string | null;
  }>;
  renewalCases?: import("./renewals").MockRenewalCase[];
  sealReturns?: Array<{
    id: string;
    contractId: string;
    pdfFileId: string | null;
    contentRevision: number;
    uploadedAt: string | null;
    returnedAt: string;
    returnedById: string;
    returnedByName: string;
    reasonCode: string;
    reasonNote: string;
  }>;
  surveyQuestions?: import("@mf/contracts").SurveyQuestionItem[];
  surveyDefinition?: Omit<import("@mf/contracts").SurveyDefinitionItem, "questions">;
  surveyResponses?: import("@mf/contracts").RenewalSurveyResponseItem[];
  seals: {
    companySealFileId: string | null;
    companySealX?: number;
    companySealY?: number;
    personSealX?: number;
    personSealY?: number;
    personSealFileId: string | null;
    updatedAt: string;
  };
  certificateTemplates?: CertificateTemplateRow[];
  operationSetting?: {
    renewalReminderDays: number;
    renewalDiscountPercent?: number;
    certificateTermMonths: number;
    attachmentMaxBytes?: number;
    paymentDueDays?: number;
    remitBankName?: string;
    remitBranchName?: string;
    remitBankCode?: string;
    remitAccountNo?: string;
    remitAccountName?: string;
    version: number;
    updatedAt: string;
  };
  systemConnection?: {
    supportEnabled: boolean;
    supportLabel: string;
    supportUrl: string;
    smtpHost: string;
    smtpPort: number | null;
    smtpUser: string;
    smtpFrom: string;
    smtpPassword: string;
    ecpayEnv: "" | "stage" | "production";
    ecpayMerchantId: string;
    ecpayHashKey: string;
    ecpayHashIv: string;
    version: number;
  };
  mailTemplates?: Array<{ key: string; subject: string; body: string; version: number; updatedAt: string }>;
  caseInfoCopy?: {
    copies: Record<string, string>;
    version: number;
    updatedAt: string;
  };
};

type Actor = DemoDataset["users"][number];

export function createInitialPlatform(data: DemoDataset): PlatformState {
  const now = new Date().toISOString();
  const org = data.organizations[0];
  const admin = data.users.find((user) => user.role === UserRole.ADMIN);
  const contractNo = formatContractNo(taipeiYear(), 1);
  const template = {
    id: crypto.randomUUID(),
    code: CONTRACT_TEMPLATE_CODE,
    title: DEFAULT_CONTRACT_TITLE,
    body: DEFAULT_CONTRACT_BODY,
    revision: 1,
    version: 1,
    isActive: true,
    updatedAt: now,
  };
  const productTemplate = {
    id: crypto.randomUUID(),
    code: CONTRACT_TEMPLATE_CODE_PRODUCT,
    title: OFFICIAL_PRODUCT_CONTRACT_TITLE,
    body: OFFICIAL_PRODUCT_CONTRACT_BODY,
    revision: 1,
    version: 1,
    isActive: true,
    updatedAt: now,
  };
  const travelTemplate = {
    id: crypto.randomUUID(),
    code: CONTRACT_TEMPLATE_CODE_TRAVEL,
    title: OFFICIAL_TRAVEL_CONTRACT_TITLE,
    body: OFFICIAL_TRAVEL_CONTRACT_BODY,
    revision: 1,
    version: 1,
    isActive: true,
    updatedAt: now,
  };
  const contracts: PlatformState["contracts"] = [];
  if (org && admin) {
    contracts.push({
      id: crypto.randomUUID(),
      contractNo,
      organizationId: org.id,
      applicationId: null,
      paymentId: null,
      organizationName: org.organizationName,
      title: template.title,
      status: ContractStatus.ISSUED,
      signerName: null,
      signerTitle: null,
      signedAt: null,
      version: 1,
      contentRevision: 1,
      downloadedContentRevision: 1,
      createdAt: now,
      body: renderContractBody(template.body, {
        organizationName: org.organizationName,
        taxId: org.taxId,
        contractNo,
        issuedOn: taipeiDateLabel(),
      }),
      templateId: template.id,
      faceFileId: null,
      signatureFileId: null,
      pdfFileId: null,
    });
  }
  const plans = OFFICIAL_SERVICE_PLANS_2026.map((item) => ({
    id: crypto.randomUUID(),
    name: item.name,
    amount: item.amount,
    description: item.description,
    paymentUrl: "",
    isActive: true,
    categoryCode: item.categoryCode,
    wizardCardId: item.wizardCardId,
    sizeMatch: item.sizeMatch,
    version: 1,
    updatedAt: now,
    images: [] as PlatformState["plans"][number]["images"],
    visibleUserIds: [] as string[],
  }));
  return {
    contents: Object.values(ContentSlot).map((slot) => ({
      slot,
      ...DEFAULT_SITE_CONTENT[slot],
      imageUrl: null,
      imageFileId: null,
      isPublished: slot !== ContentSlot.SUPPORT,
      version: 1,
      updatedAt: now,
    })),
    entries: DEFAULT_EDITORIAL.map((item) => ({
      id: crypto.randomUUID(),
      ...item,
      youtubeUrl: "",
      imageFileId: null,
      imageUrl: null,
      isPublished: true,
      version: 1,
      updatedAt: now,
    })),
    template,
    templates: [template, productTemplate, travelTemplate],
    contracts,
    features: data.users.flatMap((user) =>
      PLATFORM_FEATURES.map((feature) => ({
        userId: user.id,
        featureKey: feature.key,
        label: feature.label,
        enabled: demoStaffFeatureEnabled(user.email, user.role, feature.key),
      })),
    ),
    integrations: INTEGRATION_DEFAULTS.map((item) => ({ ...item })),
    contractSequence: 2,
    reports: [],
    plans,
    wizardCategories: defaultPlanWizardCategorySeeds().map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      version: 1,
      updatedAt: now,
    })),
    /** 業者須自行：選方案 → 付款 → 核帳後才開通，示範資料不預先開通。 */
    payments: [],
    organizationDocuments: [],
    seals: {
      companySealFileId: null,
      personSealFileId: null,
      companySealX: 8,
      companySealY: 4,
      personSealX: 42,
      personSealY: 14,
      updatedAt: now,
    },
    certificateTemplates: buildDefaultCertificateTemplates(now),
  };
}

export function ensureCertificateTemplates(platform: PlatformState) {
  const defaults = buildDefaultCertificateTemplates();
  if (!platform.certificateTemplates?.length) {
    platform.certificateTemplates = defaults;
    return platform.certificateTemplates;
  }
  const byKey = new Map(platform.certificateTemplates.map((item) => [item.key, item]));
  for (const item of defaults) {
    const existing = byKey.get(item.key);
    if (!existing) {
      platform.certificateTemplates.push(item);
      continue;
    }
    existing.logoFileId ??= item.logoFileId;
    // 未自行上傳時，跟隨預設類別 Logo（public/cert-logos）
    if (!existing.logoFileId) existing.logoUrl = item.logoUrl;
    else existing.logoUrl ??= item.logoUrl;
    existing.signatureFileId ??= null;
    if (!existing.signatureFileId) existing.signatureUrl = item.signatureUrl;
    const needsBodyRefresh =
      !existing.body.includes("data-certificate-logo")
      || /單位名稱 Licensee Name[\s\S]{0,240}certificate-center/.test(existing.body);
    if (needsBodyRefresh) existing.body = item.body;
    else if (!existing.body.includes("data-certificate-signature")) {
      existing.body = applyCertificateSignature(existing.body, DEFAULT_AUDITOR_SIGNATURE_PATH);
    }
  }
  return platform.certificateTemplates;
}

function presentCertificateTemplate(item: CertificateTemplateRow) {
  return {
    key: item.key,
    titleZh: item.titleZh,
    titleEn: item.titleEn,
    categoryCode: item.categoryCode,
    matchNote: item.matchNote,
    body: item.body,
    logoUrl: item.logoUrl,
    logoFileId: item.logoFileId,
    signatureUrl: item.signatureUrl,
    signatureFileId: item.signatureFileId,
    version: item.version,
    updatedAt: item.updatedAt,
  };
}

export function listCertificateTemplates(platform: PlatformState, actor: Actor) {
  if (!hasFeature(platform, actor.id, "applications.decide") && !hasFeature(platform, actor.id, "applications.initial_review") && !hasFeature(platform, actor.id, "applications.site_review") && !hasFeature(platform, actor.id, "applications.review")) {
    throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
  }
  return ensureCertificateTemplates(platform).map(presentCertificateTemplate);
}

export function saveCertificateTemplate(
  platform: PlatformState,
  actor: Actor,
  key: CertificateTemplateKey,
  input: { body: string; titleZh?: string; titleEn?: string; expectedVersion: number },
) {
  if (!hasFeature(platform, actor.id, "applications.decide")) {
    throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
  }
  const rows = ensureCertificateTemplates(platform);
  const row = rows.find((item) => item.key === key);
  if (!row) throw new ClientError("找不到證書範本");
  if (row.version !== input.expectedVersion) throw new ClientError("範本已被其他人更新，請重新載入", { code: "CONFLICT", status: 409 });
  row.body = ensureCertificateHtml(input.body);
  if (input.titleZh?.trim()) row.titleZh = input.titleZh.trim();
  if (input.titleEn?.trim()) row.titleEn = input.titleEn.trim();
  row.version += 1;
  row.updatedAt = new Date().toISOString();
  return presentCertificateTemplate(row);
}

export async function uploadCertificateLogo(
  platform: PlatformState,
  actor: Actor,
  data: DemoDataset,
  key: CertificateTemplateKey,
  file: File,
) {
  if (!hasFeature(platform, actor.id, "applications.decide")) {
    throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
  }
  const rows = ensureCertificateTemplates(platform);
  const row = rows.find((item) => item.key === key);
  if (!row) throw new ClientError("找不到證書範本");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (!mime || (mime !== "image/png" && mime !== "image/jpeg")) {
    throw new ClientError("Logo 只接受 JPEG 或 PNG");
  }
  const stored = await rememberFile(data, actor.id, file.name || `${key}-logo`, mime, bytes);
  row.logoFileId = stored.id;
  row.logoUrl = `data:${mime};base64,${stored.contentBase64}`;
  row.version += 1;
  row.updatedAt = new Date().toISOString();
  return presentCertificateTemplate(row);
}

export async function uploadCertificateSignature(
  platform: PlatformState,
  actor: Actor,
  data: DemoDataset,
  key: CertificateTemplateKey,
  file: File,
) {
  if (!hasFeature(platform, actor.id, "applications.decide")) {
    throw new ClientError("這個帳號目前沒有此功能", { status: 403 });
  }
  const rows = ensureCertificateTemplates(platform);
  const row = rows.find((item) => item.key === key);
  if (!row) throw new ClientError("找不到證書範本");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (!mime || (mime !== "image/png" && mime !== "image/jpeg")) {
    throw new ClientError("簽名檔只接受 PNG（建議透明背景）或 JPEG");
  }
  const stored = await rememberFile(data, actor.id, file.name || `${key}-signature`, mime, bytes);
  row.signatureFileId = stored.id;
  row.signatureUrl = `data:${mime};base64,${stored.contentBase64}`;
  row.version += 1;
  row.updatedAt = new Date().toISOString();
  return presentCertificateTemplate(row);
}

async function browserPdfFontBytes() {
  try {
    return new Uint8Array(await (await fetch("/fonts/NotoSansTC-Subset.otf")).arrayBuffer());
  } catch {
    return null;
  }
}

function canvasPngBytes(canvas: HTMLCanvasElement) {
  const url = canvas.toDataURL("image/png");
  return Uint8Array.from(atob(url.split(",")[1] ?? ""), (char) => char.charCodeAt(0));
}

export async function renderCertificateBrowserPdf(input: { title: string; certificateNo: string; body: string; logoUrl?: string | null; signatureUrl?: string | null; annex?: { organizationName: string; items: ProductAnnexItem[] } | null; wrapAnnex?: boolean }) {
  if (input.signatureUrl) input = { ...input, body: applyCertificateSignature(input.body, input.signatureUrl) };
  else if (!/data-certificate-signature/i.test(input.body)) input = { ...input, body: applyCertificateSignature(input.body) };
  const embeddedLogo = input.body.match(/<img[^>]+class="[^"]*certificate-logo[^"]*"[^>]+src="([^"]+)"/i)?.[1]
    ?? input.body.match(/<img[^>]+src="([^"]+)"[^>]+class="[^"]*certificate-logo/i)?.[1]
    ?? null;
  const embeddedSig = input.body.match(/<img[^>]+class="[^"]*certificate-signature[^"]*"[^>]+src="([^"]+)"/i)?.[1]
    ?? input.body.match(/<img[^>]+src="([^"]+)"[^>]+class="[^"]*certificate-signature/i)?.[1]
    ?? DEFAULT_AUDITOR_SIGNATURE_PATH;
  const [logo, signature] = await Promise.all([
    loadBrowserImage(input.logoUrl || embeddedLogo),
    loadBrowserImage(embeddedSig),
  ]);
  const font = new FontFace("NotoSansTC", "url(/fonts/NotoSansTC-Subset.otf)");
  await font.load();
  document.fonts.add(font);
  const canvas = document.createElement("canvas");
  canvas.width = CONTRACT_PAGE_WIDTH;
  canvas.height = CONTRACT_PAGE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new ClientError("無法產生證書 PDF");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
  context.fillStyle = "#1a1916";

  const pages: Uint8Array[] = [];
  const textPages: PdfTextRun[][] = [];
  const certRuns: PdfTextRun[] = [];
  paintCertificate(
    {
      fillText(text, x, y, size) {
        certRuns.push({ text, x, y, size });
        context.font = `${size}px NotoSansTC`;
        context.fillStyle = "#1a1916";
        context.textAlign = "left";
        context.textBaseline = "alphabetic";
        context.fillText(text, x, y);
      },
      measureText(text, size) {
        context.font = `${size}px NotoSansTC`;
        return context.measureText(text).width;
      },
      drawLogo(centerX, topY, maxW, maxH) {
        if (!logo) return 0;
        const scale = Math.min(maxW / logo.width, maxH / logo.height, 1);
        const w = logo.width * scale;
        const h = logo.height * scale;
        context.drawImage(logo, centerX - w / 2, topY, w, h);
        return h;
      },
      drawAuditorSignature(x, topY, maxW, maxH) {
        if (!signature) return 0;
        const scale = Math.min(maxW / signature.width, maxH / signature.height, 1);
        const w = signature.width * scale;
        const h = signature.height * scale;
        context.drawImage(signature, x, topY, w, h);
        return h;
      },
      drawSignatureLine(x, y, width) {
        context.save();
        context.strokeStyle = "#1a1916";
        context.lineWidth = 1.5;
        context.setLineDash([3, 5]);
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + width, y);
        context.stroke();
        context.restore();
      },
    },
    { body: ensureCertificateHtml(input.body) },
  );

  pages.push(canvasPngBytes(canvas));
  textPages.push(certRuns);

  if (input.annex) {
    let annexCanvas = document.createElement("canvas");
    annexCanvas.width = CONTRACT_PAGE_WIDTH;
    annexCanvas.height = CONTRACT_PAGE_HEIGHT;
    let annexContext = annexCanvas.getContext("2d");
    if (!annexContext) throw new ClientError("無法產生證書附件 PDF");
    let annexRuns: PdfTextRun[] = [];
    const clearAnnex = () => {
      if (!annexContext) return;
      annexContext.fillStyle = "#ffffff";
      annexContext.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
      annexContext.fillStyle = "#1a1916";
      annexContext.strokeStyle = "#1a1916";
    };
    clearAnnex();
    paintProductAnnex(
      {
        fillText(text, x, y, size) {
          if (!annexContext) return;
          annexRuns.push({ text, x, y, size });
          annexContext.font = `${size}px NotoSansTC`;
          annexContext.fillStyle = "#1a1916";
          annexContext.textAlign = "left";
          annexContext.textBaseline = "alphabetic";
          annexContext.fillText(text, x, y);
        },
        measureText(text, size) {
          if (!annexContext) return text.length * size * 0.6;
          annexContext.font = `${size}px NotoSansTC`;
          return annexContext.measureText(text).width;
        },
        strokeRect(x, y, width, height, lineWidth = 2) {
          if (!annexContext) return;
          annexContext.strokeStyle = "#111111";
          annexContext.lineWidth = lineWidth;
          annexContext.strokeRect(x, y, width, height);
        },
        fillRect(x, y, width, height, color) {
          if (!annexContext) return;
          annexContext.fillStyle = color;
          annexContext.fillRect(x, y, width, height);
          annexContext.fillStyle = "#1a1916";
        },
        newPage() {
          pages.push(canvasPngBytes(annexCanvas));
          textPages.push(annexRuns);
          annexCanvas = document.createElement("canvas");
          annexCanvas.width = CONTRACT_PAGE_WIDTH;
          annexCanvas.height = CONTRACT_PAGE_HEIGHT;
          annexContext = annexCanvas.getContext("2d");
          annexRuns = [];
          clearAnnex();
        },
      },
      { certificateNo: input.certificateNo, organizationName: input.annex.organizationName, items: input.annex.items },
      { wrapCells: input.wrapAnnex !== false },
    );
    pages.push(canvasPngBytes(annexCanvas));
    textPages.push(annexRuns);
  }

  return pngPagesToPdf(pages, { textPages, fontBytes: await browserPdfFontBytes() });
}

export function mockOrganizationPipelineUnlocked(platform: PlatformState, organizationId: string) {
  return platform.payments
    .filter((item) => item.organizationId === organizationId && (item.kind ?? "VERIFICATION") === "VERIFICATION")
    .some((item) => presentPayment(item, platform).pipelineUnlocked === true);
}

export function assertMockServiceUnlocked(platform: PlatformState, actor: Actor, message = "請先完成方案付款與核帳後，才能使用此功能") {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) return;
  if (!mockOrganizationPipelineUnlocked(platform, actor.organizationId)) {
    throw new ClientError(message, { status: 403, code: "FORBIDDEN" });
  }
}

export function hasFeature(platform: PlatformState, userId: string, featureKey: string) {
  return platform.features.some((item) => item.userId === userId && item.featureKey === featureKey && item.enabled);
}

/** 示範專職帳：依信箱固定權限，避免舊 mock／預設承辦權把會計、初審混進複審池。 */
const DEMO_STAFF_FEATURE_KEYS: Record<string, readonly string[]> = {
  "accountant@example.test": ["payments.reconcile", "reports.export"],
  "officer.lin@example.test": ["applications.initial_review", "payments.quote", "contracts.issue", "reports.export"],
  "officer.chen@example.test": ["applications.site_review", "applications.decide", "contracts.issue", "reports.export"],
};

export function demoStaffFeatureEnabled(email: string, role: UserRole, featureKey: (typeof PLATFORM_FEATURES)[number]["key"]) {
  const keys = DEMO_STAFF_FEATURE_KEYS[email];
  if (keys) return keys.includes(featureKey);
  return defaultFeatureEnabled(role, featureKey);
}

export function repairDemoStaffFeatures(platform: PlatformState, users: Array<{ id: string; email: string; role: UserRole }>) {
  for (const user of users) {
    const keys = DEMO_STAFF_FEATURE_KEYS[user.email];
    if (!keys) continue;
    grantAccountFeatures(platform, user, [...keys]);
  }
}

export function ensureAccountFeatures(platform: PlatformState, users: Array<{ id: string; role: UserRole }>) {
  const storedOnAccount = platform.features.some((item) => item.userId);
  if (!storedOnAccount) platform.features = [];
  for (const user of users) {
    const manageEnabled = hasFeature(platform, user.id, "payments.manage");
    const legacyReviewEnabled = hasFeature(platform, user.id, "applications.review");
    const alreadyHasRows = platform.features.some((item) => item.userId === user.id);
    // 已有專屬權限列的帳號補新鍵時預設關閉，避免會計等誤開初審／複審。
    const useRoleDefaults = !alreadyHasRows;
    for (const feature of PLATFORM_FEATURES) {
      if (platform.features.some((item) => item.userId === user.id && item.featureKey === feature.key)) continue;
      const backfillFromManage =
        manageEnabled && (feature.key === "payments.quote" || feature.key === "payments.reconcile");
      const backfillFromReview =
        legacyReviewEnabled
        && (feature.key === "applications.initial_review" || feature.key === "applications.site_review");
      platform.features.push({
        userId: user.id,
        featureKey: feature.key,
        label: feature.label,
        enabled: backfillFromManage || backfillFromReview || (useRoleDefaults && defaultFeatureEnabled(user.role, feature.key)),
      });
    }
    if (legacyReviewEnabled) {
      for (const key of ["applications.initial_review", "applications.site_review"] as const) {
        const row = platform.features.find((item) => item.userId === user.id && item.featureKey === key);
        if (row) row.enabled = true;
      }
    }
  }
}

function assertFeature(platform: PlatformState, actor: Actor, featureKey: string) {
  if (!hasFeature(platform, actor.id, featureKey)) throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
}

function assertAnyFeature(platform: PlatformState, actor: Actor, featureKeys: readonly string[]) {
  if (!featureKeys.some((key) => hasFeature(platform, actor.id, key))) {
    throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
  }
}

function assertIntegration(platform: PlatformState, key: string) {
  const row = platform.integrations.find((item) => item.key === key);
  if (row && !row.enabled) throw new ClientError(`${row.label}尚未啟用`, { status: 403, code: "FORBIDDEN" });
}

function present(content: PlatformState["contents"][number], files: DemoDataset["files"]): AdminSiteSlot {
  const file = content.imageFileId ? files.find((item) => item.id === content.imageFileId) : undefined;
  return {
    ...content,
    imageUrl: file ? `data:${file.mimeType};base64,${file.contentBase64}` : null,
  };
}

function publishedSlot(platform: PlatformState, files: DemoDataset["files"], slot: ContentSlot) {
  const row = platform.contents.find((item) => item.slot === slot);
  return row?.isPublished ? present(row, files) : null;
}

function imageUrlFor(fileId: string | null | undefined, files: DemoDataset["files"]) {
  const file = fileId ? files.find((item) => item.id === fileId) : undefined;
  return file ? `data:${file.mimeType};base64,${file.contentBase64}` : null;
}

function publicEntry(entry: PlatformState["entries"][number], files: DemoDataset["files"]) {
  return {
    id: entry.id,
    kind: entry.kind,
    slug: entry.slug,
    groupLabel: entry.groupLabel,
    title: entry.title,
    summary: entry.summary,
    body: entry.body,
    note: entry.note,
    youtubeUrl: entry.youtubeUrl ?? "",
    imageUrl: imageUrlFor(entry.imageFileId, files),
    publishedOn: entry.publishedOn,
    sortOrder: entry.sortOrder,
  };
}

const halalTypo = /HALA(?!L)/g;

export function fixHalalSpelling(platform: PlatformState) {
  const fix = (text: string) => text.replace(halalTypo, "HALAL");
  for (const item of platform.contents) {
    item.eyebrow = fix(item.eyebrow);
    item.title = fix(item.title);
    item.subtitle = fix(item.subtitle);
    item.body = fix(item.body);
  }
  for (const entry of platform.entries ?? []) {
    entry.title = fix(entry.title);
    entry.summary = fix(entry.summary);
    entry.body = fix(entry.body);
  }
  for (const template of [platform.template, ...(platform.templates ?? [])]) {
    if (template.code === "HALA_SERVICE_V1") template.code = CONTRACT_TEMPLATE_CODE;
    template.title = fix(template.title);
    template.body = fix(template.body);
  }
}

export function ensureOperationSetting(platform: PlatformState) {
  platform.operationSetting ??= {
    renewalReminderDays: 60,
    renewalDiscountPercent: 0,
    certificateTermMonths: 12,
    attachmentMaxBytes: 10 * 1024 * 1024,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  platform.operationSetting.attachmentMaxBytes ??= 10 * 1024 * 1024;
  platform.operationSetting.renewalDiscountPercent ??= 0;
  platform.operationSetting.paymentDueDays ??= 60;
  platform.operationSetting.remitBankName ??= "";
  platform.operationSetting.remitBranchName ??= "";
  platform.operationSetting.remitBankCode ??= "";
  platform.operationSetting.remitAccountNo ??= "";
  platform.operationSetting.remitAccountName ??= "";
  return platform.operationSetting;
}

export function readOperationSetting(platform: PlatformState) {
  const row = ensureOperationSetting(platform);
  const attachmentMaxBytes = row.attachmentMaxBytes ?? 10 * 1024 * 1024;
  return {
    renewalReminderDays: row.renewalReminderDays,
    renewalDiscountPercent: row.renewalDiscountPercent ?? 0,
    certificateTermMonths: row.certificateTermMonths,
    attachmentMaxBytes,
    attachmentMaxMb: Math.round(attachmentMaxBytes / (1024 * 1024)),
    paymentDueDays: row.paymentDueDays ?? 60,
    remitBankName: row.remitBankName ?? "",
    remitBranchName: row.remitBranchName ?? "",
    remitBankCode: row.remitBankCode ?? "",
    remitAccountNo: row.remitAccountNo ?? "",
    remitAccountName: row.remitAccountName ?? "",
    version: row.version,
  };
}

export function saveOperationSetting(platform: PlatformState, actor: Actor, raw: unknown) {
  const current = ensureOperationSetting(platform);
  let input;
  try {
    input = operationSettingWriteSchema.parse(raw);
  } catch (error) {
    if (error instanceof ZodError) throw new ClientError(error.issues[0]?.message ?? "設定不正確", { status: 400, code: "VALIDATION_ERROR" });
    throw error;
  }
  if (input.renewalReminderDays !== undefined) assertFeature(platform, actor, "contracts.issue");
  if (input.renewalDiscountPercent !== undefined) assertFeature(platform, actor, "payments.manage");
  if (input.certificateTermMonths !== undefined) assertFeature(platform, actor, "applications.decide");
  if (input.attachmentMaxMb !== undefined) assertFeature(platform, actor, "users.manage");
  if ([input.paymentDueDays, input.remitBankName, input.remitBranchName, input.remitBankCode, input.remitAccountNo, input.remitAccountName].some((item) => item !== undefined)) {
    assertFeature(platform, actor, "payments.manage");
  }
  if (current.version !== input.expectedVersion) throw new ClientError("設定已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  if (input.renewalReminderDays !== undefined) current.renewalReminderDays = input.renewalReminderDays;
  if (input.renewalDiscountPercent !== undefined) current.renewalDiscountPercent = input.renewalDiscountPercent;
  if (input.certificateTermMonths !== undefined) current.certificateTermMonths = input.certificateTermMonths;
  if (input.attachmentMaxMb !== undefined) current.attachmentMaxBytes = input.attachmentMaxMb * 1024 * 1024;
  if (input.paymentDueDays !== undefined) current.paymentDueDays = input.paymentDueDays;
  if (input.remitBankName !== undefined) current.remitBankName = input.remitBankName;
  if (input.remitBranchName !== undefined) current.remitBranchName = input.remitBranchName;
  if (input.remitBankCode !== undefined) current.remitBankCode = input.remitBankCode;
  if (input.remitAccountNo !== undefined) current.remitAccountNo = input.remitAccountNo;
  if (input.remitAccountName !== undefined) current.remitAccountName = input.remitAccountName;
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  return readOperationSetting(platform);
}

function ensureCaseInfoCopy(platform: PlatformState) {
  platform.caseInfoCopy ??= { copies: {}, version: 1, updatedAt: new Date().toISOString() };
  platform.caseInfoCopy.copies ??= {};
  platform.caseInfoCopy.version ??= 1;
  return platform.caseInfoCopy;
}

export function readCaseInfoCopy(platform: PlatformState) {
  const row = ensureCaseInfoCopy(platform);
  return { version: row.version, copies: resolveCaseInfoCopies(row.copies) };
}

export function readAdminCaseInfoCopy(platform: PlatformState, actor: Actor) {
  assertFeature(platform, actor, "applications.decide");
  const row = ensureCaseInfoCopy(platform);
  const overrides = normalizeCaseInfoCopyOverrides(row.copies);
  return {
    version: row.version,
    copies: resolveCaseInfoCopies(overrides),
    overrides,
    slots: CASE_INFO_COPY_SLOTS.map((slot) => ({
      key: slot.key,
      page: slot.page,
      label: slot.label,
      scenario: slot.scenario,
      defaultText: slot.defaultText,
      requiredVars: [...slot.requiredVars],
      maxLength: slot.maxLength,
    })),
  };
}

export function saveCaseInfoCopy(platform: PlatformState, actor: Actor, raw: unknown) {
  assertFeature(platform, actor, "applications.decide");
  let input;
  try {
    input = caseInfoCopyWriteSchema.parse(raw);
  } catch (error) {
    if (error instanceof ZodError) throw new ClientError(error.issues[0]?.message ?? "設定不正確", { status: 400, code: "VALIDATION_ERROR" });
    throw error;
  }
  if (!isCaseInfoCopyKey(input.key)) throw new ClientError("沒有這個文案情境", { status: 400, code: "VALIDATION_ERROR" });
  const issue = validateCaseInfoCopyText(input.key, input.text);
  if (issue) throw new ClientError(issue, { status: 400, code: "VALIDATION_ERROR" });
  const current = ensureCaseInfoCopy(platform);
  if (current.version !== input.expectedVersion) throw new ClientError("設定已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  const overrides = normalizeCaseInfoCopyOverrides(current.copies);
  const nextText = input.text.replace(/\r\n/g, "\n").trim();
  if (nextText === CASE_INFO_COPY_DEFAULTS[input.key]) delete overrides[input.key];
  else overrides[input.key] = nextText;
  current.copies = overrides;
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  return readAdminCaseInfoCopy(platform, actor);
}

function ensureSystemConnection(platform: PlatformState) {
  platform.systemConnection ??= {
    supportEnabled: false,
    supportLabel: "客服",
    supportUrl: "",
    smtpHost: "",
    smtpPort: null,
    smtpUser: "",
    smtpFrom: "",
    smtpPassword: "",
    ecpayEnv: "",
    ecpayMerchantId: "",
    ecpayHashKey: "",
    ecpayHashIv: "",
    version: 1,
  };
  return platform.systemConnection;
}

export function readSystemConnection(platform: PlatformState) {
  const row = ensureSystemConnection(platform);
  const ecpayEnv = row.ecpayEnv === "production" || row.ecpayEnv === "stage" ? row.ecpayEnv : "stage";
  return {
    supportEnabled: row.supportEnabled,
    supportLabel: row.supportLabel,
    supportUrl: row.supportUrl,
    smtpHost: row.smtpHost,
    smtpPort: row.smtpPort ?? 587,
    smtpUser: row.smtpUser,
    smtpFrom: row.smtpFrom,
    smtpPasswordSet: Boolean(row.smtpPassword),
    ecpayEnv,
    ecpayMerchantId: row.ecpayMerchantId,
    ecpayHashKeySet: Boolean(row.ecpayHashKey),
    ecpayHashIvSet: Boolean(row.ecpayHashIv),
    version: row.version,
  };
}

export function saveSystemConnection(platform: PlatformState, actor: Actor, raw: unknown) {
  assertFeature(platform, actor, "users.manage");
  const current = ensureSystemConnection(platform);
  let input;
  try {
    input = systemConnectionWriteSchema.parse(raw);
  } catch (error) {
    if (error instanceof ZodError) throw new ClientError(error.issues[0]?.message ?? "設定不正確", { status: 400, code: "VALIDATION_ERROR" });
    throw error;
  }
  if (current.version !== input.expectedVersion) throw new ClientError("設定已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  if (input.supportEnabled !== undefined) current.supportEnabled = input.supportEnabled;
  if (input.supportLabel !== undefined) current.supportLabel = input.supportLabel;
  if (input.supportUrl !== undefined) current.supportUrl = input.supportUrl;
  if (input.smtpHost !== undefined) current.smtpHost = input.smtpHost;
  if (input.smtpPort !== undefined) current.smtpPort = input.smtpPort;
  if (input.smtpUser !== undefined) current.smtpUser = input.smtpUser;
  if (input.smtpFrom !== undefined) current.smtpFrom = input.smtpFrom;
  const password = input.smtpPassword?.replace(/\s+/g, "") ?? "";
  if (password) current.smtpPassword = password;
  if (input.ecpayEnv !== undefined) current.ecpayEnv = input.ecpayEnv;
  if (input.ecpayMerchantId !== undefined) current.ecpayMerchantId = input.ecpayMerchantId;
  const hashKey = input.ecpayHashKey?.replace(/\s+/g, "") ?? "";
  const hashIv = input.ecpayHashIv?.replace(/\s+/g, "") ?? "";
  if (hashKey) current.ecpayHashKey = hashKey;
  if (hashIv) current.ecpayHashIv = hashIv;
  current.version += 1;
  return readSystemConnection(platform);
}

export function ensureEditorial(platform: PlatformState) {
  const now = new Date().toISOString();
  platform.entries ??= [];
  for (const item of platform.contents) {
    if (!item.youtubeUrl) item.youtubeUrl = "";
  }
  for (const entry of platform.entries) {
    if (!entry.youtubeUrl) entry.youtubeUrl = "";
    if (entry.imageFileId == null) entry.imageFileId = null;
    if (entry.imageUrl == null) entry.imageUrl = null;
  }
  for (const slot of Object.values(ContentSlot)) {
    if (platform.contents.some((item) => item.slot === slot)) continue;
    platform.contents.push({
      slot,
      ...DEFAULT_SITE_CONTENT[slot],
      imageUrl: null,
      imageFileId: null,
      isPublished: slot !== ContentSlot.SUPPORT,
      version: 1,
      updatedAt: now,
    });
  }
  for (const kind of Object.values(EditorialKind)) {
    const seeds = DEFAULT_EDITORIAL.filter((item) => item.kind === kind);
    if (kind === EditorialKind.CATEGORY_INTRO) {
      for (const item of seeds) {
        const existing = platform.entries.find((entry) => entry.kind === kind && entry.slug === item.slug);
        if (!existing) {
          platform.entries.push({
            id: crypto.randomUUID(),
            ...item,
            note: "official-icd-v1",
            youtubeUrl: "",
            imageFileId: null,
            imageUrl: null,
            isPublished: true,
            version: 1,
            updatedAt: now,
          });
          continue;
        }
        const stale = !existing.note || existing.note === "official-icd-v1" || existing.note === "pending-official-icd-v1" || existing.body.includes("依餐廳申請表") || existing.body.includes("依食用品申請表") || existing.body.includes("依旅宿申請表");
        if (!stale) continue;
        existing.title = item.title;
        existing.summary = item.summary;
        existing.body = item.body;
        existing.note = "official-icd-v1";
        existing.sortOrder = item.sortOrder;
        existing.updatedAt = now;
      }
      continue;
    }
    if (platform.entries.some((item) => item.kind === kind)) continue;
    platform.entries.push(
      ...seeds.map((item) => ({
        id: crypto.randomUUID(),
        ...item,
        youtubeUrl: "",
        imageFileId: null,
        imageUrl: null,
        isPublished: true,
        version: 1,
        updatedAt: now,
      })),
    );
  }
}

export function publicSite(platform: PlatformState, files: DemoDataset["files"]) {
  return {
    hero: publishedSlot(platform, files, ContentSlot.HOME_HERO),
    banner: publishedSlot(platform, files, ContentSlot.HOME_BANNER),
    about: publishedSlot(platform, files, ContentSlot.ABOUT),
    newsIntro: publishedSlot(platform, files, ContentSlot.NEWS_INTRO),
    verification: publishedSlot(platform, files, ContentSlot.VERIFICATION),
    faq: publishedSlot(platform, files, ContentSlot.FAQ),
    training: publishedSlot(platform, files, ContentSlot.TRAINING),
    support: (() => {
      const connection = ensureSystemConnection(platform);
      if (!connection.supportEnabled || !connection.supportUrl) return null;
      return {
        slot: ContentSlot.SUPPORT,
        eyebrow: "客服",
        title: connection.supportLabel,
        subtitle: "前台右下角的按鈕。",
        body: "",
        ctaLabel: connection.supportLabel,
        ctaHref: connection.supportUrl,
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        youtubeUrl: "",
        imageUrl: null,
      };
    })(),
    entries: platform.entries.filter((item) => item.isPublished).map((item) => publicEntry(item, files)),
  };
}

export function adminSite(platform: PlatformState, actor: Actor, files: DemoDataset["files"]) {
  assertFeature(platform, actor, "cms.edit");
  return platform.contents.map((item) => present(item, files));
}

function parseEditorial(error: unknown): never {
  if (error instanceof ZodError) throw new ClientError(error.issues[0]?.message ?? "內容不正確", { status: 400, code: "VALIDATION_ERROR" });
  throw error;
}

export function adminEntries(platform: PlatformState, actor: Actor, files: DemoDataset["files"]) {
  assertFeature(platform, actor, "cms.edit");
  return platform.entries.map((entry) => ({ ...entry, youtubeUrl: entry.youtubeUrl ?? "", imageUrl: imageUrlFor(entry.imageFileId, files) }));
}

export function createEntry(platform: PlatformState, actor: Actor, raw: unknown) {
  assertFeature(platform, actor, "cms.edit");
  let input;
  try {
    input = editorialCreateSchema.parse(raw);
  } catch (error) {
    parseEditorial(error);
  }
  if (input.kind === EditorialKind.CATEGORY_INTRO) throw new ClientError("類別介紹不能新增，請修改現有的七段", { status: 400, code: "VALIDATION_ERROR" });
  if (platform.entries.some((item) => item.kind === input.kind && item.slug === input.slug)) throw new ClientError("這個代碼已經用過", { status: 400, code: "VALIDATION_ERROR" });
  const created: PlatformState["entries"][number] = { id: crypto.randomUUID(), ...input, imageFileId: null, imageUrl: null, version: 1, updatedAt: new Date().toISOString() };
  platform.entries.push(created);
  return created;
}

export function updateEntry(platform: PlatformState, actor: Actor, id: string, raw: unknown) {
  assertFeature(platform, actor, "cms.edit");
  const current = platform.entries.find((item) => item.id === id);
  if (!current) throw new ClientError("找不到這則內容", { status: 404, code: "NOT_FOUND" });
  let input;
  try {
    input = editorialUpdateSchemaFor(current.kind).parse(raw);
  } catch (error) {
    parseEditorial(error);
  }
  if (current.version !== input.expectedVersion) throw new ClientError("內容已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  current.groupLabel = input.groupLabel;
  current.title = input.title;
  current.summary = input.summary;
  current.body = input.body;
  current.note = input.note;
  current.youtubeUrl = input.youtubeUrl;
  current.publishedOn = input.publishedOn;
  current.sortOrder = input.sortOrder;
  current.isPublished = input.isPublished;
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  return current;
}

export function deleteEntry(platform: PlatformState, actor: Actor, id: string) {
  assertFeature(platform, actor, "cms.edit");
  const index = platform.entries.findIndex((item) => item.id === id);
  if (index < 0) throw new ClientError("找不到這則內容", { status: 404, code: "NOT_FOUND" });
  if (platform.entries[index]?.kind === EditorialKind.CATEGORY_INTRO) throw new ClientError("類別介紹不能刪除，可以改成不發布", { status: 400, code: "VALIDATION_ERROR" });
  platform.entries.splice(index, 1);
}

export function saveSite(platform: PlatformState, actor: Actor, files: DemoDataset["files"], slot: ContentSlot, input: SiteSlotInput) {
  assertFeature(platform, actor, "cms.edit");
  const current = platform.contents.find((item) => item.slot === slot);
  if (!current || current.version !== input.expectedVersion) throw new ClientError("內容已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  current.eyebrow = input.eyebrow;
  current.title = input.title;
  current.subtitle = input.subtitle;
  current.body = input.body;
  current.ctaLabel = input.ctaLabel;
  current.ctaHref = input.ctaHref;
  current.secondaryCtaLabel = input.secondaryCtaLabel;
  current.secondaryCtaHref = input.secondaryCtaHref;
  current.youtubeUrl = input.youtubeUrl;
  current.isPublished = input.isPublished;
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  return present(current, files);
}

export async function uploadSiteImage(platform: PlatformState, actor: Actor, data: DemoDataset, slot: ContentSlot, file: File) {
  assertFeature(platform, actor, "cms.edit");
  assertIntegration(platform, "media");
  const current = platform.contents.find((item) => item.slot === slot);
  if (!current) throw new ClientError("找不到版位", { status: 404 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (!mime || mime === "application/pdf") throw new ClientError("圖片只接受 JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
  const stored = await rememberFile(data, actor.id, file.name || "image", mime, bytes);
  current.imageFileId = stored.id;
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  return present(current, data.files);
}

export async function uploadEntryImage(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, file: File) {
  assertFeature(platform, actor, "cms.edit");
  assertIntegration(platform, "media");
  const current = platform.entries.find((item) => item.id === id);
  if (!current) throw new ClientError("找不到這則內容", { status: 404 });
  if (current.kind !== EditorialKind.NEWS && current.kind !== EditorialKind.HOME_GALLERY) throw new ClientError("只有最新消息與首頁圖庫可以上傳圖片", { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (!mime || mime === "application/pdf") throw new ClientError("圖片只接受 JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
  const stored = await rememberFile(data, actor.id, file.name || "image", mime, bytes);
  current.imageFileId = stored.id;
  current.imageUrl = `data:${stored.mimeType};base64,${stored.contentBase64}`;
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  return current;
}

export function myContracts(platform: PlatformState, actor: Actor, data?: DemoDataset) {
  assertFeature(platform, actor, "contracts.sign");
  return platform.contracts
    .filter((item) =>
      item.organizationId === actor.organizationId
      && item.status !== ContractStatus.VOID
      && item.status !== ContractStatus.PREPARED
      && mockApplicantMayAccessContract(platform, item, data)
    )
    .map((item) => strip(item, data));
}

function mockApplicantMayAccessContract(
  platform: PlatformState,
  row: { status: string; paymentId?: string | null },
  data?: DemoDataset,
) {
  if (row.status !== ContractStatus.ISSUED || !row.paymentId) return true;
  const payment = platform.payments.find((item) => item.id === row.paymentId);
  if (!payment) return true;
  return presentPayment(payment, platform, data).pipelineUnlocked === true;
}

export function contractOf(platform: PlatformState, actor: Actor, id: string, data?: DemoDataset) {
  const row = platform.contracts.find((item) => item.id === id);
  if (!row) throw new ClientError("找不到合約", { status: 404, code: "NOT_FOUND" });
  if (actor.role === UserRole.APPLICANT) {
    if (row.organizationId !== actor.organizationId || row.status === ContractStatus.VOID || row.status === ContractStatus.PREPARED) {
      throw new ClientError(row.status === ContractStatus.VOID ? "這份合約已收回" : "找不到合約", { status: 404, code: "NOT_FOUND" });
    }
    if (!mockApplicantMayAccessContract(platform, row, data)) {
      throw new ClientError("找不到合約", { status: 404, code: "NOT_FOUND" });
    }
    assertFeature(platform, actor, "contracts.sign");
  } else {
    const canIssue = hasFeature(platform, actor.id, "contracts.issue");
    const canReconcile = hasFeature(platform, actor.id, "payments.reconcile");
    const caseDraftReadable = canReconcile
      && Boolean(row.paymentId)
      && (row.status === ContractStatus.PREPARED || row.status === ContractStatus.ISSUED);
    if (!canIssue && !caseDraftReadable) {
      throw new ClientError("這個帳號目前沒有此功能", { status: 403, code: "FORBIDDEN" });
    }
  }
  return row;
}

type TemplateRow = NonNullable<PlatformState["templates"]>[number];

export function templateRows(platform: PlatformState): TemplateRow[] {
  if (!platform.templates?.length) {
    platform.templates = [{ ...platform.template, revision: platform.template.revision ?? 1, isActive: platform.template.isActive ?? true }];
  }
  return platform.templates;
}

function rememberTemplate(platform: PlatformState, row: TemplateRow) {
  const rows = templateRows(platform);
  const index = rows.findIndex((item) => item.id === row.id);
  if (index >= 0) rows[index] = row;
  else rows.unshift(row);
  if (platform.template.id === row.id) platform.template = row;
  return row;
}

export function listTemplates(platform: PlatformState, actor: Actor) {
  assertAnyFeature(platform, actor, ["contracts.issue", "payments.reconcile"]);
  return [...templateRows(platform)]
    .map((item) => ({
      ...item,
      body: applyContractTermDatesToBody(item.body, { issuedOn: "", startsOn: "", expiresOn: "" }),
      isActive: item.isActive !== false,
    }))
    .sort((a, b) => a.title.localeCompare(b.title, "zh-Hant") || b.revision - a.revision);
}

function createOfficialTemplateRevision(platform: PlatformState, code: string, input: { title: string; body: string }) {
  if (!isOfficialContractTemplateCode(code)) {
    throw new ClientError("只能為場域、產品或旅行社合約新增版本", { status: 400, code: "VALIDATION_ERROR" });
  }
  const revision = Math.max(0, ...templateRows(platform).filter((item) => item.code === code).map((item) => item.revision)) + 1;
  for (const item of templateRows(platform)) {
    if (item.code === code) item.isActive = false;
  }
  const row: TemplateRow = { id: crypto.randomUUID(), code, revision, title: input.title, body: ensureContractHtml(input.body), version: 1, isActive: true, updatedAt: new Date().toISOString() };
  templateRows(platform).unshift(row);
  return row;
}

export function createTemplate(platform: PlatformState, actor: Actor, input: { title: string; body: string; code?: string }) {
  assertFeature(platform, actor, "contracts.issue");
  if (!input.code) throw new ClientError("請指定場域、產品或旅行社合約類型", { status: 400, code: "VALIDATION_ERROR" });
  return createOfficialTemplateRevision(platform, input.code, input);
}

export function createTemplateVersion(platform: PlatformState, actor: Actor, id: string, input: { title: string; body: string }) {
  assertFeature(platform, actor, "contracts.issue");
  const current = templateRows(platform).find((item) => item.id === id);
  if (!current) throw new ClientError("找不到合約範本", { status: 404 });
  return createOfficialTemplateRevision(platform, current.code, input);
}

export function activateTemplate(platform: PlatformState, actor: Actor, id: string) {
  assertFeature(platform, actor, "contracts.issue");
  const current = templateRows(platform).find((item) => item.id === id);
  if (!current) throw new ClientError("找不到合約範本", { status: 404 });
  if (!isOfficialContractTemplateCode(current.code)) {
    throw new ClientError("舊的非正式範本不能設為啟用", { status: 400, code: "VALIDATION_ERROR" });
  }
  for (const item of templateRows(platform)) {
    if (item.code === current.code) item.isActive = item.id === id;
  }
  return current;
}

export function saveTemplate(platform: PlatformState, actor: Actor, id: string, input: { title: string; body: string; expectedVersion: number }) {
  assertFeature(platform, actor, "contracts.issue");
  const current = templateRows(platform).find((item) => item.id === id);
  if (!current) throw new ClientError("找不到合約範本", { status: 404 });
  if (current.version !== input.expectedVersion) throw new ClientError("範本已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  return rememberTemplate(platform, { ...current, title: input.title, body: ensureContractHtml(input.body), version: current.version + 1, updatedAt: new Date().toISOString() });
}

export function adminContracts(platform: PlatformState, actor: Actor, data?: DemoDataset) {
  assertAnyFeature(platform, actor, [
    "applications.initial_review",
    "applications.site_review",
    "applications.review",
    "applications.decide",
    "payments.quote",
    "payments.reconcile",
    "payments.manage",
    "contracts.issue",
  ]);
  return platform.contracts.map((item) => strip(item, data));
}

export function issueContract(
  platform: PlatformState,
  actor: Actor,
  data: DemoDataset,
  input: {
    organizationId: string;
    templateId: string;
    applicationId?: string | null;
    paymentId?: string | null;
    reconcileNote?: string;
    siteName: string;
    feeAmount: string;
    checkHalalKitchen?: boolean;
    checkHalalRestaurant?: boolean;
    checkMuslimFriendlyRestaurant?: boolean;
    checkMealBreakfast?: boolean;
    checkMealLunch?: boolean;
    checkMealDinner?: boolean;
    checkMealDrink?: boolean;
    checkMealSnack?: boolean;
    checkFullHalalKitchen?: boolean;
    checkPartialKitchen?: boolean;
    checkRestaurantRestroom?: boolean;
    lodgingWithBreakfast?: boolean;
    lodgingWithoutBreakfast?: boolean;
    itemBreakfast?: boolean;
    itemGuestRoom?: boolean;
    checkExperience?: boolean;
    checkExperienceWithFood?: boolean;
    checkExperienceWithoutFood?: boolean;
    checkEnvironment?: boolean;
    checkShop?: boolean;
    productFood?: boolean;
    productNonFood?: boolean;
    productCount1?: boolean;
    productCount2?: boolean;
    productCount3?: boolean;
    productCount4?: boolean;
    productCount5?: boolean;
    productCount6?: boolean;
    productCount7?: boolean;
    productNameZh1?: string;
    productNameEn1?: string;
    productNameZh2?: string;
    productNameEn2?: string;
    productNameZh3?: string;
    productNameEn3?: string;
    productNameZh4?: string;
    productNameEn4?: string;
    productNameZh5?: string;
    productNameEn5?: string;
    productNameZh6?: string;
    productNameEn6?: string;
    productNameZh7?: string;
    productNameEn7?: string;
    partyBName?: string;
    partyBAddress?: string;
    partyBOwner?: string;
    partyBTaxId?: string;
    signYear?: string;
    signMonth?: string;
    signDay?: string;
    bodySnapshot?: string;
  },
) {
  assertFeature(platform, actor, "contracts.issue");
  const organization = data.organizations.find((item) => item.id === input.organizationId);
  const template = templateRows(platform).find((item) => item.id === input.templateId);
  if (!organization || !template) throw new ClientError("找不到業者或合約範本", { status: 404 });
  const paymentId = input.paymentId ?? null;
  if (!paymentId) {
    throw new ClientError("請指定已核帳的方案付款後再確認合約內容", { status: 400, code: "VALIDATION_ERROR" });
  }
  const paidPayment = platform.payments.find((item) => item.id === paymentId);
  if (!paidPayment || paidPayment.organizationId !== organization.id) {
    throw new ClientError("找不到對應的已核帳付款", { status: 400, code: "VALIDATION_ERROR" });
  }
  if (paidPayment.status !== "PAID" && paidPayment.status !== "PAID_PENDING") {
    throw new ClientError("請先完成繳費單據上傳，再確認合約內容", { status: 409, code: "INVALID_TRANSITION" });
  }
  if (!isOfficialContractTemplateCode(template.code)) {
    throw new ClientError("只能使用場域、產品或旅行社合約範本", { status: 400, code: "VALIDATION_ERROR" });
  }
  const applicationId = input.applicationId ?? null;
  const application = applicationId
    ? data.applications.find((item) => item.id === applicationId && item.organizationId === organization.id)
    : null;
  if (applicationId && !application) throw new ClientError("找不到此業者的申請", { status: 400, code: "VALIDATION_ERROR" });
  const categoryCode = resolveContractCategoryCode({
    snapshotCategoryCode: paidPayment.applicantSnapshot?.categoryCode,
    applicationCategoryCode: application
      ? data.categories.find((item) => item.id === application.categoryId)?.code ?? null
      : null,
    planCategoryCode: platform.plans.find((item) => item.id === paidPayment.planId)?.categoryCode,
  });
  if (template.code !== contractTemplateCodeForCategory(categoryCode)) {
    throw new ClientError("此申請類別應使用對應的合約範本", { status: 400, code: "VALIDATION_ERROR" });
  }
  if (applicationId) {
    const linked = platform.contracts.some((item) => item.applicationId === applicationId && item.status !== ContractStatus.VOID);
    if (linked) throw new ClientError("這筆申請已有合約，請選其他尚未完成的申請", { status: 400, code: "VALIDATION_ERROR" });
  }
  const existingForPayment = platform.contracts.some((item) => item.paymentId === paymentId && item.status !== ContractStatus.VOID);
  if (existingForPayment) throw new ClientError("這筆方案付款已確認過合約內容，請勿重複確認", { status: 400, code: "VALIDATION_ERROR" });
  const contractNo = formatContractNo(taipeiYear(), platform.contractSequence);
  platform.contractSequence += 1;
  // 確認內容階段起算日留空；複審通過隔日再寫。
  const fill = contractFillSnapshotSchema.parse({
    ...input,
    partyBName: input.partyBName || organization.organizationName,
    partyBAddress: input.partyBAddress || organization.address || "",
    partyBOwner: input.partyBOwner || organization.contactName || "",
    partyBTaxId: input.partyBTaxId || organization.taxId || "",
    issuedOn: "",
    startsOn: "",
    expiresOn: "",
  });
  const drafted = input.bodySnapshot?.trim()
    ? ensureContractHtml(input.bodySnapshot)
    : renderContractBody(template.body, {
      organizationName: organization.organizationName,
      taxId: organization.taxId,
      contractNo,
      ...fill,
    });
  const remittance = remittanceForMockContract(platform, paymentId);
  const body = applyContractRemittanceToBody(
    applyContractTermDatesToBody(drafted, fill),
    remittance,
  );
  const remittanceIssue = contractPrepareRemittanceIssue(body, remittance);
  if (remittanceIssue) throw new ClientError(remittanceIssue, { status: 400, code: "VALIDATION_ERROR" });
  const created: PlatformState["contracts"][number] = {
    id: crypto.randomUUID(),
    contractNo,
    organizationId: organization.id,
    organizationName: organization.organizationName,
    title: template.title,
    status: paidPayment.status === "PAID" ? ContractStatus.ISSUED : ContractStatus.PREPARED,
    signerName: null,
    signerTitle: null,
    signedAt: null,
    version: 1,
    contentRevision: 1,
    downloadedContentRevision: 0,
    createdAt: new Date().toISOString(),
    body,
    fill,
    templateId: template.id,
    applicationId,
    paymentId,
    faceFileId: null,
    signatureFileId: null,
    pdfFileId: null,
  };
  platform.contracts.unshift(created);
  return strip(created);
}

export function reviseContract(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, input: unknown) {
  const parsed = reviseContractSchema.parse(input);
  assertFeature(platform, actor, "contracts.issue");
  const row = contractOf(platform, actor, id);
  if (row.status === ContractStatus.VOID) throw new ClientError("這份合約已收回，請重新發送", { status: 409, code: "INVALID_TRANSITION" });
  if (row.status !== ContractStatus.ISSUED && row.status !== ContractStatus.PREPARED) {
    throw new ClientError("業者已上傳或已簽約，不能直接改。請先收回，再重新發送", { status: 409, code: "INVALID_TRANSITION" });
  }
  if (row.version !== parsed.expectedVersion) throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  const template = templateRows(platform).find((item) => item.id === parsed.templateId);
  const organization = data.organizations.find((item) => item.id === row.organizationId);
  if (!template || !organization) throw new ClientError("找不到合約範本", { status: 404 });
  if (row.paymentId) {
    const payment = platform.payments.find((item) => item.id === row.paymentId);
    if (!isOfficialContractTemplateCode(template.code)) {
      throw new ClientError("只能使用場域、產品或旅行社合約範本", { status: 400, code: "VALIDATION_ERROR" });
    }
    const categoryCode = resolveContractCategoryCode({
      snapshotCategoryCode: payment?.applicantSnapshot?.categoryCode,
      applicationCategoryCode: row.applicationId
        ? data.categories.find((item) => item.id === data.applications.find((app) => app.id === row.applicationId)?.categoryId)?.code ?? null
        : null,
      planCategoryCode: platform.plans.find((item) => item.id === payment?.planId)?.categoryCode,
    });
    if (payment && template.code !== contractTemplateCodeForCategory(categoryCode)) {
      throw new ClientError("此申請類別應使用對應的合約範本", { status: 400, code: "VALIDATION_ERROR" });
    }
  }
  const previous = contractFillSnapshotSchema.safeParse(row.fill);
  const dates = {
    issuedOn: parsed.issuedOn !== undefined ? parsed.issuedOn : (previous.success ? previous.data.issuedOn : taipeiDateLabel(new Date(row.createdAt))),
    startsOn: parsed.startsOn !== undefined ? parsed.startsOn : (previous.success ? previous.data.startsOn : ""),
    expiresOn: parsed.expiresOn !== undefined ? parsed.expiresOn : (previous.success ? previous.data.expiresOn : ""),
  };
  const dateIssue = contractTermDateIssue({ ...dates, required: false });
  if (dateIssue) throw new ClientError(dateIssue, { status: 400, code: "VALIDATION_ERROR" });
  const fill = contractFillSnapshotSchema.parse({
    ...parsed,
    partyBName: parsed.partyBName || organization.organizationName,
    partyBAddress: parsed.partyBAddress || organization.address || "",
    partyBOwner: parsed.partyBOwner || organization.contactName || "",
    partyBTaxId: parsed.partyBTaxId || organization.taxId || "",
    ...dates,
  });
  row.title = template.title;
  row.templateId = template.id;
  row.fill = fill;
  const draftedBody = parsed.bodySnapshot?.trim()
    ? ensureContractHtml(parsed.bodySnapshot)
    : renderContractBody(template.body, {
      organizationName: organization.organizationName,
      taxId: organization.taxId,
      contractNo: row.contractNo,
      ...fill,
    });
  const remittance = remittanceForMockContract(platform, row.paymentId);
  row.body = applyContractRemittanceToBody(
    applyContractTermDatesToBody(draftedBody, fill),
    remittance,
  );
  const remittanceIssue = contractPrepareRemittanceIssue(row.body, remittance);
  if (remittanceIssue) throw new ClientError(remittanceIssue, { status: 400, code: "VALIDATION_ERROR" });
  row.contentRevision = (row.contentRevision ?? 1) + 1;
  row.version += 1;
  return { ...detail(row, undefined, platform), templateId: row.templateId, fill };
}

export function recallContract(platform: PlatformState, actor: Actor, id: string, expectedVersion: number) {
  assertFeature(platform, actor, "contracts.issue");
  const row = contractOf(platform, actor, id);
  if (row.status === ContractStatus.VOID) throw new ClientError("這份合約已經收回", { status: 409, code: "INVALID_TRANSITION" });
  if (row.version !== expectedVersion) throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  row.status = ContractStatus.VOID;
  row.version += 1;
  return { ...strip(row), body: row.body, templateId: row.templateId, fill: row.fill ?? null };
}

export function listIssuableOrganizations(platform: PlatformState, actor: Actor, data: DemoDataset) {
  assertFeature(platform, actor, "contracts.issue");
  // 已核帳且尚未有有效合約（含 PREPARED）的付款 → 待確認合約內容。
  const needsPrepare = platform.payments.filter((item) => {
    if ((item.status !== "PAID" && item.status !== "PAID_PENDING") || (item.kind ?? "VERIFICATION") !== "VERIFICATION") return false;
    return !platform.contracts.some((con) => con.paymentId === item.id && con.status !== ContractStatus.VOID);
  });
  const paidIds = new Set(needsPrepare.map((item) => item.organizationId));
  return data.organizations
    .filter((org) => paidIds.has(org.id))
    .sort((left, right) => left.organizationName.localeCompare(right.organizationName, "zh-Hant"))
    .map((org) => {
      const pendingApplications = data.applications
        .filter((app) => {
          if (app.organizationId !== org.id || app.status === "REJECTED") return false;
          if (!isOpenApplicationForContract(app.status)) return false;
          return applicationNeedsContract(app.id, platform.contracts);
        })
        .map((app) => {
          const category = data.categories.find((item) => item.id === app.categoryId);
          const categoryName = category?.name ?? "驗證申請";
          const categoryCode = category?.code ?? "";
          return {
            id: app.id,
            applicationNo: app.applicationNo,
            categoryCode,
            categoryName,
            siteName: app.siteName,
            status: app.status,
            label: issuableApplicationLabel(categoryName, app.siteName),
            formData: app.formData as Record<string, unknown>,
          };
        });
      return {
        id: org.id,
        organizationName: org.organizationName,
        taxId: org.taxId ?? null,
        address: org.address ?? null,
        contactName: org.contactName ?? null,
        pendingApplications,
      };
    });
}

export function recordRenewal(platform: PlatformState, actor: Actor, id: string, input: { decision: "RENEWED" | "NOT_RENEWED"; expectedVersion: number }) {
  assertFeature(platform, actor, "contracts.sign");
  const row = contractOf(platform, actor, id);
  if (actor.role !== UserRole.APPLICANT || actor.organizationId !== row.organizationId) throw new ClientError("找不到合約", { status: 404 });
  if (row.status !== ContractStatus.SIGNED || row.version !== input.expectedVersion) throw new ClientError("只有已簽署的合約可以登記續約", { status: 409, code: "VERSION_CONFLICT" });
  row.status = input.decision === "RENEWED" ? ContractStatus.RENEWED : ContractStatus.NOT_RENEWED;
  row.version += 1;
  return detail(row, undefined, platform);
}

export async function uploadSignedContractPdf(
  platform: PlatformState,
  actor: Actor,
  data: DemoDataset,
  id: string,
  input: { expectedVersion: number; expectedContentRevision: number; pdf: Blob },
) {
  // 權限由 contractOf 檢查：業者 contracts.sign、內部 contracts.issue。
  const row = contractOf(platform, actor, id);
  if (row.status !== ContractStatus.ISSUED || row.version !== input.expectedVersion) {
    throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  }
  const contentRevision = row.contentRevision ?? 1;
  if (contentRevision !== input.expectedContentRevision) {
    throw new ClientError(`合約內容已更新為第 ${contentRevision} 版，請重新下載後再上傳`, { status: 409, code: "VERSION_CONFLICT" });
  }
  if ((row.downloadedContentRevision ?? 0) !== contentRevision) {
    throw new ClientError(`請先下載目前第 ${contentRevision} 版合約，蓋章後再上傳`, { status: 409, code: "VERSION_CONFLICT" });
  }
  const bytes = new Uint8Array(await input.pdf.arrayBuffer());
  if (detectFileSignature(bytes) !== "application/pdf") throw new ClientError("請上傳 PDF 檔", { code: "UNSUPPORTED_FILE_TYPE" });
  if (bytes.byteLength < 100) throw new ClientError("PDF 檔案太小，請重新上傳");
  const pdfFile = await rememberFile(data, actor.id, `${row.contractNo}-signed.pdf`, "application/pdf", bytes);
  row.pdfFileId = pdfFile.id;
  row.signerName = actor.displayName;
  row.signerTitle = "蓋章上傳";
  row.signedAt = new Date().toISOString();
  row.status = ContractStatus.PENDING_SEAL;
  row.version += 1;
  return detail(row, undefined, platform);
}

function mockFileBytes(data: DemoDataset, fileId: string | null | undefined) {
  const file = fileId ? data.files.find((item) => item.id === fileId) : undefined;
  if (!file) return null;
  return Uint8Array.from(atob(file.contentBase64), (char) => char.charCodeAt(0));
}

export async function confirmContractSeal(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, expectedVersion: number) {
  assertFeature(platform, actor, "contracts.issue");
  const row = contractOf(platform, actor, id);
  if (row.status !== ContractStatus.PENDING_SEAL) throw new ClientError("這份合約目前不是未核簽約", { status: 409, code: "INVALID_TRANSITION" });
  if (!row.pdfFileId) throw new ClientError("這份合約還沒有業者上傳的 PDF", { status: 409, code: "INVALID_TRANSITION" });
  if (row.version !== expectedVersion) throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  const uploaded = mockFileBytes(data, row.pdfFileId);
  if (!uploaded) throw new ClientError("找不到業者上傳的合約 PDF", { status: 409, code: "INVALID_TRANSITION" });
  const company = mockFileBytes(data, platform.seals.companySealFileId);
  const person = mockFileBytes(data, platform.seals.personSealFileId);
  if (!company?.byteLength || !person?.byteLength) {
    throw new ClientError("尚未設定業主大小章，不能確認用印", { status: 409, code: "INVALID_TRANSITION" });
  }
  let officialBytes: Uint8Array;
  try {
    officialBytes = await stampOwnerSealsOnPdf(uploaded, {
      company,
      person,
      layout: normalizeSealLayout(platform.seals),
    }, {
      title: row.title,
      contractNo: row.contractNo,
      body: row.body,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "套印失敗";
    throw new ClientError(`${message}。合約仍維持未核簽約`, { status: 409, code: "INVALID_TRANSITION" });
  }
  const term = contractTermFromConfirmDate(taipeiConfirmDate());
  if (!term) throw new ClientError("無法計算合約效期，合約仍維持未核簽約", { status: 409, code: "INVALID_TRANSITION" });
  if (!row.fill) throw new ClientError("這份合約缺少填寫內容，不能確認用印", { status: 400, code: "VALIDATION_ERROR" });
  const officialFile = await rememberFile(data, actor.id, `${row.contractNo}-official.pdf`, "application/pdf", officialBytes);
  row.officialPdfFileId = officialFile.id;
  row.fill = { ...row.fill, issuedOn: term.issuedOn, startsOn: term.startsOn, expiresOn: term.expiresOn };
  row.status = ContractStatus.SIGNED;
  row.version += 1;
  return detail(row, data, platform);
}

export function returnContractSeal(platform: PlatformState, actor: Actor, id: string, input: { expectedVersion: number; reasonCode: string; reasonNote?: string }) {
  assertFeature(platform, actor, "contracts.issue");
  const parsed = returnContractSealSchema.parse(input);
  const row = contractOf(platform, actor, id);
  if (row.status !== ContractStatus.PENDING_SEAL) throw new ClientError("這份合約目前不是未核簽約", { status: 409, code: "INVALID_TRANSITION" });
  if (row.version !== parsed.expectedVersion) throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  platform.sealReturns ??= [];
  platform.sealReturns.unshift({
    id: crypto.randomUUID(),
    contractId: row.id,
    pdfFileId: row.pdfFileId,
    contentRevision: row.contentRevision ?? 1,
    uploadedAt: row.signedAt,
    returnedAt: new Date().toISOString(),
    returnedById: actor.id,
    returnedByName: actor.displayName,
    reasonCode: parsed.reasonCode,
    reasonNote: parsed.reasonNote,
  });
  row.status = ContractStatus.ISSUED;
  row.pdfFileId = null;
  row.signedAt = null;
  row.signerName = null;
  row.signerTitle = null;
  row.downloadedContentRevision = 0;
  row.version += 1;
  return detail(row, undefined, platform);
}

export async function contractSealReturnDocument(platform: PlatformState, actor: Actor, data: DemoDataset, contractId: string, returnId: string) {
  assertFeature(platform, actor, "contracts.issue");
  contractOf(platform, actor, contractId);
  const row = (platform.sealReturns ?? []).find((item) => item.id === returnId && item.contractId === contractId);
  const file = row?.pdfFileId ? data.files.find((item) => item.id === row.pdfFileId) : undefined;
  if (!file) throw new ClientError("找不到這次退回的原始檔", { status: 404 });
  const binary = Uint8Array.from(atob(file.contentBase64), (char) => char.charCodeAt(0));
  return { blob: new Blob([binary], { type: file.mimeType }), name: file.originalName };
}

export async function contractDocument(platform: PlatformState, actor: Actor, data: DemoDataset, id: string) {
  const row = contractOf(platform, actor, id);
  const signedLike = row.status === ContractStatus.SIGNED || row.status === ContractStatus.RENEWED || row.status === ContractStatus.NOT_RENEWED;
  const officialId = (row as { officialPdfFileId?: string | null }).officialPdfFileId ?? null;
  if (signedLike && officialId) {
    const file = data.files.find((item) => item.id === officialId);
    if (!file) throw new ClientError("找不到正式合約 PDF", { status: 404 });
    const binary = Uint8Array.from(atob(file.contentBase64), (char) => char.charCodeAt(0));
    return { blob: new Blob([binary], { type: file.mimeType }), name: file.originalName };
  }
  if (row.pdfFileId) return contractFile(platform, actor, data, id, "pdf");
  if (row.status !== ContractStatus.ISSUED && row.status !== ContractStatus.PENDING_SEAL && !signedLike) throw new ClientError("這份合約還沒有 PDF", { status: 404 });
  const body = presentMockContractBody(platform, row);
  const pdf = await renderIssuedBrowserPdf(
    { title: row.title, contractNo: row.contractNo, body },
    signedLike
      ? {
          company: sealImageUrl(platform, data, "company"),
          person: sealImageUrl(platform, data, "person"),
          layout: normalizeSealLayout(platform.seals),
        }
      : { company: null, person: null, layout: normalizeSealLayout(platform.seals) },
    { ownerSeals: signedLike },
  );
  if (actor.role === UserRole.APPLICANT && row.status === ContractStatus.ISSUED) {
    row.downloadedContentRevision = row.contentRevision ?? 1;
  }
  const copy = new Uint8Array(pdf.byteLength);
  copy.set(pdf);
  return { blob: new Blob([copy], { type: "application/pdf" }), name: `${row.contractNo}.pdf` };
}

export function contractCapture(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, kind: "signature" | "face") {
  return contractFile(platform, actor, data, id, kind);
}

function contractFile(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, kind: "pdf" | "signature" | "face") {
  const row = contractOf(platform, actor, id);
  const fileId = kind === "pdf" ? row.pdfFileId : kind === "signature" ? row.signatureFileId : row.faceFileId;
  const file = fileId ? data.files.find((item) => item.id === fileId) : undefined;
  if (!file) throw new ClientError(kind === "pdf" ? "這份合約還沒有簽署檔" : "這份合約還沒有客戶簽名", { status: 404 });
  const binary = Uint8Array.from(atob(file.contentBase64), (char) => char.charCodeAt(0));
  return { blob: new Blob([binary], { type: file.mimeType }), name: file.originalName };
}

export function accessSettings(platform: PlatformState, actor: Actor, users: Actor[]) {
  assertFeature(platform, actor, "users.manage");
  return {
    accounts: users.filter((user) => user.role !== UserRole.APPLICANT).map((user) => ({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: (user.role === UserRole.ADMIN ? "ADMIN" : "CASE_OFFICER") as "ADMIN" | "CASE_OFFICER",
      isActive: user.isActive,
      features: STAFF_FEATURES.map((feature) => ({
        featureKey: feature.key,
        label: feature.label,
        enabled: hasFeature(platform, user.id, feature.key),
      })),
    })),
    integrations: platform.integrations,
  };
}

export function updateFeature(platform: PlatformState, actor: Actor, users: Actor[], input: { userId: string; featureKey: string; enabled: boolean }) {
  assertFeature(platform, actor, "users.manage");
  const target = users.find((item) => item.id === input.userId);
  if (!target || target.role === UserRole.APPLICANT) throw new ClientError("找不到員工帳號。業者功能是固定的，不能在這裡調整", { status: 404 });
  if (!STAFF_FEATURES.some((feature) => feature.key === input.featureKey)) throw new ClientError("這不是員工功能", { status: 400 });
  if (input.featureKey === "users.manage" && !input.enabled) {
    const others = users.some((user) => user.id !== target.id && user.isActive && hasFeature(platform, user.id, "users.manage"));
    if (!others) throw new ClientError("不能關閉最後一個帳號的帳號管理，否則無法再改權限");
  }
  const row = platform.features.find((item) => item.userId === target.id && item.featureKey === input.featureKey);
  if (!row) throw new ClientError("找不到這項功能", { status: 404 });
  row.enabled = input.enabled;
  // 身分不因功能開關自動變更；管理員／承辦由 updateUser 明確設定。
}

export function grantAccountFeatures(platform: PlatformState, user: { id: string; role: UserRole }, enabledKeys: string[]) {
  platform.features = platform.features.filter((item) => item.userId !== user.id);
  platform.features.push(
    ...PLATFORM_FEATURES.map((feature) => ({
      userId: user.id,
      featureKey: feature.key,
      label: feature.label,
      enabled: enabledKeys.includes(feature.key),
    })),
  );
}

export function updateIntegration(platform: PlatformState, actor: Actor, input: { key: string; provider: string; enabled: boolean; note: string }) {
  assertFeature(platform, actor, "integrations.edit");
  const row = platform.integrations.find((item) => item.key === input.key);
  if (!row) throw new ClientError("找不到這項串接", { status: 404 });
  row.provider = input.provider;
  row.enabled = input.enabled;
  row.note = input.note;
}

function certificateUntilForApplication(data: DemoDataset | undefined, applicationId: string | null | undefined) {
  if (!data || !applicationId) return null;
  return data.certifications.find((item) => item.applicationId === applicationId)?.validUntilDate ?? null;
}

function strip(row: PlatformState["contracts"][number], data?: DemoDataset, hideCertificate = false): ContractItem {
  const certificateValidUntil = hideCertificate ? null : certificateUntilForApplication(data, row.applicationId);
  return {
    id: row.id,
    contractNo: row.contractNo,
    organizationId: row.organizationId,
    applicationId: row.applicationId ?? null,
    paymentId: row.paymentId ?? null,
    organizationName: row.organizationName,
    title: row.title,
    status: row.status,
    signerName: row.signerName,
    signerTitle: row.signerTitle,
    signedAt: row.signedAt,
    certificateValidUntil,
    expiresOn: resolveContractExpiresOn({
      signedAt: row.signedAt,
      certificateValidUntil,
      plannedExpiresOn: plannedExpiresOnFromFill(row.fill),
    }),
    hasSignature: Boolean(row.signatureFileId),
    hasFace: Boolean(row.faceFileId),
    hasPdf: Boolean(row.pdfFileId || row.officialPdfFileId),
    version: row.version,
    contentRevision: row.contentRevision ?? 1,
    downloadedContentRevision: row.downloadedContentRevision ?? 0,
    createdAt: row.createdAt,
  };
}

function presentMockContractBody(platform: PlatformState, row: PlatformState["contracts"][number]) {
  let body = ensureContractHtml(row.body);
  if (row.status === ContractStatus.SIGNED || row.status === ContractStatus.RENEWED || row.status === ContractStatus.NOT_RENEWED || row.status === ContractStatus.PENDING_SEAL) {
    return body;
  }
  body = prepareBlankIssuedContractBody(body, row.contractNo, row.fill?.feeAmount);
  body = ensureIssuedContractRemittance(body, remittanceForMockContract(platform, row.paymentId));
  return prepareBlankIssuedContractBody(body, row.contractNo, row.fill?.feeAmount);
}

function detail(row: PlatformState["contracts"][number], data?: DemoDataset, platform?: PlatformState) {
  const body = platform ? presentMockContractBody(platform, row) : ensureContractHtml(row.body);
  if (!platform && body !== row.body) row.body = body;
  return { ...strip(row, data), body, sealReturns: platform?.sealReturns?.filter((item) => item.contractId === row.id) ?? [] };
}

export function getContractSeals(platform: PlatformState, actor: Actor, data: DemoDataset) {
  if (!hasFeature(platform, actor.id, "contracts.issue") && !hasFeature(platform, actor.id, "contracts.sign")) {
    throw new ClientError("沒有權限查看合約印章", { status: 403, code: "FORBIDDEN" });
  }
  return presentSeals(platform, data);
}

export async function uploadContractSeal(
  platform: PlatformState,
  actor: Actor,
  data: DemoDataset,
  kind: "company" | "person",
  file: File,
) {
  assertFeature(platform, actor, "contracts.issue");
  assertIntegration(platform, "media");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (!mime || mime === "application/pdf") throw new ClientError("印章只接受 JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
  const stored = await rememberFile(data, actor.id, file.name || `${kind}-seal`, mime, bytes);
  if (kind === "company") platform.seals.companySealFileId = stored.id;
  else platform.seals.personSealFileId = stored.id;
  platform.seals.updatedAt = new Date().toISOString();
  return presentSeals(platform, data);
}

function presentSeals(platform: PlatformState, data: DemoDataset) {
  const company = platform.seals.companySealFileId ? data.files.find((item) => item.id === platform.seals.companySealFileId) : undefined;
  const person = platform.seals.personSealFileId ? data.files.find((item) => item.id === platform.seals.personSealFileId) : undefined;
  const layout = normalizeSealLayout(platform.seals);
  return {
    companySealUrl: company ? `data:${company.mimeType};base64,${company.contentBase64}` : null,
    personSealUrl: person ? `data:${person.mimeType};base64,${person.contentBase64}` : null,
    hasCompanySeal: Boolean(company),
    hasPersonSeal: Boolean(person),
    ...layout,
    updatedAt: platform.seals.updatedAt,
  };
}

export function updateSealPositions(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertFeature(platform, actor, "contracts.issue");
  const parsed = (() => {
    try {
      return contractSealPositionsSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  platform.seals.companySealX = parsed.companySealX;
  platform.seals.companySealY = parsed.companySealY;
  platform.seals.personSealX = parsed.personSealX;
  platform.seals.personSealY = parsed.personSealY;
  platform.seals.updatedAt = new Date().toISOString();
  return presentSeals(platform, data);
}

function sealImageUrl(platform: PlatformState, data: DemoDataset, kind: "company" | "person") {
  const fileId = kind === "company" ? platform.seals.companySealFileId : platform.seals.personSealFileId;
  const file = fileId ? data.files.find((item) => item.id === fileId) : undefined;
  return file ? `data:${file.mimeType};base64,${file.contentBase64}` : null;
}

export async function rememberFile(data: DemoDataset, uploadedById: string, originalName: string, mimeType: string, bytes: Uint8Array) {
  const file = {
    id: crypto.randomUUID(),
    uploadedById,
    storageKey: `mock/${crypto.randomUUID()}`,
    originalName,
    mimeType,
    sizeBytes: bytes.byteLength,
    sha256: await sha256Hex(bytes),
    contentBase64: base64(bytes),
    createdAt: new Date().toISOString(),
  };
  data.files.push(file);
  return file;
}

function base64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

async function loadBrowserImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function renderIssuedBrowserPdf(
  input: { title: string; contractNo: string; body: string },
  sealUrls: { company: string | null; person: string | null; layout?: ReturnType<typeof normalizeSealLayout> },
  options?: { ownerSeals?: boolean },
) {
  const ownerSeals = options?.ownerSeals !== false;
  const font = new FontFace("NotoSansTC", "url(/fonts/NotoSansTC-Subset.otf)");
  await font.load();
  document.fonts.add(font);
  const [companySeal, personSeal] = ownerSeals
    ? await Promise.all([loadBrowserImage(sealUrls.company), loadBrowserImage(sealUrls.person)])
    : [null, null];
  const pages: Uint8Array[] = [];
  const textPages: PdfTextRun[][] = [];
  let runs: PdfTextRun[] = [];
  let canvas = document.createElement("canvas");
  canvas.width = CONTRACT_PAGE_WIDTH;
  canvas.height = CONTRACT_PAGE_HEIGHT;
  let context = canvas.getContext("2d");
  if (!context) throw new ClientError("無法產生合約 PDF");
  const clear = () => {
    if (!context) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
    context.fillStyle = "#1a1916";
    context.strokeStyle = "#1a1916";
  };
  clear();
  paintContract(
    {
      fillText(text, x, y, size) {
        if (!context) return;
        runs.push({ text, x, y, size });
        context.font = `${size}px NotoSansTC`;
        context.fillStyle = "#1a1916";
        context.textAlign = "left";
        context.textBaseline = "alphabetic";
        context.fillText(text, x, y);
      },
      measureText(text, size) {
        if (!context) return text.length * size * 0.6;
        context.font = `${size}px NotoSansTC`;
        return context.measureText(text).width;
      },
      strokeRect(x, y, width, height, lineWidth = 2) {
        if (!context) return;
        context.strokeStyle = "#111111";
        context.lineWidth = lineWidth;
        context.strokeRect(x, y, width, height);
      },
      fillRect(x, y, width, height, color) {
        if (!context) return;
        context.fillStyle = color;
        context.fillRect(x, y, width, height);
        context.fillStyle = "#1a1916";
      },
      drawSeal(x, y, size, kind) {
        if (!context) return;
        const image = kind === "company" ? companySeal : personSeal;
        if (image) {
          context.drawImage(image, x, y, size, size);
          return;
        }
        const radius = size / 2;
        const cx = x + radius;
        const cy = y + radius;
        context.save();
        context.strokeStyle = kind === "company" ? "#b91c1c" : "#9f1239";
        context.fillStyle = kind === "company" ? "rgba(185, 28, 28, 0.08)" : "rgba(159, 18, 57, 0.08)";
        context.lineWidth = 4;
        context.beginPath();
        context.arc(cx, cy, radius * 0.92, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.beginPath();
        context.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
        context.stroke();
        context.font = `${Math.max(18, Math.floor(size * 0.14))}px NotoSansTC`;
        context.fillStyle = context.strokeStyle;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(kind === "company" ? "公司大章" : "負責人小章", cx, cy);
        context.restore();
      },
      newPage() {
        pages.push(canvasPngBytes(canvas));
        textPages.push(runs);
        canvas = document.createElement("canvas");
        canvas.width = CONTRACT_PAGE_WIDTH;
        canvas.height = CONTRACT_PAGE_HEIGHT;
        context = canvas.getContext("2d");
        runs = [];
        clear();
      },
    },
    { ...input, mode: "unsigned", sealLayout: sealUrls.layout, ownerSeals },
  );
  pages.push(canvasPngBytes(canvas));
  textPages.push(runs);
  return pngPagesToPdf(pages, { textPages, fontBytes: await browserPdfFontBytes() });
}

export function presentPayment(row: PlatformState["payments"][number], platform?: PlatformState, data?: DemoDataset): PaymentItem {
  const linked = platform?.contracts.find(
    (item) => item.paymentId === row.id && item.status !== ContractStatus.VOID,
  );
  const linkedApplication = data?.applications.find((item) => item.id === linked?.applicationId)
    ?? data?.applications.find((item) => item.applicationNo === row.caseNo)
    ?? null;
  const contractPrepared = Boolean(
    platform?.contracts.some(
      (item) => item.paymentId === row.id && item.status !== ContractStatus.VOID,
    ),
  );
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    planId: row.planId,
    planName: row.planName,
    amount: row.amount,
    kind: row.kind ?? "VERIFICATION",
    note: row.note,
    status: row.status ?? "PENDING",
    paymentMethod: row.paymentMethod ?? "",
    paidAt: row.paidAt ?? null,
    quoteConfirmedAt: row.quoteConfirmedAt ?? null,
    accountingConfirmedAt: row.accountingConfirmedAt ?? null,
    slipNo: row.slipNo ?? null,
    dueAt: row.dueAt ?? null,
    receiptUploaded: Boolean(row.receiptFileId),
    receiptName: row.receiptName ?? null,
    voidedAt: row.voidedAt ?? null,
    voidReason: row.voidReason ?? "",
    createdAt: row.createdAt ?? row.paidAt ?? new Date().toISOString(),
    applicantSnapshot: row.applicantSnapshot ?? null,
    remittance: row.remittanceSnapshot ?? null,
    assignedOfficerId: row.assignedOfficerId ?? null,
    assignedOfficerName: (() => {
      if (!row.assignedOfficerId) return null;
      // presentPayment 由呼叫端注入 data 時再補名稱；此處僅 id。
      return null;
    })(),
    contractPrepared,
    linkedApplicationId: linked?.applicationId ?? null,
    caseNo: row.caseNo ?? null,
    contractStatus: linked?.status ?? null,
    pipelineUnlocked: paymentPipelineUnlocked(paymentPipelineUnlockInput({
      status: row.status ?? "PENDING",
      contractStatus: linked?.status ?? null,
      noticeStatus: row.noticeStatus ?? null,
      noticeRequired: row.noticeRequired === true,
    }, linked?.status ?? null, linkedApplication?.status ?? null)),
    noticeStatus: row.noticeStatus ?? null,
    noticeRequired: row.noticeRequired === true,
    noticeBody: row.noticeBody ?? null,
  };
}

function nextMockCaseNo(platform: PlatformState) {
  const used = platform.payments
    .map((item) => item.caseNo)
    .filter((value): value is string => Boolean(value))
    .map((value) => Number(value.slice(-5)))
    .filter((value) => Number.isFinite(value));
  const next = (used.length ? Math.max(...used) : 0) + 1;
  return formatApplicationNo(taipeiYear(), next);
}

function pickMockCaseOfficer(platform: PlatformState, data: DemoDataset): { id: string; displayName: string } {
  const officers = data.users
    .filter((item) => {
      if (item.role !== "CASE_OFFICER" || item.isActive === false) return false;
      // 排除純會計：需有確認合約或初審，才能接核帳後分派。
      return hasFeature(platform, item.id, "contracts.issue") || hasFeature(platform, item.id, "applications.initial_review");
    })
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!officers.length) {
    throw new ClientError("目前沒有可確認合約／初審的承辦，無法分派核帳後案件（會計帳不能當成驗證承辦）", { status: 400, code: "VALIDATION_ERROR" });
  }
  if (officers.length === 1) return { id: officers[0]!.id, displayName: officers[0]!.displayName };
  const setting = platform.operationSetting ?? {
    renewalReminderDays: 60,
    certificateTermMonths: 12,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const index = (setting as { officerRoundRobinIndex?: number }).officerRoundRobinIndex ?? 0;
  const picked = officers[index % officers.length]!;
  (setting as { officerRoundRobinIndex?: number }).officerRoundRobinIndex = (index + 1) % officers.length;
  platform.operationSetting = setting as PlatformState["operationSetting"];
  return { id: picked.id, displayName: picked.displayName };
}

const OPEN_PAYMENT_STATUSES = ["QUOTED", "PENDING", "RECEIPT_RETURNED", "PAID_PENDING", "PAID"];

function expireOverduePayments(platform: PlatformState, data: DemoDataset, now = new Date()) {
  for (const row of platform.payments) {
    if (!isPaymentOverdue(row.status ?? "PENDING", row.dueAt, now)) continue;
    row.status = "VOID";
    row.voidedAt = now.toISOString();
    row.voidReason = "逾期未上傳繳費單據";
    data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: null, action: "PAYMENT_EXPIRE", entityType: "PaymentRecord", entityId: row.id, requestId: crypto.randomUUID(), safeChanges: { planName: row.planName, amount: row.amount, dueAt: row.dueAt ?? null }, createdAt: now.toISOString() });
  }
}

function remittanceInfo(platform: PlatformState) {
  const setting = readOperationSetting(platform);
  return {
    bankName: setting.remitBankName,
    branchName: setting.remitBranchName,
    bankCode: setting.remitBankCode,
    accountNo: setting.remitAccountNo,
    accountName: setting.remitAccountName,
    dueDays: setting.paymentDueDays,
  };
}

function remittanceSnapshotOf(platform: PlatformState) {
  const info = remittanceInfo(platform);
  return {
    bankName: info.bankName,
    branchName: info.branchName,
    bankCode: info.bankCode,
    accountNo: info.accountNo,
    accountName: info.accountName,
  };
}

function remittanceForMockContract(platform: PlatformState, paymentId?: string | null) {
  const payment = paymentId ? platform.payments.find((item) => item.id === paymentId) : null;
  return payment?.remittanceSnapshot ?? remittanceSnapshotOf(platform);
}

function ensureWizardCategories(platform: PlatformState) {
  if (!platform.wizardCategories?.length) {
    const now = new Date().toISOString();
    platform.wizardCategories = defaultPlanWizardCategorySeeds().map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      version: 1,
      updatedAt: now,
    }));
  }
  return platform.wizardCategories;
}

export function listWizardCategories(platform: PlatformState, actor: Actor, activeOnly = false) {
  assertFeature(platform, actor, "payments.manage");
  const rows = ensureWizardCategories(platform);
  return activeOnly ? rows.filter((item) => item.isActive) : [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function createWizardCategory(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertFeature(platform, actor, "payments.manage");
  const parsed = (() => {
    try {
      return planWizardCategoryWriteSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  ensureWizardCategories(platform);
  if (platform.wizardCategories.some((item) => item.slug === parsed.slug)) {
    throw new ClientError(`類別代碼「${parsed.slug}」已存在`, { status: 400, code: "VALIDATION_ERROR" });
  }
  const saved: PlanWizardCategoryItem = {
    ...parsed,
    fields: normalizePlanWizardEditableFields(parsed.fields),
    id: crypto.randomUUID(),
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  platform.wizardCategories.unshift(saved);
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "WIZARD_CATEGORY_CREATE",
    entityType: "PlanWizardCategory",
    entityId: saved.id,
    requestId: crypto.randomUUID(),
    safeChanges: { slug: saved.slug, name: saved.name },
    createdAt: saved.updatedAt,
  });
  return saved;
}

export function updateWizardCategory(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, input: unknown) {
  assertFeature(platform, actor, "payments.manage");
  const parsed = (() => {
    try {
      return planWizardCategoryUpdateSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const current = ensureWizardCategories(platform).find((item) => item.id === id);
  if (!current) throw new ClientError("找不到驗證類別", { status: 404, code: "NOT_FOUND" });
  if (current.version !== parsed.expectedVersion) throw new ClientError("類別已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  if (parsed.slug !== current.slug && platform.wizardCategories.some((item) => item.slug === parsed.slug)) {
    throw new ClientError(`類別代碼「${parsed.slug}」已存在`, { status: 400, code: "VALIDATION_ERROR" });
  }
  const oldSlug = current.slug;
  Object.assign(current, {
    slug: parsed.slug,
    name: parsed.name,
    description: parsed.description,
    categoryCode: parsed.categoryCode,
    sortOrder: parsed.sortOrder,
    isActive: parsed.isActive,
    fields: normalizePlanWizardEditableFields(parsed.fields),
    requireKitchenStaff: parsed.requireKitchenStaff,
    requireLodgingStaff: parsed.requireLodgingStaff,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  });
  if (oldSlug !== current.slug) {
    for (const plan of platform.plans) {
      if (plan.wizardCardId === oldSlug) plan.wizardCardId = current.slug;
    }
  }
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "WIZARD_CATEGORY_UPDATE",
    entityType: "PlanWizardCategory",
    entityId: current.id,
    requestId: crypto.randomUUID(),
    safeChanges: { slug: current.slug, name: current.name },
    createdAt: current.updatedAt,
  });
  return current;
}

export function deleteWizardCategory(platform: PlatformState, actor: Actor, data: DemoDataset, id: string) {
  assertFeature(platform, actor, "payments.manage");
  const index = ensureWizardCategories(platform).findIndex((item) => item.id === id);
  if (index < 0) throw new ClientError("找不到驗證類別", { status: 404, code: "NOT_FOUND" });
  const current = platform.wizardCategories[index]!;
  const linked = platform.plans.filter((item) => item.wizardCardId === current.slug).length;
  if (linked > 0) throw new ClientError(`還有 ${linked} 筆方案使用此類別，請先改方案或隱藏類別`, { status: 400, code: "VALIDATION_ERROR" });
  platform.wizardCategories.splice(index, 1);
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "WIZARD_CATEGORY_DELETE",
    entityType: "PlanWizardCategory",
    entityId: id,
    requestId: crypto.randomUUID(),
    safeChanges: { slug: current.slug, name: current.name },
    createdAt: new Date().toISOString(),
  });
  return { id };
}

function presentPlan(row: PlatformState["plans"][number], data?: DemoDataset) {
  const visibleUserIds = row.visibleUserIds ?? [];
  const viewers = data
    ? visibleUserIds.map((userId) => {
      const user = data.users.find((item) => item.id === userId);
      const organizationName = user?.organizationId
        ? data.organizations.find((org) => org.id === user.organizationId)?.organizationName ?? null
        : null;
      return {
        userId,
        displayName: user?.displayName ?? userId,
        email: user?.email ?? "",
        organizationName,
      };
    })
    : [];
  return {
    ...row,
    kind: row.kind ?? "VERIFICATION",
    categoryCode: row.categoryCode ?? null,
    wizardCardId: row.wizardCardId ?? null,
    sizeMatch: row.sizeMatch ?? null,
    wizardConfig: normalizePlanWizardConfig(row.wizardConfig),
    images: row.images ?? [],
    visibleUserIds,
    viewers,
    visibilityLabel: visibleUserIds.length === 0 ? "全體會員" : `已發送 ${visibleUserIds.length} 人`,
  };
}

function rejectInput(error: unknown): never {
  if (error instanceof ZodError) throw new ClientError(error.issues[0]?.message ?? "內容不正確", { status: 400, code: "VALIDATION_ERROR" });
  throw error;
}

export function paymentDesk(platform: PlatformState, actor: Actor, data: DemoDataset) {
  assertAnyFeature(platform, actor, [
    "applications.initial_review",
    "applications.site_review",
    "applications.review",
    "applications.decide",
    "payments.quote",
    "payments.reconcile",
    "payments.manage",
    "contracts.issue",
  ]);
  expireOverduePayments(platform, data);
  for (const plan of platform.plans) plan.visibleUserIds ??= [];
  const plans = [...(platform.plans ?? [])]
    .filter((item) => (item.kind ?? "VERIFICATION") === "VERIFICATION")
    .map((item) => presentPlan(item, data))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const payments = [...(platform.payments ?? [])]
    .filter((item) => (item.kind ?? "VERIFICATION") === "VERIFICATION")
    .map((item) => presentPayment(item, platform, data))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const month = payments.filter((row) => row.status === "PAID" && row.paidAt && isInTaipeiMonth(row.paidAt));
  return {
    monthLabel: taipeiMonthTitle(),
    dealCount: month.length,
    paidAmount: month.reduce((sum, row) => sum + row.amount, 0),
    // 與 API 相同：案件表需要完整 PAID／VOID；本月統計另用 month。
    payments: payments.filter((row) => row.status === "PAID"),
    awaitingQuote: payments.filter((row) => row.status === "QUOTED"),
    awaitingPayment: payments.filter((row) => paymentAwaitsReceipt(row.status ?? "PENDING")),
    awaitingReconciliation: payments.filter((row) => paymentStaysInAccountingQueue({
      paymentStatus: row.status,
      contractStatus: row.contractStatus ?? null,
      noticeStatus: row.noticeStatus ?? null,
      noticeRequired: row.noticeRequired === true,
    })),
    recentVoid: payments.filter((row) => row.status === "VOID"),
    plans,
    wizardCategories: ensureWizardCategories(platform),
    organizations: [...data.organizations].sort((left, right) => left.organizationName.localeCompare(right.organizationName, "zh-Hant")).map((org) => ({ id: org.id, organizationName: org.organizationName })),
    unlockedOrganizations: data.organizations
      .filter((org) => payments.some((row) => row.organizationId === org.id && row.status === "PAID"))
      .sort((left, right) => left.organizationName.localeCompare(right.organizationName, "zh-Hant"))
      .map((org) => ({
        id: org.id,
        organizationName: org.organizationName,
        taxId: org.taxId ?? null,
        address: org.address ?? null,
        contactName: org.contactName ?? null,
      })),
    applicantUsers: data.users
      .filter((user) => user.role === UserRole.APPLICANT && user.isActive)
      .sort((left, right) => left.displayName.localeCompare(right.displayName, "zh-Hant"))
      .map((user) => ({
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        organizationName: data.organizations.find((org) => org.id === user.organizationId)?.organizationName ?? null,
      })),
  };
}

export function createPlan(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown, options?: { feature?: "payments.manage" | "training.manage" }) {
  assertFeature(platform, actor, options?.feature ?? "payments.manage");
  const parsed = (() => {
    try {
      return servicePlanWriteSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const { visibleUserIds, ...rest } = parsed;
  if (options?.feature === "training.manage") {
    rest.kind = "TRAINING";
    rest.categoryCode = null;
    rest.wizardCardId = null;
    rest.sizeMatch = null;
    rest.wizardConfig = null;
  }
  if ((options?.feature ?? "payments.manage") === "payments.manage" && rest.kind === "TRAINING") {
    throw new ClientError("教育訓練方案請到教育訓練模組建立", { status: 400, code: "VALIDATION_ERROR" });
  }
  const saved = {
    id: crypto.randomUUID(),
    ...rest,
    kind: rest.kind ?? "VERIFICATION",
    categoryCode: rest.categoryCode ?? null,
    visibleUserIds: [...visibleUserIds],
    version: 1,
    updatedAt: new Date().toISOString(),
    images: [] as PlatformState["plans"][number]["images"],
  };
  platform.plans.unshift(saved);
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "PLAN_CREATE", entityType: "ServicePlan", entityId: saved.id, requestId: crypto.randomUUID(), safeChanges: { name: saved.name, amount: saved.amount, kind: saved.kind, viewerCount: visibleUserIds.length }, createdAt: new Date().toISOString() });
  return presentPlan(saved, data);
}

export function updatePlan(platform: PlatformState, actor: Actor, data: DemoDataset, id: string, input: unknown) {
  assertFeature(platform, actor, "payments.manage");
  const parsed = (() => {
    try {
      return servicePlanUpdateSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const current = platform.plans.find((item) => item.id === id);
  if (!current) throw new ClientError("找不到方案", { status: 404, code: "NOT_FOUND" });
  if (current.version !== parsed.expectedVersion) throw new ClientError("方案已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  current.name = parsed.name;
  current.amount = parsed.amount;
  current.description = parsed.description;
  current.paymentUrl = parsed.paymentUrl;
  current.isActive = parsed.isActive;
  current.kind = parsed.kind;
  current.categoryCode = parsed.categoryCode ?? null;
  current.wizardCardId = parsed.wizardCardId ?? null;
  current.sizeMatch = parsed.sizeMatch ?? null;
  current.wizardConfig = normalizePlanWizardConfig(parsed.wizardConfig);
  current.visibleUserIds = [...parsed.visibleUserIds];
  current.version += 1;
  current.updatedAt = new Date().toISOString();
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "PLAN_UPDATE", entityType: "ServicePlan", entityId: current.id, requestId: crypto.randomUUID(), safeChanges: { name: current.name, amount: current.amount, isActive: current.isActive, viewerCount: current.visibleUserIds.length }, createdAt: current.updatedAt });
  return presentPlan(current, data);
}

export async function uploadPlanImage(platform: PlatformState, actor: Actor, data: DemoDataset, planId: string, file: File, caption = "") {
  assertFeature(platform, actor, "payments.manage");
  const plan = platform.plans.find((item) => item.id === planId);
  if (!plan) throw new ClientError("找不到方案", { status: 404, code: "NOT_FOUND" });
  if ((plan.images?.length ?? 0) >= 8) throw new ClientError("每個方案最多 8 張說明圖", { status: 400, code: "VALIDATION_ERROR" });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (!mime || mime === "application/pdf") throw new ClientError("圖片只接受 JPEG 或 PNG", { code: "UNSUPPORTED_FILE_TYPE" });
  const fileId = crypto.randomUUID();
  const binary = Array.from(bytes, (value) => String.fromCharCode(value)).join("");
  data.files.push({
    id: fileId,
    uploadedById: actor.id,
    storageKey: `mock/plans/${fileId}`,
    originalName: file.name,
    mimeType: mime,
    sizeBytes: file.size,
    sha256: await sha256Hex(bytes),
    contentBase64: btoa(binary),
    createdAt: new Date().toISOString(),
  });
  const image = {
    id: crypto.randomUUID(),
    fileId,
    caption: caption.slice(0, 200),
    sortOrder: plan.images.length,
    imageUrl: `data:${mime};base64,${btoa(binary)}`,
  };
  plan.images.push(image);
  plan.version += 1;
  plan.updatedAt = new Date().toISOString();
  return presentPlan(plan, data);
}

export function deletePlan(platform: PlatformState, actor: Actor, data: DemoDataset, id: string) {
  assertFeature(platform, actor, "payments.manage");
  const plan = platform.plans.find((item) => item.id === id);
  if (!plan) throw new ClientError("找不到方案", { status: 404, code: "NOT_FOUND" });
  if (platform.payments.some((item) => item.planId === plan.id)) {
    throw new ClientError("已有業者選過或付過這個方案，不能刪除。可以改成不開放。", { status: 409, code: "INVALID_TRANSITION" });
  }
  platform.plans = platform.plans.filter((item) => item.id !== plan.id);
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "PLAN_DELETE",
    entityType: "ServicePlan",
    entityId: plan.id,
    requestId: crypto.randomUUID(),
    safeChanges: { name: plan.name },
    createdAt: new Date().toISOString(),
  });
  return { id: plan.id };
}

export function removePlanImage(platform: PlatformState, actor: Actor, data: DemoDataset, planId: string, imageId: string) {
  assertFeature(platform, actor, "payments.manage");
  const plan = platform.plans.find((item) => item.id === planId);
  if (!plan) throw new ClientError("找不到方案", { status: 404, code: "NOT_FOUND" });
  const next = plan.images.filter((item) => item.id !== imageId);
  if (next.length === plan.images.length) throw new ClientError("找不到方案圖片", { status: 404, code: "NOT_FOUND" });
  plan.images = next;
  plan.version += 1;
  plan.updatedAt = new Date().toISOString();
  return presentPlan(plan, data);
}

export function selectPlan(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  const parsed = (() => {
    try {
      return selectPlanSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  return selectPlans(platform, actor, data, {
    planIds: [parsed.planId],
    staffByPlanId: { [parsed.planId]: parsed.staff },
    verificationChecks: parsed.verificationChecks,
  })[0]!;
}

export function selectPlanWizard(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以選擇方案", { status: 403, code: "FORBIDDEN" });
  const parsed = (() => {
    try {
      return selectPlanWizardSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const organization = data.organizations.find((item) => item.id === actor.organizationId);
  if (!organization) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
  const plan = pickWizardServicePlan(
    platform.plans.filter((item) => (item.kind ?? "VERIFICATION") === "VERIFICATION"),
    parsed.cardId,
    parsed.details,
  );
  if (!plan || !plan.categoryCode) throw new ClientError("找不到對應方案，請聯繫管理員在方案管理開通此類別", { status: 400, code: "VALIDATION_ERROR" });
  if (!planIsVisibleToUser(plan.visibleUserIds ?? [], actor.id)) throw new ClientError(`「${plan.name}」未開放給你的帳號`, { status: 403, code: "FORBIDDEN" });
  // 續約必須能再選同一方案；非續約才擋進行中／已付款的重複申請。
  if (parsed.clientRequestId) {
    const replay = platform.payments.find((item) => item.organizationId === actor.organizationId && item.applicantSnapshot?.clientRequestId === parsed.clientRequestId);
    if (replay) return presentPayment(replay);
  }
  if (parsed.identity.kind !== "renew") {
    const alreadySelected = platform.payments.find((item) => {
      if (item.organizationId !== actor.organizationId || item.planId !== plan.id) return false;
      return OPEN_PAYMENT_STATUSES.includes(item.status ?? "PENDING");
    });
    if (alreadySelected) {
      throw new ClientError(`「${plan.name}」已經申請過，請等候處理；未成立的才可以重新申請`, { status: 400, code: "VALIDATION_ERROR" });
    }
  }
  const verificationChecks = verificationChecksFromWizard(parsed.cardId, parsed.details);
  const planConfig = normalizePlanWizardConfig(plan.wizardConfig);
  const staffIssues = validateCategoryStaffForCode(plan.categoryCode, parsed.staff, {
    requireKitchen: planConfig?.staffExtras.includes("kitchen") || planWizardCardNeedsKitchenStaff(parsed.cardId) || undefined,
    requireLodging: planConfig?.staffExtras.includes("lodging") || planWizardCardNeedsLodgingStaff(parsed.cardId) || undefined,
    kitchen: parsed.cardId === "kitchen",
  }).map((issue) => ({
    path: issue.path,
    message: issue.message,
  }));
  if (plan.categoryCode === "CAT_02") {
    staffIssues.push(...productVerificationIssues(verificationChecks, plan.name));
  } else if (
    isPlanWizardPresetCardId(parsed.cardId)
    && !hasAnyContractCheck(verificationChecks, plan.categoryCode)
    && ["CAT_01", "CAT_03", "CAT_04", "CAT_06", "CAT_07"].includes(plan.categoryCode)
  ) {
    staffIssues.push({ path: "details", message: "請完成驗證細項選擇" });
  }
  if (staffIssues.length) throw new ClientError(staffIssues.map((item) => item.message).join("、"), { status: 400, code: "VALIDATION_ERROR", fieldErrors: staffIssues });

  const orgPatch = parsed.organization;
  Object.assign(organization, {
    organizationName: orgPatch.organizationName,
    organizationNameEn: orgPatch.organizationNameEn,
    taxId: orgPatch.taxId || null,
    contactName: orgPatch.contactName,
    contactPhone: orgPatch.contactPhone,
    address: orgPatch.address,
    addressEn: orgPatch.addressEn,
    businessRegistrationName: orgPatch.businessRegistrationName || null,
    businessRegistrationAddress: orgPatch.businessRegistrationAddress || null,
    companyScale: parsed.staff.companyScale,
    categoryStaff: { ...normalizeCategoryStaffMap(organization.categoryStaff), [plan.categoryCode]: parsed.staff },
    updatedAt: new Date().toISOString(),
  });

  const identityExtras: Record<string, string> = {};
  if (parsed.identity.kind === "group") {
    identityExtras.groupName = parsed.identity.groupName;
    identityExtras.groupTaxId = parsed.identity.groupTaxId;
  }
  if (parsed.identity.kind === "renew") {
    identityExtras.priorCertificateNo = parsed.identity.priorCertificateNo;
    identityExtras.priorCertificateExpiresOn = parsed.identity.priorCertificateExpiresOn;
  }
  const summary = planWizardSummaryLabel(parsed.cardId, parsed.details);
  const now = new Date().toISOString();
  const projectFree = identitySkipsPayment(parsed.identity.kind);
  let renewalMeta: {
    renewalCaseId?: string;
    renewalUnchanged?: boolean;
    renewalDiscountEligible?: boolean;
    renewalDiffSummary?: string[];
  } = {};
  if (parsed.identity.kind === "renew" && parsed.renewalCaseId) {
    platform.renewalCases ??= [];
    const renewalRow = platform.renewalCases.find((item) => item.id === parsed.renewalCaseId);
    if (!renewalRow) throw new ClientError("找不到續約案件", { status: 404, code: "NOT_FOUND" });
    if (renewalRow.surveyStatus !== "SUBMITTED") {
      throw new ClientError("請先完成成效追蹤問卷再選方案", { status: 400, code: "VALIDATION_ERROR" });
    }
    if (renewalRow.resultingPaymentId) {
      throw new ClientError("此續約已送出選方案", { status: 400, code: "VALIDATION_ERROR" });
    }
    if (!renewalRow.priorPaymentId) {
      throw new ClientError("找不到這張證書對應的上期付款方案，請先由承辦確認", { status: 400, code: "VALIDATION_ERROR" });
    }
    const originalContract = renewalRow.contractId
      ? platform.contracts.find((item) => item.id === renewalRow.contractId)
      : null;
    const originalExpiresOn = plannedExpiresOnFromFill(originalContract?.fill);
    if (!originalExpiresOn) {
      throw new ClientError("找不到原合約到期日", { status: 400, code: "VALIDATION_ERROR" });
    }
    identityExtras.priorCertificateExpiresOn = originalExpiresOn;
    const windowDays = ensureOperationSetting(platform).renewalReminderDays ?? 60;
    if (daysUntilDateOnly(renewalRow.certificateValidUntil) > windowDays) {
      throw new ClientError("證書效期已調整，請等待承辦確認後再建立續約付款單", { status: 400, code: "VALIDATION_ERROR" });
    }
    const diffLines = computeRenewalDiff({
      priorCardId: renewalRow.priorDetails.wizardCardId || "",
      priorDetails: renewalRow.priorDetails,
      priorCardName: renewalRow.priorDetails.planSummaryLabel || renewalRow.priorDetails.wizardCardId,
      nextCardId: parsed.cardId,
      nextDetails: parsed.details,
      nextCardName: summary,
    });
    const planChanged = diffLines.some((line) => line.isPlanChange);
    renewalMeta = {
      renewalCaseId: renewalRow.id,
      renewalUnchanged: !planChanged,
      renewalDiscountEligible: !planChanged,
      renewalDiffSummary: diffLines.map((line) => `${line.label}:${line.detail}`),
    };
  }
  const renewNote = renewalMeta.renewalDiscountEligible
    ? "續約無異動，適用續約折扣（％見全域設定）；已送出等候管理員報價"
    : renewalMeta.renewalCaseId
      ? "續約有異動，需承辦重新報價；已送出等候管理員報價"
      : "續約案件，已送出等候管理員報價";
  const applicantSnapshot = {
    categoryCode: plan.categoryCode,
    organizationName: orgPatch.organizationName,
    organizationNameEn: orgPatch.organizationNameEn,
    taxId: orgPatch.taxId || null,
    contactName: orgPatch.contactName,
    contactPhone: orgPatch.contactPhone,
    contactEmail: organization.contactEmail,
    address: orgPatch.address,
    addressEn: orgPatch.addressEn,
    businessRegistrationName: orgPatch.businessRegistrationName || null,
    businessRegistrationAddress: orgPatch.businessRegistrationAddress || null,
    companyScale: parsed.staff.companyScale,
    staff: parsed.staff,
    verificationChecks,
    wizardCardId: parsed.cardId,
    planSummaryLabel: summary,
    venueName: parsed.details.venue || undefined,
    examRoster: buildRequiredExamRoster(parsed.staff, parsed.cardId, () => crypto.randomUUID(), {
      kitchen: Boolean(planConfig?.staffExtras.includes("kitchen") || planWizardCardNeedsKitchenStaff(parsed.cardId)),
      lodging: Boolean(planConfig?.staffExtras.includes("lodging") || planWizardCardNeedsLodgingStaff(parsed.cardId)),
    }),
    examRosterSource: "staff-roles" as const,
    clientRequestId: parsed.clientRequestId,
    meals: parsed.details.meals,
    sizeLabel: parsed.details.size || parsed.details.bf || parsed.details.food || undefined,
    size: parsed.details.size || undefined,
    bf: parsed.details.bf || undefined,
    food: parsed.details.food || undefined,
    productItems: parsed.details.products.length ? parsed.details.products : undefined,
    wizardExtras: Object.keys(parsed.details.extras ?? {}).length ? parsed.details.extras : undefined,
    identityKind: parsed.identity.kind,
    identityLabel: planWizardIdentityLabel(parsed.identity.kind),
    identityExtras,
    ...renewalMeta,
  } as const;
  const saved: PlatformState["payments"][number] = projectFree
    ? {
      id: crypto.randomUUID(),
      organizationId: organization.id,
      organizationName: orgPatch.organizationName,
      planId: plan.id,
      planName: plan.name,
      amount: 0,
      kind: "VERIFICATION",
      paidAt: now,
      quoteConfirmedAt: now,
      accountingConfirmedAt: now,
      createdAt: now,
      note: "團體專案，系統免繳已開通",
      status: "PAID",
      paymentMethod: "PROJECT",
      dueAt: null,
      slipNo: undefined,
      applicantSnapshot,
      caseNo: nextMockCaseNo(platform),
    }
    : {
      id: crypto.randomUUID(),
      organizationId: organization.id,
      organizationName: orgPatch.organizationName,
      planId: plan.id,
      planName: plan.name,
      amount: initialWizardPaymentAmount({
        categoryCode: plan.categoryCode,
        planAmount: plan.amount,
        verificationChecks,
        productItems: parsed.details.products,
      }),
      kind: "VERIFICATION",
      paidAt: null,
      quoteConfirmedAt: null,
      accountingConfirmedAt: null,
      createdAt: now,
      note: parsed.identity.kind === "renew" ? renewNote : "一般案件，已送出等候管理員報價",
      status: "QUOTED",
      paymentMethod: "",
      dueAt: null,
      slipNo: undefined,
      applicantSnapshot,
      caseNo: nextMockCaseNo(platform),
    };
  platform.payments.unshift(saved);
  if (renewalMeta.renewalCaseId) {
    platform.renewalCases ??= [];
    const renewalRow = platform.renewalCases.find((item) => item.id === renewalMeta.renewalCaseId);
    if (renewalRow) {
      renewalRow.resultingPaymentId = saved.id;
      renewalRow.version += 1;
      renewalRow.updatedAt = now;
    }
  }
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "PLAN_SELECT_WIZARD",
    entityType: "PaymentRecord",
    entityId: saved.id,
    requestId: crypto.randomUUID(),
    safeChanges: {
      planName: plan.name,
      amount: plan.amount,
      status: saved.status,
      categoryCode: plan.categoryCode,
      wizardCardId: parsed.cardId,
      renewalDiscountEligible: renewalMeta.renewalDiscountEligible ?? false,
    },
    createdAt: now,
  });
  return presentPayment(saved);
}

export function selectPlans(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以選擇方案", { status: 403, code: "FORBIDDEN" });
  const parsed = (() => {
    try {
      return selectPlansSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const organization = data.organizations.find((item) => item.id === actor.organizationId);
  if (!organization) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
  const staffIssues: Array<{ path: string; message: string }> = [];
  const ready = parsed.planIds.map((planId) => {
    const plan = platform.plans.find((item) => item.id === planId && item.isActive);
    if (!plan) throw new ClientError("找不到開放中的方案", { status: 404, code: "NOT_FOUND" });
    if ((plan.kind ?? "VERIFICATION") !== "VERIFICATION") throw new ClientError("教育訓練方案由管理員開單，業者不能自行選購", { status: 400, code: "VALIDATION_ERROR" });
    if (!plan.categoryCode) throw new ClientError(`「${plan.name}」尚未對應申請類別，請聯繫管理員`, { status: 400, code: "VALIDATION_ERROR" });
    if (!planIsVisibleToUser(plan.visibleUserIds ?? [], actor.id)) throw new ClientError(`「${plan.name}」未開放給你的帳號`, { status: 403, code: "FORBIDDEN" });
    const alreadySelected = platform.payments.find((item) => {
      if (item.organizationId !== actor.organizationId || item.planId !== plan.id) return false;
      return OPEN_PAYMENT_STATUSES.includes(item.status ?? "PENDING");
    });
    if (alreadySelected) {
      throw new ClientError(`「${plan.name}」已經申請過，請等候處理；未成立的才可以重新申請`, { status: 400, code: "VALIDATION_ERROR" });
    }
    const staff = parsed.staffByPlanId[planId] as CategoryStaffProfile;
    for (const issue of validateCategoryStaffForCode(plan.categoryCode, staff)) {
      staffIssues.push({ path: `staffByPlanId.${planId}.${issue.path}`, message: `「${plan.name}」${issue.message}` });
    }
    const verificationChecks = contractChecksForCategory(parsed.verificationChecks ?? {}, plan.categoryCode);
    if (plan.categoryCode === "CAT_02") {
      for (const issue of productVerificationIssues(parsed.verificationChecks ?? {}, plan.name)) staffIssues.push(issue);
    } else if (!hasAnyContractCheck(parsed.verificationChecks ?? {}, plan.categoryCode) && ["CAT_01", "CAT_03", "CAT_04", "CAT_06", "CAT_07"].includes(plan.categoryCode)) {
      staffIssues.push({ path: "verificationChecks", message: `「${plan.name}」請先勾選對應的驗證類別／項目` });
    }
    return { plan, staff, categoryCode: plan.categoryCode, verificationChecks };
  });
  if (staffIssues.length) throw new ClientError(staffIssues.map((item) => item.message).join("、"), { status: 400, code: "VALIDATION_ERROR", fieldErrors: staffIssues });
  const nextStaff = { ...normalizeCategoryStaffMap(organization.categoryStaff) };
  for (const item of ready) {
    nextStaff[item.categoryCode] = item.staff;
    organization.companyScale = item.staff.companyScale;
  }
  organization.categoryStaff = nextStaff;
  organization.updatedAt = new Date().toISOString();
  const now = new Date().toISOString();
  const requestId = crypto.randomUUID();
  const savedRows = ready.map(({ plan, categoryCode, staff, verificationChecks }) => {
    // 驗證方案金額 0＝待管理員報價，不可免費即開通（與 API 一致）。
    const free = plan.amount === 0 && (plan.kind ?? "VERIFICATION") !== "VERIFICATION";
    const applicantSnapshot = {
      categoryCode,
      organizationName: organization.organizationName,
      organizationNameEn: organization.organizationNameEn ?? null,
      taxId: organization.taxId || null,
      contactName: organization.contactName,
      contactPhone: organization.contactPhone,
      contactEmail: organization.contactEmail,
      address: organization.address,
      addressEn: organization.addressEn ?? null,
      businessRegistrationName: organization.businessRegistrationName ?? null,
      businessRegistrationAddress: organization.businessRegistrationAddress ?? null,
      companyScale: staff.companyScale,
      staff,
      verificationChecks,
    } as const;
    const saved: PlatformState["payments"][number] = free
      ? {
        id: crypto.randomUUID(),
        organizationId: organization.id,
        organizationName: organization.organizationName,
        planId: plan.id,
        planName: plan.name,
        amount: plan.amount,
        kind: "VERIFICATION",
        paidAt: now,
        quoteConfirmedAt: now,
        accountingConfirmedAt: now,
        createdAt: now,
        note: "免費方案，申請即開通",
        status: "PAID",
        paymentMethod: "FREE",
        applicantSnapshot,
        caseNo: nextMockCaseNo(platform),
      }
      : {
        id: crypto.randomUUID(),
        organizationId: organization.id,
        organizationName: organization.organizationName,
        planId: plan.id,
        planName: plan.name,
        amount: initialWizardPaymentAmount({
          categoryCode,
          planAmount: plan.amount,
          verificationChecks,
        }),
        kind: "VERIFICATION",
        paidAt: null,
        quoteConfirmedAt: null,
        accountingConfirmedAt: null,
        createdAt: now,
        note: "已送出方案，等候管理員核定",
        status: "QUOTED",
        paymentMethod: "",
        dueAt: null,
        slipNo: undefined,
        applicantSnapshot,
        caseNo: nextMockCaseNo(platform),
      };
    platform.payments.unshift(saved);
    data.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorId: actor.id,
      action: "PLAN_SELECT",
      entityType: "PaymentRecord",
      entityId: saved.id,
      requestId,
      safeChanges: { planName: plan.name, amount: plan.amount, status: saved.status, batchSize: ready.length, categoryCode },
      createdAt: now,
    });
    return presentPayment(saved);
  });
  return savedRows;
}

export function extendPaymentDue(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertAnyFeature(platform, actor, ["payments.reconcile", "payments.quote", "payments.manage"]);
  const parsed = (() => {
    try {
      return paymentExtendDueSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const today = taipeiDateString();
  if (parsed.dueOn < today) throw new ClientError("展延日不可早於今天", { status: 400, code: "VALIDATION_ERROR" });
  expireOverduePayments(platform, data);
  const row = platform.payments.find((item) => item.id === parsed.paymentId);
  if (!row) throw new ClientError("找不到付款紀錄", { status: 404, code: "NOT_FOUND" });
  if ((row.kind ?? "VERIFICATION") === "TRAINING") throw new ClientError("教育訓練繳費請到教育訓練核帳", { status: 400, code: "VALIDATION_ERROR" });
  if (!paymentAwaitsReceipt(row.status ?? "PENDING") || parsed.expectedStatus !== (row.status ?? "PENDING")) {
    throw new ClientError("只有未付款的匯款單可以展延期限", { status: 400, code: "INVALID_TRANSITION" });
  }
  if (!isLaterPaymentDueOn(parsed.dueOn, row.dueAt, today)) {
    throw new ClientError("展延日必須晚於目前繳費期限", { status: 400, code: "VALIDATION_ERROR" });
  }
  const previousDue = row.dueAt ?? null;
  const nextDue = paymentDueAtOnDate(parsed.dueOn).toISOString();
  row.dueAt = nextDue;
  const note = parsed.note.trim();
  if (note) row.note = `期限展延至 ${parsed.dueOn}：${note}`.slice(0, 200);
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "PAYMENT_EXTEND_DUE",
    entityType: "PaymentRecord",
    entityId: row.id,
    requestId: crypto.randomUUID(),
    safeChanges: { planName: row.planName, amount: row.amount, fromDueAt: previousDue, toDueAt: nextDue, dueOn: parsed.dueOn, note: note || null },
    createdAt: new Date().toISOString(),
  });
  return presentPayment(row);
}

export function reviewPayment(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  const parsed = (() => {
    try {
      return paymentReviewSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  assertFeature(
    platform,
    actor,
    parsed.decision === "APPROVE_QUOTE" || parsed.decision === "REJECT_QUOTE" ? "payments.quote" : "payments.reconcile",
  );
  const allowed: Record<typeof parsed.decision, string[]> = {
    APPROVE_QUOTE: ["QUOTED"],
    REJECT_QUOTE: ["QUOTED"],
    RETURN_RECEIPT: ["PAID_PENDING"],
    VOID: ["PENDING", "RECEIPT_RETURNED", "PAID_PENDING"],
  };
  if (!allowed[parsed.decision].includes(parsed.expectedStatus)) throw new ClientError("這個狀態不能做這個處理", { status: 400, code: "INVALID_TRANSITION" });
  const row = platform.payments.find((item) => item.id === parsed.paymentId);
  if (!row) throw new ClientError("找不到付款紀錄", { status: 404, code: "NOT_FOUND" });
  if ((row.kind ?? "VERIFICATION") === "TRAINING") throw new ClientError("教育訓練繳費請到教育訓練核帳", { status: 400, code: "VALIDATION_ERROR" });
  const from = row.status ?? "PENDING";
  if (from !== parsed.expectedStatus) throw new ClientError("這筆已被處理，請重新整理", { status: 409, code: "VERSION_CONFLICT" });
  const now = new Date();
  if (parsed.decision === "APPROVE_QUOTE") {
    if (parsed.amount === undefined) throw new ClientError("請填寫實際報價金額", { status: 400, code: "VALIDATION_ERROR" });
    const listAmount = row.amount;
    row.amount = parsed.amount;
    row.quoteConfirmedAt = now.toISOString();
    if (parsed.amount === 0) {
      row.status = "PAID";
      row.accountingConfirmedAt = now.toISOString();
      row.paidAt = now.toISOString();
      row.paymentMethod = "FREE";
      row.note = "免費方案，核准即開通";
    } else {
      row.status = "PENDING";
      row.dueAt = paymentDueAt(remittanceInfo(platform).dueDays, now).toISOString();
      row.slipNo ??= remittanceSlipNo(now, crypto.randomUUID().replaceAll("-", ""));
      row.remittanceSnapshot = remittanceSnapshotOf(platform);
      row.note = parsed.note || "已核准，已產生匯款單";
    }
    data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: `PAYMENT_${parsed.decision}`, entityType: "PaymentRecord", entityId: row.id, requestId: crypto.randomUUID(), safeChanges: { planName: row.planName, listAmount, amount: row.amount, from, to: row.status }, createdAt: now.toISOString() });
    return presentPayment(row);
  } else if (parsed.decision === "RETURN_RECEIPT") {
    row.status = "RECEIPT_RETURNED";
    row.dueAt = receiptReturnDueAt(row.dueAt, now).toISOString();
    row.note = `單據退回：${parsed.note}`.slice(0, 200);
  } else {
    row.status = "VOID";
    row.voidedAt = now.toISOString();
    row.voidReason = parsed.note;
  }
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: `PAYMENT_${parsed.decision}`, entityType: "PaymentRecord", entityId: row.id, requestId: crypto.randomUUID(), safeChanges: { planName: row.planName, amount: row.amount, from, to: row.status }, createdAt: now.toISOString() });
  return presentPayment(row);
}

export async function uploadPaymentReceipt(platform: PlatformState, actor: Actor, data: DemoDataset, paymentId: string, file: File) {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以上傳繳費單據", { status: 403, code: "FORBIDDEN" });
  expireOverduePayments(platform, data);
  const row = platform.payments.find((item) => item.id === paymentId && item.organizationId === actor.organizationId);
  if (!row) throw new ClientError("找不到匯款單", { status: 404, code: "NOT_FOUND" });
  if (row.status === "VOID") throw new ClientError("此繳費已未成立，上傳已鎖定；請重新選擇方案申請", { status: 409, code: "INVALID_TRANSITION" });
  if (!paymentAwaitsReceipt(row.status ?? "PENDING")) throw new ClientError(row.status === "QUOTED" ? "管理員尚未核准方案，還沒有匯款單" : "這筆已上傳單據或已核帳", { status: 409, code: "INVALID_TRANSITION" });
  const maxBytes = readOperationSetting(platform).attachmentMaxBytes;
  if (file.size > maxBytes) throw new ClientError(`單據檔案不可超過 ${Math.round(maxBytes / (1024 * 1024))} MB`, { status: 400, code: "VALIDATION_ERROR" });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileSignature(bytes);
  if (mime !== "application/pdf" && mime !== "image/jpeg" && mime !== "image/png") throw new ClientError("繳費單據只接受 PDF、JPEG 或 PNG", { status: 400, code: "UNSUPPORTED_FILE_TYPE" });
  const fileId = crypto.randomUUID();
  const now = new Date().toISOString();
  data.files.push({
    id: fileId,
    uploadedById: actor.id,
    storageKey: `mock/payment-receipts/${row.id}/${fileId}`,
    originalName: file.name.slice(0, 180) || "receipt",
    mimeType: mime,
    sizeBytes: bytes.byteLength,
    sha256: await sha256Hex(bytes),
    contentBase64: btoa(Array.from(bytes, (value) => String.fromCharCode(value)).join("")),
    createdAt: now,
  });
  row.status = "PAID_PENDING";
  row.receiptFileId = fileId;
  row.receiptName = file.name.slice(0, 180) || "receipt";
  row.paidAt = now;
  row.paymentMethod = "TRANSFER";
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "PAYMENT_RECEIPT_UPLOAD", entityType: "PaymentRecord", entityId: row.id, requestId: crypto.randomUUID(), safeChanges: { planName: row.planName, amount: row.amount, mimeType: mime, sizeBytes: bytes.byteLength }, createdAt: now });
  return presentPayment(row);
}

export function paymentReceipt(platform: PlatformState, actor: Actor, data: DemoDataset, paymentId: string) {
  const row = platform.payments.find((item) => item.id === paymentId);
  const file = row?.receiptFileId ? data.files.find((item) => item.id === row.receiptFileId) : undefined;
  if (!row || !file) throw new ClientError("找不到繳費單據", { status: 404, code: "NOT_FOUND" });
  if (actor.role === UserRole.APPLICANT) {
    if (row.organizationId !== actor.organizationId) throw new ClientError("找不到繳費單據", { status: 404, code: "NOT_FOUND" });
  } else {
    assertAnyFeature(platform, actor, ["payments.quote", "payments.reconcile", "payments.manage"]);
  }
  const binary = atob(file.contentBase64 ?? "");
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return { blob: new Blob([bytes], { type: file.mimeType }), name: file.originalName };
}

export function confirmReconciliation(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertFeature(platform, actor, "payments.reconcile");
  const parsed = (() => {
    try {
      return paymentActionSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const row = platform.payments.find((item) => item.id === parsed.paymentId);
  if (!row) throw new ClientError("找不到付款紀錄", { status: 404, code: "NOT_FOUND" });
  if ((row.kind ?? "VERIFICATION") === "TRAINING") throw new ClientError("教育訓練繳費請到教育訓練核帳", { status: 400, code: "VALIDATION_ERROR" });
  if (row.status === "RECEIPT_RETURNED") throw new ClientError("付款證明已退回，不能核帳或繼續發約", { status: 409, code: "INVALID_TRANSITION" });
  if (row.status === "PAID") {
    try {
      prepareCaseContractDraft(platform, actor, data, row.id);
    } catch {
      // 產約失敗不回滾已核帳。
    }
    return presentPayment(row, platform);
  }
  if (row.status !== "PAID_PENDING") throw new ClientError("這筆不是待核帳", { status: 400, code: "VALIDATION_ERROR" });
  const now = new Date().toISOString();
  const note = parsed.note?.trim();
  const officer = pickMockCaseOfficer(platform, data);
  row.status = "PAID";
  row.accountingConfirmedAt = now;
  row.paidAt = row.paidAt ?? now;
  row.assignedOfficerId = officer.id;
  if (note) row.note = note.slice(0, 200);
  data.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    action: "RECONCILIATION_CONFIRM",
    entityType: "PaymentRecord",
    entityId: row.id,
    requestId: crypto.randomUUID(),
    safeChanges: { planName: row.planName, amount: row.amount, note: note || undefined, assignedOfficerId: officer.id },
    createdAt: now,
  });
  try {
    prepareCaseContractDraft(platform, actor, data, row.id);
  } catch {
    // 產約失敗不回滾已核帳。
  }
  return {
    ...presentPayment(row, platform),
    assignedOfficerId: officer.id,
    assignedOfficerName: officer.displayName,
  };
}

function requirePaidAccountingPayment(platform: PlatformState, paymentId: string) {
  const row = platform.payments.find((item) => item.id === paymentId);
  if (!row) throw new ClientError("找不到付款紀錄", { status: 404, code: "NOT_FOUND" });
  if ((row.kind ?? "VERIFICATION") === "TRAINING") throw new ClientError("教育訓練繳費請到教育訓練核帳", { status: 400, code: "VALIDATION_ERROR" });
  if (row.status === "RECEIPT_RETURNED") throw new ClientError("付款證明已退回，不能繼續發約", { status: 409, code: "INVALID_TRANSITION" });
  if (row.status !== "PAID") throw new ClientError("請先完成核帳，再確認合約內容", { status: 409, code: "INVALID_TRANSITION" });
  return row;
}

export function prepareCaseContractDraft(platform: PlatformState, actor: Actor, data: DemoDataset, paymentId: string) {
  assertFeature(platform, actor, "payments.reconcile");
  const payment = requirePaidAccountingPayment(platform, paymentId);
  const existing = platform.contracts.find((item) => item.paymentId === payment.id && item.status !== ContractStatus.VOID);
  if (existing) return existing;
  const organization = data.organizations.find((item) => item.id === payment.organizationId);
  if (!organization) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
  const categoryCode = resolveContractCategoryCode({
    snapshotCategoryCode: payment.applicantSnapshot?.categoryCode,
    planCategoryCode: platform.plans.find((item) => item.id === payment.planId)?.categoryCode,
  });
  const templateCode = contractTemplateCodeForCategory(categoryCode);
  const template = templateRows(platform).find((item) => item.code === templateCode && item.isActive !== false)
    ?? templateRows(platform).find((item) => item.code === templateCode);
  if (!template) throw new ClientError("找不到對應的合約範本", { status: 404, code: "NOT_FOUND" });
  const contractNo = formatContractNo(taipeiYear(), platform.contractSequence);
  platform.contractSequence += 1;
  const fill = contractFillSnapshotSchema.parse({
    siteName: payment.applicantSnapshot?.venueName || organization.organizationName,
    feeAmount: String(payment.amount ?? ""),
    partyBName: payment.applicantSnapshot?.organizationName || organization.organizationName,
    partyBAddress: payment.applicantSnapshot?.address || organization.address || "",
    partyBOwner: payment.applicantSnapshot?.contactName || organization.contactName || "",
    partyBTaxId: payment.applicantSnapshot?.taxId || organization.taxId || "",
    issuedOn: "",
    startsOn: "",
    expiresOn: "",
    ...(payment.applicantSnapshot?.verificationChecks ?? {}),
  });
  const drafted = renderContractBody(template.body, {
    organizationName: organization.organizationName,
    taxId: organization.taxId,
    contractNo,
    ...fill,
  });
  const remittance = remittanceForMockContract(platform, payment.id);
  const body = applyContractRemittanceToBody(applyContractTermDatesToBody(drafted, fill), remittance);
  const created: PlatformState["contracts"][number] = {
    id: crypto.randomUUID(),
    contractNo,
    organizationId: organization.id,
    organizationName: organization.organizationName,
    title: template.title,
    status: ContractStatus.PREPARED,
    signerName: null,
    signerTitle: null,
    signedAt: null,
    version: 1,
    contentRevision: 1,
    downloadedContentRevision: 0,
    createdAt: new Date().toISOString(),
    body,
    fill,
    templateId: template.id,
    applicationId: null,
    paymentId: payment.id,
    faceFileId: null,
    signatureFileId: null,
    pdfFileId: null,
  };
  platform.contracts.unshift(created);
  return created;
}

export function saveAccountingContractDraft(platform: PlatformState, actor: Actor, data: DemoDataset, paymentId: string, input: unknown) {
  assertFeature(platform, actor, "payments.reconcile");
  const parsed = paymentAccountingDraftSchema.parse(input);
  const payment = requirePaidAccountingPayment(platform, paymentId);
  const contract = prepareCaseContractDraft(platform, actor, data, payment.id);
  if (contract.status !== ContractStatus.PREPARED) {
    throw new ClientError("合約已確認發出，不能再以本案草稿修改", { status: 409, code: "INVALID_TRANSITION" });
  }
  if (parsed.expectedVersion && parsed.expectedVersion !== contract.version) throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  contract.body = ensureContractHtml(parsed.bodySnapshot);
  const bodyIssue = contractOfficialBodyIssue(contract.body);
  if (bodyIssue) throw new ClientError(bodyIssue, { status: 400, code: "VALIDATION_ERROR" });
  contract.contentRevision = (contract.contentRevision ?? 1) + 1;
  contract.version += 1;
  return { ...strip(contract, data), body: contract.body, templateId: contract.templateId, fill: contract.fill };
}

export function confirmAccountingContract(platform: PlatformState, actor: Actor, data: DemoDataset, paymentId: string, input: unknown) {
  assertFeature(platform, actor, "payments.reconcile");
  const parsed = paymentAccountingConfirmContractSchema.parse(input ?? {});
  const payment = requirePaidAccountingPayment(platform, paymentId);
  const contract = prepareCaseContractDraft(platform, actor, data, payment.id);
  if (contract.status !== ContractStatus.PREPARED) return presentPayment(payment, platform);
  if (parsed.expectedVersion && parsed.expectedVersion !== contract.version) {
    throw new ClientError("合約已被更新，請重新載入", { status: 409, code: "VERSION_CONFLICT" });
  }
  if (parsed.bodySnapshot?.trim()) {
    contract.body = ensureContractHtml(parsed.bodySnapshot);
    contract.contentRevision = (contract.contentRevision ?? 1) + 1;
  }
  const bodyIssue = contractOfficialBodyIssue(contract.body);
  if (bodyIssue) throw new ClientError(bodyIssue, { status: 400, code: "VALIDATION_ERROR" });
  contract.status = ContractStatus.ISSUED;
  contract.version += 1;
  payment.noticeRequired = true;
  return presentPayment(payment, platform);
}

export function sendAccountingNotice(platform: PlatformState, actor: Actor, paymentId: string, input: unknown) {
  assertFeature(platform, actor, "payments.reconcile");
  const parsed = paymentAccountingNoticeSchema.parse(input);
  const payment = requirePaidAccountingPayment(platform, paymentId);
  const contract = platform.contracts.find((item) => item.paymentId === payment.id && item.status !== ContractStatus.VOID);
  if (!paymentAccountingReadyToNotify({ paymentStatus: payment.status, contractStatus: contract?.status ?? null })) {
    throw new ClientError("請先確認本案合約，再發送通知", { status: 409, code: "INVALID_TRANSITION" });
  }
  const bodyIssue = contractOfficialBodyIssue(contract?.body ?? "");
  if (bodyIssue) throw new ClientError(bodyIssue, { status: 400, code: "VALIDATION_ERROR" });
  if (payment.noticeStatus === "SENT" || payment.noticeStatus === "MOCKED") {
    return presentPayment(payment, platform);
  }
  payment.noticeStatus = "MOCKED";
  payment.noticeRequired = true;
  payment.noticeBody = parsed.body;
  return presentPayment(payment, platform);
}

export function recordPayment(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertFeature(platform, actor, "payments.manage");
  const parsed = (() => {
    try {
      return paymentRecordWriteSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const plan = platform.plans.find((item) => item.id === parsed.planId);
  const organization = data.organizations.find((item) => item.id === parsed.organizationId);
  if (!plan) throw new ClientError("找不到方案", { status: 404, code: "NOT_FOUND" });
  if (!organization) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
  const alreadySelected = platform.payments.some((item) => {
    if (item.organizationId !== organization.id || item.planId !== plan.id) return false;
    return OPEN_PAYMENT_STATUSES.includes(item.status ?? "PENDING");
  });
  if (alreadySelected) throw new ClientError("此業者已選過這個方案，不能重複登錄", { status: 400, code: "VALIDATION_ERROR" });
  const now = new Date().toISOString();
  const saved = {
    id: crypto.randomUUID(),
    organizationId: organization.id,
    organizationName: organization.organizationName,
    planId: plan.id,
    planName: plan.name,
    amount: plan.amount,
    paidAt: now,
    quoteConfirmedAt: now,
    accountingConfirmedAt: null,
    createdAt: now,
    note: parsed.note || "人工登錄待核帳",
    status: "PAID_PENDING" as const,
    paymentMethod: "",
    caseNo: plan.kind === "TRAINING" ? null : nextMockCaseNo(platform),
  };
  platform.payments.unshift(saved);
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "PAYMENT_RECORD", entityType: "PaymentRecord", entityId: saved.id, requestId: crypto.randomUUID(), safeChanges: { organizationId: organization.id, planName: plan.name, amount: plan.amount }, createdAt: now });
  return presentPayment(saved);
}

export function myPayments(platform: PlatformState, actor: Actor, data: DemoDataset) {
  if (!actor.organizationId) throw new ClientError("這個帳號沒有所屬業者", { status: 403, code: "FORBIDDEN" });
  expireOverduePayments(platform, data);
  for (const plan of platform.plans) plan.visibleUserIds ??= [];
  const payments = platform.payments
    .filter((item) => item.organizationId === actor.organizationId)
    .map((item) => presentPayment(item, platform, data))
    .map((item) => (item.status === "QUOTED" ? { ...item, amount: 0 } : item))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return {
    payments,
    plans: platform.plans
      .filter((item) => item.isActive && (item.kind ?? "VERIFICATION") === "VERIFICATION" && planIsVisibleToUser(item.visibleUserIds ?? [], actor.id))
      .map((item) => {
        const plan = presentPlan(item, data);
        return { ...plan, amount: 0, description: redactCatalogPriceText(plan.description) };
      })
      .sort((left, right) => left.name.localeCompare(right.name, "zh-Hant")),
    wizardCategories: ensureWizardCategories(platform).filter((item) => item.isActive),
    serviceUnlocked: payments.some((item) => item.kind === "VERIFICATION" && item.pipelineUnlocked === true),
    activeOrder: payments.find((item) => paymentAwaitsReceipt(item.status ?? "") || item.status === "PAID_PENDING" || item.status === "QUOTED") ?? null,
    remittance: remittanceInfo(platform),
  };
}

export function trainingPaymentDesk(platform: PlatformState, actor: Actor, data: DemoDataset) {
  assertFeature(platform, actor, "training.manage");
  expireOverduePayments(platform, data);
  const plans = platform.plans
    .filter((item) => (item.kind ?? "VERIFICATION") === "TRAINING")
    .map((item) => presentPlan(item, data))
    .sort((left, right) => left.name.localeCompare(right.name, "zh-Hant"));
  const payments = platform.payments
    .filter((item) => (item.kind ?? "VERIFICATION") === "TRAINING")
    .map((item) => presentPayment(item, platform))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return {
    plans,
    awaitingPayment: payments.filter((row) => paymentAwaitsReceipt(row.status ?? "PENDING")),
    awaitingReconciliation: payments.filter((row) => row.status === "PAID_PENDING"),
    paid: payments.filter((row) => row.status === "PAID").slice(0, 50),
    recentVoid: payments.filter((row) => row.status === "VOID").slice(0, 30),
    organizations: [...data.organizations].sort((left, right) => left.organizationName.localeCompare(right.organizationName, "zh-Hant")).map((org) => ({ id: org.id, organizationName: org.organizationName })),
  };
}

export function issueTrainingPayment(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertFeature(platform, actor, "training.manage");
  const parsed = (() => {
    try {
      return issueTrainingPaymentSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const plan = platform.plans.find((item) => item.id === parsed.planId);
  const organization = data.organizations.find((item) => item.id === parsed.organizationId);
  if (!plan || (plan.kind ?? "VERIFICATION") !== "TRAINING" || !plan.isActive) {
    throw new ClientError("找不到開放中的教育訓練方案", { status: 404, code: "NOT_FOUND" });
  }
  if (!organization) throw new ClientError("找不到業者", { status: 404, code: "NOT_FOUND" });
  const open = platform.payments.find((item) => {
    if (item.organizationId !== organization.id || item.planId !== plan.id) return false;
    return item.status === "QUOTED" || paymentAwaitsReceipt(item.status ?? "") || item.status === "PAID_PENDING";
  });
  if (open) throw new ClientError("此業者已有同一訓練方案的進行中繳費單", { status: 400, code: "VALIDATION_ERROR" });
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const free = plan.amount === 0;
  const saved: PlatformState["payments"][number] = free
    ? {
      id: crypto.randomUUID(),
      organizationId: organization.id,
      organizationName: organization.organizationName,
      planId: plan.id,
      planName: plan.name,
      amount: plan.amount,
      kind: "TRAINING",
      paidAt: now,
      quoteConfirmedAt: now,
      accountingConfirmedAt: now,
      createdAt: now,
      note: parsed.note || "訓練方案免費，直接核帳",
      status: "PAID",
      paymentMethod: "FREE",
    }
    : {
      id: crypto.randomUUID(),
      organizationId: organization.id,
      organizationName: organization.organizationName,
      planId: plan.id,
      planName: plan.name,
      amount: plan.amount,
      kind: "TRAINING",
      paidAt: null,
      quoteConfirmedAt: now,
      accountingConfirmedAt: null,
      createdAt: now,
      note: parsed.note || "教育訓練開班繳費單",
      status: "PENDING",
      paymentMethod: "",
      dueAt: paymentDueAt(remittanceInfo(platform).dueDays, nowDate).toISOString(),
      slipNo: remittanceSlipNo(nowDate, crypto.randomUUID().replaceAll("-", "")),
      remittanceSnapshot: remittanceSnapshotOf(platform),
    };
  platform.payments.unshift(saved);
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "TRAINING_PAYMENT_ISSUE", entityType: "PaymentRecord", entityId: saved.id, requestId: crypto.randomUUID(), safeChanges: { organizationId: organization.id, planName: plan.name, amount: plan.amount, status: saved.status }, createdAt: now });
  return presentPayment(saved);
}

export function confirmTrainingReconciliation(platform: PlatformState, actor: Actor, data: DemoDataset, input: unknown) {
  assertFeature(platform, actor, "training.manage");
  const parsed = (() => {
    try {
      return paymentActionSchema.parse(input);
    } catch (error) {
      return rejectInput(error);
    }
  })();
  const row = platform.payments.find((item) => item.id === parsed.paymentId);
  if (!row || (row.kind ?? "VERIFICATION") !== "TRAINING") throw new ClientError("找不到教育訓練付款", { status: 404, code: "NOT_FOUND" });
  if (row.status !== "PAID_PENDING") throw new ClientError("這筆不是未核付款", { status: 400, code: "VALIDATION_ERROR" });
  const now = new Date().toISOString();
  const note = parsed.note?.trim();
  row.status = "PAID";
  row.accountingConfirmedAt = now;
  row.paidAt = row.paidAt ?? now;
  if (note) row.note = note.slice(0, 200);
  data.auditLogs.unshift({ id: crypto.randomUUID(), actorId: actor.id, action: "TRAINING_RECONCILIATION_CONFIRM", entityType: "PaymentRecord", entityId: row.id, requestId: crypto.randomUUID(), safeChanges: { planName: row.planName, amount: row.amount, note: note || undefined }, createdAt: now });
  return presentPayment(row);
}

export function markPaidPending(_platform: PlatformState, actor: Actor, _paymentId: string): PaymentItem {
  if (actor.role !== UserRole.APPLICANT || !actor.organizationId) throw new ClientError("只有業者可以付款", { status: 403, code: "FORBIDDEN" });
  throw new ClientError("請依匯款單繳費後上傳繳費單據", { status: 400, code: "VALIDATION_ERROR" });
}
