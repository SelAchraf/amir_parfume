import { describe, expect, it } from "vitest";
import { formatAlgerianMobile as sharedFormat, isAlgerianMobile, normalizeAlgerianMobile } from "@shared/rules.js";
import { formatAlgerianMobile, whatsappLink } from "./phone";

describe("phone", () => {
  it("normalizes valid Algerian mobiles (shared rule)", () => {
    expect(normalizeAlgerianMobile("0540 56 76 53")).toBe("+213540567653");
    expect(normalizeAlgerianMobile("+213 6 12 34 56 78")).toBe("+213612345678");
  });
  it("rejects landlines and malformed numbers", () => {
    expect(isAlgerianMobile("021 23 45 67")).toBe(false);
    expect(isAlgerianMobile("0540")).toBe(false);
  });
  it("builds wa.me links", () => {
    expect(whatsappLink("+213540567653", "Bonjour")).toBe("https://wa.me/213540567653?text=Bonjour");
  });
  // The display copy stays local so every page does not load the rules chunk; it must read the same.
  it.each(["+213540567653", "+213661234567", "+33612345678", "0661"])("formats %s as the shared rule does", (n) => {
    expect(formatAlgerianMobile(n)).toBe(sharedFormat(n));
  });
});
