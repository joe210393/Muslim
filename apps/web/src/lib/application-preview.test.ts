import { describe, expect, it } from "vitest";
import { applicationAttachmentsMatch, applicationContentFingerprint } from "./application-steps";

const base = {
  organizationName: "示範業者",
  taxId: "12345678",
  contactName: "林書宏",
  contactPhone: "0912000001",
  contactEmail: "a@example.test",
  organizationAddress: "台北市",
  businessRegistrationName: "示範業者",
  businessRegistrationAddress: "台北市",
  siteName: "示範店",
  siteAddress: "台北市",
  applicationDescription: "說明",
  formData: { mealBreakfast: true },
  attachments: [
    { id: "att-2", fileId: "file-2", requirementKey: "photo_b", capturedOnSite: false },
    { id: "att-1", fileId: "file-1", requirementKey: "photo_a", capturedOnSite: false },
  ],
};

describe("application preview fingerprint", () => {
  it("keeps the same fingerprint when only version or attachment order changes", () => {
    const first = applicationContentFingerprint(base as never);
    const reordered = applicationContentFingerprint({
      ...base,
      attachments: [...base.attachments].reverse(),
    } as never);
    expect(reordered).toBe(first);
    expect(applicationAttachmentsMatch(base.attachments as never, [...base.attachments].reverse() as never)).toBe(true);
  });

  it("changes when a photo file is replaced", () => {
    const first = applicationContentFingerprint(base as never);
    const changed = applicationContentFingerprint({
      ...base,
      attachments: [
        { id: "att-2", fileId: "file-9", requirementKey: "photo_b", capturedOnSite: false },
        base.attachments[1],
      ],
    } as never);
    expect(changed).not.toBe(first);
  });
});
