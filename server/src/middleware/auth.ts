import type { Request, RequestHandler, Response } from "express";
import type { Role } from "../generated/prisma/client.js";
import { env } from "../config/env.js";
import { AppError, forbidden, unauthorized } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { can, type Permission } from "../lib/roles.js";
import { hashToken, safeEqual } from "../lib/tokens.js";

const SECURE = env.NODE_ENV === "production";
/** __Host- prefix requires Secure, so it is only used in production (HTTPS). */
export const SESSION_COOKIE = SECURE ? "__Host-amir_sid" : "amir_sid";
export const CSRF_COOKIE = SECURE ? "__Host-amir_csrf" : "amir_csrf";
export const CSRF_HEADER = "x-csrf-token";

export const IDLE_MS = 12 * 60 * 60_000;
export const ABSOLUTE_MS = 7 * 24 * 60 * 60_000;

export type AuthUser = { id: string; username: string; name: string; role: Role };
export type AuthContext = { user: AuthUser; sessionId: string; csrfToken: string };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function setAuthCookies(res: Response, token: string, csrf: string, expires: Date) {
  const base = { secure: SECURE, sameSite: "strict" as const, path: "/", expires };
  res.cookie(SESSION_COOKIE, token, { ...base, httpOnly: true });
  // Readable by the admin app, echoed back in X-CSRF-Token (double submit).
  res.cookie(CSRF_COOKIE, csrf, { ...base, httpOnly: false });
}

export function clearAuthCookies(res: Response) {
  const base = { secure: SECURE, sameSite: "strict" as const, path: "/" };
  res.clearCookie(SESSION_COOKIE, { ...base, httpOnly: true });
  res.clearCookie(CSRF_COOKIE, base);
}

/** Resolves the session cookie into req.auth (sliding idle expiry, hard absolute expiry). Never throws. */
export const loadSession: RequestHandler = async (req, res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || token.length < 20) return next();
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, username: true, name: true, role: true, isActive: true } } },
  });
  const now = Date.now();
  if (!session || session.expiresAt.getTime() <= now || !session.user.isActive || now - session.lastSeenAt.getTime() > IDLE_MS) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    clearAuthCookies(res);
    return next();
  }
  // Touch at most once a minute to keep writes cheap.
  if (now - session.lastSeenAt.getTime() > 60_000) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } });
  }
  const { isActive: _a, ...user } = session.user;
  req.auth = { user, sessionId: session.id, csrfToken: session.csrfToken };
  next();
};

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** 401 without a session; on unsafe methods also verifies the CSRF double-submit token. */
export const requireSession: RequestHandler = (req, _res, next) => {
  if (!req.auth) return next(unauthorized());
  if (!SAFE.has(req.method)) {
    const header = req.get(CSRF_HEADER) ?? "";
    // Its own code: the admin retries once with the fresh cookie instead of saying « Accès refusé » (D-092).
    if (!safeEqual(header, req.auth.csrfToken)) return next(new AppError(403, "CSRF", "Session renouvelée : réessayez"));
  }
  next();
};

/** Marker so tests can prove every admin route declares a permission. */
export const PERMISSION_GUARD = Symbol("permission-guard");
type Guard = RequestHandler & { [PERMISSION_GUARD]: Permission[] };

/** Allows the request if the role has ANY of the given permissions. */
export function requirePermission(...perms: [Permission, ...Permission[]]): RequestHandler {
  const guard = ((req: Request, _res, next) => {
    const role = req.auth?.user.role;
    if (!role) return next(unauthorized());
    if (!perms.some((p) => can(role, p))) return next(forbidden());
    next();
  }) as Guard;
  guard[PERMISSION_GUARD] = perms;
  return guard;
}

export const actor = (req: Request): AuthUser => {
  if (!req.auth) throw unauthorized();
  return req.auth.user;
};
