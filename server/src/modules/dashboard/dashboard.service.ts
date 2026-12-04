import type { OrderSource, OrderStatus, Prisma } from "../../generated/prisma/client.js";
import { addDays, algiersDay, dayRange, DAY_MS } from "../../lib/days.js";
import { sumDa } from "../../lib/money.js";
import { prisma } from "../../lib/prisma.js";
import { can } from "../../lib/roles.js";
import type { AuthUser } from "../../middleware/auth.js";
import type { StatsQuery } from "./dashboard.schema.js";

/**
 * Sales statistics (D-044).
 * - "Encaissé" = orders delivered in the period (a counter sale is delivered when it is rung up),
 *   counted on the articles subtotal less any discount given at the till (D-058): delivery fees are
 *   collected for the carrier, not earned. Best sellers stay at catalogue line amounts (a discount is
 *   per sale, not per line).
 *   An order returned later drops out, so past figures can go down.
 * - The web funnel follows orders *received* in the period, whatever their status today.
 * - A vendeur only ever sees their own counter sales (D-015).
 */
/** What the shop actually took for the articles: subtotal less the till discount (D-058). */
const net = (o: { subtotalDa: number; discountDa: number }) => o.subtotalDa - o.discountDa;

export async function stats(by: AuthUser, q: StatsQuery) {
  const to = q.to ?? algiersDay();
  const from = q.from ?? addDays(to, -29);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  const { start, end } = dayRange(from, to);
  const full = can(by.role, "dashboard:read");
  const scope: Prisma.OrderWhereInput = full ? {} : { source: "BOUTIQUE", sellerId: by.id };

  const prev = dayRange(addDays(from, -days), addDays(from, -1));
  const [realised, previous, web, pipeline] = await Promise.all([
    prisma.order.findMany({
      where: { ...scope, status: "LIVREE", deliveredAt: { gte: start, lt: end } },
      select: {
        source: true, subtotalDa: true, discountDa: true, deliveredAt: true, sellerId: true, seller: { select: { name: true } },
        items: { select: { qty: true, lineTotalDa: true, productNameSnapshot: true, variant: { select: { productId: true } } } },
      },
    }),
    prisma.order.aggregate({ where: { ...scope, status: "LIVREE", deliveredAt: { gte: prev.start, lt: prev.end } }, _sum: { subtotalDa: true, discountDa: true }, _count: true }),
    full
      ? prisma.order.findMany({ where: { source: "WEB", createdAt: { gte: start, lt: end } }, select: { status: true, subtotalDa: true, discountDa: true, wilayaCode: true } })
      : Promise.resolve(null),
    full
      ? prisma.order.aggregate({ where: { source: "WEB", status: { in: ["CONFIRMEE", "PREPAREE", "EXPEDIEE"] } }, _sum: { totalDa: true }, _count: true })
      : Promise.resolve(null),
  ]);

  // ── Encaissé, by source and over time ──
  const bySource = (s: OrderSource) => {
    const rows = realised.filter((o) => o.source === s);
    return { count: rows.length, amountDa: sumDa(rows.map(net)) };
  };
  const units = realised.reduce((n, o) => n + o.items.reduce((m, i) => m + i.qty, 0), 0);
  const total = sumDa(realised.map(net));

  const monthly = days > 62;
  const bucketOf = (d: Date) => (monthly ? algiersDay(d).slice(0, 7) : algiersDay(d));
  const buckets: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const key = monthly ? d.slice(0, 7) : d;
    if (buckets.at(-1) !== key) buckets.push(key);
  }
  const series = new Map(buckets.map((k) => [k, { key: k, webDa: 0, boutiqueDa: 0, count: 0 }]));
  for (const o of realised) {
    const b = o.deliveredAt && series.get(bucketOf(o.deliveredAt));
    if (!b) continue;
    if (o.source === "WEB") b.webDa += net(o);
    else b.boutiqueDa += net(o);
    b.count += 1;
  }

  // ── Best sellers (by product, all sizes together) ──
  const products = new Map<string, { productId: string | null; name: string; units: number; amountDa: number }>();
  for (const i of realised.flatMap((o) => o.items)) {
    const key = i.variant?.productId ?? `name:${i.productNameSnapshot}`;
    const p = products.get(key) ?? { productId: i.variant?.productId ?? null, name: i.productNameSnapshot, units: 0, amountDa: 0 };
    p.units += i.qty;
    p.amountDa += i.lineTotalDa;
    products.set(key, p);
  }
  const topProducts = [...products.values()].sort((a, b) => b.units - a.units || b.amountDa - a.amountDa).slice(0, 10);

  return {
    period: { from, to, days, granularity: monthly ? ("month" as const) : ("day" as const) },
    scope: full ? ("all" as const) : ("me" as const),
    realised: {
      amountDa: total,
      count: realised.length,
      units,
      averageDa: realised.length ? Math.round(total / realised.length) : 0,
      web: full ? bySource("WEB") : null,
      boutique: bySource("BOUTIQUE"),
      previousAmountDa: (previous._sum.subtotalDa ?? 0) - (previous._sum.discountDa ?? 0),
      previousCount: previous._count,
    },
    series: [...series.values()],
    topProducts,
    web: web ? await webFunnel(web) : null,
    pipeline: pipeline ? { count: pipeline._count, amountDa: pipeline._sum.totalDa ?? 0 } : null,
    sellers: full ? sellers(realised) : null,
  };
}

const CONFIRMED: OrderStatus[] = ["CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE"];

/** Orders received on the site in the period: where they stand now, and by wilaya. */
async function webFunnel(rows: { status: OrderStatus; subtotalDa: number; discountDa: number; wilayaCode: number | null }[]) {
  const byStatus = Object.fromEntries(
    (["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"] as const).map((s) => [s, rows.filter((r) => r.status === s).length]),
  ) as Record<OrderStatus, number>;
  const decided = rows.length - byStatus.NOUVELLE;
  const confirmed = CONFIRMED.reduce((n, s) => n + byStatus[s], 0);
  const settled = byStatus.LIVREE + byStatus.RETOURNEE;
  const rate = (n: number, of: number) => (of ? Math.round((n / of) * 1000) / 10 : null);

  const codes = [...new Set(rows.map((r) => r.wilayaCode).filter((c): c is number => c !== null))];
  const names = new Map((await prisma.wilaya.findMany({ where: { code: { in: codes } }, select: { code: true, nameFr: true, nameAr: true } })).map((w) => [w.code, w]));
  const wilayas = codes
    .map((code) => {
      const rs = rows.filter((r) => r.wilayaCode === code);
      const delivered = rs.filter((r) => r.status === "LIVREE");
      const returned = rs.filter((r) => r.status === "RETOURNEE").length;
      return {
        // Both names: the admin shows the one for its language (D-054).
        code, name: names.get(code)?.nameFr ?? String(code), nameAr: names.get(code)?.nameAr ?? null, orders: rs.length,
        cancelled: rs.filter((r) => r.status === "ANNULEE").length,
        delivered: delivered.length, returned,
        deliveredDa: sumDa(delivered.map(net)),
        returnRate: rate(returned, delivered.length + returned),
      };
    })
    .sort((a, b) => b.orders - a.orders || a.code - b.code);

  return {
    received: rows.length,
    receivedDa: sumDa(rows.map(net)),
    byStatus,
    confirmationRate: rate(confirmed, decided),
    deliveryRate: rate(byStatus.LIVREE, settled),
    wilayas,
  };
}

function sellers(rows: { source: OrderSource; subtotalDa: number; discountDa: number; sellerId: string | null; seller: { name: string } | null }[]) {
  // name null = the seller's account was deleted; the admin words it in its own language.
  const out = new Map<string, { name: string | null; count: number; amountDa: number }>();
  for (const o of rows) {
    if (o.source !== "BOUTIQUE") continue;
    const key = o.sellerId ?? "";
    const s = out.get(key) ?? { name: o.seller?.name ?? null, count: 0, amountDa: 0 };
    s.count += 1;
    s.amountDa += net(o);
    out.set(key, s);
  }
  return [...out.values()].sort((a, b) => b.amountDa - a.amountDa);
}
