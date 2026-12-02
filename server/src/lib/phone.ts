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
