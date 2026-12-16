import {
  SURVEY_DEFINITION_CODE_RENEWAL,
  SURVEY_META_COLUMNS,
  formatSurveyAnswerCell,
  renewalSurveySeedDefinition,
  renewalSurveySeedQuestions,
  surveyDefinitionWriteSchema,
  surveyQuestionWriteSchema,
  type RenewalSurveyResponseItem,
  type SurveyDefinitionItem,
  type SurveyQuestionItem,
} from "@mf/contracts";
import { ClientError } from "../services/types";
import type { PlatformState } from "./platform";
import type { DemoDataset } from "@mf/contracts";

type MockQuestion = SurveyQuestionItem;
type MockDefinition = Omit<SurveyDefinitionItem, "questions">;
type MockResponse = RenewalSurveyResponseItem;

function ensureSurveyState(platform: PlatformState) {
  if (!platform.surveyQuestions) {
    const now = new Date().toISOString();
    platform.surveyQuestions = renewalSurveySeedQuestions().map((item) => ({
      id: crypto.randomUUID(),
      key: item.key,
      label: item.label,
      type: item.type,
      options: item.options,
      required: item.required,
      sortOrder: item.sortOrder,
      isActive: true,
      version: 1,
      updatedAt: now,
    }));
  }
  if (!platform.surveyDefinition) {
    const seed = renewalSurveySeedDefinition();
    platform.surveyDefinition = {
      id: crypto.randomUUID(),
      code: seed.code,
      title: seed.title,
      lede: seed.lede,
      questionKeys: seed.questionKeys,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
  }
  if (!platform.surveyResponses) platform.surveyResponses = [];
  return platform as PlatformState & {
    surveyQuestions: MockQuestion[];
    surveyDefinition: MockDefinition;
    surveyResponses: MockResponse[];
  };
}

export function ensureMockSurveySeed(platform: PlatformState) {
  return ensureSurveyState(platform);
}

export function listMockSurveyQuestions(platform: PlatformState): SurveyQuestionItem[] {
  const state = ensureSurveyState(platform);
  return state.surveyQuestions.slice().sort((a, b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key));
}

export function createMockSurveyQuestion(platform: PlatformState, input: unknown): SurveyQuestionItem {
  const state = ensureSurveyState(platform);
  const parsed = surveyQuestionWriteSchema.parse(input);
  if (state.surveyQuestions.some((item) => item.key === parsed.key)) {
    throw new ClientError("題目代碼已存在", { status: 400, code: "VALIDATION_ERROR" });
  }
  const row: MockQuestion = {
    id: crypto.randomUUID(),
    key: parsed.key,
    label: parsed.label,
    type: parsed.type,
    options: parsed.options,
    required: parsed.required,
    sortOrder: parsed.sortOrder,
    isActive: parsed.isActive,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  state.surveyQuestions.push(row);
  return row;
}

export function updateMockSurveyQuestion(platform: PlatformState, id: string, input: unknown): SurveyQuestionItem {
  const state = ensureSurveyState(platform);
  const parsed = surveyQuestionWriteSchema.parse(input);
  const row = state.surveyQuestions.find((item) => item.id === id);
  if (!row) throw new ClientError("找不到題目", { status: 404, code: "NOT_FOUND" });
  if (parsed.expectedVersion !== undefined && parsed.expectedVersion !== row.version) {
    throw new ClientError("題目已被更新，請重新整理", { status: 409, code: "VERSION_CONFLICT" });
  }
  if (parsed.key !== row.key) throw new ClientError("題目代碼建立後不可更改", { status: 400, code: "VALIDATION_ERROR" });
  row.label = parsed.label;
  row.type = parsed.type;
  row.options = parsed.options;
  row.required = parsed.required;
  row.sortOrder = parsed.sortOrder;
  row.isActive = parsed.isActive;
  row.version += 1;
  row.updatedAt = new Date().toISOString();
  return row;
}

export function deleteMockSurveyQuestion(platform: PlatformState, id: string) {
  const state = ensureSurveyState(platform);
  const row = state.surveyQuestions.find((item) => item.id === id);
  if (!row) throw new ClientError("找不到題目", { status: 404, code: "NOT_FOUND" });
  if (state.surveyDefinition.questionKeys.includes(row.key)) {
    throw new ClientError("此題仍在問卷定義中，請先自問卷移除再刪除", { status: 400, code: "VALIDATION_ERROR" });
  }
  state.surveyQuestions = state.surveyQuestions.filter((item) => item.id !== id);
}

export function getMockRenewalSurveyDefinition(platform: PlatformState, includeInactive = false): SurveyDefinitionItem {
  const state = ensureSurveyState(platform);
  const byKey = new Map(state.surveyQuestions.map((item) => [item.key, item]));
  const questions = state.surveyDefinition.questionKeys
    .map((key) => byKey.get(key))
    .filter((item): item is MockQuestion => Boolean(item))
    .filter((item) => includeInactive || item.isActive);
  return { ...state.surveyDefinition, questions };
}

export function saveMockRenewalSurveyDefinition(platform: PlatformState, input: unknown): SurveyDefinitionItem {
  const state = ensureSurveyState(platform);
  const parsed = surveyDefinitionWriteSchema.parse(input);
  if (parsed.expectedVersion !== state.surveyDefinition.version) {
    throw new ClientError("問卷定義已被更新，請重新整理", { status: 409, code: "VERSION_CONFLICT" });
  }
  const found = new Set(state.surveyQuestions.map((item) => item.key));
  const missing = parsed.questionKeys.filter((key) => !found.has(key));
  if (missing.length) throw new ClientError(`題目不存在：${missing.join("、")}`, { status: 400, code: "VALIDATION_ERROR" });
  state.surveyDefinition = {
    ...state.surveyDefinition,
    title: parsed.title,
    lede: parsed.lede,
    questionKeys: parsed.questionKeys,
    version: state.surveyDefinition.version + 1,
    updatedAt: new Date().toISOString(),
  };
  return getMockRenewalSurveyDefinition(platform, true);
}

export function upsertMockSurveyResponse(
  platform: PlatformState,
  data: DemoDataset,
  params: {
    renewalCaseId: string;
    organizationId: string;
    organizationName: string;
    taxId: string | null;
    certificateNo: string;
    certificateValidUntil: string;
    answers: Record<string, unknown>;
    submittedAt: string;
  },
) {
  const state = ensureSurveyState(platform);
  const existing = state.surveyResponses.find((item) => item.renewalCaseId === params.renewalCaseId);
  const payload: MockResponse = {
    id: existing?.id ?? crypto.randomUUID(),
    renewalCaseId: params.renewalCaseId,
    organizationId: params.organizationId,
    organizationName: params.organizationName,
    taxId: params.taxId,
    certificateNo: params.certificateNo,
    certificateValidUntil: params.certificateValidUntil,
    definitionVersion: state.surveyDefinition.version,
    answers: params.answers,
    submittedAt: params.submittedAt,
  };
  if (existing) Object.assign(existing, payload);
  else state.surveyResponses.unshift(payload);
  void data;
  return payload;
}

export function backfillMockSurveyResponses(platform: PlatformState, data: DemoDataset) {
  const state = ensureSurveyState(platform);
  for (const row of platform.renewalCases ?? []) {
    if (row.surveyStatus !== "SUBMITTED" || !row.surveyAnswers) continue;
    if (state.surveyResponses.some((item) => item.renewalCaseId === row.id)) continue;
    const org = data.organizations.find((item) => item.id === row.organizationId);
    upsertMockSurveyResponse(platform, data, {
      renewalCaseId: row.id,
      organizationId: row.organizationId,
      organizationName: org?.organizationName ?? "",
      taxId: org?.taxId ?? null,
      certificateNo: row.certificateNo,
      certificateValidUntil: row.certificateValidUntil,
      answers: row.surveyAnswers as unknown as Record<string, unknown>,
      submittedAt: row.surveySubmittedAt ?? row.updatedAt,
    });
  }
}

export function listMockSurveyResponses(platform: PlatformState, data: DemoDataset): RenewalSurveyResponseItem[] {
  const state = ensureSurveyState(platform);
  backfillMockSurveyResponses(platform, data);
  return state.surveyResponses.slice().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function mockSurveyDataTable(platform: PlatformState, data: DemoDataset, columns: string[]) {
  const definition = getMockRenewalSurveyDefinition(platform, true);
  const questionLabel = new Map((definition.questions ?? []).map((item) => [item.key, item.label]));
  const metaLabel = new Map<string, string>(SURVEY_META_COLUMNS.map((item) => [item.key, item.label]));
  const resolved = columns.length
    ? columns
    : [...SURVEY_META_COLUMNS.map((item) => item.key), ...definition.questionKeys];
  const header = resolved.map((key) => ({ key, label: metaLabel.get(key) ?? questionLabel.get(key) ?? key }));
  const rows = listMockSurveyResponses(platform, data).map((item) => {
    const out: Record<string, string> = {};
    for (const col of resolved) {
      if (col === "organizationName") out[col] = item.organizationName;
      else if (col === "taxId") out[col] = item.taxId ?? "";
      else if (col === "certificateNo") out[col] = item.certificateNo;
      else if (col === "certificateValidUntil") out[col] = item.certificateValidUntil;
      else if (col === "submittedAt") out[col] = new Date(item.submittedAt).toLocaleString("zh-TW");
      else out[col] = formatSurveyAnswerCell(item.answers[col]);
    }
    return out;
  });
  return { columns: header, rows };
}

export function exportMockSurveyCsv(platform: PlatformState, data: DemoDataset, columns: string[]) {
  const table = mockSurveyDataTable(platform, data, columns);
  const esc = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return `\uFEFF${[
    table.columns.map((col) => esc(col.label)).join(","),
    ...table.rows.map((row) => table.columns.map((col) => esc(row[col.key] ?? "")).join(",")),
  ].join("\n")}`;
}

