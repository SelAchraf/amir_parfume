import { fieldError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

type Kind = "product" | "category" | "brand" | "attribute" | "note" | "page";

async function taken(kind: Kind, slug: string, excludeId?: string): Promise<boolean> {
  const where = { slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) };
  switch (kind) {
    case "product":
      return (await prisma.product.count({ where })) > 0;
    case "category":
      return (await prisma.category.count({ where })) > 0;
    case "brand":
      return (await prisma.brand.count({ where })) > 0;
    case "attribute":
      return (await prisma.attribute.count({ where })) > 0;
    case "note":
      return (await prisma.note.count({ where })) > 0;
    case "page":
      return (await prisma.page.count({ where })) > 0;
  }
}

/** base, base-2, base-3… — first free slug. */
export async function uniqueSlug(kind: Kind, base: string, excludeId?: string): Promise<string> {
  const root = base.slice(0, 90) || kind;
  for (let i = 1; i < 500; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    if (!(await taken(kind, candidate, excludeId))) return candidate;
  }
  throw new Error("No free slug");
}

/**
 * A slug the admin typed: kept as typed, or refused with 409 SLUG_TAKEN on the field when another
 * entry has it (forms audit FM16, D-092). Generated slugs still take the first free `-2`, `-3`… (uniqueSlug).
 */
export async function claimSlug(kind: Kind, wanted: string, excludeId?: string): Promise<string> {
  if (await taken(kind, wanted, excludeId)) throw fieldError(409, "SLUG_TAKEN", "body.slug", `L’adresse « ${wanted} » est déjà utilisée`);
  return wanted;
}
