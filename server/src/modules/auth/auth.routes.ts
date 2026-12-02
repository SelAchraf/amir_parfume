import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { loginLimiter } from "../../middleware/rate-limit.js";
import { actor, clearAuthCookies, requireSession, SESSION_COOKIE, setAuthCookies } from "../../middleware/auth.js";
import { can, PERMISSIONS } from "../../lib/roles.js";
import { changePasswordSchema, loginSchema } from "./auth.schema.js";
import { profileSchema } from "../users/users.schema.js";
import * as users from "../users/users.service.js";
import * as auth from "./auth.service.js";

export const authRouter = Router();

const me = (user: ReturnType<typeof actor>) => ({ ...user, permissions: PERMISSIONS.filter((p) => can(user.role, p)) });

authRouter.post("/login", loginLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { username, password } = req.body as { username: string; password: string };
  const previous: unknown = req.cookies?.[SESSION_COOKIE];
  const result = await auth.login(username, password, {
    ip: req.ip,
    userAgent: req.get("user-agent"),
    previousToken: typeof previous === "string" ? previous : undefined,
  });
  setAuthCookies(res, result.token, result.csrfToken, result.expiresAt);
  res.json({ user: me(result.user), csrfToken: result.csrfToken });
});

authRouter.get("/me", requireSession, (req, res) => {
  res.set("Cache-Control", "no-store").json({ user: me(actor(req)), csrfToken: req.auth?.csrfToken });
});

authRouter.post("/logout", requireSession, async (req, res) => {
  if (req.auth) await auth.logout(req.auth.sessionId);
  clearAuthCookies(res);
  res.status(204).end();
});

authRouter.post("/logout-all", requireSession, async (req, res) => {
  const count = await auth.logoutEverywhere(actor(req).id);
  clearAuthCookies(res);
  res.json({ revoked: count });
});

authRouter.get("/profile", requireSession, async (req, res) => {
  res.set("Cache-Control", "no-store").json(await users.profile(actor(req).id));
});

authRouter.patch("/profile", requireSession, validate({ body: profileSchema }), async (req, res) => {
  res.json(await users.updateProfile(actor(req).id, req.body, req.ip));
});

authRouter.post("/password", requireSession, validate({ body: changePasswordSchema }), async (req, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  await auth.changePassword(actor(req).id, currentPassword, newPassword, req.auth?.sessionId ?? "");
  res.status(204).end();
});
