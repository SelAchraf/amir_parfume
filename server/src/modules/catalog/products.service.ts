import type { Prisma } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { paged, skipTake } from "../../lib/pagination.js";
import { prisma } from "../../lib/prisma.js";
import { slugify } from "../../lib/slug.js";
import type { AuthUser } from "../../middleware/auth.js";
import type { ProductCreateInput, ProductInput, productListQuery, bulkSchema } from "./catalog.schema.js";
import { consumePending } from "./pending-images.js";
import type { z } from "zod";
import { uniqueSlug } from "./slugs.js";

type Tx = Prisma.TransactionClient;

export const productDetailInclude = {
  category: { select: { id: true, nameFr: true, slug: true } },
  brand: { select: { id: true, name: true, slug: true } },
  inspiredBy: { select: { id: true, nameFr: true, slug: true } },
  images: { orderBy: { sort: "asc" } },
  variants: { orderBy: { sort: "asc" }, include: { barcodes: { orderBy: { createdAt: "asc" } } } },
  notes: { orderBy: [{ layer: "asc" }, { sort: "asc" }], include: { note: true } },
  attributes: { include: { attributeValue: { include: { attribute: { select: { slug: true, nameFr: true } } } } } },
} satisfies Prisma.ProductInclude;

export async function list(q: z.infer<typeof productListQuery>) {
  const where: Prisma.ProductWhereInput = {
    deletedAt: null,
    status: q.status,
    categoryId: q.categoryId,
    brandId: q.brandId,
    gender: q.gender,
    ...(q.q
      ? {
          OR: [
            { nameFr: { contains: q.q, mode: "insensitive" } },
            { nameAr: { contains: q.q } },
            { slug: { contains: q.q.toLowerCase() } },
            { brand: { name: { contains: q.q, mode: "insensitive" } } },
            { variants: { some: { OR: [{ sku: { contains: q.q.toUpperCase() } }, { barcodes: { some: { code: q.q } } }] } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput =
    q.sort === "name" ? { nameFr: "asc" } : q.sort === "created" ? { createdAt: "desc" } : { updatedAt: "desc" };
  const [rows, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      ...skipTake(q),
      select: {
        id: true, slug: true, nameFr: true, nameAr: true, gender: true, status: true, isNew: true, isBestSeller: true, isFeatured: true, updatedAt: true,
        brand: { select: { name: true } },
        category: { select: { nameFr: true, nameAr: true } },
        images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } },
        variants: { orderBy: { sort: "asc" }, select: { id: true, size: true, sizeUnit: true, concentration: true, priceDa: true, compareAtDa: true, stock: true, reserved: true, lowStockThreshold: true, isActive: true } },
      },
    }),
    prisma.product.count({ where }),
  ]);
  let items = rows.map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v, size: Number(v.size) })) }));
  if (q.lowStock === "true") items = items.filter((p) => p.variants.some((v) => v.isActive && v.stock - v.reserved <= v.lowStockThreshold));
  return paged(items, total, q);
}

export async function get(id: string) {
  const p = await prisma.product.findFirst({ where: { id, deletedAt: null }, include: productDetailInclude });
  if (!p) throw notFound("Produit introuvable");
  return { ...p, variants: p.variants.map((v) => ({ ...v, size: Number(v.size) })) };
}

/** D-061: shown on the admin form and in the import report as is. */
export const INSPIRED_BY_NOT_ALLOWED = "« Inspiré de » n’est disponible que pour les catégories qui l’autorisent (Inspirés, Orientaux).";

/**
 * `current`: the stored « Inspiré de » text on update, kept by `productData()` when the body omits it,
 * so the rule is checked on the values the product will have after the save.
 */
async function assertRefs(tx: Tx, input: ProductInput, selfId?: string, current?: { inspiredByName: string | null }) {
  const [cat, brand] = await Promise.all([
    tx.category.findUnique({ where: { id: input.categoryId }, select: { allowsInspiredBy: true } }),
    tx.brand.count({ where: { id: input.brandId } }),
  ]);
  if (!cat) throw badRequest("Catégorie inconnue");
  if (!brand) throw badRequest("Marque inconnue");
  const inspiredByName = input.inspiredByName === undefined ? (current?.inspiredByName ?? null) : input.inspiredByName;
  if (!cat.allowsInspiredBy && (inspiredByName || input.inspiredByProductId)) throw badRequest(INSPIRED_BY_NOT_ALLOWED);
  if (input.inspiredByProductId) {
    if (input.inspiredByProductId === selfId) throw badRequest("Un produit ne peut pas s’inspirer de lui-même");
    if (!(await tx.product.count({ where: { id: input.inspiredByProductId } }))) throw badRequest("Produit d’origine inconnu");
  }
  const noteIds = [...new Set([...input.notes.TOP, ...input.notes.HEART, ...input.notes.BASE])];
  if (noteIds.length && (await tx.note.count({ where: { id: { in: noteIds } } })) !== noteIds.length) throw badRequest("Note inconnue");
  if (input.attributeValueIds.length) {
    const values = await tx.attributeValue.findMany({ where: { id: { in: input.attributeValueIds } }, include: { attribute: true } });
    if (values.length !== new Set(input.attributeValueIds).size) throw badRequest("Valeur d’attribut inconnue");
    const singles = new Map<string, number>();
    for (const v of values) if (v.attribute.type === "SINGLE") singles.set(v.attributeId, (singles.get(v.attributeId) ?? 0) + 1);
    for (const [attrId, n] of singles) if (n > 1) throw badRequest(`Une seule valeur permise pour « ${values.find((v) => v.attributeId === attrId)?.attribute.nameFr} »`);
  }
  // Barcodes must be unique across the whole catalogue (POS scan → exactly one variant).
  const codes = input.variants.flatMap((v) => v.barcodes);
  if (codes.length) {
    const ownVariantIds = input.variants.map((v) => v.id).filter((x): x is string => Boolean(x));
    const clash = await tx.barcode.findFirst({
      where: { code: { in: codes }, ...(ownVariantIds.length ? { variantId: { notIn: ownVariantIds } } : {}) },
      include: { variant: { select: { sku: true, product: { select: { nameFr: true } } } } },
    });
    if (clash) throw conflict(`Le code-barres ${clash.code} appartient déjà à ${clash.variant.product.nameFr} (${clash.variant.sku})`);
  }
}

const skuFor = (slug: string, v: ProductInput["variants"][number]) =>
  `${slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 24)}-${v.concentration ?? "X"}-${String(v.size).replace(".", "_")}${v.sizeUnit === "G" ? "G" : ""}`.slice(0, 40);

async function uniqueSku(tx: Tx, base: string) {
  for (let i = 1; i < 100; i++) {
    const candidate = i === 1 ? base : `${base.slice(0, 36)}-${i}`;
    if (!(await tx.variant.count({ where: { sku: candidate } }))) return candidate;
  }
  throw conflict("SKU indisponible");
}

function productData(input: ProductInput) {
  const { variants: _v, notes: _n, attributeValueIds: _a, slug: _s, ...rest } = input;
  return { ...rest, inspiredByProductId: input.inspiredByProductId ?? null };
}

async function syncRelations(tx: Tx, productId: string, input: ProductInput) {
  await tx.productNote.deleteMany({ where: { productId } });
  const notes = (["TOP", "HEART", "BASE"] as const).flatMap((layer) =>
    input.notes[layer].map((noteId, sort) => ({ productId, noteId, layer, sort })),
  );
  if (notes.length) await tx.productNote.createMany({ data: notes, skipDuplicates: true });
  await tx.productAttributeValue.deleteMany({ where: { productId } });
  if (input.attributeValueIds.length) {
    await tx.productAttributeValue.createMany({ data: [...new Set(input.attributeValueIds)].map((attributeValueId) => ({ productId, attributeValueId })) });
  }
}

async function syncVariants(tx: Tx, productId: string, slug: string, input: ProductInput, by: AuthUser) {
  const existing = await tx.variant.findMany({ where: { productId }, include: { _count: { select: { orderItems: true } } } });
  const keep = new Set(input.variants.map((v) => v.id).filter(Boolean));
  for (const old of existing) {
    if (keep.has(old.id)) continue;
    // A variant already sold stays for history; otherwise it is removed.
    if (old._count.orderItems > 0) await tx.variant.update({ where: { id: old.id }, data: { isActive: false } });
    else await tx.variant.delete({ where: { id: old.id } });
  }
  for (const [sort, v] of input.variants.entries()) {
    const { id, barcodes, stock, sku, ...fields } = v;
    const current = id ? existing.find((e) => e.id === id) : undefined;
    if (id && !current) throw badRequest("Contenance inconnue pour ce produit");
    let variantId: string;
    if (current) {
      await tx.variant.update({ where: { id: current.id }, data: { ...fields, sort, ...(sku && sku !== current.sku ? { sku: await uniqueSku(tx, sku) } : {}) } });
      variantId = current.id;
    } else {
      const created = await tx.variant.create({
        data: { ...fields, sort, stock, productId, sku: await uniqueSku(tx, sku ?? skuFor(slug, v)) },
      });
      variantId = created.id;
      if (stock > 0) {
        await tx.stockMovement.create({ data: { variantId, delta: stock, reason: "RECEPTION", userId: by.id, note: "Stock initial" } });
      }
    }
    await tx.barcode.deleteMany({ where: { variantId, code: { notIn: barcodes } } });
    for (const code of barcodes) {
      await tx.barcode.upsert({ where: { code }, create: { code, variantId }, update: {} });
    }
  }
}

/** `images`: photos uploaded from the create form (the stock import creates products without any). */
export async function create(by: AuthUser, { images = [], ...input }: ProductInput & Partial<Pick<ProductCreateInput, "images">>, ip?: string) {
  const slug = await uniqueSlug("product", input.slug ?? slugify(`${await brandName(input.brandId)} ${input.nameFr}`));
  return prisma
    .$transaction(async (tx) => {
      await assertRefs(tx, input);
      const product = await tx.product.create({ data: { ...productData(input), slug } });
      await syncVariants(tx, product.id, slug, input, by);
      await syncRelations(tx, product.id, input);
      // Photos added before this first save (D-059): attached in the form's order, with their alt text.
      const stored = await consumePending(tx, by.id, "PRODUCT", images.map((i) => i.id));
      if (stored.length) {
        await tx.productImage.createMany({
          data: stored.map((img, sort) => ({ productId: product.id, ...img, sort, altFr: images[sort]?.altFr ?? input.nameFr, altAr: images[sort]?.altAr ?? null })),
        });
      }
      await audit(tx, { userId: by.id, action: "product.create", entity: "Product", entityId: product.id, diff: { slug, status: input.status, images: stored.length }, ip });
      return product.id;
    })
    .then(get);
}

async function brandName(brandId: string) {
  return (await prisma.brand.findUnique({ where: { id: brandId }, select: { name: true } }))?.name ?? "";
}

export async function update(by: AuthUser, id: string, input: ProductInput, ip?: string) {
  const before = await prisma.product.findFirst({ where: { id, deletedAt: null }, include: { variants: true } });
  if (!before) throw notFound("Produit introuvable");
  const slug = input.slug && input.slug !== before.slug ? await uniqueSlug("product", input.slug, id) : before.slug;
  return prisma
    .$transaction(async (tx) => {
      await assertRefs(tx, input, id, before);
      await tx.product.update({ where: { id }, data: { ...productData(input), slug } });
      if (slug !== before.slug) {
        await tx.slugRedirect.upsert({
          where: { entity_oldSlug: { entity: "PRODUCT", oldSlug: before.slug } },
          create: { entity: "PRODUCT", oldSlug: before.slug, targetId: id },
          update: { targetId: id },
        });
      }
      await syncVariants(tx, id, slug, input, by);
      await syncRelations(tx, id, input);
      // Price changes are called out explicitly in the audit trail.
      const prices = input.variants
        .filter((v) => v.id)
        .flatMap((v) => {
          const old = before.variants.find((o) => o.id === v.id);
          return old && (old.priceDa !== v.priceDa || old.compareAtDa !== v.compareAtDa)
            ? [{ sku: old.sku, price: [old.priceDa, v.priceDa], compareAt: [old.compareAtDa, v.compareAtDa] }]
            : [];
        });
      const { variants: _v, ...beforeFields } = before;
      await audit(tx, {
        userId: by.id, action: "product.update", entity: "Product", entityId: id, ip,
        diff: { ...diffOf(beforeFields, { ...productData(input), slug }), ...(prices.length ? { prices } : {}) } as Prisma.InputJsonValue,
      });
      return id;
    })
    .then(get);
}

/** Soft delete: the storefront answers 410, order history keeps its references. */
export async function remove(by: AuthUser, id: string, ip?: string) {
  const p = await prisma.product.findFirst({ where: { id, deletedAt: null } });
  if (!p) throw notFound("Produit introuvable");
  await prisma.$transaction(async (tx) => {
    await tx.product.update({ where: { id }, data: { deletedAt: new Date(), status: "ARCHIVED", isFeatured: false } });
    await audit(tx, { userId: by.id, action: "product.delete", entity: "Product", entityId: id, diff: { slug: p.slug }, ip });
  });
}

const BULK: Record<z.infer<typeof bulkSchema>["action"], Prisma.ProductUpdateManyMutationInput> = {
  activate: { status: "ACTIVE" },
  draft: { status: "DRAFT" },
  archive: { status: "ARCHIVED" },
  flagNew: { isNew: true },
  unflagNew: { isNew: false },
  flagBestSeller: { isBestSeller: true },
  unflagBestSeller: { isBestSeller: false },
  flagFeatured: { isFeatured: true },
  unflagFeatured: { isFeatured: false },
};

export async function bulk(by: AuthUser, input: z.infer<typeof bulkSchema>, ip?: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.product.updateMany({ where: { id: { in: input.ids }, deletedAt: null }, data: BULK[input.action] });
    await audit(tx, { userId: by.id, action: `product.bulk.${input.action}`, entity: "Product", diff: { ids: input.ids, count }, ip });
    return count;
  });
}
