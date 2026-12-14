import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";
import { autoReleaseUnconfirmed } from "./orders.service.js";

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;
let kh100: string;
let kh10: string;
let asad: string;

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  kh100 = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
  kh10 = fx.khamrah.variants.find((v) => v.sku === "KH-10")!.id;
  asad = fx.asad.variants[0]!.id;
});

let phoneSeq = 10;
async function place(items: { variantId: string; qty: number }[] = [{ variantId: kh100, qty: 2 }], phone = `06612345${phoneSeq++}`) {
  const res = await request(app)
    .post("/api/v1/store/orders")
    .send({ items, name: "Yasmine B.", phone, wilayaCode: 16, communeId: 582, deliveryMode: "HOME", address: "12 rue des Oliviers", elapsedMs: 25_000 })
    .expect(201);
  return (await prisma.order.findUniqueOrThrow({ where: { number: res.body.number } })).id;
}
const variant = (id: string) => prisma.variant.findUniqueOrThrow({ where: { id }, select: { stock: true, reserved: true } });
const A = "/api/v1/admin/orders";

describe("status flow and stock", () => {
  it("phone confirmation by a vendeur, shipping turns the reservation into a sale, a return restocks", async () => {
    const id = await place();
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 2 });

    const fresh = await vendeur.get(`${A}/${id}`).expect(200);
    expect(fresh.body).toMatchObject({ status: "NOUVELLE", nextCallAt: null, phoneHistory: { total: 0, delivered: 0, returned: 0, cancelled: 0 }, blacklist: null });
    expect((await vendeur.get(`${A}/pulse`).expect(200)).body.toConfirm).toBe(1);

    const confirmed = await vendeur.post(`${A}/${id}/calls`, { outcome: "CONFIRMEE", note: "OK pour demain" }).expect(201);
    expect(confirmed.body.status).toBe("CONFIRMEE");
    expect(confirmed.body.confirmedAt).toBeTruthy();
    expect(confirmed.body.callAttempts).toHaveLength(1);

    // D-015: a vendeur stops at Confirmée.
    await vendeur.post(`${A}/${id}/status`, { status: "PREPAREE" }).expect(403);

    await admin.post(`${A}/${id}/status`, { status: "PREPAREE" }).expect(200);
    const shipped = await admin.post(`${A}/${id}/status`, { status: "EXPEDIEE", carrierName: "Yalidine", trackingNumber: "YAL-123" }).expect(200);
    expect(shipped.body).toMatchObject({ status: "EXPEDIEE", carrierName: "Yalidine", trackingNumber: "YAL-123" });
    expect(await variant(kh100)).toEqual({ stock: 3, reserved: 0 });
    expect(await prisma.stockMovement.count({ where: { orderId: id, reason: "VENTE_WEB", delta: -2 } })).toBe(1);

    await admin.post(`${A}/${id}/status`, { status: "LIVREE" }).expect(200);
    const back = await admin.post(`${A}/${id}/status`, { status: "RETOURNEE", note: "Refusé à la porte" }).expect(200);
    expect(back.body.next).toEqual([]);
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 0 });
    expect(back.body.statusEvents.map((e: { toStatus: string }) => e.toStatus)).toEqual(["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE"]);
  });

  it("cancelling needs a reason and releases the reservation; impossible moves are refused", async () => {
    const id = await place();
    await admin.post(`${A}/${id}/status`, { status: "LIVREE" }).expect(409);
    await admin.post(`${A}/${id}/status`, { status: "ANNULEE" }).expect(400);
    const res = await vendeur.post(`${A}/${id}/status`, { status: "ANNULEE", cancelReason: "Client injoignable" }).expect(200);
    expect(res.body).toMatchObject({ status: "ANNULEE", cancelReason: "Client injoignable" });
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 0 });
    await admin.post(`${A}/${id}/status`, { status: "CONFIRMEE" }).expect(409);
  });

  it("a wrong number cancels from the call log; the order page shows the callback and the number's history", async () => {
    const phone = "0771234590";
    const a = await place(undefined, phone);
    const b = await place([{ variantId: asad, qty: 1 }]);
    await vendeur.post(`${A}/${a}/calls`, { outcome: "RAPPELER" }).expect(400); // when to call back is required
    const at = new Date(Date.now() - 60_000).toISOString();
    await vendeur.post(`${A}/${a}/calls`, { outcome: "RAPPELER", callbackAt: at }).expect(201);
    expect((await vendeur.get(`${A}/${a}`).expect(200)).body.nextCallAt).toBe(at);
    expect((await vendeur.get(`${A}/${b}`).expect(200)).body.nextCallAt).toBeNull();
    const rows = (await vendeur.get(`${A}?status=NOUVELLE`).expect(200)).body.items as { id: string; nextCallAt: string | null }[];
    expect(rows.find((r) => r.id === a)?.nextCallAt).toBe(at);
    expect(rows.find((r) => r.id === b)?.nextCallAt).toBeNull();

    // A second order from the same number counts the first one in its history; confirming clears the callback.
    const again = await place([{ variantId: asad, qty: 1 }], phone);
    expect((await vendeur.get(`${A}/${again}`).expect(200)).body.phoneHistory).toEqual({ total: 1, delivered: 0, returned: 0, cancelled: 0 });
    const done = await vendeur.post(`${A}/${a}/calls`, { outcome: "CONFIRMEE" }).expect(201);
    expect(done.body.status).toBe("CONFIRMEE");
    expect((await vendeur.get(`${A}/${a}`).expect(200)).body.nextCallAt).toBeNull();

    const wrong = await vendeur.post(`${A}/${b}/calls`, { outcome: "FAUX_NUMERO" }).expect(201);
    expect(wrong.body).toMatchObject({ status: "ANNULEE", cancelReason: "Faux numéro" });
    expect(await variant(asad)).toEqual({ stock: 3, reserved: 1 }); // only `again` still holds its unit
  });

  it("auto-releases web orders left unconfirmed past the configured delay", async () => {
    const old = await place();
    const fresh = await place([{ variantId: asad, qty: 1 }]);
    await prisma.order.update({ where: { id: old }, data: { createdAt: new Date(Date.now() - 4 * 86_400_000) } });
    await prisma.setting.update({ where: { key: "orders" }, data: { value: { autoReleaseUnconfirmedDays: 3, duplicateWindowMinutes: 30, numberPrefix: "AP" } } });
    expect(await autoReleaseUnconfirmed()).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: old } })).status).toBe("ANNULEE");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: fresh } })).status).toBe("NOUVELLE");
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 0 });
  });
});

describe("edits", () => {
  it("edits lines: old lines keep their price, new ones take today's, reservations follow", async () => {
    const id = await place([{ variantId: kh100, qty: 1 }]);
    await prisma.variant.update({ where: { id: kh100 }, data: { priceDa: 9999 } });
    await admin.put(`${A}/${id}/items`, { items: [{ variantId: kh100, qty: 9 }] }).expect(409); // only 5 in stock
    const res = await admin.put(`${A}/${id}/items`, { items: [{ variantId: kh100, qty: 2 }, { variantId: asad, qty: 1 }] }).expect(200);
    expect(res.body.subtotalDa).toBe(2 * 6900 + 4800);
    expect(res.body.totalDa).toBe(2 * 6900 + 4800 + 400);
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 2 });
    expect(await variant(asad)).toEqual({ stock: 3, reserved: 1 });

    const less = await admin.put(`${A}/${id}/items`, { items: [{ variantId: asad, qty: 1 }] }).expect(200);
    expect(less.body.items).toHaveLength(1);
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 0 });
    await vendeur.put(`${A}/${id}/items`, { items: [{ variantId: kh10, qty: 1 }] }).expect(403);
  });

  it("changing wilaya and mode recomputes the fee; the audit trail names personal fields without copying them", async () => {
    const id = await place();
    const res = await admin.patch(`${A}/${id}`, { wilayaCode: 11, communeId: 900, deliveryMode: "DESK", phone: "0770 11 22 33", address: "" }).expect(200);
    expect(res.body).toMatchObject({ deliveryFeeDa: 1000, deliveryMode: "DESK", address: null, phoneNormalized: "+213770112233", totalDa: 2 * 6900 + 1000 });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "order.update", entityId: id } });
    expect(JSON.stringify(log.diff)).not.toContain("770112233");
    expect(log.diff).toMatchObject({ personal: expect.arrayContaining(["phone", "address"]), deliveryFeeDa: [400, 1000] });

    await admin.patch(`${A}/${id}`, { wilayaCode: 16 }).expect(400); // commune must follow the wilaya
    await admin.patch(`${A}/${id}`, { deliveryFeeDa: 0 }).expect(200);
    await vendeur.patch(`${A}/${id}`, { deliveryFeeDa: 100 }).expect(403);
  });
});

describe("list, export, blacklist", () => {
  it("filters by phone digits and status, and exports CSV for admins only", async () => {
    const id = await place([{ variantId: kh100, qty: 1 }], "0550 99 88 77");
    await place([{ variantId: asad, qty: 1 }]);
    await prisma.order.update({ where: { id }, data: { customerName: "=HYPERLINK(\"x\")" } });
    const list = await vendeur.get(`${A}?q=99 88 77`).expect(200);
    expect(list.body.items.map((o: { id: string }) => o.id)).toEqual([id]);
    expect(list.body.statusCounts).toEqual({ NOUVELLE: 2 });
    expect((await vendeur.get(`${A}?status=LIVREE`).expect(200)).body.total).toBe(0);
    // Several statuses at once (dashboard « Confirmé, pas encore livré »).
    await prisma.order.update({ where: { id }, data: { status: "EXPEDIEE" } });
    const inFlight = await vendeur.get(`${A}?status=CONFIRMEE,PREPAREE,EXPEDIEE&source=WEB`).expect(200);
    expect(inFlight.body.items.map((o: { id: string }) => o.id)).toEqual([id]);
    expect((await vendeur.get(`${A}?status=NOUVELLE,EXPEDIEE`).expect(200)).body.total).toBe(2);
    await vendeur.get(`${A}?status=CONFIRMEE,PERDUE`).expect(400);
    await prisma.order.update({ where: { id }, data: { status: "NOUVELLE" } });

    await vendeur.get(`${A}/export.csv`).expect(403);
    const csv = await admin.get(`${A}/export.csv?status=NOUVELLE`).expect(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text.startsWith("\uFEFFN° commande;")).toBe(true);
    expect(csv.text).toContain(`"'=HYPERLINK(""x"")"`); // formula neutralised
    expect(csv.text).toContain("0550 99 88 77");
    expect(await prisma.auditLog.count({ where: { action: "order.export" } })).toBe(1);
  });

  it("blocks a number for web orders until it is removed", async () => {
    await vendeur.post("/api/v1/admin/blacklist", { phone: "0661 00 00 01" }).expect(403);
    await admin.post("/api/v1/admin/blacklist", { phone: "0661 00 00 01", reason: "Refus répétés" }).expect(201);
    const listed = await admin.get("/api/v1/admin/blacklist").expect(200);
    expect(listed.body.items[0]).toMatchObject({ phoneNormalized: "+213661000001", phoneDisplay: "0661 00 00 01" });
    await request(app)
      .post("/api/v1/store/orders")
      .send({ items: [{ variantId: kh100, qty: 1 }], name: "X Y", phone: "0661000001", wilayaCode: 16, communeId: 582, deliveryMode: "DESK", elapsedMs: 9000 })
      .expect(422);
    await admin.del(`/api/v1/admin/blacklist/${encodeURIComponent("+213661000001")}`).expect(204);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "blacklist.add" } });
    expect(JSON.stringify(log.diff)).not.toContain("661000001");
  });

  it("pages the blacklist newest first and searches it by number (any spelling) or reason", async () => {
    const B = "/api/v1/admin/blacklist";
    const rows = [
      ["+213555123456", "Trois colis refusés", 1],
      ["+213661000002", null, 2],
      ["+213770000003", "Faux numéro", 3],
    ] as const;
    for (const [phoneNormalized, reason, h] of rows)
      await prisma.phoneBlacklist.create({ data: { phoneNormalized, reason, createdAt: new Date(Date.UTC(2026, 11, 1, h)) } });

    const p1 = (await admin.get(`${B}?page=1&pageSize=2`).expect(200)).body;
    expect(p1).toMatchObject({ page: 1, pageSize: 2, total: 3, pages: 2 });
    expect(p1.items.map((b: { phoneNormalized: string }) => b.phoneNormalized)).toEqual(["+213770000003", "+213661000002"]);
    const p2 = (await admin.get(`${B}?page=2&pageSize=2`).expect(200)).body;
    expect(p2.items).toEqual([expect.objectContaining({ phoneNormalized: "+213555123456", phoneDisplay: "0555 12 34 56" })]);

    const hits = async (q: string) =>
      (await admin.get(`${B}?q=${encodeURIComponent(q)}`).expect(200)).body.items.map((b: { phoneNormalized: string }) => b.phoneNormalized);
    for (const q of ["0555 12 34 56", "+213555123456", "00213 555 12 34 56", "0555", "12 34 56", "COLIS"]) expect(await hits(q)).toEqual(["+213555123456"]);
    expect(await hits("06")).toEqual(["+213661000002"]);
    expect(await hits("0999")).toEqual([]);

    await admin.get(`${B}?pageSize=101`).expect(400);
    await vendeur.get(B).expect(403);
  });
});

describe("a status change racing a line edit (server audit B1)", () => {
  it("refuses the move with ORDER_STALE instead of releasing the old quantities", async () => {
    const id = await place([{ variantId: kh100, qty: 2 }]);
    // The line edit commits after the cancel has read the order, before its transaction runs.
    const original = prisma.$transaction.bind(prisma);
    let edited = false;
    const spy = vi.spyOn(prisma, "$transaction").mockImplementation((async (...args: Parameters<typeof prisma.$transaction>) => {
      if (!edited) {
        edited = true;
        await admin.put(`${A}/${id}/items`, { items: [{ variantId: kh100, qty: 3 }] }).expect(200);
      }
      return (original as (...a: unknown[]) => unknown)(...args);
    }) as typeof prisma.$transaction);
    try {
      const res = await admin.post(`${A}/${id}/status`, { status: "ANNULEE", cancelReason: "Client injoignable" });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("ORDER_STALE");
    } finally {
      spy.mockRestore();
    }
    // The 3 units the order now holds are still reserved; nothing leaked.
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 3 });
    const retry = await admin.post(`${A}/${id}/status`, { status: "ANNULEE", cancelReason: "Client injoignable" }).expect(200);
    expect(retry.body.status).toBe("ANNULEE");
    expect(await variant(kh100)).toEqual({ stock: 5, reserved: 0 });
  });
});

describe("a vendeur sees only their own till sales (security audit S4)", () => {
  it("lists and opens web orders and their own sales, never another seller's", async () => {
    const other = await loginAs(app, "VENDEUR");
    const sale = async (s: Session, phone: string) =>
      (await s.post("/api/v1/admin/pos/sales", { items: [{ variantId: asad, qty: 1 }], customerName: "Client boutique", phone }).expect(201)).body.id as string;
    const mine = await sale(vendeur, "0550111111");
    const theirs = await sale(other, "0550222222");
    const web = await place();

    const list = await vendeur.get(`${A}?pageSize=100`).expect(200);
    const ids = list.body.items.map((o: { id: string }) => o.id);
    expect(ids).toEqual(expect.arrayContaining([mine, web]));
    expect(ids).not.toContain(theirs);
    expect(list.body.total).toBe(2);
    expect((await vendeur.get(`${A}?source=BOUTIQUE`).expect(200)).body.total).toBe(1);

    await vendeur.get(`${A}/${mine}`).expect(200);
    await vendeur.get(`${A}/${web}`).expect(200);
    await vendeur.get(`${A}/${theirs}`).expect(404);
    // The status moves and the call log on another seller's sale answer the same 404.
    await vendeur.post(`${A}/${theirs}/calls`, { outcome: "PAS_DE_REPONSE" }).expect(404);

    // Admins still see every sale.
    expect((await admin.get(`${A}?source=BOUTIQUE`).expect(200)).body.total).toBe(2);
    await admin.get(`${A}/${theirs}`).expect(200);
  });

  it("the phone history on an order never counts another seller's sales for a vendeur", async () => {
    const other = await loginAs(app, "VENDEUR");
    await other.post("/api/v1/admin/pos/sales", { items: [{ variantId: asad, qty: 1 }], customerName: "X", phone: "0661234599" }).expect(201);
    const web = await place(undefined, "0661234599");
    const seen = await vendeur.get(`${A}/${web}`).expect(200);
    expect(seen.body.otherOrders).toEqual([]);
    expect(seen.body.phoneHistory.total).toBe(0);
    expect((await admin.get(`${A}/${web}`).expect(200)).body.phoneHistory.total).toBe(1);
  });
});
