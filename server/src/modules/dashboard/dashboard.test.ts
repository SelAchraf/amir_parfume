import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { OrderSource, OrderStatus } from "../../generated/prisma/client.js";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { addDays, algiersDay } from "../../lib/days.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;
const S = "/api/v1/admin/dashboard/stats";
let n = 0;

/** An order written straight to the DB, so dates can be placed anywhere. */
async function order(o: {
  source?: OrderSource; status: OrderStatus; at: string; deliveredAt?: string | null; wilaya?: number; sellerId?: string;
  lines: { variantId: string; qty: number; price: number; name?: string }[]; feeDa?: number;
}) {
  const subtotal = o.lines.reduce((s, l) => s + l.qty * l.price, 0);
  const source = o.source ?? "WEB";
  return prisma.order.create({
    data: {
      number: `AP-2026-${String(++n).padStart(6, "0")}`, source, status: o.status, customerName: "Client", phone: source === "WEB" ? "0661234567" : "",
      phoneNormalized: source === "WEB" ? "+213661234567" : "", wilayaCode: source === "WEB" ? (o.wilaya ?? 16) : null,
      deliveryMode: source === "WEB" ? "HOME" : "PICKUP", paymentMethod: source === "WEB" ? "COD" : "CASH",
      subtotalDa: subtotal, deliveryFeeDa: o.feeDa ?? (source === "WEB" ? 400 : 0), totalDa: subtotal + (o.feeDa ?? (source === "WEB" ? 400 : 0)),
      sellerId: o.sellerId, createdAt: new Date(o.at),
      deliveredAt: o.deliveredAt === undefined ? (o.status === "LIVREE" || o.status === "RETOURNEE" ? new Date(o.at) : null) : o.deliveredAt && new Date(o.deliveredAt),
      items: { create: o.lines.map((l) => ({ variantId: l.variantId, qty: l.qty, unitPriceDa: l.price, lineTotalDa: l.qty * l.price, productNameSnapshot: l.name ?? "X", variantLabelSnapshot: "EDP 100 ml" })) },
    },
  });
}

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  n = 0;
});

describe("sales statistics", () => {
  it("counts delivered articles by source, follows the web funnel and ranks products and wilayas", async () => {
    const kh = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
    const asad = fx.asad.variants[0]!.id;
    const from = "2026-11-01";
    // Web: two delivered in Alger, one returned, one cancelled, one still new, one in Tamanrasset on its way.
    await order({ status: "LIVREE", at: "2026-11-03T10:00:00Z", lines: [{ variantId: kh, qty: 2, price: 6900, name: "Lattafa Khamrah" }] });
    await order({ status: "LIVREE", at: "2026-11-04T10:00:00Z", lines: [{ variantId: asad, qty: 1, price: 4800, name: "Lattafa Asad" }] });
    await order({ status: "RETOURNEE", at: "2026-11-05T10:00:00Z", lines: [{ variantId: asad, qty: 1, price: 4800 }] });
    await order({ status: "ANNULEE", at: "2026-11-05T11:00:00Z", lines: [{ variantId: asad, qty: 1, price: 4800 }] });
    await order({ status: "NOUVELLE", at: "2026-11-06T11:00:00Z", lines: [{ variantId: asad, qty: 1, price: 4800 }] });
    await order({ status: "EXPEDIEE", at: "2026-11-06T12:00:00Z", wilaya: 11, feeDa: 1500, lines: [{ variantId: kh, qty: 1, price: 6900 }] });
    // Counter: one by the vendeur, one by the admin.
    await order({ source: "BOUTIQUE", status: "LIVREE", at: "2026-11-07T09:00:00Z", sellerId: vendeur.userId, lines: [{ variantId: kh, qty: 1, price: 6900, name: "Lattafa Khamrah" }] });
    await order({ source: "BOUTIQUE", status: "LIVREE", at: "2026-11-08T09:00:00Z", sellerId: admin.userId, lines: [{ variantId: asad, qty: 2, price: 4800, name: "Lattafa Asad" }] });
    // Previous period (October) and outside the period (December).
    await order({ source: "BOUTIQUE", status: "LIVREE", at: "2026-10-20T09:00:00Z", sellerId: admin.userId, lines: [{ variantId: asad, qty: 1, price: 4800 }] });
    await order({ status: "LIVREE", at: "2026-12-01T09:00:00Z", lines: [{ variantId: asad, qty: 1, price: 4800 }] });

    const r = (await admin.get(`${S}?from=${from}&to=2026-11-30`).expect(200)).body;
    expect(r.period).toEqual({ from, to: "2026-11-30", days: 30, granularity: "day" });
    expect(r.scope).toBe("all");
    // Delivery fees are not part of the takings.
    expect(r.realised).toMatchObject({
      amountDa: 13_800 + 4800 + 6900 + 9600, count: 4, units: 6, web: { count: 2, amountDa: 18_600 }, boutique: { count: 2, amountDa: 16_500 },
      previousAmountDa: 4800, previousCount: 1,
    });
    expect(r.series).toHaveLength(30);
    expect(r.series.find((d: { key: string }) => d.key === "2026-11-03")).toEqual({ key: "2026-11-03", webDa: 13_800, boutiqueDa: 0, count: 1 });
    expect(r.series.find((d: { key: string }) => d.key === "2026-11-08")).toMatchObject({ boutiqueDa: 9600 });
    expect(r.topProducts.map((p: { name: string; units: number; amountDa: number }) => [p.name, p.units, p.amountDa])).toEqual([
      ["Lattafa Khamrah", 3, 20_700],
      ["Lattafa Asad", 3, 14_400],
    ]);
    expect(r.topProducts[0].productId).toBe(fx.khamrah.id);
    expect(r.web).toMatchObject({
      received: 6,
      byStatus: { NOUVELLE: 1, CONFIRMEE: 0, PREPAREE: 0, EXPEDIEE: 1, LIVREE: 2, RETOURNEE: 1, ANNULEE: 1 },
      confirmationRate: 80, // 4 confirmed of the 5 that were decided
      deliveryRate: 66.7, // 2 delivered of 3 that reached the customer
    });
    expect(r.web.wilayas).toEqual([
      { code: 16, name: "Alger", nameAr: "الجزائر", orders: 5, cancelled: 1, delivered: 2, returned: 1, deliveredDa: 18_600, returnRate: 33.3 },
      { code: 11, name: "Tamanrasset", nameAr: expect.any(String), orders: 1, cancelled: 0, delivered: 0, returned: 0, deliveredDa: 0, returnRate: null },
    ]);
    // Out for delivery right now, fee included (the courier collects the total).
    expect(r.pipeline).toEqual({ count: 1, amountDa: 6900 + 1500 });
    expect(r.sellers.map((s: { amountDa: number; count: number }) => [s.amountDa, s.count])).toEqual([[9600, 1], [6900, 1]]);
  });

  it("gives a vendeur only their own counter sales", async () => {
    const kh = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
    const today = algiersDay();
    await order({ source: "BOUTIQUE", status: "LIVREE", at: new Date().toISOString(), sellerId: vendeur.userId, lines: [{ variantId: kh, qty: 1, price: 6900 }] });
    await order({ source: "BOUTIQUE", status: "LIVREE", at: new Date().toISOString(), sellerId: admin.userId, lines: [{ variantId: kh, qty: 3, price: 6900 }] });
    await order({ status: "LIVREE", at: new Date().toISOString(), lines: [{ variantId: kh, qty: 1, price: 6900 }] });

    const r = (await vendeur.get(S).expect(200)).body;
    expect(r.period).toMatchObject({ from: addDays(today, -29), to: today, days: 30 });
    expect(r.scope).toBe("me");
    expect(r.realised).toMatchObject({ amountDa: 6900, count: 1, units: 1, web: null, boutique: { count: 1, amountDa: 6900 } });
    expect(r).toMatchObject({ web: null, pipeline: null, sellers: null });
    // Asking for more does not widen the scope.
    expect((await vendeur.get(`${S}?scope=all`).expect(200)).body.realised.amountDa).toBe(6900);
    expect((await admin.get(S).expect(200)).body.realised.amountDa).toBe(6900 * 5);
  });

  it("files each sale under its Algiers day and switches to months for long periods", async () => {
    const kh = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
    // 23:30 UTC on 9 November is 00:30 on 10 November in Algiers.
    await order({ source: "BOUTIQUE", status: "LIVREE", at: "2026-11-09T23:30:00Z", sellerId: admin.userId, lines: [{ variantId: kh, qty: 1, price: 6900 }] });
    const day = (await admin.get(`${S}?from=2026-11-09&to=2026-11-10`).expect(200)).body;
    expect(day.series).toEqual([
      { key: "2026-11-09", webDa: 0, boutiqueDa: 0, count: 0 },
      { key: "2026-11-10", webDa: 0, boutiqueDa: 6900, count: 1 },
    ]);
    const year = (await admin.get(`${S}?from=2026-01-01&to=2026-12-31`).expect(200)).body;
    expect(year.period.granularity).toBe("month");
    expect(year.series).toHaveLength(12);
    expect(year.series[10]).toMatchObject({ key: "2026-11", boutiqueDa: 6900 });
  });

  it("refuses a reversed or over-long period", async () => {
    await admin.get(`${S}?from=2026-11-10&to=2026-11-01`).expect(400);
    await admin.get(`${S}?from=2024-01-01&to=2026-01-01`).expect(400);
    await admin.get(`${S}?from=hier`).expect(400);
  });
});

describe("activity log filters", () => {
  it("filters by action family, person and day", async () => {
    const at = (iso: string) => new Date(iso);
    await prisma.auditLog.createMany({
      data: [
        { userId: admin.userId, action: "order.status", entity: "Order", entityId: "o1", createdAt: at("2026-11-02T10:00:00Z") },
        { userId: admin.userId, action: "order.items", entity: "Order", entityId: "o1", createdAt: at("2026-11-03T10:00:00Z") },
        { userId: vendeur.userId, action: "pos.sale", entity: "Order", entityId: "o2", createdAt: at("2026-11-03T23:30:00Z") },
        { userId: admin.userId, action: "product.update", entity: "Product", entityId: "p1", createdAt: at("2026-11-04T10:00:00Z") },
      ],
    });
    const actions = async (qs: string) =>
      (await admin.get(`/api/v1/admin/audit?${qs}`).expect(200)).body.items.map((i: { action: string }) => i.action).filter((a: string) => a !== "auth.login");
    expect(await actions("action=order.")).toEqual(["order.items", "order.status"]);
    expect(await actions("action=order.status")).toEqual(["order.status"]);
    expect(await actions("action=or*")).toEqual(["order.items", "order.status"]);
    expect(await actions(`userId=${vendeur.userId}`)).toEqual(["pos.sale"]);
    // 23:30 UTC on 3 November belongs to 4 November in Algiers.
    expect(await actions("from=2026-11-04&to=2026-11-04")).toEqual(["product.update", "pos.sale"]);
    expect(await actions("entity=Product")).toEqual(["product.update"]);
    const first = (await admin.get("/api/v1/admin/audit?entity=Product").expect(200)).body.items[0];
    expect(first.user).toEqual({ name: expect.any(String), username: expect.any(String) });
    await admin.get("/api/v1/admin/audit?action=DROP TABLE").expect(400);
  });
});

describe("sitemap data", () => {
  it("lists what is online, with rayons and marques from 3 products (D-099), and published pages", async () => {
    await prisma.page.create({ data: { slug: "faq", titleFr: "FAQ", titleAr: "أسئلة", bodyFr: "x", bodyAr: "x", isPublished: true } });
    await prisma.page.create({ data: { slug: "brouillon", titleFr: "B", titleAr: "ب", bodyFr: "x", bodyAr: "x", isPublished: false } });
    await prisma.category.create({ data: { slug: "vide", nameFr: "Vide", nameAr: "فارغ" } });
    // Aventus joins Orientaux and Lattafa, which then hold 3 products; Niche and Creed are left with none.
    await prisma.product.update({ where: { id: fx.aventus.id }, data: { categoryId: fx.khamrah.categoryId, brandId: fx.khamrah.brandId } });
    const r = (await request(app).get("/api/v1/store/sitemap").expect(200)).body;
    expect(r.products.map((p: { slug: string }) => p.slug).sort()).toEqual(["creed-aventus", "lattafa-asad", "lattafa-khamrah"]);
    expect(r.categories.map((c: { slug: string }) => c.slug)).toEqual(["orientaux"]);
    expect(r.brands.map((b: { slug: string }) => b.slug)).toEqual(["lattafa"]);
    expect(r.pages).toEqual([{ slug: "faq", updatedAt: expect.any(String) }]);
    expect(Date.parse(r.catalogUpdatedAt)).toBeGreaterThan(0);
    // A rayon's lastmod moves when one of its products changes.
    invalidateCache();
    const later = new Date(Date.now() + 60_000);
    await prisma.product.update({ where: { id: fx.aventus.id }, data: { updatedAt: later } });
    const again = (await request(app).get("/api/v1/store/sitemap").expect(200)).body;
    expect(again.categories.find((c: { slug: string }) => c.slug === "orientaux").updatedAt).toBe(later.toISOString());
  });
});
