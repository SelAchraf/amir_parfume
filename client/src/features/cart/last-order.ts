/**
 * The order just placed, kept in this tab only (sessionStorage): the phone reads it back from the server, and the
 * name and address fill the customer block of the PDF summary, which the public tracking response leaves out.
 * It lasts an hour (security audit S8): long enough for the confirmation and the PDF, not for the next person on a shared phone.
 */
export const LAST_ORDER_KEY = "amir.lastOrder";
const KEEP_MS = 60 * 60_000;

export type LastOrder = { number: string; phone: string; name?: string; address?: string };

function forget() {
  try {
    sessionStorage.removeItem(LAST_ORDER_KEY);
  } catch {
    // sessionStorage unavailable: nothing was kept
  }
}

export function saveLastOrder(order: LastOrder) {
  try {
    sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ ...order, savedAt: Date.now() }));
  } catch {
    // sessionStorage unavailable: the confirmation page falls back to the number only
  }
}

export function readLastOrder(): LastOrder | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) ?? "null") as unknown;
    if (!v || typeof v !== "object") return null;
    const o = v as Record<string, unknown>;
    const age = typeof o.savedAt === "number" ? Date.now() - o.savedAt : Infinity;
    if (!(age >= 0 && age <= KEEP_MS)) {
      forget();
      return null;
    }
    if (typeof o.number !== "string" || typeof o.phone !== "string") return null;
    return { number: o.number, phone: o.phone, name: typeof o.name === "string" ? o.name : undefined, address: typeof o.address === "string" ? o.address : undefined };
  } catch {
    return null;
  }
}

/** The same order in this tab, or nothing (another order, another tab, another device). */
export function lastOrderFor(number: string): LastOrder | null {
  const last = readLastOrder();
  return last?.number === number ? last : null;
}
