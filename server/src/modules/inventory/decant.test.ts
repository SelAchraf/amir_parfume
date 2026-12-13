import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { availableOf, decantsFrom } from "../../lib/decant.js";
import { prisma } from "../../lib/prisma.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";
import { resetDb } from "../../test/db.js";

/** D-082: décants poured from opened bottles, one ml pool per full bottle. */

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;
let kh100: string;
let kh10: string;
let kh5: string;
const S = "/api/v1/admin/stock";
const O = "/api/v1/admin/orders";

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  kh100 = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
  kh10 = fx.khamrah.variants.find((v) => v.sku === "KH-10")!.id;
  // KH-10 becomes a décant of the 100 ml, plus a 5 ml; the bottle has 37 ml opened.
  await prisma.variant.update({ where: { id: kh10 }, data: { decantSourceId: kh100, stock: 0 } });
  kh5 = (await prisma.variant.create({ data: { productId: fx.khamrah.id, sku: "KH-5", concentration: "EDP", size: 5, priceDa: 700, decantSourceId: kh100 } })).id;
  await prisma.variant.update({ where: { id: kh100 }, data: { openMl: 37 } });
});

const pool = () => prisma.variant.findUniqueOrThrow({ where: { id: kh100 }, select: { stock: true, reserved: true, openMl: true, reservedMl: true } });
let phoneSeq = 10;
const place = (items: { variantId: string; qty: number }[], phone = `06612345${phoneSeq++}`) =>
  request(app)
    .post("/api/v1/store/orders")
    .send({ items, name: "Yasmine B.", phone, wilayaCode: 16, communeId: 582, deliveryMode: "HOME", address: "12 rue des Oliviers", elapsedMs: 25_000 });
const orderId = async (number: string) => (await prisma.order.findUniqueOrThrow({ where: { number } })).id;
const sizes = async () => {
  const r = await request(app).get("/api/v1/store/products/lattafa-khamrah").expect(200);
  return Object.fromEntries(r.body.variants.map((v: { size: number; available: number }) => [v.size, v.available]));
};

describe("pool maths", () => {
  it("37 ml make three 10 ml or seven 5 ml; reserved ml are not free", () => {
    expect(decantsFrom({ openMl: 37, reservedMl: 0 }, 10)).toBe(3);
    expect(decantsFrom({ openMl: 37, reservedMl: 0 }, 5)).toBe(7);
    expect(decantsFrom({ openMl: 37, reservedMl: 30 }, 10)).toBe(0);
    expect(decantsFrom({ openMl: 37, reservedMl: 30 }, 5)).toBe(1);
    expect(availableOf({ stock: 9, reserved: 0, size: 10, decantSourceId: "x", decantSource: { openMl: 0, reservedMl: 0 } })).toBe(0);
    expect(availableOf({ stock: 5, reserved: 2, size: 100 })).toBe(3);
  });

  it("the store, the stock page and the till count décants from the bottle", async () => {
    expect(await sizes()).toEqual({ 5: 7, 10: 3, 100: 5 });
    const q = await request(app).post("/api/v1/store/checkout/quote").send({ items: [{ variantId: kh10, qty: 4 }] }).expect(200);
    expect(q.body.lines[0]).toMatchObject({ available: 3, enough: false });
    const rows = (await vendeur.get(`${S}?filter=decants`).expect(200)).body;
    expect(rows.counts.decants).toBe(1);
    expect(rows.items[0]).toMatchObject({ sku: "KH-100", pool: { openMl: 37, reservedMl: 0, decants: [{ size: 5, available: 7 }, { size: 10, available: 3 }] } });
    const d10 = (await vendeur.get(`${S}?q=KH-10`).expect(200)).body.items.find((v: { sku: string }) => v.sku === "KH-10");
    expect(d10).toMatchObject({ available: 3, decantOf: { id: kh100, label: "EDP 100 ml", openMl: 37 } });
    expect((await vendeur.get(`/api/v1/admin/pos/lookup?code=KH-5`).expect(200)).body).toMatchObject({ available: 7, decant: true, freeMl: 37 });
    // D-084: the till shows a décant's free ml; a full bottle has none.
    expect((await vendeur.get(`/api/v1/admin/pos/lookup?code=KH-100`).expect(200)).body).toMatchObject({ decant: false, freeMl: null });
  });
});

describe("opening a bottle", () => {
  it("takes one bottle off the shelf, adds its ml to the pool, in one audited step", async () => {
    await vendeur.post(`${S}/open-bottle`, { variantId: kh100 }).expect(403);
    const r = await admin.post(`${S}/open-bottle`, { variantId: kh100, note: "Nouveau flacon" }).expect(200);
    expect(r.body).toMatchObject({ ml: 100, stock: 4, openMl: 137 });
    expect(await pool()).toMatchObject({ stock: 4, openMl: 137 });
    const moves = await prisma.stockMovement.findMany({ where: { variantId: kh100 }, orderBy: { createdAt: "asc" } });
    expect(moves.map((m) => [m.reason, m.delta, m.quantityMl])).toEqual([["OUVERTURE_FLACON", -1, null], ["OUVERTURE_FLACON", 0, 100]]);
    expect(await prisma.auditLog.count({ where: { action: "stock.openBottle", entityId: kh100 } })).toBe(1);
    expect(await sizes()).toMatchObject({ 10: 13, 100: 4 });
  });

  it("refuses with a readable 409 when no bottle is free, and refuses a décant or a missing size", async () => {
    await prisma.variant.update({ where: { id: kh100 }, data: { reserved: 5 } });
    const r = await admin.post(`${S}/open-bottle`, { variantId: kh100 }).expect(409);
    expect(r.body.error).toMatchObject({ code: "NO_FREE_BOTTLE", message: expect.stringMatching(/Aucun flacon libre/) });
    expect(await pool()).toMatchObject({ stock: 5, openMl: 37 });
    await admin.post(`${S}/open-bottle`, { variantId: kh10 }).expect(409);
    await admin.post(`${S}/open-bottle`, { variantId: "none" }).expect(404);
    await admin.post(`${S}/open-bottle`, {}).expect(400);
  });
});

describe("adjusting the pool", () => {
  it("removes spilled ml, sets a recount, never below the reserved ml, audited", async () => {
    await vendeur.post(`${S}/open-ml`, { variantId: kh100, reason: "CASSE", ml: 2 }).expect(403);
    expect((await admin.post(`${S}/open-ml`, { variantId: kh100, reason: "CASSE", ml: 2, note: "Évaporation" }).expect(200)).body).toMatchObject({ openMl: 35, deltaMl: -2 });
    expect((await admin.post(`${S}/open-ml`, { variantId: kh100, reason: "INVENTAIRE", counted: 30 }).expect(200)).body).toMatchObject({ openMl: 30, deltaMl: -5 });
    await place([{ variantId: kh10, qty: 2 }]).expect(201);
    const below = await admin.post(`${S}/open-ml`, { variantId: kh100, reason: "INVENTAIRE", counted: 19 }).expect(409);
    expect(below.body.error.code).toBe("POOL_BELOW_RESERVED");
    // A décant has no pool of its own: the same refusal and status as a stock adjustment on it (DECANT_STOCK, 409).
    expect((await admin.post(`${S}/open-ml`, { variantId: kh10, reason: "CASSE", ml: 1 }).expect(409)).body.error.code).toBe("DECANT_STOCK");
    await admin.post(`${S}/open-ml`, { variantId: kh100, reason: "RECEPTION", ml: 1 }).expect(400);
    expect(await prisma.auditLog.count({ where: { action: "stock.adjustOpenMl" } })).toBe(2);
    const history = (await vendeur.get(`${S}/movements?poolOf=${kh100}`).expect(200)).body.items;
    expect(history.map((m: { reason: string; quantityMl: number }) => [m.reason, m.quantityMl])).toEqual([["RESERVATION", 20], ["INVENTAIRE", -5], ["CASSE", -2]]);
  });

  it("refuses unit adjustments on a décant: it has no stock of its own", async () => {
    const r = await admin.post(`${S}/adjust`, { variantId: kh10, reason: "RECEPTION", quantity: 3 }).expect(409);
    expect(r.body.error.code).toBe("DECANT_STOCK");
  });
});

describe("orders draw on the pool", () => {
  it("reserve → ship takes the ml; cancel and return give them back", async () => {
    const a = await place([{ variantId: kh10, qty: 1 }, { variantId: kh5, qty: 2 }]).expect(201);
    expect(await pool()).toMatchObject({ openMl: 37, reservedMl: 20, stock: 5, reserved: 0 });
    expect(await sizes()).toMatchObject({ 5: 3, 10: 1 });
    const moves = await prisma.stockMovement.findMany({ where: { orderId: await orderId(a.body.number) } });
    expect(moves.map((m) => [m.reason, m.delta, m.quantityMl]).sort()).toEqual([["RESERVATION", 1, 10], ["RESERVATION", 2, 10]]);

    const id = await orderId(a.body.number);
    // Confirmation keeps the ml reserved; shipping turns them into a sale (same rule as bottles).
    await vendeur.post(`${O}/${id}/calls`, { outcome: "CONFIRMEE" }).expect(201);
    expect(await pool()).toMatchObject({ openMl: 37, reservedMl: 20 });
    await admin.post(`${O}/${id}/status`, { status: "EXPEDIEE", carrierName: "Yalidine", trackingNumber: "Y-1" }).expect(200);
    expect(await pool()).toMatchObject({ openMl: 17, reservedMl: 0 });
    await admin.post(`${O}/${id}/status`, { status: "RETOURNEE" }).expect(200);
    expect(await pool()).toMatchObject({ openMl: 37, reservedMl: 0 });

    const b = await place([{ variantId: kh10, qty: 3 }]).expect(201);
    expect(await pool()).toMatchObject({ reservedMl: 30 });
    await admin.post(`${O}/${await orderId(b.body.number)}/status`, { status: "ANNULEE", cancelReason: "Client injoignable" }).expect(200);
    expect(await pool()).toMatchObject({ openMl: 37, reservedMl: 0 });
  });

  it("refuses a décant the pool cannot fill, and edits of an order's lines follow the pool", async () => {
    const r = await place([{ variantId: kh10, qty: 4 }]).expect(409);
    expect(r.body.error.message).toMatch(/Stock insuffisant.*Réduisez la quantité/);
    expect(await pool()).toMatchObject({ reservedMl: 0 });
    expect(await prisma.order.count()).toBe(0);

    const a = await place([{ variantId: kh10, qty: 1 }]).expect(201);
    const id = await orderId(a.body.number);
    await admin.put(`${O}/${id}/items`, { items: [{ variantId: kh10, qty: 3 }] }).expect(200);
    expect(await pool()).toMatchObject({ reservedMl: 30 });
    await admin.put(`${O}/${id}/items`, { items: [{ variantId: kh10, qty: 3 }, { variantId: kh5, qty: 2 }] }).expect(409);
    await admin.put(`${O}/${id}/items`, { items: [{ variantId: kh5, qty: 1 }] }).expect(200);
    expect(await pool()).toMatchObject({ reservedMl: 5 });
    const detail = (await vendeur.get(`${O}/${id}`).expect(200)).body;
    expect(detail.items[0].variant).toMatchObject({ decant: true, available: 6 });
  });

  it("two customers never get the last ml", async () => {
    await prisma.variant.update({ where: { id: kh100 }, data: { openMl: 10 } });
    const results = await Promise.all([place([{ variantId: kh10, qty: 1 }]), place([{ variantId: kh5, qty: 2 }]), place([{ variantId: kh10, qty: 1 }])]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await pool()).toMatchObject({ openMl: 10, reservedMl: 10 });
    expect(await sizes()).toMatchObject({ 5: 0, 10: 0 });
  });
});

describe("counter sale of a décant", () => {
  it("takes the ml straight from the opened bottle, never the reserved ones", async () => {
    await place([{ variantId: kh10, qty: 3 }]).expect(201); // 30 of the 37 ml held
    const sale = await vendeur.post("/api/v1/admin/pos/sales", { items: [{ variantId: kh5, qty: 1 }] }).expect(201);
    expect(await pool()).toMatchObject({ openMl: 32, reservedMl: 30, stock: 5 });
    const m = await prisma.stockMovement.findFirstOrThrow({ where: { orderId: sale.body.id } });
    expect(m).toMatchObject({ variantId: kh5, reason: "VENTE_BOUTIQUE", delta: -1, quantityMl: -5 });
    await vendeur.post("/api/v1/admin/pos/sales", { items: [{ variantId: kh5, qty: 1 }] }).expect(409);
  });
});

describe("product editor", () => {
  const P = "/api/v1/admin/catalog/products";
  const body = async (patch: (vs: Record<string, unknown>[]) => Record<string, unknown>[]) => {
    const p = (await admin.get(`${P}/${fx.khamrah.id}`).expect(200)).body;
    const variants = p.variants.map((v: Record<string, unknown> & { barcodes: { code: string }[] }) => ({
      id: v.id, sku: v.sku, concentration: v.concentration, size: v.size, sizeUnit: v.sizeUnit, priceDa: v.priceDa, compareAtDa: v.compareAtDa,
      stock: v.stock, lowStockThreshold: v.lowStockThreshold, isActive: v.isActive, barcodes: v.barcodes.map((b) => b.code),
      decantSourceId: v.decantSourceId,
    }));
    return {
      nameFr: p.nameFr, nameAr: p.nameAr, gender: p.gender, status: p.status, categoryId: p.categoryId, brandId: p.brandId,
      notes: { TOP: [], HEART: [], BASE: [] }, attributeValueIds: [], variants: patch(variants),
    };
  };
  const issue = async (patch: (vs: Record<string, unknown>[]) => Record<string, unknown>[], re: RegExp, status = 400) => {
    const r = await admin.put(`${P}/${fx.khamrah.id}`, await body(patch)).expect(status);
    expect(JSON.stringify(r.body.error), re.source).toMatch(re);
  };
  const by = (vs: Record<string, unknown>[], sku: string) => vs.find((v) => v.sku === sku)!;

  it("keeps décant links, adds a décant of a bottle saved in the same form, and gives it no stock", async () => {
    const r = await admin.put(`${P}/${fx.khamrah.id}`, await body((vs) => [
      ...vs,
      { concentration: "EDP", size: 50, priceDa: 4000, stock: 2, barcodes: [], decantSourceId: null },
      { concentration: "EDP", size: 2, priceDa: 300, stock: 9, barcodes: [], decantSourceIndex: vs.length },
    ])).expect(200);
    const v = (size: number) => r.body.variants.find((x: { size: number }) => x.size === size);
    expect(v(10).decantSourceId).toBe(kh100);
    expect(v(5).decantSourceId).toBe(kh100);
    expect(v(2)).toMatchObject({ decantSourceId: v(50).id, stock: 0 });
  });

  it("refuses grams, a larger size, another product's bottle, a décant as source, a different concentration", async () => {
    await issue((vs) => { by(vs, "KH-5").sizeUnit = "G"; return vs; }, /ml/);
    await issue((vs) => { by(vs, "KH-5").size = 150; return vs; }, /plus petit que son flacon/);
    await issue((vs) => { by(vs, "KH-5").decantSourceId = fx.asad.variants[0]!.id; return vs; }, /contenance de ce produit/);
    await issue((vs) => { by(vs, "KH-5").decantSourceId = kh10; return vs; }, /lui-même un décant/);
    await issue((vs) => { by(vs, "KH-5").concentration = "EDT"; return vs; }, /même concentration/);
    await issue((vs) => { by(vs, "KH-5").size = 7.5; return vs; }, /ml entiers/);
    await issue((vs) => vs.filter((v) => v.sku !== "KH-100"), /contenance de ce produit/);
    await issue((vs) => vs.filter((v) => v.sku !== "KH-100").map((v) => ({ ...v, decantSourceId: null })), /37 ml ouverts/, 409);
  });

  it("D-084: turns a size's sealed units into ml in its bottle, with two movements and an audit line", async () => {
    await prisma.variant.update({ where: { id: kh5 }, data: { decantSourceId: null, stock: 3 } });
    const r = await admin.put(`${P}/${fx.khamrah.id}`, await body((vs) => { by(vs, "KH-5").decantSourceId = kh100; return vs; })).expect(200);
    expect(r.body.variants.find((x: { sku: string }) => x.sku === "KH-5")).toMatchObject({ decantSourceId: kh100, stock: 0 });
    expect(await pool()).toMatchObject({ stock: 5, openMl: 52, reservedMl: 0 });
    const moves = await prisma.stockMovement.findMany({ where: { variantId: { in: [kh5, kh100] } }, orderBy: { createdAt: "asc" } });
    expect(moves.map((m) => [m.variantId, m.reason, m.delta, m.quantityMl, m.note])).toEqual([
      [kh5, "INVENTAIRE", -3, null, "Passage en décant : 3 × 5 ml"],
      [kh100, "INVENTAIRE", 0, 15, "Passage en décant : 3 × 5 ml"],
    ]);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "product.update", entityId: fx.khamrah.id } });
    expect(log.diff).toMatchObject({ decantConversions: [{ sku: "KH-5", units: 3, ml: 15 }] });
    // Saving again moves nothing more: the size is already a décant.
    await admin.put(`${P}/${fx.khamrah.id}`, await body((vs) => vs)).expect(200);
    expect(await pool()).toMatchObject({ openMl: 52 });
  });

  it("refuses to turn a size held by open orders into a décant, or to move a décant held by an open order", async () => {
    await prisma.variant.update({ where: { id: kh5 }, data: { decantSourceId: null, stock: 2 } });
    await place([{ variantId: kh5, qty: 1 }]).expect(201);
    await issue((vs) => { by(vs, "KH-5").decantSourceId = kh100; return vs; }, /commandes en cours tiennent 1 unité/);
    expect(await prisma.variant.findUniqueOrThrow({ where: { id: kh5 } })).toMatchObject({ stock: 2, reserved: 1, decantSourceId: null });
    expect(await pool()).toMatchObject({ openMl: 37 });
    await prisma.variant.update({ where: { id: kh5 }, data: { decantSourceId: kh100, stock: 0, reserved: 0 } });
    await place([{ variantId: kh10, qty: 1 }]).expect(201);
    await issue((vs) => { by(vs, "KH-10").size = 8; return vs; }, /commandes en cours/);
    await issue((vs) => { by(vs, "KH-10").decantSourceId = null; return vs; }, /commandes en cours/);
  });
});

describe("D-084: low pools, and sizes in grams", () => {
  it("flags an opened bottle that no longer fills its smallest décant on sale", async () => {
    const row = async () => (await admin.get(`${S}?filter=decants`).expect(200)).body;
    expect((await row()).items[0].pool).toMatchObject({ openMl: 37, low: false });
    await prisma.variant.update({ where: { id: kh100 }, data: { openMl: 4 } });
    const low = await row();
    expect(low.items[0].pool).toMatchObject({ openMl: 4, low: true });
    expect(low.counts.lowPools).toBe(1);
    // Only décants on sale count: with the 5 ml off sale, 4 ml still fill nothing, 10 ml is the smallest.
    await prisma.variant.update({ where: { id: kh5 }, data: { isActive: false } });
    expect((await row()).items[0].pool.low).toBe(true);
    // A bottle never opened is not « low »: it reads « Aucun flacon ouvert ».
    await prisma.variant.update({ where: { id: kh100 }, data: { openMl: 0 } });
    expect((await row()).counts.lowPools).toBe(0);
  });

  it("leaves a size in grams on its own unit stock: it sells, reserves and adjusts as before, and never opens", async () => {
    const g = await prisma.variant.create({ data: { productId: fx.asad.id, sku: "AS-50G", size: 50, sizeUnit: "G", priceDa: 1200, stock: 3 } });
    await admin.post(`${S}/open-bottle`, { variantId: g.id }).expect(409);
    await place([{ variantId: g.id, qty: 2 }]).expect(201);
    await admin.post(`${S}/adjust`, { variantId: g.id, reason: "RECEPTION", quantity: 4 }).expect(200);
    expect(await prisma.variant.findUniqueOrThrow({ where: { id: g.id } })).toMatchObject({ stock: 7, reserved: 2, openMl: 0, reservedMl: 0, decantSourceId: null });
    const moves = await prisma.stockMovement.findMany({ where: { variantId: g.id }, orderBy: { createdAt: "asc" } });
    expect(moves.map((m) => [m.reason, m.delta, m.quantityMl])).toEqual([["RESERVATION", 2, null], ["RECEPTION", 4, null]]);
  });
});
