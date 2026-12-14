import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Test helper (never imported by the app): which dictionary keys the source never mentions. */

export const flatKeys = (o: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));

/** "listing.count_few" → "listing.count": i18next picks the form itself. */
export const pluralBase = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, "");

const SRC = join(import.meta.dirname, "../..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) && !/\.test(-util)?\.tsx?$/.test(e.name) ? [p] : [];
  });
}

/**
 * Keys of `dict` that no file under `client/src` names. A key counts as used when it
 * appears as a string literal (« "cart.title" »), when a template or literal prefix covers it
 * (« `gender.${g}` »), or when it sits in an object read whole with returnObjects.
 */
export function unusedKeys(dict: Record<string, unknown>): string[] {
  const text = sources(SRC)
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const literals = new Set([...text.matchAll(/["'`]([a-zA-Z]\w*(?:\.[\w-]+)+)["'`]/g)].map((m) => m[1]));
  const prefixes = [...text.matchAll(/`([a-zA-Z][\w.]*\.)\$\{/g)].flatMap((m) => (m[1] ? [m[1]] : []));
  // Read whole with returnObjects: « t("days", { returnObjects: true }) ».
  const containers = [...text.matchAll(/["'`]([a-zA-Z][\w.]*)["'`]\s*,\s*\{\s*returnObjects/g)].flatMap((m) => (m[1] ? [m[1]] : []));
  return [...new Set(flatKeys(dict).map(pluralBase))].filter((k) => {
    if (literals.has(k)) return false;
    if (prefixes.some((p) => k.startsWith(p))) return false;
    return !containers.some((c) => k === c || k.startsWith(`${c}.`));
  });
}
