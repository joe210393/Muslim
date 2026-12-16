import { z } from "zod";
import {
  RENEWAL_SURVEY_COUNTRIES,
  RENEWAL_SURVEY_SERVICES,
  RENEWAL_SURVEY_SPEND,
  RENEWAL_SURVEY_STAY,
  RENEWAL_SURVEY_TRAVEL,
} from "./renewal-journey";

export const SURVEY_DEFINITION_CODE_RENEWAL = "RENEWAL_OUTCOME" as const;

export const surveyQuestionTypeSchema = z.enum(["SINGLE", "MULTI", "TEXT", "MATRIX_NUMBER", "CHECKBOX"]);
export type SurveyQuestionType = z.infer<typeof surveyQuestionTypeSchema>;

export const surveyQuestionOptionsSchema = z.union([
  z.array(z.string()),
  z.object({
    rows: z.array(z.string()).optional(),
    hint: z.string().optional(),
  }),
]);

export const surveyQuestionItemSchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(1).max(64),
  label: z.string().min(1).max(200),
  type: surveyQuestionTypeSchema,
  options: surveyQuestionOptionsSchema,
  required: z.boolean(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  version: z.number().int().positive(),
  updatedAt: z.string().datetime(),
});
export type SurveyQuestionItem = z.infer<typeof surveyQuestionItemSchema>;

export const surveyQuestionWriteSchema = z.object({
  key: z.string().trim().min(1, "請填題目代碼").max(64).regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "代碼須英數底線且開頭為字母"),
  label: z.string().trim().min(1, "請填題目標題").max(200),
  type: surveyQuestionTypeSchema,
  options: surveyQuestionOptionsSchema.default([]),
  required: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
  expectedVersion: z.number().int().positive().optional(),
});
export type SurveyQuestionWrite = z.infer<typeof surveyQuestionWriteSchema>;

export const surveyDefinitionItemSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  lede: z.string(),
  questionKeys: z.array(z.string()),
  version: z.number().int().positive(),
  updatedAt: z.string().datetime(),
  questions: z.array(surveyQuestionItemSchema).optional(),
});
export type SurveyDefinitionItem = z.infer<typeof surveyDefinitionItemSchema>;

export const surveyDefinitionWriteSchema = z.object({
  title: z.string().trim().min(1).max(120),
  lede: z.string().trim().max(500).default(""),
  questionKeys: z.array(z.string().min(1)).min(1, "至少保留一題"),
  expectedVersion: z.number().int().positive(),
});
export type SurveyDefinitionWrite = z.infer<typeof surveyDefinitionWriteSchema>;

export const renewalSurveyResponseItemSchema = z.object({
  id: z.string().uuid(),
  renewalCaseId: z.string().uuid(),
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  taxId: z.string().nullable(),
  certificateNo: z.string(),
  certificateValidUntil: z.string(),
  definitionVersion: z.number().int(),
  answers: z.record(z.string(), z.unknown()),
  submittedAt: z.string().datetime(),
});
export type RenewalSurveyResponseItem = z.infer<typeof renewalSurveyResponseItemSchema>;

export const surveyDataQuerySchema = z.object({
  columns: z.array(z.string().min(1)).min(1).max(40).optional(),
});
export type SurveyDataQuery = z.infer<typeof surveyDataQuerySchema>;

/** 數據查看可用的中繼欄。 */
export const SURVEY_META_COLUMNS = [
  { key: "organizationName", label: "業者名稱" },
  { key: "taxId", label: "統一編號" },
  { key: "certificateNo", label: "證書編號" },
  { key: "certificateValidUntil", label: "證書到期日" },
  { key: "submittedAt", label: "送出時間" },
] as const;

export type SurveySeedQuestion = {
  key: string;
  label: string;
  type: SurveyQuestionType;
  options: z.infer<typeof surveyQuestionOptionsSchema>;
  required: boolean;
  sortOrder: number;
};

/** 種子＝現行續約成效題組（VF-27）。 */
export function renewalSurveySeedQuestions(): SurveySeedQuestion[] {
  const countries = [...RENEWAL_SURVEY_COUNTRIES];
  return [
    {
      key: "prevYearHeadcounts",
      label: "接待穆斯林人數（去年）",
      type: "MATRIX_NUMBER",
      options: { rows: countries, hint: "各國人數；沒有請填 0。可勾選去年尚無接待。" },
      required: true,
      sortOrder: 10,
    },
    {
      key: "noPrevYear",
      label: "去年尚無接待紀錄",
      type: "CHECKBOX",
      options: [],
      required: false,
      sortOrder: 15,
    },
    {
      key: "currYearHeadcounts",
      label: "接待穆斯林人數（今年）",
      type: "MATRIX_NUMBER",
      options: { rows: countries, hint: "各國人數；沒有請填 0。" },
      required: true,
      sortOrder: 20,
    },
    {
      key: "services",
      label: "提供的服務",
      type: "MULTI",
      options: [...RENEWAL_SURVEY_SERVICES],
      required: true,
      sortOrder: 30,
    },
    {
      key: "serviceOther",
      label: "服務「其他」說明",
      type: "TEXT",
      options: { hint: "選「其他」時必填" },
      required: false,
      sortOrder: 35,
    },
    {
      key: "spend",
      label: "人均消費",
      type: "SINGLE",
      options: [...RENEWAL_SURVEY_SPEND],
      required: true,
      sortOrder: 40,
    },
    {
      key: "stay",
      label: "人均停留",
      type: "SINGLE",
      options: [...RENEWAL_SURVEY_STAY],
      required: true,
      sortOrder: 50,
    },
    {
      key: "travelWays",
      label: "旅遊方式",
      type: "MULTI",
      options: [...RENEWAL_SURVEY_TRAVEL],
      required: true,
      sortOrder: 60,
    },
  ];
}

export function renewalSurveySeedDefinition() {
  const questions = renewalSurveySeedQuestions();
  return {
    code: SURVEY_DEFINITION_CODE_RENEWAL,
    title: "續約成效追蹤問卷",
    lede: "續約前請先完成，「*」為必填。可先存草稿；送出後才能進入選方案。",
    questionKeys: questions.map((item) => item.key),
  };
}

/** 將答卷欄位值轉成表格字串。 */
export function formatSurveyAnswerCell(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (Array.isArray(value)) return value.map((item) => String(item ?? "")).join("、");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
