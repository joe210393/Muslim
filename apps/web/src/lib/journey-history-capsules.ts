/**
 * 業者端案件卡「案件狀態」彩色進度條。
 * 只組合八格顯示，不改共用階段判斷，也不供管理端使用。
 */

export const JOURNEY_HISTORY_CAPSULES = [
  "確認中",
  "已付款",
  "已送件",
  "已初審",
  "已複審",
  "已學習",
  "已核證",
  "待續約",
] as const;

export type JourneyHistoryCapsuleInput = {
  stageIndex: number;
  status?: string | null;
  learningReportedAt?: string | null;
  certificateIssued?: boolean | null;
  renewalOutcome?: string | null;
};

export function journeyHistoryCapsuleLabels(renewalOutcome?: string | null): string[] {
  if (renewalOutcome === "COMPLETED") return [...JOURNEY_HISTORY_CAPSULES, "已完成續約"];
  if (renewalOutcome === "DECLINED") return [...JOURNEY_HISTORY_CAPSULES, "未完成續約"];
  return [...JOURNEY_HISTORY_CAPSULES];
}

/** 前四格與待續約沿用原六格索引；中間三格只讀本案核定、回報、核發事實。 */
export function journeyHistoryCapsuleDone(input: JourneyHistoryCapsuleInput): boolean[] {
  const approved = input.status === "APPROVED";
  const learned = Boolean(input.learningReportedAt);
  const issued = input.certificateIssued === true;
  const done = [
    input.stageIndex >= 0,
    input.stageIndex >= 1,
    input.stageIndex >= 2,
    input.stageIndex >= 3,
    approved,
    learned,
    issued,
    input.stageIndex >= 5,
  ];
  if (input.renewalOutcome === "COMPLETED" || input.renewalOutcome === "DECLINED") {
    done.push(input.stageIndex >= 6);
  }
  return done;
}
