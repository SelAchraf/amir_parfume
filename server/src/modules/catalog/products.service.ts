import type { Prisma } from "../../generated/prisma/client.js";
import { audit, diffOf } from "../../lib/audit.js";
import { badRequest, coded, fieldError, notFound } from "../../lib/errors.js";
import { paged, skipTake } from "../../lib/pagination.js";
import { prisma } from "../../lib/prisma.js";
import { availabilitySelect, availableOf } from "../../lib/decant.js";
import { productArabicGaps } from "../../lib/arabic-gaps.js";
import { convertToDecant } from "../../lib/stock.js";
import { slugify } from "../../lib/slug.js";
import type { AuthUser } from "../../middleware/auth.js";
import { decantSourceOf, type ProductCreateInput, type ProductInput, type productListQuery, type bulkSchema } from "./catalog.schema.js";
import { consumePending } from "./pending-images.js";
import type { z } from "zod";
import { claimSlug, uniqueSlug } from "./slugs.js";

type Tx = Prisma.TransactionClient;

const productDetailInclude = {
  category: { select: { id: true, nameFr: true, slug: true } },
  brand: { select: { id: true, name: true, slug: true } },
  inspiredBy: { select: { id: true, nameFr: true, slug: true } },
  images: { orderBy: { sort: "asc" } },
  variants: { orderBy: { sort: "asc" }, include: { barcodes: { orderBy: { createdAt: "asc" } } } },
  notes: { orderBy: [{ layer: "asc" }, { sort: "asc" }], include: { note: true } },
  attributes: { include: { attributeValue: { include: { attribute: { select: { slug: true, nameFr: true } } } } } },
} satisfies Prisma.ProductInclude;

/**
 * « Stock bas »: products with an active size at or under its alert threshold, the décant pool counted for
 * décants (D-082). Two columns compared, so it is worked out on the small catalogue (D-033) before paging.
 */
async function lowStockProductIds() {
  const rows = await prisma.variant.findMany({
    where: { isActive: true, product: { deletedAt: null } },
    select: { productId: true, lowStockThreshold: true, ...availabilitySelect },
  });
  return [...new Set(rows.filter((v) => availableOf(v) <= v.lowStockThreshold).map((v) => v.productId))];
}

/** « Sans arabe » (i18n audit P3): the gaps are text rules, so they are worked out on the small catalogue (D-033). */
async function arabicGapProductIds() {
  const rows = await prisma.product.findMany({ where: { deletedAt: null }, select: { id: true, nameFr: true, nameAr: true, descriptionFr: true, descriptionAr: true } });
  return rows.filter((p) => productArabicGaps(p).length).map((p) => p.id);
}

export async function list(q: z.infer<typeof productListQuery>) {
  const ids = [
    ...(q.lowStock === "true" ? [await lowStockProductIds()] : []),
    ...(q.arabic === "missing" ? [await arabicGapProductIds()] : []),
  ];
  const where: Prisma.ProductWhereInput = {
    deletedAt: null,
    ...(ids.length ? { AND: ids.map((in_) => ({ id: { in: in_ } })) } : {}),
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
        id: true, slug: true, nameFr: true, nameAr: true, descriptionFr: true, descriptionAr: true, gender: true, status: true, isNew: true, isBestSeller: true, isFeatured: true, updatedAt: true,
        brand: { select: { name: true } },
        category: { select: { nameFr: true, nameAr: true } },
        images: { take: 1, orderBy: { sort: "asc" }, select: { url: true } },
        variants: { orderBy: { sort: "asc" }, select: { id: true, size: true, sizeUnit: true, concentration: true, priceDa: true, compareAtDa: true, stock: true, reserved: true, lowStockThreshold: true, isActive: true, decantSourceId: true, decantSource: { select: { openMl: true, reservedMl: true } } } },
      },
    }),
    prisma.product.count({ where }),
  ]);
  // `available`: stock − reserved for a bottle, its opened bottle's share for a décant (D-082).
  const items = rows.map(({ descriptionFr, descriptionAr, ...p }) => ({
    ...p,
    arabicGaps: productArabicGaps({ ...p, descriptionFr, descriptionAr }),
    variants: p.variants.map(({ decantSource, ...v }) => ({ ...v, size: Number(v.size), decant: Boolean(v.decantSourceId), available: availableOf({ ...v, decantSource }) })),
  }));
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
  // One query at a time: a transaction is one connection (pg 9 refuses overlapping queries, server audit B11).
  const cat = await tx.category.findUnique({ where: { id: input.categoryId }, select: { allowsInspiredBy: true } });
  const brand = await tx.brand.count({ where: { id: input.brandId } });
  if (!cat) throw badRequest("Catégorie inconnue");
  if (!brand) throw badRequest("Marque inconnue");
  const inspiredByName = input.inspiredByName === undefined ? (current?.inspiredByName ?? null) : input.inspiredByName;
  if (!cat.allowsInspiredBy && (inspiredByName || input.inspiredByProductId)) throw coded(400, "INSPIRED_BY_NOT_ALLOWED", INSPIRED_BY_NOT_ALLOWED);
  if (input.inspiredByProductId) {
    if (input.inspiredByProductId === selfId) throw coded(400, "INSPIRED_BY_SELF", "Un produit ne peut pas s’inspirer de lui-même");
    if (!(await tx.product.count({ where: { id: input.inspiredByProductId } }))) throw badRequest("Produit d’origine inconnu");
  }
  const noteIds = [...new Set([...input.notes.TOP, ...input.notes.HEART, ...input.notes.BASE])];
  if (noteIds.length && (await tx.note.count({ where: { id: { in: noteIds } } })) !== noteIds.length) throw badRequest("Note inconnue");
  if (input.attributeValueIds.length) {
    const values = await tx.attributeValue.findMany({ where: { id: { in: input.attributeValueIds } }, include: { attribute: true } });
    if (values.length !== new Set(input.attributeValueIds).size) throw badRequest("Valeur d’attribut inconnue");
    const singles = new Map<string, number>();
    for (const v of values) if (v.attribute.type === "SINGLE") singles.set(v.attributeId, (singles.get(v.attributeId) ?? 0) + 1);
    for (const [attrId, n] of singles) if (n > 1) {
      const name = values.find((v) => v.attributeId === attrId)?.attribute.nameFr ?? "";
      throw coded(400, "ATTRIBUTE_SINGLE", `Une seule valeur permise pour « ${name} »`, { name });
    }
  }
  // Barcodes must be unique across the whole catalogue (POS scan → exactly one variant).
  const codes = input.variants.flatMap((v) => v.barcodes);
  if (codes.length) {
    const ownVariantIds = input.variants.map((v) => v.id).filter((x): x is string => Boolean(x));
    const clash = await tx.barcode.findFirst({
      where: { code: { in: codes }, ...(ownVariantIds.length ? { variantId: { notIn: ownVariantIds } } : {}) },
      include: { variant: { select: { sku: true, product: { select: { nameFr: true } } } } },
    });
    if (clash) throw coded(409, "BARCODE_TAKEN", `Le code-barres ${clash.code} appartient déjà à ${clash.variant.product.nameFr} (${clash.variant.sku})`, { barcode: clash.code, sku: clash.variant.sku });
  }
}

const skuFor = (slug: string, v: ProductInput["variants"][number]) =>
  `${slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 24)}-${v.concentration ?? "X"}-${String(v.size).replace(".", "_")}${v.sizeUnit === "G" ? "G" : ""}`.slice(0, 40);

async function uniqueSku(tx: Tx, base: string) {
  for (let i = 1; i < 100; i++) {
    const candidate = i === 1 ? base : `${base.slice(0, 36)}-${i}`;
    if (!(await tx.variant.count({ where: { sku: candidate } }))) return candidate;
  }
  throw coded(409, "SKU_TAKEN", "SKU indisponible");
}

function productData(input: ProductInput) {
  const { variants: _v, notes: _n, attributeValueIds: _a, slug: _s, expectedUpdatedAt: _e, ...rest } = input;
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

const HOLDING_STATUSES = ["NOUVELLE", "CONFIRMEE", "PREPAREE"] as const;
const variantIssue = (i: number, message: string, code: string, params?: Record<string, string | number>) =>
  fieldError(400, code, `body.variants.${i}.decantSourceId`, message, params);

/**
 * D-082 rules that need the database: a size becomes a décant only with no units held by open
 * orders and no open pool (its sealed units are turned into ml afterwards, D-084); a décant's size or bottle never changes under an open web order (its ml are held
 * on that bottle); a bottle that still feeds décants, or holds opened ml, is never removed.
 */
async function assertDecants(tx: Tx, input: ProductInput, existing: { id: string; sku: string; stock: number; reserved: number; openMl: number; reservedMl: number; size: unknown; decantSourceId: string | null }[]) {
  const kept = new Set(input.variants.map((v) => v.id).filter(Boolean));
  for (const old of existing) {
    if (kept.has(old.id)) continue;
    if (old.openMl > 0 || old.reservedMl > 0) throw coded(409, "DECANT_HAS_OPEN_ML", `Le flacon ${old.sku} a ${old.openMl} ml ouverts : ajustez-les à 0 dans Stock avant de retirer cette contenance.`, { sku: old.sku, ml: old.openMl });
  }
  for (const [i, v] of input.variants.entries()) {
    const j = decantSourceOf(input.variants, i);
    const current = v.id ? existing.find((e) => e.id === v.id) : undefined;
    const sourceLine = j === null || j < 0 ? undefined : input.variants[j];
    if (sourceLine) {
      const removed = sourceLine.id === undefined ? null : existing.find((e) => e.id === sourceLine.id);
      if (sourceLine.id && !removed) throw variantIssue(i, "Le flacon d’origine d’un décant doit être une contenance de ce produit.", "DECANT_SOURCE_UNKNOWN");
      if (current && !current.decantSourceId && current.reserved > 0) {
        throw variantIssue(i, `Des commandes en cours tiennent ${current.reserved} unité(s) de cette contenance : elle devient un décant une fois ces commandes expédiées ou annulées.`, "DECANT_RESERVED", { count: current.reserved });
      }
      if (current && (current.openMl > 0 || current.reservedMl > 0)) throw variantIssue(i, "Ce flacon a des ml ouverts : il ne peut pas devenir un décant.", "DECANT_HAS_OPEN_ML");
    }
    if (!current?.decantSourceId) continue;
    const newSource = sourceLine ? (sourceLine.id ?? "new") : null;
    if (newSource === current.decantSourceId && Number(current.size) === v.size) continue;
    const held = await tx.orderItem.count({ where: { variantId: current.id, order: { source: "WEB", status: { in: [...HOLDING_STATUSES] } } } });
    if (held) throw variantIssue(i, `Des commandes en cours tiennent ce décant (${current.sku}) : son flacon et sa taille ne changent qu’une fois ces commandes expédiées ou annulées.`, "DECANT_HELD", { sku: current.sku });
  }
}

async function syncVariants(tx: Tx, productId: string, slug: string, input: ProductInput, by: AuthUser) {
  const existing = await tx.variant.findMany({ where: { productId }, include: { _count: { select: { orderItems: true } } } });
  await assertDecants(tx, input, existing);
  const keep = new Set(input.variants.map((v) => v.id).filter(Boolean));
  // Décants first lose their link, so a bottle they pointed at can be removed in the same save.
  await tx.variant.updateMany({ where: { productId, decantSourceId: { not: null } }, data: { decantSourceId: null } });
  for (const old of existing) {
    if (keep.has(old.id)) continue;
    // A variant already sold stays for history; otherwise it is removed.
    if (old._count.orderItems > 0) await tx.variant.update({ where: { id: old.id }, data: { isActive: false } });
    else await tx.variant.delete({ where: { id: old.id } });
  }
  const ids: string[] = [];
  for (const [sort, v] of input.variants.entries()) {
    const { id, barcodes, stock, sku, decantSourceId: _d, decantSourceIndex: _x, ...fields } = v;
    const current = id ? existing.find((e) => e.id === id) : undefined;
    if (id && !current) throw badRequest("Contenance inconnue pour ce produit");
    // A décant has no stock of its own (D-082): it sells from its bottle's opened ml.
    const isDecant = decantSourceOf(input.variants, sort) !== null;
    let variantId: string;
    if (current) {
      await tx.variant.update({ where: { id: current.id }, data: { ...fields, sort, ...(sku && sku !== current.sku ? { sku: await uniqueSku(tx, sku) } : {}) } });
      variantId = current.id;
    } else {
      const initial = isDecant ? 0 : stock;
      const created = await tx.variant.create({
        data: { ...fields, sort, stock: initial, productId, sku: await uniqueSku(tx, sku ?? skuFor(slug, v)) },
      });
      variantId = created.id;
      if (initial > 0) {
        await tx.stockMovement.create({ data: { variantId, delta: initial, reason: "RECEPTION", userId: by.id, note: "Stock initial" } });
      }
    }
    ids.push(variantId);
    await tx.barcode.deleteMany({ where: { variantId, code: { notIn: barcodes } } });
    for (const code of barcodes) {
      await tx.barcode.upsert({ where: { code }, create: { code, variantId }, update: {} });
    }
  }
  const converted: { sku: string; units: number; ml: number }[] = [];
  for (const [i, v] of input.variants.entries()) {
    const j = decantSourceOf(input.variants, i);
    const id = ids[i];
    const sourceId = j === null || j < 0 ? undefined : ids[j];
    if (!id || !sourceId) continue;
    await tx.variant.update({ where: { id }, data: { decantSourceId: sourceId } });
    // D-084: a size that was a bottle until this save hands its sealed units to the pool, as ml.
    const current = v.id ? existing.find((e) => e.id === v.id) : undefined;
    if (current && !current.decantSourceId && current.stock > 0) {
      const moved = await convertToDecant(tx, id, sourceId, { userId: by.id });
      if (moved.units > 0) converted.push({ sku: current.sku, ...moved });
    }
  }
  return converted;
}

/** `images`: photos uploaded from the create form (the stock import creates products without any). */
export async function create(by: AuthUser, { images = [], ...input }: ProductInput & Partial<Pick<ProductCreateInput, "images">>, ip?: string) {
  const slug = input.slug ? await claimSlug("product", input.slug) : await uniqueSlug("product", slugify(`${await brandName(input.brandId)} ${input.nameFr}`));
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
  const slug = input.slug && input.slug !== before.slug ? await claimSlug("product", input.slug, id) : before.slug;
  return prisma
    .$transaction(async (tx) => {
      await assertRefs(tx, input, id, before);
      // Two tabs on one product: the save that started from an older version is refused, never merged (audit E3).
      const { count } = await tx.product.updateMany({
        where: { id, deletedAt: null, ...(input.expectedUpdatedAt ? { updatedAt: new Date(input.expectedUpdatedAt) } : {}) },
        data: { ...productData(input), slug },
      });
      if (count !== 1) throw coded(409, "PRODUCT_STALE", "Ce produit a été modifié entre-temps (autre onglet ou autre personne). Rechargez-le avant d’enregistrer.");
      if (slug !== before.slug) {
        await tx.slugRedirect.upsert({
          where: { entity_oldSlug: { entity: "PRODUCT", oldSlug: before.slug } },
          create: { entity: "PRODUCT", oldSlug: before.slug, targetId: id },
          update: { targetId: id },
        });
      }
      const converted = await syncVariants(tx, id, slug, input, by);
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
        diff: { ...diffOf(beforeFields, { ...productData(input), slug }), ...(prices.length ? { prices } : {}), ...(converted.length ? { decantConversions: converted } : {}) } as Prisma.InputJsonValue,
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
