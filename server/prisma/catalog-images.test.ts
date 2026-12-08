import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Credit,
  imageSize,
  isFreeLicense,
  isOfficialHost,
  isSafeSvg,
  plainText,
} from "../scripts/fetch-catalog-images.js";
import { seedImagePath, seedPublicName } from "./lib/seed-images.js";

const seeds = (name: string): unknown =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "seeds", name), "utf8"));
const PUBLIC = resolve(import.meta.dirname, "../../client/public");

const credits = seeds("image-credits.json") as Record<string, Credit>;
const sources = seeds("image-sources.json") as Record<"brands" | "notes" | "products", Record<string, string>> & {
  officialSites: Record<string, string[]>;
};
const { products } = seeds("demo-products.json") as { products: { slug: string; brand: string; images: string[] }[] };
const OFFICIAL = "Official brand image";
// D-071: product bottle shots kept at the owner's request, each from its database page and image host.
// Files the owner adds by hand (no download, so no source page).
const OWNER = "Supplied by the shop owner";
const OVERRIDE: Record<string, { page: RegExp; file: RegExp }> = {
  "Fragrantica (owner override, D-071)": {
    page: /^https:\/\/www\.fragrantica\.com\/perfume\//,
    file: /^https:\/\/fimgs\.net\/mdimg\/perfume\//,
  },
  "Parfumo (owner override, D-071)": {
    page: /^https:\/\/www\.parfumo\.com\/Perfumes\//,
    file: /^https:\/\/media\.parfumo\.com\/perfumes\//,
  },
};
const brands = seeds("brands.json") as { slug: string; logo?: string }[];
const notes = seeds("notes.json") as { slug: string; image?: string }[];

describe("catalogue pictures (D-068)", () => {
  it("every seed picture exists and is credited: Commons with a free licence, or the brand's own site", () => {
    const owner = new Map<string, string>();
    for (const b of brands) if (b.logo) owner.set(b.logo, b.slug);
    for (const n of notes) if (n.image) owner.set(n.image, "");
    for (const p of products) for (const f of p.images) if (f.includes("/")) owner.set(f, p.brand);
    expect(owner.size).toBeGreaterThan(40);
    for (const [p, brand] of owner) {
      expect(existsSync(resolve(PUBLIC, p)), p).toBe(true);
      const c = credits[p];
      expect(c, `${p} has no credit`).toBeDefined();
      expect(c!.author.length).toBeGreaterThan(0);
      const override = OVERRIDE[c!.license];
      if (c!.license === OWNER) {
        expect(c!.source, p).toBe("");
      } else if (override) {
        expect(p, p).toMatch(/^catalog\/products\/[^/]+\/[^/]+$/);
        expect(c!.source, p).toMatch(override.page);
        expect(c!.file, p).toMatch(override.file);
      } else if (c!.license === OFFICIAL) {
        // D-069: only the house's own website, never another shop.
        expect(isOfficialHost([c!.file, c!.source], sources.officialSites[brand] ?? []), p).toBe(true);
      } else {
        expect(isFreeLicense(c!.license), `${p}: ${c!.license}`).toBe(true);
        expect(c!.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      }
    }
  });

  it("accepts only the brand's own domains for official pictures", () => {
    expect(isOfficialHost(["https://afnan.com/cdn/a.png", "https://www.afnan.com/p"], ["afnan.com"])).toBe(true);
    expect(isOfficialHost(["https://notafnan.com/a.png"], ["afnan.com"])).toBe(false);
    expect(isOfficialHost(["https://cdn.shopify.com/s/files/a.png"], ["afnan.com"])).toBe(false);
    expect(isOfficialHost(["http://afnan.com/a.png"], ["afnan.com"])).toBe(false);
    expect(isOfficialHost(["not a url"], ["afnan.com"])).toBe(false);
  });

  it("reads PNG and JPEG sizes", () => {
    const png = Buffer.alloc(32);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(640, 16);
    png.writeUInt32BE(480, 20);
    expect(imageSize(png)).toEqual({ width: 640, height: 480 });
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x03]);
    expect(imageSize(jpg)).toEqual({ width: 640, height: 480 });
    expect(imageSize(Buffer.from("nope"))).toBeNull();
  });

  it("every source points at a known seed record", () => {
    const brandSlugs = new Set(brands.map((b) => b.slug));
    const noteSlugs = new Set(notes.map((n) => n.slug));
    for (const slug of Object.keys(sources.brands)) expect(brandSlugs.has(slug), slug).toBe(true);
    for (const slug of Object.keys(sources.notes)) expect(noteSlugs.has(slug), slug).toBe(true);
  });

  it("downloaded SVGs carry no active content", () => {
    for (const p of Object.keys(credits).filter((x) => x.endsWith(".svg")))
      expect(isSafeSvg(readFileSync(resolve(PUBLIC, p), "utf8")), p).toBe(true);
  });

  it("accepts free licences only", () => {
    for (const ok of ["Public domain", "CC0", "CC BY 2.0", "CC BY-SA 4.0", "CC BY 3.0 us", "CC BY-SA 3.0 de"])
      expect(isFreeLicense(ok), ok).toBe(true);
    for (const no of ["CC BY-NC 2.0", "CC BY-ND 4.0", "CC BY-NC-SA 3.0", "GFDL 1.2", "Fair use", ""])
      expect(isFreeLicense(no), no).toBe(false);
  });

  it("refuses SVGs with scripts, handlers or outside links", () => {
    expect(isSafeSvg('<svg><path d="M0 0"/><use href="#a"/></svg>')).toBe(true);
    expect(isSafeSvg("<svg><script>alert(1)</script></svg>")).toBe(false);
    expect(isSafeSvg('<svg onload="x()"></svg>')).toBe(false);
    expect(isSafeSvg('<svg><a xlink:href="javascript:x()"/></svg>')).toBe(false);
    expect(isSafeSvg('<svg><image href="https://example.com/a.png"/></svg>')).toBe(false);
    expect(isSafeSvg("<svg><foreignObject/></svg>")).toBe(false);
  });

  it("keeps only the text of an HTML author", () => {
    expect(plainText('<a href="//x">Jane &amp; Co</a>\n <span>(talk)</span>')).toBe("Jane & Co (talk)");
  });

  it("resolves bare seed file names to the placeholders", () => {
    expect(seedImagePath("b4.png")).toBe("perfumes/b4.png");
    expect(seedImagePath("catalog/notes/oud.jpg")).toBe("catalog/notes/oud.jpg");
  });

  it("gives files in a product folder their own Cloudinary name (D-071)", () => {
    expect(seedPublicName("perfumes/b4.png")).toBe("b4");
    expect(seedPublicName("catalog/products/afnan-9-pm-1.jpg")).toBe("afnan-9-pm-1");
    expect(seedPublicName("catalog/products/afnan-9-pm/afnan-9-pm-1.png")).toBe("afnan-9-pm/afnan-9-pm-1");
    expect(seedPublicName("catalog/notes/oud.jpg")).toBe("oud");
  });
});
