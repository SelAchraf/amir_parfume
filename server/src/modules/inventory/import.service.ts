import { audit } from "../../lib/audit.js";
import { coded } from "../../lib/errors.js";
import { toAppError } from "../../lib/error-map.js";
import { prisma } from "../../lib/prisma.js";
import { slugify } from "../../lib/slug.js";
import { fold } from "../../lib/text.js";
import type { AuthUser } from "../../middleware/auth.js";
import { productSchema, type ProductInput } from "../catalog/catalog.schema.js";
import * as products from "../catalog/products.service.js";

/**
 * Product import from the xlsx model (D-062) or a CSV: one row per size (variant). Rows with the
 * same brand + name form one product. New products only: a product already in the catalogue is
 * reported and skipped, so an import can never overwrite the owner's edits. Nothing else is
 * created: brand and category must already exist, and gender, concentration, unit and status must
 * be known values (an empty unit means ml, an empty status brouillon); any other value is a line
 * error. The model's two example rows are skipped while untouched. Initial stock is recorded as a
 * RECEPTION movement (D-029). A dry run validates without writing.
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
export const TEMPLATE_HEADER = ["marque", "nom", "nom_ar", "categorie", "genre", "concentration", "contenance", "unite", "prix", "prix_barre", "stock", "seuil", "codes_barres", "inspire_de", "description", "description_ar", "statut"] as const;
export type TemplateColumn = (typeof TEMPLATE_HEADER)[number];
export const TEMPLATE_REQUIRED: readonly TemplateColumn[] = ["marque", "nom", "categorie", "genre", "contenance", "prix"];

/** Values offered by the model's drop-down lists; each one is a key the maps below accept. */
export const GENDER_VALUES = ["homme", "femme", "mixte"];
export const CONCENTRATION_LABELS = ["Extrait de parfum", "Parfum", "Eau de parfum", "Eau de toilette", "Eau de cologne", "Huile parfumée", "Brume parfumée"];
export const UNIT_VALUES = ["ml", "g"];
export const STATUS_VALUES = ["brouillon", "en ligne"];

/** The model's two example rows (D-062), skipped by the import while left as they are. */
export const EXAMPLE_ROWS: Record<TemplateColumn, string | number>[] = [
  {
    marque: "Lattafa", nom: "Khamrah", nom_ar: "خمرة", categorie: "orientaux", genre: "mixte", concentration: "Eau de parfum", contenance: 100, unite: "ml",
    prix: 6900, prix_barre: "", stock: 5, seuil: 2, codes_barres: "6291108730515", inspire_de: "", description: "Cannelle, datte et praline.", description_ar: "قرفة وتمر وبرالين.", statut: "brouillon",
  },
  {
    marque: "Lattafa", nom: "Khamrah", nom_ar: "", categorie: "orientaux", genre: "mixte", concentration: "Eau de parfum", contenance: 10, unite: "ml",
    prix: 1200, prix_barre: "", stock: 8, seuil: "", codes_barres: "", inspire_de: "", description: "", description_ar: "", statut: "brouillon",
  },
];

/** Lookups are Maps, not object literals: « constructor » or « __proto__ » must not resolve to anything. */
const GENDERS = new Map<string, ProductInput["gender"]>([
  ["homme", "HOMME"], ["h", "HOMME"], ["men", "HOMME"], ["رجالي", "HOMME"],
  ["femme", "FEMME"], ["f", "FEMME"], ["women", "FEMME"], ["نسائي", "FEMME"],
  ["mixte", "MIXTE"], ["unisexe", "MIXTE"], ["unisex", "MIXTE"], ["مختلط", "MIXTE"],
]);
const CONCENTRATIONS = new Map<string, NonNullable<ProductInput["variants"][number]["concentration"]>>([
  ["edp", "EDP"], ["eau de parfum", "EDP"], ["edt", "EDT"], ["eau de toilette", "EDT"], ["edc", "EDC"], ["eau de cologne", "EDC"],
  ["extrait", "EXTRAIT"], ["extrait de parfum", "EXTRAIT"], ["parfum", "PARFUM"], ["huile", "HUILE"], ["huile parfumee", "HUILE"],
  ["brume", "BRUME"], ["body mist", "BRUME"], ["brume parfumee", "BRUME"],
]);
const STATUSES = new Map<string, ProductInput["status"]>([
  ["brouillon", "DRAFT"], ["draft", "DRAFT"], ["en ligne", "ACTIVE"], ["actif", "ACTIVE"], ["active", "ACTIVE"], ["publie", "ACTIVE"], ["archive", "ARCHIVED"],
]);
const UNITS = new Map<string, "ML" | "G">([["ml", "ML"], ["g", "G"], ["gr", "G"], ["grammes", "G"]]);

/** A column header as written in the model (« marque * ») or by hand (« Nom FR »). */
const headerKey = (h: string) => fold(h.replace(/\*/g, ""));
/** Example rows are compared loosely: Excel may save « 6900 » as « 6 900 » in a CSV. */
const loose = (v: string | number) => fold(String(v)).replace(/\s+/g, "");

const FIELD_FR: Record<string, string> = {
  nameFr: "nom", nameAr: "nom_ar", priceDa: "prix", compareAtDa: "prix_barre", size: "contenance", stock: "stock",
  lowStockThreshold: "seuil", barcodes: "codes_barres", descriptionFr: "description", descriptionAr: "description_ar", inspiredByName: "inspire_de",
};

const int = (s: string) => {
  const clean = s.replace(/[\s\u00a0\u202f]|da|dzd/gi, "");
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
};

export type ImportReport = {
  /** Rows with at least one value, example rows excluded. */
  rows: number;
  /** The model's example rows found untouched and skipped. */
  examples: number;
  products: { brand: string; name: string; lines: number[]; variants: number; action: "create" | "skip" }[];
  errors: { line: number; message: string }[];
  committed: boolean;
  created: number;
};

type Group = { lines: number[]; brand: string; name: string; input: ProductInput };

const columnOf = (header: string): Column | undefined => {
  const key = headerKey(header);
  return (Object.entries(COLUMNS) as [Column, readonly string[]][]).find(([, names]) => names.includes(key))?.[0];
};
const EXAMPLES = EXAMPLE_ROWS.map((row) => {
  const out = new Map<Column, string>();
  for (const [name, value] of Object.entries(row)) {
    const col = columnOf(name);
    if (col) out.set(col, loose(value));
  }
  return out;
});

/**
 * `table` is the file as rows of cells, header first (`parseCsv` or `readXlsxRows`). Rows with no
 * value are skipped; line numbers are the row's position in the file (Excel's row number).
 */
export async function importProducts(by: AuthUser, table: string[][], dryRun: boolean, ip?: string): Promise<ImportReport> {
  const report: ImportReport = { rows: 0, examples: 0, products: [], errors: [], committed: false, created: 0 };
  const header = table[0];
  if (!header?.some((h) => h.trim())) {
    report.errors.push({ line: 1, message: "Fichier vide" });
    return report;
  }
  const index = new Map<Column, number>();
  header.forEach((h, i) => {
    const col = columnOf(h);
    if (col && !index.has(col)) index.set(col, i);
  });
  const missing = REQUIRED.filter((c) => !index.has(c));
  if (missing.length) {
    report.errors.push({ line: 1, message: `Colonnes obligatoires absentes : ${missing.map((c) => COLUMNS[c][0]).join(", ")}` });
    return report;
  }
  const body = table.slice(1, 1001);
  if (table.length > 1001) report.errors.push({ line: 1002, message: "1 000 lignes au maximum par import" });

  const [categories, brands, existing, knownCodes] = await Promise.all([
    prisma.category.findMany({ select: { id: true, slug: true, nameFr: true, nameAr: true, allowsInspiredBy: true } }),
    prisma.brand.findMany({ select: { id: true, name: true, slug: true } }),
    prisma.product.findMany({ where: { deletedAt: null }, select: { nameFr: true, brand: { select: { name: true } } } }),
    prisma.barcode.findMany({ select: { code: true } }),
  ]);
  const brandByKey = new Map(brands.flatMap((b) => [[fold(b.name), b.id] as const, [b.slug, b.id] as const]));
  const catByKey = new Map(categories.flatMap((c) => [[c.slug, c.id] as const, [fold(c.nameFr), c.id] as const, [fold(c.nameAr), c.id] as const]));
  const inspiredOk = new Set(categories.filter((c) => c.allowsInspiredBy).map((c) => c.id));
  const existingKeys = new Set(existing.map((p) => `${fold(p.brand.name)}|${fold(p.nameFr)}`));
  const usedCodes = new Set(knownCodes.map((b) => b.code));
  const fileCodes = new Map<string, number>();

  const groups = new Map<string, Group>();
  body.forEach((cells, i) => {
    const line = i + 2;
    if (!cells.some((c) => c.trim())) return;
    const get = (c: Column) => {
      const at = index.get(c);
      return at === undefined ? "" : (cells[at] ?? "").trim();
    };
    if (EXAMPLES.some((ex) => [...index.keys()].every((c) => loose(get(c)) === (ex.get(c) ?? "")))) {
      report.examples++;
      return;
    }
    report.rows++;
    const err = (message: string) => report.errors.push({ line, message });
    const brand = get("brand");
    const name = get("name");
    if (!brand || !name) return err("Marque et nom obligatoires");
    const brandId = brandByKey.get(fold(brand)) ?? brandByKey.get(slugify(brand));
    if (!brandId) return err(`Marque « ${brand} » inconnue : créez-la d’abord dans Catalogue › Marques`);

    const gender = GENDERS.get(fold(get("gender")));
    if (!gender) return err(`Genre « ${get("gender")} » inconnu (homme, femme ou mixte)`);
    const categoryId = catByKey.get(fold(get("category"))) ?? catByKey.get(get("category").toLowerCase());
    if (!categoryId) return err(`Catégorie « ${get("category")} » inconnue : créez-la d’abord dans Catalogue › Catégories`);
    if (get("inspiredBy") && !inspiredOk.has(categoryId)) return err(products.INSPIRED_BY_NOT_ALLOWED);
    const concRaw = fold(get("concentration"));
    const concentration = concRaw ? CONCENTRATIONS.get(concRaw) : null;
    if (concentration === undefined) return err(`Concentration « ${get("concentration")} » inconnue`);
    const size = Number(get("size").replace(",", ".").replace(/\s*(ml|g|gr)$/i, ""));
    // An empty unit means ml, unless the size itself says grams (« 50 g »).
    const sizeUnit = UNITS.get(fold(get("unit") || (/\d\s*(g|gr)$/i.test(get("size")) ? "g" : "ml")));
    if (!sizeUnit) return err(`Unité « ${get("unit")} » inconnue (ml ou g)`);
    const priceDa = int(get("price"));
    const compareRaw = get("compareAt");
    const compareAtDa = compareRaw ? int(compareRaw) : null;
    const stockRaw = get("stock");
    const stock = stockRaw ? int(stockRaw) : 0;
    const thresholdRaw = get("threshold");
    const lowStockThreshold = thresholdRaw ? int(thresholdRaw) : 2;
    if ([priceDa, compareAtDa ?? 0, stock, lowStockThreshold].some(Number.isNaN)) return err("Prix, prix barré, stock et seuil : nombres entiers en DA, sans décimales");
    // An empty status means brouillon; anything else must be a known value.
    const statusRaw = fold(get("status"));
    const status = statusRaw ? STATUSES.get(statusRaw) : "DRAFT";
    if (!status) return err(`Statut « ${get("status")} » inconnu (brouillon ou en ligne)`);
    const barcodes = get("barcodes").split(/[\s|,]+/).filter(Boolean);
    for (const code of barcodes) {
      if (usedCodes.has(code)) return err(`Le code-barres ${code} existe déjà dans le catalogue`);
      const seen = fileCodes.get(code);
      if (seen) return err(`Le code-barres ${code} est aussi à la ligne ${seen}`);
      fileCodes.set(code, line);
    }

    const key = `${fold(brand)}|${fold(name)}`;
    const variant = { concentration, size, sizeUnit, priceDa, compareAtDa, stock, lowStockThreshold, barcodes };
    const group = groups.get(key);
    if (group) {
      group.lines.push(line);
      (group.input.variants as unknown[]).push(variant);
      return;
    }
    groups.set(key, {
      lines: [line], brand, name,
      input: {
        nameFr: name, nameAr: get("nameAr"), gender, status, categoryId, brandId,
        inspiredByName: get("inspiredBy"), descriptionFr: get("descriptionFr"), descriptionAr: get("descriptionAr"),
        variants: [variant],
      } as unknown as ProductInput,
    });
  });

  const ready: Group[] = [];
  for (const [key, g] of groups) {
    const skip = existingKeys.has(key);
    report.products.push({ brand: g.brand, name: g.name, lines: g.lines, variants: g.input.variants.length, action: skip ? "skip" : "create" });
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
  if (dryRun || report.errors.length || !ready.length) return report;

  // Each product goes through the normal catalogue path (SKU, slug, stock movement).
  for (const g of ready) {
    try {
      await products.create(by, g.input, ip);
    } catch (err) {
      // Each product is its own transaction: those already created stay. Say so, keep the audit row, and
      // let the same file be dropped again (created products are skipped by brand + name). Audit E12.
      const line = g.lines[0] ?? 0;
      await audit(prisma, { userId: by.id, action: "product.import", entity: "Product", diff: { created: report.created, stoppedAtLine: line }, ip }).catch(() => undefined);
      // The refusal is mapped like any other (a database refusal is a 409, not a 500) and named in the message,
      // so the owner knows what to fix on that line (server audit B5).
      const why = toAppError(err);
      const reason = why.status < 500 ? ` (${why.message})` : "";
      throw Object.assign(
        coded(why.status, "IMPORT_PARTIAL", `Import interrompu à la ligne ${line}${reason} : ${report.created} produit(s) déjà créé(s). Corrigez cette ligne et déposez de nouveau le même fichier : les produits créés seront ignorés.`, { created: report.created, line, reason: why.code }),
        { cause: err },
      );
    }
    report.created++;
  }
  await audit(prisma, { userId: by.id, action: "product.import", entity: "Product", diff: { created: report.created }, ip });
  report.committed = true;
  return report;
}
