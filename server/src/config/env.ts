import { z } from "zod";
import { CLOUDINARY_FOLDER_PATTERN, missingCloudinaryParts } from "../lib/cloudinary-config.js";

const csv = z
  .string()
  .transform((s) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Listen address; production sets 127.0.0.1 so only nginx reaches the api. Unset: all interfaces. */
  HOST: z.string().min(1).optional(),
  /** Reverse proxies in front of the api whose X-Forwarded-For is trusted: 1 = nginx (prod). */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  /** Shared with the web process: proves an SSR request and lets it name the visitor's IP (D-050). */
  INTERNAL_API_KEY: z.string().min(32, "INTERNAL_API_KEY must be at least 32 characters").optional(),
  DATABASE_URL: z.string().startsWith("postgresql://"),
  DIRECT_URL: z.string().startsWith("postgresql://").optional(),
  CORS_ORIGINS: csv,
  PUBLIC_SITE_URL: z.url(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  /** Cloudinary account (D-070): the three parts below, or the older single CLOUDINARY_URL. */
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),
  /** Root folder of every picture in Cloudinary; default amir_parfume. */
  CLOUDINARY_FOLDER: z
    .string()
    .trim()
    .transform((s) => s.replace(/^\/+|\/+$/g, ""))
    .refine((s) => s === "" || CLOUDINARY_FOLDER_PATTERN.test(s), "letters, digits, _ and - only, folders separated by /")
    .optional(),
  CLOUDINARY_URL: z
    .string()
    .trim()
    .refine((s) => s === "" || /^cloudinary:\/\/[^:@/]+:[^@/]+@[^/?#]+$/.test(s), 'must look like "cloudinary://<api_key>:<api_secret>@<cloud_name>"')
    .optional(),
  SUPERADMIN_USERNAME: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,31}$/).optional(),
  SUPERADMIN_EMAIL: z.email().optional(),
  SUPERADMIN_NAME: z.string().min(1).optional(),
  SUPERADMIN_PASSWORD: z.string().min(12).optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
}).superRefine((e, ctx) => {
  // Security audit S5: production names its listen address (127.0.0.1 behind nginx, 0.0.0.0 on a PaaS) and the SSR key.
  if (e.NODE_ENV === "production") {
    if (!e.HOST) ctx.addIssue({ code: "custom", path: ["HOST"], message: "required in production: 127.0.0.1 behind nginx, 0.0.0.0 on a hosted platform" });
    if (!e.INTERNAL_API_KEY) ctx.addIssue({ code: "custom", path: ["INTERNAL_API_KEY"], message: "required in production: the same value as the web process" });
  }
  for (const key of missingCloudinaryParts(e))
    ctx.addIssue({ code: "custom", path: [key], message: "missing: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET go together" });
});

type Env = z.infer<typeof envSchema>;

/** Parses an environment object; throws one readable error listing every invalid variable. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join("\n")}`);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);
