import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = <T>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "seeds", name), "utf8")) as T;

type Wilaya = {
  code: number;
  homeFeeDa: number;
  deskFeeDa: number;
  delayMinDays: number;
  delayMaxDays: number;
};
type Commune = { id: number; wilayaCode: number; nameFr: string; nameAr: string };
type Variant = {
  sku: string;
  concentration: string | null;
  sizeUnit: string;
  priceDa: number;
  compareAtDa: number | null;
  stock: number;
  barcodes: string[];
};
type Product = {
  slug: string;
  brand: string;
  category: string;
  gender: string;
  inspiredByName?: string | null;
  notes: Record<string, string[]>;
  attributes: Record<string, string[]>;
  variants: Variant[];
  images: string[];
};

const { wilayas } = read<{ wilayas: Wilaya[] }>("delivery-rates.json");
const communes = read<Commune[]>("communes.json");
const { products } = read<{ products: Product[] }>("demo-products.json");
const slugs = (f: string) => new Set(read<{ slug: string }[]>(f).map((x) => x.slug));
const categories = slugs("categories.json");
const brands = slugs("brands.json");
const notes = slugs("notes.json");
const attributes = read<{ slug: string; values: { slug: string }[] }[]>("attributes.json");

const isEan13 = (code: string) => {
  if (!/^\d{13}$/.test(code)) return false;
  const sum = [...code.slice(0, 12)].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code[12]);
};

describe("delivery seed", () => {
  it("has exactly the 69 official wilayas, numbered 1..69", () => {
    expect(wilayas.map((w) => w.code)).toEqual(Array.from({ length: 69 }, (_, i) => i + 1));
  });
  it("has integer fees and coherent delays", () => {
    for (const w of wilayas) {
      expect(Number.isInteger(w.homeFeeDa) && Number.isInteger(w.deskFeeDa)).toBe(true);
      expect(w.delayMinDays).toBeLessThanOrEqual(w.delayMaxDays);
    }
  });
  it("has 1541 unique communes, each in a known wilaya, every wilaya non-empty", () => {
    expect(communes).toHaveLength(1541);
    expect(new Set(communes.map((c) => c.id)).size).toBe(1541);
    for (const c of communes) {
      expect(c.wilayaCode).toBeGreaterThanOrEqual(1);
      expect(c.wilayaCode).toBeLessThanOrEqual(69);
    }
    expect(new Set(communes.map((c) => c.wilayaCode)).size).toBe(69);
  });
  it("contains the store's commune (Mohammadia, Alger)", () => {
    expect(communes.find((c) => c.id === 582)).toMatchObject({
      wilayaCode: 16,
      nameFr: "Mohammadia",
    });
  });
});

describe("categories seed (D-061)", () => {
  const rows = read<{ slug: string; allowsInspiredBy?: boolean }[]>("categories.json");
  it("allows « Inspiré de » for Inspirés and Orientaux only", () => {
    expect(rows.filter((c) => c.allowsInspiredBy).map((c) => c.slug).sort()).toEqual(["inspires", "orientaux"]);
  });
  it("gives « Inspiré de » to demo products of those categories only", () => {
    const allowed = new Set(rows.filter((c) => c.allowsInspiredBy).map((c) => c.slug));
    for (const p of products) if (p.inspiredByName) expect(allowed.has(p.category), p.slug).toBe(true);
  });
});

describe("demo products seed", () => {
  it("references only known categories, brands, notes and attribute values", () => {
    for (const p of products) {
      expect(categories, p.slug).toContain(p.category);
      expect(brands, p.slug).toContain(p.brand);
      for (const list of Object.values(p.notes))
        for (const n of list) expect(notes, `${p.slug} note`).toContain(n);
      for (const [attr, vals] of Object.entries(p.attributes)) {
        const def = attributes.find((a) => a.slug === attr);
        expect(def, `${p.slug} attribute ${attr}`).toBeDefined();
        for (const v of vals) expect(def?.values.map((x) => x.slug)).toContain(v);
      }
    }
  });
  it("covers every gender and every concentration", () => {
    expect(new Set(products.map((p) => p.gender))).toEqual(new Set(["HOMME", "FEMME", "MIXTE"]));
    const conc = new Set(products.flatMap((p) => p.variants.map((v) => v.concentration)));
    for (const c of ["EXTRAIT", "PARFUM", "EDP", "EDT", "EDC", "HUILE", "BRUME", null])
      expect(conc).toContain(c);
  });
  it("uses integer prices, DEMO- SKUs, valid unique EAN-13 barcodes; null concentration only for bakhoor", () => {
    const codes: string[] = [];
    for (const p of products)
      for (const v of p.variants) {
        expect(v.sku.startsWith("DEMO-")).toBe(true);
        expect(Number.isInteger(v.priceDa) && v.priceDa > 0).toBe(true);
        if (v.compareAtDa != null) expect(v.compareAtDa).toBeGreaterThan(v.priceDa);
        if (v.concentration === null) expect(p.category).toBe("bakhoor");
        if (p.category === "bakhoor") expect(v.sizeUnit).toBe("G");
        for (const b of v.barcodes) expect(isEan13(b), b).toBe(true);
        codes.push(...v.barcodes);
      }
    expect(new Set(codes).size).toBe(codes.length);
  });
  it("has unique slugs", () =>
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length));
});
