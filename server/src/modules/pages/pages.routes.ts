import { Router } from "express";
import { z } from "zod";
import { audit, diffOf } from "../../lib/audit.js";
import { coded, notFound } from "../../lib/errors.js";
import { sanitizeRichText } from "../../lib/html.js";
import { prisma } from "../../lib/prisma.js";
import { slugify } from "../../lib/slug.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { slugSchema } from "../catalog/catalog.schema.js";
import { claimSlug, uniqueSlug } from "../catalog/slugs.js";

/** Linked from the storefront footer and checkout: their address is fixed and they cannot be deleted. */
export const SYSTEM_PAGES = new Set(["livraison-retours", "faq", "a-propos", "cgv", "confidentialite", "contact"]);

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).transform((s) => (s === "" ? null : s)).nullable().optional();
const html = z.string().max(40_000).transform(sanitizeRichText);

const pageSchema = z.object({
  slug: slugSchema.optional(),
  titleFr: text(120).min(1),
  titleAr: text(120).min(1),
  bodyFr: html,
  bodyAr: html,
  seoTitleFr: optText(70),
  seoTitleAr: optText(70),
  seoDescFr: optText(160),
  seoDescAr: optText(160),
  isPublished: z.boolean().default(false),
});
const idParam = z.object({ id: z.string().min(1).max(40) });

export const pagesRouter = Router();

pagesRouter.get("/", requirePermission("pages:write"), async (_req, res) => {
  const items = await prisma.page.findMany({
    orderBy: { titleFr: "asc" },
    select: { id: true, slug: true, titleFr: true, titleAr: true, isPublished: true, needsReview: true, updatedAt: true },
  });
  res.set("Cache-Control", "no-store").json({ items: items.map((p) => ({ ...p, system: SYSTEM_PAGES.has(p.slug) })) });
});

pagesRouter.get("/:id", requirePermission("pages:write"), validate({ params: idParam }), async (req, res) => {
  const p = await prisma.page.findUnique({ where: { id: String(req.params.id) } });
  if (!p) throw notFound("Page introuvable");
  res.set("Cache-Control", "no-store").json({ ...p, system: SYSTEM_PAGES.has(p.slug) });
});

pagesRouter.post("/", requirePermission("pages:write"), validate({ body: pageSchema }), async (req, res) => {
  const body = req.body as z.infer<typeof pageSchema>;
  const slug = body.slug ? await claimSlug("page", body.slug) : await uniqueSlug("page", slugify(body.titleFr) || "page");
  const created = await prisma.$transaction(async (tx) => {
    const p = await tx.page.create({ data: { ...body, slug, needsReview: false } });
    await audit(tx, { userId: actor(req).id, action: "page.create", entity: "Page", entityId: p.id, diff: { slug }, ip: req.ip });
    return p;
  });
  res.status(201).json({ ...created, system: false });
});

// Saving a page means the owner has reviewed it, which clears the « à relire » flag on seeded drafts.
pagesRouter.put("/:id", requirePermission("pages:write"), validate({ params: idParam, body: pageSchema }), async (req, res) => {
  const id = String(req.params.id);
  const body = req.body as z.infer<typeof pageSchema>;
  const before = await prisma.page.findUnique({ where: { id } });
  if (!before) throw notFound("Page introuvable");
  const wanted = body.slug ?? before.slug;
  if (wanted !== before.slug && SYSTEM_PAGES.has(before.slug)) throw coded(409, "SYSTEM_PAGE", "L’adresse de cette page est utilisée par le site et ne peut pas changer.");
  const slug = wanted === before.slug ? before.slug : await claimSlug("page", wanted, id);
  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.page.update({ where: { id }, data: { ...body, slug, needsReview: false } });
    if (slug !== before.slug) {
      await tx.slugRedirect.upsert({
        where: { entity_oldSlug: { entity: "PAGE", oldSlug: before.slug } },
        create: { entity: "PAGE", oldSlug: before.slug, targetId: id },
        update: { targetId: id },
      });
    }
    const { bodyFr: _f, bodyAr: _a, ...rest } = body;
    await audit(tx, {
      userId: actor(req).id, action: "page.update", entity: "Page", entityId: id, ip: req.ip,
      diff: { ...diffOf(before, { ...rest, slug }), ...(body.bodyFr !== before.bodyFr || body.bodyAr !== before.bodyAr ? { body: "modifié" } : {}) },
    });
    return p;
  });
  res.json({ ...updated, system: SYSTEM_PAGES.has(updated.slug) });
});

pagesRouter.delete("/:id", requirePermission("pages:write"), validate({ params: idParam }), async (req, res) => {
  const id = String(req.params.id);
  const p = await prisma.page.findUnique({ where: { id } });
  if (!p) throw notFound("Page introuvable");
  if (SYSTEM_PAGES.has(p.slug)) throw coded(409, "SYSTEM_PAGE", "Cette page est liée depuis le site : dépubliez-la plutôt que de la supprimer.");
  await prisma.$transaction(async (tx) => {
    await tx.page.delete({ where: { id } });
    await tx.slugRedirect.deleteMany({ where: { entity: "PAGE", targetId: id } });
    await audit(tx, { userId: actor(req).id, action: "page.delete", entity: "Page", entityId: id, diff: { slug: p.slug }, ip: req.ip });
  });
  res.status(204).end();
});
