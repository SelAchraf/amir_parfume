import type { Role } from "../generated/prisma/client.js";
import { hashPassword } from "../lib/password.js";
import { prisma } from "../lib/prisma.js";

export const PASSWORD = "correct-horse-42-battery";
let hash: Promise<string> | undefined;

export async function createUser(role: Role, over: { email?: string; isActive?: boolean } = {}) {
  hash ??= hashPassword(PASSWORD);
  return prisma.user.create({
    data: {
      email: over.email ?? `${role.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}@test.dz`,
      name: role,
      role,
      isActive: over.isActive ?? true,
      passwordHash: await hash,
    },
  });
}
