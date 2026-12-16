import { z } from "zod";

export const RESERVED_FORM_KEYS = [
  "id",
  "organizationId",
  "applicationId",
  "applicationNo",
  "status",
  "role",
  "categoryId",
  "organizationName",
  "taxId",
  "contactName",
  "contactPhone",
  "contactEmail",
  "organizationAddress",
  "businessRegistrationName",
  "businessRegistrationAddress",
  "siteName",
  "siteAddress",
  "applicationDescription",
  "declarationAccepted",
  "formData",
  "passwordHash",
  "certificateNo",
  "issuedOnDate",
  "validUntilDate",
] as const;

const reserved = new Set<string>(RESERVED_FORM_KEYS);

export const fieldInputTypeSchema = z.enum(["text", "textarea", "select", "date", "number", "checkbox", "table"]);

export const requiredWhenSchema = z.object({
  field: z.string().regex(/^[a-z][A-Za-z0-9]{1,40}$/),
  equals: z.string().min(1).max(40),
});

export const tableColumnSchema = z
  .object({
    key: z.string().regex(/^[a-z][A-Za-z0-9]{1,40}$/, "欄位代碼需為 camelCase 業務名稱"),
    label: z.string().min(1).max(80),
    inputType: z.enum(["text", "select"]).default("text"),
    options: z.array(z.object({ value: z.string().min(1).max(40), label: z.string().min(1).max(80) })).optional(),
    required: z.boolean().default(true),
    maxLength: z.number().int().positive().max(2000).optional(),
  })
  .superRefine((column, ctx) => {
    if (column.inputType === "select" && (!column.options || column.options.length === 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `表格欄 ${column.key} 為選項時需要 options` });
    }
    if (column.inputType !== "select" && column.options) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `表格欄 ${column.key} 只有選項型才能有 options` });
    }
  });

export const categoryFieldSchema = z
  .object({
    key: z.string().regex(/^[a-z][A-Za-z0-9]{1,40}$/, "欄位代碼需為 camelCase 業務名稱"),
    label: z.string().min(1).max(80),
    inputType: fieldInputTypeSchema,
    requiredOnSubmit: z.boolean(),
    options: z.array(z.object({ value: z.string().min(1).max(40), label: z.string().min(1).max(80) })).optional(),
    columns: z.array(tableColumnSchema).min(1).max(12).optional(),
    minRows: z.number().int().nonnegative().max(50).optional(),
    maxRows: z.number().int().positive().max(100).optional(),
    minLength: z.number().int().nonnegative().optional(),
    maxLength: z.number().int().positive().optional(),
    helpText: z.string().max(300).optional(),
    requiredWhen: requiredWhenSchema.optional(),
    requiredWhenAny: z.array(requiredWhenSchema).min(1).optional(),
    visibleWhenAny: z.array(requiredWhenSchema).min(1).optional(),
  })
  .superRefine((field, ctx) => {
    if (reserved.has(field.key)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `欄位 ${field.key} 是保留欄位，不可作為額外欄位` });
    }
    if (field.inputType === "select" && (!field.options || field.options.length === 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "選項欄位需要 options" });
    }
    if (field.inputType !== "select" && field.options) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "只有選項欄位可以有 options" });
    }
    if (field.inputType === "table" && (!field.columns || field.columns.length === 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "表格欄位需要 columns" });
    }
    if (field.inputType !== "table" && field.columns) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "只有表格欄位可以有 columns" });
    }
    if (field.columns) {
      const keys = new Set<string>();
      for (const column of field.columns) {
        if (keys.has(column.key)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `表格欄代碼重複：${column.key}` });
        }
        keys.add(column.key);
      }
    }
    if (field.minRows != null && field.maxRows != null && field.minRows > field.maxRows) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "minRows 不可大於 maxRows" });
    }
  });

export const attachmentRequirementSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/),
  label: z.string().min(1).max(120),
  requiredOnSubmit: z.boolean(),
  helpText: z.string().max(300).optional(),
  accept: z.enum(["file", "image"]).default("file"),
  multiple: z.boolean().default(false),
  requiredWhen: requiredWhenSchema.optional(),
  requiredWhenAny: z.array(requiredWhenSchema).min(1).optional(),
  visibleWhenAny: z.array(requiredWhenSchema).min(1).optional(),
  group: z.enum(["application", "checklist"]).optional(),
});

export const categoryDefinitionSchema = z
  .object({
    schemaVersion: z.literal(1),
    fields: z.array(categoryFieldSchema),
    attachmentRequirements: z.array(attachmentRequirementSchema),
    helpText: z.string().max(1000),
  })
  .superRefine((definition, ctx) => {
    const fieldKeys = new Set<string>();
    for (const field of definition.fields) {
      if (fieldKeys.has(field.key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `欄位代碼重複：${field.key}` });
      }
      fieldKeys.add(field.key);
    }
    const attachmentKeys = new Set<string>();
    for (const item of definition.attachmentRequirements) {
      if (attachmentKeys.has(item.key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `附件代碼重複：${item.key}` });
      }
      attachmentKeys.add(item.key);
    }
    const checkWhen = (when: { field: string; equals: string } | undefined, label: string) => {
      if (!when) return;
      const field = definition.fields.find((item) => item.key === when.field);
      const selectOk = field?.inputType === "select" && field.options?.some((option) => option.value === when.equals);
      const checkOk = field?.inputType === "checkbox" && (when.equals === "true" || when.equals === "false");
      if (!selectOk && !checkOk) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label}的顯示條件找不到對應選項` });
      }
    };
    const checkAll = (clauses: { field: string; equals: string }[] | undefined, label: string) => {
      for (const when of clauses ?? []) checkWhen(when, label);
    };
    for (const field of definition.fields) {
      checkWhen(field.requiredWhen, field.label);
      checkAll(field.requiredWhenAny, field.label);
      checkAll(field.visibleWhenAny, field.label);
    }
    for (const item of definition.attachmentRequirements) {
      checkWhen(item.requiredWhen, item.label);
      checkAll(item.requiredWhenAny, item.label);
      checkAll(item.visibleWhenAny, item.label);
    }
  });

export type CategoryField = z.infer<typeof categoryFieldSchema>;
export type TableColumn = z.infer<typeof tableColumnSchema>;
export type AttachmentRequirement = z.infer<typeof attachmentRequirementSchema>;
export type CategoryDefinition = z.infer<typeof categoryDefinitionSchema>;

export type FormDataTableRow = Record<string, string>;
export type FormDataValue = string | number | boolean | null | FormDataTableRow[];

export function emptyTableRow(columns: TableColumn[]): FormDataTableRow {
  return Object.fromEntries(columns.map((column) => [column.key, ""]));
}

export function parseFormDataTable(raw: unknown): FormDataTableRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: FormDataTableRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row: FormDataTableRow = {};
    for (const [key, value] of Object.entries(item as Record<string, unknown>)) {
      row[key] = value == null ? "" : String(value);
    }
    rows.push(row);
  }
  return rows;
}

export function tableRowHasContent(row: FormDataTableRow, columns: TableColumn[]) {
  return columns.some((column) => (row[column.key] ?? "").trim() !== "");
}

export function formatTableFieldValue(raw: unknown, columns: TableColumn[] | undefined): string {
  const rows = parseFormDataTable(raw).filter((row) => (columns?.length ? tableRowHasContent(row, columns) : Object.values(row).some((value) => value.trim())));
  if (!rows.length) return "";
  const cols = columns?.length
    ? columns
    : Object.keys(rows[0] ?? {}).map((key) => ({ key, label: key, inputType: "text" as const, required: false }));
  return rows
    .map((row) => cols.map((column) => {
      const value = (row[column.key] ?? "").trim();
      if (column.inputType === "select") {
        const label = column.options?.find((option) => option.value === value)?.label ?? value;
        return `${column.label}：${label || "—"}`;
      }
      return `${column.label}：${value || "—"}`;
    }).join("／"))
    .join("\n");
}

export function parseCategoryDefinition(value: unknown): CategoryDefinition {
  return categoryDefinitionSchema.parse(value);
}
