import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { loginAs, type Session } from "../../test/admin-session.js";
import { sweepPendingImages } from "./pending-images.js";

const app = createApp();
let s: Session;
let categoryId: string;
let brandId: string;
let oud: string;
let ambre: string;
let familleOud: string;

// Minimal valid 1×1 PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

beforeEach(async () => {
  await resetDb();
  s = await loginAs(app, "ADMIN");
  categoryId = (await s.post("/api/v1/admin/catalog/categories", { nameFr: "Orientaux", nameAr: "شرقي" }).expect(201)).body.id;
  brandId = (await s.post("/api/v1/admin/catalog/brands", { name: "Lattafa", country: "EAU" }).expect(201)).body.id;
  oud = (await s.post("/api/v1/admin/catalog/notes", { nameFr: "Oud", nameAr: "عود" }).expect(201)).body.id;
  ambre = (await s.post("/api/v1/admin/catalog/notes", { nameFr: "Ambre", nameAr: "عنبر" }).expect(201)).body.id;
  const attr = (await s.post("/api/v1/admin/catalog/attributes", { nameFr: "Famille", nameAr: "العائلة", type: "MULTI" }).expect(201)).body.id;
  familleOud = (await s.post(`/api/v1/admin/catalog/attributes/${attr}/values`, { labelFr: "Oud & boisé", labelAr: "عودي" }).expect(201)).body.id;
});

const product = (over: Record<string, unknown> = {}) => ({
  nameFr: "Khamrah",
  nameAr: "خمرة",
  gender: "MIXTE",
  status: "ACTIVE",
  categoryId,
  brandId,
  descriptionFr: "Cannelle et datte.",
  variants: [
    { concentration: "EDP", size: 100, priceDa: 6900, stock: 8, barcodes: ["2000000000015"] },
    { concentration: "EDP", size: 10, priceDa: 1200, compareAtDa: null, stock: 0, barcodes: [] },
  ],
  notes: { TOP: [], HEART: [ambre], BASE: [oud] },
  attributeValueIds: [familleOud],
  ...over,
});

describe("categories & brands", () => {
  it("saves a brand's own SEO title and description and sends them back to the form (SEO audit G16)", async () => {
    const id = (await s.post("/api/v1/admin/catalog/brands", { name: "Afnan" }).expect(201)).body.id;
    const seo = { seoTitleFr: "Afnan, parfums des Émirats | Amir Parfume", seoDescFr: "Les parfums Afnan.", seoTitleAr: "عطور أفنان | امير للعطور", seoDescAr: "عطور أفنان." };
    await s.patch(`/api/v1/admin/catalog/brands/${id}`, seo).expect(200);
    const listed = (await s.get("/api/v1/admin/catalog/brands").expect(200)).body.items.find((b: { id: string }) => b.id === id);
    expect(listed).toMatchObject(seo);
  });
  it("generates slugs, de-duplicates them and records a redirect when a slug changes", async () => {
    const dup = await s.post("/api/v1/admin/catalog/categories", { nameFr: "Orientaux", nameAr: "شرقي" }).expect(201);
    expect(dup.body.slug).toBe("orientaux-2");
    await s.patch(`/api/v1/admin/catalog/categories/${categoryId}`, { slug: "ouds-orientaux" }).expect(200);
    expect(await prisma.slugRedirect.findFirst({ where: { entity: "CATEGORY", oldSlug: "orientaux" } })).toMatchObject({ targetId: categoryId });
  });

  it("refuses a typed slug another entry has, on the field (D-092)", async () => {
    const other = (await s.post("/api/v1/admin/catalog/categories", { nameFr: "Floraux", nameAr: "زهري" }).expect(201)).body.id;
    const res = await s.patch(`/api/v1/admin/catalog/categories/${other}`, { slug: "orientaux" }).expect(409);
    expect(res.body.error).toMatchObject({ code: "SLUG_TAKEN", details: [{ path: "body.slug", code: "SLUG_TAKEN" }] });
    await s.post("/api/v1/admin/catalog/brands", { name: "Autre", slug: "lattafa" }).expect(409);
  });

  it("keeps sort, visibility and filterable on a PATCH that leaves them out", async () => {
    const C = "/api/v1/admin/catalog";
    await s.patch(`${C}/categories/${categoryId}`, { sort: 5, isActive: false }).expect(200);
    expect((await s.patch(`${C}/categories/${categoryId}`, { nameFr: "Ouds" }).expect(200)).body).toMatchObject({ nameFr: "Ouds", sort: 5, isActive: false });
    await s.patch(`${C}/brands/${brandId}`, { sort: 7, isActive: false }).expect(200);
    expect((await s.patch(`${C}/brands/${brandId}`, { name: "Lattafa Perfumes" }).expect(200)).body).toMatchObject({ sort: 7, isActive: false });
    const attr = (await s.post(`${C}/attributes`, { nameFr: "Saison", nameAr: "الموسم", type: "SINGLE", isFilterable: false, sort: 3 }).expect(201)).body.id;
    expect((await s.patch(`${C}/attributes/${attr}`, { nameFr: "Saisons" }).expect(200)).body).toMatchObject({ isFilterable: false, sort: 3 });
    const value = (await s.post(`${C}/attributes/${attr}/values`, { labelFr: "Été", labelAr: "صيف", sort: 4 }).expect(201)).body.id;
    expect((await s.patch(`${C}/attributes/values/${value}`, { labelFr: "L’été" }).expect(200)).body).toMatchObject({ sort: 4 });
    // Still validated when sent.
    await s.patch(`${C}/categories/${categoryId}`, { sort: -1 }).expect(400);
    await s.patch(`${C}/brands/${brandId}`, { isActive: "oui" }).expect(400);
    // A category diff records only what changed.
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "category.update", entityId: categoryId }, orderBy: { createdAt: "desc" } });
    expect(JSON.stringify(log.diff)).not.toMatch(/sort|isActive/);
  });

  it("refuses to delete a category that still has products", async () => {
    await s.post("/api/v1/admin/catalog/products", product()).expect(201);
    await s.del(`/api/v1/admin/catalog/categories/${categoryId}`).expect(409);
  });

  it("validates bilingual names", async () => {
    await s.post("/api/v1/admin/catalog/brands", { name: "" }).expect(400);
    await s.post("/api/v1/admin/catalog/categories", { nameFr: "Niche" }).expect(400);
  });
});

describe("brands and notes lists (admin tables)", () => {
  const B = "/api/v1/admin/catalog/brands";
  const N = "/api/v1/admin/catalog/notes";

  it("pages brands, searches them, and keeps the full list without `page`", async () => {
    // Lattafa exists; add 4 more, sorted by name: Afnan, Armaf, Lattafa, Rasasi, Zimaya.
    for (const name of ["Rasasi", "Afnan", "Zimaya", "Armaf"]) await s.post(B, { name }).expect(201);
    const p2 = (await s.get(`${B}?page=2&pageSize=2`).expect(200)).body;
    expect(p2).toMatchObject({ page: 2, pageSize: 2, total: 5, pages: 3 });
    expect(p2.items.map((b: { name: string }) => b.name)).toEqual(["Lattafa", "Rasasi"]);
    expect(p2.items[0]._count).toEqual({ products: 0 });
    const last = (await s.get(`${B}?page=3&pageSize=2`).expect(200)).body;
    expect(last.items.map((b: { name: string }) => b.name)).toEqual(["Zimaya"]);

    const found = (await s.get(`${B}?page=1&q=ar`).expect(200)).body;
    expect(found.items.map((b: { name: string }) => b.name)).toEqual(["Armaf"]);
    expect(found).toMatchObject({ total: 1, pages: 1 });
    expect((await s.get(`${B}?page=1&q=zzz`).expect(200)).body).toMatchObject({ items: [], total: 0, pages: 1 });

    // The product form's dropdown: no `page`, every brand, old shape.
    const all = (await s.get(B).expect(200)).body;
    expect(Object.keys(all)).toEqual(["items"]);
    expect(all.items).toHaveLength(5);
  });

  it("pages notes, searches French and Arabic names, and keeps the full list without `page`", async () => {
    for (const [nameFr, nameAr] of [["Musc", "مسك"], ["Rose", "ورد"], ["Vanille", "فانيليا"]]) await s.post(N, { nameFr, nameAr }).expect(201);
    // Ambre, Musc, Oud, Rose, Vanille.
    const p2 = (await s.get(`${N}?page=2&pageSize=2`).expect(200)).body;
    expect(p2).toMatchObject({ page: 2, total: 5, pages: 3 });
    expect(p2.items.map((n: { nameFr: string }) => n.nameFr)).toEqual(["Oud", "Rose"]);
    expect((await s.get(`${N}?page=1&q=ROSE`).expect(200)).body.items.map((n: { nameFr: string }) => n.nameFr)).toEqual(["Rose"]);
    expect((await s.get(`${N}?page=1&q=${encodeURIComponent("عود")}`).expect(200)).body.items.map((n: { nameFr: string }) => n.nameFr)).toEqual(["Oud"]);

    const all = (await s.get(N).expect(200)).body;
    expect(Object.keys(all)).toEqual(["items"]);
    expect(all.items).toHaveLength(5);
    // `q` alone still filters the full list (unchanged behaviour).
    expect((await s.get(`${N}?q=van`).expect(200)).body.items).toHaveLength(1);
  });

  it("rejects page sizes over 100 and bad page numbers", async () => {
    await s.get(`${B}?page=1&pageSize=101`).expect(400);
    await s.get(`${N}?page=1&pageSize=101`).expect(400);
    await s.get(`${B}?page=0`).expect(400);
    await s.get(`${N}?page=abc`).expect(400);
  });
});

describe("products", () => {
  it("creates a product with variants, barcodes, notes pyramid and attributes", async () => {
    const res = await s.post("/api/v1/admin/catalog/products", product()).expect(201);
    expect(res.body).toMatchObject({ slug: "lattafa-khamrah", status: "ACTIVE" });
    expect(res.body.variants).toHaveLength(2);
    expect(res.body.variants[0]).toMatchObject({ size: 100, priceDa: 6900, stock: 8, sku: "LATTAFA-KHAMRAH-EDP-100" });
    expect(res.body.variants[0].barcodes.map((b: { code: string }) => b.code)).toEqual(["2000000000015"]);
    expect(res.body.notes.map((n: { layer: string; note: { nameFr: string } }) => `${n.layer}:${n.note.nameFr}`)).toEqual(["HEART:Ambre", "BASE:Oud"]);
    // Initial stock is recorded as a reception movement.
    expect(await prisma.stockMovement.findFirst()).toMatchObject({ delta: 8, reason: "RECEPTION" });
  });

  it("supports bakhoor: no concentration, size in grams", async () => {
    const res = await s
      .post("/api/v1/admin/catalog/products", product({ nameFr: "Bakhoor Dirham", variants: [{ concentration: null, size: 50, sizeUnit: "G", priceDa: 1500, barcodes: [] }] }))
      .expect(201);
    expect(res.body.variants[0]).toMatchObject({ concentration: null, sizeUnit: "G", sku: "LATTAFA-BAKHOOR-DIRHAM-X-50G" });
  });

  it("rejects a compare-at price lower than the price, and duplicate barcodes", async () => {
    await s.post("/api/v1/admin/catalog/products", product({ variants: [{ concentration: "EDP", size: 100, priceDa: 6900, compareAtDa: 5000 }] })).expect(400);
    await s
      .post("/api/v1/admin/catalog/products", product({ variants: [{ concentration: "EDP", size: 100, priceDa: 6900, barcodes: ["111111"] }, { concentration: "EDP", size: 50, priceDa: 4000, barcodes: ["111111"] }] }))
      .expect(400);
  });

  it("refuses a barcode already used by another product (409)", async () => {
    await s.post("/api/v1/admin/catalog/products", product()).expect(201);
    const res = await s.post("/api/v1/admin/catalog/products", product({ nameFr: "Autre" })).expect(409);
    expect(res.body.error.message).toContain("2000000000015");
  });

  it("allows only one value for a SINGLE attribute", async () => {
    const attr = (await s.post("/api/v1/admin/catalog/attributes", { nameFr: "Sillage", nameAr: "الفوحان", type: "SINGLE" }).expect(201)).body.id;
    const a = (await s.post(`/api/v1/admin/catalog/attributes/${attr}/values`, { labelFr: "Fort", labelAr: "قوي" })).body.id;
    const b = (await s.post(`/api/v1/admin/catalog/attributes/${attr}/values`, { labelFr: "Intime", labelAr: "قريب" })).body.id;
    const res = await s.post("/api/v1/admin/catalog/products", product({ attributeValueIds: [a, b] })).expect(400);
    // A stable code with the attribute's name, so the Arabic admin can say it in Arabic (i18n audit I8).
    expect(res.body.error).toMatchObject({ code: "ATTRIBUTE_SINGLE", details: [{ path: "", code: "ATTRIBUTE_SINGLE", params: { name: "Sillage" } }] });
  });

  it("updates: keeps variant ids, removes unsold variants, audits price changes and redirects the old slug", async () => {
    const created = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    const [big] = created.variants;
    const res = await s
      .put(`/api/v1/admin/catalog/products/${created.id}`, product({ slug: "khamrah-edp", variants: [{ ...big, priceDa: 7200, barcodes: ["2000000000015", "6291108735411"] }] }))
      .expect(200);
    expect(res.body.variants).toHaveLength(1);
    expect(res.body.variants[0]).toMatchObject({ id: big.id, priceDa: 7200, stock: 8 });
    expect(res.body.variants[0].barcodes).toHaveLength(2);
    expect(await prisma.slugRedirect.findFirst({ where: { oldSlug: "lattafa-khamrah" } })).toMatchObject({ entity: "PRODUCT", targetId: created.id });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "product.update" } });
    expect(JSON.stringify(log.diff)).toContain("[6900,7200]");
  });

  it("two tabs on one product: a save started from an older version is refused, the newer one stands (audit E3)", async () => {
    const created = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    const variants = created.variants.map((v: { barcodes: { code: string }[] }) => ({ ...v, barcodes: v.barcodes.map((b) => b.code) }));
    const tabA = { ...product({ variants }), expectedUpdatedAt: created.updatedAt };
    const tabB = { ...product({ variants, descriptionFr: "Texte de l’onglet B" }), expectedUpdatedAt: created.updatedAt };
    const saved = (await s.put(`/api/v1/admin/catalog/products/${created.id}`, { ...tabA, variants: [{ ...variants[0], priceDa: 7200 }, variants[1]] }).expect(200)).body;
    const stale = await s.put(`/api/v1/admin/catalog/products/${created.id}`, tabB).expect(409);
    expect(stale.body.error.code).toBe("PRODUCT_STALE");
    const now = await prisma.product.findUniqueOrThrow({ where: { id: created.id }, include: { variants: true } });
    expect(now.descriptionFr).toBe("Cannelle et datte.");
    expect(now.variants.find((v) => v.size.toString() === "100")?.priceDa).toBe(7200);
    // Reloaded: the version it now carries saves.
    await s.put(`/api/v1/admin/catalog/products/${created.id}`, { ...tabB, expectedUpdatedAt: saved.updatedAt }).expect(200);
  });

  it("does not let the product form change stock of an existing variant", async () => {
    const created = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    const [big] = created.variants;
    const res = await s.put(`/api/v1/admin/catalog/products/${created.id}`, product({ variants: [{ ...big, stock: 999, barcodes: big.barcodes.map((b: { code: string }) => b.code) }] })).expect(200);
    expect(res.body.variants[0].stock).toBe(8);
  });

  it("lists with search, filters by status and bulk-updates", async () => {
    const a = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    await s.post("/api/v1/admin/catalog/products", product({ nameFr: "Yara", status: "DRAFT", variants: [{ concentration: "EDP", size: 100, priceDa: 4500 }] })).expect(201);
    expect((await s.get("/api/v1/admin/catalog/products?q=khamrah").expect(200)).body.total).toBe(1);
    expect((await s.get("/api/v1/admin/catalog/products?q=2000000000015").expect(200)).body.items[0].id).toBe(a.id);
    expect((await s.get("/api/v1/admin/catalog/products?status=DRAFT").expect(200)).body.total).toBe(1);
    await s.post("/api/v1/admin/catalog/products/bulk", { ids: [a.id], action: "flagFeatured" }).expect(200);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: a.id } })).isFeatured).toBe(true);
  });

  it("soft-deletes: hidden from the admin list, kept in the database", async () => {
    const a = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    await s.del(`/api/v1/admin/catalog/products/${a.id}`).expect(204);
    expect((await s.get("/api/v1/admin/catalog/products").expect(200)).body.total).toBe(0);
    await s.get(`/api/v1/admin/catalog/products/${a.id}`).expect(404);
    expect(await prisma.product.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "ARCHIVED" });
  });
});

describe("« Inspiré de » only where the category allows it (D-061)", () => {
  const P = "/api/v1/admin/catalog/products";
  const C = "/api/v1/admin/catalog/categories";
  const NOT_ALLOWED = /n’est disponible que pour les catégories qui l’autorisent/;
  let inspires: string;
  let original: string;
  beforeEach(async () => {
    inspires = (await s.post(C, { nameFr: "Inspirés", nameAr: "مستوحاة", allowsInspiredBy: true }).expect(201)).body.id;
    original = (await s.post(P, product({ nameFr: "Sauvage", variants: [{ concentration: "EDP", size: 100, priceDa: 20000, barcodes: [] }] })).expect(201)).body.id;
  });
  const dupe = (over: Record<string, unknown> = {}) =>
    product({ nameFr: "Asad", categoryId: inspires, inspiredByName: "Sauvage — Dior", inspiredByProductId: original, variants: [{ concentration: "EDP", size: 100, priceDa: 4800, barcodes: [] }], ...over });

  it("is accepted for an allowed category and returned with the category flag", async () => {
    const res = await s.post(P, dupe()).expect(201);
    expect(res.body).toMatchObject({ inspiredByName: "Sauvage — Dior", inspiredBy: { id: original } });
    const list = (await s.get(C).expect(200)).body.items as { id: string; allowsInspiredBy: boolean }[];
    expect(list.find((c) => c.id === inspires)?.allowsInspiredBy).toBe(true);
    expect(list.find((c) => c.id === categoryId)?.allowsInspiredBy).toBe(false);
  });

  it("is refused for Designer, Niche and Bakhoor, by name or by linked product", async () => {
    for (const nameFr of ["Designer", "Niche", "Bakhoor"]) {
      const cat = (await s.post(C, { nameFr, nameAr: nameFr }).expect(201)).body.id;
      const byName = await s.post(P, dupe({ categoryId: cat, inspiredByProductId: null })).expect(400);
      expect(byName.body.error.message).toMatch(NOT_ALLOWED);
      expect(byName.body.error.code).toBe("INSPIRED_BY_NOT_ALLOWED");
      await s.post(P, dupe({ categoryId: cat, inspiredByName: null })).expect(400);
    }
    expect(await prisma.product.count({ where: { nameFr: "Asad" } })).toBe(0);
  });

  it("checks the final category on update, including stored text the body leaves out, and lets the value be cleared", async () => {
    const id = (await s.post(P, dupe()).expect(201)).body.id;
    // Category moved to one that does not allow it, value kept: refused.
    await s.put(`${P}/${id}`, dupe({ categoryId })).expect(400);
    // Body without `inspiredByName` keeps the stored text, so it is still refused.
    const rest: Record<string, unknown> = dupe({ categoryId, inspiredByProductId: null });
    delete rest.inspiredByName;
    expect((await s.put(`${P}/${id}`, rest).expect(400)).body.error.message).toMatch(NOT_ALLOWED);
    expect(await prisma.product.findUniqueOrThrow({ where: { id } })).toMatchObject({ categoryId: inspires, inspiredByName: "Sauvage — Dior" });
    // Cleared in the same save: accepted.
    const res = await s.put(`${P}/${id}`, dupe({ categoryId, inspiredByName: "", inspiredByProductId: null })).expect(200);
    expect(res.body).toMatchObject({ category: { id: categoryId }, inspiredByName: null, inspiredByProductId: null });
  });

  it("is toggled per category by the admin; a PATCH without the flag keeps it", async () => {
    expect((await s.patch(`${C}/${categoryId}`, { allowsInspiredBy: true }).expect(200)).body.allowsInspiredBy).toBe(true);
    await s.post(P, dupe({ categoryId })).expect(201);
    expect((await s.patch(`${C}/${categoryId}`, { nameFr: "Orientaux & ouds" }).expect(200)).body.allowsInspiredBy).toBe(true);
    expect((await s.patch(`${C}/${categoryId}`, { allowsInspiredBy: false }).expect(200)).body.allowsInspiredBy).toBe(false);
    await s.patch(`${C}/${categoryId}`, { allowsInspiredBy: "oui" }).expect(400);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "category.update", entityId: categoryId }, orderBy: { createdAt: "desc" } });
    expect(JSON.stringify(log.diff)).toContain("allowsInspiredBy");
  });
});

describe("images", () => {
  it("uploads real images, reorders them and refuses fake ones", async () => {
    const p = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    const up = await s.agent
      .post(`/api/v1/admin/catalog/products/${p.id}/images`)
      .set("X-CSRF-Token", s.csrf)
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" })
      .attach("images", PNG, { filename: "b.png", contentType: "image/png" })
      .expect(201);
    expect(up.body.items).toHaveLength(2);
    expect(up.body.items[0]).toMatchObject({ width: 1, height: 1, sort: 0 });

    const ids = up.body.items.map((i: { id: string }) => i.id).reverse();
    const ordered = await s.put(`/api/v1/admin/catalog/products/${p.id}/images/order`, { ids }).expect(200);
    expect(ordered.body.items.map((i: { id: string }) => i.id)).toEqual(ids);
    // R1 (server audit): reordering and alt text are admin writes, so they are audited.
    expect(await prisma.auditLog.count({ where: { action: "product.images.order", entityId: p.id } })).toBe(1);
    const alt = await s.patch(`/api/v1/admin/catalog/images/${ids[0]}`, { altFr: "Flacon de face", altAr: null }).expect(200);
    expect(alt.body.altFr).toBe("Flacon de face");
    expect(await prisma.auditLog.findFirstOrThrow({ where: { action: "product.images.alt", entityId: p.id } })).toMatchObject({ diff: { altFr: [`Lattafa ${p.nameFr}`, "Flacon de face"] } });

    // A text file declared as PNG is caught by the magic-byte check.
    await s.agent
      .post(`/api/v1/admin/catalog/products/${p.id}/images`)
      .set("X-CSRF-Token", s.csrf)
      .attach("images", Buffer.from("<?php echo 1; ?>"), { filename: "x.png", contentType: "image/png" })
      .expect(400);

    await s.del(`/api/v1/admin/catalog/images/${ids[0]}`).expect(204);
    expect(await prisma.productImage.count()).toBe(1);
  });
});

describe("notes and attributes for the admin tables (D-056)", () => {
  it("uploads, replaces and removes a note image; the shop gets its URL only", async () => {
    const up = (n: string) =>
      s.agent.post(`/api/v1/admin/catalog/notes/${oud}/image`).set("X-CSRF-Token", s.csrf).attach("images", PNG, { filename: n, contentType: "image/png" });
    const first = (await up("oud.png").expect(200)).body;
    expect(first.imageUrl).toMatch(/^\/uploads\/notes\/.+\.png$/);
    const second = (await up("oud-2.png").expect(200)).body;
    expect(second.imageUrl).not.toBe(first.imageUrl);
    expect(await prisma.auditLog.count({ where: { action: "note.image", entityId: oud } })).toBe(2);

    // A fake image and an unknown note are refused.
    await s.agent.post(`/api/v1/admin/catalog/notes/${oud}/image`).set("X-CSRF-Token", s.csrf)
      .attach("images", Buffer.from("<svg onload=alert(1)>"), { filename: "x.png", contentType: "image/png" }).expect(400);
    await s.agent.post("/api/v1/admin/catalog/notes/none/image").set("X-CSRF-Token", s.csrf)
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" }).expect(404);

    const listed = (await s.get("/api/v1/admin/catalog/notes").expect(200)).body.items;
    expect(listed.find((n: { id: string }) => n.id === oud)).toMatchObject({ imageUrl: second.imageUrl });

    const p = (await s.post("/api/v1/admin/catalog/products", product({ status: "ACTIVE" })).expect(201)).body;
    const shop = await s.agent.get(`/api/v1/store/products/${p.slug}`).expect(200);
    expect(shop.body.notes.BASE[0]).toMatchObject({ slug: "oud", imageUrl: second.imageUrl });
    expect(JSON.stringify(shop.body)).not.toContain("imagePublicId");

    const removed = (await s.del(`/api/v1/admin/catalog/notes/${oud}/image`).expect(200)).body;
    expect(removed).toMatchObject({ imageUrl: null, imagePublicId: null });
  });

  it("counts each product once per attribute", async () => {
    const attrId = (await prisma.attributeValue.findUniqueOrThrow({ where: { id: familleOud } })).attributeId;
    const second = (await s.post(`/api/v1/admin/catalog/attributes/${attrId}/values`, { labelFr: "Ambré", labelAr: "عنبري" }).expect(201)).body.id;
    await s.post("/api/v1/admin/catalog/products", product({ attributeValueIds: [familleOud, second] })).expect(201);
    await s.post("/api/v1/admin/catalog/products", product({ nameFr: "Autre", variants: [{ concentration: "EDP", size: 50, priceDa: 4000, stock: 1, barcodes: [] }], attributeValueIds: [second] })).expect(201);
    const items = (await s.get("/api/v1/admin/catalog/attributes").expect(200)).body.items;
    expect(items.find((a: { id: string }) => a.id === attrId)).toMatchObject({ productCount: 2 });
    await s.del(`/api/v1/admin/catalog/attributes/${attrId}`).expect(409);
  });
});

describe("images added before the first save (D-059)", () => {
  const U = "/api/v1/admin/catalog/uploads";
  const stage = (who: Session, kind: string, ...names: string[]) => {
    let req = who.agent.post(`${U}?kind=${kind}`).set("X-CSRF-Token", who.csrf);
    for (const n of names) req = req.attach("images", PNG, { filename: n, contentType: "image/png" });
    return req;
  };
  const ids = (res: { body: { items: { id: string }[] } }) => res.body.items.map((i) => i.id);
  // Each product in these tests is a new one: no shared barcode to collide on.
  const bare = (over: Record<string, unknown>) => product({ variants: [{ concentration: "EDP", size: 50, priceDa: 4000, stock: 0, barcodes: [] }], ...over });

  it("creates a product with its photos in the form's order, keeping alt text", async () => {
    const [a, b] = ids(await stage(s, "product", "a.png", "b.png").expect(201));
    expect(await prisma.pendingImage.count()).toBe(2);
    const p = (await s.post("/api/v1/admin/catalog/products", product({ images: [{ id: b, altFr: "Flacon de face", altAr: "القارورة" }, { id: a }] })).expect(201)).body;
    expect(p.images).toHaveLength(2);
    expect(p.images[0]).toMatchObject({ sort: 0, altFr: "Flacon de face", altAr: "القارورة", width: 1, height: 1 });
    expect(p.images[1]).toMatchObject({ sort: 1, altFr: "Khamrah", altAr: null });
    expect(p.images[0].url).toMatch(/^\/uploads\/products\/new\/.+\.png$/);
    // Attached means no longer pending: the same ids cannot be attached again.
    expect(await prisma.pendingImage.count()).toBe(0);
    await s.post("/api/v1/admin/catalog/products", bare({ nameFr: "Copie", images: [{ id: a }] })).expect(400);
    expect(await prisma.auditLog.findFirst({ where: { action: "product.create", entityId: p.id } })).toMatchObject({ diff: { images: 2 } });
  });

  it("creates a product without photos as before", async () => {
    const p = (await s.post("/api/v1/admin/catalog/products", product()).expect(201)).body;
    expect(p.images).toEqual([]);
  });

  it("refuses an image from another account, of another kind, already attached or unknown, and creates nothing", async () => {
    const other = await loginAs(app, "SUPER_ADMIN");
    const [foreign] = ids(await stage(other, "product", "x.png").expect(201));
    const [noteImg] = ids(await stage(s, "note", "n.png").expect(201));
    const existing = (await s.post("/api/v1/admin/catalog/products", bare({ nameFr: "Base" })).expect(201)).body;
    const attached = ids(await s.agent.post(`/api/v1/admin/catalog/products/${existing.id}/images`).set("X-CSRF-Token", s.csrf)
      .attach("images", PNG, { filename: "p.png", contentType: "image/png" }).expect(201));
    const before = await prisma.product.count();

    for (const id of [foreign, noteImg, attached[0], "nope"]) {
      const res = await s.post("/api/v1/admin/catalog/products", bare({ nameFr: "Refusé", images: [{ id }] })).expect(400);
      expect(res.body.error.message).toMatch(/déjà utilisée/);
    }
    // The same id twice in one request is refused as well.
    const [mine] = ids(await stage(s, "product", "m.png").expect(201));
    await s.post("/api/v1/admin/catalog/products", bare({ nameFr: "Double", images: [{ id: mine }, { id: mine }] })).expect(400);

    expect(await prisma.product.count()).toBe(before);
    // A refused create rolls back: the pending images are still there to retry with.
    expect(await prisma.pendingImage.count({ where: { id: { in: [foreign!, noteImg!, mine!] } } })).toBe(3);
    await s.post("/api/v1/admin/catalog/categories", { nameFr: "Gourmands", nameAr: "حلوة", imageId: noteImg }).expect(400);
  });

  it("creates a category, a brand and a note with their picture", async () => {
    const [c] = ids(await stage(s, "category", "c.png", "ignored.png").expect(201));
    expect(await prisma.pendingImage.count()).toBe(1);
    const cat = (await s.post("/api/v1/admin/catalog/categories", { nameFr: "Boisés", nameAr: "خشبي", imageId: c }).expect(201)).body;
    expect(cat.imageUrl).toMatch(/^\/uploads\/categories\/.+\.png$/);

    const [b] = ids(await stage(s, "brand", "b.png").expect(201));
    const brand = (await s.post("/api/v1/admin/catalog/brands", { name: "Afnan", imageId: b }).expect(201)).body;
    expect(brand.logoUrl).toMatch(/^\/uploads\/brands\/.+\.png$/);

    const [n] = ids(await stage(s, "note", "n.png").expect(201));
    const note = (await s.post("/api/v1/admin/catalog/notes", { nameFr: "Vanille", nameAr: "فانيليا", imageId: n }).expect(201)).body;
    expect(note.imageUrl).toMatch(/^\/uploads\/notes\/.+\.png$/);

    const plain = (await s.post("/api/v1/admin/catalog/notes", { nameFr: "Musc", nameAr: "مسك" }).expect(201)).body;
    expect(plain.imageUrl).toBeNull();
    expect(await prisma.pendingImage.count()).toBe(0);
  });

  it("validates the upload and lets only the uploader discard it", async () => {
    await stage(s, "logo", "a.png").expect(400);
    await s.agent.post(`${U}?kind=product`).set("X-CSRF-Token", s.csrf)
      .attach("images", Buffer.from("<?php echo 1; ?>"), { filename: "x.png", contentType: "image/png" }).expect(400);
    const [id] = ids(await stage(s, "product", "a.png").expect(201));
    const other = await loginAs(app, "SUPER_ADMIN");
    await other.del(`${U}/${id}`).expect(404);
    await s.del(`${U}/${id}`).expect(204);
    await s.del(`${U}/${id}`).expect(404);
    expect(await prisma.auditLog.count({ where: { action: { in: ["catalog.image.stage", "catalog.image.discard"] } } })).toBe(2);
  });

  it("sweeps images left pending for more than 24 hours", async () => {
    const [old, fresh] = ids(await stage(s, "product", "old.png", "fresh.png").expect(201));
    await prisma.pendingImage.update({ where: { id: old! }, data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    expect(await sweepPendingImages()).toBe(1);
    expect((await prisma.pendingImage.findMany()).map((r) => r.id)).toEqual([fresh]);
  });
});

describe("product form rules (D-092)", () => {
  it("refuses two sizes with the same concentration, size and unit, on the second one", async () => {
    const twice = product({ variants: [{ concentration: "EDP", size: 100, priceDa: 6900 }, { concentration: "EDP", size: 100, priceDa: 7000 }] });
    const res = await s.post("/api/v1/admin/catalog/products", twice).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: "body.variants.1.size", code: "DUPLICATE_SIZE", params: { line: 1 } }));
    await s.post("/api/v1/admin/catalog/products", product({ variants: [{ concentration: "EDP", size: 100, priceDa: 6900 }, { concentration: "EDT", size: 100, priceDa: 5000 }] })).expect(201);
  });

  it("gives every refusal a stable code with the field path", async () => {
    const res = await s.post("/api/v1/admin/catalog/products", product({ nameFr: "", variants: [{ concentration: "EDP", size: 100, priceDa: 6900, compareAtDa: 6000 }] })).expect(400);
    const codes = res.body.error.details.map((d: { path: string; code: string }) => `${d.path}:${d.code}`);
    expect(codes).toEqual(expect.arrayContaining(["body.nameFr:REQUIRED", "body.variants.0.compareAtDa:COMPARE_AT_LOW"]));
  });
});

describe("the « Stock bas » product filter (server audit B2)", () => {
  it("filters before paging, so pages and totals count only the low products", async () => {
    await s.post("/api/v1/admin/catalog/products", product()).expect(201); // 10 ml at 0: low
    await s.post("/api/v1/admin/catalog/products", product({ nameFr: "Asad", variants: [{ concentration: "EDP", size: 100, priceDa: 4800, stock: 10, barcodes: [] }] })).expect(201);
    await s.post("/api/v1/admin/catalog/products", product({ nameFr: "Oud Mood", variants: [{ concentration: "EDP", size: 100, priceDa: 5200, stock: 1, barcodes: [] }] })).expect(201);
    const page1 = (await s.get("/api/v1/admin/catalog/products?lowStock=true&sort=name&pageSize=1&page=1").expect(200)).body;
    expect(page1).toMatchObject({ total: 2, pages: 2 });
    expect(page1.items.map((p: { nameFr: string }) => p.nameFr)).toEqual(["Khamrah"]);
    const page2 = (await s.get("/api/v1/admin/catalog/products?lowStock=true&sort=name&pageSize=1&page=2").expect(200)).body;
    expect(page2.items.map((p: { nameFr: string }) => p.nameFr)).toEqual(["Oud Mood"]);
  });
});

describe("the « Sans arabe » product filter (i18n audit P3)", () => {
  it("lists only what an Arabic shopper would read in French, before paging, and says what is missing", async () => {
    const P = "/api/v1/admin/catalog/products";
    await s.post(P, product({ descriptionAr: "قرفة وتمر." })).expect(201); // complete
    await s.post(P, product({ nameFr: "Coffret Khamrah", nameAr: null, descriptionAr: "علبة.", variants: [{ concentration: "EDP", size: 100, priceDa: 9000, barcodes: [] }] })).expect(201);
    await s.post(P, product({ nameFr: "Asad", nameAr: null, variants: [{ concentration: "EDP", size: 100, priceDa: 4800, barcodes: [] }] })).expect(201); // French description only
    const res = (await s.get(`${P}?arabic=missing&sort=name&pageSize=1`).expect(200)).body;
    expect(res).toMatchObject({ total: 2, pages: 2 });
    expect(res.items.map((p: { nameFr: string; arabicGaps: string[] }) => [p.nameFr, p.arabicGaps])).toEqual([["Asad", ["description"]]]);
    const all = (await s.get(`${P}?sort=name`).expect(200)).body.items as { nameFr: string; arabicGaps: string[]; descriptionFr?: string }[];
    expect(all.map((p) => [p.nameFr, p.arabicGaps])).toEqual([["Asad", ["description"]], ["Coffret Khamrah", ["name"]], ["Khamrah", []]]);
    // The list stays light: the descriptions are read for the rule, not sent.
    expect(all[0]?.descriptionFr).toBeUndefined();
    await s.get(`${P}?arabic=other`).expect(400);
  });
});
