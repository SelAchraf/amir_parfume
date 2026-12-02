import { z } from "zod";

export const loginSchema = z.object({
  email: z.email().max(254).transform((s) => s.toLowerCase()),
  password: z.string().min(1).max(200),
});

export const passwordPolicy = z
  .string()
  .min(12, "12 caractères minimum")
  .max(200)
  .refine((s) => /[a-zA-Z]/.test(s) && /\d/.test(s), "Lettres et chiffres requis");

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordPolicy,
});
