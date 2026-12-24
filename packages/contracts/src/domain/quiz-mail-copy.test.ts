import { describe, expect, it } from "vitest";
import { latestOpenQuizCopyInvite, quizCopyLinkAction } from "./quiz-mail-copy";

const future = new Date(Date.now() + 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();

describe("quizCopyLinkAction", () => {
  it("尚未邀請時建立第一次邀請", () => {
    expect(quizCopyLinkAction([])).toEqual({ kind: "create", attemptNo: 1 });
  });

  it("有效未作答邀請只複製，不增加考次", () => {
    expect(quizCopyLinkAction([{ expiresAt: future, attemptNo: 1, createdAt: future }])).toEqual({
      kind: "copy",
    });
  });

  it("初考未過且尚未開補考時拒絕", () => {
    expect(
      quizCopyLinkAction([{ submittedAt: past, passed: false, expiresAt: future, attemptNo: 1 }]),
    ).toMatchObject({ kind: "blocked" });
  });

  it("已有有效補考時只複製", () => {
    expect(
      quizCopyLinkAction([
        { submittedAt: past, passed: false, expiresAt: future, attemptNo: 1, createdAt: "2026-01-01" },
        { expiresAt: future, attemptNo: 2, createdAt: "2026-01-02" },
      ]),
    ).toEqual({ kind: "copy" });
  });

  it("已通過後拒絕", () => {
    expect(quizCopyLinkAction([{ submittedAt: past, passed: true, expiresAt: future }])).toMatchObject({
      kind: "blocked",
    });
  });

  it("過期未作答可建立下一次，不沿用失效連結", () => {
    expect(quizCopyLinkAction([{ expiresAt: past, attemptNo: 1 }])).toEqual({ kind: "create", attemptNo: 2 });
  });

  it("複製時取最新有效考次", () => {
    const latest = latestOpenQuizCopyInvite([
      { expiresAt: future, attemptNo: 1, createdAt: "2026-01-01T00:00:00.000Z" },
      { expiresAt: future, attemptNo: 2, createdAt: "2026-01-03T00:00:00.000Z" },
      {
        submittedAt: past,
        passed: false,
        expiresAt: future,
        attemptNo: 1,
        createdAt: "2026-01-02T00:00:00.000Z",
      },
    ]);
    expect(latest?.attemptNo).toBe(2);
  });
});
