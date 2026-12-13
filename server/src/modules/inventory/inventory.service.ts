import type { Prisma } from "../../generated/prisma/client.js";
import { audit } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { paged, skipTake } from "../../lib/pagination.js";
import { prisma } from "../../lib/prisma.js";
import { invalidateCache } from "../../lib/cache.js";
import { availableOf, decantsFrom } from "../../lib/decant.js";
import { adjust, adjustPool, openBottle as openOne } from "../../lib/stock.js";
import { fold } from "../../lib/text.js";
import type { AuthUser } from "../../middleware/auth.js";
import { variantLabel } from "../store/checkout.service.js";
import type { AdjustInput, MovementsQuery, PoolAdjustInput, StockListQuery } from "./inventory.schema.js";

/**
 * D-084: an opened bottle whose free ml no longer fill its smallest décant on sale (« 4 ml restants »
 * for 5 ml décants). A bottle not opened yet is not flagged: it shows « Aucun flacon ouvert ».
 */
function poolLow(pool: { openMl: number; reservedMl: number }, decants: { size: unknown; isActive: boolean }[]) {
  const sizes = decants.filter((d) => d.isActive).map((d) => Number(d.size));
  return pool.openMl > 0 && sizes.length > 0 && pool.openMl - pool.reservedMl < Math.min(...sizes);
}

/**
 * Stock list. The catalogue is small (D-033), and "available ≤ threshold" compares two columns,
 * so rows are filtered in memory after one query.
 */
export async function list(q: StockListQuery) {
  const rows = await prisma.variant.findMany({
    where: { product: { deletedAt: null, ...(q.categoryId ? { categoryId: q.categoryId } : {}) } },
    orderBy: [{ product: { nameFr: "asc" } }, { sort: "asc" }],
    select: {
      id: true, sku: true, concentration: true, size: true, sizeUnit: true, priceDa: true, stock: true, reserved: true, lowStockThreshold: true, isActive: true,
      decantSourceId: true, openMl: true, reservedMl: true,
      decantSource: { select: { concentration: true, size: true, sizeUnit: true, openMl: true, reservedMl: true } },
      decants: { orderBy: { size: "asc" }, select: { id: true, concentration: true, size: true, sizeUnit: true, isActive: true } },
      barcodes: { select: { code: true } },
      product: { select: { id: true, nameFr: true, nameAr: true, status: true, brand: { select: { name: true } }, images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } } } },
    },
  });
  const needle = q.q ? fold(q.q) : "";
  // D-082: a décant counts from its bottle's pool; a bottle with décants carries its pool and what it makes.
  let items = rows.map(({ decantSource, decants, openMl, reservedMl, ...v }) => {
    const available = availableOf({ ...v, decantSource });
    return {
      ...v, size: Number(v.size), label: variantLabel(v), available,
      low: v.isActive && available <= v.lowStockThreshold,
      decantOf: decantSource && v.decantSourceId ? { id: v.decantSourceId, label: variantLabel(decantSource), openMl: decantSource.openMl, reservedMl: decantSource.reservedMl } : null,
      pool: decants.length || openMl > 0
        ? {
            openMl, reservedMl,
            low: poolLow({ openMl, reservedMl }, decants),
            decants: decants.map((d) => ({ id: d.id, label: variantLabel(d), size: Number(d.size), isActive: d.isActive, available: decantsFrom({ openMl, reservedMl }, d.size) })),
          }
        : null,
    };
  });
  if (needle) {
    items = items.filter(
      (v) => fold(`${v.product.brand.name} ${v.product.nameFr} ${v.sku}`).includes(needle) || v.barcodes.some((b) => b.code === q.q),
    );
  }
  if (q.filter === "low") items = items.filter((v) => v.low);
  if (q.filter === "out") items = items.filter((v) => v.isActive && v.available <= 0);
  if (q.filter === "reserved") items = items.filter((v) => v.reserved > 0 || (v.pool?.reservedMl ?? 0) > 0);
  if (q.filter === "decants") items = items.filter((v) => v.pool);
  if (q.sort === "available") items.sort((a, b) => a.available - b.available);
  const all = rows.map((v) => availableOf(v));
  const counts = {
    all: rows.length,
    low: rows.filter((v, i) => v.isActive && (all[i] ?? 0) <= v.lowStockThreshold).length,
    out: rows.filter((v, i) => v.isActive && (all[i] ?? 0) <= 0).length,
    decants: rows.filter((v) => v.decants.length || v.openMl > 0).length,
    lowPools: rows.filter((v) => poolLow(v, v.decants)).length,
    units: rows.reduce((s, v) => s + v.stock, 0),
    reserved: rows.reduce((s, v) => s + v.reserved, 0),
  };
  const { skip, take } = skipTake(q);
  return { ...paged(items.slice(skip, skip + take), items.length, q), counts };
}

export async function movements(q: MovementsQuery) {
  const where: Prisma.StockMovementWhereInput = q.poolOf
    ? { reason: q.reason, OR: [{ variantId: q.poolOf }, { variant: { decantSourceId: q.poolOf } }] }
    : { variantId: q.variantId, reason: q.reason };
  const [rows, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...skipTake(q),
      include: {
        user: { select: { name: true } },
        order: { select: { id: true, number: true } },
        variant: { select: { sku: true, concentration: true, size: true, sizeUnit: true, decantSourceId: true, product: { select: { nameFr: true, nameAr: true, brand: { select: { name: true } } } } } },
      },
    }),
    prisma.stockMovement.count({ where }),
  ]);
  const items = rows.map(({ variant, ...m }) => ({
    ...m, variant: { sku: variant.sku, label: variantLabel(variant), decant: Boolean(variant.decantSourceId), product: variant.product },
  }));
  return paged(items, total, q);
}

export async function adjustStock(by: AuthUser, input: AdjustInput, ip?: string) {
  return prisma.$transaction(async (tx) => {
    // Lock the row so an inventory count compares against the stock as it is right now.
    const [row] = await tx.$queryRaw<{ stock: number; reserved: number; sku: string; decantSourceId: string | null }[]>`SELECT "stock", "reserved", "sku", "decantSourceId" FROM "variants" WHERE "id" = ${input.variantId} FOR UPDATE`;
    if (!row) throw notFound("Contenance introuvable");
    if (row.decantSourceId) throw new AppError(409, "DECANT_STOCK", "Un décant n’a pas de stock propre : ajustez les ml du flacon ouvert dont il est puisé.");
    const delta =
      input.reason === "INVENTAIRE" ? input.counted - row.stock : input.reason === "CASSE" ? -input.quantity : input.quantity;
    await adjust(tx, input.variantId, delta, input.reason, { userId: by.id, note: input.note ?? null });
    await audit(tx, {
      userId: by.id, action: "stock.adjust", entity: "Variant", entityId: input.variantId, ip,
      diff: { sku: row.sku, reason: input.reason, stock: [row.stock, row.stock + delta] },
    });
    return { stock: row.stock + delta, reserved: row.reserved, available: row.stock + delta - row.reserved, delta };
  });
}

export async function setThreshold(by: AuthUser, id: string, lowStockThreshold: number, ip?: string) {
  const v = await prisma.variant.findUnique({ where: { id }, select: { sku: true, lowStockThreshold: true } });
  if (!v) throw notFound("Contenance introuvable");
  return prisma.$transaction(async (tx) => {
    const updated = await tx.variant.update({ where: { id }, data: { lowStockThreshold }, select: { id: true, lowStockThreshold: true } });
    await audit(tx, { userId: by.id, action: "stock.threshold", entity: "Variant", entityId: id, diff: { sku: v.sku, lowStockThreshold: [v.lowStockThreshold, lowStockThreshold] }, ip });
    return updated;
  });
}

// ───────────── Décants: opened bottles (D-082) ─────────────

async function poolRow(tx: Prisma.TransactionClient, id: string) {
  const v = await tx.variant.findUnique({ where: { id }, select: { sku: true, stock: true, reserved: true, openMl: true, reservedMl: true, size: true, sizeUnit: true, concentration: true } });
  if (!v) throw notFound("Contenance introuvable");
  return v;
}

/** One full bottle leaves the shelf and its ml go into the décant pool. */
export async function openBottle(by: AuthUser, input: { variantId: string; note?: string | null }, ip?: string) {
  const out = await prisma.$transaction(async (tx) => {
    const before = await poolRow(tx, input.variantId);
    const ml = await openOne(tx, input.variantId, { userId: by.id, note: input.note ?? null });
    const after = await poolRow(tx, input.variantId);
    await audit(tx, {
      userId: by.id, action: "stock.openBottle", entity: "Variant", entityId: input.variantId, ip,
      diff: { sku: before.sku, stock: [before.stock, after.stock], openMl: [before.openMl, after.openMl] },
    });
    return { ml, stock: after.stock, openMl: after.openMl, reservedMl: after.reservedMl };
  });
  invalidateCache(); // décants just became available on the shop
  return out;
}

/** Evaporation, a spill, a recount: the ml in the opened bottle, never below what orders hold. */
export async function adjustOpenMl(by: AuthUser, input: PoolAdjustInput, ip?: string) {
  const out = await prisma.$transaction(async (tx) => {
    // Lock the row so a count compares against the pool as it is right now.
    const [row] = await tx.$queryRaw<{ openMl: number; reservedMl: number; sku: string; decantSourceId: string | null }[]>`SELECT "openMl", "reservedMl", "sku", "decantSourceId" FROM "variants" WHERE "id" = ${input.variantId} FOR UPDATE`;
    if (!row) throw notFound("Contenance introuvable");
    if (row.decantSourceId) throw new AppError(409, "DECANT_STOCK", "Un décant n’a pas de stock propre : ajustez les ml du flacon ouvert dont il est puisé.");
    const delta = input.reason === "INVENTAIRE" ? input.counted - row.openMl : -input.ml;
    await adjustPool(tx, input.variantId, delta, input.reason, { userId: by.id, note: input.note ?? null });
    await audit(tx, {
      userId: by.id, action: "stock.adjustOpenMl", entity: "Variant", entityId: input.variantId, ip,
      diff: { sku: row.sku, reason: input.reason, openMl: [row.openMl, row.openMl + delta] },
    });
    return { openMl: row.openMl + delta, reservedMl: row.reservedMl, deltaMl: delta };
  });
  invalidateCache();
  return out;
}
