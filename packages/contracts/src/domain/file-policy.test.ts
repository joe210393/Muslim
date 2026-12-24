import { describe, expect, it } from "vitest";
import { detectAttachmentSignature, detectFileSignature, pdfHasPageObject, pdfLooksOpenable } from "./file-policy";

describe("detectAttachmentSignature", () => {
  it("accepts a pdf and an mp4 without treating the video as a document signature", () => {
    const pdf = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    const mp4 = new Uint8Array(12);
    mp4.set([0x66, 0x74, 0x79, 0x70], 4);
    expect(detectAttachmentSignature(pdf)).toBe("application/pdf");
    expect(detectFileSignature(mp4)).toBeNull();
    expect(detectAttachmentSignature(mp4)).toBe("video/mp4");
  });

  it("rejects a pdf stub that has no page object", () => {
    const stub = new TextEncoder().encode("%PDF-1.4\n1 0 obj<</Length 11>>stream\nreceipt-112\nendstream\nendobj\ntrailer<<>>\n%%EOF\n");
    const page = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
    expect(detectFileSignature(stub)).toBe("application/pdf");
    expect(pdfHasPageObject(stub)).toBe(false);
    expect(pdfHasPageObject(page)).toBe(true);
    expect(pdfLooksOpenable(stub)).toBe(false);
    expect(pdfLooksOpenable(page)).toBe(true);
    const imagePdf = new TextEncoder().encode(`%PDF-1.7\n4 0 obj\n<< /Type /XObject /Subtype /Image >>\nendobj\ntrailer\n<< /Root 1 0 R >>\nstartxref\n0\n%%EOF\n${" ".repeat(400)}`);
    expect(pdfHasPageObject(imagePdf)).toBe(false);
    expect(pdfLooksOpenable(imagePdf)).toBe(true);
  });
});
