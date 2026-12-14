import { createHmac } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.js";
import { env } from "../../config/env.js";
import { AppError, fieldError, notFound, tooMany } from "../../lib/errors.js";
import { lineTotal, sumDa } from "../../lib/money.js";
import { normalizeAlgerianMobile } from "../../lib/phone.js";
import { prisma } from "../../lib/prisma.js";
import { invalidateCache } from "../../lib/cache.js";
import { algiersDay } from "../../lib/days.js";
import { availableOf } from "../../lib/decant.js";
import { reserve } from "../../lib/stock.js";
import { isKeyClash, orderForKey } from "../../lib/idempotency.js";
import type { OrderInput } from "./store.schema.js";
import { LIMITS } from "../../../../shared/rules.js";

type Db = Prisma.TransactionClient | typeof prisma;
type Line = { variantId: string; qty: number };

const conc: Record<string, string> = { EXTRAIT: "Extrait", PARFUM: "Parfum", EDP: "EDP", EDT: "EDT", EDC: "EDC", HUILE: "Huile", BRUME: "Brume" };

/** "EDP 100 ml", "50 g": the label snapshotted on order lines. */
export const variantLabel = (v: { concentration: string | null; size: unknown; sizeUnit: string }) =>
  `${v.concentration ? `${conc[v.concentration] ?? v.concentration} ` : ""}${Number(v.size)} ${v.sizeUnit === "G" ? "g" : "ml"}`;

/** Promotions are deferred (D-008): the single hook where they will plug in. */
function applyDiscounts(_subtotal: number, _lines: { variantId: string; qty: number; unitPriceDa: number }[]): number {
  return 0;
}

/**
 * Server-side totals. Client prices and fees are never trusted: everything is recomputed
 * from the database (SECURITY.md). Lines that cannot be sold are reported, not silently dropped.
 */
export async function quote(db: Db, items: Line[], wilayaCode?: number, deliveryMode?: "HOME" | "DESK") {
  const merged = new Map<string, number>();
  for (const i of items) merged.set(i.variantId, Math.min(LIMITS.qtyMax, (merged.get(i.variantId) ?? 0) + i.qty));
  const variants = await db.variant.findMany({
    where: { id: { in: [...merged.keys()] } },
    include: {
      decantSource: { select: { openMl: true, reservedMl: true } },
      product: {
        select: { slug: true, nameFr: true, nameAr: true, status: true, deletedAt: true, brand: { select: { name: true } }, images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } } },
      },
    },
  });
  const lines = [...merged.entries()].map(([variantId, qty]) => {
    const v = variants.find((x) => x.id === variantId);
    const sellable = v && v.isActive && v.product.status === "ACTIVE" && !v.product.deletedAt;
    if (!v || !sellable) return { variantId, qty, unavailable: true as const };
    // A décant counts from its bottle's ml pool (D-082), never from a client-sent figure.
    const available = availableOf(v);
    return {
      variantId, qty, unavailable: false as const,
      available, enough: available >= qty,
      unitPriceDa: v.priceDa, compareAtDa: v.compareAtDa, lineTotalDa: lineTotal(v.priceDa, qty),
      productSlug: v.product.slug, productNameFr: v.product.nameFr, productNameAr: v.product.nameAr, brand: v.product.brand.name,
      image: v.product.images[0]?.url ?? null,
      concentration: v.concentration, size: Number(v.size), sizeUnit: v.sizeUnit,
      label: variantLabel(v),
      /** Poured from an opened bottle (D-082): the shopper sees « décant » on the line (UX audit 2026-12). */
      decant: Boolean(v.decantSourceId),
    };
  });
  const sellable = lines.filter((l) => !l.unavailable);
  const subtotalDa = sumDa(sellable.map((l) => l.lineTotalDa));
  const discountDa = applyDiscounts(subtotalDa, sellable);

  let delivery: { feeDa: number; delayMinDays: number; delayMaxDays: number; available: boolean } | null = null;
  if (wilayaCode && deliveryMode) {
    const w = await db.wilaya.findUnique({ where: { code: wilayaCode } });
    if (!w) throw fieldError(400, "WILAYA_UNKNOWN", "body.wilayaCode", "Wilaya inconnue");
    const available = deliveryMode === "HOME" ? w.homeEnabled : w.deskEnabled;
    delivery = { feeDa: deliveryMode === "HOME" ? w.homeFeeDa : w.deskFeeDa, delayMinDays: w.delayMinDays, delayMaxDays: w.delayMaxDays, available };
  }
  const deliveryFeeDa = delivery?.available ? delivery.feeDa : 0;
  return { lines, subtotalDa, discountDa, deliveryFeeDa, delivery, totalDa: subtotalDa - discountDa + deliveryFeeDa };
}

const ipHash = (ip: string | undefined) => (ip ? createHmac("sha256", env.SESSION_SECRET).update(`ip:${ip}`).digest("hex").slice(0, 32) : null);

export async function nextNumber(tx: Prisma.TransactionClient, prefix: string) {
  // The year in Algiers, whatever the host's zone (staging runs in UTC; server audit B12).
  const year = Number(algiersDay().slice(0, 4));
  const row = await tx.orderCounter.upsert({ where: { year }, create: { year, last: 1 }, update: { last: { increment: 1 } } });
  return `${prefix}-${year}-${String(row.last).padStart(6, "0")}`;
}

const refused = (code: string, message: string) => new AppError(422, code, message);

/** Unconfirmed web orders one visitor IP may hold at a time (owner, security audit S2). */
const OPEN_ORDERS_PER_IP = 5;

/** The same order sent again within this window (an answer lost on a weak network) gives back the first one (D-092). */
const RESEND_WINDOW_MS = 2 * 60_000;

/** The order this attempt repeats: same phone, same lines and quantities, same visitor, within RESEND_WINDOW_MS. */
async function repeatedOrder(input: OrderInput, ipKey: string | null) {
  if (!ipKey) return null;
  const since = new Date(Date.now() - RESEND_WINDOW_MS);
  const recent = await prisma.order.findMany({
    where: { phoneNormalized: input.phone, source: "WEB", ipHash: ipKey, createdAt: { gte: since }, status: { notIn: ["ANNULEE"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, number: true, totalDa: true, items: { select: { variantId: true, qty: true } } },
  });
  const key = (items: { variantId: string | null; qty: number }[]) => items.map((i) => `${i.variantId}:${i.qty}`).sort().join(",");
  const wanted = key(input.items);
  const hit = recent.find((o) => key(o.items) === wanted);
  return hit ? { id: hit.id, number: hit.number, totalDa: hit.totalDa } : null;
}

export async function placeOrder(input: OrderInput, ip?: string) {
  // Bot signals: honeypot filled, or the form submitted faster than a human can type. The client
  // waits out the 3 s itself before sending, so a real shopper never sees this (forms audit FM2).
  if (input.website || input.elapsedMs < 3000) throw refused("BOT_SUSPECT", "Commande refusée. Réessayez dans un instant.");

  // The same attempt sent again (an answer lost, a double send, another network): the first order (audit E2).
  const known = await orderForKey(input.idempotencyKey, "WEB");
  if (known) return { id: known.id, number: known.number, totalDa: known.totalDa };

  const phone = input.phone;
  if (await prisma.phoneBlacklist.findUnique({ where: { phoneNormalized: phone } })) {
    throw refused("ORDER_REFUSED", "Nous ne pouvons pas valider cette commande en ligne. Contactez-nous sur WhatsApp.");
  }
  const ipKey = ipHash(ip);
  const again = await repeatedOrder(input, ipKey);
  if (again) return again;

  // Unconfirmed web orders hold stock until staff call (D-009). One connection may hold only a few at a time, so
  // invented phone numbers cannot empty a bottle or a décant pool for days (security audit S2).
  if (ipKey && (await prisma.order.count({ where: { ipHash: ipKey, source: "WEB", status: "NOUVELLE" } })) >= OPEN_ORDERS_PER_IP) throw tooMany();

  const hourAgo = new Date(Date.now() - 3_600_000);
  if ((await prisma.order.count({ where: { phoneNormalized: phone, source: "WEB", createdAt: { gte: hourAgo } } })) >= 3) {
    throw new AppError(429, "TOO_MANY_ORDERS", "Plusieurs commandes viennent d’être passées avec ce numéro. Nous vous appelons pour les confirmer.");
  }
  const commune = await prisma.commune.findUnique({ where: { id: input.communeId } });
  if (!commune || commune.wilayaCode !== input.wilayaCode) throw fieldError(400, "COMMUNE_MISMATCH", "body.communeId", "Commune inconnue pour cette wilaya");

  const settings = await prisma.setting.findUnique({ where: { key: "orders" } });
  const cfg = (settings?.value ?? {}) as { duplicateWindowMinutes?: number; numberPrefix?: string };

  const create = () => prisma.$transaction(async (tx) => {
    const q = await quote(tx, input.items, input.wilayaCode, input.deliveryMode);
    if (q.lines.some((l) => l.unavailable)) throw new AppError(409, "LINE_UNAVAILABLE", "Un article n’est plus disponible. Mettez votre panier à jour.");
    if (!q.delivery?.available) throw fieldError(409, "MODE_UNAVAILABLE", "body.deliveryMode", "Ce mode de livraison n’est pas disponible pour cette wilaya.");
    const lines = q.lines.filter((l): l is Extract<(typeof q.lines)[number], { unavailable: false }> => !l.unavailable);

    const windowStart = new Date(Date.now() - (cfg.duplicateWindowMinutes ?? 30) * 60_000);
    const recent = await tx.order.findMany({
      where: { phoneNormalized: phone, source: "WEB", createdAt: { gte: windowStart }, status: { notIn: ["ANNULEE"] } },
      select: { items: { select: { variantId: true } } },
    });
    const key = lines.map((l) => l.variantId).sort().join(",");
    const duplicate = recent.some((o) => o.items.map((i) => i.variantId).sort().join(",") === key);

    const created = await tx.order.create({
      data: {
        number: await nextNumber(tx, cfg.numberPrefix ?? "AP"),
        source: "WEB",
        status: "NOUVELLE",
        customerName: input.name,
        phone: phone,
        phoneNormalized: phone,
        wilayaCode: input.wilayaCode,
        communeId: input.communeId,
        address: input.deliveryMode === "HOME" ? input.address : null,
        deliveryMode: input.deliveryMode,
        note: input.note || null,
        subtotalDa: q.subtotalDa,
        deliveryFeeDa: q.deliveryFeeDa,
        discountDa: q.discountDa,
        totalDa: q.totalDa,
        paymentMethod: "COD",
        isFlaggedDuplicate: duplicate,
        ipHash: ipKey,
        idempotencyKey: input.idempotencyKey ?? null,
        items: {
          create: lines.map((l) => ({
            variantId: l.variantId, qty: l.qty, unitPriceDa: l.unitPriceDa, lineTotalDa: l.lineTotalDa,
            productNameSnapshot: `${l.brand} ${l.productNameFr}`, variantLabelSnapshot: l.label,
          })),
        },
        statusEvents: { create: { toStatus: "NOUVELLE", note: "Commande passée sur le site" } },
      },
      select: { id: true, number: true, totalDa: true },
    });
    // Reserve stock atomically: the guarded UPDATE fails if another order took the last units (or,
    // for a décant, the last ml of its opened bottle), and the whole order rolls back with it.
    for (const l of lines) {
      await reserve(tx, l.variantId, l.qty, `${l.productNameFr} ${l.label}`, { orderId: created.id, note: created.number }, "Réduisez la quantité.");
    }
    return created;
  });
  let order;
  try {
    order = await create();
  } catch (err) {
    // Two sends of one attempt raced: the other one committed first, so its order is this one.
    const first = isKeyClash(err) ? await orderForKey(input.idempotencyKey, "WEB") : null;
    if (first) return { id: first.id, number: first.number, totalDa: first.totalDa };
    throw err;
  }
  invalidateCache(); // availability changed
  return order;
}

/**
 * Tracking requires the order number AND the phone; any mismatch is a plain 404 (no oracle).
 * Both go into one lookup, so a wrong phone loads nothing and answers as fast as a wrong number (security audit S7).
 */
export async function track(number: string, rawPhone: string) {
  const phone = normalizeAlgerianMobile(rawPhone);
  if (!phone) throw notFound("Aucune commande ne correspond à ce numéro et ce téléphone");
  const order = await prisma.order.findFirst({
    where: { number, phoneNormalized: phone },
    select: {
      number: true, status: true, createdAt: true, deliveryMode: true, carrierName: true, trackingNumber: true,
      subtotalDa: true, deliveryFeeDa: true, discountDa: true, totalDa: true,
      wilaya: { select: { nameFr: true, nameAr: true, delayMinDays: true, delayMaxDays: true } },
      commune: { select: { nameFr: true, nameAr: true } },
      items: {
        select: {
          productNameSnapshot: true, variantLabelSnapshot: true, unitPriceDa: true, qty: true, lineTotalDa: true,
          variant: { select: { decantSourceId: true, product: { select: { images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } } } } } },
        },
      },
      statusEvents: { orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } },
    },
  });
  if (!order) throw notFound("Aucune commande ne correspond à ce numéro et ce téléphone");
  const { items, ...rest } = order;
  // The picture is today's first photo (no snapshot); null once the product or its photos are gone.
  return { ...rest, items: items.map(({ variant, ...i }) => ({ ...i, decant: Boolean(variant?.decantSourceId), image: variant?.product.images[0]?.url ?? null })) };
}
