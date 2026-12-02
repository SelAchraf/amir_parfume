/** Number + phone of the order just placed, so the confirmation page can show its details (this tab only). */
export const LAST_ORDER_KEY = "amir.lastOrder";

export function readLastOrder(): { number: string; phone: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) ?? "null") as { number: string; phone: string } | null;
  } catch {
    return null;
  }
}
