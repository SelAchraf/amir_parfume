import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Card } from "~/types/store";
import { storage } from "../storage";

/** Local wishlist (D-012): card snapshots in localStorage, no account needed. */
const KEY = "amir.wishlist.v1";
type Ctx = { items: Card[]; ready: boolean; has: (id: string) => boolean; toggle: (card: Card) => void };
const WishCtx = createContext<Ctx | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Card[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(storage.get<Card[]>(KEY, []));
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
