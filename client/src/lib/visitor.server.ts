import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { MiddlewareFunction } from "react-router";
import { canonicalPath } from "./canonical-path";

/**
 * Who the web server is rendering for (D-050). SSR loaders call the api from this process's
 * own address, so without this every shopper would share one browse rate limit. The trusted
 * proxy in front (nginx in production, Vercel on staging) overwrites `X-Real-IP` with the peer
 * address; the web port is never reachable directly (DEPLOYMENT.md).
 */
const visitor = new AsyncLocalStorage<{ ip: string | undefined; requestId?: string }>();

const KEY = process.env.INTERNAL_API_KEY;
const NOINDEX = process.env.SITE_NOINDEX === "1";

export function visitorIpFrom(headers: Headers): string | undefined {
  const ip = headers.get("x-real-ip")?.trim();
  return ip && isIP(ip) ? ip : undefined;
}

/** nginx sets `X-Request-Id` ($request_id); without it (dev, tests) the page makes its own. Anything malformed is replaced. */
export function requestIdFrom(headers: Headers): string {
  const given = headers.get("x-request-id");
  return given && /^[A-Za-z0-9-]{8,64}$/.test(given) ? given : randomUUID();
}

/** The id of the page being rendered, for the error page and the web log (D-094). */
export const currentRequestId = () => visitor.getStore()?.requestId;

/**
 * Headers for a server-side api call: the visitor's IP plus the shared key that vouches for it, and the page's
 * request id, so one id names the page in the web log and its api calls in the api log (audit E13).
 */
export function visitorHeaders(key: string | undefined = KEY): Record<string, string> {
  const store = visitor.getStore();
  const ip = store?.ip;
  return { ...(key && ip ? { "X-Visitor-IP": ip, "X-Internal-Key": key } : {}), ...(store?.requestId ? { "X-Request-Id": store.requestId } : {}) };
}

export const requestMiddleware: MiddlewareFunction<Response> = async ({ request }, next) => {
  // One address per page: uppercase or a trailing slash answers 301 to the canonical path (SEO audit G1, G2).
  const url = new URL(request.url);
  const canonical = canonicalPath(url.pathname);
  if (canonical && (request.method === "GET" || request.method === "HEAD")) {
    return new Response(null, { status: 301, headers: { Location: `${canonical}${url.search}`, "Cache-Control": "public, max-age=3600" } });
  }
  const requestId = requestIdFrom(request.headers);
  const res = await visitor.run({ ip: visitorIpFrom(request.headers), requestId }, next);
  res.headers.set("X-Request-Id", requestId);
  // Staging is never indexed: robots.txt disallows everything and every response says so too.
  if (NOINDEX) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
};

/** Runs `fn` as if rendering for `ip` (tests). */
export const withVisitor = <T,>(ip: string | undefined, fn: () => T) => visitor.run({ ip }, fn);
