import { z } from "zod";
import { passwordPolicy } from "../auth/auth.schema.js";
import { pageQuery } from "../../lib/pagination.js";

const role = z.enum(["SUPER_ADMIN", "ADMIN", "VENDEUR"]);
export const idParam = z.object({ id: z.string().min(1).max(40) });

export const createUserSchema = z.object({
  email: z.email().max(254).transform((s) => s.toLowerCase()),
  name: z.string().trim().min(1).max(80),
  role,
  password: passwordPolicy,
});

export const updateUserSchema = z
  .object({ name: z.string().trim().min(1).max(80), role, isActive: z.boolean() })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Aucune modification");

export const auditQuery = pageQuery.extend({
  userId: z.string().max(40).optional(),
  entity: z.string().max(40).optional(),
  entityId: z.string().max(40).optional(),
});
