import { z } from "zod";
import { optionalPageQuery, pageQuery } from "../../lib/pagination.js";

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).transform((s) => (s === "" ? null : s)).nullable().optional();
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(96)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lettres minuscules, chiffres et tirets uniquement"); // → FORMAT, read as `slug.FORMAT`

export const idParam = z.object({ id: z.string().min(1).max(40) });
export const da = z.number().int().min(0).max(10_000_000);

const seo = {
  seoTitleFr: optText(70),
  seoTitleAr: optText(70),
  seoDescFr: optText(160),
  seoDescAr: optText(160),
};

const sort9999 = z.number().int().min(0).max(9999);
const sort999 = z.number().int().min(0).max(999);

const categorySchema = z.object({
  slug: slugSchema.optional(),
  nameFr: text(80).min(1),
  nameAr: text(80).min(1),
  descriptionFr: optText(1000),
  descriptionAr: optText(1000),
  sort: sort9999.default(0),
  isActive: z.boolean().default(true),
  /** D-061: products of this category may carry « Inspiré de ». */
  allowsInspiredBy: z.boolean().optional(), // no default: a PATCH that omits it keeps it (DB default false on create)
  ...seo,
});

const brandSchema = z.object({
  slug: slugSchema.optional(),
  name: text(80).min(1),
  nameAr: optText(80),
  country: optText(60),
  descriptionFr: optText(1000),
  descriptionAr: optText(1000),
  sort: sort9999.default(0),
  isActive: z.boolean().default(true),
  ...seo,
});

export const attributeSchema = z.object({
  slug: slugSchema.optional(),
  nameFr: text(60).min(1),
  nameAr: text(60).min(1),
  type: z.enum(["SINGLE", "MULTI"]),
  isFilterable: z.boolean().default(true),
  sort: sort999.default(0),
});

export const attributeValueSchema = z.object({
  slug: slugSchema.optional(),
  labelFr: text(60).min(1),
  labelAr: text(60).min(1),
  sort: sort999.default(0),
});

/*
 * PATCH bodies: `.partial()` alone keeps the defaults above (Zod 4 applies a default inside an optional),
 * so a PATCH leaving out `sort` or `isActive` would reset them to 0 / true. These take the same fields
 * without defaults: anything left out keeps its stored value.
 */
export const categoryPatchSchema = categorySchema.partial().extend({ sort: sort9999.optional(), isActive: z.boolean().optional() });
export const brandPatchSchema = brandSchema.partial().extend({ sort: sort9999.optional(), isActive: z.boolean().optional() });
export const attributePatchSchema = attributeSchema.partial().extend({ isFilterable: z.boolean().optional(), sort: sort999.optional() });
export const attributeValuePatchSchema = attributeValueSchema.partial().extend({ sort: sort999.optional() });

export const noteSchema = z.object({ slug: slugSchema.optional(), nameFr: text(60).min(1), nameAr: text(60).min(1) });

/**
 * Create forms may carry images uploaded before the first save (`POST /catalog/uploads`, D-059).
 * Only the create routes accept them; edits keep using the entity's own image routes.
 */
const pendingImageId = z.string().min(1).max(40);
export const MAX_PRODUCT_IMAGES = 12;
export const categoryCreateSchema = categorySchema.extend({ imageId: pendingImageId.optional() });
export const brandCreateSchema = brandSchema.extend({ imageId: pendingImageId.optional() });
export const noteCreateSchema = noteSchema.extend({ imageId: pendingImageId.optional() });
export const searchQuery = z.object({ q: text(80).optional() });
/** Brands and notes: optional search, optional page (no page → the full list for dropdowns). */
export const taxonomyListQuery = searchQuery.extend(optionalPageQuery.shape);
export type TaxonomyListQuery = z.infer<typeof taxonomyListQuery>;

const barcodeSchema = z.string().trim().regex(/^[0-9A-Za-z-]{4,32}$/, "Code-barres invalide");

export const variantSchema = z
  .object({
    id: z.string().max(40).optional(),
    sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,40}$/).optional(),
    concentration: z.enum(["EXTRAIT", "PARFUM", "EDP", "EDT", "EDC", "HUILE", "BRUME"]).nullable(),
    size: z.number().positive().max(10_000),
    sizeUnit: z.enum(["ML", "G"]).default("ML"),
    priceDa: da.min(1),
    compareAtDa: da.nullable().default(null),
    /** Initial stock, used only when the variant is created; later changes go through Stock (Phase 5). */
    stock: z.number().int().min(0).max(100_000).default(0),
    lowStockThreshold: z.number().int().min(0).max(1000).default(2),
    isActive: z.boolean().default(true),
    barcodes: z.array(barcodeSchema).max(20).default([]),
    /**
     * D-082: the full bottle this décant is poured from, by id (a saved size of this product) or by
     * its index in `variants` (a bottle added in the same save). null: not a décant.
     */
    decantSourceId: z.string().min(1).max(40).nullable().default(null),
    decantSourceIndex: z.number().int().min(0).max(19).nullable().default(null),
  })
  .refine((v) => v.compareAtDa == null || v.compareAtDa > v.priceDa, {
    message: "Le prix barré doit être supérieur au prix",
    path: ["compareAtDa"],
    params: { code: "COMPARE_AT_LOW" },
  });

const ids = z.array(z.string().min(1).max(40)).max(40);

const productFields = z.object({
  /** The `updatedAt` the editor loaded: a save over a newer version is refused (PRODUCT_STALE, audit E3). */
  expectedUpdatedAt: z.iso.datetime().optional(),
  slug: slugSchema.optional(),
  nameFr: text(120).min(1),
  nameAr: optText(120),
  gender: z.enum(["HOMME", "FEMME", "MIXTE"]),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
  categoryId: z.string().min(1).max(40),
  brandId: z.string().min(1).max(40),
  descriptionFr: optText(5000),
  descriptionAr: optText(5000),
  inspiredByName: optText(120),
  inspiredByProductId: z.string().max(40).nullable().optional(),
  isNew: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  ...seo,
  variants: z.array(variantSchema).min(1, "Au moins une contenance").max(20),
  notes: z.object({ TOP: ids, HEART: ids, BASE: ids }).default({ TOP: [], HEART: [], BASE: [] }),
  attributeValueIds: z.array(z.string().min(1).max(40)).max(60).default([]),
});
type DecantLine = {
  id?: string; concentration: string | null; size: number; sizeUnit: "ML" | "G"; decantSourceId: string | null; decantSourceIndex: number | null;
};

/** Index of the line a décant is poured from; null when the line is not a décant, -1 when the reference is unknown. */
export function decantSourceOf(variants: DecantLine[], i: number): number | null {
  const v = variants[i];
  if (!v) return null;
  if (v.decantSourceIndex != null) return v.decantSourceIndex < variants.length ? v.decantSourceIndex : -1;
  if (v.decantSourceId) return variants.findIndex((x) => x.id === v.decantSourceId);
  return null;
}

/** D-082 rules a décant line must meet within the form: same product, ml, smaller, same concentration. */
type LineIssue = { path: (string | number)[]; message: string; params: Record<string, string | number> & { code: string } };
function decantIssues(variants: DecantLine[]): LineIssue[] {
  const out: LineIssue[] = [];
  variants.forEach((v, i) => {
    const j = decantSourceOf(variants, i);
    if (j === null) return;
    const path = ["variants", i, "decantSourceId"];
    const add = (message: string, code: string, extra: Record<string, number> = {}) => out.push({ path, message, params: { code, ...extra } });
    if (v.decantSourceId && v.decantSourceIndex != null) return add("Choisissez le flacon d’origine une seule fois.", "DECANT_SOURCE_TWICE");
    if (j < 0) return add("Le flacon d’origine d’un décant doit être une contenance de ce produit.", "DECANT_SOURCE_UNKNOWN");
    if (j === i) return add("Une contenance ne peut pas être son propre décant.", "DECANT_SELF");
    const src = variants[j];
    if (!src) return add("Le flacon d’origine d’un décant doit être une contenance de ce produit.", "DECANT_SOURCE_UNKNOWN");
    if (decantSourceOf(variants, j) !== null) return add("Le flacon d’origine est lui-même un décant : choisissez un flacon entier.", "DECANT_OF_DECANT");
    if (v.sizeUnit !== "ML" || src.sizeUnit !== "ML") return add("Un décant et son flacon se mesurent en ml.", "DECANT_UNIT");
    if (!Number.isInteger(v.size)) return add("La taille d’un décant se donne en ml entiers.", "DECANT_WHOLE_ML");
    if (v.size >= src.size) return add(`Un décant doit être plus petit que son flacon (${src.size} ml).`, "DECANT_NOT_SMALLER", { size: src.size });
    if (v.concentration !== src.concentration) return add("Un décant a la même concentration que son flacon d’origine.", "DECANT_CONCENTRATION");
  });
  return out;
}

/** Concentration + size + unit: two sizes of one product may not share it (the size sheet refuses it too, D-083). */
const sizeKey = (v: { concentration: string | null; size: number; sizeUnit: string }) => `${v.concentration ?? ""}|${v.size}|${v.sizeUnit}`;

function refineProduct(p: z.infer<typeof productFields>, ctx: z.RefinementCtx) {
  for (const issue of decantIssues(p.variants)) ctx.addIssue({ code: "custom", ...issue });
  const keys = p.variants.map(sizeKey);
  keys.forEach((k, i) => {
    const first = keys.indexOf(k);
    if (first !== i) ctx.addIssue({ code: "custom", message: `Cette contenance existe déjà (ligne ${first + 1})`, path: ["variants", i, "size"], params: { code: "DUPLICATE_SIZE", line: first + 1 } });
  });
  const codes = p.variants.flatMap((v) => v.barcodes);
  const dup = codes.find((c, i) => codes.indexOf(c) !== i);
  if (dup) ctx.addIssue({ code: "custom", message: `Code-barres en double : ${dup}`, path: ["variants"], params: { code: "BARCODE_DUPLICATE", barcode: dup } });
  const skus = p.variants.map((v) => v.sku).filter(Boolean);
  if (new Set(skus).size !== skus.length) ctx.addIssue({ code: "custom", message: "SKU en double", path: ["variants"], params: { code: "SKU_DUPLICATE" } });
}
export const productSchema = productFields.superRefine(refineProduct);
export type ProductInput = z.infer<typeof productSchema>;

/** First save: the product plus its photos uploaded beforehand, in display order (first = cover), with alt text. */
export const productCreateSchema = productFields
  .extend({
    images: z
      .array(z.object({ id: pendingImageId, altFr: optText(160), altAr: optText(160) }))
      .max(MAX_PRODUCT_IMAGES, `${MAX_PRODUCT_IMAGES} images maximum par produit`)
      .default([]),
  })
  .superRefine(refineProduct);
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const productListQuery = pageQuery.extend({
  q: text(80).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
  categoryId: z.string().max(40).optional(),
  brandId: z.string().max(40).optional(),
  gender: z.enum(["HOMME", "FEMME", "MIXTE"]).optional(),
  lowStock: z.enum(["true", "false"]).optional(),
  /** Products an Arabic shopper would read in French (i18n audit P3). */
  arabic: z.enum(["missing"]).optional(),
  sort: z.enum(["updated", "name", "created"]).default("updated"),
});

export const bulkSchema = z.object({
  ids: z.array(z.string().min(1).max(40)).min(1).max(200),
  action: z.enum(["activate", "draft", "archive", "flagNew", "unflagNew", "flagBestSeller", "unflagBestSeller", "flagFeatured", "unflagFeatured"]),
});

export const imageOrderSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(30) });
export const imageAltSchema = z.object({ altFr: optText(160), altAr: optText(160) });
