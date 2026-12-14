import { AppError } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { logger } from "../../lib/logger.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { prisma } from "../../lib/prisma.js";
import { hashToken, newToken } from "../../lib/tokens.js";
import { base32Encode, newTotpKey, openKey, otpauthUri, sealKey, verifyTotp } from "../../lib/totp.js";
import { ABSOLUTE_MS } from "../../middleware/auth.js";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60_000;

/** Same message for unknown username, wrong password, disabled or locked account: no user enumeration. */
const invalid = () => new AppError(401, "INVALID_CREDENTIALS", "Identifiant ou mot de passe incorrect");

// Verifying against a real hash when the user is unknown keeps response times similar.
let dummyHash: Promise<string> | undefined;
const getDummy = () => (dummyHash ??= hashPassword("not-a-real-password-0000"));

/** Password right, 2FA on, no code sent: the login form then asks for the 6-digit code (D-049). */
const totpRequired = () => new AppError(401, "TOTP_REQUIRED", "Code de vérification requis");
const totpInvalid = () => new AppError(401, "TOTP_INVALID", "Code de vérification incorrect");

/**
 * One line per failed sign-in, for alerting (OWASP A09). Never the typed username (people type
 * passwords into it) or the password: only the account id when known, the reason and the IP.
 */
const logFailure = (reason: "unknown_user" | "locked" | "bad_password" | "inactive" | "bad_totp", ip?: string, userId?: string) =>
  logger.warn({ event: "auth.login_failed", reason, userId, ip }, "login failed");

export async function login(
  username: string,
  password: string,
  meta: { ip?: string; userAgent?: string; previousToken?: string; totp?: string },
) {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    await verifyPassword(await getDummy(), password);
    logFailure("unknown_user", meta.ip);
    throw invalid();
  }
  const now = Date.now();
  if (user.lockedUntil && user.lockedUntil.getTime() > now) {
    logFailure("locked", meta.ip, user.id);
    throw invalid();
  }

  const fail = async (error: AppError) => {
    // One atomic count per failure, so attempts sent at the same time all count (server audit B3). A lock that
    // has expired starts a fresh count: the reset is guarded on the lock read, so only one request makes it.
    // Wrong 2FA codes count like wrong passwords.
    if (user.lockedUntil) await prisma.user.updateMany({ where: { id: user.id, lockedUntil: user.lockedUntil }, data: { failedLogins: 0, lockedUntil: null } });
    const row = await prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
    if (row.failedLogins >= MAX_FAILED) {
      const locked = await prisma.user.updateMany({
        where: { id: user.id, failedLogins: { gte: MAX_FAILED } },
        data: { failedLogins: 0, lockedUntil: new Date(now + LOCK_MS) },
      });
      if (locked.count) await audit(prisma, { userId: user.id, action: "auth.locked", entity: "User", entityId: user.id, ip: meta.ip });
    }
    return error;
  };

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok || !user.isActive) {
    logFailure(ok ? "inactive" : "bad_password", meta.ip, user.id);
    throw await fail(invalid());
  }

  let totpStep: number | null = null;
  if (user.totpEnabledAt && user.totpSecret) {
    if (!meta.totp) throw totpRequired();
    totpStep = verifyTotp(openKey(user.totpSecret), meta.totp, { now, lastStep: user.totpLastStep });
    if (totpStep === null) {
      logFailure("bad_totp", meta.ip, user.id);
      throw await fail(totpInvalid());
    }
  }

  const token = newToken();
  const csrfToken = newToken();
  const expiresAt = new Date(now + ABSOLUTE_MS);
  await prisma.$transaction(async (tx) => {
    if (totpStep !== null) {
      // Conditional write: two logins racing with the same code cannot both pass.
      const { count } = await tx.user.updateMany({
        where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: totpStep } }] },
        data: { totpLastStep: totpStep },
      });
      if (count === 0) throw totpInvalid();
    }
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

/** « Déconnecter partout » leaves a trace in the activity log (security audit S13). */
export async function logoutEverywhere(userId: string, ip?: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.session.deleteMany({ where: { userId } });
    await audit(tx, { userId, action: "auth.logout_all", entity: "User", entityId: userId, diff: { revoked: count }, ip });
    return count;
  });
}

export async function changePassword(userId: string, current: string, next: string, keepSessionId: string, ip?: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(user.passwordHash, current))) throw new AppError(400, "BAD_PASSWORD", "Mot de passe actuel incorrect");
  const passwordHash = await hashPassword(next);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    // Other devices are signed out after a password change.
    await tx.session.deleteMany({ where: { userId, id: { not: keepSessionId } } });
    await audit(tx, { userId, action: "auth.password_changed", entity: "User", entityId: userId, ip });
  });
}

// ───────── Optional TOTP 2FA (D-049): self-service from « Mon compte » ─────────

async function checkPassword(userId: string, password: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(user.passwordHash, password))) throw new AppError(400, "BAD_PASSWORD", "Mot de passe incorrect");
  return user;
}

/** Step 1: a new key, kept pending (2FA stays off) until a code from the app confirms it. */
export async function totpSetup(userId: string, password: string) {
  const user = await checkPassword(userId, password);
  if (user.totpEnabledAt) throw new AppError(409, "TOTP_ALREADY_ON", "La validation en deux étapes est déjà activée");
  const key = newTotpKey();
  await prisma.user.update({ where: { id: userId }, data: { totpSecret: sealKey(key), totpLastStep: null } });
  return { secret: base32Encode(key), uri: otpauthUri(key, user.username) };
}

/** Step 2: the first code proves the app holds the key. */
export async function totpEnable(userId: string, code: string, ip?: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.totpEnabledAt) throw new AppError(409, "TOTP_ALREADY_ON", "La validation en deux étapes est déjà activée");
  if (!user.totpSecret) throw new AppError(400, "TOTP_NOT_SET_UP", "Recommencez la configuration");
  const step = verifyTotp(openKey(user.totpSecret), code);
  if (step === null) throw new AppError(400, "TOTP_INVALID", "Code incorrect. Vérifiez l'heure du téléphone et réessayez.");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { totpEnabledAt: new Date(), totpLastStep: step } });
    await audit(tx, { userId, action: "auth.totp_enabled", entity: "User", entityId: userId, ip });
  });
}

/** Turning it off needs the password and a current code: a stolen session alone cannot. */
export async function totpDisable(userId: string, password: string, code: string, ip?: string) {
  const user = await checkPassword(userId, password);
  if (!user.totpEnabledAt || !user.totpSecret) throw new AppError(409, "TOTP_OFF", "La validation en deux étapes n'est pas activée");
  if (verifyTotp(openKey(user.totpSecret), code, { lastStep: user.totpLastStep }) === null) {
    throw new AppError(400, "TOTP_INVALID", "Code incorrect");
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null } });
    await audit(tx, { userId, action: "auth.totp_disabled", entity: "User", entityId: userId, ip });
  });
}
