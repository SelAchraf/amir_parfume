import type { ErrorRequestHandler, Request, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { notFound } from "../lib/errors.js";
import { toAppError } from "../lib/error-map.js";
import { logger } from "../lib/logger.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) =>
  next(notFound("Route introuvable"));

/**
 * The endpoint, never a value: Express has already unwound the mount prefixes by the time this handler runs
 * (`req.route` alone gives `/:id`), so the path is logged with every segment that is not a plain word masked
 * (`/api/v1/admin/blacklist/:x`). An id, a phone number or a slug with digits never reaches the log (server audit B9).
 */
const WORD = /^(v\d+|[a-z][a-z-]*(\.[a-z]+)?)$/;
const routeOf = (req: Request) =>
  (req.originalUrl.split("?")[0] ?? "")
    .split("/")
    .map((seg) => (seg === "" || WORD.test(seg) ? seg : ":x"))
    .join("/") || "(unmatched)";

/** While the database is down every request fails the same way: one line per 10 s, with how many were left out. */
const OUTAGE_WINDOW_MS = 10_000;
let outage = { loggedAt: 0, skipped: 0 };
export const resetOutageLog = () => {
  outage = { loggedAt: 0, skipped: 0 };
};

/**
 * One error shape for every route (error-handling audit, D-094):
 * `{ error: { code, message, fields?, details?, requestId } }`. `code` is stable and translated by the clients;
 * `message` is French, for logs and as a last resort; `fields` lists refused fields (`details` is the same list,
 * kept for one release for tabs opened before the deploy). Internals never leave the server.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = req.id ?? randomUUID();
  const e = toAppError(err);
  if (e.status >= 500) {
    const ctx = { requestId, method: req.method, route: routeOf(req), status: e.status, code: e.code, userId: req.auth?.user.id ?? null };
    const now = Date.now();
    if (e.code === "UNAVAILABLE" && now - outage.loggedAt < OUTAGE_WINDOW_MS) {
      outage.skipped++;
    } else {
      const cause = (err as { cause?: unknown } | null)?.cause;
      const skipped = e.code === "UNAVAILABLE" && outage.skipped ? { skippedSinceLast: outage.skipped } : {};
      if (e.code === "UNAVAILABLE") outage = { loggedAt: now, skipped: 0 };
      logger.error({ ...ctx, ...skipped, err: err instanceof Error ? err : new Error(String(err)), ...(cause ? { cause } : {}) }, "request failed");
    }
  }
  if (e.status === 503) res.setHeader("Retry-After", "5");
  // Rate limiters set their own; a refusal decided in a service (open orders, orders per phone) waits 10 min.
  if (e.status === 429 && !res.getHeader("Retry-After")) res.setHeader("Retry-After", "600");
  const fields = Array.isArray(e.details) && e.details.length ? e.details : undefined;
  res.status(e.status).json({ error: { code: e.code, message: e.message, ...(fields ? { fields, details: fields } : {}), requestId } });
};
