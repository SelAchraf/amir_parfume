import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** One id per request, in the logs, the `X-Request-Id` response header and every error body (audit E13). */
      id: string;
    }
  }
}

/** nginx sets `X-Request-Id` ($request_id) and the web forwards its own on SSR calls; anything malformed is replaced. */
const WELL_FORMED = /^[A-Za-z0-9-]{8,64}$/;

export const requestId: RequestHandler = (req, res, next) => {
  const given = req.get("x-request-id");
  req.id = given && WELL_FORMED.test(given) ? given : randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
};
