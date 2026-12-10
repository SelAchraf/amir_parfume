import type { Role } from "../generated/prisma/client.js";

/**
 * Permission matrix (D-015). Deny by default: a role has exactly the permissions listed.
 * Fine-grained rules that depend on the target (an ADMIN cannot manage a SUPER_ADMIN,
 * a VENDEUR sees only their own sales) are enforced in the services.
 */
export const PERMISSIONS = [
  "dashboard:read",
  "dashboard:read_own",
  "pos:use",
  /** A manual discount on a counter sale (D-058). */
  "pos:discount",
  "orders:read",
  "orders:confirm",
  "orders:write",
  "catalog:read",
  "catalog:write",
  "stock:read",
  "stock:write",
  /** Open a full bottle for décants (D-082): admins, like every other stock change. */
  "stock:open",
  "delivery:write",
  "settings:write",
  "pages:write",
  "users:read",
  "users:write",
  "audit:read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ADMIN_ALL = PERMISSIONS.filter((p) => p !== "dashboard:read_own");

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  SUPER_ADMIN: new Set(ADMIN_ALL),
  ADMIN: new Set(ADMIN_ALL),
  VENDEUR: new Set<Permission>(["dashboard:read_own", "pos:use", "pos:discount", "orders:read", "orders:confirm", "catalog:read", "stock:read"]),
};

export const can = (role: Role, permission: Permission) => ROLE_PERMISSIONS[role].has(permission);

/** Who may create/edit/disable whom. Nobody manages a peer of a higher rank; only SUPER_ADMIN touches SUPER_ADMIN. */
export function canManageRole(actor: Role, target: Role): boolean {
  if (actor === "SUPER_ADMIN") return true;
  if (actor === "ADMIN") return target === "ADMIN" || target === "VENDEUR";
  return false;
}
