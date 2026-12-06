import { Router } from "express";
import { z } from "zod";
import type { Prisma, UploadKind } from "../../generated/prisma/client.js";
import { audit } from "../../lib/audit.js";
import { deleteImage, storeImage } from "../../lib/cloudinary.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { imageUpload, type CheckedImage } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import { idParam } from "./catalog.schema.js";

/**
 * Images added in a create form, before the entity exists (D-059).
 *
 * The form uploads each file here first (same multer → magic bytes → Cloudinary path as every
 * other upload) and gets back an id. The create request then sends those ids; the server
 * consumes them in the create transaction: each row must exist, be of the right kind and belong
 * to the caller, and is deleted as it is attached, so an id works once only. Images never attached
 * are discarded by the form when it is abandoned, or swept with their files after 24 hours.
 */

/** Pending images one account may hold at once (a product form full of photos, plus margin). */
const MAX_PENDING_PER_USER = 30;
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000;

const KINDS = { product: "PRODUCT", category: "CATEGORY", brand: "BRAND", note: "NOTE" } as const satisfies Record<string, UploadKind>;
const FOLDERS: Record<UploadKind, string> = { PRODUCT: "products/new", CATEGORY: "categories", BRAND: "brands", NOTE: "notes" };

export const stageQuery = z.object({ kind: z.enum(["product", "category", "brand", "note"]) });

const write = requirePermission("catalog:write");
const view = { id: true, kind: true, url: true, width: true, height: true } as const;

export const pendingImagesRouter = Router();

pendingImagesRouter.post("/", write, validate({ query: stageQuery }), imageUpload, async (req, res) => {
  const by = actor(req);
  const kind = KINDS[(req.query as z.infer<typeof stageQuery>).kind];
  const files = res.locals.images as CheckedImage[];
  // A category, brand or note has one picture: only the first file counts.
  const keep = kind === "PRODUCT" ? files : files.slice(0, 1);
  const held = await prisma.pendingImage.count({ where: { uploadedById: by.id } });
  if (held + keep.length > MAX_PENDING_PER_USER) throw badRequest("Trop d’images en attente : enregistrez ou annulez le formulaire en cours");
  const items: { id: string; kind: UploadKind; url: string; width: number; height: number }[] = [];
  for (const f of keep) {
    const img = await storeImage(f.buffer, FOLDERS[kind], f.ext, f);
    items.push(await prisma.pendingImage.create({ data: { kind, uploadedById: by.id, ...img }, select: view }));
  }
  await audit(prisma, { userId: by.id, action: "catalog.image.stage", entity: "PendingImage", entityId: items[0]?.id, diff: { kind, count: items.length }, ip: req.ip });
  res.status(201).json({ items });
});

/** The form drops a pending image (removed or replaced before the first save, or form closed). */
pendingImagesRouter.delete("/:id", write, validate({ params: idParam }), async (req, res) => {
  const by = actor(req);
  const id = String(req.params.id);
  const row = await prisma.pendingImage.findFirst({ where: { id, uploadedById: by.id } });
  if (!row) throw notFound("Image introuvable");
  const { count } = await prisma.pendingImage.deleteMany({ where: { id, uploadedById: by.id } });
  if (count) await deleteImage(row);
  await audit(prisma, { userId: by.id, action: "catalog.image.discard", entity: "PendingImage", entityId: id, diff: { kind: row.kind }, ip: req.ip });
  res.status(204).end();
});

/**
 * Takes pending images out of the waiting list inside the caller's transaction, in the order given.
 * Refuses (400, nothing attached) an id that is unknown, of another kind, uploaded by someone else,
 * or already attached. The delete is the claim: if two requests race for one id, only one deletes it.
 */
export async function consumePending(tx: Prisma.TransactionClient, userId: string, kind: UploadKind, ids: string[]) {
  if (ids.length === 0) return [];
  if (new Set(ids).size !== ids.length) throw badRequest("Image envoyée deux fois");
  const rows = await tx.pendingImage.findMany({ where: { id: { in: ids }, uploadedById: userId, kind } });
  const { count } = await tx.pendingImage.deleteMany({ where: { id: { in: rows.map((r) => r.id) }, uploadedById: userId, kind } });
  if (rows.length !== ids.length || count !== ids.length) throw badRequest("Image inconnue ou déjà utilisée : ajoutez-la de nouveau");
  const byId = new Map(rows.map(({ id, url, publicId, width, height }) => [id, { url, publicId, width, height }]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** Hourly (server.ts): pending images older than 24 h lose their row and their file. */
export async function sweepPendingImages(now = new Date()) {
  const stale = await prisma.pendingImage.findMany({ where: { createdAt: { lt: new Date(now.getTime() - PENDING_TTL_MS) } }, take: 500 });
  if (stale.length === 0) return 0;
  await prisma.pendingImage.deleteMany({ where: { id: { in: stale.map((r) => r.id) } } });
  for (const img of stale) await deleteImage(img);
  return stale.length;
}
