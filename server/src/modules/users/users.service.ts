import type { Prisma, Role } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { AppError, fieldError, forbidden, notFound } from "../../lib/errors.js";
import { addDays, startOfDay } from "../../lib/days.js";
import { paged, skipTake } from "../../lib/pagination.js";
import { hashPassword } from "../../lib/password.js";
import { prisma } from "../../lib/prisma.js";
import { canManageRole } from "../../lib/roles.js";
import type { AuthUser } from "../../middleware/auth.js";
import type { AuditQuery } from "./users.schema.js";

const publicUser = { id: true, username: true, name: true, email: true, phone: true, role: true, isActive: true, lastLoginAt: true, lockedUntil: true, totpEnabledAt: true, createdAt: true } as const;

export function list() {
  return prisma.user.findMany({ select: publicUser, orderBy: [{ isActive: "desc" }, { role: "asc" }, { name: "asc" }] });
}

type Contact = { email?: string | null; phone?: string | null };

async function assertFree(input: { username?: string; email?: string | null }, exceptId?: string) {
  const not = exceptId ? { NOT: { id: exceptId } } : {};
  if (input.username && (await prisma.user.count({ where: { username: input.username, ...not } }))) throw fieldError(409, "USERNAME_TAKEN", "body.username", "Cet identifiant est déjà pris");
  if (input.email && (await prisma.user.count({ where: { email: input.email, ...not } }))) throw fieldError(409, "EMAIL_TAKEN", "body.email", "Cet email est déjà utilisé par un autre compte");
}

export async function create(by: AuthUser, input: { username: string; name: string; role: Role; password: string } & Contact, ip?: string) {
  if (!canManageRole(by.role, input.role)) throw forbidden();
  await assertFree(input);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        username: input.username, name: input.name, email: input.email ?? null, phone: input.phone ?? null,
        role: input.role, passwordHash: await hashPassword(input.password),
      },
      select: publicUser,
    });
    await audit(tx, { userId: by.id, action: "user.create", entity: "User", entityId: user.id, diff: { role: input.role, username: input.username }, ip });
    return user;
  });
}

/** Login names are the super-admin's to change: their own (Mon compte) and everyone else's. */
function assertMayRename(by: AuthUser, current: string, next: string | undefined) {
  if (next !== undefined && next !== current && by.role !== "SUPER_ADMIN") {
    throw new AppError(403, "USERNAME_SUPER_ADMIN", "Seul le super-admin peut changer un identifiant de connexion");
  }
}

/** An admin's password and 2FA are reset only by the super-admin, so one admin cannot take over another (security audit S11). */
function assertMayResetCredentials(by: AuthUser, targetRole: Role) {
  if (targetRole !== "VENDEUR" && by.role !== "SUPER_ADMIN") {
    throw new AppError(403, "CREDENTIALS_SUPER_ADMIN", "Seul le super-admin peut réinitialiser le mot de passe ou la 2FA d'un administrateur");
  }
}

async function loadManageable(by: AuthUser, id: string) {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw notFound("Utilisateur introuvable");
  if (!canManageRole(by.role, target.role)) throw forbidden();
  return target;
}

type UserUpdate = { username?: string; name?: string; role?: Role; isActive?: boolean; password?: string } & Contact;

/** A new password also unlocks the account. It is never written to the audit diff, only the fact that it changed. */
export async function update(by: AuthUser, id: string, { password, ...input }: UserUpdate, ip?: string) {
  const target = await loadManageable(by, id);
  assertMayRename(by, target.username, input.username);
  await assertFree(input, id);
  if (input.role && !canManageRole(by.role, input.role)) throw forbidden();
  if (id === by.id && (input.role !== undefined || input.isActive === false)) {
    throw new AppError(400, "SELF_CHANGE", "Vous ne pouvez pas modifier votre propre rôle ni vous désactiver");
  }
  // Your own password is changed from « Mon compte », where the current one is asked.
  if (id === by.id && password !== undefined) {
    throw new AppError(400, "SELF_CHANGE", "Changez votre propre mot de passe depuis « Mon compte »");
  }
  if (password !== undefined) assertMayResetCredentials(by, target.role);
  // Never leave the shop without an active super-admin.
  const losesSuper = target.role === "SUPER_ADMIN" && ((input.role && input.role !== "SUPER_ADMIN") || input.isActive === false);
  if (losesSuper && (await prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true, id: { not: id } } })) === 0) {
    throw new AppError(400, "LAST_SUPER_ADMIN", "Il doit rester au moins un super-admin actif");
  }
  const credentials = password === undefined ? {} : { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null };
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({ where: { id }, data: { ...input, ...credentials }, select: publicUser });
    // A new role, a deactivation, a new login name or a new password ends the user's sessions.
    if (password !== undefined || input.role !== undefined || input.isActive === false || (input.username && input.username !== target.username)) {
      await tx.session.deleteMany({ where: { userId: id } });
    }
    if (Object.keys(input).length > 0) await audit(tx, { userId: by.id, action: "user.update", entity: "User", entityId: id, diff: diffOf(target, input), ip });
    if (password !== undefined) await audit(tx, { userId: by.id, action: "user.reset_password", entity: "User", entityId: id, ip });
    return user;
  });
}

/** A lost phone: a manager turns the user's 2FA off; they can enrol again from « Mon compte ». */
export async function resetTotp(by: AuthUser, id: string, ip?: string) {
  const target = await loadManageable(by, id);
  assertMayResetCredentials(by, target.role);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null } });
    await audit(tx, { userId: by.id, action: "user.reset_2fa", entity: "User", entityId: id, ip });
  });
}

export async function profile(userId: string) {
  return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: publicUser });
}

export async function updateProfile(by: AuthUser, sessionId: string, input: { name?: string; username?: string } & Contact, ip?: string) {
  const userId = by.id;
  const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assertMayRename(by, before.username, input.username);
  await assertFree(input, userId);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({ where: { id: userId }, data: input, select: publicUser });
    // A new login name signs the other devices out (they sign in again with it); this one stays in.
    if (input.username && input.username !== before.username) {
      await tx.session.deleteMany({ where: { userId, id: { not: sessionId } } });
    }
    await audit(tx, { userId, action: "user.profile", entity: "User", entityId: userId, diff: diffOf(before, input), ip });
    return user;
  });
}

/** Newest first. Dates are Algiers calendar days, both ends included. */
export async function auditLog(q: AuditQuery) {
  const where: Prisma.AuditLogWhereInput = {
    userId: q.userId,
    entity: q.entity,
    entityId: q.entityId,
    action: !q.action ? undefined : /[.*]$/.test(q.action) ? { startsWith: q.action.replace(/\*$/, "") } : q.action,
    createdAt: q.from || q.to ? { gte: q.from ? startOfDay(q.from) : undefined, lt: q.to ? startOfDay(addDays(q.to, 1)) : undefined } : undefined,
  };
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, ...skipTake(q), include: { user: { select: { name: true, username: true } } } }),
    prisma.auditLog.count({ where }),
  ]);
  return paged(items, total, q);
}
