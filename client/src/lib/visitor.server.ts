import { AsyncLocalStorage } from "node:async_hooks";
import { isIP } from "node:net";
import type { MiddlewareFunction } from "react-router";

/**
 * Who the web server is rendering for (D-050). SSR loaders call the api from this process's
 * own address, so without this every shopper would share one browse rate limit. The trusted
 * proxy in front (nginx in production, Vercel on staging) overwrites `X-Real-IP` with the peer
 * address; the web port is never reachable directly (DEPLOYMENT.md).
 */
const visitor = new AsyncLocalStorage<{ ip: string | undefined }>();

const KEY = process.env.INTERNAL_API_KEY;
const NOINDEX = process.env.SITE_NOINDEX === "1";

export function visitorIpFrom(headers: Headers): string | undefined {
  const ip = headers.get("x-real-ip")?.trim();
  return ip && isIP(ip) ? ip : undefined;
}

/** Headers for a server-side api call: the visitor's IP plus the shared key that vouches for it. */
export function visitorHeaders(key: string | undefined = KEY): Record<string, string> {
  const ip = visitor.getStore()?.ip;
  return key && ip ? { "X-Visitor-IP": ip, "X-Internal-Key": key } : {};
}

export const requestMiddleware: MiddlewareFunction<Response> = async ({ request }, next) => {
  const res = await visitor.run({ ip: visitorIpFrom(request.headers) }, next);
  // Staging is never indexed: robots.txt disallows everything and every response says so too.
  if (NOINDEX) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
};

/** Runs `fn` as if rendering for `ip` (tests). */
export const withVisitor = <T,>(ip: string | undefined, fn: () => T) => visitor.run({ ip }, fn);
