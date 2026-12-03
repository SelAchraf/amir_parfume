import type { OrderStatus, Prisma } from "../../generated/prisma/client.js";
import { audit } from "../../lib/audit.js";
import { invalidateCache } from "../../lib/cache.js";
import { toCsv } from "../../lib/csv.js";
import { AppError, badRequest, conflict, forbidden, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { lineTotal, sumDa } from "../../lib/money.js";
import { paged, skipTake, type PageQuery } from "../../lib/pagination.js";
import { formatAlgerianMobile } from "../../lib/phone.js";
import { prisma } from "../../lib/prisma.js";
import { can } from "../../lib/roles.js";
import { adjust, release, reserve, sellReserved } from "../../lib/stock.js";
import type { AuthUser } from "../../middleware/auth.js";
import { deliveryProvider } from "../delivery/provider.js";
import { variantLabel } from "../store/checkout.service.js";
import type { OrderFilters, Status } from "./orders.schema.js";

type Tx = Prisma.TransactionClient;
type Actor = Pick<AuthUser, "id" | "role"> | null;

// ───────────── Status flow (D-009) ─────────────

/** Allowed next statuses. Terminal: Retournée, Annulée. */
export const FLOW: Record<Status, Status[]> = {
  NOUVELLE: ["CONFIRMEE", "ANNULEE"],
  CONFIRMEE: ["PREPAREE", "EXPEDIEE", "ANNULEE"],
  PREPAREE: ["EXPEDIEE", "ANNULEE"],
  EXPEDIEE: ["LIVREE", "RETOURNEE"],
  LIVREE: ["RETOURNEE"],
  RETOURNEE: [],
  ANNULEE: [],
};
const HOLDING: Status[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE"];
const CLOSED: Status[] = ["LIVREE", "RETOURNEE", "ANNULEE"];

/** A web order holds a stock reservation until it ships or is cancelled. */
const holdsReservation = (o: { source: string; status: Status }) => o.source === "WEB" && HOLDING.includes(o.status);

/** D-015: a Vendeur may only confirm or cancel an order that has not been prepared yet. */
function assertRoleMayMove(by: Actor, from: Status, to: Status) {
  if (!by || can(by.role, "orders:write")) return;
  const ok = (to === "CONFIRMEE" || to === "ANNULEE") && (from === "NOUVELLE" || from === "CONFIRMEE");
  if (!ok) throw forbidden();
}

type Movable = {
  id: string; number: string; status: Status; source: string; carrierName: string | null; trackingNumber: string | null;
  items: { variantId: string | null; qty: number }[];
};

const movableSelect = {
  id: true, number: true, status: true, source: true, carrierName: true, trackingNumber: true,
  items: { select: { variantId: true, qty: true } },
} satisfies Prisma.OrderSelect;

/**
 * Moves an order to `to` inside `tx`: checks the flow and the role, applies the stock effect
 * (cancel → release, ship → sale, return → restock), stamps dates and writes the history row.
 * The UPDATE is guarded by the previous status, so two people acting at once cannot both win.
 */
async function transition(
  tx: Tx,
  order: Movable,
  to: Status,
  by: Actor,
  opts: { note?: string | null; cancelReason?: string | null; carrierName?: string | null; trackingNumber?: string | null; ip?: string },
) {
  const from = order.status;
  if (!FLOW[from].includes(to)) throw conflict(`Passage impossible de « ${from} » à « ${to} »`);
  assertRoleMayMove(by, from, to);

  const ctx = { orderId: order.id, userId: by?.id ?? null, note: order.number };
  const lines = order.items.filter((i): i is { variantId: string; qty: number } => Boolean(i.variantId));
  if (to === "ANNULEE" && holdsReservation(order)) for (const l of lines) await release(tx, l.variantId, l.qty, ctx);
  if (to === "EXPEDIEE" && holdsReservation(order)) for (const l of lines) await sellReserved(tx, l.variantId, l.qty, ctx);
  if (to === "RETOURNEE") for (const l of lines) await adjust(tx, l.variantId, l.qty, "RETOUR", ctx);

  const now = new Date();
  const data: Prisma.OrderUpdateManyMutationInput = { status: to as OrderStatus };
  if (to === "CONFIRMEE") data.confirmedAt = now;
  if (to === "LIVREE") data.deliveredAt = now;
  if (to === "ANNULEE") data.cancelReason = opts.cancelReason ?? null;
  if (to === "EXPEDIEE") {
    data.shippedAt = now;
    Object.assign(data, await deliveryProvider().ship(order, { carrierName: opts.carrierName, trackingNumber: opts.trackingNumber }));
  }
  const { count } = await tx.order.updateMany({ where: { id: order.id, status: from as OrderStatus }, data });
  if (count !== 1) throw conflict("La commande a été modifiée entre-temps. Rechargez la page.");
  await tx.orderStatusEvent.create({
    data: { orderId: order.id, fromStatus: from as OrderStatus, toStatus: to as OrderStatus, userId: by?.id ?? null, note: opts.note ?? (to === "ANNULEE" ? opts.cancelReason : null) ?? null },
  });
  await audit(tx, {
    userId: by?.id ?? null, action: "order.status", entity: "Order", entityId: order.id, ip: opts.ip,
    diff: { number: order.number, status: [from, to], ...(opts.cancelReason ? { cancelReason: opts.cancelReason } : {}) },
  });
}

async function loadMovable(id: string): Promise<Movable> {
  const o = await prisma.order.findUnique({ where: { id }, select: movableSelect });
  if (!o) throw notFound("Commande introuvable");
  return o as Movable;
}

export async function changeStatus(
  by: AuthUser,
  id: string,
  body: { status: Status; note?: string | null; cancelReason?: string | null; carrierName?: string | null; trackingNumber?: string | null },
  ip?: string,
) {
  const order = await loadMovable(id);
  if (order.status === body.status) throw conflict("La commande a déjà ce statut");
  await prisma.$transaction((tx) => transition(tx, order, body.status, by, { ...body, ip }));
  return detail(id);
}

// ───────────── Call log ─────────────

const CALLABLE: Status[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE"];

export async function logCall(
  by: AuthUser,
  id: string,
  body: { outcome: "PAS_DE_REPONSE" | "RAPPELER" | "CONFIRMEE" | "ANNULEE" | "FAUX_NUMERO"; note?: string | null; callbackAt?: string; cancelReason?: string | null },
  ip?: string,
) {
  const order = await loadMovable(id);
  if (!CALLABLE.includes(order.status)) throw conflict("Cette commande est clôturée");
  await prisma.$transaction(async (tx) => {
    await tx.callAttempt.create({
      data: { orderId: id, agentId: by.id, outcome: body.outcome, note: body.note ?? null, callbackAt: body.outcome === "RAPPELER" && body.callbackAt ? new Date(body.callbackAt) : null },
    });
    // The call outcome drives the status: confirmed on the phone → Confirmée; refused or wrong number → Annulée.
    if (body.outcome === "CONFIRMEE" && order.status === "NOUVELLE") {
      await transition(tx, order, "CONFIRMEE", by, { note: body.note ?? "Confirmée par téléphone", ip });
    }
    if ((body.outcome === "ANNULEE" || body.outcome === "FAUX_NUMERO") && FLOW[order.status].includes("ANNULEE")) {
      const reason = body.outcome === "FAUX_NUMERO" ? (body.cancelReason ?? "Faux numéro") : (body.cancelReason ?? "Annulée par le client");
      await transition(tx, order, "ANNULEE", by, { cancelReason: reason, ip });
    }
  });
  return detail(id);
}

// ───────────── Reads ─────────────

/** Algiers is UTC+1 all year (no DST). */
const dayStart = (d: string) => new Date(`${d}T00:00:00+01:00`);

function whereOf(f: OrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {
    status: f.status?.length ? { in: f.status as OrderStatus[] } : undefined,
    source: f.source,
    wilayaCode: f.wilayaCode,
    ...(f.flagged ? { isFlaggedDuplicate: true } : {}),
  };
  if (f.from || f.to) {
    where.createdAt = {
      ...(f.from ? { gte: dayStart(f.from) } : {}),
      ...(f.to ? { lt: new Date(dayStart(f.to).getTime() + 86_400_000) } : {}),
    };
  }
  if (f.q) {
    const digits = f.q.replace(/\D/g, "").replace(/^(213|0)/, "");
    where.OR = [
      { number: { contains: f.q.toUpperCase() } },
      { customerName: { contains: f.q, mode: "insensitive" } },
      ...(digits.length >= 4 ? [{ phoneNormalized: { contains: digits } }] : []),
      { trackingNumber: { contains: f.q, mode: "insensitive" } },
    ];
  }
  return where;
}

const rowSelect = {
  id: true, number: true, createdAt: true, source: true, status: true, customerName: true, phone: true, deliveryMode: true,
  totalDa: true, isFlaggedDuplicate: true,
  wilaya: { select: { code: true, nameFr: true, nameAr: true } },
  commune: { select: { nameFr: true, nameAr: true } },
  items: { select: { qty: true } },
  _count: { select: { callAttempts: true } },
} satisfies Prisma.OrderSelect;

export async function list(q: OrderFilters & PageQuery) {
  const where = whereOf(q);
  const [rows, total, counts] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, ...skipTake(q), select: rowSelect }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const items = rows.map(({ items, _count, ...o }) => ({ ...o, itemCount: items.reduce((s, i) => s + i.qty, 0), calls: _count.callAttempts }));
  return { ...paged(items, total, q), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
}

/** Polled by the admin every 30 s: unread badge and the new-order chime (D-016). */
export async function pulse() {
  const [toConfirm, latest] = await Promise.all([
    prisma.order.count({ where: { status: "NOUVELLE" } }),
    prisma.order.findFirst({ where: { source: "WEB" }, orderBy: { createdAt: "desc" }, select: { id: true, number: true, createdAt: true } }),
  ]);
  return { toConfirm, latest };
}

type History = { total: number; delivered: number; returned: number; cancelled: number };

async function phoneHistory(phones: string[], excludeIds: string[]): Promise<Map<string, History>> {
  const out = new Map<string, History>();
  if (!phones.length) return out;
  const rows = await prisma.order.groupBy({
    by: ["phoneNormalized", "status"],
    where: { phoneNormalized: { in: phones }, id: { notIn: excludeIds } },
    _count: { _all: true },
  });
  for (const r of rows) {
    const h = out.get(r.phoneNormalized) ?? { total: 0, delivered: 0, returned: 0, cancelled: 0 };
    h.total += r._count._all;
    if (r.status === "LIVREE") h.delivered += r._count._all;
    if (r.status === "RETOURNEE") h.returned += r._count._all;
    if (r.status === "ANNULEE") h.cancelled += r._count._all;
    out.set(r.phoneNormalized, h);
  }
  return out;
}

/**
 * Orders waiting for a confirmation call, in the order an agent should dial them:
 * callbacks that are due, then never-called orders (oldest first), then orders already tried
 * (least recently first), then callbacks planned for later.
 */
export async function queue() {
  const rows = await prisma.order.findMany({
    where: { status: "NOUVELLE" },
    orderBy: { createdAt: "asc" },
    take: 300,
    select: {
      id: true, number: true, createdAt: true, source: true, customerName: true, phone: true, phoneNormalized: true, deliveryMode: true,
      address: true, note: true, totalDa: true, deliveryFeeDa: true, isFlaggedDuplicate: true,
      wilaya: { select: { code: true, nameFr: true, nameAr: true } },
      commune: { select: { nameFr: true, nameAr: true } },
      items: { select: { productNameSnapshot: true, variantLabelSnapshot: true, qty: true } },
      callAttempts: { orderBy: { createdAt: "desc" }, select: { outcome: true, note: true, createdAt: true, callbackAt: true, agent: { select: { name: true } } } },
    },
  });
  const phones = [...new Set(rows.map((r) => r.phoneNormalized))];
  const [history, blocked] = await Promise.all([
    phoneHistory(phones, rows.map((r) => r.id)),
    prisma.phoneBlacklist.findMany({ where: { phoneNormalized: { in: phones } }, select: { phoneNormalized: true } }),
  ]);
  const blockedSet = new Set(blocked.map((b) => b.phoneNormalized));
  const now = Date.now();
  const items = rows.map(({ phoneNormalized, callAttempts, ...o }) => {
    const last = callAttempts[0] ?? null;
    const nextCallAt = last?.outcome === "RAPPELER" ? last.callbackAt : null;
    const group = nextCallAt ? (nextCallAt.getTime() <= now ? "due" : "later") : last ? "retry" : "new";
    const key = nextCallAt?.getTime() ?? (last ? last.createdAt.getTime() : o.createdAt.getTime());
    return {
      ...o, attempts: callAttempts.length, lastAttempt: last, nextCallAt, group,
      history: history.get(phoneNormalized) ?? { total: 0, delivered: 0, returned: 0, cancelled: 0 },
      blacklisted: blockedSet.has(phoneNormalized), sortKey: key,
    };
  });
  const rank = { due: 0, new: 1, retry: 2, later: 3 } as const;
  items.sort((a, b) => rank[a.group as keyof typeof rank] - rank[b.group as keyof typeof rank] || a.sortKey - b.sortKey);
  return { items: items.map(({ sortKey: _k, ...i }) => i) };
}

export async function detail(id: string) {
  const o = await prisma.order.findUnique({
    where: { id },
    include: {
      wilaya: { select: { code: true, nameFr: true, nameAr: true, homeFeeDa: true, deskFeeDa: true } },
      commune: { select: { id: true, nameFr: true, nameAr: true, postCode: true } },
      seller: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: {
          variant: {
            select: {
              id: true, sku: true, stock: true, reserved: true, isActive: true, priceDa: true,
              product: { select: { id: true, nameFr: true, images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } } } },
              barcodes: { select: { code: true }, take: 1 },
            },
          },
        },
      },
      statusEvents: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } },
      callAttempts: { orderBy: { createdAt: "desc" }, include: { agent: { select: { name: true } } } },
    },
  });
  if (!o) throw notFound("Commande introuvable");
  // Anonymous counter sales share an empty phone: never link them to each other.
  const hasPhone = o.phoneNormalized !== "";
  const [others, blocked] = await Promise.all([
    !hasPhone ? [] : prisma.order.findMany({
      where: { phoneNormalized: o.phoneNormalized, id: { not: o.id } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, number: true, status: true, createdAt: true, totalDa: true },
    }),
    !hasPhone ? null : prisma.phoneBlacklist.findUnique({ where: { phoneNormalized: o.phoneNormalized }, select: { reason: true, createdAt: true } }),
  ]);
  const { ipHash: _ip, ...rest } = o;
  return { ...rest, phoneDisplay: formatAlgerianMobile(o.phoneNormalized), next: FLOW[o.status as Status], otherOrders: others, blacklist: blocked };
}

// ───────────── Edits ─────────────

const PII_FIELDS = new Set(["customerName", "phone", "address", "note"]);

export async function updateDetails(
  by: AuthUser,
  id: string,
  body: {
    customerName?: string; phone?: string; wilayaCode?: number; communeId?: number; address?: string | null; deliveryMode?: "HOME" | "DESK";
    note?: string | null; deliveryFeeDa?: number; carrierName?: string | null; trackingNumber?: string | null;
  },
  ip?: string,
) {
  const o = await prisma.order.findUnique({ where: { id } });
  if (!o) throw notFound("Commande introuvable");
  if (CLOSED.includes(o.status as Status)) throw conflict("Commande clôturée : elle ne peut plus être modifiée.");
  const { carrierName, trackingNumber, ...customer } = body;
  const touchesCustomer = Object.values(customer).some((v) => v !== undefined);
  if (touchesCustomer && o.status === "EXPEDIEE") throw conflict("Le colis est parti : seuls le transporteur et le suivi sont modifiables.");
  if (touchesCustomer && o.source !== "WEB") throw conflict("Seules les commandes du site ont une adresse de livraison.");

  const data: Prisma.OrderUncheckedUpdateManyInput = {};
  if (carrierName !== undefined) data.carrierName = carrierName;
  if (trackingNumber !== undefined) data.trackingNumber = trackingNumber;

  if (touchesCustomer) {
    const wilayaCode = body.wilayaCode ?? o.wilayaCode;
    const wilayaChanged = body.wilayaCode !== undefined && body.wilayaCode !== o.wilayaCode;
    const communeId = body.communeId ?? (wilayaChanged ? null : o.communeId);
    if (!wilayaCode || !communeId) throw badRequest("Choisissez la commune de livraison");
    const commune = await prisma.commune.findUnique({ where: { id: communeId }, include: { wilaya: true } });
    if (!commune || commune.wilayaCode !== wilayaCode) throw badRequest("Commune inconnue pour cette wilaya");
    const mode = body.deliveryMode ?? (o.deliveryMode as "HOME" | "DESK");
    const address = body.address !== undefined ? body.address : o.address;
    if (mode === "HOME" && (address?.length ?? 0) < 5) throw badRequest("Adresse requise pour la livraison à domicile");
    const modeChanged = body.deliveryMode !== undefined && body.deliveryMode !== o.deliveryMode;
    const fee = body.deliveryFeeDa ?? (wilayaChanged || modeChanged ? (mode === "HOME" ? commune.wilaya.homeFeeDa : commune.wilaya.deskFeeDa) : o.deliveryFeeDa);
    Object.assign(data, {
      customerName: body.customerName ?? o.customerName,
      ...(body.phone ? { phone: body.phone, phoneNormalized: body.phone } : {}),
      wilayaCode, communeId, deliveryMode: mode,
      address: mode === "HOME" ? address : null,
      note: body.note !== undefined ? body.note : o.note,
      deliveryFeeDa: fee,
      totalDa: o.subtotalDa - o.discountDa + fee,
    });
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({ where: { id, status: o.status, updatedAt: o.updatedAt }, data });
    if (count !== 1) throw conflict("La commande a été modifiée entre-temps. Rechargez la page.");
    // Audit without customer PII: changed personal fields are named, never copied.
    const changed: Record<string, unknown> = { number: o.number };
    const personal: string[] = [];
    for (const [k, v] of Object.entries(data)) {
      const before = (o as Record<string, unknown>)[k];
      if (k === "phoneNormalized" || JSON.stringify(before) === JSON.stringify(v)) continue;
      if (PII_FIELDS.has(k)) personal.push(k);
      else changed[k] = [before ?? null, v ?? null];
    }
    if (personal.length) changed.personal = personal;
    await audit(tx, { userId: by.id, action: "order.update", entity: "Order", entityId: id, diff: changed as Prisma.InputJsonValue, ip });
  });
  return detail(id);
}

/**
 * Replaces the order lines. Existing lines keep the price the customer saw; new lines take the
 * current catalogue price. Reservations follow every quantity change, guarded like checkout.
 */
export async function updateItems(by: AuthUser, id: string, items: { variantId: string; qty: number }[], ip?: string) {
  const o = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!o) throw notFound("Commande introuvable");
  if (o.source !== "WEB" || !HOLDING.includes(o.status as Status)) throw conflict("Les articles ne sont modifiables qu’avant l’expédition.");

  await prisma.$transaction(async (tx) => {
    const ctx = { orderId: id, userId: by.id, note: o.number };
    const wanted = new Map(items.map((i) => [i.variantId, i.qty]));
    const changes: Record<string, [number, number]> = {};

    for (const line of o.items) {
      if (!line.variantId) continue; // variant deleted from the catalogue: the line stays as sold
      const qty = wanted.get(line.variantId);
      if (qty === undefined) {
        await release(tx, line.variantId, line.qty, ctx);
        await tx.orderItem.delete({ where: { id: line.id } });
        changes[`${line.productNameSnapshot} ${line.variantLabelSnapshot}`] = [line.qty, 0];
      } else if (qty !== line.qty) {
        if (qty > line.qty) await reserve(tx, line.variantId, qty - line.qty, `${line.productNameSnapshot} ${line.variantLabelSnapshot}`, ctx);
        else await release(tx, line.variantId, line.qty - qty, ctx);
        await tx.orderItem.update({ where: { id: line.id }, data: { qty, lineTotalDa: lineTotal(line.unitPriceDa, qty) } });
        changes[`${line.productNameSnapshot} ${line.variantLabelSnapshot}`] = [line.qty, qty];
      }
      wanted.delete(line.variantId);
    }

    for (const [variantId, qty] of wanted) {
      const v = await tx.variant.findUnique({
        where: { id: variantId },
        include: { product: { select: { nameFr: true, status: true, deletedAt: true, brand: { select: { name: true } } } } },
      });
      if (!v || !v.isActive || v.product.deletedAt || v.product.status !== "ACTIVE") throw badRequest("Cet article n’est pas en vente");
      const name = `${v.product.brand.name} ${v.product.nameFr}`;
      const label = variantLabel(v);
      await reserve(tx, variantId, qty, `${name} ${label}`, ctx);
      await tx.orderItem.create({
        data: { orderId: id, variantId, qty, unitPriceDa: v.priceDa, lineTotalDa: lineTotal(v.priceDa, qty), productNameSnapshot: name, variantLabelSnapshot: label },
      });
      changes[`${name} ${label}`] = [0, qty];
    }

    const lines = await tx.orderItem.findMany({ where: { orderId: id }, select: { lineTotalDa: true } });
    if (!lines.length) throw badRequest("Au moins un article");
    const subtotalDa = sumDa(lines.map((l) => l.lineTotalDa));
    const { count } = await tx.order.updateMany({
      where: { id, status: o.status, updatedAt: o.updatedAt },
      data: { subtotalDa, totalDa: subtotalDa - o.discountDa + o.deliveryFeeDa },
    });
    if (count !== 1) throw conflict("La commande a été modifiée entre-temps. Rechargez la page.");
    await audit(tx, { userId: by.id, action: "order.items", entity: "Order", entityId: id, diff: { number: o.number, qty: changes, subtotalDa: [o.subtotalDa, subtotalDa] }, ip });
  });
  invalidateCache(); // availability changed
  return detail(id);
}

// ───────────── Export ─────────────

const STATUS_FR: Record<Status, string> = {
  NOUVELLE: "Nouvelle", CONFIRMEE: "Confirmée", PREPAREE: "Préparée", EXPEDIEE: "Expédiée", LIVREE: "Livrée", RETOURNEE: "Retournée", ANNULEE: "Annulée",
};
const MODE_FR = { HOME: "Domicile", DESK: "Stop-desk", PICKUP: "Boutique" } as const;
const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Algiers" });

export async function exportCsv(f: OrderFilters, by: AuthUser, ip?: string) {
  const rows = await prisma.order.findMany({
    where: whereOf(f),
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: { wilaya: { select: { nameFr: true } }, commune: { select: { nameFr: true } }, items: true },
  });
  // Exports contain customer data: who exported what is recorded (never the data itself).
  await audit(prisma, { userId: by.id, action: "order.export", entity: "Order", diff: { filters: f as Prisma.InputJsonValue, count: rows.length }, ip });
  return toCsv([
    ["N° commande", "Date", "Source", "Statut", "Client", "Téléphone", "Wilaya", "Commune", "Adresse", "Livraison", "Articles", "Sous-total (DA)", "Livraison (DA)", "Total (DA)", "Transporteur", "N° de suivi", "Motif d’annulation"],
    ...rows.map((o) => [
      o.number, dateFr.format(o.createdAt), o.source === "WEB" ? "Site" : "Boutique", STATUS_FR[o.status as Status], o.customerName, formatAlgerianMobile(o.phoneNormalized),
      o.wilaya ? `${o.wilayaCode} ${o.wilaya.nameFr}` : "", o.commune?.nameFr ?? "", o.address ?? "", MODE_FR[o.deliveryMode],
      o.items.map((i) => `${i.qty} × ${i.productNameSnapshot} ${i.variantLabelSnapshot}`).join(" | "),
      o.subtotalDa, o.deliveryFeeDa, o.totalDa, o.carrierName ?? "", o.trackingNumber ?? "", o.cancelReason ?? "",
    ]),
  ]);
}

// ───────────── Automatic release (D-009) ─────────────

/**
 * Web orders still « Nouvelle » after N days with no call in that time are cancelled, which
 * releases their reserved stock. N comes from settings.orders.autoReleaseUnconfirmedDays (0 = off).
 */
export async function autoReleaseUnconfirmed(now = new Date()) {
  const setting = await prisma.setting.findUnique({ where: { key: "orders" } });
  const days = Number((setting?.value as { autoReleaseUnconfirmedDays?: number } | null)?.autoReleaseUnconfirmedDays ?? 0);
  if (!Number.isFinite(days) || days <= 0) return 0;
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  const stale = await prisma.order.findMany({
    where: { status: "NOUVELLE", source: "WEB", createdAt: { lt: cutoff }, callAttempts: { none: { createdAt: { gte: cutoff } } } },
    select: { id: true },
    take: 200,
  });
  let released = 0;
  for (const { id } of stale) {
    try {
      const order = await loadMovable(id);
      await prisma.$transaction((tx) =>
        transition(tx, order, "ANNULEE", null, { cancelReason: `Non confirmée sous ${days} jour(s) : stock libéré automatiquement` }),
      );
      released++;
    } catch (err) {
      if (!(err instanceof AppError)) logger.error({ err, orderId: id }, "auto-release failed");
    }
  }
  if (released) invalidateCache();
  return released;
}

// ───────────── Phone blacklist ─────────────

/** For the audit trail: enough to recognise a number, not enough to call it. */
const maskPhone = (e164: string) => `${e164.slice(0, 5)}****${e164.slice(-3)}`;

export const blacklist = {
  list: () =>
    prisma.phoneBlacklist.findMany({ orderBy: { createdAt: "desc" }, include: { createdBy: { select: { name: true } } } }).then((rows) =>
      rows.map((r) => ({ ...r, phoneDisplay: formatAlgerianMobile(r.phoneNormalized) })),
    ),
  async add(by: AuthUser, phone: string, reason: string | null | undefined, ip?: string) {
    return prisma.$transaction(async (tx) => {
      const row = await tx.phoneBlacklist.upsert({
        where: { phoneNormalized: phone },
        create: { phoneNormalized: phone, reason: reason ?? null, createdById: by.id },
        update: { reason: reason ?? null },
      });
      await audit(tx, { userId: by.id, action: "blacklist.add", entity: "PhoneBlacklist", diff: { phone: maskPhone(phone) }, ip });
      return { ...row, phoneDisplay: formatAlgerianMobile(phone) };
    });
  },
  async remove(by: AuthUser, phone: string, ip?: string) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.phoneBlacklist.deleteMany({ where: { phoneNormalized: phone } });
      if (!count) throw notFound("Numéro absent de la liste");
      await audit(tx, { userId: by.id, action: "blacklist.remove", entity: "PhoneBlacklist", diff: { phone: maskPhone(phone) }, ip });
    });
  },
};
