import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";
import { ROLE_PERMISSIONS, type Permission } from "../../lib/roles.js";

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;
let kh100: string;
let asad: string;
const P = "/api/v1/admin/pos";

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  kh100 = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
  asad = fx.asad.variants[0]!.id;
  await prisma.barcode.create({ data: { code: "6291108730515", variantId: kh100 } });
});
const variant = (id: string) => prisma.variant.findUniqueOrThrow({ where: { id }, select: { stock: true, reserved: true } });

describe("scan and search", () => {
  it("finds an item by barcode, then by SKU, and says so when nothing matches", async () => {
    expect((await vendeur.get(`${P}/lookup?code=6291108730515`).expect(200)).body).toMatchObject({ variantId: kh100, priceDa: 6900, available: 5, label: "EDP 100 ml", name: "Lattafa Khamrah" });
    expect((await vendeur.get(`${P}/lookup?code=as-100`).expect(200)).body.variantId).toBe(asad);
    expect((await vendeur.get(`${P}/lookup?code=0000`).expect(404)).body.error.message).toMatch(/0000/);
    // A draft on the shelf can be sold at the counter.
    expect((await vendeur.get(`${P}/lookup?code=DR-1`).expect(200)).body).toMatchObject({ online: false, available: 9 });
  });
  it("searches by name without accents", async () => {
    const r = await vendeur.get(`${P}/search?q=khamr`).expect(200);
    expect(r.body.items.map((i: { sku: string }) => i.sku).sort()).toEqual(["KH-10", "KH-100"]);
  });
});

describe("counter sale", () => {
  it("records a cash sale at catalogue prices and takes the stock", async () => {
    const r = await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 2 }, { variantId: asad, qty: 1 }], priceDa: 1 }).expect(201);
    expect(r.body).toMatchObject({ totalDa: 2 * 6900 + 4800 });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: r.body.id }, include: { items: true, statusEvents: true } });
    expect(o).toMatchObject({ source: "BOUTIQUE", status: "LIVREE", paymentMethod: "CASH", deliveryMode: "PICKUP", sellerId: vendeur.userId, customerName: "Client boutique", phone: "" });
    expect(o.items.map((i) => [i.productNameSnapshot, i.unitPriceDa, i.qty])).toEqual(expect.arrayContaining([["Lattafa Khamrah", 6900, 2], ["Lattafa Asad", 4800, 1]]));
    expect(await variant(kh100)).toEqual({ stock: 3, reserved: 0 });
    expect(await prisma.stockMovement.count({ where: { orderId: o.id, reason: "VENTE_BOUTIQUE" } })).toBe(2);
    // The admin order page works for an anonymous sale (no phone linking).
    expect((await admin.get(`/api/v1/admin/orders/${o.id}`).expect(200)).body).toMatchObject({ otherOrders: [], blacklist: null, phoneDisplay: "" });
  });

  it("goes through with no cash amount: the customer pays the exact server total", async () => {
    const r = await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }] }).expect(201);
    expect(r.body).toMatchObject({ subtotalDa: 4800, discountDa: 0, totalDa: 4800 });
    expect(r.body).not.toHaveProperty("changeDa");
    expect(await prisma.order.findUniqueOrThrow({ where: { id: r.body.id } })).toMatchObject({ paymentMethod: "CASH", totalDa: 4800 });
    expect(await variant(asad)).toEqual({ stock: 2, reserved: 0 });
  });

  it("refuses unknown items and units reserved by web orders", async () => {
    expect((await vendeur.post(`${P}/sales`, { items: [{ variantId: "nope", qty: 1 }] }).expect(409)).body.error.code).toBe("LINE_UNAVAILABLE");
    await prisma.variant.update({ where: { id: kh100 }, data: { reserved: 4 } }); // 5 in stock, 4 held by web orders
    await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 2 }] }).expect(409);
    await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 1 }] }).expect(201);
    expect(await variant(kh100)).toEqual({ stock: 4, reserved: 4 });
    expect(await prisma.order.count()).toBe(1); // failed sales left nothing behind
  });

  it("two tills selling the last unit: exactly one wins", async () => {
    await prisma.variant.update({ where: { id: asad }, data: { stock: 1 } });
    const results = await Promise.all([admin, vendeur].map((s) => s.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }] })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await variant(asad)).toEqual({ stock: 0, reserved: 0 });
  });

  it("validates an optional customer phone and a return puts the units back", async () => {
    await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }], phone: "021 23 45 67" }).expect(400);
    const r = await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }], phone: "0661 23 45 67", customerName: "Samir" }).expect(201);
    await vendeur.post(`/api/v1/admin/orders/${r.body.id}/status`, { status: "RETOURNEE" }).expect(403);
    await admin.post(`/api/v1/admin/orders/${r.body.id}/status`, { status: "RETOURNEE", note: "Flacon scellé" }).expect(200);
    expect(await variant(asad)).toEqual({ stock: 3, reserved: 0 });
  });
});

describe("a sale sent twice (error-handling audit E1, D-094)", () => {
  const KEY = "7c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
  const sale = (who: Session) => who.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 2 }], idempotencyKey: KEY });

  it("the same key gives back the first sale: one order, stock taken once", async () => {
    const first = await sale(vendeur).expect(201);
    const again = await sale(vendeur).expect(201);
    expect(again.body).toEqual(first.body);
    expect(await prisma.order.count({ where: { source: "BOUTIQUE" } })).toBe(1);
    expect((await variant(kh100)).stock).toBe(3);
  });

  it("two sends at the same moment make one sale", async () => {
    const [a, b] = await Promise.all([sale(vendeur), sale(vendeur)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id).toBe(b.body.id);
    expect((await variant(kh100)).stock).toBe(3);
  });

  it("another seller's key is refused, never shown", async () => {
    await sale(vendeur).expect(201);
    expect((await sale(admin).expect(409)).body.error.code).toBe("IDEMPOTENCY_CONFLICT");
  });
});

describe("sales list and receipt", () => {
  it("a vendeur sees only their own sales; admins can see everyone's", async () => {
    await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }] }).expect(201);
    const a = await admin.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 1 }] }).expect(201);
    const mine = await vendeur.get(`${P}/sales?seller=all`).expect(200);
    expect(mine.body).toMatchObject({ scope: "me", totals: { count: 1, totalDa: 4800, units: 1 } });
    const all = await admin.get(`${P}/sales?seller=all`).expect(200);
    expect(all.body).toMatchObject({ scope: "all", totals: { count: 2, totalDa: 4800 + 6900 } });

    // Receipts: own sales for a vendeur, any sale for an admin; never a web order.
    await vendeur.get(`${P}/sales/${a.body.id}/receipt`).expect(403);
    const rec = await admin.get(`${P}/sales/${a.body.id}/receipt`).expect(200);
    expect(rec.body).toMatchObject({ receiptWidthMm: 80, store: { name: "Amir Parfume" }, sale: { number: a.body.number, seller: { name: "ADMIN" } } });
    await prisma.setting.create({ data: { key: "pos", value: { receiptWidthMm: 58 } } });
    expect((await admin.get(`${P}/sales/${a.body.id}/receipt`).expect(200)).body.receiptWidthMm).toBe(58);
    const web = await request(app).post("/api/v1/store/orders").send({ items: [{ variantId: asad, qty: 1 }], name: "Web Client", phone: "0770123456", wilayaCode: 16, communeId: 582, deliveryMode: "DESK", elapsedMs: 9000 }).expect(201);
    const webId = (await prisma.order.findUniqueOrThrow({ where: { number: web.body.number } })).id;
    await admin.get(`${P}/sales/${webId}/receipt`).expect(404);
  });
});

describe("till discount (D-058)", () => {
  it("takes an amount off the catalogue subtotal, stores it on the order and logs it", async () => {
    const r = await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 2 }], discount: { type: "AMOUNT", value: 800 } }).expect(201);
    expect(r.body).toMatchObject({ subtotalDa: 13_800, discountDa: 800, totalDa: 13_000 });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(o).toMatchObject({ subtotalDa: 13_800, discountDa: 800, totalDa: 13_000 });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "pos.sale", entityId: o.id } });
    expect(log.diff).toMatchObject({ subtotalDa: 13_800, totalDa: 13_000, discount: { type: "AMOUNT", value: 800, amountDa: 800 } });
    // The receipt, the day list and the order page all carry it.
    expect((await vendeur.get(`${P}/sales/${o.id}/receipt`).expect(200)).body.sale).toMatchObject({ subtotalDa: 13_800, discountDa: 800, totalDa: 13_000 });
    expect((await vendeur.get(`${P}/sales`).expect(200)).body.totals.totalDa).toBe(13_000);
    expect((await admin.get(`/api/v1/admin/orders/${o.id}`).expect(200)).body).toMatchObject({ discountDa: 800, totalDa: 13_000 });
    const csv = (await admin.get("/api/v1/admin/orders/export.csv?source=BOUTIQUE").expect(200)).text;
    expect(csv).toContain("Sous-total (DA);Remise (DA);Frais de livraison (DA);Total (DA)");
    expect(csv).toContain(";13800;800;0;13000;");
  });

  it("converts a percentage to whole dinars, rounded down", async () => {
    await prisma.variant.update({ where: { id: asad }, data: { priceDa: 4999 } });
    const r = await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }], discount: { type: "PERCENT", value: 15 } }).expect(201);
    // 4999 × 15 % = 749.85 → 749 DA.
    expect(r.body).toMatchObject({ subtotalDa: 4999, discountDa: 749, totalDa: 4250 });
    const all = await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 1 }], discount: { type: "PERCENT", value: 100 } }).expect(201);
    expect(all.body).toMatchObject({ discountDa: 6900, totalDa: 0 });
    const none = await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 1 }], discount: { type: "AMOUNT", value: 0 } }).expect(201);
    expect(none.body).toMatchObject({ discountDa: 0, totalDa: 6900 });
  });

  it("refuses a discount above the subtotal, negative or fractional values and more than 100 %", async () => {
    const one = [{ variantId: asad, qty: 1 }];
    expect((await vendeur.post(`${P}/sales`, { items: one, discount: { type: "AMOUNT", value: 4801 } }).expect(400)).body.error.message).toMatch(/dépasse/);
    await vendeur.post(`${P}/sales`, { items: one, discount: { type: "AMOUNT", value: -1 } }).expect(400);
    await vendeur.post(`${P}/sales`, { items: one, discount: { type: "PERCENT", value: 101 } }).expect(400);
    await vendeur.post(`${P}/sales`, { items: one, discount: { type: "PERCENT", value: 2.5 } }).expect(400);
    await vendeur.post(`${P}/sales`, { items: one, discount: { type: "FREE", value: 1 } }).expect(400);
    expect(await prisma.order.count()).toBe(0);
    expect(await variant(asad)).toEqual({ stock: 3, reserved: 0 }); // the fixture's stock, untouched
  });

  it("ignores any total or cash amount sent by the till and recomputes the discounted total", async () => {
    const forged = { items: [{ variantId: asad, qty: 1 }], discount: { type: "PERCENT", value: 10 }, subtotalDa: 1, discountDa: 4799, totalDa: 1, changeDa: 9999 };
    const r = await vendeur.post(`${P}/sales`, forged).expect(201);
    expect(r.body).toMatchObject({ subtotalDa: 4800, discountDa: 480, totalDa: 4320 }); // 4800 − 480
  });

  it("dashboard takings count the discounted amount", async () => {
    await vendeur.post(`${P}/sales`, { items: [{ variantId: kh100, qty: 1 }], discount: { type: "AMOUNT", value: 900 } }).expect(201);
    const stats = await admin.get("/api/v1/admin/dashboard/stats").expect(200);
    expect(stats.body.realised).toMatchObject({ amountDa: 6000, boutique: { count: 1, amountDa: 6000 } });
    expect(stats.body.sellers).toEqual([expect.objectContaining({ amountDa: 6000 })]);
  });

  it("every role that sells may discount; a role without pos:discount is refused", async () => {
    for (const s of [admin, vendeur]) await s.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }], discount: { type: "PERCENT", value: 5 } }).expect(201);
    const vendeurPerms = ROLE_PERMISSIONS.VENDEUR as Set<Permission>;
    vendeurPerms.delete("pos:discount");
    try {
      await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }], discount: { type: "AMOUNT", value: 100 } }).expect(403);
      await vendeur.post(`${P}/sales`, { items: [{ variantId: asad, qty: 1 }] }).expect(201); // selling without one still works
    } finally {
      vendeurPerms.add("pos:discount");
    }
  });
});
