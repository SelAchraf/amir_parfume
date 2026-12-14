import type { Concentration, Gender, SizeUnit } from "../../generated/prisma/client.js";
import { INDEX_MIN_PRODUCTS, isGlobalGtin13 } from "../../../../shared/rules.js";
import { cached } from "../../lib/cache.js";
import { availableOf } from "../../lib/decant.js";
import { gone, notFound } from "../../lib/errors.js";
import { discountPercent } from "../../lib/money.js";
import { prisma } from "../../lib/prisma.js";
import { correctWords, fold } from "../../lib/text.js";

const TTL = 60_000;

// ───────────── Catalog index (all ACTIVE products, cached) ─────────────

type CardVariant = {
  id: string; concentration: Concentration | null; size: number; sizeUnit: SizeUnit;
  priceDa: number; compareAtDa: number | null; available: number;
  /** D-085: a décant whose bottle is on sale (filter « Disponible en décant », size-picker group). */
  decant: boolean;
};
export type IndexedProduct = {
  id: string; slug: string; nameFr: string; nameAr: string | null; gender: Gender;
  category: { slug: string; nameFr: string; nameAr: string };
  brand: { slug: string; name: string };
  inspiredByName: string | null; isNew: boolean; isBestSeller: boolean; isFeatured: boolean; createdAt: string;
  /** The catalogue product it is « inspiré de », when linked: its page lists the perfumes inspired by it (SEO P3). */
  inspiredById: string | null;
  /** Last change, in ms: the sitemap's dates; never sent on a card. */
  updatedAt: number;
  images: { url: string; width: number; height: number; altFr: string | null; altAr: string | null }[];
  variants: CardVariant[];
  attrs: Record<string, string[]>; // attribute slug → value slugs
  notes: { nameFr: string; nameAr: string }[];
  search: string;
};

/** The words shoppers use for a gender, as the storefront writes them (FR, AR). */
const GENDER_WORDS: Record<Gender, string[]> = {
  HOMME: ["homme", "رجالي"],
  FEMME: ["femme", "نسائي"],
  MIXTE: ["mixte", "مختلط"],
};

async function loadIndex(): Promise<IndexedProduct[]> {
  const rows = await prisma.product.findMany({
    where: { status: "ACTIVE", deletedAt: null, category: { isActive: true }, brand: { isActive: true } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, slug: true, nameFr: true, nameAr: true, gender: true, inspiredByName: true, inspiredByProductId: true,
      isNew: true, isBestSeller: true, isFeatured: true, createdAt: true, updatedAt: true,
      category: { select: { slug: true, nameFr: true, nameAr: true, allowsInspiredBy: true } },
      brand: { select: { slug: true, name: true, nameAr: true } },
      images: { orderBy: { sort: "asc" }, take: 2, select: { url: true, width: true, height: true, altFr: true, altAr: true } },
      variants: {
        where: { isActive: true },
        orderBy: { sort: "asc" },
        select: {
          id: true, concentration: true, size: true, sizeUnit: true, priceDa: true, compareAtDa: true, stock: true, reserved: true,
          decantSourceId: true, decantSource: { select: { openMl: true, reservedMl: true, isActive: true } },
        },
      },
      attributes: { select: { attributeValue: { select: { slug: true, labelFr: true, labelAr: true, attribute: { select: { slug: true } } } } } },
      notes: { select: { note: { select: { nameFr: true, nameAr: true } } } },
    },
  });
  return rows
    .filter((p) => p.variants.length > 0)
    .map((p) => {
      const attrs: Record<string, string[]> = {};
      for (const a of p.attributes) (attrs[a.attributeValue.attribute.slug] ??= []).push(a.attributeValue.slug);
      // D-061: leftover « Inspiré de » on a category that does not allow it is never shown (cards, search, home).
      const { allowsInspiredBy, ...category } = p.category;
      const inspiredByName = allowsInspiredBy ? p.inspiredByName : null;
      const { nameAr: brandAr, ...brand } = p.brand;
      return {
        id: p.id, slug: p.slug, nameFr: p.nameFr, nameAr: p.nameAr, gender: p.gender, category, brand,
        inspiredByName, inspiredById: allowsInspiredBy ? p.inspiredByProductId : null, isNew: p.isNew, isBestSeller: p.isBestSeller, isFeatured: p.isFeatured,
        createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.getTime(), images: p.images,
        variants: p.variants.map((v) => ({
          id: v.id, concentration: v.concentration, size: Number(v.size), sizeUnit: v.sizeUnit,
          priceDa: v.priceDa, compareAtDa: v.compareAtDa, available: availableOf(v),
          decant: Boolean(v.decantSourceId && v.decantSource?.isActive),
        })),
        attrs,
        notes: p.notes.map((n) => n.note),
        // D-088: also the brand as written in Arabic, the gender, and the family / season / occasion words.
        search: fold([
          p.nameFr, p.nameAr, brand.name, brandAr, inspiredByName, p.category.nameFr, p.category.nameAr, ...GENDER_WORDS[p.gender],
          ...p.notes.flatMap((n) => [n.note.nameFr, n.note.nameAr]),
          ...p.attributes.flatMap((a) => [a.attributeValue.labelFr, a.attributeValue.labelAr]),
        ].filter(Boolean).join(" ")),
      };
    });
}

const catalogIndex = () => cached("catalog-index", TTL, loadIndex);

/** The full bottle (largest size) represents the perfume; décants are extra sizes. */
const mainVariant = <V extends { size: number }>(variants: V[]): V =>
  variants.reduce((a, b) => (b.size > a.size ? b : a));

/** D-086: the décant a décant card shows, the smallest one that can be filled now, else the smallest. */
function decantVariant(p: IndexedProduct): CardVariant | undefined {
  const all = p.variants.filter((v) => v.decant).sort((a, b) => a.size - b.size);
  return all.find((v) => v.available > 0) ?? all[0];
}

/**
 * Card shown in grids: size, price and discount all belong to the full bottle (D-076). On the décant views
 * (`/decants`, `?decant=1`, the home section) they belong to the décant instead (D-086), and `decant` tells the card
 * to open the product page on that size.
 */
export function toCard(p: IndexedProduct, decant = false) {
  const shown = (decant && decantVariant(p)) || undefined;
  const main = shown ?? mainVariant(p.variants);
  const promo = p.variants.find((v) => discountPercent(v.priceDa, v.compareAtDa) != null);
  return {
    id: p.id, slug: p.slug, nameFr: p.nameFr, nameAr: p.nameAr, gender: p.gender, brand: p.brand, category: p.category,
    inspiredByName: p.inspiredByName, isNew: p.isNew, isBestSeller: p.isBestSeller, images: p.images,
    concentration: main.concentration, size: main.size, sizeUnit: main.sizeUnit,
    priceDa: main.priceDa, compareAtDa: main.compareAtDa,
    discountPercent: discountPercent(main.priceDa, main.compareAtDa),
    hasPromo: Boolean(promo), multipleSizes: p.variants.length > 1,
    inStock: shown ? shown.available > 0 : p.variants.some((v) => v.available > 0),
    defaultVariantId: (shown ?? (main.available > 0 ? main : (p.variants.find((v) => v.available > 0) ?? main))).id,
    ...(shown ? { decant: true as const } : {}),
  };
}
export type Card = ReturnType<typeof toCard>;

/** Sorting and the price filter follow the price written on the card (the décant's on the décant views). */
const cardPrice = (p: IndexedProduct, decant?: boolean) => ((decant && decantVariant(p)) || mainVariant(p.variants)).priceDa;

// ───────────── Listing with facets ─────────────

type ListingQuery = {
  q?: string; gender?: Gender; category?: string; brand?: string[]; concentration?: string[]; size?: string[];
  priceMin?: number; priceMax?: number; inStock?: boolean; promo?: boolean; decant?: boolean; attrs: Record<string, string[]>;
  sort: "new" | "price-asc" | "price-desc" | "popular"; page: number; pageSize: number;
};

const sizeKey = (v: CardVariant) => `${v.size}${v.sizeUnit === "G" ? "g" : "ml"}`;

type Pred = (p: IndexedProduct) => boolean;

/**
 * D-085: a product sold as a décant has an active décant whose bottle is active. With « En stock »
 * the décant itself must be fillable (D-082 availability, `available` from `availableOf`), so a
 * perfume whose only stock is sealed bottles is not listed as « disponible en décant ».
 */
const hasDecant = (p: IndexedProduct, inStock: boolean) => p.variants.some((v) => v.decant && (!inStock || v.available > 0));
const anyInStock: Pred = (p) => p.variants.some((v) => v.available > 0);

function predicates(q: ListingQuery): Record<string, Pred> {
  const preds: Record<string, Pred> = {};
  if (q.q) {
    const words = fold(q.q).split(" ").filter(Boolean);
    preds.q = (p) => words.every((w) => p.search.includes(w));
  }
  if (q.gender) preds.gender = (p) => p.gender === q.gender;
  if (q.category) preds.category = (p) => p.category.slug === q.category;
  const { brand, concentration, size } = q;
  if (brand?.length) preds.brand = (p) => brand.includes(p.brand.slug);
  if (concentration?.length) preds.concentration = (p) => p.variants.some((v) => concentration.includes(v.concentration ?? "NONE"));
  if (size?.length) preds.size = (p) => p.variants.some((v) => size.includes(sizeKey(v)));
  if (q.priceMin != null || q.priceMax != null) {
    preds.price = (p) => cardPrice(p, q.decant) >= (q.priceMin ?? 0) && cardPrice(p, q.decant) <= (q.priceMax ?? Infinity);
  }
  if (q.inStock) preds.inStock = anyInStock;
  if (q.decant) preds.decant = (p) => hasDecant(p, Boolean(q.inStock));
  if (q.promo) preds.promo = (p) => p.variants.some((v) => discountPercent(v.priceDa, v.compareAtDa) != null);
  for (const [attr, values] of Object.entries(q.attrs)) {
    if (values.length) preds[`attr:${attr}`] = (p) => (p.attrs[attr] ?? []).some((x) => values.includes(x));
  }
  return preds;
}

const passAll = (p: IndexedProduct, preds: Record<string, Pred>, except?: string) =>
  Object.entries(preds).every(([k, f]) => k === except || f(p));

function count<T extends string>(items: IndexedProduct[], keys: (p: IndexedProduct) => T[]) {
  const m = new Map<T, number>();
  for (const p of items) for (const k of new Set(keys(p))) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

/** Every word of the search texts, with how many perfumes carry it: the spellings a typo is corrected to. */
const vocabularies = new WeakMap<IndexedProduct[], Map<string, number>>();
function vocabularyOf(index: IndexedProduct[]) {
  let v = vocabularies.get(index);
  if (!v) {
    v = new Map();
    for (const p of index) for (const w of new Set(p.search.split(" "))) v.set(w, (v.get(w) ?? 0) + 1);
    vocabularies.set(index, v);
  }
  return v;
}

export async function listing(query: ListingQuery) {
  const index = await catalogIndex();
  let q = query;
  let preds = predicates(q);
  let matched = index.filter((p) => passAll(p, preds));
  // D-088: nothing for « kamrah »? Search « khamrah » instead, and say so.
  let corrected: string | null = null;
  if (!matched.length && q.q) {
    const words = correctWords(fold(q.q).split(" ").filter(Boolean), vocabularyOf(index));
    if (words) {
      const retry = { ...q, q: words.join(" ") };
      const retryPreds = predicates(retry);
      const found = index.filter((p) => passAll(p, retryPreds));
      if (found.length) [q, preds, matched, corrected] = [retry, retryPreds, found, retry.q];
    }
  }

  const sorted = [...matched].sort((a, b) => {
    switch (q.sort) {
      case "price-asc": return cardPrice(a, q.decant) - cardPrice(b, q.decant);
      case "price-desc": return cardPrice(b, q.decant) - cardPrice(a, q.decant);
      case "popular": return Number(b.isBestSeller) - Number(a.isBestSeller) || Number(b.isFeatured) - Number(a.isFeatured) || b.createdAt.localeCompare(a.createdAt);
      default: return b.createdAt.localeCompare(a.createdAt);
    }
  });
  const total = sorted.length;
  const pages = Math.max(1, Math.ceil(total / q.pageSize));
  const page = Math.min(q.page, pages);
  const items = sorted.slice((page - 1) * q.pageSize, page * q.pageSize).map((p) => toCard(p, q.decant));

  // Disjunctive facets: each facet counts with every other active filter applied, but not its own.
  const base = (facet: string) => index.filter((p) => passAll(p, preds, facet));
  const attributes = await publicAttributes();
  const facets = {
    gender: Object.fromEntries(count(base("gender"), (p) => [p.gender])),
    brand: Object.fromEntries(count(base("brand"), (p) => [p.brand.slug])),
    concentration: Object.fromEntries(count(base("concentration"), (p) => p.variants.map((v) => v.concentration ?? "NONE"))),
    size: Object.fromEntries(count(base("size"), (p) => p.variants.map(sizeKey))),
    attrs: Object.fromEntries(
      attributes.filter((a) => a.isFilterable).map((a) => [a.slug, Object.fromEntries(count(base(`attr:${a.slug}`), (p) => p.attrs[a.slug] ?? []))]),
    ),
    price: (() => {
      const all = base("price").map((p) => cardPrice(p, q.decant));
      return all.length ? { min: Math.min(...all), max: Math.max(...all) } : { min: 0, max: 0 };
    })(),
    // Checking « En stock » also tightens « décant » (a fillable décant), so its count does too.
    inStock: base("inStock").filter((p) => anyInStock(p) && (!q.decant || hasDecant(p, true))).length,
    decant: base("decant").filter((p) => hasDecant(p, Boolean(q.inStock))).length,
    promo: base("promo").filter((p) => p.variants.some((v) => discountPercent(v.priceDa, v.compareAtDa) != null)).length,
  };
  return { items, total, page, pages, pageSize: q.pageSize, facets, corrected };
}

// ───────────── Reference data ─────────────

export const publicAttributes = () =>
  cached("attributes", TTL, () =>
    prisma.attribute.findMany({
      orderBy: { sort: "asc" },
      select: { slug: true, nameFr: true, nameAr: true, type: true, isFilterable: true, values: { orderBy: { sort: "asc" }, select: { slug: true, labelFr: true, labelAr: true } } },
    }),
  );

export const publicCategories = () =>
  cached("categories", TTL, async () => {
    const [cats, index] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { sort: "asc" },
        select: { slug: true, nameFr: true, nameAr: true, descriptionFr: true, descriptionAr: true, imageUrl: true, seoTitleFr: true, seoTitleAr: true, seoDescFr: true, seoDescAr: true },
      }),
      catalogIndex(),
    ]);
    return cats.map((c) => ({ ...c, count: index.filter((p) => p.category.slug === c.slug).length }));
  });

export const publicBrands = () =>
  cached("brands", TTL, async () => {
    const [brands, index] = await Promise.all([
      prisma.brand.findMany({
        where: { isActive: true },
        orderBy: [{ sort: "asc" }, { name: "asc" }],
        select: { slug: true, name: true, nameAr: true, country: true, descriptionFr: true, descriptionAr: true, logoUrl: true, seoTitleFr: true, seoTitleAr: true, seoDescFr: true, seoDescAr: true },
      }),
      catalogIndex(),
    ]);
    return brands.map((b) => ({ ...b, count: index.filter((p) => p.brand.slug === b.slug).length }));
  });

async function redirectFor(entity: "PRODUCT" | "CATEGORY" | "BRAND" | "PAGE", oldSlug: string) {
  const r = await prisma.slugRedirect.findUnique({ where: { entity_oldSlug: { entity, oldSlug } } });
  if (!r) return null;
  const target =
    entity === "PRODUCT" ? await prisma.product.findFirst({ where: { id: r.targetId, deletedAt: null, status: "ACTIVE" }, select: { slug: true } })
    : entity === "CATEGORY" ? await prisma.category.findFirst({ where: { id: r.targetId, isActive: true }, select: { slug: true } })
    : entity === "BRAND" ? await prisma.brand.findFirst({ where: { id: r.targetId, isActive: true }, select: { slug: true } })
    : await prisma.page.findFirst({ where: { id: r.targetId, isPublished: true }, select: { slug: true } });
  return target?.slug ?? null;
}

/** A moved slug: the route answers 301 with the new slug. */
export class MovedError extends Error {
  constructor(public readonly slug: string) {
    super("moved");
  }
}

export async function category(slug: string) {
  const c = (await publicCategories()).find((x) => x.slug === slug);
  if (c) return c;
  const moved = await redirectFor("CATEGORY", slug);
  if (moved) throw new MovedError(moved);
  throw notFound("Rayon introuvable");
}

export async function brand(slug: string) {
  const b = (await publicBrands()).find((x) => x.slug === slug);
  if (b) return b;
  const moved = await redirectFor("BRAND", slug);
  if (moved) throw new MovedError(moved);
  throw notFound("Marque introuvable");
}

// ───────────── Product detail ─────────────

export async function product(slug: string) {
  const p = await prisma.product.findUnique({
    where: { slug },
    include: {
      category: { select: { slug: true, nameFr: true, nameAr: true, isActive: true, allowsInspiredBy: true } },
      brand: { select: { slug: true, name: true, nameAr: true, country: true, logoUrl: true, isActive: true } },
      inspiredBy: { select: { slug: true, nameFr: true, nameAr: true, status: true, deletedAt: true } },
      images: { orderBy: { sort: "asc" }, select: { url: true, width: true, height: true, altFr: true, altAr: true } },
      variants: { where: { isActive: true }, orderBy: { sort: "asc" }, include: { decantSource: { select: { openMl: true, reservedMl: true } }, barcodes: { orderBy: { createdAt: "asc" }, select: { code: true } } } },
      notes: { orderBy: [{ layer: "asc" }, { sort: "asc" }], select: { layer: true, note: { select: { slug: true, nameFr: true, nameAr: true, imageUrl: true } } } },
      attributes: { select: { attributeValue: { select: { slug: true, labelFr: true, labelAr: true, sort: true, attribute: { select: { slug: true, nameFr: true, nameAr: true, sort: true } } } } } },
    },
  });
  if (!p) {
    const moved = await redirectFor("PRODUCT", slug);
    if (moved) throw new MovedError(moved);
    throw notFound("Parfum introuvable");
  }
  if (p.deletedAt) throw gone();
  if (p.status !== "ACTIVE" || !p.category.isActive || !p.brand.isActive || p.variants.length === 0) throw notFound("Parfum introuvable");

  const attrs = new Map<string, { slug: string; nameFr: string; nameAr: string; sort: number; values: { slug: string; labelFr: string; labelAr: string }[] }>();
  for (const { attributeValue: v } of p.attributes) {
    const a = attrs.get(v.attribute.slug) ?? { ...v.attribute, values: [] };
    a.values.push({ slug: v.slug, labelFr: v.labelFr, labelAr: v.labelAr });
    attrs.set(v.attribute.slug, a);
  }

  const index = await catalogIndex();
  const self = index.find((x) => x.id === p.id);
  const families = new Set(self?.attrs.famille ?? []);
  const others = index.filter((x) => x.id !== p.id);
  const related = others
    .filter((x) => x.category.slug === p.category.slug && (x.gender === p.gender || x.gender === "MIXTE" || p.gender === "MIXTE"))
    .slice(0, 8);
  const alsoLike = others
    .filter((x) => !related.includes(x) && (x.attrs.famille ?? []).some((f) => families.has(f)))
    .slice(0, 8);
  // SEO audit P3: the house's other perfumes (not already in « Dans le même rayon »), and those inspired by this one.
  const sameBrand = others.filter((x) => x.brand.slug === p.brand.slug && !related.slice(0, 4).includes(x)).slice(0, 4);
  const inspiring = others.filter((x) => x.inspiredById === p.id).slice(0, 4);

  return {
    id: p.id, slug: p.slug, nameFr: p.nameFr, nameAr: p.nameAr, gender: p.gender,
    descriptionFr: p.descriptionFr, descriptionAr: p.descriptionAr,
    seoTitleFr: p.seoTitleFr, seoTitleAr: p.seoTitleAr, seoDescFr: p.seoDescFr, seoDescAr: p.seoDescAr,
    isNew: p.isNew, isBestSeller: p.isBestSeller,
    category: { slug: p.category.slug, nameFr: p.category.nameFr, nameAr: p.category.nameAr },
    brand: { slug: p.brand.slug, name: p.brand.name, nameAr: p.brand.nameAr, country: p.brand.country, logoUrl: p.brand.logoUrl },
    // D-061: no « Inspiré de » block (nor its notice) outside the categories that allow it.
    inspiredBy: p.inspiredByName && p.category.allowsInspiredBy
      ? { name: p.inspiredByName, slug: p.inspiredBy && !p.inspiredBy.deletedAt && p.inspiredBy.status === "ACTIVE" ? p.inspiredBy.slug : null }
      : null,
    images: p.images,
    variants: p.variants.map((v) => ({
      id: v.id, concentration: v.concentration, size: Number(v.size), sizeUnit: v.sizeUnit, priceDa: v.priceDa, compareAtDa: v.compareAtDa,
      discountPercent: discountPercent(v.priceDa, v.compareAtDa), available: availableOf(v),
      // D-085: the size picker groups whole bottles and décants (D-082).
      decant: Boolean(v.decantSourceId),
      // Product JSON-LD, one Offer per size (SEO audit G10): the SKU, and the first barcode that is a global EAN-13.
      sku: v.sku,
      gtin: v.barcodes.find((b) => isGlobalGtin13(b.code))?.code ?? null,
    })),
    notes: groupNotes(p.notes),
    attributes: [...attrs.values()].sort((a, b) => a.sort - b.sort).map(({ sort: _s, ...a }) => a),
    related: related.map((c) => toCard(c)),
    alsoLike: alsoLike.map((c) => toCard(c)),
    sameBrand: sameBrand.map((c) => toCard(c)),
    inspiring: inspiring.map((c) => toCard(c)),
  };
}

type PublicNote = { slug: string; nameFr: string; nameAr: string; imageUrl: string | null };
function groupNotes(rows: { layer: "TOP" | "HEART" | "BASE"; note: PublicNote }[]) {
  const out: Record<"TOP" | "HEART" | "BASE", PublicNote[]> = { TOP: [], HEART: [], BASE: [] };
  for (const r of rows) out[r.layer].push(r.note);
  return out;
}

// ───────────── Home ─────────────

/** How many perfumes in the list carry each note (a note in two layers counts once). */
function noteCounts(list: IndexedProduct[]) {
  const out = new Map<string, { nameFr: string; nameAr: string; n: number }>();
  for (const p of list)
    for (const note of new Map(p.notes.map((x) => [x.nameFr, x])).values())
      out.set(note.nameFr, { nameFr: note.nameFr, nameAr: note.nameAr, n: (out.get(note.nameFr)?.n ?? 0) + 1 });
  return out;
}

/** Families with at least one perfume, and the three notes that set each apart: frequent in it, rarer elsewhere. */
function scentFamilies<F extends { slug: string }>(index: IndexedProduct[], families: F[]) {
  const all = noteCounts(index);
  return families
    .map((f) => {
      const own = index.filter((p) => p.attrs.famille?.includes(f.slug));
      const score = (x: { nameFr: string; n: number }) => x.n ** 2 / (all.get(x.nameFr)?.n ?? 1);
      const notes = [...noteCounts(own).values()]
        .sort((a, b) => score(b) - score(a) || a.nameFr.localeCompare(b.nameFr, "fr"))
        .slice(0, 3)
        .map(({ nameFr, nameAr }) => ({ nameFr, nameAr }));
      return { ...f, count: own.length, notes };
    })
    .filter((f) => f.count > 0);
}

export async function home() {
  const index = await catalogIndex();
  const take = (list: IndexedProduct[], n = 8) => list.slice(0, n).map((p) => toCard(p));
  return {
    newest: take(index.filter((p) => p.isNew).length >= 4 ? index.filter((p) => p.isNew) : index),
    best: take(index.filter((p) => p.isBestSeller)),
    promo: take(index.filter((p) => p.variants.some((v) => discountPercent(v.priceDa, v.compareAtDa) != null))),
    categories: await publicCategories(),
    brands: (await publicBrands()).filter((b) => b.count > 0),
    families: scentFamilies(index, (await publicAttributes()).find((a) => a.slug === "famille")?.values ?? []),
    decants: homeDecants(index),
  };
}

/**
 * D-086, the home « Décants » section: perfumes with a décant on sale (its bottle on sale too, as the filter),
 * those that can be filled now first, newest first within each, and the lowest décant price. The price counts only
 * fillable décants while there is one, so « dès 700 DA » is never a size that cannot be ordered.
 */
function homeDecants(index: IndexedProduct[], n = 4) {
  const withDecant = index.filter((p) => hasDecant(p, false));
  const fillable = (p: IndexedProduct) => hasDecant(p, true);
  const products = [...withDecant.filter(fillable), ...withDecant.filter((p) => !fillable(p))].slice(0, n);
  const decants = withDecant.flatMap((p) => p.variants.filter((v) => v.decant));
  const priced = decants.some((v) => v.available > 0) ? decants.filter((v) => v.available > 0) : decants;
  return {
    minPrice: priced.length ? Math.min(...priced.map((v) => v.priceDa)) : null,
    products: products.map((p) => toCard(p, true)),
  };
}

// ───────────── Pages & settings ─────────────

export async function page(slug: string) {
  const p = await cached(`page:${slug}`, TTL, () =>
    prisma.page.findFirst({
      where: { slug, isPublished: true },
      select: { slug: true, titleFr: true, titleAr: true, bodyFr: true, bodyAr: true, seoTitleFr: true, seoTitleAr: true, seoDescFr: true, seoDescAr: true, updatedAt: true },
    }),
  );
  if (p) return p;
  const moved = await redirectFor("PAGE", slug);
  if (moved) throw new MovedError(moved);
  throw notFound("Page introuvable");
}

/** Public subset of settings: never order/POS internals. */
export const publicSettings = () =>
  cached("settings", TTL, async () => {
    const rows = await prisma.setting.findMany({ where: { key: { in: ["store", "hours", "socials", "announcement"] } } });
    const get = (k: string) => rows.find((r) => r.key === k)?.value ?? null;
    return { store: get("store"), hours: get("hours"), socials: get("socials"), announcement: get("announcement") };
  });

export const deliveryRates = () =>
  cached("delivery", TTL, () =>
    prisma.wilaya.findMany({
      orderBy: { code: "asc" },
      select: { code: true, nameFr: true, nameAr: true, homeFeeDa: true, deskFeeDa: true, homeEnabled: true, deskEnabled: true, delayMinDays: true, delayMaxDays: true },
    }),
  );

export const communes = (wilayaCode: number) =>
  cached(`communes:${wilayaCode}`, 10 * 60_000, () =>
    prisma.commune.findMany({ where: { wilayaCode }, orderBy: { nameFr: "asc" }, select: { id: true, nameFr: true, nameAr: true, postCode: true } }),
  );

// ───────────── Sitemap (SEO.md §5) ─────────────

/** Everything indexable, with its last change. Rayons and marques with no product online are left out (thin pages). */
export const sitemapEntries = () =>
  cached("sitemap", TTL, async () => {
    const [index, categories, brands, pages, families, photos] = await Promise.all([
      catalogIndex(),
      prisma.category.findMany({ where: { isActive: true }, orderBy: { sort: "asc" }, select: { slug: true, updatedAt: true } }),
      prisma.brand.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { slug: true, updatedAt: true } }),
      prisma.page.findMany({ where: { isPublished: true }, orderBy: { slug: "asc" }, select: { slug: true, updatedAt: true } }),
      // SEO P1: the scent families, each a page of its own (/parfums/famille/<slug>).
      prisma.attributeValue.findMany({ where: { attribute: { slug: "famille" } }, orderBy: { sort: "asc" }, select: { slug: true } }),
      // SEO P4: every photo of each product, not just the first.
      prisma.productImage.findMany({ where: { product: { status: "ACTIVE", deletedAt: null } }, orderBy: [{ productId: "asc" }, { sort: "asc" }], select: { productId: true, url: true } }),
    ]);
    const photosOf = new Map<string, string[]>();
    for (const ph of photos) photosOf.set(ph.productId, [...(photosOf.get(ph.productId) ?? []), ph.url]);
    const changed = new Map(index.map((p) => [p.id, p.updatedAt]));
    // A listing changes when the rayon/marque itself or any product on it changes.
    // A rayon or brand with fewer than INDEX_MIN_PRODUCTS products is noindex, so it stays out (D-099); /decants needs one.
    const listed = (own: { slug: string; updatedAt: Date }, onIt: (p: IndexedProduct) => boolean, min = INDEX_MIN_PRODUCTS) => {
      const times = index.filter(onIt).map((p) => changed.get(p.id) ?? 0);
      return times.length >= min ? [{ slug: own.slug, updatedAt: new Date(Math.max(own.updatedAt.getTime(), ...times)).toISOString() }] : [];
    };
    const newest = Math.max(0, ...changed.values());
    return {
      catalogUpdatedAt: newest ? new Date(newest).toISOString() : null,
      products: index.map((p) => ({ slug: p.slug, updatedAt: new Date(changed.get(p.id) ?? Date.now()).toISOString(), images: photosOf.get(p.id) ?? [] })),
      categories: categories.flatMap((c) => listed(c, (p) => p.category.slug === c.slug)),
      brands: brands.flatMap((b) => listed(b, (p) => p.brand.slug === b.slug)),
      families: families.flatMap((f) => listed({ slug: f.slug, updatedAt: new Date(0) }, (p) => (p.attrs.famille ?? []).includes(f.slug))),
      pages: pages.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt.toISOString() })),
      // D-086: /decants is listed while a perfume is sold as a décant, dated by the last change on one of them.
      decants: listed({ slug: "decants", updatedAt: new Date(0) }, (p) => hasDecant(p, false), 1)[0]?.updatedAt ?? null,
    };
  });
