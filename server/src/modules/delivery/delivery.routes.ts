import { Router } from "express";
import { z } from "zod";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest, fieldError, notFound } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

const FEE_MAX = 100_000;
const fee = z.number().int().min(0).max(FEE_MAX);
const delay = z.number().int().min(0).max(30);
const fields = z.object({
  homeFeeDa: fee.optional(),
  deskFeeDa: fee.optional(),
  homeEnabled: z.boolean().optional(),
  deskEnabled: z.boolean().optional(),
  delayMinDays: delay.optional(),
  delayMaxDays: delay.optional(),
});
/** The fee table's save: every changed row in one request, all or nothing (forms audit FM23, D-092). */
const rowsSchema = z.object({ rows: z.array(fields.extend({ code: z.number().int().min(1).max(69) })).min(1).max(69) });
type Wilaya = { code: number; delayMinDays: number; delayMaxDays: number };
/** `row`: the row's index in the request, so the error points at it like any other field error. */
const checkDelays = (w: Wilaya, name: string, row: number) => {
  if (w.delayMinDays > w.delayMaxDays) {
    throw fieldError(400, "DELAY_ORDER", `body.rows.${row}.delayMinDays`, `${name} : le délai minimum dépasse le délai maximum`, { code: w.code });
  }
};

export const deliveryRouter = Router();

deliveryRouter.get("/", requirePermission("delivery:write"), async (_req, res) => {
  const items = await prisma.wilaya.findMany({ orderBy: { code: "asc" }, include: { _count: { select: { communes: true, orders: true } } } });
  const setting = await prisma.setting.findUnique({ where: { key: "delivery" } });
  res.set("Cache-Control", "no-store").json({ items, ratesNeedReview: Boolean((setting?.value as { ratesNeedReview?: boolean } | null)?.ratesNeedReview) });
});

deliveryRouter.put("/", requirePermission("delivery:write"), validate({ body: rowsSchema }), async (req, res) => {
  const { rows } = req.body as z.infer<typeof rowsSchema>;
  if (new Set(rows.map((r) => r.code)).size !== rows.length) throw badRequest("Wilaya en double");
  const before = await prisma.wilaya.findMany({ where: { code: { in: rows.map((r) => r.code) } } });
  if (before.length !== rows.length) throw notFound("Wilaya inconnue");
  for (const [i, r] of rows.entries()) {
    const w = before.find((b) => b.code === r.code);
    if (w) checkDelays({ ...w, ...r }, w.nameFr, i);
  }
  await prisma.$transaction(async (tx) => {
    for (const { code, ...data } of rows) {
      const w = before.find((b) => b.code === code);
      await tx.wilaya.update({ where: { code }, data });
      await audit(tx, { userId: actor(req).id, action: "delivery.update", entity: "Wilaya", entityId: String(code), diff: w ? diffOf(w, data) : data, ip: req.ip });
    }
  });
  res.json({ updated: rows.length });
});
