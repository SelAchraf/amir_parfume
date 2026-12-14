import { randomBytes } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { audit } from "../../src/lib/audit.js";
import { hashPassword } from "../../src/lib/password.js";

/**
 * Owner recovery (`user:recover`, server shell only). Unlocks the account, makes it an active SUPER_ADMIN, sets
 * a new random password, signs out every session and turns 2FA fully off, so it can be enrolled again
 * (server audit B4: the key alone was cleared, which left « 2FA activée » with no way back). Creates the
 * account when it does not exist. Returns the password, to be printed once.
 */
export async function recoverOwner(prisma: PrismaClient, username: string, name = "Propriétaire") {
  const password = randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(password);
  const reset = { role: "SUPER_ADMIN", isActive: true, passwordHash, failedLogins: 0, lockedUntil: null, totpSecret: null, totpEnabledAt: null, totpLastStep: null } as const;
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({ where: { username }, create: { username, name, ...reset }, update: reset });
    const { count } = await tx.session.deleteMany({ where: { userId: user.id } });
    await audit(tx, { userId: user.id, action: "owner.recover", entity: "User", entityId: user.id, diff: { via: "cli" } });
    return { password, revoked: count };
  });
}
