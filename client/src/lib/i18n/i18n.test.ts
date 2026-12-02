import { describe, expect, it } from "vitest";
import fr from "./locales/fr.json";
import ar from "./locales/ar.json";
import { createI18n } from "./index";
import { makeT, translator } from "./translate";

const keys = (o: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));

describe("dictionaries", () => {
  // Each page ships one dictionary with no fallback (D-046), so a key missing in one language would show raw.
  it("have exactly the same keys in French and Arabic", () => {
    expect(keys(ar).sort()).toEqual(keys(fr).sort());
  });
  it("have no empty strings", () => {
    for (const [lang, d] of [["fr", fr], ["ar", ar]] as const) {
      const empty = keys(d).filter((k) => makeT(d)(k) === "");
      expect(empty, lang).toEqual([]);
    }
  });
});

describe("translators", () => {
  it("serves one language per instance", () => {
    const i = createI18n("ar", ar);
    expect(i.t("nav.skip")).toBe(makeT(ar)("nav.skip"));
    expect(i.hasResourceBundle("fr", "translation")).toBe(false);
  });
  it("reads the dictionary from the locale boundary's handle in meta functions", () => {
    const t = translator([undefined, { handle: { dict: { cart: { title: "السلة" } } } }, { handle: {} }]);
    expect(t("cart.title")).toBe("السلة");
    expect(t("missing.key")).toBe("missing.key");
    expect(makeT({ a: "{{n}} articles" })("a", { n: 3 })).toBe("3 articles");
  });
});
