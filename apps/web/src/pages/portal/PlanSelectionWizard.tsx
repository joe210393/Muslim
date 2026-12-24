import {
  OrganizationDocumentKind,
  PLAN_WIZARD_CATEGORY_CARDS,
  PLAN_WIZARD_COMPANY_SCALES,
  PLAN_WIZARD_IDENTITY_OPTIONS,
  PLAN_WIZARD_PRODUCT_COUNTS,
  computeRenewalDiff,
  customPlanWizardCard,
  editableFieldsToWizardView,
  emptyCategoryStaffProfile,
  identitySkipsPayment,
  isPlanWizardPresetCardId,
  normalizeCategoryStaffMap,
  orgFieldChanged,
  planWizardCardById,
  planWizardCardNeedsKitchenStaff,
  planWizardCardNeedsLodgingStaff,
  planWizardIdentityLabel,
  planWizardSummaryLabel,
  restoreWizardDetailsFromSnapshot,
  selectPlanWizardSchema,
  staffFingerprint,
  validateCategoryStaffForCode,
  type CategoryStaffProfile,
  type OrganizationDocument,
  type PlanWizardCardId,
  type PlanWizardCategoryItem,
  type PlanWizardIdentityKind,
  type RenewalCaseItem,
  type SelectPlanWizardInput,
  type ServicePlanItem,
  type VerificationCategoryCode,
  examRosterRoleLabel,
  extraInviteQuota,
  requiredExamRolesForCard,
  isMeaningfulContractName,
  plannedExpiresOnFromFill,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { safeReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { CategoryStaffFields } from "../../components/CategoryStaffFields";
import { formatTaipei, organizationMemberNo } from "../../lib/format";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";
import "../../styles/plan-wizard.css";

type WizardCardView = {
  id: string;
  name: string;
  description: string;
  categoryCode: VerificationCategoryCode;
  fields: Array<{ k: string; t: "text" | "multi" | "radio" | "products"; l: string; ph?: string; h?: string; o?: readonly string[] }>;
  requiresKitchenStaff: boolean;
  requiresLodgingStaff: boolean;
  hasProducts: boolean;
};

function buildWizardCards(plans: ServicePlanItem[], categories: PlanWizardCategoryItem[]): WizardCardView[] {
  const activeCats = categories.filter((item) => item.isActive);
  if (activeCats.length) {
    return activeCats
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-Hant"))
      .map((cat) => {
        const viewFields = editableFieldsToWizardView(cat.fields);
        return {
          id: cat.slug,
          name: cat.name,
          description: cat.description,
          categoryCode: cat.categoryCode,
          fields: viewFields.filter((field) => field.t !== "products") as WizardCardView["fields"],
          requiresKitchenStaff: cat.requireKitchenStaff || planWizardCardNeedsKitchenStaff(cat.slug),
          requiresLodgingStaff: cat.requireLodgingStaff || planWizardCardNeedsLodgingStaff(cat.slug) || cat.categoryCode === "CAT_03",
          hasProducts: cat.fields.some((field) => field.type === "products"),
        };
      });
  }
  // 後備：尚無類別資料時用示意九卡
  const active = plans.filter((item) => item.isActive && (item.kind ?? "VERIFICATION") === "VERIFICATION" && item.wizardCardId);
  const byCard = new Map<string, ServicePlanItem[]>();
  for (const plan of active) {
    const key = plan.wizardCardId!;
    const list = byCard.get(key) ?? [];
    list.push(plan);
    byCard.set(key, list);
  }
  return PLAN_WIZARD_CATEGORY_CARDS.map((card) => {
    const linked = byCard.get(card.id)?.[0];
    return {
      id: card.id,
      name: card.name,
      description: linked?.description?.trim() || card.description,
      categoryCode: card.categoryCode,
      fields: card.fields.map((field) => (
        field.t === "text"
          ? { k: field.k, t: field.t, l: field.l, ph: field.ph, h: field.h }
          : { k: field.k, t: field.t, l: field.l, o: [...field.o] }
      )),
      requiresKitchenStaff: planWizardCardNeedsKitchenStaff(card.id),
      requiresLodgingStaff: planWizardCardNeedsLodgingStaff(card.id) || ("requiresLodgingStaff" in card && Boolean(card.requiresLodgingStaff)),
      hasProducts: card.id === "prod",
    };
  });
}

const STEP_LABELS_NEW = ["選擇方案", "填寫單位資料", "填寫人員資料", "送出案件:等待報價"] as const;
const STEP_LABELS_RENEW = ["續約確認", "選擇方案", "單位資料", "人員資料", "送出案件:等待報價"] as const;

type DetailsState = {
  venue: string;
  meals: string[];
  size: string;
  bf: string;
  food: string;
  products: Array<{ zh: string; en: string }>;
  extras: Record<string, string | string[]>;
};

const KNOWN_DETAIL_KEYS = new Set(["venue", "meals", "size", "bf", "food", "products"]);

const emptyDetails = (): DetailsState => ({
  venue: "",
  meals: [],
  size: "",
  bf: "",
  food: "",
  products: [{ zh: "", en: "" }],
  extras: {},
});

function readDetailValue(details: DetailsState, key: string): string | string[] {
  if (key === "venue") return details.venue;
  if (key === "meals") return details.meals;
  if (key === "size") return details.size;
  if (key === "bf") return details.bf;
  if (key === "food") return details.food;
  return details.extras[key] ?? "";
}

function writeDetailValue(details: DetailsState, key: string, value: string | string[]): DetailsState {
  if (key === "venue" || key === "size" || key === "bf" || key === "food") {
    return { ...details, [key]: typeof value === "string" ? value : "" };
  }
  if (key === "meals") {
    return { ...details, meals: Array.isArray(value) ? value : [] };
  }
  return { ...details, extras: { ...details.extras, [key]: value } };
}

function docKind(docs: OrganizationDocument[] | undefined, kind: OrganizationDocumentKind) {
  return (docs ?? []).some((item) => item.kind === kind);
}

export function PlanSelectionWizard() {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const renewalCaseId = searchParams.get("renewalCaseId");
  const voidPaymentId = searchParams.get("voidPaymentId");
  const cancelTo = safeReturnTo(searchParams.get("returnTo"), voidPaymentId ? "/portal/work/void" : "/portal");
  const renewMode = Boolean(renewalCaseId);
  const org = useQuery({ queryKey: ["organization", session.user?.id], queryFn: () => services.organization(), refetchOnMount: "always" });
  const docs = useQuery({ queryKey: ["organization-documents", session.user?.id], queryFn: () => services.organizationDocuments(), refetchOnMount: "always" });
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const renewalQuery = useQuery({
    queryKey: ["renewals", renewalCaseId, session.user?.id],
    queryFn: () => services.renewalCase(renewalCaseId!),
    enabled: Boolean(renewalCaseId),
    refetchOnMount: "always",
  });
  const originalContractQuery = useQuery({
    queryKey: ["contract", renewalQuery.data?.contractId],
    queryFn: () => services.contract(renewalQuery.data!.contractId!),
    enabled: Boolean(renewalQuery.data?.contractId),
  });
  const wizardCards = useMemo(
    () => buildWizardCards(payments.data?.plans ?? [], payments.data?.wizardCategories ?? []),
    [payments.data?.plans, payments.data?.wizardCategories],
  );

  const [step, setStep] = useState(1);
  const [cardId, setCardId] = useState<string | null>(null);
  const [details, setDetails] = useState<DetailsState>(emptyDetails);
  const [identityKind, setIdentityKind] = useState<PlanWizardIdentityKind | null>(null);
  const clientRequestIdRef = useRef(crypto.randomUUID());
  const [identityExtras, setIdentityExtras] = useState({
    groupName: "",
    groupTaxId: "",
    priorCertificateNo: "",
    priorCertificateExpiresOn: "",
  });
  const [orgForm, setOrgForm] = useState({
    organizationName: "",
    organizationNameEn: "",
    address: "",
    addressEn: "",
    contactPhone: "",
    taxId: "",
    contactName: "",
    businessRegistrationName: "",
    businessRegistrationAddress: "",
  });
  const [staff, setStaff] = useState<CategoryStaffProfile>(emptyCategoryStaffProfile());
  const [orgConfirmed, setOrgConfirmed] = useState(false);
  const [staffConfirmed, setStaffConfirmed] = useState(false);
  const [renewPrefillDone, setRenewPrefillDone] = useState(false);
  const [voidPrefillDone, setVoidPrefillDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ caseNo: string; summary: string; identity: string; at: string; projectFree: boolean } | null>(null);

  useEffect(() => {
    if (!org.data || renewMode) return;
    setOrgForm({
      organizationName: org.data.organizationName ?? "",
      organizationNameEn: org.data.organizationNameEn ?? "",
      address: org.data.address ?? "",
      addressEn: org.data.addressEn ?? "",
      contactPhone: org.data.contactPhone ?? "",
      taxId: org.data.taxId ?? "",
      contactName: org.data.contactName ?? "",
      businessRegistrationName: org.data.businessRegistrationName ?? "",
      businessRegistrationAddress: org.data.businessRegistrationAddress ?? "",
    });
  }, [org.data?.id, org.data?.updatedAt, renewMode]);

  useEffect(() => {
    if (!renewMode || !renewalQuery.data || renewPrefillDone) return;
    const item = renewalQuery.data;
    if (item.surveyStatus !== "SUBMITTED") {
      navigate(`/portal/renewals?case=${item.id}&step=survey`, { replace: true });
      return;
    }
    if (item.contractId && (originalContractQuery.isLoading || originalContractQuery.isFetching)) return;
    const originalExpiresOn = plannedExpiresOnFromFill(originalContractQuery.data?.fill) || "";
    const prior = item.priorDetails;
    if (prior.wizardCardId) setCardId(prior.wizardCardId);
    setDetails({
      venue: prior.venue || "",
      meals: prior.meals || [],
      size: prior.size || "",
      bf: prior.bf || "",
      food: prior.food || "",
      products: prior.products?.length ? prior.products : [{ zh: "", en: "" }],
      extras: (prior.extras as DetailsState["extras"]) || {},
    });
    setIdentityKind("renew");
    setIdentityExtras({
      groupName: "",
      groupTaxId: "",
      priorCertificateNo: "",
      priorCertificateExpiresOn: originalExpiresOn,
    });
    setOrgForm({
      organizationName: prior.organizationName || org.data?.organizationName || "",
      organizationNameEn: prior.organizationNameEn || org.data?.organizationNameEn || "",
      address: prior.address || org.data?.address || "",
      addressEn: prior.addressEn || org.data?.addressEn || "",
      contactPhone: prior.contactPhone || org.data?.contactPhone || "",
      taxId: prior.taxId || org.data?.taxId || "",
      contactName: prior.contactName || org.data?.contactName || "",
      businessRegistrationName: prior.businessRegistrationName || org.data?.businessRegistrationName || "",
      businessRegistrationAddress: prior.businessRegistrationAddress || org.data?.businessRegistrationAddress || "",
    });
    const fromMap = org.data?.categoryStaff
      ? normalizeCategoryStaffMap(org.data.categoryStaff)
      : {};
    const card = prior.wizardCardId ? wizardCards.find((row) => row.id === prior.wizardCardId) : null;
    const priorStaff = prior.staff && typeof prior.staff === "object"
      ? { ...emptyCategoryStaffProfile(), ...(prior.staff as CategoryStaffProfile) }
      : null;
    const orgStaff = card ? fromMap[card.categoryCode] : undefined;
    const priorHasContent = Boolean(
      priorStaff && Object.values(priorStaff).some((value) => typeof value === "string" && value.trim().length > 0),
    );
    const chosen = priorHasContent ? priorStaff! : orgStaff ? { ...emptyCategoryStaffProfile(), ...orgStaff } : emptyCategoryStaffProfile();
    setStaff({
      ...chosen,
      companyScale: String(chosen.companyScale || prior.companyScale || orgStaff?.companyScale || ""),
    });
    setRenewPrefillDone(true);
  }, [renewMode, renewalQuery.data, renewPrefillDone, org.data, wizardCards, navigate, originalContractQuery.data, originalContractQuery.isLoading, originalContractQuery.isFetching]);

  useEffect(() => {
    if (!voidPaymentId || renewMode || voidPrefillDone || !payments.data) return;
    const payment = payments.data.payments.find((item) => item.id === voidPaymentId && item.status === "VOID");
    if (!payment) {
      setVoidPrefillDone(true);
      return;
    }
    const snap = payment.applicantSnapshot;
    const nextCardId = snap?.wizardCardId || null;
    if (nextCardId) setCardId(nextCardId);
    if (snap) {
      const restored = restoreWizardDetailsFromSnapshot(snap);
      setDetails({
        venue: restored.venue,
        meals: restored.meals,
        size: restored.size,
        bf: restored.bf,
        food: restored.food,
        products: restored.products.length ? restored.products : [{ zh: "", en: "" }],
        extras: restored.extras,
      });
      if (snap.identityKind === "normal" || snap.identityKind === "group" || snap.identityKind === "renew") {
        setIdentityKind(snap.identityKind);
      }
      const extras = snap.identityExtras ?? {};
      setIdentityExtras({
        groupName: typeof extras.groupName === "string" ? extras.groupName : "",
        groupTaxId: typeof extras.groupTaxId === "string" ? extras.groupTaxId : "",
        priorCertificateNo: typeof extras.priorCertificateNo === "string" ? extras.priorCertificateNo : "",
        priorCertificateExpiresOn: typeof extras.priorCertificateExpiresOn === "string" ? extras.priorCertificateExpiresOn : "",
      });
    }
    setVoidPrefillDone(true);
  }, [voidPaymentId, renewMode, voidPrefillDone, payments.data]);

  const card = cardId ? (wizardCards.find((item) => item.id === cardId) ?? null) : null;
  const renewalCase: RenewalCaseItem | undefined = renewalQuery.data;
  const summary = useMemo(() => {
    const parts: string[] = [];
    if (cardId) {
      const preset = planWizardCardById(cardId);
      parts.push(preset ? planWizardSummaryLabel(cardId, details) : (card?.name ?? cardId));
    }
    if (identityKind) parts.push(planWizardIdentityLabel(identityKind));
    return parts;
  }, [cardId, card, details, identityKind]);

  const renewalDiff = useMemo(() => {
    if (!renewMode || !renewalCase) return [];
    return computeRenewalDiff({
      priorCardId: renewalCase.priorDetails.wizardCardId || "",
      priorDetails: renewalCase.priorDetails,
      priorCardName: renewalCase.priorDetails.planSummaryLabel || renewalCase.priorDetails.wizardCardId,
      nextCardId: cardId || "",
      nextDetails: { ...details, products: card?.hasProducts ? details.products : [], extras: details.extras },
      nextCardName: card?.name,
    });
  }, [renewMode, renewalCase, cardId, details, card?.name, card?.hasProducts]);

  const staffChanged = useMemo(() => {
    if (!renewMode || !renewalCase) return false;
    return staffFingerprint(staff as unknown as Record<string, unknown>)
      !== staffFingerprint((renewalCase.priorDetails.staff as Record<string, unknown>) || null);
  }, [renewMode, renewalCase, staff]);

  const stepLabels = renewMode ? STEP_LABELS_RENEW : STEP_LABELS_NEW;

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  }

  function go(next: number) {
    setError("");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function staffProfileHasContent(profile: CategoryStaffProfile) {
    return Object.values(profile).some((value) => typeof value === "string" && value.trim().length > 0);
  }

  function savedStaffForCategory(categoryCode: VerificationCategoryCode): CategoryStaffProfile | null {
    const fromOrg = normalizeCategoryStaffMap(org.data?.categoryStaff ?? {})[categoryCode];
    const priorRaw = renewMode && renewalCase?.priorDetails?.staff && typeof renewalCase.priorDetails.staff === "object"
      ? (renewalCase.priorDetails.staff as CategoryStaffProfile)
      : null;
    const priorCard = renewMode && renewalCase?.priorDetails?.wizardCardId
      ? wizardCards.find((row) => row.id === renewalCase.priorDetails.wizardCardId)
      : null;
    const priorMatches = Boolean(priorRaw && priorCard?.categoryCode === categoryCode);
    const source = priorMatches ? { ...(fromOrg ?? {}), ...priorRaw } : fromOrg;
    if (!source) return null;
    const merged = { ...emptyCategoryStaffProfile(), ...source };
    return staffProfileHasContent(merged) ? merged : null;
  }

  function applySavedStaff(categoryCode: VerificationCategoryCode, options?: { announce?: boolean; onlyIfEmpty?: boolean }) {
    if (options?.onlyIfEmpty && staffProfileHasContent(staff)) return false;
    const saved = savedStaffForCategory(categoryCode);
    if (!saved) {
      if (options?.announce) showToast("尚無既有人員資料，請手動填寫");
      return false;
    }
    setStaff(saved);
    if (options?.announce) showToast("已帶入既有人員資料");
    return true;
  }

  function selectCard(id: string) {
    if (cardId && cardId !== id) showToast("已切換類別,不適用的欄位已清除");
    const venue = details.venue;
    const nextCard = wizardCards.find((item) => item.id === id);
    setCardId(id);
    setDetails({
      ...emptyDetails(),
      venue,
      products: nextCard?.hasProducts ? [{ zh: "", en: "" }] : [],
    });
    if (nextCard) {
      const saved = savedStaffForCategory(nextCard.categoryCode);
      setStaff(saved ?? emptyCategoryStaffProfile());
    } else {
      setStaff(emptyCategoryStaffProfile());
    }
  }

  function step1Valid() {
    if (!cardId || !identityKind || !card) return false;
    if (card.hasProducts) {
      if (!details.products.length || details.products.some((item) => !isMeaningfulContractName(item.zh) || !isMeaningfulContractName(item.en))) return false;
    }
    for (const field of card.fields) {
      const raw = readDetailValue(details, field.k);
      if (field.t === "text" && !(typeof raw === "string" && isMeaningfulContractName(raw))) return false;
      if (field.t === "multi" && (!Array.isArray(raw) || raw.length === 0)) return false;
      if (field.t === "radio" && !(typeof raw === "string" && raw.trim())) return false;
    }
    if (identityKind === "group" && (!identityExtras.groupName.trim() || !identityExtras.groupTaxId.trim())) return false;
    if (identityKind === "renew" && !identityExtras.priorCertificateExpiresOn.trim()) return false;
    if (identityKind === "renew" && !renewMode && !identityExtras.priorCertificateNo.trim()) return false;
    return true;
  }

  function step2Missing(): string[] {
    const missing: string[] = [];
    if (!orgForm.organizationName.trim() || !orgForm.organizationNameEn.trim()) missing.push("單位中英文名稱");
    if (!orgForm.address.trim() || !orgForm.addressEn.trim()) missing.push("單位中英文地址");
    if (!/^[0-9+\-()\s]{8,30}$/.test(orgForm.contactPhone.trim())) missing.push("單位電話（8–30 碼）");
    if (orgForm.taxId && !/^\d{8}$/.test(orgForm.taxId.trim())) missing.push("統一編號須為 8 碼數字（無則留空）");
    if (!orgForm.contactName.trim()) missing.push("負責人姓名");
    if (!docKind(docs.data, OrganizationDocumentKind.BUSINESS_REGISTRATION)) missing.push("公司／商業設立登記影本");
    if (!docKind(docs.data, OrganizationDocumentKind.INDUSTRY_LICENSE)) missing.push("營業登記證／行業許可執照影本");
    return missing;
  }

  function step2Valid() {
    if (step2Missing().length > 0) return false;
    if (renewMode && !orgConfirmed) return false;
    return true;
  }

  function staffExtras() {
    if (!card) return undefined;
    return {
      requireKitchen: card.requiresKitchenStaff,
      requireLodging: card.requiresLodgingStaff,
    };
  }

  function step3Issues() {
    if (!card) return [];
    return validateCategoryStaffForCode(card.categoryCode, staff, { ...staffExtras(), kitchen: card.id === "kitchen" });
  }

  function step3Valid() {
    if (!card) return false;
    const issues = step3Issues();
    // 重複信箱要能按送出，才看得到衝突角色；缺欄仍停用。
    if (issues.some((item) => !item.message.startsWith("此信箱已用於"))) return false;
    if (renewMode && !staffConfirmed) return false;
    return true;
  }

  async function uploadDoc(kind: OrganizationDocumentKind, label: string, file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      await services.uploadOrganizationDocument(label, file, kind);
      await client.invalidateQueries({ queryKey: ["organization-documents"] });
      showToast(`已上傳：${file.name}`);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "上傳失敗");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!cardId || !identityKind || !card) return;
    const payload: SelectPlanWizardInput = {
      cardId,
      details: {
        venue: details.venue,
        meals: details.meals,
        size: details.size,
        bf: details.bf,
        food: details.food,
        products: card.hasProducts ? details.products : [],
        extras: details.extras,
      },
      identity: {
        kind: identityKind,
        groupName: identityExtras.groupName,
        groupTaxId: identityExtras.groupTaxId,
        priorCertificateNo: identityExtras.priorCertificateNo,
        priorCertificateExpiresOn: identityExtras.priorCertificateExpiresOn,
      },
      organization: {
        ...orgForm,
        taxId: orgForm.taxId.trim(),
      },
      staff,
      clientRequestId: clientRequestIdRef.current,
      hasBusinessRegistrationDoc: Boolean(docKind(docs.data, OrganizationDocumentKind.BUSINESS_REGISTRATION)),
      hasIndustryLicenseDoc: Boolean(docKind(docs.data, OrganizationDocumentKind.INDUSTRY_LICENSE)),
      renewalCaseId: renewMode && renewalCaseId ? renewalCaseId : undefined,
      orgConfirmed: renewMode ? orgConfirmed : undefined,
      staffConfirmed: renewMode ? staffConfirmed : undefined,
      renewalDiffSummary: renewMode ? renewalDiff.map((line) => `${line.label}:${line.detail}`) : undefined,
    };
    const parsed = selectPlanWizardSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues.map((item) => item.message).join("、"));
      showToast("請完成標示 * 的必填欄位");
      return;
    }
    const staffIssues = validateCategoryStaffForCode(card.categoryCode, staff, { ...staffExtras(), kitchen: card.id === "kitchen" });
    if (staffIssues.length) {
      setError(staffIssues.map((item) => item.message).join("、"));
      showToast(staffIssues[0]!.message);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await services.selectPlanWizard(parsed.data);
      await client.invalidateQueries({ queryKey: ["my-payments"] });
      await client.invalidateQueries({ queryKey: ["organization"] });
      await client.invalidateQueries({ queryKey: ["renewals"] });
      await invalidateWorkspaceDesk(client);
      setResult({
        caseNo: saved.caseNo?.trim() || "—",
        summary: saved.applicantSnapshot?.planSummaryLabel ?? planWizardSummaryLabel(cardId, details),
        identity: saved.applicantSnapshot?.identityLabel ?? planWizardIdentityLabel(identityKind),
        at: formatTaipei(saved.createdAt),
        projectFree: identitySkipsPayment(identityKind) || saved.status === "PAID",
      });
      go(4);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "送出失敗");
      showToast(reason instanceof ClientError ? reason.message : "送出失敗");
    } finally {
      setBusy(false);
    }
  }

  function onNext() {
    if (step === 1) {
      if (!step1Valid()) {
        setError("請完成驗證類別、細項與身分別");
        showToast("請完成標示 * 的必填欄位");
        return;
      }
      if (card) applySavedStaff(card.categoryCode, { onlyIfEmpty: true });
      go(2);
      return;
    }
    if (step === 2) {
      const missing = step2Missing();
      if (missing.length) {
        setError(`尚缺：${missing.join("、")}`);
        showToast(`尚缺：${missing.join("、")}`);
        return;
      }
      if (card) applySavedStaff(card.categoryCode, { onlyIfEmpty: true });
      go(3);
      return;
    }
    if (step === 3) {
      if (renewMode && renewalCase?.needsStaffConfirm) {
        setError("證書效期已調整，請等待承辦確認後再建立續約付款單");
        showToast("證書效期已調整，請等待承辦確認後再建立續約付款單");
        return;
      }
      if (!step3Valid()) {
        const issues = card ? validateCategoryStaffForCode(card.categoryCode, staff, { ...staffExtras(), kitchen: card.id === "kitchen" }) : [];
        setError(issues.map((item) => item.message).join("、") || "請完成人員資料");
        showToast("請完成標示 * 的必填欄位");
        return;
      }
      void submit();
    }
  }

  const nextDisabled =
    busy ||
    (renewMode && Boolean(renewalCase?.needsStaffConfirm) && step === 3) ||
    (step === 1 && !step1Valid()) ||
    (step === 2 && !step2Valid()) ||
    (step === 3 && !step3Valid());

  return (
    <div className="pw">
      <div className="pw-wrap">
        <div className="pw-steps" aria-label="選方案步驟">
          {stepLabels.map((label, index) => {
            // 續約步驟條第 0 項「續約確認」已在旅程頁完成；本頁從選擇方案起算
            const wizardStep = renewMode ? index : index + 1;
            const done = (renewMode && index === 0) || wizardStep < step || step === 4;
            const cur = !renewMode || index > 0 ? wizardStep === step : false;
            return (
              <span key={label} className={done || cur ? "on" : undefined}>
                <b>{done && !cur ? "✓" : renewMode ? index + 1 : wizardStep}</b>
                {label}
                {index < stepLabels.length - 1 ? <span aria-hidden> — </span> : null}
              </span>
            );
          })}
        </div>

        {renewMode && renewalCase?.needsStaffConfirm && step < 4 ? (
          <p className="pw-note">證書效期已調整，這筆續約已開始，請等待承辦確認後再繼續。</p>
        ) : null}
        {renewMode && renewalCase?.needsManualConfirm && step < 4 ? (
          <p className="pw-note">找不到這張證書對應的上期付款方案，請聯絡承辦確認，系統不會自動帶入其他案件。</p>
        ) : null}

        {step === 1 ? (
          <section>
            {renewMode && renewalCase ? (
              <div className="pw-banner">
                續約案件：已帶入上期方案「{renewalCase.planSummaryLabel || renewalCase.priorDetails.wizardCardId || "—"}」。確認無誤可直接下一步，需要調整可直接修改。
              </div>
            ) : null}
            <h2 className="pw-h2">選擇驗證類別</h2>
            <div className="pw-grid">
              {wizardCards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`pw-cat${cardId === item.id ? " is-on" : ""}`}
                  aria-pressed={cardId === item.id}
                  onClick={() => selectCard(item.id)}
                >
                  <i>{cardId === item.id ? "✓" : ""}</i>
                  <strong>{item.name}</strong>
                  <span>{item.description}</span>
                </button>
              ))}
            </div>

            {card ? (
              <div className="pw-panel">
                {card.hasProducts ? (
                  <>
                    <h3>填寫 Halal 產品驗證項目明細(共 {details.products.length} 項)</h3>
                    <div className="pw-row">
                      <div className="pw-lb pw-req">產品項數</div>
                      <div className="pw-opts">
                        {PLAN_WIZARD_PRODUCT_COUNTS.map((label, index) => {
                          const n = index + 1;
                          return (
                            <label key={label}>
                              <input
                                type="radio"
                                name="pw-cnt"
                                checked={details.products.length === n}
                                onChange={() => {
                                  const next = [...details.products];
                                  while (next.length < n) next.push({ zh: "", en: "" });
                                  setDetails({ ...details, products: next.slice(0, n) });
                                }}
                              />
                              <span>{label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="pw-items">
                      {details.products.map((item, index) => (
                        <div className="pw-item" key={`prod-${index}`}>
                          <small>{String(index + 1).padStart(2, "0")}</small>
                          <input
                            className="pw-input"
                            value={item.zh}
                            placeholder="請輸入中文產品名"
                            onChange={(event) => {
                              const products = details.products.map((row, i) => (i === index ? { ...row, zh: event.target.value } : row));
                              setDetails({ ...details, products });
                            }}
                          />
                          <input
                            className="pw-input"
                            value={item.en}
                            placeholder="Please enter English name"
                            onChange={(event) => {
                              const products = details.products.map((row, i) => (i === index ? { ...row, en: event.target.value } : row));
                              setDetails({ ...details, products });
                            }}
                          />
                          <button
                            type="button"
                            className="pw-ghost"
                            aria-label={`刪除第${index + 1}項`}
                            disabled={details.products.length <= 1}
                            onClick={() => setDetails({ ...details, products: details.products.filter((_, i) => i !== index) })}
                          >
                            刪
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="pw-add"
                      disabled={details.products.length >= 7}
                      onClick={() => setDetails({ ...details, products: [...details.products, { zh: "", en: "" }] })}
                    >
                      + 新增品項
                    </button>
                    <p className="pw-hint">目前共 {details.products.length} 項產品,資料將自動代入合約的驗證項目表。</p>
                  </>
                ) : (
                  <>
                    <h3>填寫「{card.name}」資料</h3>
                    {card.fields.map((field) => {
                      if (field.t === "text") {
                        const value = String(readDetailValue(details, field.k) || "");
                        return (
                          <div className="pw-row" key={field.k}>
                            <label className="pw-req" htmlFor={`pw-${field.k}`}>{field.l}</label>
                            <input
                              id={`pw-${field.k}`}
                              className="pw-input"
                              placeholder={field.ph}
                              value={value}
                              onChange={(event) => setDetails(writeDetailValue(details, field.k, event.target.value))}
                            />
                            {field.h ? <p className="pw-hint">{field.h}</p> : null}
                          </div>
                        );
                      }
                      if (field.t === "multi") {
                        const selected = Array.isArray(readDetailValue(details, field.k))
                          ? (readDetailValue(details, field.k) as string[])
                          : [];
                        return (
                          <div className="pw-row" key={field.k}>
                            <div className="pw-lb pw-req">{field.l}(可複選)</div>
                            <div className="pw-opts">
                              {(field.o ?? []).map((option) => {
                                const checked = selected.includes(option);
                                return (
                                  <label key={option}>
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => {
                                        const next = checked
                                          ? selected.filter((item) => item !== option)
                                          : [...selected, option];
                                        setDetails(writeDetailValue(details, field.k, next));
                                      }}
                                    />
                                    <span>{option}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }
                      const value = String(readDetailValue(details, field.k) || "");
                      return (
                        <div className="pw-row" key={field.k}>
                          <div className="pw-lb pw-req">{field.l}</div>
                          <div className="pw-opts">
                            {(field.o ?? []).map((option) => (
                              <label key={option}>
                                <input
                                  type="radio"
                                  name={`pw-${field.k}`}
                                  checked={value === option}
                                  onChange={() => setDetails(writeDetailValue(details, field.k, option))}
                                />
                                <span>{option}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            ) : null}

            <h2 className="pw-h2">選擇申請身分</h2>
            <div className="pw-idgrid">
              {PLAN_WIZARD_IDENTITY_OPTIONS.map((item) => (
                <label key={item.id} className={`pw-idc${identityKind === item.id ? " is-on" : ""}${renewMode && item.id !== "renew" ? " is-disabled" : ""}`}>
                  <input
                    type="radio"
                    name="pw-identity"
                    checked={identityKind === item.id}
                    disabled={renewMode && item.id !== "renew"}
                    onChange={() => setIdentityKind(item.id)}
                  />
                  {item.label}
                  {renewMode && item.id === "renew" ? "（已鎖定）" : ""}
                </label>
              ))}
            </div>
            {identityKind === "group" ? (
              <div className="pw-idextra">
                <div>
                  <label className="pw-req" htmlFor="pw-group-name"><b>團體或專案名稱</b></label>
                  <input id="pw-group-name" className="pw-input" value={identityExtras.groupName} onChange={(event) => setIdentityExtras({ ...identityExtras, groupName: event.target.value })} />
                </div>
                <div>
                  <label className="pw-req" htmlFor="pw-group-tax"><b>統一編號</b></label>
                  <input id="pw-group-tax" className="pw-input" value={identityExtras.groupTaxId} onChange={(event) => setIdentityExtras({ ...identityExtras, groupTaxId: event.target.value })} />
                </div>
                <p className="pw-note">團體專案由專案方付費，系統免繳、送出後可直接進入申請流程。</p>
              </div>
            ) : null}
            {identityKind === "renew" ? (
              <div className="pw-idextra">
                {renewMode ? null : (
                  <div>
                    <label className="pw-req" htmlFor="pw-cert-no"><b>原案件編號</b></label>
                    <input id="pw-cert-no" className="pw-input" value={identityExtras.priorCertificateNo} onChange={(event) => setIdentityExtras({ ...identityExtras, priorCertificateNo: event.target.value })} />
                  </div>
                )}
                <div>
                  <label className="pw-req" htmlFor="pw-cert-exp"><b>原合約到期日</b></label>
                  <input id="pw-cert-exp" type="date" className="pw-input" value={identityExtras.priorCertificateExpiresOn} readOnly={renewMode} onChange={(event) => setIdentityExtras({ ...identityExtras, priorCertificateExpiresOn: event.target.value })} />
                </div>
              </div>
            ) : null}
            {renewMode ? (
              <div className="pw-box" style={{ marginTop: 14 }}>
                <h3>與上期差異</h3>
                {renewalDiff.length ? (
                  <>
                    <ul>{renewalDiff.map((line) => <li key={`${line.label}-${line.detail}`}>{line.label}：{line.detail}</li>)}</ul>
                    <p className="pw-note">有異動：送出後由承辦重新報價。</p>
                  </>
                ) : (
                  <p className="pw-note">✓ 與上期完全相同。送出後由承辦審核，依原價並套用續約折扣產生繳費單。</p>
                )}
              </div>
            ) : null}
          </section>
        ) : null}

        {step === 2 ? (
          <section>
            <h2 className="pw-h2">{renewMode ? "確認單位資料" : "填寫單位資料"}</h2>
            <div className="pw-banner">{cardId ? planWizardSummaryLabel(cardId, details, card?.name) : ""}</div>
            <p>
              <button
                type="button"
                className="pw-ghost"
                onClick={() => {
                  if (!org.data) {
                    showToast("尚無單位資料，請先確認已登入業者帳號");
                    return;
                  }
                  setOrgForm({
                    organizationName: org.data.organizationName || "",
                    organizationNameEn: org.data.organizationNameEn || "",
                    address: org.data.address || "",
                    addressEn: org.data.addressEn || "",
                    contactPhone: org.data.contactPhone || "",
                    taxId: org.data.taxId || "",
                    contactName: org.data.contactName || "",
                    businessRegistrationName: org.data.businessRegistrationName || org.data.organizationName || "",
                    businessRegistrationAddress: org.data.businessRegistrationAddress || org.data.address || "",
                  });
                  const hasBiz = Boolean(docKind(docs.data, OrganizationDocumentKind.BUSINESS_REGISTRATION));
                  const hasLic = Boolean(docKind(docs.data, OrganizationDocumentKind.INDUSTRY_LICENSE));
                  showToast(
                    hasBiz && hasLic
                      ? "已帶入單位資料；兩份證明文件已在帳號內"
                      : "已帶入單位資料；請補上傳缺少的證明文件",
                  );
                }}
              >
                填入單位資料
              </button>
            </p>
            <div className="pw-box">
              <h3>單位資料<small>「*」為必填項目</small></h3>
              <div className="pw-g6">
                <div className="pw-fld pw-s2">
                  <label>會員編號<small>(系統生成)</small></label>
                  <input className="pw-input" readOnly value={organizationMemberNo(org.data?.id)} />
                </div>
                <div className="pw-fld pw-s2">
                  <label className="pw-req" htmlFor="pw-nzh">單位名稱(中文)<small>※證書呈現名稱</small>{renewMode && renewalCase && orgFieldChanged(renewalCase.priorDetails.organizationName, orgForm.organizationName) ? <em> 已修改</em> : null}</label>
                  <input id="pw-nzh" className="pw-input" value={orgForm.organizationName} onChange={(event) => setOrgForm({ ...orgForm, organizationName: event.target.value })} />
                </div>
                <div className="pw-fld pw-s2">
                  <label className="pw-req" htmlFor="pw-nen">單位名稱(英文)<small>※證書呈現名稱</small></label>
                  <input id="pw-nen" className="pw-input" value={orgForm.organizationNameEn} onChange={(event) => setOrgForm({ ...orgForm, organizationNameEn: event.target.value })} />
                </div>
                <div className="pw-fld pw-s3">
                  <label className="pw-req" htmlFor="pw-azh">單位地址(中文)<small>※證書呈現地址</small></label>
                  <input id="pw-azh" className="pw-input" value={orgForm.address} onChange={(event) => setOrgForm({ ...orgForm, address: event.target.value })} />
                </div>
                <div className="pw-fld pw-s3">
                  <label className="pw-req" htmlFor="pw-aen">單位地址(英文)<small>※證書呈現地址</small></label>
                  <input id="pw-aen" className="pw-input" value={orgForm.addressEn} onChange={(event) => setOrgForm({ ...orgForm, addressEn: event.target.value })} />
                </div>
                <div className="pw-fld pw-s2">
                  <label className="pw-req" htmlFor="pw-tel">單位電話<small>※證書呈現電話</small></label>
                  <input id="pw-tel" className="pw-input" value={orgForm.contactPhone} onChange={(event) => setOrgForm({ ...orgForm, contactPhone: event.target.value })} />
                  <p className="pw-hint">8–30 碼,可含數字、空白、+()-</p>
                </div>
                <div className="pw-fld pw-s2">
                  <label htmlFor="pw-tax">單位統一編號<small>(無則免填)</small></label>
                  <input id="pw-tax" className="pw-input" value={orgForm.taxId} onChange={(event) => setOrgForm({ ...orgForm, taxId: event.target.value })} />
                  <p className="pw-hint">8 碼數字</p>
                </div>
                <div className="pw-fld pw-s2">
                  <label className="pw-req" htmlFor="pw-boss">負責人姓名<small>※合約負責人</small></label>
                  <input id="pw-boss" className="pw-input" value={orgForm.contactName} onChange={(event) => setOrgForm({ ...orgForm, contactName: event.target.value })} />
                </div>
                <div className="pw-fld pw-s3">
                  <label htmlFor="pw-rnm">營業登記名稱<small>(同單位名稱則免填)</small></label>
                  <input id="pw-rnm" className="pw-input" placeholder="同單位名稱則免填" value={orgForm.businessRegistrationName} onChange={(event) => setOrgForm({ ...orgForm, businessRegistrationName: event.target.value })} />
                </div>
                <div className="pw-fld pw-s3">
                  <label htmlFor="pw-radr">營業登記地址<small>(同單位地址則免填)</small></label>
                  <input id="pw-radr" className="pw-input" placeholder="同單位地址則免填" value={orgForm.businessRegistrationAddress} onChange={(event) => setOrgForm({ ...orgForm, businessRegistrationAddress: event.target.value })} />
                </div>
              </div>
              <h4>電子證明文件</h4>
              <div className="pw-g6">
                <div className="pw-fld pw-s3">
                  <div className="pw-file">
                    <label className="pw-req">公司／商業設立登記影本</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void uploadDoc(OrganizationDocumentKind.BUSINESS_REGISTRATION, "公司／商業設立登記影本", file);
                      }}
                    />
                    <span className="pw-fn">
                      {docKind(docs.data, OrganizationDocumentKind.BUSINESS_REGISTRATION) ? "已上傳" : "支援 PDF、JPG、PNG,最大 10MB"}
                    </span>
                  </div>
                </div>
                <div className="pw-fld pw-s3">
                  <div className="pw-file">
                    <label className="pw-req">營業登記證／該行業之許可執照影本</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void uploadDoc(OrganizationDocumentKind.INDUSTRY_LICENSE, "營業登記證／許可執照影本", file);
                      }}
                    />
                    <span className="pw-fn">
                      {docKind(docs.data, OrganizationDocumentKind.INDUSTRY_LICENSE) ? "已上傳" : "支援 PDF、JPG、PNG,最大 10MB"}
                    </span>
                  </div>
                </div>
              </div>
              {renewMode ? (
                <label className="pw-idc" style={{ marginTop: 12, fontWeight: 400 }}>
                  <input type="checkbox" checked={orgConfirmed} onChange={(event) => setOrgConfirmed(event.target.checked)} />
                  我已確認單位資料正確
                </label>
              ) : null}
            </div>
          </section>
        ) : null}

        {step === 3 && card ? (
          <section>
            <h2 className="pw-h2">{renewMode ? "確認人員資料" : "填寫方案人員資料"}</h2>
            <div className="pw-banner">{planWizardSummaryLabel(cardId!, details, card.name)}</div>
            {renewMode && staffChanged ? (
              <div className="pw-banner" style={{ background: "#fff7e6", borderColor: "#f0c36d" }}>
                人員資料與上期不同：異動人員需再完成相關訓練後，續約審查才會通過。
              </div>
            ) : null}
            <p>
              <button
                type="button"
                className="pw-ghost"
                onClick={() => {
                  applySavedStaff(card.categoryCode, { announce: true });
                }}
              >
                帶入既有人員資料
              </button>
            </p>
            <div className="pw-box">
              <h3>1. 企業規模</h3>
              <label className="pw-req" htmlFor="pw-size">員工規模</label>
              {" "}
              <select
                id="pw-size"
                className="pw-select"
                value={staff.companyScale}
                onChange={(event) => setStaff({ ...staff, companyScale: event.target.value })}
              >
                <option value="">請選擇</option>
                {PLAN_WIZARD_COMPANY_SCALES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <CategoryStaffFields
              categoryCode={card.categoryCode}
              value={staff}
              onChange={setStaff}
              hideCompanyScale
              requireKitchen={card.requiresKitchenStaff}
              requireLodging={card.requiresLodgingStaff}
              kitchenLabel={card.id === "kitchen" ? "廚房" : "餐廳"}
              wizardLayout
            />
            <div className="pw-box" style={{ marginTop: 16 }}>
              <h3>本案必考人員</h3>
              <ul>
                {requiredExamRolesForCard(card.id, { kitchen: card.requiresKitchenStaff, lodging: card.requiresLodgingStaff }).map((role) => {
                  const label = examRosterRoleLabel(role.roleKey, card.id);
                  return <li key={role.roleKey}>{label}：{(staff[role.nameKey] || "尚未填寫") as string} · {(staff[role.emailKey] || "尚未填寫") as string}</li>;
                })}
              </ul>
              <p className="pw-hint">本案必考 {requiredExamRolesForCard(card.id, { kitchen: card.requiresKitchenStaff, lodging: card.requiresLodgingStaff }).length} 人，尚可加邀 {extraInviteQuota(requiredExamRolesForCard(card.id, { kitchen: card.requiresKitchenStaff, lodging: card.requiresLodgingStaff }).length)} 人，總數上限 5 人。</p>
            </div>
            {renewMode ? (
              <label className="pw-idc" style={{ marginTop: 12, fontWeight: 400 }}>
                <input type="checkbox" checked={staffConfirmed} onChange={(event) => setStaffConfirmed(event.target.checked)} />
                我已確認人員資料正確{staffChanged ? "（已理解異動人員需再受訓）" : ""}
              </label>
            ) : null}
          </section>
        ) : null}

        {step === 4 && result ? (
          <section>
            <h2 className="pw-h2">送出案件</h2>
            <div className="pw-done">
              <div className="pw-ck">✓</div>
              <h2 className="pw-h2" style={{ color: "var(--pw-g)" }}>案件已送出!</h2>
              <p>
                {result.projectFree
                  ? "團體專案已開通，無需上傳繳費。可直接進入申請流程。"
                  : "驗證專員將儘快為您確認報價，敬請於「驗證歷程」檢視案件進度。"}
              </p>
              <div className="pw-recap">
                案件編號:{result.caseNo}
                <br />
                申請方案:{result.summary}
                <br />
                申請身分:{result.identity}
                <br />
                送出時間:{result.at}
              </div>
              <div className="pw-btns">
                <Link className="pw-next" to={result.projectFree ? "/portal/applications/new" : "/portal/cases"}>
                  {result.projectFree ? "前往建立申請" : "前往驗證歷程"}
                </Link>
                <Link className="pw-ghost" to="/portal">回工作總覽</Link>
              </div>
            </div>
          </section>
        ) : null}

        {error ? <p className="pw-err" role="alert">{error}</p> : null}
      </div>

      {step < 4 ? (
        <div className="pw-bar">
          <div className="l">
            <button
              type="button"
              className="pw-ghost"
              disabled={busy}
              onClick={() => {
                if (confirm("確定取消?已填寫的資料將不會保留。")) navigate(cancelTo);
              }}
            >
              取消
            </button>
            <div className="pw-sum">
              {summary.length ? summary.join(" | ") : "尚未選擇"}
            </div>
          </div>
          <div className="r">
            {step > 1 ? (
              <button type="button" className="pw-ghost" disabled={busy} onClick={() => go(step - 1)}>
                上一步
              </button>
            ) : null}
            <button
              type="button"
              className={`pw-next${nextDisabled ? " off" : ""}`}
              disabled={nextDisabled}
              onClick={() => onNext()}
            >
              {busy
                ? "處理中…"
                : step === 1
                  ? "下一步:填寫單位資料"
                  : step === 2
                    ? "下一步:填寫人員資料"
                    : identityKind === "group"
                      ? "送出案件:團體專案免繳開通"
                      : "送出案件:等待報價"}
            </button>
          </div>
        </div>
      ) : null}

      {toast ? <div className="pw-toast" role="status">{toast}</div> : null}
    </div>
  );
}
