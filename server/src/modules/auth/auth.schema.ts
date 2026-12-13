import { z } from "zod";

/** Login identifier (D-032): 3–32 chars, lowercase letters, digits, dot, dash, underscore. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,31}$/, "3 à 32 caractères : lettres, chiffres, point, tiret ou tiret bas");

const totpCode = z
  .string()
  .transform((s) => s.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "6 chiffres"));

export const loginSchema = z.object({
  // Login is lenient on format (any stored username matches), strict lengths only.
  username: z.string().trim().toLowerCase().min(1).max(32),
  password: z.string().min(1).max(200),
  /** Only when the account has 2FA on (D-049). Spaces are tolerated (apps show "123 456"). */
  totp: totpCode.optional(),
});

export const passwordPolicy = z
  .string()
  .min(12, "12 caractères minimum")
  .max(200)
  .refine((s) => /[a-zA-Z]/.test(s) && /\d/.test(s), { message: "Lettres et chiffres requis", params: { code: "PASSWORD_WEAK" } });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordPolicy,
});

export const totpSetupSchema = z.object({ password: z.string().min(1).max(200) });
export const totpEnableSchema = z.object({ code: totpCode });
export const totpDisableSchema = z.object({ password: z.string().min(1).max(200), code: totpCode });
