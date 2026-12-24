/** 業者複製本案正式測驗連結時，只判斷既有邀請狀態，不產生權杖。 */

export type QuizCopyInviteHint = {
  submittedAt?: string | Date | null;
  passed?: boolean | null;
  expiresAt?: string | Date | null;
  createdAt?: string | Date | null;
  attemptNo?: number | null;
};

export type QuizCopyLinkAction =
  { kind: "copy" } | { kind: "create"; attemptNo: number } | { kind: "blocked"; reason: string };

function timeValue(value: string | Date | null | undefined) {
  if (value instanceof Date) return value.getTime();
  if (!value) return NaN;
  return Date.parse(String(value));
}

export function quizCopyOpenInvites<T extends QuizCopyInviteHint>(invites: T[], now = Date.now()) {
  return invites.filter((row) => {
    if (row.submittedAt) return false;
    const expires = timeValue(row.expiresAt);
    return !Number.isNaN(expires) && expires >= now;
  });
}

/** 決定複製、建立未寄信邀請，或拒絕。不重開已作答、已通過或仍待補考的初考。 */
export function quizCopyLinkAction(invites: QuizCopyInviteHint[], now = Date.now()): QuizCopyLinkAction {
  if (invites.some((row) => row.passed === true)) {
    return { kind: "blocked", reason: "已通過，不能再複製測驗連結" };
  }
  const open = quizCopyOpenInvites(invites, now);
  if (open.length > 0) return { kind: "copy" };
  if (invites.some((row) => Boolean(row.submittedAt) && row.passed !== true)) {
    return { kind: "blocked", reason: "初考未通過，請先發送補考邀請" };
  }
  if (invites.length === 0) return { kind: "create", attemptNo: 1 };
  const attemptNo = Math.max(0, ...invites.map((row) => row.attemptNo ?? 1)) + 1;
  return { kind: "create", attemptNo };
}

export function latestOpenQuizCopyInvite<T extends QuizCopyInviteHint>(invites: T[], now = Date.now()) {
  return [...quizCopyOpenInvites(invites, now)].sort((left, right) => {
    const attempt = (right.attemptNo ?? 1) - (left.attemptNo ?? 1);
    if (attempt !== 0) return attempt;
    return String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? ""));
  })[0];
}
