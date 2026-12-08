import type { Locale } from "./i18n";

const group = (n: number) =>
  Math.trunc(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");

/** 6900 → "6 900 DA" (fr) / "6 900 دج" (ar), narrow no-break spaces. Integer dinars only (D-022). */
export function formatDA(amount: number, locale: Locale = "fr"): string {
  if (!Number.isSafeInteger(amount))
    throw new RangeError("amount must be an integer number of dinars");
  return `${amount < 0 ? "−" : ""}${group(Math.abs(amount))}\u00a0${locale === "ar" ? "دج" : "DA"}`;
}

const UNIT = { fr: { ML: "ml", G: "g" }, ar: { ML: "مل", G: "غ" } } as const;

/** (100, "ML") → "100 ml" / "100 مل"; decimals kept only when needed (7,5 ml). */
export function formatSize(size: number, unit: "ML" | "G", locale: Locale = "fr"): string {
  const n = Number.isInteger(size)
    ? String(size)
    : size.toFixed(1).replace(".", locale === "fr" ? "," : ".");
  return `${n}\u00a0${UNIT[locale][unit]}`;
}

/** Percentage badge, rounded down so a discount is never overstated. */
export function discountPercent(
  price: number,
  compareAt: number | null | undefined,
): number | null {
  if (compareAt == null || compareAt <= price) return null;
  return Math.floor(((compareAt - price) / compareAt) * 100);
}

/** French spacing: a no-break space before : ; ! ? » and after «, so a sign never starts a line. Safe on sanitized CMS HTML. */
export const frenchSpaces = (s: string) => s.replace(/ (?=[:;!?»])/g, "\u00a0").replace(/« /g, "«\u00a0");
