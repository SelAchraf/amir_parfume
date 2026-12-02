import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";

export const stockListQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(),
  filter: z.enum(["all", "low", "out", "reserved"]).default("all"),
  categoryId: z.string().max(40).optional(),
  sort: z.enum(["name", "available"]).default("name"),
});
export type StockListQuery = z.infer<typeof stockListQuery>;

export const movementsQuery = pageQuery.extend({
  variantId: z.string().max(40).optional(),
  reason: z.enum(["RECEPTION", "CASSE", "INVENTAIRE", "RETOUR", "VENTE_WEB", "VENTE_BOUTIQUE", "RESERVATION", "LIBERATION"]).optional(),
});
export type MovementsQuery = z.infer<typeof movementsQuery>;

const note = z.string().trim().max(300).transform((s) => (s === "" ? null : s)).nullable().optional();

/**
 * Manual stock changes. RECEPTION / RETOUR add `quantity`, CASSE removes it, INVENTAIRE sets the
 * counted quantity (the movement records the difference).
 */
export const adjustSchema = z.discriminatedUnion("reason", [
  z.object({ variantId: z.string().min(1).max(40), reason: z.enum(["RECEPTION", "RETOUR", "CASSE"]), quantity: z.number().int().min(1).max(100_000), note }),
  z.object({ variantId: z.string().min(1).max(40), reason: z.literal("INVENTAIRE"), counted: z.number().int().min(0).max(100_000), note }),
]);
export type AdjustInput = z.infer<typeof adjustSchema>;

export const thresholdSchema = z.object({ lowStockThreshold: z.number().int().min(0).max(1000) });
export const variantParam = z.object({ id: z.string().min(1).max(40) });
export const importQuery = z.object({ dryRun: z.enum(["true", "false"]).default("true") });
