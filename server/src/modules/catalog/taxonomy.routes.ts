import { Router } from "express";
import type { Prisma, RedirectEntity } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { coded, fieldError, notFound } from "../../lib/errors.js";
import { paged, skipTake } from "../../lib/pagination.js";
import { prisma } from "../../lib/prisma.js";
import { slugify } from "../../lib/slug.js";
import { storeImage, deleteImage } from "../../lib/cloudinary.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { imageUpload, type CheckedImage } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import {
  attributePatchSchema,
  attributeSchema,
  attributeValuePatchSchema,
  attributeValueSchema,
  brandPatchSchema,
  categoryPatchSchema,
  brandCreateSchema,
  categoryCreateSchema,
  idParam,
  noteCreateSchema,
  noteSchema,
  taxonomyListQuery,
  type TaxonomyListQuery,
} from "./catalog.schema.js";
import { consumePending } from "./pending-images.js";
import { claimSlug, uniqueSlug } from "./slugs.js";

const read = requirePermission("catalog:read");
const write = requirePermission("catalog:write");

async function recordRedirect(tx: Prisma.TransactionClient, entity: RedirectEntity, oldSlug: string, newSlug: string | undefined, targetId: string) {
  if (!newSlug || newSlug === oldSlug) return;
  await tx.slugRedirect.upsert({
    where: { entity_oldSlug: { entity, oldSlug } },
    create: { entity, oldSlug, targetId },
    update: { targetId },
  });
}

// ─────────── Categories ───────────
export const categoriesRouter = Router();

categoriesRouter.get("/", read, async (_req, res) => {
  res.json({
    items: await prisma.category.findMany({ orderBy: [{ sort: "asc" }, { nameFr: "asc" }], include: { _count: { select: { products: true } } } }),
  });
});

/** The create form may send an image uploaded before this first save (`imageId`, D-059). */
categoriesRouter.post("/", write, validate({ body: categoryCreateSchema }), async (req, res) => {
  const { imageId, ...body } = req.body as ReturnType<typeof categoryCreateSchema.parse>;
  const by = actor(req);
  const slug = body.slug ? await claimSlug("category", body.slug) : await uniqueSlug("category", slugify(body.nameFr));
  const row = await prisma.$transaction(async (tx) => {
    const [img] = await consumePending(tx, by.id, "CATEGORY", imageId ? [imageId] : []);
    const created = await tx.category.create({ data: { ...body, slug, imageUrl: img?.url, imagePublicId: img?.publicId } });
    await audit(tx, { userId: by.id, action: "category.create", entity: "Category", entityId: created.id, diff: img ? { image: true } : undefined, ip: req.ip });
    return created;
  });
  res.status(201).json(row);
});

categoriesRouter.patch("/:id", write, validate({ params: idParam, body: categoryPatchSchema }), async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.category.findUnique({ where: { id } });
  if (!before) throw notFound();
  const body = req.body as ReturnType<typeof categoryPatchSchema.parse>;
  const slug = body.slug && body.slug !== before.slug ? await claimSlug("category", body.slug, id) : undefined;
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.category.update({ where: { id }, data: { ...body, slug } });
    await recordRedirect(tx, "CATEGORY", before.slug, slug, id);
    await audit(tx, { userId: actor(req).id, action: "category.update", entity: "Category", entityId: id, diff: diffOf(before, { ...body, slug }), ip: req.ip });
    return saved;
  });
  res.json(row);
});

categoriesRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const count = await prisma.product.count({ where: { categoryId: id } });
  if (count > 0) throw coded(409, "IN_USE", `Catégorie utilisée par ${count} produit(s) : désactivez-la plutôt`, { count });
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.category.delete({ where: { id } });
    await audit(tx, { userId: actor(req).id, action: "category.delete", entity: "Category", entityId: id, diff: { slug: saved.slug }, ip: req.ip });
    return saved;
  });
  if (row.imageUrl) await deleteImage({ url: row.imageUrl, publicId: row.imagePublicId });
  res.status(204).end();
});

categoriesRouter.post("/:id/image", write, validate({ params: idParam }), imageUpload, async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.category.findUnique({ where: { id } });
  if (!before) throw notFound();
  const [file] = res.locals.images as CheckedImage[];
  if (!file) throw notFound();
  const img = await storeImage(file.buffer, "categories", file.ext, file);
  // Row and audit together; a failed write removes the picture just uploaded (audit E12).
  const row = await prisma
    .$transaction(async (tx) => {
      const saved = await tx.category.update({ where: { id }, data: { imageUrl: img.url, imagePublicId: img.publicId } });
      await audit(tx, { userId: actor(req).id, action: "category.image", entity: "Category", entityId: id, ip: req.ip });
      return saved;
    })
    .catch(async (err: unknown) => {
      await deleteImage(img);
      throw err;
    });
  if (before.imageUrl) await deleteImage({ url: before.imageUrl, publicId: before.imagePublicId });
  res.json(row);
});

// ─────────── Brands ───────────
export const brandsRouter = Router();

/** No `page`: every brand (product form dropdowns). With `page`: one page of the brands table. */
brandsRouter.get("/", read, validate({ query: taxonomyListQuery }), async (req, res) => {
  const q = req.query as unknown as TaxonomyListQuery;
  const where = q.q ? { name: { contains: q.q, mode: "insensitive" as const } } : undefined;
  const find = (range?: { skip: number; take: number }) =>
    prisma.brand.findMany({ where, orderBy: [{ sort: "asc" }, { name: "asc" }, { id: "asc" }], include: { _count: { select: { products: true } } }, ...range });
  if (!q.page) {
    res.json({ items: await find() });
    return;
  }
  const page = { page: q.page, pageSize: q.pageSize };
  const [items, total] = await Promise.all([find(skipTake(page)), prisma.brand.count({ where })]);
  res.json(paged(items, total, page));
});

/** The create form may send a logo uploaded before this first save (`imageId`, D-059). */
brandsRouter.post("/", write, validate({ body: brandCreateSchema }), async (req, res) => {
  const { imageId, ...body } = req.body as ReturnType<typeof brandCreateSchema.parse>;
  const by = actor(req);
  const slug = body.slug ? await claimSlug("brand", body.slug) : await uniqueSlug("brand", slugify(body.name));
  const row = await prisma.$transaction(async (tx) => {
    const [img] = await consumePending(tx, by.id, "BRAND", imageId ? [imageId] : []);
    const created = await tx.brand.create({ data: { ...body, slug, logoUrl: img?.url, logoPublicId: img?.publicId } });
    await audit(tx, { userId: by.id, action: "brand.create", entity: "Brand", entityId: created.id, diff: img ? { logo: true } : undefined, ip: req.ip });
    return created;
  });
  res.status(201).json(row);
});

brandsRouter.patch("/:id", write, validate({ params: idParam, body: brandPatchSchema }), async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.brand.findUnique({ where: { id } });
  if (!before) throw notFound();
  const body = req.body as ReturnType<typeof brandPatchSchema.parse>;
  const slug = body.slug && body.slug !== before.slug ? await claimSlug("brand", body.slug, id) : undefined;
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.brand.update({ where: { id }, data: { ...body, slug } });
    await recordRedirect(tx, "BRAND", before.slug, slug, id);
    await audit(tx, { userId: actor(req).id, action: "brand.update", entity: "Brand", entityId: id, diff: diffOf(before, { ...body, slug }), ip: req.ip });
    return saved;
  });
  res.json(row);
});

brandsRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const count = await prisma.product.count({ where: { brandId: id } });
  if (count > 0) throw coded(409, "IN_USE", `Marque utilisée par ${count} produit(s) : désactivez-la plutôt`, { count });
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.brand.delete({ where: { id } });
    await audit(tx, { userId: actor(req).id, action: "brand.delete", entity: "Brand", entityId: id, diff: { slug: saved.slug }, ip: req.ip });
    return saved;
  });
  if (row.logoUrl) await deleteImage({ url: row.logoUrl, publicId: row.logoPublicId });
  res.status(204).end();
});

brandsRouter.post("/:id/logo", write, validate({ params: idParam }), imageUpload, async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.brand.findUnique({ where: { id } });
  if (!before) throw notFound();
  const [file] = res.locals.images as CheckedImage[];
  if (!file) throw notFound();
  const img = await storeImage(file.buffer, "brands", file.ext, file);
  // Row and audit together; a failed write removes the picture just uploaded (audit E12).
  const row = await prisma
    .$transaction(async (tx) => {
      const saved = await tx.brand.update({ where: { id }, data: { logoUrl: img.url, logoPublicId: img.publicId } });
      await audit(tx, { userId: actor(req).id, action: "brand.logo", entity: "Brand", entityId: id, ip: req.ip });
      return saved;
    })
    .catch(async (err: unknown) => {
      await deleteImage(img);
      throw err;
    });
  if (before.logoUrl) await deleteImage({ url: before.logoUrl, publicId: before.logoPublicId });
  res.json(row);
});

// ─────────── Attributes (+ values) ───────────
export const attributesRouter = Router();

attributesRouter.get("/", read, async (_req, res) => {
  const [items, used] = await Promise.all([
    prisma.attribute.findMany({
      orderBy: { sort: "asc" },
      include: { values: { orderBy: { sort: "asc" }, include: { _count: { select: { products: true } } } } },
    }),
    // Distinct products per attribute: a product with two values of a multiple-choice attribute counts once.
    prisma.$queryRaw<{ attributeId: string; n: bigint }[]>`
      SELECT av."attributeId", COUNT(DISTINCT pav."productId") AS n
      FROM product_attribute_values pav JOIN attribute_values av ON av.id = pav."attributeValueId"
      GROUP BY av."attributeId"`,
  ]);
  const products = new Map(used.map((u) => [u.attributeId, Number(u.n)]));
  res.json({ items: items.map((a) => ({ ...a, productCount: products.get(a.id) ?? 0 })) });
});

attributesRouter.post("/", write, validate({ body: attributeSchema }), async (req, res) => {
  const body = req.body as ReturnType<typeof attributeSchema.parse>;
  const slug = body.slug ? await claimSlug("attribute", body.slug) : await uniqueSlug("attribute", slugify(body.nameFr));
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.attribute.create({ data: { ...body, slug } });
    await audit(tx, { userId: actor(req).id, action: "attribute.create", entity: "Attribute", entityId: saved.id, ip: req.ip });
    return saved;
  });
  res.status(201).json(row);
});

attributesRouter.patch("/:id", write, validate({ params: idParam, body: attributePatchSchema }), async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.attribute.findUnique({ where: { id } });
  if (!before) throw notFound();
  const body = req.body as ReturnType<typeof attributePatchSchema.parse>;
  const slug = body.slug && body.slug !== before.slug ? await claimSlug("attribute", body.slug, id) : undefined;
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.attribute.update({ where: { id }, data: { ...body, slug } });
    await audit(tx, { userId: actor(req).id, action: "attribute.update", entity: "Attribute", entityId: id, diff: diffOf(before, { ...body, slug }), ip: req.ip });
    return saved;
  });
  res.json(row);
});

attributesRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const used = await prisma.productAttributeValue.count({ where: { attributeValue: { attributeId: id } } });
  if (used > 0) throw coded(409, "IN_USE", `Attribut utilisé par ${used} produit(s)`, { count: used });
  await prisma.$transaction(async (tx) => {
    await tx.attribute.delete({ where: { id } });
    await audit(tx, { userId: actor(req).id, action: "attribute.delete", entity: "Attribute", entityId: id, ip: req.ip });
  });
  res.status(204).end();
});

attributesRouter.post("/:id/values", write, validate({ params: idParam, body: attributeValueSchema }), async (req, res) => {
  const attributeId = String(req.params.id);
  const body = req.body as ReturnType<typeof attributeValueSchema.parse>;
  const slug = body.slug ?? slugify(body.labelFr);
  if (await prisma.attributeValue.findUnique({ where: { attributeId_slug: { attributeId, slug } } })) throw fieldError(409, "VALUE_TAKEN", "body.labelFr", "Cette valeur existe déjà");
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.attributeValue.create({ data: { ...body, slug, attributeId } });
    await audit(tx, { userId: actor(req).id, action: "attribute_value.create", entity: "AttributeValue", entityId: saved.id, ip: req.ip });
    return saved;
  });
  res.status(201).json(row);
});

attributesRouter.patch("/values/:id", write, validate({ params: idParam, body: attributeValuePatchSchema }), async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.attributeValue.findUnique({ where: { id } });
  if (!before) throw notFound();
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.attributeValue.update({ where: { id }, data: req.body as object });
    await audit(tx, { userId: actor(req).id, action: "attribute_value.update", entity: "AttributeValue", entityId: id, diff: diffOf(before, req.body as object), ip: req.ip });
    return saved;
  });
  res.json(row);
});

attributesRouter.delete("/values/:id", write, validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const used = await prisma.productAttributeValue.count({ where: { attributeValueId: id } });
  if (used > 0) throw coded(409, "IN_USE", `Valeur utilisée par ${used} produit(s)`, { count: used });
  await prisma.$transaction(async (tx) => {
    await tx.attributeValue.delete({ where: { id } });
    await audit(tx, { userId: actor(req).id, action: "attribute_value.delete", entity: "AttributeValue", entityId: id, ip: req.ip });
  });
  res.status(204).end();
});

// ─────────── Notes library ───────────
export const notesRouter = Router();

/** No `page`: every note (product form pyramid). With `page`: one page of the notes table. */
notesRouter.get("/", read, validate({ query: taxonomyListQuery }), async (req, res) => {
  const q = req.query as unknown as TaxonomyListQuery;
  const where = q.q ? { OR: [{ nameFr: { contains: q.q, mode: "insensitive" as const } }, { nameAr: { contains: q.q } }] } : undefined;
  const find = (range?: { skip: number; take: number }) =>
    prisma.note.findMany({ where, orderBy: [{ nameFr: "asc" }, { id: "asc" }], include: { _count: { select: { products: true } } }, ...range });
  if (!q.page) {
    res.json({ items: await find() });
    return;
  }
  const page = { page: q.page, pageSize: q.pageSize };
  const [items, total] = await Promise.all([find(skipTake(page)), prisma.note.count({ where })]);
  res.json(paged(items, total, page));
});

/** The create form may send a picture uploaded before this first save (`imageId`, D-059). */
notesRouter.post("/", write, validate({ body: noteCreateSchema }), async (req, res) => {
  const { imageId, ...body } = req.body as ReturnType<typeof noteCreateSchema.parse>;
  const by = actor(req);
  const slug = body.slug ? await claimSlug("note", body.slug) : await uniqueSlug("note", slugify(body.nameFr));
  const row = await prisma.$transaction(async (tx) => {
    const [img] = await consumePending(tx, by.id, "NOTE", imageId ? [imageId] : []);
    const created = await tx.note.create({ data: { ...body, slug, imageUrl: img?.url, imagePublicId: img?.publicId } });
    await audit(tx, { userId: by.id, action: "note.create", entity: "Note", entityId: created.id, diff: img ? { image: true } : undefined, ip: req.ip });
    return created;
  });
  res.status(201).json(row);
});

notesRouter.patch("/:id", write, validate({ params: idParam, body: noteSchema.partial() }), async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.note.findUnique({ where: { id } });
  if (!before) throw notFound();
  const body = req.body as Partial<ReturnType<typeof noteSchema.parse>>;
  const slug = body.slug && body.slug !== before.slug ? await claimSlug("note", body.slug, id) : undefined;
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.note.update({ where: { id }, data: { ...body, slug } });
    await audit(tx, { userId: actor(req).id, action: "note.update", entity: "Note", entityId: id, diff: diffOf(before, { ...body, slug }), ip: req.ip });
    return saved;
  });
  res.json(row);
});

notesRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const used = await prisma.productNote.count({ where: { noteId: id } });
  if (used > 0) throw coded(409, "IN_USE", `Note utilisée par ${used} produit(s)`, { count: used });
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.note.delete({ where: { id } });
    await audit(tx, { userId: actor(req).id, action: "note.delete", entity: "Note", entityId: id, ip: req.ip });
    return saved;
  });
  if (row.imageUrl) await deleteImage({ url: row.imageUrl, publicId: row.imagePublicId });
  res.status(204).end();
});

/** A picture for the note, uploaded by hand only (D-056, D-014). Shown in the admin; the shop does not read it. */
notesRouter.post("/:id/image", write, validate({ params: idParam }), imageUpload, async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.note.findUnique({ where: { id } });
  if (!before) throw notFound();
  const [file] = res.locals.images as CheckedImage[];
  if (!file) throw notFound();
  const img = await storeImage(file.buffer, "notes", file.ext, file);
  // Row and audit together; a failed write removes the picture just uploaded (audit E12).
  const row = await prisma
    .$transaction(async (tx) => {
      const saved = await tx.note.update({ where: { id }, data: { imageUrl: img.url, imagePublicId: img.publicId } });
      await audit(tx, { userId: actor(req).id, action: "note.image", entity: "Note", entityId: id, diff: { slug: saved.slug }, ip: req.ip });
      return saved;
    })
    .catch(async (err: unknown) => {
      await deleteImage(img);
      throw err;
    });
  if (before.imageUrl) await deleteImage({ url: before.imageUrl, publicId: before.imagePublicId });
  res.json(row);
});

notesRouter.delete("/:id/image", write, validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const before = await prisma.note.findUnique({ where: { id } });
  if (!before) throw notFound();
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.note.update({ where: { id }, data: { imageUrl: null, imagePublicId: null } });
    await audit(tx, { userId: actor(req).id, action: "note.image_delete", entity: "Note", entityId: id, diff: { slug: saved.slug }, ip: req.ip });
    return saved;
  });
  if (before.imageUrl) await deleteImage({ url: before.imageUrl, publicId: before.imagePublicId });
  res.json(row);
});
