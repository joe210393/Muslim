/** 完課時數證明與報名帶入。類別以課程 wizardCardId 為準，不從課名推測。 */

import { examRosterRoleLabel, requiredExamRolesForCard } from "./exam-roster";
import { TRAINING_CATEGORY_OPTIONS, trainingCategoryLabel } from "./plan-selection-wizard";
import type { CategoryStaffProfile } from "../schemas/organization";

export type HourProofRosterDraft = {
  nameZh: string;
  organizationUnit: string;
  jobTitle: string;
  phone: string;
  email: string;
};

export type HourProofListItem = {
  id: string;
  nameZh: string;
  categoryId: string;
  categoryName: string;
  courseId: string;
  courseTitle: string;
  originalName: string;
};

export function hourProofCategoryOrder(categoryId: string) {
  const index = TRAINING_CATEGORY_OPTIONS.findIndex((item) => item.id === categoryId);
  return index < 0 ? TRAINING_CATEGORY_OPTIONS.length : index;
}

const ROLE_TITLE_KEYS = {
  supervisor: "supervisorTitle",
  liaison: "liaisonTitle",
  kitchenManager: "managerTitle",
  chef: "chefTitle",
  roomManager: "roomManagerTitle",
} as const;

export function completionRosterFromPlanStaff(
  staff: CategoryStaffProfile,
  cardId: string | null | undefined,
  organizationUnit: string,
): HourProofRosterDraft[] {
  const unit = organizationUnit.trim();
  if (!cardId || cardId === "general") return [];
  return requiredExamRolesForCard(cardId).flatMap((role) => {
    const nameZh = String(staff[role.nameKey] ?? "").trim();
    const phone = String(staff[role.phoneKey] ?? "").trim();
    const email = String(staff[role.emailKey] ?? "").trim();
    const titleKey = ROLE_TITLE_KEYS[role.roleKey];
    const jobTitle = String(staff[titleKey] ?? "").trim() || examRosterRoleLabel(role.roleKey, cardId);
    if (!nameZh || !phone || !email || !unit || !jobTitle) return [];
    return [{
      nameZh,
      organizationUnit: unit,
      jobTitle,
      phone,
      email,
    }];
  });
}

export function nomineePersonKey(nameZh: string, email: string) {
  return `${nameZh.trim()}|${email.trim().toLowerCase()}`;
}

export function hourProofCategoryLabel(categoryId: string | null | undefined) {
  return trainingCategoryLabel(categoryId);
}
