import { VERIFICATION_EXCLUSIVE, VERIFICATION_PICK_KEYS } from "../fixtures/categories";
import type { CategoryDefinition, CategoryField } from "./category-definition";
import { parseFormDataTable, tableRowHasContent } from "./category-definition";
import { CONTRACT_CHECK_KEYS, productCountFromChecks } from "./contract-fields";
import { isValidDateOnly } from "./certification";

export type CommonApplicationInput = {
  organizationName: string | null;
  taxId: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  organizationAddress: string | null;
  businessRegistrationName: string | null;
  businessRegistrationAddress: string | null;
  siteName: string | null;
  siteAddress: string | null;
  applicationDescription: string | null;
  declarationAccepted: boolean;
  formData: Record<string, unknown>;
};

export type FieldIssue = { path: string; message: string };

const TAX_ID_DEMO = /^\d{8}$/;
const PHONE_DEMO = /^[0-9+\-()\s]{8,30}$/;
const EMAIL_DEMO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function requiredText(value: string | null, path: string, label: string, issues: FieldIssue[], max = 200) {
  if (!value || value.trim() === "") {
    issues.push({ path, message: `請填寫${label}` });
    return;
  }
  if (value.trim().length > max) issues.push({ path, message: `${label}最長 ${max} 字` });
}

function draftText(value: string | null, path: string, label: string, issues: FieldIssue[], max: number) {
  if (value && value.trim().length > max) issues.push({ path, message: `${label}最長 ${max} 字` });
}

function checkTaxId(value: string | null, issues: FieldIssue[], required: boolean) {
  if (!value || value.trim() === "") {
    if (required) issues.push({ path: "taxId", message: "送件需要統一編號" });
    return;
  }
  if (!TAX_ID_DEMO.test(value.trim())) {
    issues.push({ path: "taxId", message: "統一編號暫定為 8 位數字（海外規則待確認）" });
  }
}

function checkPhone(value: string | null, issues: FieldIssue[], required: boolean) {
  if (!value || value.trim() === "") {
    if (required) issues.push({ path: "contactPhone", message: "請填寫聯絡電話" });
    return;
  }
  if (!PHONE_DEMO.test(value.trim())) issues.push({ path: "contactPhone", message: "電話格式不正確" });
}

function checkEmail(value: string | null, issues: FieldIssue[], required: boolean) {
  if (!value || value.trim() === "") {
    if (required) issues.push({ path: "contactEmail", message: "請填寫聯絡 Email" });
    return;
  }
  if (!EMAIL_DEMO.test(value.trim())) issues.push({ path: "contactEmail", message: "Email 格式不正確" });
}

export function whenMatches(formData: Record<string, unknown>, when: { field: string; equals: string }) {
  const raw = formData[when.field];
  if (typeof raw === "boolean") return when.equals === "true" ? raw : when.equals === "false" ? !raw : false;
  return String(raw ?? "") === when.equals;
}

export function anyWhenMatches(formData: Record<string, unknown>, clauses: { field: string; equals: string }[] | undefined) {
  return (clauses ?? []).some((when) => whenMatches(formData, when));
}

export function fieldIsVisible(field: CategoryField, formData: Record<string, unknown>): boolean {
  if (field.visibleWhenAny?.length) return anyWhenMatches(formData, field.visibleWhenAny);
  return true;
}

export function attachmentIsVisible(requirement: CategoryDefinition["attachmentRequirements"][number], formData: Record<string, unknown>): boolean {
  if (requirement.visibleWhenAny?.length) return anyWhenMatches(formData, requirement.visibleWhenAny);
  return true;
}

function conditionsRequire(formData: Record<string, unknown>, requiredWhen: { field: string; equals: string } | undefined, requiredWhenAny: { field: string; equals: string }[] | undefined, requiredOnSubmit: boolean) {
  if (requiredWhenAny?.length && !anyWhenMatches(formData, requiredWhenAny)) return false;
  if (requiredWhen && !whenMatches(formData, requiredWhen)) return false;
  if (requiredWhenAny?.length || requiredWhen) return true;
  return requiredOnSubmit;
}

export function fieldIsRequired(field: CategoryField, formData: Record<string, unknown>): boolean {
  if (!fieldIsVisible(field, formData)) return false;
  return conditionsRequire(formData, field.requiredWhen, field.requiredWhenAny, field.requiredOnSubmit);
}

export function attachmentIsRequired(requirement: CategoryDefinition["attachmentRequirements"][number], formData: Record<string, unknown>): boolean {
  if (!attachmentIsVisible(requirement, formData)) return false;
  return conditionsRequire(formData, requirement.requiredWhen, requirement.requiredWhenAny, requirement.requiredOnSubmit);
}

function checkFieldValue(field: CategoryField, raw: unknown, issues: FieldIssue[], required: boolean, formData: Record<string, unknown>) {
  const path = `formData.${field.key}`;
  if (field.inputType === "table") {
    const columns = field.columns ?? [];
    const rows = parseFormDataTable(raw).filter((row) => tableRowHasContent(row, columns));
    const maxRows = field.maxRows ?? 50;
    if (raw != null && raw !== "" && !Array.isArray(raw)) {
      issues.push({ path, message: `${field.label}須為表格列` });
      return;
    }
    if (required && fieldIsRequired(field, formData) && rows.length === 0) {
      issues.push({ path, message: `請至少新增一列${field.label}` });
      return;
    }
    if (rows.length > maxRows) {
      issues.push({ path, message: `${field.label}最多 ${maxRows} 列` });
    }
    rows.forEach((row, index) => {
      for (const column of columns) {
        const cell = (row[column.key] ?? "").trim();
        if (column.required && !cell) {
          issues.push({ path, message: `${field.label}第 ${index + 1} 列請填寫${column.label}` });
        }
        if (cell && column.maxLength && cell.length > column.maxLength) {
          issues.push({ path, message: `${field.label}第 ${index + 1} 列${column.label}最長 ${column.maxLength} 字` });
        }
        if (cell && column.inputType === "select" && !column.options?.some((option) => option.value === cell)) {
          issues.push({ path, message: `${field.label}第 ${index + 1} 列${column.label}不是有效選項` });
        }
      }
    });
    return;
  }
  const empty = raw === undefined || raw === null || raw === "";
  if (empty) {
    if (required && fieldIsRequired(field, formData)) issues.push({ path, message: `請填寫${field.label}` });
    return;
  }
  if (field.inputType === "checkbox") {
    if (typeof raw !== "boolean") issues.push({ path, message: `${field.label}必須是勾選值` });
    else if (required && fieldIsRequired(field, formData) && raw !== true) issues.push({ path, message: `請勾選${field.label}` });
    return;
  }
  if (field.inputType === "number") {
    const numeric = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(numeric)) issues.push({ path, message: `${field.label}必須是數字` });
    return;
  }
  if (typeof raw !== "string") {
    issues.push({ path, message: `${field.label}格式不正確` });
    return;
  }
  const value = raw.trim();
  if (field.minLength && value.length < field.minLength) {
    issues.push({ path, message: `${field.label}至少 ${field.minLength} 字` });
  }
  if (field.maxLength && value.length > field.maxLength) {
    issues.push({ path, message: `${field.label}最長 ${field.maxLength} 字` });
  }
  if (field.inputType === "date" && !isValidDateOnly(value)) {
    issues.push({ path, message: `${field.label}需為有效的 YYYY-MM-DD` });
  }
  if (field.inputType === "select" && !field.options?.some((option) => option.value === value)) {
    issues.push({ path, message: `${field.label}不是有效選項` });
  }
  if (fieldLooksLikePhone(field) && !PHONE_DEMO.test(value)) {
    issues.push({ path, message: `${field.label}格式不正確` });
  }
  if (fieldLooksLikeEmail(field) && !EMAIL_DEMO.test(value)) {
    issues.push({ path, message: `${field.label}格式不正確` });
  }
  if (field.key !== "itineraryDetail" && fieldLooksLikeEnglish(field) && !/[A-Za-z]/.test(value)) {
    issues.push({ path, message: `${field.label}須填寫英文` });
  }
}

const CJK_TEXT = /[\u3400-\u9FFF]/;
const LATIN_TEXT = /[A-Za-z]/;

export function storeProductLines(value: unknown): string[] {
  return String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function lineHasChinese(line: string) {
  return CJK_TEXT.test(line);
}

function lineHasEnglish(line: string) {
  return LATIN_TEXT.test(line);
}

function lineIsBilingualRoute(line: string) {
  return lineHasChinese(line) && lineHasEnglish(line);
}

function lineIsChineseOnly(line: string) {
  return lineHasChinese(line) && !lineHasEnglish(line);
}

function lineIsEnglishOnly(line: string) {
  return lineHasEnglish(line) && !lineHasChinese(line);
}

/**
 * 旅行社行程：可辨識「一列一條且中英都寫」，或「同一路線中文列＋英文列」。
 * 不把換行數直接當成路線數。
 */
export function travelItineraryIssues(value: unknown): FieldIssue[] {
  const path = "formData.itineraryDetail";
  const lines = String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const routes: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const next = lines[index + 1];
    if (lineIsBilingualRoute(line)) {
      routes.push(line);
      continue;
    }
    if (next && ((lineIsChineseOnly(line) && lineIsEnglishOnly(next)) || (lineIsEnglishOnly(line) && lineIsChineseOnly(next)))) {
      routes.push(`${line} ${next}`);
      index += 1;
      continue;
    }
    if (lineIsChineseOnly(line) || lineIsEnglishOnly(line)) {
      return [{ path, message: "中英文旅遊行程路線兩條：每一條都要有中文和英文" }];
    }
    return [{ path, message: "中英文旅遊行程路線兩條：目前格式無法辨識為兩條各有中英文的路線" }];
  }
  if (routes.length < 2) {
    return [{ path, message: "中英文旅遊行程路線兩條：請提供兩條各有中英文的路線" }];
  }
  return [];
}

export function storeProductIssues(value: unknown): FieldIssue[] {
  const lines = storeProductLines(value);
  if (lines.length === 0 || lines.length >= 5) return [];
  return [{ path: "formData.productDetail", message: "商店販售之 Halal 商品一覽表：至少填寫 5 項商品，空行不計" }];
}

export function categorySubmitContentIssues(formData: Record<string, unknown>, definition: CategoryDefinition): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (definition.fields.some((field) => field.key === "productDetail") && definition.fields.some((field) => field.key === "productDetail" && field.label.includes("商店"))) {
    issues.push(...storeProductIssues(formData.productDetail));
  }
  if (definition.fields.some((field) => field.key === "itineraryDetail")) {
    issues.push(...travelItineraryIssues(formData.itineraryDetail));
  }
  return issues;
}

function fieldLooksLikePhone(field: CategoryField) {
  return /phone$/i.test(field.key) || field.label.includes("電話");
}

function fieldLooksLikeEmail(field: CategoryField) {
  return /email$/i.test(field.key) || field.label.includes("信箱") || /e-?mail/i.test(field.label);
}

function fieldLooksLikeEnglish(field: CategoryField) {
  return /En$/.test(field.key) || field.label.includes("英文");
}

export function normalizeApplicationFormData(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item === undefined) continue;
    if (item === null || typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      result[key] = item;
      continue;
    }
    if (Array.isArray(item)) {
      const rows: Array<Record<string, string>> = [];
      for (const row of item) {
        if (!row || typeof row !== "object" || Array.isArray(row)) continue;
        const next: Record<string, string> = {};
        for (const cellKey of Object.keys(row as Record<string, unknown>).sort()) {
          const cellValue = (row as Record<string, unknown>)[cellKey];
          next[cellKey] = cellValue == null ? "" : String(cellValue).trim();
        }
        rows.push(next);
      }
      result[key] = rows;
    }
  }
  return result;
}

function canonicalFormValue(value: unknown): unknown {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.map((row) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) return row;
      const next: Record<string, string> = {};
      for (const cellKey of Object.keys(row as Record<string, unknown>).sort()) {
        const cellValue = (row as Record<string, unknown>)[cellKey];
        next[cellKey] = cellValue == null ? "" : String(cellValue).trim();
      }
      return next;
    });
  }
  return value;
}

export function canonicalApplicationContent(input: {
  organizationName?: string | null;
  taxId?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  organizationAddress?: string | null;
  businessRegistrationName?: string | null;
  businessRegistrationAddress?: string | null;
  siteName?: string | null;
  siteAddress?: string | null;
  applicationDescription?: string | null;
  formData?: Record<string, unknown>;
}) {
  const formData = normalizeApplicationFormData(input.formData ?? {});
  const keys = Object.keys(formData).sort();
  const canonicalForm: Record<string, unknown> = {};
  for (const key of keys) {
    canonicalForm[key] = canonicalFormValue(formData[key]);
  }
  const text = (value?: string | null) => (value ?? "").trim();
  return JSON.stringify({
    organizationName: text(input.organizationName),
    taxId: text(input.taxId),
    contactName: text(input.contactName),
    contactPhone: text(input.contactPhone),
    contactEmail: text(input.contactEmail),
    organizationAddress: text(input.organizationAddress),
    businessRegistrationName: text(input.businessRegistrationName),
    businessRegistrationAddress: text(input.businessRegistrationAddress),
    siteName: text(input.siteName),
    siteAddress: text(input.siteAddress),
    applicationDescription: text(input.applicationDescription),
    formData: canonicalForm,
  });
}

export function certificatePrintFieldIssues(formData: Record<string, unknown>): FieldIssue[] {
  const issues: FieldIssue[] = [];
  const nameEn = String(formData.certificateNameEn ?? "").trim();
  const addressEn = String(formData.certificateAddressEn ?? "").trim();
  const phone = String(formData.certificatePhone ?? "").trim();
  if (!nameEn) issues.push({ path: "formData.certificateNameEn", message: "請填寫單位名稱（英文）" });
  else if (!/[A-Za-z]/.test(nameEn)) issues.push({ path: "formData.certificateNameEn", message: "單位名稱（英文）須填寫英文" });
  if (!addressEn) issues.push({ path: "formData.certificateAddressEn", message: "請填寫單位地址（英文）" });
  else if (!/[A-Za-z]/.test(addressEn)) issues.push({ path: "formData.certificateAddressEn", message: "單位地址（英文）須填寫英文" });
  if (!phone) issues.push({ path: "formData.certificatePhone", message: "請填寫單位電話" });
  else if (!PHONE_DEMO.test(phone)) issues.push({ path: "formData.certificatePhone", message: "單位電話格式不正確" });
  return issues;
}

export function validateDraft(input: CommonApplicationInput, definition: CategoryDefinition): FieldIssue[] {
  const issues: FieldIssue[] = [];
  draftText(input.organizationName, "organizationName", "單位名稱（中文）", issues, 200);
  checkTaxId(input.taxId, issues, false);
  draftText(input.contactName, "contactName", "負責人", issues, 100);
  checkPhone(input.contactPhone, issues, false);
  checkEmail(input.contactEmail, issues, false);
  draftText(input.organizationAddress, "organizationAddress", "單位地址（中文）", issues, 300);
  draftText(input.businessRegistrationName, "businessRegistrationName", "營業登記名稱", issues, 200);
  draftText(input.businessRegistrationAddress, "businessRegistrationAddress", "營業登記地址", issues, 300);
  draftText(input.siteName, "siteName", "單位名稱（中文）", issues, 200);
  draftText(input.siteAddress, "siteAddress", "單位地址（中文）", issues, 300);
  draftText(input.applicationDescription, "applicationDescription", "申請說明", issues, 4000);
  // 合約／選方案勾選鍵不在類別 fields，但仍寫在 formData 供申請內容步驟顯示與帶入。
  const known = new Set<string>([...definition.fields.map((field) => field.key), ...CONTRACT_CHECK_KEYS]);
  for (const key of Object.keys(input.formData)) {
    if (!known.has(key)) issues.push({ path: `formData.${key}`, message: "此類別版本沒有這個欄位" });
  }
  for (const field of definition.fields) {
    checkFieldValue(field, input.formData[field.key], issues, false, input.formData);
  }
  return issues;
}

export function validateSubmit(
  input: CommonApplicationInput,
  definition: CategoryDefinition,
  activeAttachmentKeys: string[],
): FieldIssue[] {
  const issues = validateDraft(input, definition);
  requiredText(input.organizationName, "organizationName", "單位名稱（中文）", issues);
  checkTaxId(input.taxId, issues, false);
  requiredText(input.contactName, "contactName", "聯絡人", issues, 100);
  checkPhone(input.contactPhone, issues, true);
  checkEmail(input.contactEmail, issues, true);
  requiredText(input.organizationAddress, "organizationAddress", "單位地址（中文）", issues, 300);
  requiredText(input.businessRegistrationName, "businessRegistrationName", "營業登記名稱", issues, 200);
  requiredText(input.businessRegistrationAddress, "businessRegistrationAddress", "營業登記地址", issues, 300);
  requiredText(input.siteName, "siteName", "單位名稱（中文）", issues);
  requiredText(input.siteAddress, "siteAddress", "單位地址（中文）", issues, 300);
  draftText(input.applicationDescription, "applicationDescription", "申請說明", issues, 4000);
  if (!input.declarationAccepted) {
    issues.push({ path: "declarationAccepted", message: "請勾選資料聲明" });
  }
  for (const field of definition.fields) {
    checkFieldValue(field, input.formData[field.key], issues, true, input.formData);
  }
  if (definition.fields.some((field) => field.key === "mealBreakfast")) {
    const picked = VERIFICATION_PICK_KEYS.some((key) => input.formData[key] === true);
    if (!picked) issues.push({ path: "formData.mealBreakfast", message: "請至少勾選一項申請餐點種類" });
  }
  if (definition.fields.some((field) => field.key === "productNameZh1")) {
    const count = productCountFromChecks(
      Object.fromEntries(Object.entries(input.formData).map(([key, value]) => [key, value === true])),
    );
    if (count < 1) {
      issues.push({ path: "formData.productCount1", message: "請先勾選要驗證的產品項數（1～7 項擇一）" });
    } else {
      for (let slot = 1; slot <= count; slot += 1) {
        const zh = String(input.formData[`productNameZh${slot}`] ?? "").trim();
        if (!zh) issues.push({ path: `formData.productNameZh${slot}`, message: `請填寫驗證商品 ${slot}（中文）` });
      }
    }
  }
  for (const [left, right] of VERIFICATION_EXCLUSIVE) {
    if (input.formData[left] === true && input.formData[right] === true) {
      const leftLabel = definition.fields.find((field) => field.key === left)?.label ?? left;
      const rightLabel = definition.fields.find((field) => field.key === right)?.label ?? right;
      issues.push({ path: `formData.${left}`, message: `${leftLabel}與${rightLabel}只能擇一` });
    }
  }
  for (const requirement of definition.attachmentRequirements) {
    if (requirement.group === "checklist") continue;
    if (attachmentIsRequired(requirement, input.formData) && !activeAttachmentKeys.includes(requirement.key)) {
      issues.push({ path: `attachments.${requirement.key}`, message: `請上傳${requirement.label}` });
    }
  }
  issues.push(...categorySubmitContentIssues(input.formData, definition));
  return issues;
}

export function normalizeEmpty(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function snapshotPayload(input: CommonApplicationInput, categoryFormVersionId: string) {
  return {
    schemaVersion: 1 as const,
    categoryFormVersionId,
    organizationName: input.organizationName,
    taxId: input.taxId,
    contactName: input.contactName,
    contactPhone: input.contactPhone,
    contactEmail: input.contactEmail,
    organizationAddress: input.organizationAddress,
    businessRegistrationName: input.businessRegistrationName,
    businessRegistrationAddress: input.businessRegistrationAddress,
    siteName: input.siteName,
    siteAddress: input.siteAddress,
    applicationDescription: input.applicationDescription,
    declarationAccepted: input.declarationAccepted,
    formData: input.formData,
  };
}
