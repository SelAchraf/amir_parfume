import type { ErrorRequestHandler, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { AppError, notFound } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) =>
  next(notFound("Route introuvable"));

/** Generic messages for clients; details only in logs, with a request id to correlate. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = randomUUID();
  if (err instanceof AppError) {
    if (err.status >= 500) logger.error({ err, requestId, path: req.path }, "app error");
    res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message, details: err.details, requestId } });
    return;
  }
  const status =
    typeof err?.status === "number" && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) logger.error({ err, requestId, path: req.path }, "unhandled error");
  res.status(status).json({
    error: {
      code: status === 500 ? "INTERNAL" : "BAD_REQUEST",
      message: status === 500 ? "Une erreur est survenue" : "Requête invalide",
      requestId,
    },
  });
};
