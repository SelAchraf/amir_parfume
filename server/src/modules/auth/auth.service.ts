import { AppError } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { prisma } from "../../lib/prisma.js";
import { hashToken, newToken } from "../../lib/tokens.js";
import { ABSOLUTE_MS } from "../../middleware/auth.js";

export const MAX_FAILED = 5;
export const LOCK_MS = 15 * 60_000;

/** Same message for unknown username, wrong password, disabled or locked account: no user enumeration. */
const invalid = () => new AppError(401, "INVALID_CREDENTIALS", "Identifiant ou mot de passe incorrect");

// Verifying against a real hash when the user is unknown keeps response times similar.
let dummyHash: Promise<string> | undefined;
const getDummy = () => (dummyHash ??= hashPassword("not-a-real-password-0000"));

export async function login(username: string, password: string, meta: { ip?: string; userAgent?: string; previousToken?: string }) {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    await verifyPassword(await getDummy(), password);
    throw invalid();
  }
  const now = Date.now();
  if (user.lockedUntil && user.lockedUntil.getTime() > now) throw invalid();

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok || !user.isActive) {
    // A lock that has expired starts a fresh count.
    const failures = (user.lockedUntil ? 0 : user.failedLogins) + 1;
    const lock = failures >= MAX_FAILED;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: lock ? 0 : failures, lockedUntil: lock ? new Date(now + LOCK_MS) : null },
    });
    if (lock) await audit(prisma, { userId: user.id, action: "auth.locked", entity: "User", entityId: user.id, ip: meta.ip });
    throw invalid();
  }

  const token = newToken();
  const csrfToken = newToken();
  const expiresAt = new Date(now + ABSOLUTE_MS);
  await prisma.$transaction(async (tx) => {
    // Rotation: a session cookie presented at login is discarded.
    if (meta.previousToken) await tx.session.deleteMany({ where: { tokenHash: hashToken(meta.previousToken) } });
    await tx.session.create({
      data: { userId: user.id, tokenHash: hashToken(token), csrfToken, expiresAt, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 300) },
    });
    await tx.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date(now) } });
    await audit(tx, { userId: user.id, action: "auth.login", entity: "User", entityId: user.id, ip: meta.ip });
  });
  return { token, csrfToken, expiresAt, user: { id: user.id, username: user.username, name: user.name, role: user.role } };
}

export async function logout(sessionId: string) {
  await prisma.session.deleteMany({ where: { id: sessionId } });
}

export async function logoutEverywhere(userId: string) {
  const { count } = await prisma.session.deleteMany({ where: { userId } });
  return count;
}

export async function changePassword(userId: string, current: string, next: string, keepSessionId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(user.passwordHash, current))) throw new AppError(400, "BAD_PASSWORD", "Mot de passe actuel incorrect");
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } }),
    // Other devices are signed out after a password change.
    prisma.session.deleteMany({ where: { userId, id: { not: keepSessionId } } }),
    prisma.auditLog.create({ data: { userId, action: "auth.password_changed", entity: "User", entityId: userId } }),
  ]);
}
