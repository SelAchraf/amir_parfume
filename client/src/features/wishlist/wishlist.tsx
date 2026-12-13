import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Card } from "~/types/store";
import { storage } from "../storage";

/** Local wishlist (D-012): card snapshots in localStorage, no account needed. */
const KEY = "amir.wishlist.v1";
type Ctx = { items: Card[]; ready: boolean; has: (id: string) => boolean; toggle: (card: Card) => void };
const WishCtx = createContext<Ctx | null>(null);

const rec = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
/** A stored card the list can render; anything else is dropped on read (audit E4). */
export const isCard = (x: unknown): x is Card =>
  rec(x) && typeof x.id === "string" && typeof x.slug === "string" && typeof x.nameFr === "string" && typeof x.priceDa === "number" &&
  rec(x.brand) && typeof x.brand.name === "string" && rec(x.category) && typeof x.category.slug === "string" && Array.isArray(x.images);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Card[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(storage.list(KEY, isCard));
    setReady(true);
  }, []);
  const value = useMemo<Ctx>(
    () => ({
      items,
      ready,
      has: (id) => items.some((c) => c.id === id),
      toggle: (card) =>
        setItems((prev) => {
          const next = prev.some((c) => c.id === card.id) ? prev.filter((c) => c.id !== card.id) : [card, ...prev].slice(0, 60);
          storage.set(KEY, next);
          return next;
        }),
    }),
    [items, ready],
  );
  return <WishCtx.Provider value={value}>{children}</WishCtx.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishCtx);
  if (!ctx) throw new Error("useWishlist outside WishlistProvider");
  return ctx;
}
