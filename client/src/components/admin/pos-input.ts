import type { PosItem } from "~/types/admin";

export type CartLine = { item: PosItem; qty: number };

/** The cart kept in localStorage, line by line: a damaged or outdated line is dropped instead of breaking the till. */
export function readCart(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((l: unknown): l is CartLine => {
    if (!l || typeof l !== "object") return false;
    const { item, qty } = l as { item?: Partial<PosItem> | null; qty?: unknown };
    return (
      Number.isInteger(qty) && (qty as number) > 0 && !!item && typeof item === "object" &&
      typeof item.variantId === "string" && typeof item.name === "string" && typeof item.label === "string" &&
      Number.isInteger(item.priceDa) && Number.isInteger(item.available)
    );
  });
}

/** A scanner types faster than anyone: at most this long between two keys (ms), and at least this many of them. */
const MAX_GAP = 50;
const MIN_KEYS = 6;

/**
 * Tells a scan from typing, from the keys pressed in a field that is not the scan field.
 * `feed` returns "start" on the first key of a possible scan (the moment to remember what the field held),
 * and `{ code }` on the Enter that ends one.
 */
export function scanBurst() {
  let code = "";
  let last = -Infinity;
  return {
    feed(key: string, at: number): "start" | { code: string } | null {
      const quick = at - last <= MAX_GAP;
      if (key === "Enter") {
        const found = quick && code.length >= MIN_KEYS ? { code } : null;
        code = "";
        last = -Infinity;
        return found;
      }
      if (key.length !== 1) return null; // Shift and the like, pressed between two characters
      last = at;
      if (quick && code) {
        code += key;
        return null;
      }
      code = key;
      return "start";
    },
  };
}
