// Form rules shared by the server (Zod schemas) and the client (forms), so both sides apply
// the same rule (forms audit 2026-12, D-092). Plain ES module with its types in rules.d.ts:
// the server builds only `server/src` and runs `dist/`, the client bundles it with Vite, and
// tsx / vitest load it as it is, so no build step is needed. The server stays the authority.

/** Limits shared by the inputs (maxLength) and the server schemas. */
export const LIMITS = Object.freeze({
  name: 80,
  nameMin: 2,
  address: 300,
  addressMin: 5,
  note: 500,
  /** Web orders: units per line and lines per order. */
  qtyMax: 10,
  lines: 20,
  /** Integer dinars accepted for a price (D-022). */
  priceMax: 10_000_000,
  /** A delivery fee. */
  feeMax: 100_000,
  /** ml or units in one stock movement. */
  stockMax: 100_000,
});

/**
 * A rayon or brand page is indexed, and listed in the sitemap, from this many products online; below it
 * the page stays on the site with noindex,follow (SEO audit G13, D-099).
 */
export const INDEX_MIN_PRODUCTS = 3;

/** A valid EAN-13 (check digit included). */
export function isEan13(code) {
  if (!/^\d{13}$/.test(code)) return false;
  const sum = [...code.slice(0, 12)].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code[12]);
}

/**
 * An EAN-13 that names the product worldwide, so it can be given to search engines as `gtin13`. Restricted
 * circulation numbers are left out: in-store codes (020–029, 200–299, like the shop's own « 2000000000107 »),
 * 040–049, and coupons or receipts (980–999). Google refuses them as a GTIN.
 */
export const isGlobalGtin13 = (code) => isEan13(code) && !/^(0[24]|2|9[89])/.test(code);

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits as Latin digits; other characters unchanged. */
export function latinDigits(input) {
  return String(input).replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) & 0xf) % 10));
}

/**
 * Algerian mobile numbers: 05 / 06 / 07 + 8 digits. Accepts spaces (also no-break spaces), dots,
 * dashes, slashes and brackets, Arabic-Indic digits, and the +213 / 00213 / 213 prefixes, with or
 * without the national 0 after them (« +213 (0) 661… »). Returns E.164 (+2135XXXXXXXX) or null.
 */
export function normalizeAlgerianMobile(input) {
  const digits = latinDigits(input).replace(/[\s.\-()/_]/g, "");
  const m = /^(?:\+213|00213|213)0?(\d{9})$/.exec(digits);
  const national = m ? `0${m[1]}` : digits;
  return /^0[567]\d{8}$/.test(national) ? `+213${national.slice(1)}` : null;
}

export const isAlgerianMobile = (input) => normalizeAlgerianMobile(input) !== null;

/** +213661234567 → "0661 23 45 67" (any other value is returned unchanged). */
export function formatAlgerianMobile(e164) {
  if (!/^\+213\d{9}$/.test(e164)) return e164;
  const n = `0${e164.slice(4)}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
}

/**
 * An order number as typed (« ap 2026 000123 », « 2026-000123 », Arabic-Indic digits, a letter O
 * for a zero) rebuilt as AP-2026-000123, or null when it does not hold 4 + 6 digits.
 */
export function normalizeOrderNumber(input) {
  const s = latinDigits(input).toUpperCase().trim().replace(/^A\s*P/, "");
  const digits = s.replace(/O/g, "0").replace(/[\s\-_.\/]/g, "");
  return /^\d{10}$/.test(digits) ? `AP-${digits.slice(0, 4)}-${digits.slice(4)}` : null;
}

/**
 * Arabic as plain letters: no tatweel (« تــيـــت » → « تيت ») and presentation forms rewritten as the
 * letters they show (« ﻭﺍﺭﻳﺯﺍﻥ » → « واريزان »). Search and the PDF fonts know only the plain letters
 * (i18n audit I5, P5). Everything else is left as typed.
 */
export const plainArabic = (s) =>
  String(s)
    .replace(/\u0640/g, "")
    .replace(/[\uFB50-\uFDFF\uFE70-\uFEFE]+/g, (m) => m.normalize("NFKC"));

/** Spaces trimmed and runs of spaces made one, Arabic as plain letters (names). */
export const tidy = (s) => plainArabic(s).replace(/\s+/g, " ").trim();

/** What is wrong with a customer name, or null: 2 to 80 characters with at least one letter. */
export function nameIssue(input) {
  const s = tidy(input);
  if (s.length < LIMITS.nameMin || !/\p{L}/u.test(s)) return "NAME_REQUIRED";
  if (s.length > LIMITS.name) return "TOO_LONG";
  return null;
}

/** What is wrong with a delivery address (home delivery only), or null. */
export function addressIssue(input) {
  const s = tidy(input);
  if (s.length < LIMITS.addressMin) return "ADDRESS_REQUIRED";
  if (s.length > LIMITS.address) return "TOO_LONG";
  return null;
}

/**
 * A whole number typed in a form: digits with spaces as thousands separators (also no-break and
 * narrow no-break spaces), Arabic-Indic digits, and an optional « DA » / « دج » / « ml » after it.
 * A dot or a comma is refused, so « 1.500 » is never read as 1.5 or 1 500 (forms audit FM4).
 *  - { ok: true, value } for a number, { ok: true, value: null } for an empty field,
 *  - { ok: false, code: "NUMBER_FORMAT" | "TOO_BIG" } otherwise.
 */
export function parseWhole(input, max = Number.MAX_SAFE_INTEGER) {
  const s = latinDigits(input).replace(/\s|da|dzd|دج|ml|مل/gi, "");
  if (s === "") return { ok: true, value: null };
  if (!/^\d+$/.test(s)) return { ok: false, code: "NUMBER_FORMAT" };
  const value = Number(s);
  if (!Number.isSafeInteger(value) || value > max) return { ok: false, code: "TOO_BIG" };
  return { ok: true, value };
}

/** Integer dinars (D-022), at most `max`. */
export const parseDa = (input, max = LIMITS.priceMax) => parseWhole(input, max);

/** Whole ml (D-082 keeps ml whole), at most `max`. */
export const parseMl = (input, max = LIMITS.stockMax) => parseWhole(input, max);

/** A web order line quantity is a whole number from 1 to LIMITS.qtyMax. */
export const isQty = (n, max = LIMITS.qtyMax) => Number.isInteger(n) && n >= 1 && n <= max;

/** Integer dinars: a whole number from `min` to `max`. */
export const isDa = (n, min = 0, max = LIMITS.priceMax) => Number.isSafeInteger(n) && n >= min && n <= max;

/** Whole ml from `min` to `max`. */
export const isMl = (n, min = 0, max = LIMITS.stockMax) => Number.isSafeInteger(n) && n >= min && n <= max;

/** « instagram.com/x » → « https://instagram.com/x »; an empty string stays empty. */
export function withHttps(input) {
  const s = String(input).trim();
  if (!s || /^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return `https://${s.replace(/^\/\//, "")}`;
}
