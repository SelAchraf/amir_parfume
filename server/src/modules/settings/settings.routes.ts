import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest } from "../../lib/errors.js";
import { latinDigits, normalizeAlgerianMobile } from "../../lib/phone.js";
import { prisma } from "../../lib/prisma.js";
import { withHttps } from "../../../../shared/rules.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { toFieldIssues, validate } from "../../middleware/validate.js";

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).transform((s) => (s === "" ? null : s)).nullable().optional();
/** A link that must be https; « instagram.com/… » gets its https:// added first (shared/rules.js, D-092). */
const https = z
  .string()
  .trim()
  .max(300)
  .transform(withHttps)
  .pipe(z.url().refine((u) => u.startsWith("https://"), { message: "Lien en https:// uniquement", params: { code: "URL_HTTPS" } }));
const optHttps = z.union([z.literal(""), https]).transform((s) => s || undefined).optional();
/** The shop's phone or WhatsApp: an Algerian mobile as typed (0661…), or any international number (+…). */
const intlPhone = z
  .string()
  .trim()
  .max(40)
  .transform((s, ctx) => {
    const mobile = normalizeAlgerianMobile(s);
    if (mobile) return mobile;
    const intl = latinDigits(s).replace(/[\s.\-()]/g, "");
    if (/^\+\d{8,15}$/.test(intl)) return intl;
    ctx.addIssue({ code: "custom", message: "Mobile algérien (0661…) ou numéro international (+…)", params: { code: "SHOP_PHONE_INVALID" } });
    return s;
  });
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure au format 09:00");

const day = z.object({ day: z.number().int().min(0).max(6), allDay: z.boolean().optional(), closed: z.boolean().optional(), open: time.optional(), close: time.optional() });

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
    .array(day)
    .length(7)
    .superRefine((h, ctx) => {
      if (new Set(h.map((d) => d.day)).size !== 7) ctx.addIssue({ code: "custom", message: "Un horaire par jour", params: { code: "DAY_DUPLICATE" } });
      h.forEach((d, i) => {
        if (d.allDay || d.closed) return;
        if (!d.open || !d.close) ctx.addIssue({ code: "custom", message: "Indiquez l’ouverture et la fermeture", path: [i, d.open ? "close" : "open"], params: { code: "HOURS_REQUIRED" } });
        // Closing before opening is an overnight shift (the shop opens round the clock some days); the same time is a typo.
        else if (d.open === d.close) ctx.addIssue({ code: "custom", message: "L’ouverture et la fermeture sont à la même heure : choisissez « Ouvert 24 h » ou corrigez", path: [i, "close"], params: { code: "HOURS_SAME" } });
      });
    }),
  socials: z.object({ instagram: optHttps, tiktok: optHttps, facebook: optHttps }),
  announcement: z.object({ enabled: z.boolean(), fr: text(140), ar: text(140) }).refine((a) => !a.enabled || (a.fr && a.ar), { message: "Texte FR et AR requis pour afficher le bandeau", path: [], params: { code: "BANNER_TEXT_REQUIRED" } }),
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
    throw badRequest("Données invalides", toFieldIssues("body", parsed.error.issues));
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
