import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Credit, isFreeLicense, isSafeSvg, plainText } from "../scripts/fetch-catalog-images.js";
import { seedImagePath } from "./lib/seed-images.js";

const seeds = (name: string): unknown =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "seeds", name), "utf8"));
const PUBLIC = resolve(import.meta.dirname, "../../client/public");

const credits = seeds("image-credits.json") as Record<string, Credit>;
const sources = seeds("image-sources.json") as Record<"brands" | "notes" | "products", Record<string, string>>;
const brands = seeds("brands.json") as { slug: string; logo?: string }[];
const notes = seeds("notes.json") as { slug: string; image?: string }[];

describe("catalogue pictures (D-068)", () => {
  it("every brand logo and note image in the seed exists, is credited and freely licensed", () => {
    const paths = [...brands.map((b) => b.logo), ...notes.map((n) => n.image)].filter(
      (p): p is string => Boolean(p),
    );
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) {
      expect(existsSync(resolve(PUBLIC, p)), p).toBe(true);
      const c = credits[p];
      expect(c, `${p} has no credit`).toBeDefined();
      expect(isFreeLicense(c!.license), `${p}: ${c!.license}`).toBe(true);
      expect(c!.author.length).toBeGreaterThan(0);
      expect(c!.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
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
});
