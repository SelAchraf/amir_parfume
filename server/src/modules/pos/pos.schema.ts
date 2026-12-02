import { z } from "zod";
import { normalizeAlgerianMobile } from "../../lib/phone.js";

export const lookupQuery = z.object({ code: z.string().trim().min(1).max(40) });
export const searchQuery = z.object({ q: z.string().trim().min(2).max(80) });

/** Walk-in customers are anonymous: name and phone are optional (a phone helps for returns). */
export const saleSchema = z.object({
  items: z
    .array(z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(99) }))
    .min(1, "Panier vide")
    .max(50)
    .refine((l) => new Set(l.map((i) => i.variantId)).size === l.length, "Article en double"),
  /** Cash handed over; when given it must cover the total. Absent = exact amount. */
  amountReceivedDa: z.number().int().min(0).max(10_000_000).optional(),
  customerName: z.string().trim().max(80).optional().default(""),
  phone: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default("")
    .transform((s, ctx) => {
      if (!s) return "";
      const n = normalizeAlgerianMobile(s);
      if (!n) ctx.addIssue({ code: "custom", message: "Numéro mobile algérien invalide" });
      return n ?? "";
    }),
  note: z.string().trim().max(300).optional().default(""),
});
export type SaleInput = z.infer<typeof saleSchema>;

export const salesQuery = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  seller: z.enum(["me", "all"]).default("me"),
});
export const idParam = z.object({ id: z.string().min(1).max(40) });
