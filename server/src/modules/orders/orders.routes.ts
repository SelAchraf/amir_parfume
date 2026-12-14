import { Router, type Response } from "express";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  blacklistListQuery, blacklistParam, blacklistSchema, callSchema, csvExportQuery, detailsSchema, exportQuery, idParam, itemsSchema, orderListQuery, statusSchema,
  type OrderFilters,
} from "./orders.schema.js";
import { exportOrders, type ExportResult } from "./orders.export.js";
import * as orders from "./orders.service.js";

export const ordersRouter = Router();

ordersRouter.get("/", requirePermission("orders:read"), validate({ query: orderListQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await orders.list(req.query as never, actor(req)));
});

ordersRouter.get("/pulse", requirePermission("orders:read"), async (_req, res) => {
  res.set("Cache-Control", "no-store").json(await orders.pulse());
});

// Customer data leaves the system here: admins only, and every export is audited (D-066).
function sendExport(res: Response, out: ExportResult) {
  res
    .set("Cache-Control", "no-store")
    .set("Content-Type", out.contentType)
    .set("Content-Disposition", `attachment; filename="${out.filename}"`)
    .set("X-Export-Count", String(out.count))
    .set("X-Export-Truncated", String(out.truncated))
    .send(out.body);
}

ordersRouter.get("/export.xlsx", requirePermission("orders:write"), validate({ query: exportQuery }), async (req, res) => {
  sendExport(res, await exportOrders("xlsx", req.query as unknown as OrderFilters, {}, actor(req), req.ip));
});

ordersRouter.get("/export.csv", requirePermission("orders:write"), validate({ query: csvExportQuery }), async (req, res) => {
  const { lines, ...filters } = req.query as unknown as OrderFilters & { lines?: "true" | "false" };
  sendExport(res, await exportOrders("csv", filters, { lines: lines === "true" }, actor(req), req.ip));
});

ordersRouter.get("/:id", requirePermission("orders:read"), validate({ params: idParam }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await orders.detail(String(req.params.id), actor(req)));
});

// Vendeurs may confirm or cancel (D-015); the service refuses any other move for them.
ordersRouter.post("/:id/status", requirePermission("orders:confirm", "orders:write"), validate({ params: idParam, body: statusSchema }), async (req, res) => {
  res.json(await orders.changeStatus(actor(req), String(req.params.id), req.body, req.ip));
});

ordersRouter.post("/:id/calls", requirePermission("orders:confirm", "orders:write"), validate({ params: idParam, body: callSchema }), async (req, res) => {
  res.status(201).json(await orders.logCall(actor(req), String(req.params.id), req.body, req.ip));
});

ordersRouter.patch("/:id", requirePermission("orders:write"), validate({ params: idParam, body: detailsSchema }), async (req, res) => {
  res.json(await orders.updateDetails(actor(req), String(req.params.id), req.body, req.ip));
});

ordersRouter.put("/:id/items", requirePermission("orders:write"), validate({ params: idParam, body: itemsSchema }), async (req, res) => {
  res.json(await orders.updateItems(actor(req), String(req.params.id), req.body.items, req.ip));
});

export const blacklistRouter = Router();

blacklistRouter.get("/", requirePermission("orders:write"), validate({ query: blacklistListQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await orders.blacklist.list(req.query as never));
});

blacklistRouter.post("/", requirePermission("orders:write"), validate({ body: blacklistSchema }), async (req, res) => {
  res.status(201).json(await orders.blacklist.add(actor(req), req.body.phone, req.body.reason, req.ip));
});

blacklistRouter.delete("/:phone", requirePermission("orders:write"), validate({ params: blacklistParam }), async (req, res) => {
  await orders.blacklist.remove(actor(req), String(req.params.phone), req.ip);
  res.status(204).end();
});
