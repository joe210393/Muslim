import { describe, expect, it } from "vitest";
import {
  assertQuizCopySiteUrl,
  issueQuizCopyToken,
  quizCopyExpiryMatches,
  readQuizCopyToken,
} from "./quiz-mail-copy-token";

const secret = "test-session-secret-value";
const inviteId = "11111111-1111-4111-8111-111111111111";
const expiresAt = new Date("2026-12-31T00:00:00.000Z");

describe("quiz copy token", () => {
  it("同一邀請可核對替代連結，改一個字即失效", () => {
    const token = issueQuizCopyToken(inviteId, expiresAt, secret);
    expect(readQuizCopyToken(token, secret)).toEqual({
      inviteId,
      exp: Math.floor(expiresAt.getTime() / 1000),
    });
    expect(readQuizCopyToken(`${token}x`, secret)).toBeNull();
    expect(readQuizCopyToken(token, "other-secret-value")).toBeNull();
    expect(quizCopyExpiryMatches(expiresAt, Math.floor(expiresAt.getTime() / 1000))).toBe(true);
  });

  it("非本機拒絕 localhost 與臨時通道", () => {
    expect(() => assertQuizCopySiteUrl("http://127.0.0.1:5173", "staging")).toThrow(/正式網站/);
    expect(() => assertQuizCopySiteUrl("https://demo.trycloudflare.com", "staging")).toThrow(/正式網站/);
    expect(() => assertQuizCopySiteUrl("https://demo.trycloudflare.com", "local")).toThrow(/正式網站/);
    expect(assertQuizCopySiteUrl("https://testhalal.up.railway.app", "staging")).toBe(
      "https://testhalal.up.railway.app",
    );
    expect(assertQuizCopySiteUrl("http://127.0.0.1:5173", "local")).toBe("http://127.0.0.1:5173");
  });
});
