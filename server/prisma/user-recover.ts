/**
 * Owner recovery — run on the server shell only (never exposed over HTTP).
 *   pnpm --filter server user:recover -- --username owner [--name "Full Name"]
 * Unlocks the account, ensures it is an active SUPER_ADMIN, sets a new random password
 * (printed once), and signs out every session. Creates the account if it does not exist.
 */
import { parseArgs } from "node:util";
import { createPrisma } from "../src/lib/prisma.js";
import { recoverOwner } from "./lib/recover-owner.js";

// pnpm forwards a literal "--"; drop it.
const { values } = parseArgs({ args: process.argv.slice(2).filter((a) => a !== "--"), options: { username: { type: "string" }, name: { type: "string" } } });
const username = values.username?.trim().toLowerCase();
if (!username || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
  console.error("Usage: pnpm --filter server user:recover -- --username <identifiant> [--name <nom complet>]");
  process.exit(2);
}

const prisma = createPrisma();
try {
  const { password, revoked } = await recoverOwner(prisma, username, values.name);
  console.warn(`Super-admin « ${username} » recovered. ${revoked} session(s) revoked. 2FA reset.`);
  console.warn(`Temporary password (shown once, change it after login): ${password}`);
} finally {
  await prisma.$disconnect();
}
