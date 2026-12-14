import { Router } from "express";
import type { z } from "zod";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest, coded, notFound } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { deleteImage, storeImage } from "../../lib/cloudinary.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { imageUpload, type CheckedImage } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import { bulkSchema, idParam, imageAltSchema, imageOrderSchema, MAX_PRODUCT_IMAGES, productCreateSchema, productListQuery, productSchema } from "./catalog.schema.js";
import * as products from "./products.service.js";

const read = requirePermission("catalog:read");
const write = requirePermission("catalog:write");

export const productsRouter = Router();

productsRouter.get("/", read, validate({ query: productListQuery }), async (req, res) => {
  res.json(await products.list(req.query as never));
});

productsRouter.post("/bulk", write, validate({ body: bulkSchema }), async (req, res) => {
  res.json({ updated: await products.bulk(actor(req), req.body, req.ip) });
});

productsRouter.get("/:id", read, validate({ params: idParam }), async (req, res) => {
  res.json(await products.get(String(req.params.id)));
});

productsRouter.post("/", write, validate({ body: productCreateSchema }), async (req, res) => {
  res.status(201).json(await products.create(actor(req), req.body, req.ip));
});

productsRouter.put("/:id", write, validate({ params: idParam, body: productSchema }), async (req, res) => {
  res.json(await products.update(actor(req), String(req.params.id), req.body, req.ip));
});

productsRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  await products.remove(actor(req), String(req.params.id), req.ip);
  res.status(204).end();
});

// ─────────── Images ───────────

productsRouter.post("/:id/images", write, validate({ params: idParam }), imageUpload, async (req, res) => {
  const productId = String(req.params.id);
  const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null }, select: { slug: true, nameFr: true, nameAr: true, brand: { select: { name: true } }, _count: { select: { images: true } } } });
  if (!product) throw notFound("Produit introuvable");
  const files = res.locals.images as CheckedImage[];
  if (product._count.images + files.length > MAX_PRODUCT_IMAGES) throw coded(400, "IMAGE_LIMIT", `${MAX_PRODUCT_IMAGES} images maximum par produit`, { max: MAX_PRODUCT_IMAGES });
  const stored: Awaited<ReturnType<typeof storeImage>>[] = [];
  // All or nothing (audit E12): a failed upload or write removes the pictures this request already stored.
  try {
    // Named after the product (SEO P4): « lattafa-khamrah_x7k2qa ».
    for (const f of files) stored.push(await storeImage(f.buffer, `products/${productId}`, f.ext, f, product.slug));
    await prisma.$transaction(async (tx) => {
      await tx.productImage.createMany({
        // A first alt the owner can edit: « Lattafa Khamrah », and in Arabic when the product has an Arabic name (SEO P4).
        data: stored.map((img, i) => ({
          productId, ...img, sort: product._count.images + i,
          altFr: `${product.brand.name} ${product.nameFr}`, altAr: product.nameAr ? `${product.brand.name} ${product.nameAr}` : null,
        })),
      });
      await audit(tx, { userId: actor(req).id, action: "product.images.add", entity: "Product", entityId: productId, diff: { count: stored.length }, ip: req.ip });
    });
  } catch (err) {
    await Promise.all(stored.map((img) => deleteImage(img)));
    throw err;
  }
  res.status(201).json({ items: await prisma.productImage.findMany({ where: { productId }, orderBy: { sort: "asc" } }) });
});

productsRouter.put("/:id/images/order", write, validate({ params: idParam, body: imageOrderSchema }), async (req, res) => {
  const productId = String(req.params.id);
  const { ids } = req.body as { ids: string[] };
  const own = await prisma.productImage.findMany({ where: { productId }, select: { id: true } });
  if (own.length !== ids.length || !own.every((i) => ids.includes(i.id))) throw badRequest("Liste d’images incomplète");
  await prisma.$transaction(async (tx) => {
    for (const [sort, id] of ids.entries()) await tx.productImage.update({ where: { id }, data: { sort } });
    await audit(tx, { userId: actor(req).id, action: "product.images.order", entity: "Product", entityId: productId, diff: { count: ids.length }, ip: req.ip });
  });
  res.json({ items: await prisma.productImage.findMany({ where: { productId }, orderBy: { sort: "asc" } }) });
});

export const productImagesRouter = Router();

productImagesRouter.patch("/:id", write, validate({ params: idParam, body: imageAltSchema }), async (req, res) => {
  const id = String(req.params.id);
  const body = req.body as z.infer<typeof imageAltSchema>;
  const before = await prisma.productImage.findUnique({ where: { id }, select: { productId: true, altFr: true, altAr: true } });
  if (!before) throw notFound();
  res.json(
    await prisma.$transaction(async (tx) => {
      const img = await tx.productImage.update({ where: { id }, data: body });
      await audit(tx, { userId: actor(req).id, action: "product.images.alt", entity: "Product", entityId: before.productId, diff: diffOf(before, body), ip: req.ip });
      return img;
    }),
  );
});

productImagesRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  const img = await prisma.productImage.findUnique({ where: { id: String(req.params.id) } });
  if (!img) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.productImage.delete({ where: { id: img.id } });
    await audit(tx, { userId: actor(req).id, action: "product.images.delete", entity: "Product", entityId: img.productId, ip: req.ip });
  });
  await deleteImage(img);
  res.status(204).end();
});
