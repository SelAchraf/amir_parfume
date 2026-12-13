import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { storage } from "../storage";

/**
 * Cart = variant ids + quantities, kept in localStorage. Display data is a hint for instant
 * rendering; prices shown before checkout are refreshed from the server quote, and the order
 * total is always computed server-side (never trusted from here).
 */
export type CartDisplay = { slug: string; nameFr: string; nameAr: string | null; brand: string; label: string; image: string | null; priceDa: number };
export type CartLine = { variantId: string; qty: number; display: CartDisplay };

type CartCtx = {
  lines: CartLine[];
  count: number;
  ready: boolean;
  add: (variantId: string, qty: number, display: CartDisplay) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
};

const KEY = "amir.cart.v1";
/**
 * Same cap as the server (LIMITS.qtyMax in shared/rules.js, D-092), kept as a literal: the cart is on every page and
 * importing the rules module would add its chunk to each one. `shared-rules.test.ts` fails if the two differ.
 */
export const MAX_QTY = 10;
const Ctx = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    // Hydrate after mount: SSR renders an empty cart, the browser fills it in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines(storage.get<CartLine[]>(KEY, []).filter((l) => l && typeof l.variantId === "string" && l.qty > 0));
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setLines(storage.get<CartLine[]>(KEY, []));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((next: (prev: CartLine[]) => CartLine[]) => {
    setLines((prev) => {
      const value = next(prev);
      storage.set(KEY, value);
      return value;
    });
  }, []);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const value = useMemo<CartCtx>(
    () => ({
      lines,
      ready,
      count: lines.reduce((s, l) => s + l.qty, 0),
      add: (variantId, qty, display) =>
        commit((prev) => {
          const hit = prev.find((l) => l.variantId === variantId);
          return hit
            ? prev.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty), display } : l))
            : [...prev, { variantId, qty: Math.min(MAX_QTY, qty), display }];
        }),
      setQty: (variantId, qty) => commit((prev) => prev.map((l) => (l.variantId === variantId ? { ...l, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : l))),
      remove: (variantId) => commit((prev) => prev.filter((l) => l.variantId !== variantId)),
      clear: () => commit(() => []),
      drawerOpen,
      openDrawer,
      closeDrawer,
    }),
    [lines, ready, drawerOpen, commit, openDrawer, closeDrawer],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart outside CartProvider");
  return ctx;
}
