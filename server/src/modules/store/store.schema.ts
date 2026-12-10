import { z } from "zod";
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

const line = z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(10) });

export const quoteSchema = z.object({
  items: z.array(line).min(1).max(20),
  wilayaCode: z.number().int().min(1).max(69).optional(),
  deliveryMode: z.enum(["HOME", "DESK"]).optional(),
});

const phone = z
  .string()
  .trim()
  .max(20)
  .transform((s, ctx) => {
    const n = normalizeAlgerianMobile(s);
    if (!n) ctx.addIssue({ code: "custom", message: "phone" });
    return n ?? "";
  });

export const orderSchema = z
  .object({
    items: z.array(line).min(1).max(20),
    name: z.string().trim().min(2, "name").max(80),
    phone,
    wilayaCode: z.number().int().min(1).max(69),
    communeId: z.number().int().positive(),
    deliveryMode: z.enum(["HOME", "DESK"]),
    address: z.string().trim().max(300).optional().default(""),
    note: z.string().trim().max(500).optional().default(""),
    /** Honeypot: a hidden field humans never fill. */
    website: z.string().max(200).optional().default(""),
    /** Milliseconds the form was open; bots submit instantly. */
    elapsedMs: z.number().int().min(0).max(86_400_000),
    locale: z.enum(["fr", "ar"]).default("fr"),
  })
  .refine((o) => o.deliveryMode === "DESK" || o.address.length >= 5, { message: "address", path: ["address"] });
export type OrderInput = z.infer<typeof orderSchema>;

export const trackQuery = z.object({
  number: z.string().trim().toUpperCase().regex(/^AP-\d{4}-\d{6}$/),
  phone: z.string().trim().max(20),
});
