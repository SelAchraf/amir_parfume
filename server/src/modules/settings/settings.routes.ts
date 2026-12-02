import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).transform((s) => (s === "" ? null : s)).nullable().optional();
const https = z.string().trim().max(300).url().refine((u) => u.startsWith("https://"), "Lien en https:// uniquement");
const optHttps = z.union([https, z.literal("")]).transform((s) => s || undefined).optional();
const intlPhone = z.string().trim().transform((s) => s.replace(/[\s.-]/g, "")).pipe(z.string().regex(/^\+\d{8,15}$/, "Format international : +213…"));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure au format 09:00");

/**
 * Editable settings, one schema per key. Values are merged over the stored object, so keys the
 * form does not show (e.g. orders.numberPrefix, which tracking depends on) are kept untouched.
 */
const SCHEMAS = {
  store: z.object({
    name: text(80).min(1),
    nameAr: text(80).min(1),
    taglineAr: optText(120),
    addressFr: text(200).min(3),
    addressAr: text(200).min(3),
    mapsUrl: https,
    geo: z.object({ lat: z.number().min(18).max(38), lng: z.number().min(-9).max(12) }),
    phone: intlPhone,
    whatsapp: intlPhone,
    email: z.union([z.email().max(120), z.literal("")]).transform((s) => s || null).nullable(),
    /** Printed on invoices; when empty the document is titled « Bon de commande ». */
    legal: z.object({ rc: optText(40), nif: optText(40), nis: optText(40), ai: optText(40) }).default({}),
  }),
  hours: z
    .array(z.object({ day: z.number().int().min(0).max(6), allDay: z.boolean().optional(), closed: z.boolean().optional(), open: time.optional(), close: time.optional() }))
    .length(7)
    .refine((h) => new Set(h.map((d) => d.day)).size === 7, "Un horaire par jour")
    .refine((h) => h.every((d) => d.allDay || d.closed || (d.open && d.close)), "Indiquez l’ouverture et la fermeture"),
  socials: z.object({ instagram: optHttps, tiktok: optHttps, facebook: optHttps }),
  announcement: z.object({ enabled: z.boolean(), fr: text(140), ar: text(140) }).refine((a) => !a.enabled || (a.fr && a.ar), "Texte FR et AR requis pour afficher le bandeau"),
  orders: z.object({ autoReleaseUnconfirmedDays: z.number().int().min(0).max(30), duplicateWindowMinutes: z.number().int().min(0).max(1440) }),
  pos: z.object({ receiptWidthMm: z.union([z.literal(58), z.literal(80)]) }),
} as const;
type Key = keyof typeof SCHEMAS;
const KEYS = Object.keys(SCHEMAS) as Key[];

const keyParam = z.object({ key: z.enum(KEYS as [Key, ...Key[]]) });

export const settingsRouter = Router();

settingsRouter.get("/", requirePermission("settings:write"), async (_req, res) => {
  const rows = await prisma.setting.findMany({ where: { key: { in: KEYS } } });
  res.set("Cache-Control", "no-store").json(Object.fromEntries(KEYS.map((k) => [k, rows.find((r) => r.key === k)?.value ?? null])));
});

settingsRouter.put("/:key", requirePermission("settings:write"), validate({ params: keyParam }), async (req, res) => {
  const key = req.params.key as Key;
  const parsed = SCHEMAS[key].safeParse(req.body);
  if (!parsed.success) {
    throw badRequest("Données invalides", parsed.error.issues.map((i) => ({ path: ["body", ...i.path].join("."), message: i.message })));
  }
  const before = (await prisma.setting.findUnique({ where: { key } }))?.value ?? null;
  const value = (Array.isArray(parsed.data) || !before || typeof before !== "object" || Array.isArray(before)
    ? parsed.data
    : { ...(before as object), ...parsed.data }) as Prisma.InputJsonValue;
  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
    const diff = Array.isArray(value) ? { changed: true } : diffOf((before ?? {}) as object, value as object);
    await audit(tx, { userId: actor(req).id, action: "settings.update", entity: "Setting", entityId: key, diff, ip: req.ip });
    return row.value;
  });
  res.json(saved);
});
