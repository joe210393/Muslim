/** 業者案件八格進度下方白色資訊框的固定標題與說明。預設即現行原文，未設定或讀取失敗時沿用。 */

import { CERTIFICATE_MAILING_NOTICE, LEARNING_GUIDANCE } from "./portal-progress";

export const CASE_INFO_COPY_PAGES = [
  "unpaid",
  "draft",
  "unsigned",
  "supplement",
  "secondReview",
  "reviewResult",
  "learning",
  "certified",
  "void",
] as const;

export type CaseInfoCopyPage = (typeof CASE_INFO_COPY_PAGES)[number];

export const CASE_INFO_COPY_PAGE_LABELS: Record<CaseInfoCopyPage, string> = {
  unpaid: "未付款",
  draft: "未申請",
  unsigned: "未簽約",
  supplement: "未補件",
  secondReview: "未複審",
  reviewResult: "查核結果",
  learning: "未學習",
  certified: "核發證書",
  void: "未成立",
};

export type CaseInfoCopySlot = {
  key: string;
  page: CaseInfoCopyPage;
  label: string;
  scenario: string;
  defaultText: string;
  requiredVars: readonly string[];
  maxLength: number;
};

export const CASE_INFO_COPY_SLOTS = [
  { key: "unpaid.title", page: "unpaid", label: "資訊框標題", scenario: "有可處理付款時", defaultText: "本案繳費", requiredVars: [], maxLength: 80 },
  { key: "unpaid.amountLabel", page: "unpaid", label: "金額標籤", scenario: "有可處理付款時", defaultText: "金額", requiredVars: [], maxLength: 40 },
  { key: "unpaid.statusLabel", page: "unpaid", label: "付款狀態標籤", scenario: "有可處理付款時", defaultText: "付款狀態", requiredVars: [], maxLength: 40 },
  { key: "unpaid.dueLabel", page: "unpaid", label: "繳費期限標籤", scenario: "有繳費期限時", defaultText: "繳費期限", requiredVars: [], maxLength: 40 },
  { key: "unpaid.free", page: "unpaid", label: "免費金額", scenario: "金額為 0 時", defaultText: "免費", requiredVars: [], maxLength: 40 },
  { key: "unpaid.missing", page: "unpaid", label: "沒有可處理付款", scenario: "本案沒有可處理的付款", defaultText: "本案沒有可處理的付款。", requiredVars: [], maxLength: 200 },
  { key: "draft.title", page: "draft", label: "資訊框標題", scenario: "已有申請時", defaultText: "本案申請", requiredVars: [], maxLength: 80 },
  { key: "draft.notCreated", page: "draft", label: "尚未建立申請", scenario: "尚未建立申請", defaultText: "尚未建立申請", requiredVars: [], maxLength: 200 },
  { key: "draft.draftProgress", page: "draft", label: "草稿尚未送件", scenario: "已建草稿、尚未送件", defaultText: "目前進度：草稿，尚未送件", requiredVars: [], maxLength: 200 },
  { key: "draft.progress", page: "draft", label: "其他進度", scenario: "已送件或其他本案進度", defaultText: "目前進度：{progress}", requiredVars: ["progress"], maxLength: 200 },
  { key: "unsigned.title", page: "unsigned", label: "資訊框標題", scenario: "已有可簽署合約時", defaultText: "本案合約", requiredVars: [], maxLength: 80 },
  { key: "unsigned.downloadFirst", page: "unsigned", label: "先下載這一版", scenario: "合約已發出且尚未下載目前版本", defaultText: "請先下載這一版", requiredVars: [], maxLength: 200 },
  { key: "unsigned.missing", page: "unsigned", label: "沒有可簽署合約", scenario: "本案還沒有可簽署合約", defaultText: "本案還沒有可簽署合約。", requiredVars: [], maxLength: 200 },
  { key: "supplement.title", page: "supplement", label: "資訊框標題", scenario: "本案補件", defaultText: "本案補件", requiredVars: [], maxLength: 80 },
  { key: "supplement.guidance", page: "supplement", label: "無公開意見時的說明", scenario: "本輪沒有可顯示的公開意見", defaultText: "請依公開意見修正後重新送件。", requiredVars: [], maxLength: 400 },
  { key: "secondReview.title", page: "secondReview", label: "資訊框標題", scenario: "複審通知", defaultText: "複審通知", requiredVars: [], maxLength: 80 },
  { key: "secondReview.scheduleLabel", page: "secondReview", label: "預約查核標籤", scenario: "複審通知", defaultText: "預約查核", requiredVars: [], maxLength: 40 },
  { key: "secondReview.reviewerLabel", page: "secondReview", label: "複審人員標籤", scenario: "複審通知", defaultText: "複審人員", requiredVars: [], maxLength: 40 },
  { key: "secondReview.unscheduled", page: "secondReview", label: "尚未排程", scenario: "尚未排定查核時間", defaultText: "尚未排程", requiredVars: [], maxLength: 80 },
  { key: "secondReview.unassigned", page: "secondReview", label: "尚未指定", scenario: "尚未指定複審人員", defaultText: "尚未指定", requiredVars: [], maxLength: 80 },
  { key: "secondReview.history", page: "secondReview", label: "通知紀錄標題", scenario: "有初次通知或異動紀錄", defaultText: "初次通知與異動紀錄", requiredVars: [], maxLength: 80 },
  { key: "reviewResult.title", page: "reviewResult", label: "資訊框標題", scenario: "查核結果已正式公布", defaultText: "本次查核結論", requiredVars: [], maxLength: 80 },
  { key: "reviewResult.passLabel", page: "reviewResult", label: "合格與否標籤", scenario: "查核結果已正式公布", defaultText: "合格與否", requiredVars: [], maxLength: 40 },
  { key: "reviewResult.dateLabel", page: "reviewResult", label: "查核日期標籤", scenario: "查核結果已正式公布", defaultText: "查核日期", requiredVars: [], maxLength: 40 },
  { key: "reviewResult.reviewerLabel", page: "reviewResult", label: "預約複審人員標籤", scenario: "查核結果已正式公布", defaultText: "預約複審人員", requiredVars: [], maxLength: 40 },
  { key: "reviewResult.unassigned", page: "reviewResult", label: "尚未指定", scenario: "查核結果尚未指定複審人員", defaultText: "尚未指定", requiredVars: [], maxLength: 80 },
  { key: "reviewResult.signLabel", page: "reviewResult", label: "簽署紀錄標籤", scenario: "有簽署姓名時", defaultText: "簽署紀錄", requiredVars: [], maxLength: 40 },
  { key: "reviewResult.commentLabel", page: "reviewResult", label: "公開意見標籤", scenario: "有本輪公開意見時", defaultText: "公開意見", requiredVars: [], maxLength: 40 },
  { key: "reviewResult.noComment", page: "reviewResult", label: "沒有公開意見", scenario: "本輪沒有公開意見", defaultText: "本次沒有公開意見。", requiredVars: [], maxLength: 200 },
  { key: "reviewResult.unpublished", page: "reviewResult", label: "尚未正式公布", scenario: "查核結果尚未正式公布", defaultText: "本案查核結果尚未正式公布。", requiredVars: [], maxLength: 200 },
  { key: "learning.guidance", page: "learning", label: "未學習引導", scenario: "查核已通過、尚未發證", defaultText: LEARNING_GUIDANCE, requiredVars: [], maxLength: 2000 },
  { key: "learning.reportHeading", page: "learning", label: "回報區標題", scenario: "未學習回報區。不改同名操作鍵", defaultText: "回報完成", requiredVars: [], maxLength: 80 },
  { key: "learning.cannotReport", page: "learning", label: "尚不能回報", scenario: "條件未齊、不能回報", defaultText: "尚不能回報", requiredVars: [], maxLength: 80 },
  { key: "learning.reported", page: "learning", label: "已回報學習完成", scenario: "業者已回報學習完成", defaultText: "已回報學習完成", requiredVars: [], maxLength: 80 },
  { key: "learning.unmapped", page: "learning", label: "不能辦理未學習", scenario: "本案尚未對應申請與付款", defaultText: "本案尚未對應申請與付款，不能辦理未學習。", requiredVars: [], maxLength: 200 },
  { key: "learning.gapPassed", page: "learning", label: "必考通過人數", scenario: "必考尚未全部通過", defaultText: "必考已通過 {passed}／{required}。", requiredVars: ["passed", "required"], maxLength: 200 },
  { key: "learning.gapNotInvited", page: "learning", label: "尚未發送邀請", scenario: "必考人員尚未邀請", defaultText: "{person} 尚未發送邀請，請由上方名單發送測驗邀請。", requiredVars: ["person"], maxLength: 400 },
  { key: "learning.gapUnanswered", page: "learning", label: "已邀請尚未作答", scenario: "必考人員已邀請尚未作答", defaultText: "{person} 已邀請尚未作答。", requiredVars: ["person"], maxLength: 400 },
  { key: "learning.gapRetake", page: "learning", label: "補考待答", scenario: "必考人員補考待答", defaultText: "{person} 補考待答，請由上方名單查看補考邀請。", requiredVars: ["person"], maxLength: 400 },
  { key: "learning.gapFailed", page: "learning", label: "未通過", scenario: "必考人員未通過且尚未開補考", defaultText: "{person} 未通過，請由上方名單發送補考邀請。", requiredVars: ["person"], maxLength: 400 },
  { key: "learning.gapExamPending", page: "learning", label: "必考尚未全部通過", scenario: "沒有應考名單、必考尚未全部通過", defaultText: "必考人員尚未全部通過，請由上方名單確認邀請與成績。", requiredVars: [], maxLength: 400 },
  { key: "learning.gapPhotos", page: "learning", label: "宣傳照片缺項", scenario: "宣傳照片不足", defaultText: "宣傳照片已上傳 {uploaded}／{required}，還差 {missing} 張", requiredVars: ["uploaded", "required", "missing"], maxLength: 200 },
  { key: "learning.gapIntroZh", page: "learning", label: "尚未填寫中文簡介", scenario: "中文簡介未填或超過字數", defaultText: "尚未填寫中文簡介", requiredVars: [], maxLength: 200 },
  { key: "learning.gapIntroEn", page: "learning", label: "尚未填寫英文簡介", scenario: "英文簡介未填或超過字數", defaultText: "尚未填寫英文簡介", requiredVars: [], maxLength: 200 },
  { key: "certified.title", page: "certified", label: "資訊框標題", scenario: "本案已核發驗證證書", defaultText: "核發證書", requiredVars: [], maxLength: 80 },
  { key: "certified.mailed", page: "certified", label: "寄送留意", scenario: "本案已核發驗證證書", defaultText: CERTIFICATE_MAILING_NOTICE, requiredVars: [], maxLength: 400 },
  { key: "certified.notIssued", page: "certified", label: "尚未核發", scenario: "本案尚未核發驗證證書", defaultText: "本案尚未核發驗證證書。", requiredVars: [], maxLength: 200 },
  { key: "void.title", page: "void", label: "資訊框標題", scenario: "未成立", defaultText: "未成立原因", requiredVars: [], maxLength: 80 },
  { key: "void.missing", page: "void", label: "未填寫公開原因", scenario: "沒有公開原因", defaultText: "未填寫公開原因", requiredVars: [], maxLength: 200 },
] as const satisfies readonly CaseInfoCopySlot[];

export type CaseInfoCopyKey = (typeof CASE_INFO_COPY_SLOTS)[number]["key"];

export type CaseInfoCopyMap = Record<CaseInfoCopyKey, string>;

const SLOT_BY_KEY = new Map<string, (typeof CASE_INFO_COPY_SLOTS)[number]>(
  CASE_INFO_COPY_SLOTS.map((slot) => [slot.key, slot]),
);

export const CASE_INFO_COPY_DEFAULTS: CaseInfoCopyMap = Object.fromEntries(
  CASE_INFO_COPY_SLOTS.map((slot) => [slot.key, slot.defaultText]),
) as CaseInfoCopyMap;

const PLACEHOLDER = /\{([a-zA-Z][a-zA-Z0-9]*)\}/g;

export function isCaseInfoCopyKey(value: string): value is CaseInfoCopyKey {
  return SLOT_BY_KEY.has(value);
}

export function caseInfoCopySlot(key: CaseInfoCopyKey) {
  return SLOT_BY_KEY.get(key)!;
}

export function caseInfoCopyPlaceholders(text: string) {
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1]!);
}

export function validateCaseInfoCopyText(key: string, text: string): string | null {
  if (!isCaseInfoCopyKey(key)) return "沒有這個文案情境";
  const slot = caseInfoCopySlot(key);
  const value = text.replace(/\r\n/g, "\n").trim();
  if (!value) return "請填文字";
  if (value.length > slot.maxLength) return `最多 ${slot.maxLength} 字`;
  if (/<[^>]+>/.test(value)) return "請用純文字，不要加入標籤";
  const found = caseInfoCopyPlaceholders(value);
  const allowed = slot.requiredVars as readonly string[];
  const unknown = found.filter((name) => !allowed.includes(name));
  if (unknown.length) return `未知變數：${unknown.map((name) => `{${name}}`).join("、")}`;
  const missing = slot.requiredVars.filter((name) => !found.includes(name));
  if (missing.length) return `請保留變數：${missing.map((name) => `{${name}}`).join("、")}`;
  return null;
}

export function normalizeCaseInfoCopyOverrides(raw: unknown): Partial<Record<CaseInfoCopyKey, string>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const next: Partial<Record<CaseInfoCopyKey, string>> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isCaseInfoCopyKey(key) || typeof value !== "string") continue;
    if (validateCaseInfoCopyText(key, value)) continue;
    const trimmed = value.replace(/\r\n/g, "\n").trim();
    if (trimmed === caseInfoCopySlot(key).defaultText) continue;
    next[key] = trimmed;
  }
  return next;
}

export function resolveCaseInfoCopies(overrides: unknown): CaseInfoCopyMap {
  const stored = normalizeCaseInfoCopyOverrides(overrides);
  return { ...CASE_INFO_COPY_DEFAULTS, ...stored };
}

export function renderCaseInfoCopy(
  copies: Partial<Record<CaseInfoCopyKey, string>> | null | undefined,
  key: CaseInfoCopyKey,
  vars: Record<string, string | number> = {},
) {
  const slot = caseInfoCopySlot(key);
  const candidate = copies?.[key];
  const template = typeof candidate === "string" && !validateCaseInfoCopyText(key, candidate)
    ? candidate.replace(/\r\n/g, "\n").trim()
    : slot.defaultText;
  return template.replace(PLACEHOLDER, (_, name: string) => {
    const value = vars[name];
    return value === undefined || value === null ? `{${name}}` : String(value);
  });
}
