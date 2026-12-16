import {
  ErrorCodes,
  SURVEY_DEFINITION_CODE_RENEWAL,
  SURVEY_META_COLUMNS,
  formatSurveyAnswerCell,
  renewalSurveySeedDefinition,
  renewalSurveySeedQuestions,
  surveyDefinitionItemSchema,
  surveyDefinitionWriteSchema,
  surveyQuestionItemSchema,
  surveyQuestionWriteSchema,
  type SurveyDefinitionItem,
  type SurveyQuestionItem,
  type RenewalSurveyResponseItem,
} from "@mf/contracts";
import { SurveyQuestionType } from "@mf/db/enums";
import { Prisma, prisma } from "@mf/db/server";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { assertFeature } from "./access";

type QuestionRow = {
  id: string;
  key: string;
  label: string;
  type: SurveyQuestionType;
  options: Prisma.JsonValue;
  required: boolean;
  sortOrder: number;
  isActive: boolean;
  version: number;
  updatedAt: Date;
};

type DefinitionRow = {
  id: string;
  code: string;
  title: string;
  lede: string;
  questionKeys: Prisma.JsonValue;
  version: number;
  updatedAt: Date;
};

function presentQuestion(row: QuestionRow): SurveyQuestionItem {
  return surveyQuestionItemSchema.parse({
    id: row.id,
    key: row.key,
    label: row.label,
    type: row.type,
    options: row.options ?? [],
    required: row.required,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  });
}

function presentDefinition(row: DefinitionRow, questions?: SurveyQuestionItem[]): SurveyDefinitionItem {
  const keys = Array.isArray(row.questionKeys) ? row.questionKeys.map((item) => String(item)) : [];
  return surveyDefinitionItemSchema.parse({
    id: row.id,
    code: row.code,
    title: row.title,
    lede: row.lede,
    questionKeys: keys,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    questions,
  });
}

/** 種子題庫＋續約成效定義；已存在者不覆寫文案（管理員可改）。 */
export async function ensureRenewalSurveySeed() {
  const seeds = renewalSurveySeedQuestions();
  for (const item of seeds) {
    const existing = await prisma.surveyQuestion.findUnique({ where: { key: item.key } });
    if (existing) continue;
    await prisma.surveyQuestion.create({
      data: {
        key: item.key,
        label: item.label,
        type: item.type as SurveyQuestionType,
        options: item.options as Prisma.InputJsonValue,
        required: item.required,
        sortOrder: item.sortOrder,
        isActive: true,
        version: 1,
      },
    });
  }
  const defSeed = renewalSurveySeedDefinition();
  const existingDef = await prisma.surveyDefinition.findUnique({ where: { code: defSeed.code } });
  if (!existingDef) {
    await prisma.surveyDefinition.create({
      data: {
        code: defSeed.code,
        title: defSeed.title,
        lede: defSeed.lede,
        questionKeys: defSeed.questionKeys,
        version: 1,
      },
    });
  }
  await backfillRenewalSurveyResponses();
}

/** 既有已送出續約案一次性寫入答卷表。 */
export async function backfillRenewalSurveyResponses() {
  const def = await prisma.surveyDefinition.findUnique({ where: { code: SURVEY_DEFINITION_CODE_RENEWAL } });
  const definitionVersion = def?.version ?? 1;
  const rows = await prisma.renewalCase.findMany({
    where: { surveyStatus: "SUBMITTED" },
    include: { organization: { select: { organizationName: true, taxId: true } }, surveyResponse: true },
  });
  for (const row of rows) {
    if (row.surveyResponse || row.surveyAnswers == null) continue;
    await prisma.renewalSurveyResponse.create({
      data: {
        renewalCaseId: row.id,
        organizationId: row.organizationId,
        definitionVersion,
        answers: row.surveyAnswers as Prisma.InputJsonValue,
        organizationName: row.organization.organizationName,
        taxId: row.organization.taxId,
        certificateNo: row.certificateNo,
        certificateValidUntil: row.certificateValidUntil,
        submittedAt: row.surveySubmittedAt ?? row.updatedAt,
      },
    });
  }
}

export async function listSurveyQuestions(actor: SessionActor): Promise<SurveyQuestionItem[]> {
  await assertFeature(actor, "reports.export");
  await ensureRenewalSurveySeed();
  const rows = await prisma.surveyQuestion.findMany({ orderBy: [{ sortOrder: "asc" }, { key: "asc" }] });
  return rows.map(presentQuestion);
}

export async function createSurveyQuestion(actor: SessionActor, input: unknown): Promise<SurveyQuestionItem> {
  await assertFeature(actor, "reports.export");
  await ensureRenewalSurveySeed();
  const parsed = surveyQuestionWriteSchema.parse(input);
  try {
    const created = await prisma.surveyQuestion.create({
      data: {
        key: parsed.key,
        label: parsed.label,
        type: parsed.type as SurveyQuestionType,
        options: parsed.options as Prisma.InputJsonValue,
        required: parsed.required,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
        version: 1,
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SURVEY_QUESTION_CREATE",
        entityType: "SurveyQuestion",
        entityId: created.id,
        requestId: created.id,
        safeChanges: { key: created.key, label: created.label, type: created.type },
      },
    });
    return presentQuestion(created);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "題目代碼已存在");
    }
    throw error;
  }
}

export async function updateSurveyQuestion(actor: SessionActor, id: string, input: unknown): Promise<SurveyQuestionItem> {
  await assertFeature(actor, "reports.export");
  const parsed = surveyQuestionWriteSchema.parse(input);
  const current = await prisma.surveyQuestion.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到題目");
  if (parsed.expectedVersion !== undefined && parsed.expectedVersion !== current.version) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "題目已被更新，請重新整理");
  }
  if (parsed.key !== current.key) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "題目代碼建立後不可更改");
  }
  const updated = await prisma.surveyQuestion.update({
    where: { id },
    data: {
      label: parsed.label,
      type: parsed.type as SurveyQuestionType,
      options: parsed.options as Prisma.InputJsonValue,
      required: parsed.required,
      sortOrder: parsed.sortOrder,
      isActive: parsed.isActive,
      version: { increment: 1 },
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "SURVEY_QUESTION_UPDATE",
      entityType: "SurveyQuestion",
      entityId: updated.id,
      requestId: updated.id,
      safeChanges: { key: updated.key, label: updated.label, type: updated.type, isActive: updated.isActive },
    },
  });
  return presentQuestion(updated);
}

export async function deleteSurveyQuestion(actor: SessionActor, id: string) {
  await assertFeature(actor, "reports.export");
  const current = await prisma.surveyQuestion.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到題目");
  const def = await prisma.surveyDefinition.findUnique({ where: { code: SURVEY_DEFINITION_CODE_RENEWAL } });
  const keys = Array.isArray(def?.questionKeys) ? def!.questionKeys.map((item) => String(item)) : [];
  if (keys.includes(current.key)) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "此題仍在問卷定義中，請先自問卷移除再刪除");
  }
  await prisma.surveyQuestion.delete({ where: { id } });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "SURVEY_QUESTION_DELETE",
      entityType: "SurveyQuestion",
      entityId: id,
      requestId: id,
      safeChanges: { key: current.key, label: current.label },
    },
  });
}

export async function getRenewalSurveyDefinition(includeInactive = false): Promise<SurveyDefinitionItem> {
  await ensureRenewalSurveySeed();
  const row = await prisma.surveyDefinition.findUnique({ where: { code: SURVEY_DEFINITION_CODE_RENEWAL } });
  if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到續約成效問卷");
  const keys = Array.isArray(row.questionKeys) ? row.questionKeys.map((item) => String(item)) : [];
  const questions = await prisma.surveyQuestion.findMany({
    where: includeInactive ? { key: { in: keys } } : { key: { in: keys }, isActive: true },
  });
  const byKey = new Map(questions.map((item) => [item.key, item]));
  const ordered: SurveyQuestionItem[] = [];
  for (const key of keys) {
    const item = byKey.get(key);
    if (item) ordered.push(presentQuestion(item));
  }
  return presentDefinition(row, ordered);
}

export async function getAdminRenewalSurveyDefinition(actor: SessionActor): Promise<SurveyDefinitionItem> {
  await assertFeature(actor, "reports.export");
  return getRenewalSurveyDefinition(true);
}

export async function saveRenewalSurveyDefinition(actor: SessionActor, input: unknown): Promise<SurveyDefinitionItem> {
  await assertFeature(actor, "reports.export");
  await ensureRenewalSurveySeed();
  const parsed = surveyDefinitionWriteSchema.parse(input);
  const current = await prisma.surveyDefinition.findUnique({ where: { code: SURVEY_DEFINITION_CODE_RENEWAL } });
  if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "找不到續約成效問卷");
  if (parsed.expectedVersion !== current.version) {
    throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "問卷定義已被更新，請重新整理");
  }
  const existingKeys = await prisma.surveyQuestion.findMany({
    where: { key: { in: parsed.questionKeys } },
    select: { key: true },
  });
  const found = new Set(existingKeys.map((item) => item.key));
  const missing = parsed.questionKeys.filter((key) => !found.has(key));
  if (missing.length) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `題目不存在：${missing.join("、")}`);
  }
  const updated = await prisma.surveyDefinition.update({
    where: { id: current.id },
    data: {
      title: parsed.title,
      lede: parsed.lede,
      questionKeys: parsed.questionKeys,
      version: { increment: 1 },
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "SURVEY_DEFINITION_UPDATE",
      entityType: "SurveyDefinition",
      entityId: updated.id,
      requestId: updated.id,
      safeChanges: { title: updated.title, questionKeys: updated.questionKeys, version: updated.version + 0 },
    },
  });
  return getAdminRenewalSurveyDefinition(actor);
}

function optionList(options: unknown): string[] {
  if (Array.isArray(options)) return options.map((item) => String(item));
  return [];
}

function matrixRows(options: unknown): string[] {
  if (options && typeof options === "object" && !Array.isArray(options) && Array.isArray((options as { rows?: unknown }).rows)) {
    return ((options as { rows: unknown[] }).rows).map((item) => String(item));
  }
  return [];
}

/** 依啟用定義驗證答卷；submit 時強制必填。 */
export function validateAnswersAgainstQuestions(
  questions: SurveyQuestionItem[],
  answers: Record<string, unknown>,
  submit: boolean,
) {
  if (!submit) return;
  for (const question of questions) {
    if (!question.required && question.type !== "CHECKBOX") continue;
    const value = answers[question.key];
    if (question.type === "CHECKBOX") continue;
    if (question.type === "MATRIX_NUMBER") {
      const rows = matrixRows(question.options);
      const cells = Array.isArray(value) ? value.map((item) => String(item ?? "")) : [];
      const skipPrev = question.key === "prevYearHeadcounts" && Boolean(answers.noPrevYear);
      if (skipPrev) continue;
      if (rows.some((_, index) => !/^\d+$/.test((cells[index] ?? "").trim()))) {
        throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `${question.label}：每個項目都需填數字（沒有請填 0）`);
      }
      continue;
    }
    if (question.type === "MULTI") {
      const selected = Array.isArray(value) ? value.map(String) : [];
      if (!selected.length) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `請填寫「${question.label}」`);
      if (selected.includes("其他")) {
        const other = String(answers.serviceOther ?? answers[`${question.key}Other`] ?? "").trim();
        if (!other) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `選「其他」請補充說明（${question.label}）`);
      }
      continue;
    }
    if (question.type === "SINGLE") {
      const text = String(value ?? "").trim();
      if (!text) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `請選擇「${question.label}」`);
      const opts = optionList(question.options);
      if (opts.length && !opts.includes(text)) {
        throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `「${question.label}」選項無效`);
      }
      continue;
    }
    if (question.type === "TEXT") {
      if (question.required && !String(value ?? "").trim()) {
        throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, `請填寫「${question.label}」`);
      }
    }
  }
}

export async function upsertRenewalSurveyResponse(params: {
  actorId: string;
  renewalCaseId: string;
  organizationId: string;
  organizationName: string;
  taxId: string | null;
  certificateNo: string;
  certificateValidUntil: string;
  answers: Record<string, unknown>;
  submittedAt: Date;
}) {
  const def = await prisma.surveyDefinition.findUnique({ where: { code: SURVEY_DEFINITION_CODE_RENEWAL } });
  const definitionVersion = def?.version ?? 1;
  const saved = await prisma.renewalSurveyResponse.upsert({
    where: { renewalCaseId: params.renewalCaseId },
    create: {
      renewalCaseId: params.renewalCaseId,
      organizationId: params.organizationId,
      definitionVersion,
      answers: params.answers as Prisma.InputJsonValue,
      organizationName: params.organizationName,
      taxId: params.taxId,
      certificateNo: params.certificateNo,
      certificateValidUntil: params.certificateValidUntil,
      submittedAt: params.submittedAt,
    },
    update: {
      definitionVersion,
      answers: params.answers as Prisma.InputJsonValue,
      organizationName: params.organizationName,
      taxId: params.taxId,
      certificateNo: params.certificateNo,
      certificateValidUntil: params.certificateValidUntil,
      submittedAt: params.submittedAt,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: params.actorId,
      action: "SURVEY_RESPONSE_SAVE",
      entityType: "RenewalSurveyResponse",
      entityId: saved.id,
      requestId: saved.id,
      safeChanges: { renewalCaseId: params.renewalCaseId, definitionVersion },
    },
  });
  return saved;
}

function presentResponse(row: {
  id: string;
  renewalCaseId: string;
  organizationId: string;
  organizationName: string;
  taxId: string | null;
  certificateNo: string;
  certificateValidUntil: string;
  definitionVersion: number;
  answers: Prisma.JsonValue;
  submittedAt: Date;
}): RenewalSurveyResponseItem {
  return {
    id: row.id,
    renewalCaseId: row.renewalCaseId,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    taxId: row.taxId,
    certificateNo: row.certificateNo,
    certificateValidUntil: row.certificateValidUntil,
    definitionVersion: row.definitionVersion,
    answers: (row.answers && typeof row.answers === "object" && !Array.isArray(row.answers)
      ? (row.answers as Record<string, unknown>)
      : {}) as Record<string, unknown>,
    submittedAt: row.submittedAt.toISOString(),
  };
}

export async function listSurveyResponses(actor: SessionActor): Promise<RenewalSurveyResponseItem[]> {
  await assertFeature(actor, "reports.export");
  await ensureRenewalSurveySeed();
  const rows = await prisma.renewalSurveyResponse.findMany({ orderBy: { submittedAt: "desc" }, take: 5000 });
  return rows.map(presentResponse);
}

export async function surveyDataTable(
  actor: SessionActor,
  columns: string[],
): Promise<{ columns: Array<{ key: string; label: string }>; rows: Array<Record<string, string>> }> {
  await assertFeature(actor, "reports.export");
  const definition = await getRenewalSurveyDefinition(true);
  const questionLabel = new Map((definition.questions ?? []).map((item) => [item.key, item.label]));
  const metaLabel = new Map<string, string>(SURVEY_META_COLUMNS.map((item) => [item.key, item.label]));
  const resolvedColumns = columns.length
    ? columns
    : [...SURVEY_META_COLUMNS.map((item) => item.key), ...(definition.questionKeys ?? [])];
  const header = resolvedColumns.map((key) => ({
    key,
    label: metaLabel.get(key) ?? questionLabel.get(key) ?? key,
  }));
  const responses = await listSurveyResponses(actor);
  const rows = responses.map((item) => {
    const out: Record<string, string> = {};
    for (const col of resolvedColumns) {
      if (col === "organizationName") out[col] = item.organizationName;
      else if (col === "taxId") out[col] = item.taxId ?? "";
      else if (col === "certificateNo") out[col] = item.certificateNo;
      else if (col === "certificateValidUntil") out[col] = item.certificateValidUntil;
      else if (col === "submittedAt") {
        out[col] = new Intl.DateTimeFormat("zh-TW", {
          timeZone: "Asia/Taipei",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(new Date(item.submittedAt));
      } else {
        out[col] = formatSurveyAnswerCell(item.answers[col]);
      }
    }
    return out;
  });
  return { columns: header, rows };
}

function csvEscape(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function exportSurveyDataCsv(actor: SessionActor, columns: string[]): Promise<string> {
  const table = await surveyDataTable(actor, columns);
  const lines = [
    table.columns.map((col) => csvEscape(col.label)).join(","),
    ...table.rows.map((row) => table.columns.map((col) => csvEscape(row[col.key] ?? "")).join(",")),
  ];
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "SURVEY_DATA_EXPORT",
      entityType: "RenewalSurveyResponse",
      entityId: SURVEY_DEFINITION_CODE_RENEWAL,
      requestId: crypto.randomUUID(),
      safeChanges: { columns: table.columns.map((col) => col.key), rowCount: table.rows.length },
    },
  });
  return `\uFEFF${lines.join("\n")}`;
}
