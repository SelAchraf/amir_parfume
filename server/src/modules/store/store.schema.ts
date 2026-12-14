import { idempotencyKeyField } from "../../lib/idempotency.js";
import { z } from "zod";
import { LIMITS, addressIssue, nameIssue, normalizeOrderNumber, plainArabic, tidy } from "../../../../shared/rules.js";
import { normalizeAlgerianMobile } from "../../lib/phone.js";

const csv = (max = 20) =>
  z
    .string()
    .max(400)
    .optional()
    .transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, max) : undefined));

export const listingQuery = z
  .object({
    q: z.string().trim().max(80).optional(),
    gender: z.enum(["HOMME", "FEMME", "MIXTE"]).optional(),
    category: z.string().max(96).optional(),
    brand: csv(),
    concentration: csv(),
    size: csv(),
    priceMin: z.coerce.number().int().min(0).optional(),
    priceMax: z.coerce.number().int().min(0).optional(),
    inStock: z.enum(["1", "true"]).optional(),
    promo: z.enum(["1", "true"]).optional(),
    /** D-085: perfumes sold as décants (from an opened bottle, D-082). */
    decant: z.enum(["1", "true"]).optional(),
    sort: z.enum(["new", "price-asc", "price-desc", "popular"]).default("new"),
    page: z.coerce.number().int().min(1).max(500).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(24),
  })
  .catchall(z.string().max(400)); // attribute filters: ?famille=oud-boise,ambre

export const slugParam = z.object({ slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/) });
export const wilayaParam = z.object({ code: z.coerce.number().int().min(1).max(69) });

const line = z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(LIMITS.qtyMax) });

export const quoteSchema = z.object({
  items: z.array(line).min(1).max(LIMITS.lines),
  wilayaCode: z.number().int().min(1).max(69).optional(),
  deliveryMode: z.enum(["HOME", "DESK"]).optional(),
});

/** Shared rules (shared/rules.js): the client checks the same thing before sending. */
const phoneField = z
  .string()
  .max(40)
  .transform((s, ctx) => {
    const n = normalizeAlgerianMobile(s);
    if (!n) ctx.addIssue({ code: "custom", message: "Numéro mobile algérien invalide", params: { code: "PHONE_INVALID" } });
    return n ?? "";
  });

const nameField = z
  .string()
  .max(400)
  .transform((s, ctx) => {
    const issue = nameIssue(s);
    if (issue) ctx.addIssue({ code: "custom", message: issue === "TOO_LONG" ? `${LIMITS.name} caractères au maximum` : "Nom et prénom requis", params: { code: issue } });
    return tidy(s);
  });

export const orderSchema = z
  .object({
    items: z.array(line).min(1).max(LIMITS.lines),
    name: nameField,
    phone: phoneField,
    wilayaCode: z.number().int().min(1).max(69),
    communeId: z.number().int().positive(),
    deliveryMode: z.enum(["HOME", "DESK"]),
    // Plain Arabic letters (no tatweel), so the admin search and the PDF read it (i18n audit P5).
    address: z.string().trim().max(LIMITS.address).transform(plainArabic).optional().default(""),
    note: z.string().trim().max(LIMITS.note).optional().default(""),
    /** Honeypot: a hidden field humans never fill. */
    website: z.string().max(200).optional().default(""),
    /** Milliseconds the form was open; bots submit instantly. */
    elapsedMs: z.number().int().min(0).max(86_400_000),
    /** One key per order attempt: a resend with the same key returns the first order (audit E2). */
    idempotencyKey: idempotencyKeyField,
  })
  .refine((o) => o.deliveryMode === "DESK" || addressIssue(o.address) === null, {
    message: "Adresse de livraison requise",
    path: ["address"],
    params: { code: "ADDRESS_REQUIRED" },
  });
export type OrderInput = z.infer<typeof orderSchema>;

export const trackQuery = z.object({
  number: z
    .string()
    .max(40)
    .transform((s, ctx) => {
      const n = normalizeOrderNumber(s);
      if (!n) ctx.addIssue({ code: "custom", message: "Numéro de commande invalide", params: { code: "ORDER_NUMBER_FORMAT" } });
      return n ?? "";
    }),
  phone: z.string().trim().max(40),
});
