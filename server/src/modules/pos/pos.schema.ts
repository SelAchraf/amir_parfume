import { idempotencyKeyField } from "../../lib/idempotency.js";
import { z } from "zod";
import { normalizeAlgerianMobile } from "../../lib/phone.js";
import { tidy } from "../../../../shared/rules.js";

export const lookupQuery = z.object({ code: z.string().trim().min(1).max(40) });
export const searchQuery = z.object({ q: z.string().trim().min(2).max(80) });

/** Walk-in customers are anonymous: name and phone are optional (a phone helps for returns). */
export const saleSchema = z.object({
  /** One key per sale: a retry after a lost answer returns the sale already made (audit E1). */
  idempotencyKey: idempotencyKeyField,
  items: z
    .array(z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(99) }))
    .min(1, "Panier vide")
    .max(50)
    .refine((l) => new Set(l.map((i) => i.variantId)).size === l.length, { message: "Article en double", params: { code: "ITEM_DUPLICATE" } }),
  customerName: z.string().trim().max(80).transform(tidy).optional().default(""),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .default("")
    .transform((s, ctx) => {
      if (!s) return "";
      const n = normalizeAlgerianMobile(s);
      if (!n) ctx.addIssue({ code: "custom", message: "Numéro mobile algérien invalide (05, 06 ou 07 + 8 chiffres)", params: { code: "PHONE_INVALID" } });
      return n ?? "";
    }),
  note: z.string().trim().max(300).optional().default(""),
  /**
   * A manual discount set by the seller (D-058): an amount in DA or a percentage of the subtotal.
   * Never a total: the server recomputes the subtotal from the catalogue and the discount from it.
   */
  discount: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("AMOUNT"), value: z.number().int().min(0).max(10_000_000) }),
      z.object({ type: z.literal("PERCENT"), value: z.number().int().min(0).max(100) }),
    ])
    .optional(),
});
export type SaleInput = z.infer<typeof saleSchema>;

export const salesQuery = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  seller: z.enum(["me", "all"]).default("me"),
});
export const idParam = z.object({ id: z.string().min(1).max(40) });
