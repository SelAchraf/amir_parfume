import { rateLimit, type Options } from "express-rate-limit";
import { env } from "../config/env.js";
import { tooMany } from "../lib/errors.js";

const make = (opts: Partial<Options>) =>
  rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_req, _res, next) => next(tooMany()),
    ...opts,
  });

/** 10 login attempts per 15 min per IP (on top of the per-account lockout). */
export const loginLimiter = make({ windowMs: 15 * 60_000, limit: 10 });
/** General ceiling for authenticated admin traffic. */
export const adminLimiter = make({ windowMs: 60_000, limit: 300 });
