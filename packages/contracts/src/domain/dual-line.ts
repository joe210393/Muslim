/** 申請線與合約線並行。合約核定只作為核發證書條件，不阻擋複審、學習或正式考試。 */

export function contractAllowsIssuance(status: string | null | undefined): boolean {
  return status === "SIGNED" || status === "RENEWED";
}

/** 舊名保留給發證判斷。未簽約不是複審或考試異常。 */
export function contractAllowsSiteReview(status: string | null | undefined): boolean {
  return contractAllowsIssuance(status) || status === "NOT_RENEWED";
}

export function caseContractStatus(
  contractStatus: string | null | undefined,
  fallback?: string | null,
): string | null {
  return contractStatus ?? fallback ?? null;
}

/** 初審已通過，進入或完成現場查核的申請狀態。 */
export function applicationPassedInitial(status: string | null | undefined): boolean {
  return status === "SECOND_REVIEW" || status === "FINAL_REVIEW" || status === "APPROVED";
}

export function caseReadyForSecondReviewWork(input: {
  applicationStatus?: string | null;
  contractStatus?: string | null;
}): boolean {
  return input.applicationStatus === "SECOND_REVIEW";
}

export function caseReadyForSecondReviewApproval(input: {
  applicationStatus?: string | null;
  contractStatus?: string | null;
}): boolean {
  return input.applicationStatus === "FINAL_REVIEW";
}

/** 11 正式通過＝APPROVED。FINAL_REVIEW 仍是 11 未完成，不能開正式考試或未學習。 */
export function caseReadyForOfficialExam(input: {
  applicationStatus?: string | null;
  contractStatus?: string | null;
}): boolean {
  return input.applicationStatus === "APPROVED";
}

/** 業者只能看已核定或已退件後公布的本次查核結果；核定前草稿不外露。 */
export function siteResultPublishedToApplicant(status: string | null | undefined): boolean {
  return status === "APPROVED" || status === "REJECTED";
}

/** 未簽約與複審並行是正常流程，不再標前置異常。 */
export function caseDualLineAnomaly(_input: {
  applicationStatus?: string | null;
  contractStatus?: string | null;
}): boolean {
  return false;
}

export function officialExamBlockReason(input: {
  applicationStatus?: string | null;
  contractStatus?: string | null;
}): string | null {
  if (!input.applicationStatus) return "本案尚未建立申請，不能邀請正式考試";
  if (input.applicationStatus === "DRAFT") return "本案申請尚未送出，不能邀請正式考試";
  if (input.applicationStatus === "SUBMITTED" || input.applicationStatus === "INITIAL_REVIEW") {
    return "正式驗證考試須等初審通過後才能邀請";
  }
  if (input.applicationStatus === "NEED_SUPPLEMENT" || input.applicationStatus === "SUPPLEMENT_REVIEW") {
    return "本案正在補件，不能邀請正式考試";
  }
  if (input.applicationStatus === "SECOND_REVIEW") {
    return "正式驗證考試須等現場查核正式通過後才能邀請";
  }
  if (input.applicationStatus === "FINAL_REVIEW") {
    return "查核結果尚未正式通過，不能邀請正式考試";
  }
  if (input.applicationStatus !== "APPROVED") {
    return "正式驗證考試須等現場查核正式通過後才能邀請";
  }
  return null;
}

export function caseInLearningQueue(input: {
  applicationStatus?: string | null;
  certified?: boolean;
  learningComplete?: boolean | null;
  learningReportedAt?: string | null;
}): boolean {
  if (input.applicationStatus !== "APPROVED" || input.certified) return false;
  if (input.learningReportedAt && input.learningComplete === true) return false;
  return true;
}

export function caseInCertificateReview(input: {
  applicationStatus?: string | null;
  certified?: boolean;
  learningReportedAt?: string | null;
  learningComplete?: boolean | null;
}): boolean {
  return input.applicationStatus === "APPROVED"
    && !input.certified
    && Boolean(input.learningReportedAt)
    && input.learningComplete === true;
}
