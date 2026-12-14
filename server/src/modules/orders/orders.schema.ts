import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";
import { LIMITS, nameIssue, plainArabic, tidy } from "../../../../shared/rules.js";
import { normalizeAlgerianMobile } from "../../lib/phone.js";

export const STATUSES = ["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"] as const;
export type Status = (typeof STATUSES)[number];

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).transform((s) => (s === "" ? null : s)).nullable().optional();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const phoneSchema = z
  .string()
  .trim()
  .max(40)
  .transform((s, ctx) => {
    const n = normalizeAlgerianMobile(s);
    if (!n) ctx.addIssue({ code: "custom", message: "Numéro mobile algérien invalide (05, 06 ou 07 + 8 chiffres)", params: { code: "PHONE_INVALID" } });
    return n ?? "";
  });

export const idParam = z.object({ id: z.string().min(1).max(40) });

const filters = {
  q: text(80).optional(),
  /** One status, or several separated by commas (`CONFIRMEE,PREPAREE,EXPEDIEE`), as the dashboard links them. */
  status: z
    .string()
    .max(80)
    .transform((s) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))])
    .pipe(z.array(z.enum(STATUSES)).max(STATUSES.length))
    .optional(),
  source: z.enum(["WEB", "BOUTIQUE"]).optional(),
  wilayaCode: z.coerce.number().int().min(1).max(69).optional(),
  from: day.optional(),
  to: day.optional(),
  flagged: z.enum(["true"]).optional(),
};
export const orderListQuery = pageQuery.extend(filters);
export const exportQuery = z.object(filters);
export type OrderFilters = z.infer<typeof exportQuery>;
/** CSV only: `lines=true` gives one row per order line instead of one per order. */
export const csvExportQuery = exportQuery.extend({ lines: z.enum(["true", "false"]).optional() });

export const statusSchema = z
  .object({
    status: z.enum(STATUSES),
    note: optText(500),
    cancelReason: optText(200),
    carrierName: optText(60),
    trackingNumber: optText(60),
  })
  .refine((b) => b.status !== "ANNULEE" || (b.cancelReason?.length ?? 0) >= 2, { message: "Indiquez le motif d’annulation", path: ["cancelReason"], params: { code: "CANCEL_REASON_REQUIRED" } });

export const callSchema = z
  .object({
    outcome: z.enum(["PAS_DE_REPONSE", "RAPPELER", "CONFIRMEE", "ANNULEE", "FAUX_NUMERO"]),
    note: optText(500),
    callbackAt: z.iso.datetime({ offset: true }).optional(),
    cancelReason: optText(200),
  })
  .refine((b) => b.outcome !== "RAPPELER" || b.callbackAt, { message: "Choisissez quand rappeler", path: ["callbackAt"], params: { code: "CALLBACK_REQUIRED" } })
  .refine((b) => b.outcome !== "ANNULEE" || (b.cancelReason?.length ?? 0) >= 2, { message: "Indiquez le motif d’annulation", path: ["cancelReason"], params: { code: "CANCEL_REASON_REQUIRED" } });

export const detailsSchema = z
  .object({
    customerName: z
      .string()
      .max(400)
      .transform((s, ctx) => {
        const issue = nameIssue(s);
        if (issue) ctx.addIssue({ code: "custom", message: issue === "TOO_LONG" ? `${LIMITS.name} caractères au maximum` : "Nom requis", params: { code: issue } });
        return tidy(s);
      })
      .optional(),
    phone: phoneSchema.optional(),
    wilayaCode: z.number().int().min(1).max(69).optional(),
    communeId: z.number().int().positive().optional(),
    address: optText(300).transform((s) => (s ? plainArabic(s) : s)),
    deliveryMode: z.enum(["HOME", "DESK"]).optional(),
    note: optText(500),
    /** Manual override; when absent, a change of wilaya or mode recomputes the fee from the rates. */
    deliveryFeeDa: z.number().int().min(0).max(100_000).optional(),
    carrierName: optText(60),
    trackingNumber: optText(60),
  })
  .refine((b) => Object.values(b).some((v) => v !== undefined), { message: "Aucune modification", params: { code: "NO_CHANGE" } });

export const itemsSchema = z.object({
  items: z
    .array(z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(50) }))
    .min(1, "Au moins un article")
    .max(30)
    .refine((l) => new Set(l.map((i) => i.variantId)).size === l.length, { message: "Article en double", params: { code: "ITEM_DUPLICATE" } }),
});

export const blacklistSchema = z.object({ phone: phoneSchema, reason: optText(200) });
export const blacklistListQuery = pageQuery.extend({ q: text(80).optional() });
export const blacklistParam = z.object({ phone: z.string().regex(/^\+213[567]\d{8}$/) });
