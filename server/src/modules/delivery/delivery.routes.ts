import { Router } from "express";
import { z } from "zod";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

const fee = z.number().int().min(0).max(100_000);
const delay = z.number().int().min(0).max(30);
const fields = z.object({
  homeFeeDa: fee.optional(),
  deskFeeDa: fee.optional(),
  homeEnabled: z.boolean().optional(),
  deskEnabled: z.boolean().optional(),
  delayMinDays: delay.optional(),
  delayMaxDays: delay.optional(),
});
const codeParam = z.object({ code: z.coerce.number().int().min(1).max(69) });
const bulkSchema = z
  .object({
    codes: z.array(z.number().int().min(1).max(69)).min(1).max(69),
    set: fields.default({}),
    /** Adds (or with a negative value removes) dinars to the current fees. */
    adjust: z.object({ homeDa: z.number().int().min(-100_000).max(100_000).optional(), deskDa: z.number().int().min(-100_000).max(100_000).optional() }).default({}),
  })
  .refine((b) => Object.keys(b.set).length > 0 || b.adjust.homeDa || b.adjust.deskDa, { message: "Aucune modification" });

type Wilaya = { code: number; homeFeeDa: number; deskFeeDa: number; delayMinDays: number; delayMaxDays: number };
const checkDelays = (w: Wilaya, name: string) => {
  if (w.delayMinDays > w.delayMaxDays) throw badRequest(`${name} : le délai minimum dépasse le délai maximum`);
};

export const deliveryRouter = Router();

deliveryRouter.get("/", requirePermission("delivery:write"), async (_req, res) => {
  const items = await prisma.wilaya.findMany({ orderBy: { code: "asc" }, include: { _count: { select: { communes: true, orders: true } } } });
  const setting = await prisma.setting.findUnique({ where: { key: "delivery" } });
  res.set("Cache-Control", "no-store").json({ items, ratesNeedReview: Boolean((setting?.value as { ratesNeedReview?: boolean } | null)?.ratesNeedReview) });
});

deliveryRouter.patch("/:code", requirePermission("delivery:write"), validate({ params: codeParam, body: fields }), async (req, res) => {
  const code = Number(req.params.code);
  const before = await prisma.wilaya.findUnique({ where: { code } });
  if (!before) throw notFound("Wilaya inconnue");
  checkDelays({ ...before, ...req.body }, before.nameFr);
  const updated = await prisma.$transaction(async (tx) => {
    const w = await tx.wilaya.update({ where: { code }, data: req.body });
    await audit(tx, { userId: actor(req).id, action: "delivery.update", entity: "Wilaya", entityId: String(code), diff: diffOf(before, req.body), ip: req.ip });
    return w;
  });
  res.json(updated);
});

deliveryRouter.post("/bulk", requirePermission("delivery:write"), validate({ body: bulkSchema }), async (req, res) => {
  const { codes, set, adjust } = req.body as z.infer<typeof bulkSchema>;
  const rows = await prisma.wilaya.findMany({ where: { code: { in: codes } } });
  const next = rows.map((w) => {
    const n = {
      ...w, ...set,
      homeFeeDa: Math.max(0, (set.homeFeeDa ?? w.homeFeeDa) + (adjust.homeDa ?? 0)),
      deskFeeDa: Math.max(0, (set.deskFeeDa ?? w.deskFeeDa) + (adjust.deskDa ?? 0)),
    };
    checkDelays(n, w.nameFr);
    return n;
  });
  await prisma.$transaction(async (tx) => {
    for (const n of next) {
      await tx.wilaya.update({
        where: { code: n.code },
        data: { homeFeeDa: n.homeFeeDa, deskFeeDa: n.deskFeeDa, homeEnabled: n.homeEnabled, deskEnabled: n.deskEnabled, delayMinDays: n.delayMinDays, delayMaxDays: n.delayMaxDays },
      });
    }
    await audit(tx, { userId: actor(req).id, action: "delivery.bulk", entity: "Wilaya", diff: { codes, set, adjust }, ip: req.ip });
  });
  res.json({ updated: next.length });
});
