import type { Prisma } from "../../generated/prisma/client.js";
import { audit } from "../../lib/audit.js";
import { coded, fieldError, forbidden, notFound } from "../../lib/errors.js";
import { isKeyClash, orderForKey } from "../../lib/idempotency.js";
import { lineTotal, sumDa } from "../../lib/money.js";
import { prisma } from "../../lib/prisma.js";
import { can } from "../../lib/roles.js";
import { sellDirect } from "../../lib/stock.js";
import { fold } from "../../lib/text.js";
import { availableOf } from "../../lib/decant.js";
import { cached, invalidateCache } from "../../lib/cache.js";
import { algiersDay, dayRange } from "../../lib/days.js";
import type { AuthUser } from "../../middleware/auth.js";
import { nextNumber, variantLabel } from "../store/checkout.service.js";
import type { SaleInput } from "./pos.schema.js";

/**
 * The counter sells what is on the shelf: any active size of a product that is not deleted,
 * online or not (a draft can already be in the shop). Units reserved by web orders are never sold.
 */
const sellableWhere = { isActive: true, product: { deletedAt: null } } satisfies Prisma.VariantWhereInput;

const itemSelect = {
  id: true, sku: true, concentration: true, size: true, sizeUnit: true, priceDa: true, compareAtDa: true, stock: true, reserved: true,
  decantSourceId: true, decantSource: { select: { openMl: true, reservedMl: true } },
  barcodes: { select: { code: true } },
  product: { select: { id: true, nameFr: true, status: true, brand: { select: { name: true } }, images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } } } },
} satisfies Prisma.VariantSelect;

type Row = Prisma.VariantGetPayload<{ select: typeof itemSelect }>;
const toItem = (v: Row) => ({
  variantId: v.id, sku: v.sku, label: variantLabel(v), name: `${v.product.brand.name} ${v.product.nameFr}`, priceDa: v.priceDa,
  // A décant sells from its opened bottle's ml (D-082); the till shows it as such.
  available: availableOf(v), decant: Boolean(v.decantSourceId),
  // D-084: the till shows a décant as the free ml of its bottle (« 64 ml dispo »).
  freeMl: v.decantSourceId && v.decantSource ? Math.max(0, v.decantSource.openMl - v.decantSource.reservedMl) : null,
  image: v.product.images[0]?.url ?? null, online: v.product.status === "ACTIVE",
  barcode: v.barcodes[0]?.code ?? null,
});

/** Scanner input: exact barcode first, then SKU (labels printed in the shop). */
export async function lookup(code: string) {
  const byBarcode = await prisma.barcode.findUnique({ where: { code }, select: { variant: { select: { ...itemSelect, isActive: true, product: { select: { ...itemSelect.product.select, deletedAt: true } } } } } });
  const v =
    byBarcode && byBarcode.variant.isActive && !byBarcode.variant.product.deletedAt
      ? byBarcode.variant
      : await prisma.variant.findFirst({ where: { ...sellableWhere, sku: code.toUpperCase() }, select: itemSelect });
  if (!v) throw notFound(`Aucun article pour le code ${code}`);
  return toItem(v as Row);
}

/**
 * Every sellable size with its folded search text, kept 60 s (server audit P1): the seller types several
 * searches in a row. Any stock change clears it (admin writes, checkout, auto-release: `invalidateCache`),
 * so the availability shown is never older than the last sale.
 */
const searchable = () =>
  cached("pos-search", 60_000, async () => {
    const rows = await prisma.variant.findMany({ where: sellableWhere, select: itemSelect, orderBy: [{ product: { nameFr: "asc" } }, { sort: "asc" }] });
    return rows.map((v) => ({ text: fold(`${v.product.brand.name} ${v.product.nameFr} ${v.sku}`), item: toItem(v) }));
  });

/** Typed search for items without a label: brand, name, SKU (accent-insensitive). */
export async function search(q: string) {
  const needle = fold(q);
  return (await searchable()).filter((r) => r.text.includes(needle)).slice(0, 20).map((r) => r.item);
}

/**
 * The till discount in DA (D-058): a percentage is taken on the server's subtotal and rounded down
 * to the dinar; an amount larger than the subtotal is refused rather than silently cut.
 */
function discountOf(subtotalDa: number, d: SaleInput["discount"]): number {
  if (!d || d.value === 0) return 0;
  const amount = d.type === "PERCENT" ? Math.floor((subtotalDa * d.value) / 100) : d.value;
  if (amount > subtotalDa) throw fieldError(400, "DISCOUNT_OVER", "body.discount.value", `La remise (${amount} DA) dépasse le sous-total (${subtotalDa} DA).`, { max: subtotalDa });
  return amount;
}

export async function sell(by: AuthUser, input: SaleInput, ip?: string) {
  if (input.discount && input.discount.value > 0 && !can(by.role, "pos:discount")) throw forbidden();
  // A retry after a lost answer (till Wi-Fi): the sale already made, never a second one (audit E1).
  const known = await orderForKey(input.idempotencyKey, "BOUTIQUE", by.id);
  if (known) return known;
  const run = () => prisma.$transaction(async (tx) => {
    const variants = await tx.variant.findMany({ where: { ...sellableWhere, id: { in: input.items.map((i) => i.variantId) } }, select: itemSelect });
    // Prices always come from the catalogue, never from the till (SECURITY.md).
    const lines = input.items.map((i) => {
      const v = variants.find((x) => x.id === i.variantId);
      if (!v) throw coded(409, "LINE_UNAVAILABLE", "Un article du panier n’est plus en vente. Retirez-le et scannez à nouveau.");
      return { v, qty: i.qty, name: `${v.product.brand.name} ${v.product.nameFr}`, label: variantLabel(v), lineTotalDa: lineTotal(v.priceDa, i.qty) };
    });
    const subtotalDa = sumDa(lines.map((l) => l.lineTotalDa));
    const discountDa = discountOf(subtotalDa, input.discount);
    const totalDa = subtotalDa - discountDa;

    const settings = await tx.setting.findUnique({ where: { key: "orders" } });
    const prefix = (settings?.value as { numberPrefix?: string } | null)?.numberPrefix ?? "AP";
    const order = await tx.order.create({
      data: {
        number: await nextNumber(tx, prefix),
        source: "BOUTIQUE",
        status: "LIVREE",
        customerName: input.customerName || "Client boutique",
        phone: input.phone,
        phoneNormalized: input.phone,
        deliveryMode: "PICKUP",
        note: input.note || null,
        subtotalDa,
        deliveryFeeDa: 0,
        discountDa,
        totalDa,
        paymentMethod: "CASH",
        sellerId: by.id,
        idempotencyKey: input.idempotencyKey ?? null,
        confirmedAt: new Date(),
        deliveredAt: new Date(),
        items: {
          create: lines.map((l) => ({
            variantId: l.v.id, qty: l.qty, unitPriceDa: l.v.priceDa, lineTotalDa: l.lineTotalDa, productNameSnapshot: l.name, variantLabelSnapshot: l.label,
          })),
        },
        statusEvents: { create: { toStatus: "LIVREE", userId: by.id, note: "Vente boutique" } },
      },
      select: { id: true, number: true, subtotalDa: true, discountDa: true, totalDa: true },
    });
    for (const l of lines) await sellDirect(tx, l.v.id, l.qty, `${l.name} ${l.label}`, { orderId: order.id, userId: by.id, note: order.number });
    await audit(tx, { userId: by.id, action: "pos.sale", entity: "Order", entityId: order.id, diff: {
        number: order.number, subtotalDa, totalDa, lines: lines.length,
        // Every discount is logged with what the seller typed and what it came to (D-058).
        ...(discountDa > 0 && input.discount ? { discount: { type: input.discount.type, value: input.discount.value, amountDa: discountDa } } : {}),
      }, ip });
    return order;
  });
  let sale;
  try {
    sale = await run();
  } catch (err) {
    const first = isKeyClash(err) ? await orderForKey(input.idempotencyKey, "BOUTIQUE", by.id) : null;
    if (first) return first;
    throw err;
  }
  invalidateCache(); // availability changed on the shop
  return sale;
}

const dayBounds = (day = algiersDay()) => ({ day, ...dayRange(day, day) });

/** One day of counter sales. A vendeur only ever sees their own (D-015). */
export async function sales(by: AuthUser, q: { day?: string; seller: "me" | "all" }) {
  const { day, start, end } = dayBounds(q.day);
  const mineOnly = q.seller === "me" || !can(by.role, "dashboard:read");
  const rows = await prisma.order.findMany({
    where: { source: "BOUTIQUE", createdAt: { gte: start, lt: end }, ...(mineOnly ? { sellerId: by.id } : {}) },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, number: true, createdAt: true, status: true, subtotalDa: true, discountDa: true, totalDa: true, customerName: true,
      seller: { select: { name: true } }, items: { select: { qty: true, productNameSnapshot: true, variantLabelSnapshot: true } },
    },
  });
  const kept = rows.filter((r) => r.status === "LIVREE");
  return {
    day, scope: mineOnly ? "me" : "all",
    totals: { count: kept.length, totalDa: sumDa(kept.map((r) => r.totalDa)), units: kept.reduce((s, r) => s + r.items.reduce((a, i) => a + i.qty, 0), 0) },
    items: rows,
  };
}

/** Everything a receipt needs, in one call (store info + paper width are not readable by vendeurs otherwise). */
export async function receipt(by: AuthUser, id: string) {
  const o = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true, number: true, source: true, status: true, createdAt: true, customerName: true, subtotalDa: true, discountDa: true, totalDa: true, sellerId: true,
      seller: { select: { name: true } }, items: { orderBy: { id: "asc" }, select: { id: true, qty: true, unitPriceDa: true, lineTotalDa: true, productNameSnapshot: true, variantLabelSnapshot: true } },
    },
  });
  if (!o || o.source !== "BOUTIQUE") throw notFound("Ticket introuvable");
  if (!can(by.role, "orders:write") && o.sellerId !== by.id) throw forbidden();
  const settings = await prisma.setting.findMany({ where: { key: { in: ["store", "pos"] } } });
  const get = (k: string) => settings.find((s) => s.key === k)?.value as Record<string, unknown> | undefined;
  const store = get("store") ?? {};
  const { sellerId: _s, ...sale } = o;
  return {
    sale,
    store: { name: store.name ?? "Amir Parfume", nameAr: store.nameAr ?? null, addressFr: store.addressFr ?? null, phone: store.phone ?? null, legal: store.legal ?? null },
    receiptWidthMm: (get("pos")?.receiptWidthMm as number | undefined) === 58 ? 58 : 80,
  };
}
