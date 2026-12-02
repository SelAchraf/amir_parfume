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
