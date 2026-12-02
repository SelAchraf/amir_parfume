import { audit } from "../../lib/audit.js";
import { parseCsv } from "../../lib/csv.js";
import { prisma } from "../../lib/prisma.js";
import { slugify } from "../../lib/slug.js";
import { fold } from "../../lib/text.js";
import type { AuthUser } from "../../middleware/auth.js";
import { productSchema, type ProductInput } from "../catalog/catalog.schema.js";
import * as products from "../catalog/products.service.js";
import { uniqueSlug } from "../catalog/slugs.js";

/**
 * CSV product import: one row per size (variant). Rows with the same brand + name form one
 * product. New products only: a product already in the catalogue is reported and skipped, so an
 * import can never overwrite the owner's edits. Missing brands are created; categories must exist.
 * Initial stock is recorded as a RECEPTION movement (D-029). A dry run validates without writing.
 */

const COLUMNS = {
  brand: ["marque", "brand"],
  name: ["nom", "nom fr", "produit", "name"],
  nameAr: ["nom ar", "nom arabe"],
  category: ["categorie", "category", "rayon"],
  gender: ["genre", "gender"],
  concentration: ["concentration"],
  size: ["contenance", "taille", "volume", "size"],
  unit: ["unite", "unit"],
  price: ["prix", "prix da", "price"],
  compareAt: ["prix barre", "ancien prix", "compare at"],
  stock: ["stock", "quantite"],
  threshold: ["seuil", "seuil alerte"],
  barcodes: ["codes barres", "code barres", "code barre", "codes barre", "barcode", "barcodes", "ean"],
  inspiredBy: ["inspire de", "inspired by"],
  descriptionFr: ["description", "description fr"],
  descriptionAr: ["description ar"],
  status: ["statut", "status"],
} as const;
type Column = keyof typeof COLUMNS;
const REQUIRED: Column[] = ["brand", "name", "category", "gender", "size", "price"];
export const TEMPLATE_HEADER = ["marque", "nom", "nom_ar", "categorie", "genre", "concentration", "contenance", "unite", "prix", "prix_barre", "stock", "seuil", "codes_barres", "inspire_de", "description", "description_ar", "statut"];

const GENDERS: Record<string, ProductInput["gender"]> = {
  homme: "HOMME", h: "HOMME", men: "HOMME", رجالي: "HOMME",
  femme: "FEMME", f: "FEMME", women: "FEMME", نسائي: "FEMME",
  mixte: "MIXTE", unisexe: "MIXTE", unisex: "MIXTE", m: "MIXTE", مختلط: "MIXTE",
};
const CONCENTRATIONS: Record<string, NonNullable<ProductInput["variants"][number]["concentration"]>> = {
  edp: "EDP", "eau de parfum": "EDP", edt: "EDT", "eau de toilette": "EDT", edc: "EDC", "eau de cologne": "EDC",
  extrait: "EXTRAIT", "extrait de parfum": "EXTRAIT", parfum: "PARFUM", huile: "HUILE", "huile parfumee": "HUILE",
  brume: "BRUME", "body mist": "BRUME", "brume parfumee": "BRUME",
};
const STATUSES: Record<string, ProductInput["status"]> = {
  brouillon: "DRAFT", draft: "DRAFT", "en ligne": "ACTIVE", actif: "ACTIVE", active: "ACTIVE", publie: "ACTIVE", archive: "ARCHIVED",
};

const FIELD_FR: Record<string, string> = {
  nameFr: "nom", nameAr: "nom_ar", priceDa: "prix", compareAtDa: "prix_barre", size: "contenance", stock: "stock",
  lowStockThreshold: "seuil", barcodes: "codes_barres", descriptionFr: "description", descriptionAr: "description_ar", inspiredByName: "inspire_de",
};

const int = (s: string) => {
  const clean = s.replace(/[\s\u00a0\u202f]|da|dzd/gi, "");
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
};

export type ImportReport = {
  rows: number;
  products: { brand: string; name: string; lines: number[]; variants: number; action: "create" | "skip"; newBrand: boolean }[];
  newBrands: string[];
  errors: { line: number; message: string }[];
  committed: boolean;
  created: number;
};

type Group = { lines: number[]; brand: string; name: string; input: ProductInput; newBrand: boolean };

export async function importProducts(by: AuthUser, text: string, dryRun: boolean, ip?: string): Promise<ImportReport> {
  const report: ImportReport = { rows: 0, products: [], newBrands: [], errors: [], committed: false, created: 0 };
  const table = parseCsv(text);
  const header = table[0];
  if (!header) {
    report.errors.push({ line: 1, message: "Fichier vide" });
    return report;
  }
  const index = new Map<Column, number>();
  header.forEach((h, i) => {
    const key = fold(h);
    for (const [col, names] of Object.entries(COLUMNS) as [Column, readonly string[]][]) if (names.includes(key) && !index.has(col)) index.set(col, i);
  });
  const missing = REQUIRED.filter((c) => !index.has(c));
  if (missing.length) {
    report.errors.push({ line: 1, message: `Colonnes obligatoires absentes : ${missing.map((c) => COLUMNS[c][0]).join(", ")}` });
    return report;
  }
  const body = table.slice(1, 1001);
  if (table.length > 1001) report.errors.push({ line: 1002, message: "1 000 lignes au maximum par import" });
  report.rows = body.length;

  const [categories, brands, existing, knownCodes] = await Promise.all([
    prisma.category.findMany({ select: { id: true, slug: true, nameFr: true, nameAr: true } }),
    prisma.brand.findMany({ select: { id: true, name: true, slug: true } }),
    prisma.product.findMany({ where: { deletedAt: null }, select: { nameFr: true, brand: { select: { name: true } } } }),
    prisma.barcode.findMany({ select: { code: true } }),
  ]);
  const brandByKey = new Map(brands.flatMap((b) => [[fold(b.name), b.id] as const, [b.slug, b.id] as const]));
  const catByKey = new Map(categories.flatMap((c) => [[c.slug, c.id] as const, [fold(c.nameFr), c.id] as const, [fold(c.nameAr), c.id] as const]));
  const existingKeys = new Set(existing.map((p) => `${fold(p.brand.name)}|${fold(p.nameFr)}`));
  const usedCodes = new Set(knownCodes.map((b) => b.code));
  const fileCodes = new Map<string, number>();

  const groups = new Map<string, Group>();
  body.forEach((cells, i) => {
    const line = i + 2;
    const get = (c: Column) => {
      const at = index.get(c);
      return at === undefined ? "" : (cells[at] ?? "").trim();
    };
    const err = (message: string) => report.errors.push({ line, message });
    const brand = get("brand");
    const name = get("name");
    if (!brand || !name) return err("Marque et nom obligatoires");

    const gender = GENDERS[fold(get("gender"))];
    if (!gender) return err(`Genre « ${get("gender")} » inconnu (homme, femme ou mixte)`);
    const categoryId = catByKey.get(fold(get("category"))) ?? catByKey.get(get("category").toLowerCase());
    if (!categoryId) return err(`Catégorie « ${get("category")} » inconnue : créez-la d’abord dans Catalogue › Catégories`);
    const concRaw = fold(get("concentration"));
    const concentration = concRaw ? CONCENTRATIONS[concRaw] : null;
    if (concRaw && !concentration) return err(`Concentration « ${get("concentration")} » inconnue`);
    const size = Number(get("size").replace(",", ".").replace(/\s*(ml|g|gr)$/i, ""));
    const unitRaw = fold(get("unit") || (/\d\s*(g|gr)$/i.test(get("size")) ? "g" : "ml"));
    const sizeUnit = unitRaw === "g" || unitRaw === "gr" || unitRaw === "grammes" ? "G" : unitRaw === "ml" ? "ML" : null;
    if (!sizeUnit) return err(`Unité « ${get("unit")} » inconnue (ml ou g)`);
    const priceDa = int(get("price"));
    const compareRaw = get("compareAt");
    const compareAtDa = compareRaw ? int(compareRaw) : null;
    const stockRaw = get("stock");
    const stock = stockRaw ? int(stockRaw) : 0;
    const thresholdRaw = get("threshold");
    const lowStockThreshold = thresholdRaw ? int(thresholdRaw) : 2;
    if ([priceDa, compareAtDa ?? 0, stock, lowStockThreshold].some(Number.isNaN)) return err("Prix, prix barré, stock et seuil : nombres entiers en DA, sans décimales");
    const barcodes = get("barcodes").split(/[\s|,]+/).filter(Boolean);
    for (const code of barcodes) {
      if (usedCodes.has(code)) return err(`Le code-barres ${code} existe déjà dans le catalogue`);
      const seen = fileCodes.get(code);
      if (seen) return err(`Le code-barres ${code} est aussi à la ligne ${seen}`);
      fileCodes.set(code, line);
    }
    const statusRaw = fold(get("status"));
    const status = statusRaw ? STATUSES[statusRaw] : "DRAFT";
    if (!status) return err(`Statut « ${get("status")} » inconnu (brouillon ou en ligne)`);

    const key = `${fold(brand)}|${fold(name)}`;
    const variant = { concentration, size, sizeUnit, priceDa, compareAtDa, stock, lowStockThreshold, barcodes };
    const group = groups.get(key);
    if (group) {
      group.lines.push(line);
      (group.input.variants as unknown[]).push(variant);
      return;
    }
    const brandId = brandByKey.get(fold(brand)) ?? brandByKey.get(slugify(brand));
    groups.set(key, {
      lines: [line], brand, name, newBrand: !brandId,
      input: {
        nameFr: name, nameAr: get("nameAr"), gender, status, categoryId, brandId: brandId ?? "new-brand",
        inspiredByName: get("inspiredBy"), descriptionFr: get("descriptionFr"), descriptionAr: get("descriptionAr"),
        variants: [variant],
      } as unknown as ProductInput,
    });
  });

  const ready: Group[] = [];
  for (const [key, g] of groups) {
    const skip = existingKeys.has(key);
    report.products.push({ brand: g.brand, name: g.name, lines: g.lines, variants: g.input.variants.length, action: skip ? "skip" : "create", newBrand: g.newBrand });
    if (skip) continue;
    const parsed = productSchema.safeParse(g.input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues.slice(0, 3)) {
        const path = issue.path.map(String);
        const variantIdx = path[0] === "variants" && path[1] !== undefined ? Number(path[1]) : -1;
        const line = (variantIdx >= 0 ? g.lines[variantIdx] : undefined) ?? g.lines[0] ?? 0;
        const field = FIELD_FR[path[path.length - 1] ?? ""] ?? path.join(".");
        report.errors.push({ line, message: `${g.brand} ${g.name} — ${field} : ${issue.message}` });
      }
      continue;
    }
    g.input = parsed.data;
    ready.push(g);
  }
  report.newBrands = [...new Set(ready.filter((g) => g.newBrand).map((g) => g.brand))];
  if (dryRun || report.errors.length || !ready.length) return report;

  // Commit: brands first, then each product through the normal catalogue path (SKU, slug, stock movement).
  const created = new Map<string, string>();
  for (const name of report.newBrands) {
    const b = await prisma.brand.create({ data: { name, slug: await uniqueSlug("brand", slugify(name) || "marque") } });
    created.set(fold(name), b.id);
  }
  for (const g of ready) {
    const brandId = (g.newBrand ? created.get(fold(g.brand)) : undefined) ?? g.input.brandId;
    await products.create(by, { ...g.input, brandId }, ip);
    report.created++;
  }
  await audit(prisma, { userId: by.id, action: "product.import", entity: "Product", diff: { created: report.created, brands: report.newBrands }, ip });
  report.committed = true;
  return report;
}
