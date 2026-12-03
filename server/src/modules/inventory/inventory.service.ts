import type { Prisma } from "../../generated/prisma/client.js";
import { audit } from "../../lib/audit.js";
import { notFound } from "../../lib/errors.js";
import { paged, skipTake } from "../../lib/pagination.js";
import { prisma } from "../../lib/prisma.js";
import { adjust } from "../../lib/stock.js";
import { fold } from "../../lib/text.js";
import type { AuthUser } from "../../middleware/auth.js";
import { variantLabel } from "../store/checkout.service.js";
import type { AdjustInput, MovementsQuery, StockListQuery } from "./inventory.schema.js";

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
      barcodes: { select: { code: true } },
      product: { select: { id: true, nameFr: true, nameAr: true, status: true, brand: { select: { name: true } }, images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } } } },
    },
  });
  const needle = q.q ? fold(q.q) : "";
  let items = rows.map((v) => ({
    ...v, size: Number(v.size), label: variantLabel(v), available: v.stock - v.reserved,
    low: v.isActive && v.stock - v.reserved <= v.lowStockThreshold,
  }));
  if (needle) {
    items = items.filter(
      (v) => fold(`${v.product.brand.name} ${v.product.nameFr} ${v.sku}`).includes(needle) || v.barcodes.some((b) => b.code === q.q),
    );
  }
  if (q.filter === "low") items = items.filter((v) => v.low);
  if (q.filter === "out") items = items.filter((v) => v.isActive && v.available <= 0);
  if (q.filter === "reserved") items = items.filter((v) => v.reserved > 0);
  if (q.sort === "available") items.sort((a, b) => a.available - b.available);
  const counts = {
    all: rows.length,
    low: rows.filter((v) => v.isActive && v.stock - v.reserved <= v.lowStockThreshold).length,
    out: rows.filter((v) => v.isActive && v.stock - v.reserved <= 0).length,
    units: rows.reduce((s, v) => s + v.stock, 0),
    reserved: rows.reduce((s, v) => s + v.reserved, 0),
  };
  const { skip, take } = skipTake(q);
  return { ...paged(items.slice(skip, skip + take), items.length, q), counts };
}

export async function movements(q: MovementsQuery) {
  const where: Prisma.StockMovementWhereInput = { variantId: q.variantId, reason: q.reason };
  const [rows, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...skipTake(q),
      include: {
        user: { select: { name: true } },
        order: { select: { id: true, number: true } },
        variant: { select: { sku: true, concentration: true, size: true, sizeUnit: true, product: { select: { nameFr: true, nameAr: true, brand: { select: { name: true } } } } } },
      },
    }),
    prisma.stockMovement.count({ where }),
  ]);
  const items = rows.map(({ variant, ...m }) => ({ ...m, variant: { sku: variant.sku, label: variantLabel(variant), product: variant.product } }));
  return paged(items, total, q);
}

export async function adjustStock(by: AuthUser, input: AdjustInput, ip?: string) {
  return prisma.$transaction(async (tx) => {
    // Lock the row so an inventory count compares against the stock as it is right now.
    const [row] = await tx.$queryRaw<{ stock: number; reserved: number; sku: string }[]>`SELECT "stock", "reserved", "sku" FROM "variants" WHERE "id" = ${input.variantId} FOR UPDATE`;
    if (!row) throw notFound("Contenance introuvable");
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
