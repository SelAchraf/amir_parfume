import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { loginLimiter } from "../../middleware/rate-limit.js";
import { actor, clearAuthCookies, requireSession, SESSION_COOKIE, setAuthCookies } from "../../middleware/auth.js";
import { can, PERMISSIONS } from "../../lib/roles.js";
import { changePasswordSchema, loginSchema, totpDisableSchema, totpEnableSchema, totpSetupSchema } from "./auth.schema.js";
import { profileSchema } from "../users/users.schema.js";
import * as users from "../users/users.service.js";
import * as auth from "./auth.service.js";

export const authRouter = Router();

const me = (user: ReturnType<typeof actor>) => ({ ...user, permissions: PERMISSIONS.filter((p) => can(user.role, p)) });

authRouter.post("/login", loginLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { username, password, totp } = req.body as { username: string; password: string; totp?: string };
  const previous: unknown = req.cookies?.[SESSION_COOKIE];
  const result = await auth.login(username, password, {
    ip: req.ip,
    userAgent: req.get("user-agent"),
    previousToken: typeof previous === "string" ? previous : undefined,
    totp,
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
  const count = await auth.logoutEverywhere(actor(req).id, req.ip);
  clearAuthCookies(res);
  res.json({ revoked: count });
});

authRouter.get("/profile", requireSession, async (req, res) => {
  res.set("Cache-Control", "no-store").json(await users.profile(actor(req).id));
});

authRouter.patch("/profile", requireSession, validate({ body: profileSchema }), async (req, res) => {
  res.json(await users.updateProfile(actor(req), req.auth?.sessionId ?? "", req.body, req.ip));
});

// Checks the current password, so it shares the login limiter like the 2FA routes below (server audit B6).
authRouter.post("/password", requireSession, loginLimiter, validate({ body: changePasswordSchema }), async (req, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  await auth.changePassword(actor(req).id, currentPassword, newPassword, req.auth?.sessionId ?? "", req.ip);
  res.status(204).end();
});

// 2FA self-service. Password-checking endpoints share the login limiter (password guessing).
authRouter.post("/totp/setup", requireSession, loginLimiter, validate({ body: totpSetupSchema }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await auth.totpSetup(actor(req).id, (req.body as { password: string }).password));
});

authRouter.post("/totp/enable", requireSession, loginLimiter, validate({ body: totpEnableSchema }), async (req, res) => {
  await auth.totpEnable(actor(req).id, (req.body as { code: string }).code, req.ip);
  res.status(204).end();
});

authRouter.post("/totp/disable", requireSession, loginLimiter, validate({ body: totpDisableSchema }), async (req, res) => {
  const { password, code } = req.body as { password: string; code: string };
  await auth.totpDisable(actor(req).id, password, code, req.ip);
  res.status(204).end();
});
