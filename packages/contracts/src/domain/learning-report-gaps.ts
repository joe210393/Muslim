/** 未學習回報缺項。只整理既有案件事實，不新增門檻。 */

import { CASE_INFO_COPY_DEFAULTS, renderCaseInfoCopy, type CaseInfoCopyMap } from "./case-info-copy";
import { examRosterRoleLabel } from "./exam-roster";

export type LearningInviteHint = {
  rosterMemberId?: string | null;
  email?: string | null;
  roleKey?: string | null;
  nameZh?: string | null;
  submittedAt?: string | null;
  passed?: boolean | null;
  expiresAt?: string | null;
};

export type LearningRequiredPerson = {
  id?: string | null;
  name?: string | null;
  nameZh?: string | null;
  email?: string | null;
  roleKey?: string | null;
  required?: boolean | null;
};

function trimText(value: string | null | undefined) {
  return (value ?? "").trim();
}

function requiredPeople(roster: LearningRequiredPerson[] | null | undefined) {
  const rows = (roster ?? []).filter((person) => trimText(person.id) || trimText(person.email) || trimText(person.name) || trimText(person.nameZh));
  if (rows.some((person) => person.required === true || (person.roleKey && person.roleKey !== "extra"))) {
    return rows.filter((person) => person.required !== false && person.roleKey !== "extra");
  }
  return rows;
}

function invitesForPerson(person: LearningRequiredPerson, invites: LearningInviteHint[]) {
  const id = trimText(person.id);
  const email = trimText(person.email).toLowerCase();
  return invites.filter((invite) => {
    if (id && trimText(invite.rosterMemberId)) return trimText(invite.rosterMemberId) === id;
    if (email && trimText(invite.email).toLowerCase() === email) return true;
    return false;
  });
}

function personStatus(person: LearningRequiredPerson, invites: LearningInviteHint[], now: number) {
  const rows = invitesForPerson(person, invites);
  if (rows.some((row) => row.passed === true)) return "passed" as const;
  if (rows.length === 0) return "not-invited" as const;
  const latest = [...rows].sort((left, right) => String(right.submittedAt ?? right.expiresAt ?? "").localeCompare(String(left.submittedAt ?? left.expiresAt ?? "")))[0]!;
  if (!latest.submittedAt) {
    const expires = latest.expiresAt ? Date.parse(latest.expiresAt) : NaN;
    if (!Number.isNaN(expires) && expires < now) return "invite-expired" as const;
    return rows.some((row) => row.submittedAt && row.passed === false) ? "retake-pending" as const : "invited-unanswered" as const;
  }
  if (latest.passed === false) {
    const openRetake = rows.some((row) => !row.submittedAt && (!row.expiresAt || Date.parse(row.expiresAt) >= now));
    return openRetake ? "retake-pending" as const : "failed" as const;
  }
  return "invited-unanswered" as const;
}

function personLabel(person: LearningRequiredPerson, cardId?: string | null) {
  const role = examRosterRoleLabel(person.roleKey, cardId);
  const name = trimText(person.nameZh) || trimText(person.name) || trimText(person.email) || "應考人員";
  return `${role} ${name}`.trim();
}

export function learningReportGapLines(input: {
  loadFailed?: boolean;
  loading?: boolean;
  roster?: LearningRequiredPerson[] | null;
  invites?: LearningInviteHint[] | null;
  examRequired?: number | null;
  examPassed?: number | null;
  cardId?: string | null;
  promoPhotoCount?: number | null;
  promoIntroZh?: string | null;
  promoIntroEn?: string | null;
  now?: number;
  copy?: Partial<CaseInfoCopyMap> | null;
}): string[] {
  if (input.loading) return ["正在讀取本案回報條件"];
  if (input.loadFailed) return ["無法讀取本案回報條件，請稍後再試"];
  const copy = input.copy ?? CASE_INFO_COPY_DEFAULTS;
  const lines: string[] = [];
  const required = requiredPeople(input.roster);
  const examRequired = required.length || Math.max(0, input.examRequired ?? 0);
  const invites = input.invites ?? [];
  const now = input.now ?? Date.now();
  const unfinished: string[] = [];
  let passed = 0;
  if (required.length) {
    for (const person of required) {
      const status = personStatus(person, invites, now);
      if (status === "passed") {
        passed += 1;
        continue;
      }
      const who = personLabel(person, input.cardId);
      if (status === "not-invited") unfinished.push(renderCaseInfoCopy(copy, "learning.gapNotInvited", { person: who }));
      else if (status === "invited-unanswered") unfinished.push(renderCaseInfoCopy(copy, "learning.gapUnanswered", { person: who }));
      else if (status === "retake-pending") unfinished.push(renderCaseInfoCopy(copy, "learning.gapRetake", { person: who }));
      else unfinished.push(renderCaseInfoCopy(copy, "learning.gapFailed", { person: who }));
    }
  } else if ((input.examPassed ?? 0) < examRequired) {
    unfinished.push(renderCaseInfoCopy(copy, "learning.gapExamPending"));
    passed = Math.max(0, input.examPassed ?? 0);
  } else {
    passed = Math.max(0, input.examPassed ?? 0);
  }
  if (examRequired > 0 && passed < examRequired) {
    lines.push(`${renderCaseInfoCopy(copy, "learning.gapPassed", { passed, required: examRequired })}${unfinished[0] ?? ""}`.trim());
    lines.push(...unfinished.slice(1));
  }
  const photos = input.promoPhotoCount;
  const photoRequired = 4;
  if (typeof photos === "number") {
    if (photos < photoRequired) {
      lines.push(renderCaseInfoCopy(copy, "learning.gapPhotos", { uploaded: photos, required: photoRequired, missing: photoRequired - photos }));
    }
  }
  const zh = trimText(input.promoIntroZh);
  const en = trimText(input.promoIntroEn);
  if (zh.length < 1 || zh.length > 300) lines.push(renderCaseInfoCopy(copy, "learning.gapIntroZh"));
  if (en.length < 1 || en.length > 300) lines.push(renderCaseInfoCopy(copy, "learning.gapIntroEn"));
  return lines;
}
