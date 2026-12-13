// The rule itself is shared with the client (shared/rules.js, D-092): the same function on both sides.
export { formatAlgerianMobile, latinDigits, normalizeAlgerianMobile } from "../../../shared/rules.js";
import { latinDigits } from "../../../shared/rules.js";

/**
 * A typed search ("0555 12 34 56", "+213 555…", "00213…", "12 34 56") as a filter on stored
 * E.164 numbers. A national (0…) or international (+213 / 00213) start is anchored, so "0555"
 * finds the numbers that begin with 0555; bare digits match anywhere (3 at least).
 * Returns null when the text is not a phone number.
 */
export function phoneSearch(q: string): { startsWith: string } | { contains: string } | null {
  const compact = latinDigits(q).replace(/[\s.\-()]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;
  const national = /^(?:\+213|00213|0)(\d*)$/.exec(compact);
  if (national) return { startsWith: `+213${national[1]}` };
  return compact.length >= 3 ? { contains: compact } : null;
}
