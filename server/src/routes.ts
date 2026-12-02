import { Router } from "express";
import { healthRouter } from "./modules/health/health.routes.js";

/**
 * Every /api/v1 route. Admin routes (Phase 3+) mount under /admin behind
 * requireSession + requirePermission — deny by default (SECURITY.md).
 */
export function apiRouter(): Router {
  const r = Router();
  r.use("/health", healthRouter);
  return r;
}
