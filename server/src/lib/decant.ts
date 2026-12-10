/**
 * Décants (D-082): a décant variant sells from the ml pool of the full bottle it is poured from.
 * Pure helpers, shared by the store, the POS, the stock page and the admin product form.
 */

export type Pool = { openMl: number; reservedMl: number };

/** Prisma select for what a variant needs to know how many can be sold. */
export const availabilitySelect = {
  stock: true, reserved: true, size: true, decantSourceId: true,
  decantSource: { select: { openMl: true, reservedMl: true } },
} as const;

/** ml of a décant: sizes are whole ml (checked when the product is saved). */
export const mlOf = (size: unknown) => Math.round(Number(size));

/** How many décants of `size` ml the free part of the pool still fills: 37 ml → 3 × 10 ml or 7 × 5 ml. */
export const decantsFrom = (pool: Pool, size: unknown) => {
  const ml = mlOf(size);
  return ml > 0 ? Math.max(0, Math.floor((pool.openMl - pool.reservedMl) / ml)) : 0;
};

/** Units that can be sold now: stock − reserved for a bottle, the pool's share for a décant. */
export function availableOf(v: { stock: number; reserved: number; size: unknown; decantSourceId?: string | null; decantSource?: Pool | null }) {
  if (v.decantSourceId) return v.decantSource ? decantsFrom(v.decantSource, v.size) : 0;
  return Math.max(0, v.stock - v.reserved);
}
