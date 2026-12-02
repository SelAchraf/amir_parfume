import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";

export const newToken = () => randomBytes(32).toString("base64url");

/** Session tokens are stored as HMAC-SHA256(secret, token): a DB leak alone cannot forge a cookie. */
export const hashToken = (token: string) => createHmac("sha256", env.SESSION_SECRET).update(token).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
