import { describe, expect, it } from "vitest";
import { noArabic } from "./no-arabic";

describe("noArabic (i18n audit P3)", () => {
  it("flags an empty Arabic field or a French copy, not a number or an empty French one", () => {
    expect(noArabic("Orientaux", "")).toBe(true);
    expect(noArabic("Orientaux", "  ")).toBe(true);
    expect(noArabic("Orientaux", null)).toBe(true);
    expect(noArabic("Orientaux", "Orientaux")).toBe(true);
    expect(noArabic("Orientaux", "عطور شرقية")).toBe(false);
    expect(noArabic("4711", "4711")).toBe(false);
    expect(noArabic("", "")).toBe(false);
    expect(noArabic(null, null)).toBe(false);
  });
});
