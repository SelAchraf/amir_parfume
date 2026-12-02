/** Dashboard periods in Algiers calendar days (UTC+1 all year), matching the server (D-044). */
const DAY = 86_400_000;
export const algiersToday = (now = Date.now()) => new Date(now + 3_600_000).toISOString().slice(0, 10);
export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export type Preset = "jour" | "7j" | "30j" | "mois" | "mois-dernier" | "annee";
export const PRESETS: { id: Preset; label: string }[] = [
  { id: "jour", label: "Aujourd’hui" },
  { id: "7j", label: "7 jours" },
  { id: "30j", label: "30 jours" },
  { id: "mois", label: "Ce mois" },
  { id: "mois-dernier", label: "Mois dernier" },
  { id: "annee", label: "12 mois" },
];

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
    const x = presetRange(p.id, today);
    return x.from === r.from && x.to === r.to;
  })?.id ?? null;

const dfmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const yfmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const mfmt = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`);

/** "3 nov." for a day, "nov. 26" for a month key ("2026-11"). */
export const bucketLabel = (key: string) => (key.length === 7 ? mfmt : dfmt).format(asDate(key));

/** "du 3 nov. au 2 déc. 2026" / "le 2 déc. 2026". */
export function rangeLabel({ from, to }: { from: string; to: string }) {
  if (from === to) return `le ${yfmt.format(asDate(to))}`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `du ${(sameYear ? dfmt : yfmt).format(asDate(from))} au ${yfmt.format(asDate(to))}`;
}
