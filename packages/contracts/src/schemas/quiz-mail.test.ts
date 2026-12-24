import { describe, expect, it } from "vitest";
import { quizMailInviteSendSchema } from "./training";

describe("quizMailInviteSendSchema", () => {
  it("仍接受管理端通識測驗自訂題數", () => {
    const parsed = quizMailInviteSendSchema.parse({
      emails: ["student@example.test"],
      drawCount: 10,
      passCount: 8,
      wizardCardId: "general",
      track: "BASIC",
    });
    expect(parsed.drawCount).toBe(10);
    expect(parsed.wizardCardId).toBe("general");
  });

  it("業者可不送類別與題數，交由後端綁方案與政策", () => {
    const parsed = quizMailInviteSendSchema.parse({
      emails: ["staff@example.test"],
      track: "ADVANCED",
    });
    expect(parsed.emails).toEqual(["staff@example.test"]);
    expect(parsed.wizardCardId).toBeUndefined();
    expect(parsed.drawCount).toBeUndefined();
  });

  it("業者可省略 Email，交由後端改用本案應考名單", () => {
    const parsed = quizMailInviteSendSchema.parse({
      paymentId: "11111111-1111-4111-8111-111111111111",
      track: "BASIC",
    });
    expect(parsed.emails).toEqual([]);
    expect(parsed.paymentId).toBe("11111111-1111-4111-8111-111111111111");
  });
});
