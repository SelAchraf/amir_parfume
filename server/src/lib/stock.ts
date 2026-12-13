import type { Prisma, StockReason } from "../generated/prisma/client.js";
import { mlOf } from "./decant.js";
import { AppError, notFound } from "./errors.js";

type Tx = Prisma.TransactionClient;
type Ctx = { orderId?: string | null; userId?: string | null; note?: string | null };

/**
 * The only place where `stock`, `reserved` and the décant pools change (D-029, D-082). Every helper
 * runs a guarded UPDATE (so concurrent writers can never oversell or go negative) and writes the
 * matching StockMovement in the same transaction. Convention: RESERVATION / LIBERATION deltas
 * apply to `reserved`, every other reason applies to `stock`.
 *
 * Décants (D-082): a variant with `decantSourceId` has no stock of its own. Its helpers move
 * `size × qty` ml on the source bottle instead (`reservedMl`, then `openMl`), and its movement
 * keeps the number of décants in `delta` and the ml in `quantityMl`.
 */

const movement = (tx: Tx, variantId: string, delta: number, reason: StockReason, ctx: Ctx, quantityMl: number | null = null) =>
  tx.stockMovement.create({ data: { variantId, delta, reason, quantityMl, orderId: ctx.orderId ?? null, userId: ctx.userId ?? null, note: ctx.note ?? null } });

/** `label` travels as a parameter so clients can name the item in their own language (D-092 left it French). */
export const outOfStock = (label: string, hint = "") =>
  new AppError(409, "OUT_OF_STOCK", `Stock insuffisant pour ${label}.${hint ? ` ${hint}` : ""}`, [{ path: "", code: "OUT_OF_STOCK", message: `Stock insuffisant pour ${label}`, params: { label } }]);
const stockState = () => new AppError(409, "STOCK_STATE", "La réservation de stock ne correspond plus. Rechargez la commande.");

/** The bottle a décant is poured from and the ml one unit takes; null for any other variant. */
async function poolOf(tx: Tx, variantId: string): Promise<{ sourceId: string; ml: number } | null> {
  const [row] = await tx.$queryRaw<{ decantSourceId: string | null; size: unknown }[]>`SELECT "decantSourceId", "size" FROM "variants" WHERE "id" = ${variantId}`;
  return row?.decantSourceId ? { sourceId: row.decantSourceId, ml: mlOf(row.size) } : null;
}

/** Holds `qty` units for an order (web order placed or quantity raised). */
export async function reserve(tx: Tx, variantId: string, qty: number, label: string, ctx: Ctx, hint?: string) {
  if (qty <= 0) return;
  const pool = await poolOf(tx, variantId);
  if (pool) {
    const ml = pool.ml * qty;
    const ok = await tx.$executeRaw`UPDATE "variants" SET "reservedMl" = "reservedMl" + ${ml} WHERE "id" = ${pool.sourceId} AND "openMl" - "reservedMl" >= ${ml}`;
    if (ok !== 1) throw outOfStock(label, hint);
    await movement(tx, variantId, qty, "RESERVATION", ctx, ml);
    return;
  }
  const ok = await tx.$executeRaw`UPDATE "variants" SET "reserved" = "reserved" + ${qty} WHERE "id" = ${variantId} AND "stock" - "reserved" >= ${qty}`;
  if (ok !== 1) throw outOfStock(label, hint);
  await movement(tx, variantId, qty, "RESERVATION", ctx);
}

/** Gives held units back (order cancelled or quantity lowered). Never drives `reserved` below zero. */
export async function release(tx: Tx, variantId: string, qty: number, ctx: Ctx) {
  if (qty <= 0) return;
  const pool = await poolOf(tx, variantId);
  if (pool) {
    const ml = pool.ml * qty;
    const ok = await tx.$executeRaw`UPDATE "variants" SET "reservedMl" = "reservedMl" - ${ml} WHERE "id" = ${pool.sourceId} AND "reservedMl" >= ${ml}`;
    if (ok !== 1) throw stockState();
    await movement(tx, variantId, -qty, "LIBERATION", ctx, -ml);
    return;
  }
  const ok = await tx.$executeRaw`UPDATE "variants" SET "reserved" = "reserved" - ${qty} WHERE "id" = ${variantId} AND "reserved" >= ${qty}`;
  if (ok !== 1) throw stockState();
  await movement(tx, variantId, -qty, "LIBERATION", ctx);
}

/** Shipping a web order: the reservation becomes a sale (stock and reserved both drop). */
export async function sellReserved(tx: Tx, variantId: string, qty: number, ctx: Ctx) {
  if (qty <= 0) return;
  const pool = await poolOf(tx, variantId);
  if (pool) {
    const ml = pool.ml * qty;
    const ok = await tx.$executeRaw`UPDATE "variants" SET "reservedMl" = "reservedMl" - ${ml}, "openMl" = "openMl" - ${ml} WHERE "id" = ${pool.sourceId} AND "reservedMl" >= ${ml} AND "openMl" >= ${ml}`;
    if (ok !== 1) throw stockState();
    await movement(tx, variantId, -qty, "LIBERATION", ctx, -ml);
    await movement(tx, variantId, -qty, "VENTE_WEB", ctx, -ml);
    return;
  }
  const ok = await tx.$executeRaw`UPDATE "variants" SET "reserved" = "reserved" - ${qty}, "stock" = "stock" - ${qty} WHERE "id" = ${variantId} AND "reserved" >= ${qty} AND "stock" >= ${qty}`;
  if (ok !== 1) throw stockState();
  await movement(tx, variantId, -qty, "LIBERATION", ctx);
  await movement(tx, variantId, -qty, "VENTE_WEB", ctx);
}

type ManualReason = Exclude<StockReason, "RESERVATION" | "LIBERATION" | "OUVERTURE_FLACON">;

/**
 * Manual change of `stock` (reception, breakage, count, return). Stock may never drop below what
 * open orders have reserved, otherwise those orders could not be fulfilled. On a décant only a
 * return applies (its ml go back into the opened bottle); counts and breakage are done on the pool.
 */
export async function adjust(tx: Tx, variantId: string, delta: number, reason: ManualReason, ctx: Ctx) {
  if (delta === 0) return;
  const pool = await poolOf(tx, variantId);
  if (pool) {
    if (reason !== "RETOUR" || delta < 0) {
      throw new AppError(409, "DECANT_STOCK", "Un décant n’a pas de stock propre : ajustez les ml du flacon ouvert dont il est puisé.");
    }
    const ml = pool.ml * delta;
    await tx.$executeRaw`UPDATE "variants" SET "openMl" = "openMl" + ${ml} WHERE "id" = ${pool.sourceId}`;
    await movement(tx, variantId, delta, reason, ctx, ml);
    return;
  }
  const ok = await tx.$executeRaw`UPDATE "variants" SET "stock" = "stock" + ${delta} WHERE "id" = ${variantId} AND "stock" + ${delta} >= "reserved"`;
  if (ok !== 1) {
    throw new AppError(409, "STOCK_BELOW_RESERVED", "Le stock ne peut pas descendre sous les unités réservées par des commandes en cours.");
  }
  await movement(tx, variantId, delta, reason, ctx);
}

/** Counter sale (POS): takes units straight from stock, never the units web orders have reserved. */
export async function sellDirect(tx: Tx, variantId: string, qty: number, label: string, ctx: Ctx) {
  if (qty <= 0) return;
  const pool = await poolOf(tx, variantId);
  if (pool) {
    const ml = pool.ml * qty;
    const ok = await tx.$executeRaw`UPDATE "variants" SET "openMl" = "openMl" - ${ml} WHERE "id" = ${pool.sourceId} AND "openMl" - "reservedMl" >= ${ml}`;
    if (ok !== 1) throw outOfStock(label);
    await movement(tx, variantId, -qty, "VENTE_BOUTIQUE", ctx, -ml);
    return;
  }
  const ok = await tx.$executeRaw`UPDATE "variants" SET "stock" = "stock" - ${qty} WHERE "id" = ${variantId} AND "stock" - "reserved" >= ${qty}`;
  if (ok !== 1) throw outOfStock(label);
  await movement(tx, variantId, -qty, "VENTE_BOUTIQUE", ctx);
}

/**
 * Opens one full bottle for décants: stock − 1 on the bottle, + its size in ml to its pool. Two
 * movements: the bottle leaving the shelf, and the ml entering the pool. Refused when every bottle
 * in stock is held by an order.
 */
export async function openBottle(tx: Tx, sourceId: string, ctx: Ctx) {
  const [row] = await tx.$queryRaw<{ size: unknown; sizeUnit: string; decantSourceId: string | null }[]>`SELECT "size", "sizeUnit", "decantSourceId" FROM "variants" WHERE "id" = ${sourceId} FOR UPDATE`;
  if (!row) throw notFound("Contenance introuvable");
  if (row.decantSourceId || row.sizeUnit !== "ML") throw new AppError(409, "NOT_A_BOTTLE", "Seul un flacon entier en ml peut être ouvert pour des décants.");
  const ml = mlOf(row.size);
  const ok = await tx.$executeRaw`UPDATE "variants" SET "stock" = "stock" - 1, "openMl" = "openMl" + ${ml} WHERE "id" = ${sourceId} AND "stock" - "reserved" >= 1`;
  if (ok !== 1) throw new AppError(409, "NO_FREE_BOTTLE", "Aucun flacon libre à ouvrir : ceux en stock sont réservés par des commandes, ou le stock est à zéro.");
  await movement(tx, sourceId, -1, "OUVERTURE_FLACON", ctx);
  await movement(tx, sourceId, 0, "OUVERTURE_FLACON", ctx, ml);
  return ml;
}

/** Changes the ml in an opened bottle (evaporation, spill, recount). Never below the ml orders hold. */
export async function adjustPool(tx: Tx, sourceId: string, deltaMl: number, reason: "CASSE" | "INVENTAIRE", ctx: Ctx) {
  if (deltaMl === 0) return;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "openMl" = "openMl" + ${deltaMl} WHERE "id" = ${sourceId} AND "openMl" + ${deltaMl} >= "reservedMl"`;
  if (ok !== 1) throw new AppError(409, "POOL_BELOW_RESERVED", "Le flacon ouvert ne peut pas descendre sous les ml réservés par des commandes en cours.");
  await movement(tx, sourceId, 0, reason, ctx, deltaMl);
}

/**
 * D-084: a size turned into a décant hands its own sealed units to its bottle's pool: its stock
 * goes to 0 and `stock × size` ml go into the bottle's opened ml. Refused while web orders hold
 * any of its units (they were promised units, not ml). Two movements, as for an opening: the
 * units leaving the size, the ml entering the pool. Returns what moved, for the audit.
 */
export async function convertToDecant(tx: Tx, variantId: string, sourceId: string, ctx: Ctx) {
  const [row] = await tx.$queryRaw<{ stock: number; reserved: number; size: unknown }[]>`SELECT "stock", "reserved", "size" FROM "variants" WHERE "id" = ${variantId} FOR UPDATE`;
  if (!row) throw notFound("Contenance introuvable");
  if (row.reserved > 0) {
    throw new AppError(409, "DECANT_RESERVED", `Des commandes en cours tiennent ${row.reserved} unité(s) de cette contenance : elle devient un décant une fois ces commandes expédiées ou annulées.`);
  }
  const units = row.stock;
  if (units <= 0) return { units: 0, ml: 0 };
  const ml = mlOf(row.size) * units;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "stock" = 0 WHERE "id" = ${variantId} AND "stock" = ${units} AND "reserved" = 0`;
  if (ok !== 1) throw stockState();
  await tx.$executeRaw`UPDATE "variants" SET "openMl" = "openMl" + ${ml} WHERE "id" = ${sourceId}`;
  const note = ctx.note ?? `Passage en décant : ${units} × ${mlOf(row.size)} ml`;
  await movement(tx, variantId, -units, "INVENTAIRE", { ...ctx, note });
  await movement(tx, sourceId, 0, "INVENTAIRE", { ...ctx, note }, ml);
  return { units, ml };
}
