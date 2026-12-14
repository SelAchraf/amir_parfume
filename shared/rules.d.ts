// Types of rules.js (kept beside it: see the note at the top of rules.js).

export declare const LIMITS: Readonly<{
  name: 80;
  nameMin: 2;
  address: 300;
  addressMin: 5;
  note: 500;
  qtyMax: 10;
  lines: 20;
  priceMax: 10_000_000;
  feeMax: 100_000;
  stockMax: 100_000;
}>;

export declare const INDEX_MIN_PRODUCTS: number;
export declare function isEan13(code: string): boolean;
export declare function isGlobalGtin13(code: string): boolean;
export declare function latinDigits(input: string): string;
export declare function normalizeAlgerianMobile(input: string): string | null;
export declare function isAlgerianMobile(input: string): boolean;
export declare function formatAlgerianMobile(e164: string): string;
export declare function normalizeOrderNumber(input: string): string | null;
export declare function plainArabic(s: string): string;
export declare function tidy(s: string): string;
export declare function nameIssue(input: string): "NAME_REQUIRED" | "TOO_LONG" | null;
export declare function addressIssue(input: string): "ADDRESS_REQUIRED" | "TOO_LONG" | null;

export type WholeResult = { ok: true; value: number | null } | { ok: false; code: "NUMBER_FORMAT" | "TOO_BIG" };
export declare function parseWhole(input: string, max?: number): WholeResult;
export declare function parseDa(input: string, max?: number): WholeResult;
export declare function parseMl(input: string, max?: number): WholeResult;

export declare function isQty(n: number, max?: number): boolean;
export declare function isDa(n: number, min?: number, max?: number): boolean;
export declare function isMl(n: number, min?: number, max?: number): boolean;
export declare function withHttps(input: string): string;
