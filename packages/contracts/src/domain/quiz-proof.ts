/** 正式驗證測驗個人證明。只列已核發且有原檔的案件測驗，不含一般課程完課證明。 */

import { hourProofCategoryOrder } from "./hour-proof";
import { planWizardCardById, trainingCategoryLabel } from "./plan-selection-wizard";

export type QuizProofListItem = {
  id: string;
  nameZh: string;
  categoryId: string;
  categoryName: string;
  originalName: string;
};

export function quizProofCategoryOrder(categoryId: string) {
  return hourProofCategoryOrder(categoryId);
}

export function quizProofCategoryName(categoryId: string | null | undefined) {
  const id = categoryId?.trim() || "";
  return planWizardCardById(id)?.name ?? trainingCategoryLabel(id);
}

/** 以本案應考識別對名單姓名。沒有識別時只用邀請當時姓名，不用 Email 配對。 */
export function quizProofDisplayName(input: {
  rosterMemberId?: string | null;
  nameZh: string;
  roster: Array<{ id?: string; name: string }>;
}) {
  if (input.rosterMemberId) {
    const hit = input.roster.find((member) => member.id === input.rosterMemberId);
    if (hit?.name.trim()) return hit.name.trim();
  }
  return input.nameZh;
}

export function quizProofDedupeKey(input: {
  id: string;
  paymentId?: string | null;
  rosterMemberId?: string | null;
  track: string;
}) {
  if (input.paymentId && input.rosterMemberId) {
    return `${input.paymentId}:${input.rosterMemberId}:${input.track}`;
  }
  return input.id;
}
