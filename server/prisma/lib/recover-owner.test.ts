import { beforeEach, describe, expect, it } from "vitest";
import { verifyPassword } from "../../src/lib/password.js";
import { prisma } from "../../src/lib/prisma.js";
import { sealKey } from "../../src/lib/totp.js";
import { resetDb } from "../../src/test/db.js";
import { createUser } from "../../src/test/users.js";
import { recoverOwner } from "./recover-owner.js";

beforeEach(resetDb);

describe("owner recovery (user:recover)", () => {
  it("unlocks, promotes, resets the password, signs out everywhere and turns 2FA fully off (server audit B4)", async () => {
    const u = await createUser("ADMIN");
    await prisma.user.update({
      where: { id: u.id },
      data: { isActive: false, failedLogins: 3, lockedUntil: new Date(Date.now() + 60_000), totpSecret: sealKey(Buffer.alloc(20, 1)), totpEnabledAt: new Date(), totpLastStep: 42 },
    });
    await prisma.session.create({ data: { userId: u.id, tokenHash: "h".repeat(64), csrfToken: "c", expiresAt: new Date(Date.now() + 60_000) } });

    const out = await recoverOwner(prisma, u.username);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row).toMatchObject({ role: "SUPER_ADMIN", isActive: true, failedLogins: 0, lockedUntil: null, totpSecret: null, totpEnabledAt: null, totpLastStep: null });
    expect(await verifyPassword(row.passwordHash, out.password)).toBe(true);
    expect(out.revoked).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "owner.recover", entityId: u.id } })).toBe(1);
  });

  it("creates the account when it does not exist", async () => {
    const out = await recoverOwner(prisma, "proprietaire", "Amir");
    expect(await prisma.user.findUniqueOrThrow({ where: { username: "proprietaire" } })).toMatchObject({ role: "SUPER_ADMIN", name: "Amir" });
    expect(out.revoked).toBe(0);
  });
});
