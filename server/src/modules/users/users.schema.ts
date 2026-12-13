import { z } from "zod";
import { passwordPolicy, usernameSchema } from "../auth/auth.schema.js";
import { normalizeAlgerianMobile } from "../../lib/phone.js";
import { pageQuery } from "../../lib/pagination.js";

const role = z.enum(["SUPER_ADMIN", "ADMIN", "VENDEUR"]);
export const idParam = z.object({ id: z.string().min(1).max(40) });

/** Optional contact email: "" → null. */
const email = z
  .union([z.literal(""), z.email().max(254)])
  .transform((s) => (s === "" ? null : s.toLowerCase()))
  .nullable();
/** Optional Algerian mobile, stored as +213…: "" → null. */
const phone = z
  .string()
  .trim()
  .max(40)
  .transform((s, ctx) => {
    if (s === "") return null;
    const n = normalizeAlgerianMobile(s);
    if (!n) ctx.addIssue({ code: "custom", message: "Numéro mobile algérien invalide (05, 06 ou 07 + 8 chiffres)", params: { code: "PHONE_INVALID" } });
    return n;
  })
  .nullable();

export const createUserSchema = z.object({
  username: usernameSchema,
  name: z.string().trim().min(1).max(80),
  email: email.default(null),
  phone: phone.default(null),
  role,
  password: passwordPolicy,
});

export const updateUserSchema = z
  .object({ username: usernameSchema, name: z.string().trim().min(1).max(80), email, phone, role, isActive: z.boolean(), password: passwordPolicy })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Aucune modification");

/**
 * Self-service profile (Mon compte): contact details, plus the login name for a super-admin only
 * (the service refuses a new username from anyone else). The role is always changed by someone else.
 */
export const profileSchema = z
  .object({ name: z.string().trim().min(1).max(80), email, phone, username: usernameSchema })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Aucune modification");

const auditDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const auditQuery = pageQuery.extend({
  userId: z.string().max(40).optional(),
  entity: z.string().max(40).optional(),
  entityId: z.string().max(40).optional(),
  /** Exact code ("order.status"), a family ending with a dot ("order."), or any prefix ending with * ("attribute*"). */
  action: z.string().max(60).regex(/^[a-z_.]+\*?$/).optional(),
  from: auditDay.optional(),
  to: auditDay.optional(),
});
export type AuditQuery = z.infer<typeof auditQuery>;
