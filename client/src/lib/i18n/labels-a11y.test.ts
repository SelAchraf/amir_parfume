import { describe, expect, it } from "vitest";
import { createI18n } from "./index";
import ar from "./locales/ar.json";
import fr from "./locales/fr.json";

// WCAG 2.5.3 (a11y audit A5): the cart button shows its count as a figure, so its name must hold that figure
// for every count a badge shows, in every Arabic plural form (one and two were spelled out).
describe("cart button name holds the badge's figure", () => {
  const i18n = { fr: createI18n("fr", fr), ar: createI18n("ar", ar) };
  for (const lang of ["fr", "ar"] as const) {
    it.each([1, 2, 3, 10, 11, 25, 100, 101])(`${lang}: %i`, (count) => {
      expect(i18n[lang].t("nav.cartCount", { count })).toContain(String(count));
    });
  }
});
