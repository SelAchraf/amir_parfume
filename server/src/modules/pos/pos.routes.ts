import { Router } from "express";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { idParam, lookupQuery, saleSchema, salesQuery, searchQuery } from "./pos.schema.js";
import * as pos from "./pos.service.js";

export const posRouter = Router();

posRouter.get("/lookup", requirePermission("pos:use"), validate({ query: lookupQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await pos.lookup(String(req.query.code)));
});

posRouter.get("/search", requirePermission("pos:use"), validate({ query: searchQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json({ items: await pos.search(String(req.query.q)) });
});

posRouter.post("/sales", requirePermission("pos:use"), validate({ body: saleSchema }), async (req, res) => {
  res.status(201).json(await pos.sell(actor(req), req.body, req.ip));
});

posRouter.get("/sales", requirePermission("pos:use"), validate({ query: salesQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await pos.sales(actor(req), req.query as never));
});

posRouter.get("/sales/:id/receipt", requirePermission("pos:use"), validate({ params: idParam }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await pos.receipt(actor(req), String(req.params.id)));
});
