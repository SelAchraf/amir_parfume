import { describe, expect, it } from "vitest";
import fr from "./locales/fr.json";
import ar from "./locales/ar.json";
import { createI18n } from "./index";
import { makeT, pluralKey, translator } from "./translate";

const keys = (o: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));

// French and Arabic have different plural forms: compare the key without its form.
const base = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, "");

describe("dictionaries", () => {
  // Each page ships one dictionary with no fallback (D-046), so a key missing in one language would show raw.
  it("have exactly the same keys in French and Arabic", () => {
    expect([...new Set(keys(ar).map(base))].sort()).toEqual([...new Set(keys(fr).map(base))].sort());
  });
  it("have every plural form their language uses", () => {
    for (const [lang, d, forms] of [["fr", fr, ["one", "other"]], ["ar", ar, ["zero", "one", "two", "few", "many", "other"]]] as const) {
      const all = keys(d);
      for (const k of new Set(all.filter((x) => base(x) !== x).map(base))) {
        expect(all.filter((x) => base(x) === k).sort(), `${lang} ${k}`).toEqual(forms.map((f) => `${k}_${f}`).sort());
      }
    }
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
  it("agrees nouns with their number, in React and in meta", () => {
    const tf = createI18n("fr", fr).t;
    const ta = createI18n("ar", ar).t;
    expect([0, 1, 2].map((count) => tf("listing.count", { count }))).toEqual(["0 parfum", "1 parfum", "2 parfums"]);
    expect([1, 2, 5, 22, 100].map((count) => ta("listing.count", { count }))).toEqual(["عطر واحد", "عطران", "5 عطور", "22 عطراً", "100 عطر"]);
    expect(makeT(ar)(pluralKey("listing.count", 5, "ar"), { count: 5 })).toBe("5 عطور");
  });
});
