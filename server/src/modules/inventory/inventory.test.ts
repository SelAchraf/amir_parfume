import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;
let kh100: string;
const S = "/api/v1/admin/stock";

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  kh100 = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
});

describe("stock", () => {
  it("lists variants with availability, low-stock and search filters", async () => {
    const all = await vendeur.get(S).expect(200);
    expect(all.body.counts).toMatchObject({ all: 5, units: 18 });
    const low = await vendeur.get(`${S}?filter=low`).expect(200);
    expect(low.body.items.map((v: { sku: string }) => v.sku).sort()).toEqual(["AV-100", "KH-10"]);
    const found = await vendeur.get(`${S}?q=khamrah`).expect(200);
    expect(found.body.items).toHaveLength(2);
    expect(found.body.items[0]).toMatchObject({ label: expect.stringMatching(/EDP/), available: expect.any(Number) });
  });

  it("records receptions, breakage and counts as movements, never below reserved units", async () => {
    await vendeur.post(`${S}/adjust`, { variantId: kh100, reason: "RECEPTION", quantity: 3 }).expect(403);
    expect((await admin.post(`${S}/adjust`, { variantId: kh100, reason: "RECEPTION", quantity: 3, note: "Arrivage" }).expect(200)).body).toMatchObject({ stock: 8, delta: 3 });
    await prisma.variant.update({ where: { id: kh100 }, data: { reserved: 6 } });
    await admin.post(`${S}/adjust`, { variantId: kh100, reason: "CASSE", quantity: 3 }).expect(409);
    expect((await admin.post(`${S}/adjust`, { variantId: kh100, reason: "CASSE", quantity: 2 }).expect(200)).body).toMatchObject({ stock: 6, available: 0 });
    expect((await admin.post(`${S}/adjust`, { variantId: kh100, reason: "INVENTAIRE", counted: 7 }).expect(200)).body).toMatchObject({ stock: 7, delta: 1 });
    await admin.post(`${S}/adjust`, { variantId: kh100, reason: "INVENTAIRE", counted: 2 }).expect(409);

    const moves = await vendeur.get(`${S}/movements?variantId=${kh100}`).expect(200);
    expect(moves.body.items.map((m: { reason: string; delta: number }) => [m.reason, m.delta])).toEqual([["INVENTAIRE", 1], ["CASSE", -2], ["RECEPTION", 3]]);
    expect(moves.body.items[2]).toMatchObject({ note: "Arrivage", user: { name: "ADMIN" } });
    await admin.patch(`${S}/${kh100}`, { lowStockThreshold: 4 }).expect(200);
  });
});

const csv = (text: string, dryRun: boolean, s: Session = admin) =>
  s.agent.post(`${S}/import?dryRun=${dryRun}`).set("X-CSRF-Token", s.csrf).attach("file", Buffer.from(text, "utf8"), { filename: "produits.csv", contentType: "text/csv" });

const GOOD = [
  "marque;nom;nom_ar;categorie;genre;concentration;contenance;unite;prix;prix_barre;stock;seuil;codes_barres;inspire_de;description;description_ar;statut",
  "Armaf;Club de Nuit Intense;كلوب دي نوي;Orientaux;Homme;EDT;105;ml;5 900;;4;2;2000000000107;Aventus — Creed;Boisé fumé.;;en ligne",
  "Armaf;Club de Nuit Intense;;Orientaux;Homme;EDT;10;ml;900;;6;;;;;;",
  "Lattafa;Khamrah;;Orientaux;Mixte;EDP;100;ml;6900;;1;;;;;;",
  "Ard Al Zaafaran;Bakhoor Oud;;orientaux;mixte;;50;g;1500;;10;;;;;;",
].join("\n");

describe("CSV import", () => {
  it("previews, then creates new products with their stock movements and skips existing ones", async () => {
    const preview = await csv(GOOD, true).expect(200);
    expect(preview.body).toMatchObject({ rows: 4, committed: false, created: 0, errors: [], newBrands: ["Armaf", "Ard Al Zaafaran"] });
    expect(preview.body.products.map((p: { name: string; action: string; variants: number }) => [p.name, p.action, p.variants])).toEqual([
      ["Club de Nuit Intense", "create", 2], ["Khamrah", "skip", 1], ["Bakhoor Oud", "create", 1],
    ]);
    expect(await prisma.product.count()).toBe(4);

    const done = await csv(GOOD, false).expect(200);
    expect(done.body).toMatchObject({ committed: true, created: 2 });
    const club = await prisma.product.findFirstOrThrow({ where: { nameFr: "Club de Nuit Intense" }, include: { variants: { include: { barcodes: true } }, brand: true } });
    expect(club).toMatchObject({ status: "ACTIVE", gender: "HOMME", nameAr: "كلوب دي نوي", inspiredByName: "Aventus — Creed", brand: { name: "Armaf" } });
    expect(club.variants.map((v) => [Number(v.size), v.priceDa, v.stock])).toEqual([[105, 5900, 4], [10, 900, 6]]);
    expect(club.variants[0]!.barcodes[0]!.code).toBe("2000000000107");
    expect(await prisma.stockMovement.count({ where: { variant: { productId: club.id }, reason: "RECEPTION" } })).toBe(2);
    const bakhoor = await prisma.product.findFirstOrThrow({ where: { nameFr: "Bakhoor Oud" }, include: { variants: true } });
    expect(bakhoor).toMatchObject({ status: "DRAFT", variants: [{ concentration: null, sizeUnit: "G" }] });

    // Second run: everything already exists.
    expect((await csv(GOOD, false).expect(200)).body).toMatchObject({ created: 0, committed: false });
  });

  it("reports errors per line and writes nothing", async () => {
    const bad = [
      "marque;nom;categorie;genre;contenance;prix;codes_barres",
      "Armaf;A;Inconnue;Homme;100;5000;",
      "Armaf;B;Orientaux;Robot;100;5000;",
      "Armaf;C;Orientaux;Homme;100;50,5;",
      "Armaf;D;Orientaux;Homme;100;5000;123456789",
      "Armaf;E;Orientaux;Homme;100;5000;123456789",
    ].join("\n");
    const res = await csv(bad, false).expect(200);
    expect(res.body.committed).toBe(false);
    expect(res.body.errors.map((e: { line: number }) => e.line)).toEqual([2, 3, 4, 6]);
    expect(await prisma.product.count()).toBe(4);
    expect((await csv("nom;prix\nX;1", true).expect(200)).body.errors[0].message).toMatch(/Colonnes obligatoires/);
    await csv(GOOD, true, vendeur).expect(403);
    await admin.agent.post(`${S}/import`).set("X-CSRF-Token", admin.csrf).attach("file", Buffer.from([0, 1, 2]), { filename: "x.csv", contentType: "text/csv" }).expect(400);
  });
});
