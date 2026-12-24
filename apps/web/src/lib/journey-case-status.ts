/**
 * 業者端案件卡「案件狀態」文字。
 * 只讀本案既有事實，不寫回、不改佇列、不改共用階段判斷。
 */

export type JourneyCaseStatusInput = {
  status?: string | null;
  certificateIssued?: boolean | null;
  learningReportedAt?: string | null;
  renewalOutcome?: string | null;
  successorApplicationNo?: string | null;
};

const SPECIAL_HEADLINES = [
  "未補件（現場查核退回，請修正後重送）",
  "未補件（核定前退回，請修正後重送）",
  "未補件（初審退回，請修正後重送）",
  "補件已送出，等待承辦核對",
  "未成立",
  "已完成續約",
  "未完成續約",
  "待續約（續約進行中）",
  "確認中（未核案件）",
  "未付款",
  "已付款",
];

export function journeyIssuedFact(input: JourneyCaseStatusInput | null | undefined) {
  return input?.certificateIssued === true;
}

/** 展開區案件狀態。特殊既有顯示優先；一般案件依核發、回報、正式核定。 */
export function journeyExpandedCaseStatus(
  input: JourneyCaseStatusInput | null | undefined,
  existingHeadline: string,
): string {
  if (!input?.status) return existingHeadline;
  if (SPECIAL_HEADLINES.some((label) => existingHeadline === label || existingHeadline.startsWith("已完成續約"))) {
    return existingHeadline;
  }
  if (input.renewalOutcome === "IN_PROGRESS") return "待續約（續約進行中）";
  if (input.renewalOutcome === "DECLINED") return "未完成續約";
  if (input.renewalOutcome === "COMPLETED") {
    return input.successorApplicationNo
      ? `已完成續約（後續案件 ${input.successorApplicationNo}）`
      : "已完成續約";
  }
  if (input.status === "NEED_SUPPLEMENT" || input.status === "SUPPLEMENT_REVIEW" || input.status === "REJECTED") {
    return existingHeadline;
  }
  if (input.status === "SECOND_REVIEW" || input.status === "FINAL_REVIEW") {
    return "未複審";
  }
  if (journeyIssuedFact(input)) return "已核證";
  if (input.status === "APPROVED") {
    return input.learningReportedAt ? "已學習" : "已複審";
  }
  return existingHeadline;
}
