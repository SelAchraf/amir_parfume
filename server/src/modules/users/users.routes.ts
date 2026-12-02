import { Router } from "express";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { auditQuery, createUserSchema, idParam, updateUserSchema } from "./users.schema.js";
import * as users from "./users.service.js";

export const usersRouter = Router();

usersRouter.get("/", requirePermission("users:read"), async (_req, res) => {
  res.json({ items: await users.list() });
});

usersRouter.post("/", requirePermission("users:write"), validate({ body: createUserSchema }), async (req, res) => {
  res.status(201).json(await users.create(actor(req), req.body, req.ip));
});

usersRouter.patch("/:id", requirePermission("users:write"), validate({ params: idParam, body: updateUserSchema }), async (req, res) => {
  res.json(await users.update(actor(req), String(req.params.id), req.body, req.ip));
});

usersRouter.post("/:id/reset-password", requirePermission("users:write"), validate({ params: idParam }), async (req, res) => {
  res.set("Cache-Control", "no-store").json({ temporaryPassword: await users.resetPassword(actor(req), String(req.params.id), req.ip) });
});

usersRouter.post("/:id/reset-2fa", requirePermission("users:write"), validate({ params: idParam }), async (req, res) => {
  await users.resetTotp(actor(req), String(req.params.id), req.ip);
  res.status(204).end();
});

export const auditRouter = Router();

auditRouter.get("/", requirePermission("audit:read"), validate({ query: auditQuery }), async (req, res) => {
  res.json(await users.auditLog(req.query as never));
});
