import { useEffect, useState } from "react";
import { store } from "~/services/store";
import type { Quote } from "~/types/store";
import type { CartLine } from "./cart";

/** Server quote for the current cart (authoritative prices and availability). */
export function useQuote(lines: CartLine[], opts: { enabled?: boolean; wilayaCode?: number; deliveryMode?: "HOME" | "DESK" } = {}) {
  const { enabled = true, wilayaCode, deliveryMode } = opts;
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const key = JSON.stringify([lines.map((l) => [l.variantId, l.qty]), wilayaCode, deliveryMode]);
  useEffect(() => {
    if (!enabled || lines.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuote(null);
      return;
    }
    let live = true;
    setLoading(true);
    const timer = setTimeout(() => {
      store
        .quote({ items: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })), wilayaCode, deliveryMode })
        .then((q) => live && setQuote(q))
        .catch(() => live && setQuote(null))
        .finally(() => live && setLoading(false));
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return { quote, loading };
}
