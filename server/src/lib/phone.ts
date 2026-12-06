/**
 * Algerian mobile numbers: 05/06/07 + 8 digits. Accepts spaces, dots, dashes,
 * and +213 / 00213 prefixes. Returns E.164 (+2135XXXXXXXX) or null when invalid.
 */
export function normalizeAlgerianMobile(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, "");
  let national: string;
  if (/^\+213\d{9}$/.test(digits)) national = `0${digits.slice(4)}`;
  else if (/^00213\d{9}$/.test(digits)) national = `0${digits.slice(5)}`;
  else if (/^213\d{9}$/.test(digits)) national = `0${digits.slice(3)}`;
  else national = digits;
  if (!/^0[567]\d{8}$/.test(national)) return null;
  return `+213${national.slice(1)}`;
}

/** 0540 56 76 53 style, for receipts and admin screens. */
export function formatAlgerianMobile(e164: string): string {
  if (!/^\+213\d{9}$/.test(e164)) return e164; // e.g. "" for an anonymous counter sale
  const n = `0${e164.replace(/^\+213/, "")}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
}

/**
 * A typed search ("0555 12 34 56", "+213 555…", "00213…", "12 34 56") as a filter on stored
 * E.164 numbers. A national (0…) or international (+213 / 00213) start is anchored, so "0555"
 * finds the numbers that begin with 0555; bare digits match anywhere (3 at least).
 * Returns null when the text is not a phone number.
 */
export function phoneSearch(q: string): { startsWith: string } | { contains: string } | null {
  const compact = q.replace(/[\s.\-()]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;
  const national = /^(?:\+213|00213|0)(\d*)$/.exec(compact);
  if (national) return { startsWith: `+213${national[1]}` };
  return compact.length >= 3 ? { contains: compact } : null;
}
