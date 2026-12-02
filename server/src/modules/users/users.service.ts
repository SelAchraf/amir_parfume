import { randomBytes } from "node:crypto";
import type { Role } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { AppError, conflict, forbidden, notFound } from "../../lib/errors.js";
import { paged, skipTake, type PageQuery } from "../../lib/pagination.js";
import { hashPassword } from "../../lib/password.js";
import { prisma } from "../../lib/prisma.js";
import { canManageRole } from "../../lib/roles.js";
import type { AuthUser } from "../../middleware/auth.js";

const publicUser = { id: true, email: true, name: true, role: true, isActive: true, lastLoginAt: true, lockedUntil: true, createdAt: true } as const;

export function list() {
  return prisma.user.findMany({ select: publicUser, orderBy: [{ isActive: "desc" }, { role: "asc" }, { name: "asc" }] });
}

export async function create(by: AuthUser, input: { email: string; name: string; role: Role; password: string }, ip?: string) {
  if (!canManageRole(by.role, input.role)) throw forbidden();
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw conflict("Cet email est déjà utilisé");
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email: input.email, name: input.name, role: input.role, passwordHash: await hashPassword(input.password) },
      select: publicUser,
    });
    await audit(tx, { userId: by.id, action: "user.create", entity: "User", entityId: user.id, diff: { role: input.role, email: input.email }, ip });
    return user;
  });
}

async function loadManageable(by: AuthUser, id: string) {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw notFound("Utilisateur introuvable");
  if (!canManageRole(by.role, target.role)) throw forbidden();
  return target;
}

export async function update(by: AuthUser, id: string, input: { name?: string; role?: Role; isActive?: boolean }, ip?: string) {
  const target = await loadManageable(by, id);
  if (input.role && !canManageRole(by.role, input.role)) throw forbidden();
  if (id === by.id && (input.role !== undefined || input.isActive === false)) {
    throw new AppError(400, "SELF_CHANGE", "Vous ne pouvez pas modifier votre propre rôle ni vous désactiver");
  }
  // Never leave the shop without an active super-admin.
  const losesSuper = target.role === "SUPER_ADMIN" && ((input.role && input.role !== "SUPER_ADMIN") || input.isActive === false);
  if (losesSuper && (await prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true, id: { not: id } } })) === 0) {
    throw new AppError(400, "LAST_SUPER_ADMIN", "Il doit rester au moins un super-admin actif");
  }
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({ where: { id }, data: input, select: publicUser });
    if (input.role !== undefined || input.isActive === false) await tx.session.deleteMany({ where: { userId: id } });
    await audit(tx, { userId: by.id, action: "user.update", entity: "User", entityId: id, diff: diffOf(target, input), ip });
    return user;
  });
}

/** Sets a random temporary password (returned once), unlocks the account and signs it out everywhere. */
export async function resetPassword(by: AuthUser, id: string, ip?: string) {
  await loadManageable(by, id);
  const temporary = randomBytes(12).toString("base64url");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(temporary), failedLogins: 0, lockedUntil: null } });
    await tx.session.deleteMany({ where: { userId: id } });
    await audit(tx, { userId: by.id, action: "user.reset_password", entity: "User", entityId: id, ip });
  });
  return temporary;
}

export async function auditLog(q: PageQuery & { userId?: string; entity?: string; entityId?: string }) {
  const where = { userId: q.userId, entity: q.entity, entityId: q.entityId };
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, ...skipTake(q), include: { user: { select: { name: true } } } }),
    prisma.auditLog.count({ where }),
  ]);
  return paged(items, total, q);
}
