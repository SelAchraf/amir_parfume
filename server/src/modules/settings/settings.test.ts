import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";

const app = createApp();
let admin: Session;
let vendeur: Session;

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
});

describe("delivery fees", () => {
  it("edits one wilaya, applies bulk changes and refuses inverted delays", async () => {
    await vendeur.get("/api/v1/admin/delivery").expect(403);
    const list = await admin.get("/api/v1/admin/delivery").expect(200);
    expect(list.body.items).toHaveLength(2);
    await admin.patch("/api/v1/admin/delivery/16", { homeFeeDa: 450 }).expect(200);
    await admin.patch("/api/v1/admin/delivery/16", { delayMinDays: 5 }).expect(400);
    await admin.post("/api/v1/admin/delivery/bulk", { codes: [16, 11], set: { deskEnabled: false }, adjust: { homeDa: 50 } }).expect(200);
    const rows = await prisma.wilaya.findMany({ orderBy: { code: "asc" } });
    expect(rows.map((w) => [w.code, w.homeFeeDa, w.deskEnabled])).toEqual([[11, 1550, false], [16, 500, false]]);
    // The storefront sees the new fee immediately (cache cleared by the write).
    const pub = await request(app).get("/api/v1/store/delivery").expect(200);
    expect(pub.body.items.find((w: { code: number }) => w.code === 16).homeFeeDa).toBe(500);
    // An added amount cannot carry a fee past the cap (D-093).
    const over = await admin.post("/api/v1/admin/delivery/bulk", { codes: [16], adjust: { homeDa: 99_600 } }).expect(400);
    expect(over.body.error.details[0]).toMatchObject({ code: "TOO_BIG", params: { max: 100_000 } });
    expect((await prisma.wilaya.findUniqueOrThrow({ where: { code: 16 } })).homeFeeDa).toBe(500);
  });
});

describe("store settings", () => {
  const store = {
    name: "Amir Parfume", nameAr: "امير للعطور", addressFr: "Mohammadia 16131, Alger", addressAr: "المحمدية", mapsUrl: "https://maps.app.goo.gl/x",
    geo: { lat: 36.72, lng: 3.15 }, phone: "+213 540 56 76 53", whatsapp: "+213540567653", email: "", legal: { nif: "001616" },
  };

  it("validates per key, merges hidden keys and shows on the storefront", async () => {
    await vendeur.put("/api/v1/admin/settings/store", store).expect(403);
    await admin.put("/api/v1/admin/settings/store", { ...store, mapsUrl: "javascript:alert(1)" }).expect(400);
    const saved = await admin.put("/api/v1/admin/settings/store", store).expect(200);
    expect(saved.body).toMatchObject({ phone: "+213540567653", email: null, legal: { nif: "001616" } });
    expect((await request(app).get("/api/v1/store/settings").expect(200)).body.store.addressAr).toBe("المحمدية");

    const orders = await admin.put("/api/v1/admin/settings/orders", { autoReleaseUnconfirmedDays: 5, duplicateWindowMinutes: 60, numberPrefix: "XX" }).expect(200);
    expect(orders.body).toEqual({ autoReleaseUnconfirmedDays: 5, duplicateWindowMinutes: 60, numberPrefix: "AP" });
    await admin.put("/api/v1/admin/settings/unknown", {}).expect(400);
    await admin.put("/api/v1/admin/settings/pos", { receiptWidthMm: 70 }).expect(400);
    const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => (day === 5 ? { day, closed: true } : { day, open: "09:00", close: "22:00" }));
    await admin.put("/api/v1/admin/settings/hours", hours).expect(200);
    await admin.put("/api/v1/admin/settings/hours", hours.slice(1)).expect(400);
    expect(await prisma.auditLog.count({ where: { action: "settings.update" } })).toBe(3);
  });
});

describe("CMS pages", () => {
  const page = { titleFr: "Guide des tailles", titleAr: "دليل", bodyFr: '<h2>Titre</h2><p onclick="x()">Texte <b>gras</b><script>alert(1)</script> <a href="javascript:x">lien</a></p>', bodyAr: "<p>نص</p>", isPublished: true };

  it("sanitizes on write, protects linked pages and redirects renamed ones", async () => {
    await vendeur.get("/api/v1/admin/pages").expect(403);
    const created = await admin.post("/api/v1/admin/pages", page).expect(201);
    expect(created.body.slug).toBe("guide-des-tailles");
    expect(created.body.bodyFr).toBe("<h2>Titre</h2><p>Texte <strong>gras</strong> <a rel=\"noopener\">lien</a></p>");

    await admin.put(`/api/v1/admin/pages/${created.body.id}`, { ...page, slug: "tailles" }).expect(200);
    const moved = await request(app).get("/api/v1/store/pages/guide-des-tailles").expect(301);
    expect(moved.body.movedTo).toBe("tailles");

    const faq = await prisma.page.create({ data: { slug: "faq", titleFr: "FAQ", titleAr: "أسئلة", bodyFr: "", bodyAr: "" } });
    await admin.put(`/api/v1/admin/pages/${faq.id}`, { ...page, slug: "questions" }).expect(409);
    const saved = await admin.put(`/api/v1/admin/pages/${faq.id}`, { ...page, titleFr: "FAQ" }).expect(200);
    expect(saved.body).toMatchObject({ slug: "faq", needsReview: false, system: true });
    await admin.del(`/api/v1/admin/pages/${faq.id}`).expect(409);
    await admin.del(`/api/v1/admin/pages/${created.body.id}`).expect(204);
  });
});

describe("form rules (D-092)", () => {
  const store = {
    name: "Amir Parfume", nameAr: "امير للعطور", addressFr: "Mohammadia 16131, Alger", addressAr: "المحمدية", mapsUrl: "https://maps.app.goo.gl/x",
    geo: { lat: 36.72, lng: 3.15 }, phone: "0540 56 76 53", whatsapp: "٠٥٤٠٥٦٧٦٥٣", email: "",
  };
  const codes = (res: { body: { error: { details: { path: string; code: string }[] } } }) => res.body.error.details.map((d) => `${d.path}:${d.code}`);

  it("takes the shop's phone and WhatsApp as typed nationally, and adds https:// to social links", async () => {
    const saved = await admin.put("/api/v1/admin/settings/store", store).expect(200);
    expect(saved.body).toMatchObject({ phone: "+213540567653", whatsapp: "+213540567653" });
    expect(codes(await admin.put("/api/v1/admin/settings/store", { ...store, whatsapp: "12" }).expect(400))).toEqual(["body.whatsapp:SHOP_PHONE_INVALID"]);
    const socials = await admin.put("/api/v1/admin/settings/socials", { instagram: "instagram.com/amir_parfume_", tiktok: "", facebook: "" }).expect(200);
    expect(socials.body.instagram).toBe("https://instagram.com/amir_parfume_");
    expect(codes(await admin.put("/api/v1/admin/settings/socials", { instagram: "http://instagram.com/x" }).expect(400))).toEqual(["body.instagram:URL_HTTPS"]);
  });

  it("allows overnight hours but not the same time twice, and names the day", async () => {
    const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: "09:00", close: "21:00" }));
    await admin.put("/api/v1/admin/settings/hours", hours.map((h, i) => (i === 4 ? { ...h, open: "20:00", close: "04:00" } : h))).expect(200);
    const same = await admin.put("/api/v1/admin/settings/hours", hours.map((h, i) => (i === 2 ? { ...h, close: "09:00" } : h))).expect(400);
    expect(codes(same)).toEqual(["body.2.close:HOURS_SAME"]);
    const missing = await admin.put("/api/v1/admin/settings/hours", hours.map((h, i) => (i === 3 ? { day: h.day, open: "09:00" } : h))).expect(400);
    expect(codes(missing)).toEqual(["body.3.close:HOURS_REQUIRED"]);
  });

  it("saves the fee table in one request, all or nothing", async () => {
    await vendeur.put("/api/v1/admin/delivery", { rows: [{ code: 16, homeFeeDa: 300 }] }).expect(403);
    await admin.put("/api/v1/admin/delivery", { rows: [{ code: 16, homeFeeDa: 300 }, { code: 11, homeFeeDa: 900 }] }).expect(200);
    const bad = await admin.put("/api/v1/admin/delivery", { rows: [{ code: 16, homeFeeDa: 350 }, { code: 11, delayMinDays: 9, delayMaxDays: 2 }] }).expect(400);
    expect(bad.body.error.details[0]).toMatchObject({ code: "DELAY_ORDER", params: { code: 11 } });
    expect((await prisma.wilaya.findUniqueOrThrow({ where: { code: 16 } })).homeFeeDa).toBe(300); // nothing of the refused save was written
    expect(codes(await admin.put("/api/v1/admin/delivery", { rows: [{ code: 16, homeFeeDa: 100_001 }] }).expect(400))).toEqual(["body.rows.0.homeFeeDa:TOO_BIG"]);
    expect(await prisma.auditLog.count({ where: { action: "delivery.update" } })).toBe(2);
  });

  it("answers CSRF, not FORBIDDEN, when the token is stale", async () => {
    const res = await admin.agent.put("/api/v1/admin/settings/pos").set("X-CSRF-Token", "stale").send({ receiptWidthMm: 80 }).expect(403);
    expect(res.body.error.code).toBe("CSRF");
  });
});
