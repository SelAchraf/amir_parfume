/**
 * Owner recovery — run on the server shell only (never exposed over HTTP).
 *   pnpm --filter server user:recover -- --email owner@example.com
 * Unlocks the account, ensures it is an active SUPER_ADMIN, sets a new random password
 * (printed once), and signs out every session. Creates the account if it does not exist.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createPrisma } from "../src/lib/prisma.js";
import { hashPassword } from "../src/lib/password.js";

// pnpm forwards a literal "--"; drop it.
const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: { email: { type: "string" }, name: { type: "string" } },
});
if (!values.email) {
  console.error("Usage: pnpm --filter server user:recover -- --email <email> [--name <name>]");
  process.exit(2);
}

const prisma = createPrisma();
const email = values.email.toLowerCase();
const password = randomBytes(18).toString("base64url");
const passwordHash = await hashPassword(password);

try {
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name: values.name ?? "Propriétaire", role: "SUPER_ADMIN", passwordHash },
    update: {
      role: "SUPER_ADMIN",
      isActive: true,
      passwordHash,
      failedLogins: 0,
      lockedUntil: null,
      totpSecret: null,
    },
  });
  const { count } = await prisma.session.deleteMany({ where: { userId: user.id } });
  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "owner.recover",
      entity: "User",
      entityId: user.id,
      diff: { via: "cli" },
    },
  });
  console.warn(`Super-admin ${email} recovered. ${count} session(s) revoked. 2FA reset.`);
  console.warn(`Temporary password (shown once, change it after login): ${password}`);
} finally {
  await prisma.$disconnect();
}
