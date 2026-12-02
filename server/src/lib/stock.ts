import type { Prisma, StockReason } from "../generated/prisma/client.js";
import { AppError } from "./errors.js";

type Tx = Prisma.TransactionClient;
type Ctx = { orderId?: string | null; userId?: string | null; note?: string | null };

/**
 * The only place where `stock` and `reserved` change (D-029). Every helper runs a guarded
 * UPDATE (so concurrent writers can never oversell or go negative) and writes the matching
 * StockMovement in the same transaction. Convention: RESERVATION / LIBERATION deltas apply to
 * `reserved`, every other reason applies to `stock`.
 */

const movement = (tx: Tx, variantId: string, delta: number, reason: StockReason, ctx: Ctx) =>
  tx.stockMovement.create({ data: { variantId, delta, reason, orderId: ctx.orderId ?? null, userId: ctx.userId ?? null, note: ctx.note ?? null } });

export const outOfStock = (label: string) => new AppError(409, "OUT_OF_STOCK", `Stock insuffisant pour ${label}.`);

/** Holds `qty` units for an order (web order placed or quantity raised). */
export async function reserve(tx: Tx, variantId: string, qty: number, label: string, ctx: Ctx) {
  if (qty <= 0) return;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "reserved" = "reserved" + ${qty} WHERE "id" = ${variantId} AND "stock" - "reserved" >= ${qty}`;
  if (ok !== 1) throw outOfStock(label);
  await movement(tx, variantId, qty, "RESERVATION", ctx);
}

/** Gives held units back (order cancelled or quantity lowered). Never drives `reserved` below zero. */
export async function release(tx: Tx, variantId: string, qty: number, ctx: Ctx) {
  if (qty <= 0) return;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "reserved" = "reserved" - ${qty} WHERE "id" = ${variantId} AND "reserved" >= ${qty}`;
  if (ok !== 1) throw new AppError(409, "STOCK_STATE", "La réservation de stock ne correspond plus. Rechargez la commande.");
  await movement(tx, variantId, -qty, "LIBERATION", ctx);
}

/** Shipping a web order: the reservation becomes a sale (stock and reserved both drop). */
export async function sellReserved(tx: Tx, variantId: string, qty: number, ctx: Ctx) {
  if (qty <= 0) return;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "reserved" = "reserved" - ${qty}, "stock" = "stock" - ${qty} WHERE "id" = ${variantId} AND "reserved" >= ${qty} AND "stock" >= ${qty}`;
  if (ok !== 1) throw new AppError(409, "STOCK_STATE", "La réservation de stock ne correspond plus. Rechargez la commande.");
  await movement(tx, variantId, -qty, "LIBERATION", ctx);
  await movement(tx, variantId, -qty, "VENTE_WEB", ctx);
}

/**
 * Manual change of `stock` (reception, breakage, count, return). Stock may never drop below what
 * open orders have reserved, otherwise those orders could not be fulfilled.
 */
export async function adjust(tx: Tx, variantId: string, delta: number, reason: Exclude<StockReason, "RESERVATION" | "LIBERATION">, ctx: Ctx) {
  if (delta === 0) return;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "stock" = "stock" + ${delta} WHERE "id" = ${variantId} AND "stock" + ${delta} >= "reserved"`;
  if (ok !== 1) {
    throw new AppError(409, "STOCK_BELOW_RESERVED", "Le stock ne peut pas descendre sous les unités réservées par des commandes en cours.");
  }
  await movement(tx, variantId, delta, reason, ctx);
}

/** Counter sale (POS): takes units straight from stock, never the units web orders have reserved. */
export async function sellDirect(tx: Tx, variantId: string, qty: number, label: string, ctx: Ctx) {
  if (qty <= 0) return;
  const ok = await tx.$executeRaw`UPDATE "variants" SET "stock" = "stock" - ${qty} WHERE "id" = ${variantId} AND "stock" - "reserved" >= ${qty}`;
  if (ok !== 1) throw outOfStock(label);
  await movement(tx, variantId, -qty, "VENTE_BOUTIQUE", ctx);
}
