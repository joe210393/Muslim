/** 本案正式考試應考名單：必考人員來自選方案角色，加邀不得取代必考。 */

import type { CategoryStaffProfile } from "../schemas/organization";
import {
  planWizardCardNeedsKitchenStaff,
  planWizardCardNeedsLodgingStaff,
  type ExamRosterMember,
} from "./plan-selection-wizard";
import { TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY } from "./training";

export type { ExamRosterMember };

export const EXAM_ROSTER_ROLE_KEYS = [
  "supervisor",
  "liaison",
  "kitchenManager",
  "chef",
  "roomManager",
  "extra",
] as const;
export type ExamRosterRoleKey = (typeof EXAM_ROSTER_ROLE_KEYS)[number];

export const EXAM_ROSTER_ROLE_LABELS: Record<ExamRosterRoleKey, string> = {
  supervisor: "驗證監督主管",
  liaison: "驗證業務窗口",
  kitchenManager: "廚房主管",
  chef: "廚房廚師",
  roomManager: "客房主管",
  extra: "加邀人員",
};

/** 應考角色顯示名稱。廚房用廚房主管／廚師，餐廳與友善餐廳用餐廳主管／廚師。 */
export function examRosterRoleLabel(roleKey: string | null | undefined, cardId?: string | null): string {
  if (!roleKey) return "歷史名單";
  if (roleKey === "kitchenManager") return cardId === "kitchen" ? "廚房主管" : "餐廳主管";
  if (roleKey === "chef") return cardId === "kitchen" ? "廚房廚師" : "餐廳廚師";
  return EXAM_ROSTER_ROLE_LABELS[roleKey as ExamRosterRoleKey] ?? roleKey;
}

export type RequiredExamRoleSpec = {
  roleKey: Exclude<ExamRosterRoleKey, "extra">;
  nameKey: keyof CategoryStaffProfile;
  phoneKey: keyof CategoryStaffProfile;
  emailKey: keyof CategoryStaffProfile;
};

const SUPERVISOR: RequiredExamRoleSpec = {
  roleKey: "supervisor",
  nameKey: "supervisorName",
  phoneKey: "supervisorPhone",
  emailKey: "supervisorEmail",
};
const LIAISON: RequiredExamRoleSpec = {
  roleKey: "liaison",
  nameKey: "liaisonName",
  phoneKey: "liaisonPhone",
  emailKey: "liaisonEmail",
};
const KITCHEN_MANAGER: RequiredExamRoleSpec = {
  roleKey: "kitchenManager",
  nameKey: "managerName",
  phoneKey: "managerPhone",
  emailKey: "managerEmail",
};
const CHEF: RequiredExamRoleSpec = {
  roleKey: "chef",
  nameKey: "chefName",
  phoneKey: "chefPhone",
  emailKey: "chefEmail",
};
const ROOM_MANAGER: RequiredExamRoleSpec = {
  roleKey: "roomManager",
  nameKey: "roomManagerName",
  phoneKey: "roomManagerPhone",
  emailKey: "roomManagerEmail",
};

/** 各方案必考角色。廚房家族畫面稱廚房主管／廚師，其餘方案只取主管與窗口。旅宿另加客房主管。 */
export function requiredExamRolesForCard(
  cardId: string | null | undefined,
  extras?: { kitchen?: boolean; lodging?: boolean },
): RequiredExamRoleSpec[] {
  const roles = [SUPERVISOR, LIAISON];
  if (extras?.kitchen || (cardId && planWizardCardNeedsKitchenStaff(cardId))) {
    roles.push(KITCHEN_MANAGER, CHEF);
  }
  if (extras?.lodging || (cardId && planWizardCardNeedsLodgingStaff(cardId))) {
    roles.push(ROOM_MANAGER);
  }
  return roles;
}

export function requiredExamRoleTable(): Array<{ cardId: string; requiredRoles: string[]; extraMax: number }> {
  const cards = ["kitchen", "rest", "frest", "hotel", "env", "exp", "shop", "travel", "prod"];
  return cards.map((cardId) => {
    const requiredRoles = requiredExamRolesForCard(cardId).map((role) => examRosterRoleLabel(role.roleKey, cardId));
    return {
      cardId,
      requiredRoles,
      extraMax: Math.max(0, TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY - requiredRoles.length),
    };
  });
}

export function extraInviteQuota(requiredCount: number) {
  return Math.max(0, TRAINING_MAX_QUIZ_INVITES_PER_CATEGORY - requiredCount);
}

function staffText(staff: CategoryStaffProfile, key: keyof CategoryStaffProfile) {
  const value = staff[key];
  return typeof value === "string" ? value.trim() : "";
}

/** 比對信箱：去首尾空白、忽略大小寫。不刪點號、加號或其他合法字元。 */
export function normalizeRosterEmail(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

export function duplicateRosterEmailIssues(
  members: Array<{ email?: string | null; roleKey?: string | null }>,
  cardId?: string | null,
) {
  const seen = new Map<string, string>();
  const issues: Array<{ email: string; roleKey: string; priorRoleKey: string; message: string }> = [];
  for (const member of members) {
    const email = normalizeRosterEmail(member.email);
    if (!email) continue;
    const roleKey = (member.roleKey ?? "").trim() || "supervisor";
    const prior = seen.get(email);
    if (prior) {
      issues.push({
        email,
        roleKey,
        priorRoleKey: prior,
        message: `此信箱已用於${examRosterRoleLabel(prior, cardId)}，請填寫不同的信箱。`,
      });
    } else {
      seen.set(email, roleKey);
    }
  }
  return issues;
}

export function staffDuplicateEmailIssues(
  staff: CategoryStaffProfile,
  cardId: string | null | undefined,
  extras?: { kitchen?: boolean; lodging?: boolean },
) {
  return duplicateRosterEmailIssues(buildRequiredExamRoster(staff, cardId, () => "check", extras), cardId);
}

/** 人員資料覆寫同一角色欄位時，保留既有 roster id，只更新姓名、電話、信箱。 */
export function syncRequiredRosterFromStaff(
  existing: ExamRosterMember[],
  staff: CategoryStaffProfile,
  cardId: string | null | undefined,
  extras?: { kitchen?: boolean; lodging?: boolean },
): ExamRosterMember[] {
  const requiredExisting = requiredRosterMembers(existing);
  return requiredExamRolesForCard(cardId, extras).map((role) => {
    const prior = requiredExisting.find((member) => member.roleKey === role.roleKey);
    return {
      id: prior?.id,
      name: staffText(staff, role.nameKey),
      contact: staffText(staff, role.phoneKey),
      email: normalizeRosterEmail(staffText(staff, role.emailKey)),
      roleKey: role.roleKey,
      required: true,
    };
  });
}

export function buildRequiredExamRoster(
  staff: CategoryStaffProfile,
  cardId: string | null | undefined,
  makeId: () => string,
  extras?: { kitchen?: boolean; lodging?: boolean },
): ExamRosterMember[] {
  return requiredExamRolesForCard(cardId, extras).map((role) => ({
    id: makeId(),
    name: staffText(staff, role.nameKey),
    contact: staffText(staff, role.phoneKey),
    email: normalizeRosterEmail(staffText(staff, role.emailKey)),
    roleKey: role.roleKey,
    required: true,
  }));
}

export function rosterMemberKey(member: { id?: string | null; email?: string | null; name?: string | null; roleKey?: string | null }) {
  const id = (member.id ?? "").trim();
  if (id) return `id:${id}`;
  const role = (member.roleKey ?? "").trim();
  const email = (member.email ?? "").trim().toLowerCase();
  const name = (member.name ?? "").trim();
  if (role && email) return `role:${role}:${email}:${name}`;
  if (email && name) return `email-name:${email}:${name}`;
  if (email) return `email:${email}`;
  return name ? `name:${name}` : "";
}

export function invitePersonKey(invite: {
  rosterMemberId?: string | null;
  recipientEmail?: string | null;
  nameZh?: string | null;
  roleKey?: string | null;
}) {
  const id = (invite.rosterMemberId ?? "").trim();
  if (id) return `id:${id}`;
  return rosterMemberKey({
    email: invite.recipientEmail,
    name: invite.nameZh,
    roleKey: invite.roleKey,
  });
}

export function rosterHasStableIds(roster: Array<{ id?: string | null }> | null | undefined) {
  return Boolean(roster?.length && roster.every((member) => Boolean(member.id?.trim())));
}

export function findInvitesForMember<T extends {
  rosterMemberId?: string | null;
  recipientEmail: string;
  nameZh?: string | null;
  roleKey?: string | null;
}>(invites: T[], member: ExamRosterMember, roster: ExamRosterMember[]): T[] {
  if (member.id) {
    const byId = invites.filter((row) => row.rosterMemberId === member.id);
    if (byId.length) return byId;
  }
  // 舊案沒有人員識別時，才用 Email 對歷史邀請；新案同信箱不同人不可併。
  if (!rosterHasStableIds(roster)) {
    const email = member.email.trim().toLowerCase();
    return invites.filter((row) => !row.rosterMemberId && row.recipientEmail.trim().toLowerCase() === email);
  }
  return [];
}

export function latestInviteForMember<T extends { createdAt?: string | Date | null }>(rows: T[]): T | undefined {
  return [...rows].sort((left, right) => String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? "")))[0];
}

export function requiredRosterMembers(roster: ExamRosterMember[] | null | undefined) {
  const rows = roster ?? [];
  if (rows.some((member) => member.required === true || (member.roleKey && member.roleKey !== "extra"))) {
    return rows.filter((member) => member.required !== false && member.roleKey !== "extra");
  }
  return rows;
}

export function extraRosterMembers(roster: ExamRosterMember[] | null | undefined) {
  return (roster ?? []).filter((member) => member.required === false || member.roleKey === "extra");
}

export function dualRoleConflicts(roster: ExamRosterMember[], cardId?: string | null) {
  return duplicateRosterEmailIssues(roster, cardId).map((issue) => (
    `${examRosterRoleLabel(issue.priorRoleKey, cardId)}／${examRosterRoleLabel(issue.roleKey, cardId)}`
  ));
}

export function examRosterDiscrepancy(input: {
  cardId?: string | null;
  staff?: CategoryStaffProfile | null;
  examRoster?: ExamRosterMember[] | null;
}) {
  const required = input.staff ? buildRequiredExamRoster(input.staff, input.cardId, () => "derived") : [];
  const roster = input.examRoster ?? [];
  const requiredNames = required.map((member) => `${member.roleKey}:${member.name}:${member.email}`);
  const rosterNames = roster.map((member) => `${member.roleKey ?? "legacy"}:${member.name}:${member.email.trim().toLowerCase()}`);
  const missingRequired = required.filter((need) => !roster.some((member) => (
    (member.roleKey && member.roleKey === need.roleKey)
    || (member.name.trim() === need.name && member.email.trim().toLowerCase() === need.email)
  )));
  return {
    requiredCount: required.length,
    rosterCount: roster.length,
    missingRequired: missingRequired.map((member) => `${examRosterRoleLabel(member.roleKey ?? "supervisor", input.cardId)} ${member.name}`),
    rosterDiffers: requiredNames.join("|") !== rosterNames.join("|") && roster.length > 0,
    dualRoleConflicts: dualRoleConflicts(required, input.cardId),
  };
}
