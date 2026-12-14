import { describe, expect, it } from "vitest";
import fr from "./fr.json";
import ar from "./ar.json";
import { loadAdminI18n } from "./index";
import { unusedKeys } from "~/lib/i18n/key-usage.test-util";
import { RETIRED_ADMIN, retiredWordsIn } from "~/lib/i18n/glossary.test-util";

const keys = (o: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
const value = (o: Record<string, unknown>, key: string) => key.split(".").reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], o);

describe("admin dictionaries (D-054)", () => {
  // The admin loads one language with no fallback, so a key missing in one file would show raw.
  it("have exactly the same keys in French and Arabic", () => {
    expect(keys(ar).sort()).toEqual(keys(fr).sort());
  });
  it("have no empty strings", () => {
    for (const [lang, d] of [["fr", fr], ["ar", ar]] as const) {
      expect(keys(d).filter((k) => value(d, k) === ""), lang).toEqual([]);
    }
  });
  it("use the same placeholders and tags in both languages", () => {
    const marks = (s: unknown) => (String(s).match(/\{\{\w+\}\}|<\/?\w+>/g) ?? []).sort();
    for (const k of keys(fr)) expect(marks(value(ar, k)), k).toEqual(marks(value(fr, k)));
  });
  // D-054: no i18next plural sets, only an optional « _one » beside the general wording (« عدد المنتجات: 3 »).
  it("pair each « _one » or « _zero » with its general wording, and use no other plural form", () => {
    for (const [lang, d] of [["fr", fr], ["ar", ar]] as const) {
      const all = keys(d);
      // « _zero » is i18next's own case for 0 (« aucun code-barres »), not a CLDR form.
      expect(all.filter((k) => /_(two|few|many|other)$/.test(k)), lang).toEqual([]);
      expect(all.filter((k) => /_(one|zero)$/.test(k) && !all.includes(k.replace(/_(one|zero)$/, ""))), lang).toEqual([]);
    }
  });
  it("have no key the code never uses", () => {
    expect(unusedKeys(fr)).toEqual([]);
  });
  // One word per concept (docs/GLOSSARY.md, P2): « طلبية », « وصل », « عوامل التصفية »…
  it("use the glossary's Arabic words", () => {
    expect(retiredWordsIn(ar, RETIRED_ADMIN)).toEqual([]);
  });
  it("load one language at a time and switch", async () => {
    const i = await loadAdminI18n("ar");
    expect(i.t("shell.nav.orders")).toBe("الطلبيات");
    expect(i.hasResourceBundle("fr", "admin")).toBe(false);
    await loadAdminI18n("fr");
    expect(i.t("shell.nav.orders")).toBe("Commandes");
  });
  // After the switch test: the shared instance then holds French already.
  it("load French with no-break spaces before high punctuation", async () => {
    const i = await loadAdminI18n("fr");
    expect(i.t("common.deleteConfirm", { name: "Oud" })).toBe("Supprimer «\u00a0Oud\u00a0»\u00a0?");
  });
});
