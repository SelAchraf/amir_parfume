import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { env } from "../config/env.js";

const VISITOR_IP_HEADER = "x-visitor-ip";
const INTERNAL_KEY_HEADER = "x-internal-key";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** The two things read from the request (Express `Request` fits). */
type IpSource = { ip?: string | undefined; get(name: string): string | undefined };

/**
 * The shopper's IP. SSR loaders call the api from the web server's own address, so the web
 * process names the visitor in `X-Visitor-IP`; that header counts only next to the shared
 * `X-Internal-Key` (D-050). Anything else falls back to `req.ip` (proxy hops per TRUST_PROXY).
 */
export function clientIp(req: IpSource, key: string | undefined = env.INTERNAL_API_KEY): string | undefined {
  const forwarded = req.get(VISITOR_IP_HEADER)?.trim();
  const given = req.get(INTERNAL_KEY_HEADER);
  if (key && forwarded && given && isIP(forwarded) && timingSafeEqual(digest(given), digest(key))) return forwarded;
  return req.ip;
}
