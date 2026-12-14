import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs } from "../../test/admin-session.js";
import { toCard, type IndexedProduct } from "./catalog.service.js";
import { nextNumber } from "./checkout.service.js";

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
});

const get = (url: string) => request(app).get(`/api/v1/store${url}`);
const order = (over: Record<string, unknown> = {}) =>
  request(app)
    .post("/api/v1/store/orders")
    .send({
      items: [{ variantId: fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id, qty: 1 }],
      name: "Yasmine B.", phone: "0661 23 45 67", wilayaCode: 16, communeId: 582, deliveryMode: "HOME",
      address: "12 rue des Oliviers", elapsedMs: 25_000, ...over,
    });

describe("catalog", () => {
  it("lists only active products with cache headers, cards and facets", async () => {
    const res = await get("/products").expect(200);
    expect(res.headers["cache-control"]).toContain("max-age=60");
    expect(res.headers.etag).toBeDefined();
    expect(res.body.total).toBe(3);
    const kh = res.body.items.find((p: { slug: string }) => p.slug === "lattafa-khamrah");
    expect(kh).toMatchObject({ priceDa: 6900, multipleSizes: true, concentration: "EDP", size: 100, inStock: true });
    expect(res.body.facets.brand).toEqual({ lattafa: 2, creed: 1 });
    expect(res.body.facets.attrs.famille).toEqual({ ambre: 1, frais: 2 });
    expect(res.body.facets.promo).toBe(1);
  });

  it("filters by gender, brand, attribute, price, stock and promo; facets stay disjunctive", async () => {
    expect((await get("/products?gender=HOMME").expect(200)).body.total).toBe(2);
    const fresh = await get("/products?famille=frais&brand=lattafa").expect(200);
    expect(fresh.body.items.map((p: { slug: string }) => p.slug)).toEqual(["lattafa-asad"]);
    // The brand facet ignores the brand filter itself, so Creed is still offered.
    expect(fresh.body.facets.brand).toEqual({ lattafa: 1, creed: 1 });
    expect((await get("/products?priceMax=5000").expect(200)).body.total).toBe(1); // the bottle's price, not the 10 ml
    expect((await get("/products?inStock=1&gender=HOMME").expect(200)).body.items.map((p: { slug: string }) => p.slug)).toEqual(["lattafa-asad"]);
    expect((await get("/products?promo=1").expect(200)).body.items[0]).toMatchObject({ slug: "lattafa-asad", discountPercent: 14 });
  });

  it("searches across names, brand, notes and the inspired-by name, ignoring accents and case", async () => {
    expect((await get("/products?q=SAUVAGE").expect(200)).body.items[0].slug).toBe("lattafa-asad");
    expect((await get("/products?q=oud").expect(200)).body.items[0].slug).toBe("lattafa-khamrah");
    expect((await get(`/products?q=${encodeURIComponent("خمرة")}`).expect(200)).body.total).toBe(1);
  });

  it("finds the brand written in Arabic, family and gender words, and corrects a typo (D-088)", async () => {
    await prisma.brand.update({ where: { slug: "lattafa" }, data: { nameAr: "لطافة" } });
    invalidateCache();
    const slugs = async (q: string) => (await get(`/products?q=${encodeURIComponent(q)}`).expect(200)).body.items.map((p: { slug: string }) => p.slug).sort();
    expect(await slugs("لطافة")).toEqual(["lattafa-asad", "lattafa-khamrah"]);
    expect(await slugs("frais")).toEqual(await slugs("منعش"));
    expect(await slugs("frais")).toHaveLength(2);
    expect(await slugs("homme")).toEqual(["creed-aventus", "lattafa-asad"]);
    // Nothing as typed: the closest spelling, and the listing says which one it used.
    const typo = await get("/products?q=kamrah").expect(200);
    expect(typo.body).toMatchObject({ total: 1, corrected: "khamrah" });
    expect((await get("/products?q=lataffa").expect(200)).body).toMatchObject({ total: 2, corrected: "lattafa" });
    // Found as typed, or too far from anything: no correction.
    expect((await get("/products?q=oud").expect(200)).body.corrected).toBeNull();
    expect((await get("/products?q=zzqqxx").expect(200)).body).toMatchObject({ total: 0, corrected: null });
    // A correction never widens the scope: other filters still apply.
    expect((await get("/products?q=kamrah&brand=creed").expect(200)).body).toMatchObject({ total: 0, corrected: null });
  });

  it("gives the product page its brand's logo, without brand internals", async () => {
    expect((await get("/products/lattafa-asad").expect(200)).body.brand).toEqual({ slug: "lattafa", name: "Lattafa", nameAr: null, country: null, logoUrl: null });
    await prisma.brand.update({ where: { slug: "lattafa" }, data: { logoUrl: "https://img.test/lattafa.png" } });
    expect((await get("/products/lattafa-asad").expect(200)).body.brand.logoUrl).toBe("https://img.test/lattafa.png");
  });

  it("gives each note its picture, or null, and nothing else", async () => {
    const base = async () => (await get("/products/lattafa-khamrah").expect(200)).body.notes.BASE;
    const oud = await prisma.note.findFirstOrThrow({ where: { nameFr: "Oud" } });
    const note = { slug: oud.slug, nameFr: oud.nameFr, nameAr: oud.nameAr };
    expect(await base()).toEqual([{ ...note, imageUrl: null }]);
    await prisma.note.update({ where: { id: oud.id }, data: { imageUrl: "https://img.test/oud.jpg" } });
    expect(await base()).toEqual([{ ...note, imageUrl: "https://img.test/oud.jpg" }]);
  });

  it("hides « Inspiré de » on a category that does not allow it (D-061)", async () => {
    expect((await get("/products/lattafa-asad").expect(200)).body.inspiredBy).toEqual({ name: "Sauvage Elixir — Dior", slug: null });
    // Leftover data on a Niche product: no block, no card label, no search hit.
    await prisma.product.update({ where: { id: fx.aventus.id }, data: { inspiredByName: "Leftover — Dior", inspiredByProductId: fx.asad.id } });
    invalidateCache();
    expect((await get("/products/creed-aventus").expect(200)).body.inspiredBy).toBeNull();
    const card = (await get("/products").expect(200)).body.items.find((p: { slug: string }) => p.slug === "creed-aventus");
    expect(card).toMatchObject({ inspiredByName: null });
    expect(card.category).not.toHaveProperty("allowsInspiredBy");
    expect((await get("/products?q=leftover").expect(200)).body.items).toHaveLength(0);
  });

  it("gives the home page each scent family with its perfume count and notes, and no empty family", async () => {
    const famille = await prisma.attribute.findFirstOrThrow({ where: { slug: "famille" } });
    await prisma.attributeValue.create({ data: { attributeId: famille.id, slug: "vide", labelFr: "Vide", labelAr: "فارغ" } });
    invalidateCache();
    const { families } = (await get("/home").expect(200)).body;
    expect(Object.fromEntries(families.map((f: { slug: string; count: number }) => [f.slug, f.count]))).toEqual({ ambre: 1, frais: 2 });
    expect(families.find((f: { slug: string }) => f.slug === "ambre").notes).toContainEqual({ nameFr: "Oud", nameAr: expect.any(String) });
  });

  it("sorts by price", async () => {
    const res = await get("/products?sort=price-desc").expect(200);
    expect(res.body.items.map((p: { slug: string }) => p.slug)).toEqual(["creed-aventus", "lattafa-khamrah", "lattafa-asad"]); // by the bottle's price (Khamrah 100 ml = 6 900 DA)
  });

  it("serves product detail; drafts are 404, deleted products 410, renamed slugs 301", async () => {
    const res = await get("/products/lattafa-khamrah").expect(200);
    expect(res.body.variants.map((v: { available: number }) => v.available)).toEqual([5, 1]);
    expect(res.body.notes.BASE[0].nameFr).toBe("Oud");
    expect(res.body.attributes[0]).toMatchObject({ slug: "famille", values: [{ slug: "ambre" }] });
    await get("/products/brouillon").expect(404);
    await prisma.product.update({ where: { id: fx.aventus.id }, data: { deletedAt: new Date() } });
    await get("/products/creed-aventus").expect(410);
    await prisma.product.update({ where: { id: fx.asad.id }, data: { slug: "lattafa-asad-edp" } });
    await prisma.slugRedirect.create({ data: { entity: "PRODUCT", oldSlug: "lattafa-asad", targetId: fx.asad.id } });
    expect((await get("/products/lattafa-asad").expect(301)).body).toEqual({ movedTo: "lattafa-asad-edp" });
  });

  it("publishes only public settings", async () => {
    const res = await get("/settings").expect(200);
    expect(res.body.store).toMatchObject({ name: "Amir Parfume" });
    expect(JSON.stringify(res.body)).not.toContain("numberPrefix");
  });

  it("reflects admin edits immediately (cache invalidated on admin writes)", async () => {
    expect((await get("/products").expect(200)).body.total).toBe(3);
    const admin = await loginAs(app, "ADMIN");
    await admin.post("/api/v1/admin/catalog/products/bulk", { ids: [fx.asad.id], action: "draft" }).expect(200);
    expect((await get("/products").expect(200)).body.total).toBe(2);
  });
});

describe("SEO data (SEO audit 2026-12, D-099)", () => {
  it("gives a product its house's other perfumes and the perfumes inspired by it (SEO P3)", async () => {
    // Asad moves to Niche, so it is no longer « Dans le même rayon » as Khamrah: it shows as the house's other perfume.
    const niche = await prisma.category.findUniqueOrThrow({ where: { slug: "niche" } });
    await prisma.product.update({ where: { id: fx.asad.id }, data: { categoryId: niche.id } });
    await prisma.category.update({ where: { id: niche.id }, data: { allowsInspiredBy: true } });
    await prisma.product.update({ where: { id: fx.asad.id }, data: { inspiredByProductId: fx.aventus.id } });
    invalidateCache();
    const kh = (await get("/products/lattafa-khamrah").expect(200)).body;
    expect(kh.sameBrand.map((c: { slug: string }) => c.slug)).toEqual(["lattafa-asad"]);
    const av = (await get("/products/creed-aventus").expect(200)).body;
    expect(av.inspiring.map((c: { slug: string }) => c.slug)).toEqual(["lattafa-asad"]);
    expect(av.sameBrand).toEqual([]);
  });

  it("lists scent families from 3 products and every photo of a product in the sitemap (SEO P1, P4)", async () => {
    const ambre = await prisma.attributeValue.findFirstOrThrow({ where: { slug: "ambre" } });
    await prisma.productAttributeValue.createMany({ data: [fx.asad.id, fx.aventus.id].map((productId) => ({ productId, attributeValueId: ambre.id })) });
    await prisma.productImage.createMany({ data: [1, 0].map((sort) => ({ productId: fx.khamrah.id, url: `https://img.test/kh-${sort}.jpg`, width: 800, height: 1000, sort })) });
    invalidateCache();
    const sm = (await get("/sitemap").expect(200)).body as { families: { slug: string }[]; products: { slug: string; images: string[] }[] };
    // Ambré has 3 products, Frais only 1.
    expect(sm.families.map((f) => f.slug)).toEqual(["ambre"]);
    expect(sm.products.find((p) => p.slug === "lattafa-khamrah")?.images).toEqual(["https://img.test/kh-0.jpg", "https://img.test/kh-1.jpg"]);
  });

  it("gives each size its SKU and, when it has one, a global EAN-13 as gtin (SEO audit G10)", async () => {
    const [kh100, kh10] = fx.khamrah.variants;
    // KH-100: too short, an in-store code (2…, valid check digit), then the brand's EAN-13. KH-10: a wrong check digit.
    await prisma.barcode.createMany({ data: [{ variantId: kh100!.id, code: "1234" }, { variantId: kh100!.id, code: "2000000000107" }, { variantId: kh100!.id, code: "6291108735411" }, { variantId: kh10!.id, code: "6291108735412" }] });
    const sizes = (await get("/products/lattafa-khamrah").expect(200)).body.variants as { sku: string; gtin: string | null }[];
    // The first barcode that is a global EAN-13: neither a wrong check digit nor the shop's own in-store code.
    expect(sizes.map((v) => [v.sku, v.gtin])).toEqual([["KH-100", "6291108735411"], ["KH-10", null]]);
  });

  it("gives the brand's Arabic name to the brand page and the product page (SEO audit G17)", async () => {
    await prisma.brand.update({ where: { slug: "lattafa" }, data: { nameAr: "لطافة" } });
    invalidateCache();
    expect((await get("/brands/lattafa").expect(200)).body.nameAr).toBe("لطافة");
    expect((await get("/products/lattafa-khamrah").expect(200)).body.brand.nameAr).toBe("لطافة");
  });

  it("lists a rayon or a brand in the sitemap from 3 products online, /decants from one (SEO audit G13, D-099)", async () => {
    const slugsOf = async () => {
      const b = (await get("/sitemap").expect(200)).body as { categories: { slug: string }[]; brands: { slug: string }[] };
      return { categories: b.categories.map((c) => c.slug), brands: b.brands.map((x) => x.slug) };
    };
    // Fixture: Orientaux and Lattafa hold 2 products each, Niche and Creed 1.
    expect(await slugsOf()).toEqual({ categories: [], brands: [] });
    await prisma.product.update({ where: { id: fx.aventus.id }, data: { categoryId: fx.khamrah.categoryId, brandId: fx.khamrah.brandId } });
    invalidateCache();
    expect(await slugsOf()).toEqual({ categories: ["orientaux"], brands: ["lattafa"] });
  });
});

describe("« Disponible en décant » (D-085)", () => {
  const slugs = (r: { body: { items: { slug: string }[] } }) => r.body.items.map((p) => p.slug).sort();
  beforeEach(async () => {
    const id = (p: { variants: { id: string; sku: string }[] }, sku: string) => p.variants.find((v) => v.sku === sku)!.id;
    // Khamrah: its 10 ml is a décant of the 100 ml, which has 37 ml open (fillable).
    await prisma.variant.update({ where: { id: id(fx.khamrah, "KH-10") }, data: { decantSourceId: id(fx.khamrah, "KH-100"), stock: 0 } });
    await prisma.variant.update({ where: { id: id(fx.khamrah, "KH-100") }, data: { openMl: 37 } });
    // Aventus: a 10 ml décant, but no bottle opened (0 ml) and no sealed bottle either.
    await prisma.variant.create({ data: { productId: fx.aventus.id, sku: "AV-10", concentration: "EDP", size: 10, priceDa: 8000, decantSourceId: id(fx.aventus, "AV-100") } });
    // Oud Mood: an active décant whose bottle is off sale (but still holds open ml), plus a sealed bottle in stock.
    const p = await prisma.product.create({
      data: {
        slug: "lattafa-oud-mood", nameFr: "Oud Mood", gender: "MIXTE", status: "ACTIVE",
        categoryId: (await prisma.category.findUniqueOrThrow({ where: { slug: "orientaux" } })).id,
        brandId: (await prisma.brand.findUniqueOrThrow({ where: { slug: "lattafa" } })).id,
        variants: { create: [{ sku: "OM-100", concentration: "EDP", size: 100, priceDa: 5000, stock: 2, isActive: false, openMl: 50 }, { sku: "OM-50", concentration: "EDP", size: 50, priceDa: 3500, stock: 4 }] },
      },
      include: { variants: true },
    });
    await prisma.variant.create({ data: { productId: p.id, sku: "OM-10", concentration: "EDP", size: 10, priceDa: 900, decantSourceId: id(p, "OM-100") } });
    invalidateCache();
  });

  it("lists perfumes with an active décant whose bottle is on sale; bottles-only and off-sale bottles are left out", async () => {
    const all = await get("/products").expect(200);
    expect(all.body.total).toBe(4);
    expect(all.body.facets.decant).toBe(2);
    const dec = await get("/products?decant=1").expect(200);
    expect(slugs(dec)).toEqual(["creed-aventus", "lattafa-khamrah"]);
    // Its own facet ignores itself; the other facets count within it.
    expect(dec.body.facets.decant).toBe(2);
    expect(dec.body.facets.brand).toEqual({ lattafa: 1, creed: 1 });
  });

  it("with « En stock », a décant must be fillable from its open bottle; both counts follow", async () => {
    const both = await get("/products?decant=1&inStock=1").expect(200);
    expect(slugs(both)).toEqual(["lattafa-khamrah"]);
    expect(both.body.facets).toMatchObject({ decant: 1, inStock: 1 });
    // « En stock » alone: Khamrah, Asad and Oud Mood (a sealed bottle), not Aventus; the décant count already narrows.
    const stock = await get("/products?inStock=1").expect(200);
    expect(slugs(stock)).toEqual(["lattafa-asad", "lattafa-khamrah", "lattafa-oud-mood"]);
    expect(stock.body.facets.decant).toBe(1);
    // « Décant » alone: offering « En stock » would keep only Khamrah.
    expect((await get("/products?decant=1").expect(200)).body.facets.inStock).toBe(1);
  });

  it("shows the décant's size and price on décant cards, and sorts by it (D-086)", async () => {
    const dec = await get("/products?decant=1&sort=price-asc").expect(200);
    expect(dec.body.items.map((c: { slug: string; size: number; priceDa: number; decant?: boolean; inStock: boolean }) => [c.slug, c.size, c.priceDa, c.decant, c.inStock])).toEqual([
      ["lattafa-khamrah", 10, 1200, true, true],
      ["creed-aventus", 10, 8000, true, false],
    ]);
    const kh10 = fx.khamrah.variants.find((v) => v.sku === "KH-10")!.id;
    expect(dec.body.items[0].defaultVariantId).toBe(kh10);
    // Elsewhere the card is still the full bottle, without the flag.
    const kh = (await get("/products").expect(200)).body.items.find((c: { slug: string }) => c.slug === "lattafa-khamrah");
    expect(kh).toMatchObject({ size: 100, priceDa: 6900 });
    expect(kh).not.toHaveProperty("decant");
    // The price filter reads the décant price too.
    expect(slugs(await get("/products?decant=1&priceMax=1500").expect(200))).toEqual(["lattafa-khamrah"]);
  });

  it("gives the home page its décants: fillable first, the lowest fillable price, nothing when there is none (D-086)", async () => {
    const { decants } = (await get("/home").expect(200)).body;
    expect(decants.products.map((c: { slug: string; size: number }) => [c.slug, c.size])).toEqual([["lattafa-khamrah", 10], ["creed-aventus", 10]]);
    // Aventus 10 ml (8 000) cannot be filled and Oud Mood's bottle is off sale: only Khamrah 10 ml counts.
    expect(decants.minPrice).toBe(1200);
    // A cheaper décant that cannot be filled does not lower the price.
    await prisma.variant.updateMany({ where: { sku: "AV-10" }, data: { priceDa: 500 } });
    invalidateCache();
    expect((await get("/home").expect(200)).body.decants.minPrice).toBe(1200);
    // Once nothing can be filled, the lowest price of the décants on sale.
    await prisma.variant.updateMany({ where: { sku: "KH-100" }, data: { openMl: 0 } });
    invalidateCache();
    expect((await get("/home").expect(200)).body.decants.minPrice).toBe(500);
    await prisma.variant.updateMany({ where: { decantSourceId: { not: null } }, data: { isActive: false } });
    invalidateCache();
    expect((await get("/home").expect(200)).body.decants).toEqual({ minPrice: null, products: [] });
  });

  it("dates /decants in the sitemap while a perfume is sold as a décant (D-086)", async () => {
    expect((await get("/sitemap").expect(200)).body.decants).toEqual(expect.any(String));
    await prisma.variant.updateMany({ where: { decantSourceId: { not: null } }, data: { isActive: false } });
    invalidateCache();
    expect((await get("/sitemap").expect(200)).body.decants).toBeNull();
  });

  it("marks décant lines in the quote and on the tracking page (UX audit 2026-12)", async () => {
    const kh10 = fx.khamrah.variants.find((v) => v.sku === "KH-10")!.id;
    const kh100 = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
    const quote = await request(app).post("/api/v1/store/checkout/quote").send({ items: [{ variantId: kh10, qty: 1 }, { variantId: kh100, qty: 1 }] }).expect(200);
    expect(quote.body.lines.map((l: { decant: boolean }) => l.decant)).toEqual([true, false]);
    const { body } = await order({ items: [{ variantId: kh10, qty: 1 }] }).expect(201);
    const track = await request(app).post("/api/v1/store/orders/track").send({ number: body.number, phone: "0661234567" }).expect(200);
    expect(track.body.items[0]).toMatchObject({ decant: true });
  });

  it("refuses an invalid value, and the product page marks its décant sizes", async () => {
    await get("/products?decant=yes").expect(400);
    const kh = await get("/products/lattafa-khamrah").expect(200);
    expect(kh.body.variants.map((v: { size: number; decant: boolean }) => [v.size, v.decant])).toEqual([[100, false], [10, true]]);
  });
});

describe("checkout", () => {
  it("quotes from database prices and wilaya fees, flags unavailable lines", async () => {
    const kh = fx.khamrah.variants.find((v) => v.sku === "KH-100")!;
    const res = await request(app)
      .post("/api/v1/store/checkout/quote")
      .send({ items: [{ variantId: kh.id, qty: 2, priceDa: 1 }, { variantId: "nope", qty: 1 }], wilayaCode: 16, deliveryMode: "DESK" })
      .expect(200);
    expect(res.body).toMatchObject({ subtotalDa: 13_800, deliveryFeeDa: 250, discountDa: 0, totalDa: 14_050 });
    expect(res.body.lines[1]).toMatchObject({ variantId: "nope", unavailable: true });
  });

  it("places a COD order: number, reservation, movement, snapshot, status history", async () => {
    const res = await order().expect(201);
    expect(res.body.number).toMatch(new RegExp(`^AP-${new Date().getFullYear()}-000001$`));
    expect(res.body.totalDa).toBe(6900 + 400);
    const o = await prisma.order.findUniqueOrThrow({ where: { number: res.body.number }, include: { items: true, statusEvents: true } });
    expect(o).toMatchObject({ phoneNormalized: "+213661234567", paymentMethod: "COD", source: "WEB", status: "NOUVELLE", isFlaggedDuplicate: false });
    expect(o.ipHash).not.toContain("127.0.0.1");
    expect(o.items[0]).toMatchObject({ productNameSnapshot: "Lattafa Khamrah", variantLabelSnapshot: "EDP 100 ml", unitPriceDa: 6900 });
    expect(o.statusEvents).toHaveLength(1);
    expect((await prisma.variant.findUniqueOrThrow({ where: { sku: "KH-100" } })).reserved).toBe(1);
    expect(await prisma.stockMovement.findFirst({ where: { orderId: o.id } })).toMatchObject({ reason: "RESERVATION", delta: 1 });
    // Sent again within 2 min (the answer was lost): the same order comes back, nothing reserved twice (D-092).
    const again = await order().expect(201);
    expect(again.body.number).toBe(res.body.number);
    expect((await prisma.variant.findUniqueOrThrow({ where: { sku: "KH-100" } })).reserved).toBe(1);
    expect((await order({ items: [{ variantId: fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id, qty: 2 }] }).expect(201)).body.number).toMatch(/-000002$/);
  });

  it("stores the name and the address with plain Arabic letters (i18n audit P5)", async () => {
    const res = await order({ name: "أمـيـنـة بـن عـلـي", address: "حي ﺳﻮق اﻻﺛﻨﻴﻦ، عمارة 3" }).expect(201);
    const o = await prisma.order.findUniqueOrThrow({ where: { number: res.body.number } });
    expect([o.customerName, o.address]).toEqual(["أمينة بن علي", "حي سوق الاثنين، عمارة 3"]);
  });

  it("refuses bots, invalid input, blacklisted phones and unavailable delivery", async () => {
    expect((await order({ website: "http://spam" }).expect(422)).body.error.code).toBe("BOT_SUSPECT");
    expect((await order({ elapsedMs: 800 }).expect(422)).body.error.code).toBe("BOT_SUSPECT");
    const codeOf = async (body: Record<string, unknown>) => (await order(body).expect(400)).body.error.details.map((d: { path: string; code: string }) => `${d.path}:${d.code}`);
    expect(await codeOf({ phone: "021 23 45 67" })).toEqual(["body.phone:PHONE_INVALID"]);
    expect(await codeOf({ address: "" })).toEqual(["body.address:ADDRESS_REQUIRED"]);
    expect(await codeOf({ name: "   " })).toEqual(["body.name:NAME_REQUIRED"]);
    expect(await codeOf({ name: "😀😀" })).toEqual(["body.name:NAME_REQUIRED"]);
    expect(await codeOf({ name: "Amina ".repeat(15) })).toEqual(["body.name:TOO_LONG"]);
    expect(await codeOf({ communeId: 900 })).toEqual(["body.communeId:COMMUNE_MISMATCH"]);
    const mode = await order({ wilayaCode: 11, communeId: 900 }).expect(409); // home delivery disabled there
    expect(mode.body.error.code).toBe("MODE_UNAVAILABLE");
    await order({ deliveryMode: "DESK", address: "", wilayaCode: 11, communeId: 900 }).expect(201);
    await prisma.phoneBlacklist.create({ data: { phoneNormalized: "+213550000000" } });
    const blocked = await order({ phone: "0550 00 00 00" }).expect(422);
    expect(blocked.body.error.message).toContain("WhatsApp");
    expect(blocked.body.error.code).toBe("ORDER_REFUSED");
  });

  it("reads phone numbers typed with Arabic-Indic digits or « +213 (0) » (shared rule, D-092)", async () => {
    const res = await order({ phone: "٠٦٦١ ٢٣ ٤٥ ٦٧" }).expect(201);
    expect((await prisma.order.findUniqueOrThrow({ where: { number: res.body.number } })).phoneNormalized).toBe("+213661234567");
    await order({ phone: "+213 (0) 7 71 23 45 67", items: [{ variantId: fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id, qty: 2 }] }).expect(201);
  });

  it("never oversells: the last unit goes to one order only", async () => {
    const last = fx.khamrah.variants.find((v) => v.sku === "KH-10")!;
    const results = await Promise.all([
      order({ items: [{ variantId: last.id, qty: 1 }], phone: "0661000001" }),
      order({ items: [{ variantId: last.id, qty: 1 }], phone: "0661000002" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: last.id } })).reserved).toBe(1);
    await order({ items: [{ variantId: fx.aventus.variants[0]!.id, qty: 1 }] }).expect(409);
  });

  it("flags duplicates and caps orders per phone per hour", async () => {
    const kh = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
    await order().expect(201);
    await order({ items: [{ variantId: kh, qty: 2 }] }).expect(201); // same items, another quantity: a new order, flagged
    const dup = await prisma.order.findMany({ orderBy: { createdAt: "asc" } });
    expect(dup.map((o) => o.isFlaggedDuplicate)).toEqual([false, true]);
    await order({ items: [{ variantId: fx.asad.variants[0]!.id, qty: 1 }] }).expect(201);
    const capped = await order({ items: [{ variantId: kh, qty: 3 }] }).expect(429);
    expect(capped.body.error.code).toBe("TOO_MANY_ORDERS");
  });

  it("refuses an order posted from a foreign origin", async () => {
    await order().set("Origin", "https://evil.example").expect(403);
  });
});

describe("idempotent orders (error-handling audit E2, D-094)", () => {
  const KEY = "3f2b8c1e-9a4d-4e6b-8f00-1a2b3c4d5e6f";
  const reserved = async () => (await prisma.variant.findUniqueOrThrow({ where: { sku: "KH-100" } })).reserved;

  it("the same key sent again, even from another network after the 2-minute window, gives back the first order", async () => {
    const first = await order({ idempotencyKey: KEY }).set("X-Forwarded-For", "10.0.0.1").expect(201);
    await prisma.order.update({ where: { number: first.body.number }, data: { createdAt: new Date(Date.now() - 10 * 60_000) } });
    const again = await order({ idempotencyKey: KEY }).set("X-Forwarded-For", "10.9.9.9").expect(201);
    expect(again.body).toEqual(first.body);
    expect(await prisma.order.count()).toBe(1);
    expect(await reserved()).toBe(1);
  });

  it("two sends of one attempt at the same moment make one order", async () => {
    const [a, b] = await Promise.all([order({ idempotencyKey: KEY }), order({ idempotencyKey: KEY })]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.number).toBe(b.body.number);
    expect(await prisma.order.count()).toBe(1);
    expect(await reserved()).toBe(1);
  });

  it("a new key is a new order; a malformed key is refused", async () => {
    await order({ idempotencyKey: KEY }).expect(201);
    await order({ idempotencyKey: "9e0d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", phone: "0770 11 22 33" }).expect(201);
    expect(await prisma.order.count()).toBe(2);
    expect((await order({ idempotencyKey: "short" }).expect(400)).body.error.fields[0].path).toBe("body.idempotencyKey");
  });

  it("a key already used by a counter sale is refused, not answered with that sale", async () => {
    const vendeur = await loginAs(app, "VENDEUR");
    await vendeur.post("/api/v1/admin/pos/sales", { items: [{ variantId: fx.asad.variants[0]!.id, qty: 1 }], idempotencyKey: KEY }).expect(201);
    expect((await order({ idempotencyKey: KEY }).expect(409)).body.error.code).toBe("IDEMPOTENCY_CONFLICT");
  });
});

describe("tracking", () => {
  it("gives each line the product's first photo, or null, and no catalogue internals", async () => {
    const { body } = await order().expect(201);
    const track = () => request(app).post("/api/v1/store/orders/track").send({ number: body.number, phone: "0661234567" }).expect(200);
    const line = { productNameSnapshot: "Lattafa Khamrah", variantLabelSnapshot: "EDP 100 ml", unitPriceDa: 6900, qty: 1, lineTotalDa: 6900, decant: false };
    await prisma.productImage.deleteMany({ where: { productId: fx.khamrah.id } });
    expect((await track()).body.items).toEqual([{ ...line, image: null }]);
    await prisma.productImage.createMany({
      data: [["second", 1], ["first", 0]].map(([n, sort]) => ({ productId: fx.khamrah.id, url: `https://img.test/${n}.jpg`, width: 800, height: 1000, sort: Number(sort) })),
    });
    expect((await track()).body.items).toEqual([{ ...line, image: "https://img.test/first.jpg" }]);
  });

  it("reads the order number as typed: lower case, spaces, no AP, Arabic-Indic digits (shared rule, D-092)", async () => {
    const { body } = await order().expect(201);
    const digits = body.number.slice(3).replace("-", "");
    for (const typed of [body.number.toLowerCase().replace(/-/g, " "), body.number.slice(3), `AP${digits}`.replace(/\d/g, (d: string) => String.fromCharCode(0x660 + Number(d)))]) {
      await request(app).post("/api/v1/store/orders/track").send({ number: typed, phone: "٠٦٦١٢٣٤٥٦٧" }).expect(200);
    }
    const bad = await request(app).post("/api/v1/store/orders/track").send({ number: "AP-12", phone: "0661234567" }).expect(400);
    expect(bad.body.error.details[0]).toMatchObject({ path: "body.number", code: "ORDER_NUMBER_FORMAT" });
  });

  it("needs the number and the matching phone; never echoes the phone", async () => {
    const { body } = await order().expect(201);
    const track = (number: string, phone: string) => request(app).post("/api/v1/store/orders/track").send({ number, phone });
    const ok = await track(body.number, "+213 661 23 45 67").expect(200);
    expect(ok.headers["cache-control"]).toBe("no-store");
    expect(ok.body).toMatchObject({ number: body.number, status: "NOUVELLE", totalDa: 7300 });
    expect(JSON.stringify(ok.body)).not.toContain("661");
    // Name and address stay off the public view: the PDF takes them from the tab that placed the order.
    expect(ok.body).not.toHaveProperty("customerName");
    expect(ok.body).not.toHaveProperty("address");
    await track(body.number, "0770000000").expect(404);
    await track("AP-2026-999999", "0661234567").expect(404);
    // Security audit S7: the lookup is keyed on number AND phone, so a wrong phone loads nothing (same work, same timing as a wrong number).
    const loaded = vi.spyOn(prisma.order, "findFirst");
    await track(body.number, "0770000000").expect(404);
    expect(loaded).toHaveBeenCalledWith(expect.objectContaining({ where: { number: body.number, phoneNormalized: "+213770000000" } }));
    await expect(loaded.mock.results[0]?.value).resolves.toBeNull();
    loaded.mockRestore();
    // The phone never travels in a URL (access logs): the old GET form is gone.
    await get(`/orders/track?number=${body.number}&phone=0661234567`).expect(404);
  });
});

describe("server audit 2026-12", () => {
  it("B12: an order placed just after midnight on 1 January in Algiers takes the new year, whatever the host's zone", async () => {
    const tz = process.env.TZ;
    process.env.TZ = "UTC";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T23:30:00Z")); // 00:30 on 1 January in Algiers
    try {
      expect(await prisma.$transaction((tx) => nextNumber(tx, "AP"))).toBe("AP-2027-000001");
    } finally {
      vi.useRealTimers();
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });

  it("B13: a discount under 1 % is a promotion on the card, as in the filter", () => {
    const v = { id: "v", concentration: null, size: 100, sizeUnit: "ML" as const, priceDa: 999, compareAtDa: 1000, available: 1, decant: false };
    const p = { id: "p", slug: "p", nameFr: "P", nameAr: null, gender: "MIXTE", category: { slug: "c", nameFr: "C", nameAr: "C" }, brand: { slug: "b", name: "B" }, inspiredByName: null, isNew: false, isBestSeller: false, isFeatured: false, createdAt: "2026-12-01T00:00:00.000Z", images: [], variants: [v], attrs: {}, notes: [], search: "p" } as unknown as IndexedProduct;
    expect(toCard(p).hasPromo).toBe(true);
  });
});

describe("open orders per connection (security audit S2)", () => {
  it("holds at most 5 unconfirmed web orders per visitor IP; a confirmed or cancelled one frees a slot", async () => {
    const asad = fx.asad.variants[0]!.id;
    await prisma.variant.update({ where: { id: asad }, data: { stock: 20 } });
    const place = (i: number) => order({ items: [{ variantId: asad, qty: 1 }], phone: `06612300${String(i).padStart(2, "0")}` });
    for (let i = 0; i < 5; i++) await place(i).expect(201);
    const sixth = await place(5).expect(429);
    expect(sixth.body.error.code).toBe("TOO_MANY_REQUESTS");
    expect(sixth.headers["retry-after"]).toBeDefined();
    // Staff confirm one: it no longer counts.
    const first = await prisma.order.findFirstOrThrow({ where: { phoneNormalized: "+213661230000" } });
    await prisma.order.update({ where: { id: first.id }, data: { status: "CONFIRMEE" } });
    await place(6).expect(201);
    await place(7).expect(429);
  });
});
