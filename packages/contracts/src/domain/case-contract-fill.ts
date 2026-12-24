import { baseVerificationCategoryCode } from "./application-category-cards";
import {
  contractCheckboxGroupsForCategory,
  contractChecksForCategory,
  contractChecksFromRecord,
  mealChecksFromLabels,
} from "./contract-fields";
import { contractTemplateCodeForCategory } from "./contract-seed";
import { mergeProductNamesIntoFill, type ProductNameFill } from "./product-contract-names";

export type CaseContractSnapshot = {
  categoryCode?: string | null;
  organizationName?: string | null;
  taxId?: string | null;
  contactName?: string | null;
  address?: string | null;
  venueName?: string | null;
  verificationChecks?: Record<string, unknown> | null;
  meals?: string[] | null;
  productItems?: Array<{ zh?: string | null; en?: string | null }> | null;
};

export type CaseContractOrganization = {
  organizationName: string;
  taxId?: string | null;
  address?: string | null;
  contactName?: string | null;
};

export type CaseContractFill = {
  siteName: string;
  feeAmount: string;
  partyBName: string;
  partyBAddress: string;
  partyBOwner: string;
  partyBTaxId: string;
  issuedOn: "";
  startsOn: "";
  expiresOn: "";
} & Record<string, string | boolean>;

/** 先取本案類別，再只保留該類別勾選，避免跨類別項目寫進合約。 */
export function caseContractCategoryCode(input: {
  snapshotCategoryCode?: string | null;
  applicationCategoryCode?: string | null;
  planCategoryCode?: string | null;
}): string | null {
  for (const value of [input.snapshotCategoryCode, input.applicationCategoryCode, input.planCategoryCode]) {
    const code = String(baseVerificationCategoryCode(value?.trim() ?? "") || "").trim();
    if (code) return code;
  }
  return null;
}

export function caseContractTemplateCode(categoryCode: string | null | undefined): string {
  return contractTemplateCodeForCategory(caseContractCategoryCode({ snapshotCategoryCode: categoryCode }));
}

export function caseContractCheckboxGroups(categoryCode: string | null | undefined) {
  const code = caseContractCategoryCode({ snapshotCategoryCode: categoryCode });
  return code ? contractCheckboxGroupsForCategory(code) : [];
}

/** 從本案付款快照帶入名稱、地址、類別項目、產品、費用。不使用示範 HTML 資料。 */
export function caseContractFillFromPayment(input: {
  amount: number | string;
  snapshot?: CaseContractSnapshot | null;
  organization: CaseContractOrganization;
  planCategoryCode?: string | null;
}): CaseContractFill {
  const snap = input.snapshot ?? null;
  const categoryCode = caseContractCategoryCode({
    snapshotCategoryCode: snap?.categoryCode,
    planCategoryCode: input.planCategoryCode,
  });
  const rawChecks = {
    ...contractChecksFromRecord(snap?.verificationChecks ?? null),
    ...mealChecksFromLabels(snap?.meals),
  };
  const checks = categoryCode ? contractChecksForCategory(rawChecks, categoryCode) : {};
  const orgName = (snap?.organizationName || input.organization.organizationName || "").trim();
  const venue = (snap?.venueName || "").trim();
  const siteName = venue || orgName;
  const fill: CaseContractFill = {
    siteName,
    feeAmount: String(input.amount ?? ""),
    partyBName: orgName,
    partyBAddress: (snap?.address || input.organization.address || "").trim(),
    partyBOwner: (snap?.contactName || input.organization.contactName || "").trim(),
    partyBTaxId: (snap?.taxId || input.organization.taxId || "").trim(),
    issuedOn: "",
    startsOn: "",
    expiresOn: "",
    ...checks,
  };
  if (categoryCode === "CAT_02") {
    return mergeProductNamesIntoFill(fill as CaseContractFill & ProductNameFill, snap?.productItems) as CaseContractFill;
  }
  return fill;
}
