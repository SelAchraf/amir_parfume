/**
 * Owner recovery — run on the server shell only (never exposed over HTTP).
 *   pnpm --filter server user:recover -- --username owner [--name "Full Name"]
 * Unlocks the account, ensures it is an active SUPER_ADMIN, sets a new random password
 * (printed once), and signs out every session. Creates the account if it does not exist.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createPrisma } from "../src/lib/prisma.js";
import { hashPassword } from "../src/lib/password.js";

// pnpm forwards a literal "--"; drop it.
const { values } = parseArgs({ args: process.argv.slice(2).filter((a) => a !== "--"), options: { username: { type: "string" }, name: { type: "string" } } });
const username = values.username?.trim().toLowerCase();
if (!username || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
  console.error("Usage: pnpm --filter server user:recover -- --username <identifiant> [--name <nom complet>]");
  process.exit(2);
}

const prisma = createPrisma();
const password = randomBytes(18).toString("base64url");
const passwordHash = await hashPassword(password);

try {
  const user = await prisma.user.upsert({
    where: { username },
    create: { username, name: values.name ?? "Propriétaire", role: "SUPER_ADMIN", passwordHash },
    update: { role: "SUPER_ADMIN", isActive: true, passwordHash, failedLogins: 0, lockedUntil: null, totpSecret: null },
  });
  const { count } = await prisma.session.deleteMany({ where: { userId: user.id } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "owner.recover", entity: "User", entityId: user.id, diff: { via: "cli" } } });
  console.warn(`Super-admin « ${username} » recovered. ${count} session(s) revoked. 2FA reset.`);
  console.warn(`Temporary password (shown once, change it after login): ${password}`);
} finally {
  await prisma.$disconnect();
}
