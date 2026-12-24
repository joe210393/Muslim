import { ApplicationAction, ApplicationStatus, UserRole } from "@mf/db/enums";

export const REVIEW_RESUME_STATUSES = [
  ApplicationStatus.INITIAL_REVIEW,
  ApplicationStatus.SECOND_REVIEW,
  ApplicationStatus.FINAL_REVIEW,
] as const;

export type ReviewResumeStatus = (typeof REVIEW_RESUME_STATUSES)[number];

export function isReviewResumeStatus(status: ApplicationStatus): status is ReviewResumeStatus {
  return (REVIEW_RESUME_STATUSES as readonly ApplicationStatus[]).includes(status);
}

export type TransitionInput = {
  action: ApplicationAction;
  status: ApplicationStatus;
  resumeStatus: ApplicationStatus | null;
  role: UserRole;
  isAssignee: boolean;
  isSiteReviewer: boolean;
  hasAssignee: boolean;
};

export type TransitionResult =
  | {
      ok: true;
      toStatus: ApplicationStatus;
      nextResumeStatus: ApplicationStatus | null;
    }
  | { ok: false; message: string };

function stageForPermission(input: TransitionInput): ApplicationStatus {
  if (input.status === ApplicationStatus.SUPPLEMENT_REVIEW && input.resumeStatus) return input.resumeStatus;
  return input.status;
}

function canProcessStage(input: TransitionInput): boolean {
  if (input.role === UserRole.ADMIN) return true;
  if (input.role !== UserRole.CASE_OFFICER) return false;
  const stage = stageForPermission(input);
  if (stage === ApplicationStatus.SECOND_REVIEW) return true;
  if (stage === ApplicationStatus.FINAL_REVIEW) return true;
  if (!input.isAssignee) return false;
  return stage === ApplicationStatus.INITIAL_REVIEW || stage === ApplicationStatus.SUBMITTED;
}

export function resolveTransition(input: TransitionInput): TransitionResult {
  if (input.action === ApplicationAction.ASSIGN) {
    return { ok: false, message: "派案不是案件狀態轉移" };
  }

  switch (input.action) {
    case ApplicationAction.SUBMIT:
      if (input.role !== UserRole.APPLICANT) return { ok: false, message: "只有業者可以送件" };
      if (input.status !== ApplicationStatus.DRAFT) {
        return { ok: false, message: "只有草稿可以送件" };
      }
      return {
        ok: true,
        toStatus: ApplicationStatus.SUBMITTED,
        nextResumeStatus: null,
      };
    case ApplicationAction.START_REVIEW:
      if (input.status !== ApplicationStatus.SUBMITTED) {
        return { ok: false, message: "只有已送件案件可以開始初審" };
      }
      if (input.role === UserRole.APPLICANT) return { ok: false, message: "業者不能開始審查" };
      // 尚未承接時，具初審權限的承辦按開始審查即接案；已承接則僅原承辦或管理員可開始。
      if (input.role === UserRole.ADMIN) {
        if (input.hasAssignee && !input.isAssignee) return { ok: false, message: "本案已由其他承辦承接" };
        return { ok: true, toStatus: ApplicationStatus.INITIAL_REVIEW, nextResumeStatus: null };
      }
      if (input.role === UserRole.CASE_OFFICER) {
        if (input.hasAssignee && !input.isAssignee) return { ok: false, message: "本案已由其他承辦承接" };
        return { ok: true, toStatus: ApplicationStatus.INITIAL_REVIEW, nextResumeStatus: null };
      }
      return { ok: false, message: "只有承辦人或管理員可以開始初審" };
    case ApplicationAction.PASS_INITIAL:
      if (input.status !== ApplicationStatus.INITIAL_REVIEW) {
        return { ok: false, message: "目前不是初審階段" };
      }
      if (!canProcessStage(input)) return { ok: false, message: "沒有初審權限" };
      return {
        ok: true,
        toStatus: ApplicationStatus.SECOND_REVIEW,
        nextResumeStatus: null,
      };
    case ApplicationAction.PASS_SECOND:
      if (input.status !== ApplicationStatus.SECOND_REVIEW) {
        return { ok: false, message: "目前不是複審階段" };
      }
      if (!canProcessStage(input)) return { ok: false, message: "沒有複審權限" };
      return {
        ok: true,
        toStatus: ApplicationStatus.FINAL_REVIEW,
        nextResumeStatus: null,
      };
    case ApplicationAction.APPROVE:
      // 流程由有「核定與發證」的承辦執行；管理員可覆寫支援，不是流程必要角色。
      if (input.role !== UserRole.ADMIN && input.role !== UserRole.CASE_OFFICER) {
        return { ok: false, message: "只有承辦或管理員可以核定" };
      }
      if (input.status !== ApplicationStatus.FINAL_REVIEW) {
        return { ok: false, message: "只有待核定案件可以核定" };
      }
      return {
        ok: true,
        toStatus: ApplicationStatus.APPROVED,
        nextResumeStatus: null,
      };
    case ApplicationAction.REQUEST_SUPPLEMENT:
      if (input.status !== ApplicationStatus.SUPPLEMENT_REVIEW && !isReviewResumeStatus(input.status)) {
        return { ok: false, message: "只有審查中或未核補件的案件可以要求補件" };
      }
      if (input.status === ApplicationStatus.SUPPLEMENT_REVIEW && (!input.resumeStatus || !isReviewResumeStatus(input.resumeStatus))) {
        return { ok: false, message: "補件返回階段無效" };
      }
      {
        const source = input.status === ApplicationStatus.SUPPLEMENT_REVIEW ? input.resumeStatus! : input.status;
        if (source === ApplicationStatus.FINAL_REVIEW) {
          if (input.role !== UserRole.ADMIN && input.role !== UserRole.CASE_OFFICER) {
            return { ok: false, message: "待核定階段僅承辦或管理員可要求補件" };
          }
        } else if (!canProcessStage(input)) {
          return { ok: false, message: "沒有要求補件的權限" };
        }
        return {
          ok: true,
          toStatus: ApplicationStatus.NEED_SUPPLEMENT,
          nextResumeStatus: source,
        };
      }
    case ApplicationAction.RESUBMIT:
      if (input.role !== UserRole.APPLICANT) return { ok: false, message: "只有業者可以重新送件" };
      if (input.status !== ApplicationStatus.NEED_SUPPLEMENT) {
        return { ok: false, message: "只有待補件案件可以重新送件" };
      }
      if (!input.resumeStatus || !isReviewResumeStatus(input.resumeStatus)) {
        return { ok: false, message: "補件返回階段無效" };
      }
      return {
        ok: true,
        toStatus: ApplicationStatus.SUPPLEMENT_REVIEW,
        nextResumeStatus: input.resumeStatus,
      };
    case ApplicationAction.ACCEPT_SUPPLEMENT:
      if (input.role === UserRole.APPLICANT) return { ok: false, message: "業者不能核可補件" };
      if (input.status !== ApplicationStatus.SUPPLEMENT_REVIEW) {
        return { ok: false, message: "只有未核補件可以核可" };
      }
      if (!input.resumeStatus || !isReviewResumeStatus(input.resumeStatus)) {
        return { ok: false, message: "補件返回階段無效" };
      }
      if (!canProcessStage(input)) return { ok: false, message: "沒有核可補件的權限" };
      // 05 通過或 09 核可都接回 10／11。初審補件核可不再退回初審。
      const toStatus = input.resumeStatus === ApplicationStatus.INITIAL_REVIEW
        ? ApplicationStatus.SECOND_REVIEW
        : input.resumeStatus;
      return {
        ok: true,
        toStatus,
        nextResumeStatus: null,
      };
    case ApplicationAction.REJECT:
      // 補件中舊案結案仍限管理員支援；審查中退件由有核定權的承辦執行，管理員可覆寫。
      if (input.status === ApplicationStatus.NEED_SUPPLEMENT) {
        if (input.role !== UserRole.ADMIN) return { ok: false, message: "補件中結案僅管理員可退件" };
        return {
          ok: true,
          toStatus: ApplicationStatus.REJECTED,
          nextResumeStatus: null,
        };
      }
      if (input.role !== UserRole.ADMIN && input.role !== UserRole.CASE_OFFICER) {
        return { ok: false, message: "只有承辦或管理員可以退件" };
      }
      if (input.status !== ApplicationStatus.SUPPLEMENT_REVIEW && !isReviewResumeStatus(input.status)) {
        return { ok: false, message: "只有審查中或未核補件的案件可以退件" };
      }
      return {
        ok: true,
        toStatus: ApplicationStatus.REJECTED,
        nextResumeStatus: null,
      };
    default:
      return { ok: false, message: "不支援的動作" };
  }
}

export function commentRequirement(action: ApplicationAction): "public" | "review" | "none" {
  if (
    action === ApplicationAction.REQUEST_SUPPLEMENT ||
    action === ApplicationAction.REJECT
  ) {
    return "public";
  }
  if (action === ApplicationAction.APPROVE) {
    return "none";
  }
  if (
    action === ApplicationAction.PASS_INITIAL
    || action === ApplicationAction.PASS_SECOND
    || action === ApplicationAction.ACCEPT_SUPPLEMENT
  ) {
    return "review";
  }
  return "none";
}

export const applicantEditableStatuses: ApplicationStatus[] = [
  ApplicationStatus.DRAFT,
  ApplicationStatus.NEED_SUPPLEMENT,
];
