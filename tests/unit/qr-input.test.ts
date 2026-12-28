import { describe, expect, it } from "vitest";
import { publicIdFromInput } from "@/lib/qr-input";

describe("QR input for scan and manual entry", () => {
  it.each([
    "ag237qxbkf4m9r2t",
    " AG23 7QXB KF4M 9R2T ",
    "AG23-7QXB-KF4M-9R2T",
    "https://example.com/p/AG23-7QXB-KF4M-9R2T/?source=label#batch",
  ])("accepts %s", (input) => {
    expect(publicIdFromInput(input)).toBe("AG23-7QXB-KF4M-9R2T");
  });
  it.each([
    "",
    "https://example.com/mainapp/batch/AG23-7QXB-KF4M-9R2T",
    "javascript:alert(1)",
    "AG23-7QXB-KF4M-9R2!",
    "AG237QXBKF4M9R2TEXTRA",
  ])("rejects %s without navigating", (input) => expect(publicIdFromInput(input)).toBeNull());
  it("preserves the format accepted by the server for existing demo IDs", () => {
    expect(publicIdFromInput("HT90-4XEI-RM1U-6Y9A")).toBe("HT90-4XEI-RM1U-6Y9A");
  });
});
