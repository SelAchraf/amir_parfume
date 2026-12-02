import { Router } from "express";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { statsQuery } from "./dashboard.schema.js";
import * as dashboard from "./dashboard.service.js";

export const dashboardRouter = Router();

/** Admins see the whole shop; a vendeur gets their own counter sales only (scoped in the service). */
dashboardRouter.get("/stats", requirePermission("dashboard:read", "dashboard:read_own"), validate({ query: statsQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await dashboard.stats(actor(req), req.query as never));
});
