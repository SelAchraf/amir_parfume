/** Dashboard periods in Algiers calendar days (UTC+1 all year), matching the server (D-044). */
const DAY = 86_400_000;
export const algiersToday = (now = Date.now()) => new Date(now + 3_600_000).toISOString().slice(0, 10);
export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export type Preset = "jour" | "7j" | "30j" | "mois" | "mois-dernier" | "annee";
/** In display order; each id is also its label key under `periods`. */
export const PRESETS: Preset[] = ["jour", "7j", "30j", "mois", "mois-dernier", "annee"];

export function presetRange(p: Preset, today = algiersToday()): { from: string; to: string } {
  const monthStart = `${today.slice(0, 8)}01`;
  switch (p) {
    case "jour": return { from: today, to: today };
    case "7j": return { from: shiftDay(today, -6), to: today };
    case "30j": return { from: shiftDay(today, -29), to: today };
    case "mois": return { from: monthStart, to: today };
    case "mois-dernier": {
      const to = shiftDay(monthStart, -1);
      return { from: `${to.slice(0, 8)}01`, to };
    }
    case "annee": return { from: `${shiftDay(monthStart, -330).slice(0, 8)}01`, to: today };
  }
}

/** Which preset (if any) a range corresponds to, for the selected state. */
export const presetOf = (r: { from: string; to: string }, today = algiersToday()) =>
  PRESETS.find((p) => {
    const x = presetRange(p, today);
    return x.from === r.from && x.to === r.to;
  }) ?? null;

type Locale = "fr" | "ar";
const TAG: Record<Locale, string> = { fr: "fr-FR", ar: "ar-DZ" };
const cache = new Map<string, Intl.DateTimeFormat>();
const fmt = (locale: Locale, kind: "d" | "y" | "m") => {
  const k = `${locale}:${kind}`;
  let f = cache.get(k);
  if (!f) {
    const opts: Intl.DateTimeFormatOptions =
      kind === "d" ? { day: "numeric", month: "short" } : kind === "y" ? { day: "numeric", month: "short", year: "numeric" } : { month: "short", year: "2-digit" };
    f = new Intl.DateTimeFormat(TAG[locale], { ...opts, timeZone: "UTC" });
    cache.set(k, f);
  }
  return f;
};
const asDate = (day: string) => new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`);

/** "3 nov." for a day, "nov. 26" for a month key ("2026-11"), in the admin language. */
export const bucketLabel = (key: string, locale: Locale = "fr") => fmt(locale, key.length === 7 ? "m" : "d").format(asDate(key));

/**
 * The dates of a range, ready for the `periods.onDay` / `periods.range` sentences:
 * one day → `{ day: "2 déc. 2026" }`; otherwise `{ from: "3 nov.", to: "2 déc. 2026" }` (year once when shared).
 */
export function rangeParts({ from, to }: { from: string; to: string }, locale: Locale = "fr"): { day: string } | { from: string; to: string } {
  if (from === to) return { day: fmt(locale, "y").format(asDate(to)) };
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return { from: fmt(locale, sameYear ? "d" : "y").format(asDate(from)), to: fmt(locale, "y").format(asDate(to)) };
}
