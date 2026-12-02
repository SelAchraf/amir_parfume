import { describe, expect, it } from "vitest";
import { isAlgerianMobile, normalizeAlgerianMobile, whatsappLink } from "./phone";

describe("phone (client mirror)", () => {
  it("normalizes valid Algerian mobiles", () => {
    expect(normalizeAlgerianMobile("0540 56 76 53")).toBe("+213540567653");
    expect(normalizeAlgerianMobile("+213 6 12 34 56 78")).toBe("+213612345678");
  });
  it("rejects landlines and malformed numbers", () => {
    expect(isAlgerianMobile("021 23 45 67")).toBe(false);
    expect(isAlgerianMobile("0540")).toBe(false);
  });
  it("builds wa.me links", () => {
    expect(whatsappLink("+213540567653", "Bonjour")).toBe(
      "https://wa.me/213540567653?text=Bonjour",
    );
  });
});
