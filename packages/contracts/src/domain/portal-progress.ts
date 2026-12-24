/** 業者驗證歷程及同案進度顯示。只改文字，不新增狀態或佇列。 */

export type PortalCaseProgressInput = {
  status?: string | null;
  certificateIssued?: boolean | null;
  certificateNo?: string | null;
  learningReportedAt?: string | null;
};

export function portalCaseIssued(input: PortalCaseProgressInput | null | undefined) {
  return Boolean(input?.certificateIssued === true || input?.certificateNo);
}

/** 業者端進度名稱。管理端繼續用未核複審／未學習／未核證書／已發證。 */
export function applicantCaseProgressLabel(input: PortalCaseProgressInput | null | undefined): string | null {
  if (!input?.status) return null;
  if (portalCaseIssued(input)) return "已核證";
  if (input.status === "SECOND_REVIEW" || input.status === "FINAL_REVIEW") return "未複審";
  if (input.status === "APPROVED") {
    return input.learningReportedAt ? "已學習" : "已複審";
  }
  return null;
}

export const CERTIFICATE_MAILING_NOTICE = "本案已核發驗證證書，近期將寄送至貴單位地址，請留意查收。";

export const LEARNING_GUIDANCE =
  "本案現場查核已通過，請由貴單位承辦窗口依本案應考名單，透過系統發送線上測驗連結給應考人員（每案至多 5 名），並確認必考人員均已通過測驗。請至「基本資料」的「單位資料」填寫宣傳資料，以利核發證書及後續宣傳。完成後請回到「未學習」回報完成。";
