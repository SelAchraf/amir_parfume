import { describe, expect, it } from "vitest";
import fr from "./locales/fr.json";
import ar from "./locales/ar.json";
import { createI18n } from "./index";
import { deliveryDays, makeT, pluralKey, translator } from "./translate";
import { unusedKeys } from "./key-usage.test-util";
import { RETIRED_STOREFRONT, retiredWordsIn } from "./glossary.test-util";
import { frenchDict } from "~/lib/i18n/french";

const keys = (o: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));

// French and Arabic have different plural forms: compare the key without its form.
const base = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, "");

/** Arabic plural forms left out because they read exactly as « _other » (« من {{count}} إلى {{max}} »). */
const SAME_AS_OTHER: Record<string, readonly string[]> = { "delay.range": ["zero", "few", "many"] };

describe("dictionaries", () => {
  // Each page ships one dictionary with no fallback (D-046), so a key missing in one language would show raw.
  it("have exactly the same keys in French and Arabic", () => {
    expect([...new Set(keys(ar).map(base))].sort()).toEqual([...new Set(keys(fr).map(base))].sort());
  });
  it("have every plural form their language uses", () => {
    for (const [lang, d, forms] of [["fr", fr, ["one", "other"]], ["ar", ar, ["zero", "one", "two", "few", "many", "other"]]] as const) {
      const all = keys(d);
      for (const k of new Set(all.filter((x) => base(x) !== x).map(base))) {
        // « _zero » is i18next's own case for 0 in any language (« le jour même »), so French may add it.
        const own = all.filter((x) => base(x) === k && !(lang === "fr" && x === `${k}_zero`));
        // i18next falls back to « _other »: a set may leave out forms identical to it, if listed here (JS budget).
        const shared = lang === "ar" && SAME_AS_OTHER[k];
        expect(own.sort(), `${lang} ${k}`).toEqual(forms.filter((f) => !(shared && shared.includes(f))).map((f) => `${k}_${f}`).sort());
      }
    }
  });
  it("have no empty strings", () => {
    for (const [lang, d] of [["fr", fr], ["ar", ar]] as const) {
      const empty = keys(d).filter((k) => makeT(d)(k) === "");
      expect(empty, lang).toEqual([]);
    }
  });
  // A key nobody reads is a string nobody reviews (i18n audit I12).
  it("have no key the code never uses", () => {
    expect(unusedKeys(fr)).toEqual([]);
  });
  // One word per concept (docs/GLOSSARY.md, P2).
  it("use the glossary's Arabic words", () => {
    expect(retiredWordsIn(ar, RETIRED_STOREFRONT)).toEqual([]);
    expect(retiredWordsIn({ a: "اختر حسب الفلاتر" }, RETIRED_STOREFRONT)).toEqual(["a: الفلاتر → عوامل التصفية"]);
  });
  // « عطور رجالي » broke agreement: each gender has its own phrase (I1).
  it("name every gender listing in a phrase of its own", () => {
    for (const [lang, d] of [["fr", fr], ["ar", ar]] as const)
      for (const k of ["listing.titleGender", "search.scopeGender"])
        for (const g of ["HOMME", "FEMME", "MIXTE"]) expect(makeT(d)(`${k}.${g}`), `${lang} ${k}.${g}`).not.toBe(`${k}.${g}`);
    expect(["HOMME", "FEMME", "MIXTE"].map((g) => makeT(ar)(`listing.titleGender.${g}`))).toEqual(["عطور رجالية", "عطور نسائية", "عطور للجنسين"]);
  });
});

describe("delivery delay", () => {
  const plain = (lng: "fr" | "ar", d: typeof fr) => {
    const t = createI18n(lng, d).t;
    return (k: string, o?: Record<string, unknown>) => String(t(k, o ?? {}));
  };
  const ta = plain("ar", ar);
  const tf = plain("fr", fr);
  it("agrees with the longest delay in Arabic", () => {
    expect(deliveryDays(ta, 1, 2)).toBe("من يوم إلى يومين");
    expect(deliveryDays(ta, 2, 3)).toBe("من يومين إلى 3 أيام");
    expect(deliveryDays(ta, 1, 3)).toBe("من يوم إلى 3 أيام");
    expect(deliveryDays(ta, 3, 6)).toBe("من 3 إلى 6 أيام");
    expect(deliveryDays(ta, 0, 2)).toBe("من 0 إلى يومين");
    expect(deliveryDays(ta, 12, 15)).toBe("من 12 إلى 15 يوماً");
    expect(deliveryDays(ta, 5, 12)).toBe("من 5 إلى 12 يوماً");
    expect(deliveryDays(ta, 2, 2)).toBe("يومين");
    expect(deliveryDays(ta, 1, 1)).toBe("يوم واحد");
    expect(deliveryDays(ta, 0, 0)).toBe("في اليوم نفسه");
  });
  it("reads naturally in French, also when both ends are the same", () => {
    expect(deliveryDays(tf, 2, 4)).toBe("2 à 4 jours");
    expect(deliveryDays(tf, 1, 2)).toBe("1 à 2 jours");
    expect(deliveryDays(tf, 3, 3)).toBe("3 jours");
    expect(deliveryDays(tf, 1, 1)).toBe("1 jour");
    expect(deliveryDays(tf, 0, 0)).toBe("le jour même");
  });
});

describe("French spacing", () => {
  // The French tree loads its dictionary through frenchDict (app/locale-fr.tsx): no line starts with « ? ».
  it("puts a no-break space before high punctuation in every French string", () => {
    const spaced = frenchDict(fr);
    const loose = keys(spaced).filter((k) => / [:;!?»]|« /.test(makeT(spaced)(k)));
    expect(loose).toEqual([]);
    expect(makeT(spaced)("help.needTitle")).toBe("Besoin d’aide\u00a0?");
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
