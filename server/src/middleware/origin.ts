import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { forbidden } from "../lib/errors.js";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Unsafe requests must come from one of our origins (defence in depth next to SameSite=Strict + CSRF token).
 * Requests without Origin (curl, server-to-server) are allowed through; they carry no browser cookies by default.
 */
export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  if (SAFE.has(req.method)) return next();
  const origin = req.get("origin");
  if (!origin) return next();
  const own = `${req.protocol}://${req.get("host")}`;
  if (origin === own || env.CORS_ORIGINS.includes(origin)) return next();
  next(forbidden());
};
