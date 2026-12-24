import { ApplicationStatus, UserRole } from "@mf/db/enums";

export type Actor = {
  id: string;
  role: UserRole;
  organizationId: string | null;
  isActive: boolean;
};

export type ApplicationAccess = {
  organizationId: string;
  assignedToId: string | null;
  siteReviewerId?: string | null;
  status: ApplicationStatus;
  resumeStatus?: ApplicationStatus | null;
};

export const rolePermissions = {
  [UserRole.APPLICANT]: {
    manageOwnOrganization: true,
    createDraft: true,
    reviewCases: false,
    finalDecision: false,
    assignCases: false,
    manageCourses: false,
    recordAttendance: false,
    manageUsers: false,
    viewAllOrganizations: false,
    viewAudit: false,
    importData: false,
  },
  [UserRole.CASE_OFFICER]: {
    manageOwnOrganization: false,
    createDraft: false,
    reviewCases: true,
    /** 實際核定／發證仍依 applications.decide 功能鍵；管理員另可覆寫。 */
    finalDecision: true,
    assignCases: false,
    manageCourses: true,
    recordAttendance: true,
    manageUsers: false,
    viewAllOrganizations: false,
    viewAudit: false,
    importData: false,
  },
  [UserRole.ADMIN]: {
    manageOwnOrganization: false,
    createDraft: false,
    reviewCases: true,
    finalDecision: true,
    assignCases: true,
    manageCourses: true,
    recordAttendance: true,
    manageUsers: true,
    viewAllOrganizations: true,
    viewAudit: true,
    importData: true,
  },
} as const;

export function canViewApplication(actor: Actor, application: ApplicationAccess): boolean {
  if (!actor.isActive) return false;
  // 管理員：不必被派案，隨時可看／改任一案。
  if (actor.role === UserRole.ADMIN) return true;
  if (actor.role === UserRole.APPLICANT) {
    return actor.organizationId !== null && actor.organizationId === application.organizationId;
  }
  // 承辦可查看已送件案件事實；能不能改仍看承接與階段權限。草稿不開放給其他承辦。
  if (actor.role === UserRole.CASE_OFFICER) {
    return application.status !== ApplicationStatus.DRAFT;
  }
  return false;
}

export function canEditApplicationContent(actor: Actor, application: ApplicationAccess): boolean {
  if (actor.role !== UserRole.APPLICANT) return false;
  if (!canViewApplication(actor, application)) return false;
  return (
    application.status === ApplicationStatus.DRAFT ||
    application.status === ApplicationStatus.NEED_SUPPLEMENT
  );
}

export function canDownloadApplicationFile(actor: Actor, application: ApplicationAccess): boolean {
  return canViewApplication(actor, application);
}

export function homePathForRole(role: UserRole): string {
  if (role === UserRole.APPLICANT) return "/portal";
  return "/admin";
}
