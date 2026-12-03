import { describe, expect, it } from "vitest";
import fr from "./fr.json";
import ar from "./ar.json";
import { loadAdminI18n } from "./index";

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
  it("load one language at a time and switch", async () => {
    const i = await loadAdminI18n("ar");
    expect(i.t("shell.nav.orders")).toBe("الطلبيات");
    expect(i.hasResourceBundle("fr", "admin")).toBe(false);
    await loadAdminI18n("fr");
    expect(i.t("shell.nav.orders")).toBe("Commandes");
  });
});
