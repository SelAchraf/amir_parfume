import { describe, expect, it } from "vitest";
import { buildRobots, buildSitemap, sitemapEntries, type SitemapData } from "./sitemap";

const data: SitemapData = {
  catalogUpdatedAt: "2026-12-01T10:00:00.000Z",
  products: [{ slug: "lattafa-khamrah", updatedAt: "2026-12-01T10:00:00.000Z", images: ["/perfumes/b1.png"] }],
  categories: [{ slug: "orientaux", updatedAt: "2026-11-30T10:00:00.000Z" }],
  brands: [{ slug: "lattafa", updatedAt: "2026-11-29T10:00:00.000Z" }],
  pages: [{ slug: "faq", updatedAt: "2026-11-28T10:00:00.000Z" }],
};

describe("sitemap.xml", () => {
  it("lists the scent families that have a page, and every photo of a product (SEO P1, P4)", () => {
    const d = { ...data, families: [{ slug: "oud-boise", updatedAt: "2026-12-02T10:00:00.000Z" }], products: [{ slug: "k", updatedAt: "x", images: ["/a.jpg", "/b.jpg"] }] };
    expect(sitemapEntries(d).map((e) => e.path)).toContain("/parfums/famille/oud-boise");
    const xml = buildSitemap(d, "https://s.dz");
    expect(xml).toContain("<loc>https://s.dz/ar/parfums/famille/oud-boise</loc>");
    // Both photos, on the FR and the AR URL of the product.
    expect(xml.match(/<image:loc>https:\/\/s\.dz\/(a|b)\.jpg<\/image:loc>/g)).toHaveLength(4);
  });
  it("lists every public page in French and Arabic with hreflang alternates", () => {
    expect(sitemapEntries(data).map((e) => e.path)).toEqual([
      "/", "/parfums", "/parfums/homme", "/parfums/femme", "/parfums/mixte", "/marques", "/rayon/orientaux", "/marques/lattafa", "/parfum/lattafa-khamrah", "/page/faq",
    ]);
    const xml = buildSitemap(data, "https://amir-parfume.dz");
    expect(xml.match(/<url>/g)).toHaveLength(20);
    expect(xml).toContain("<loc>https://amir-parfume.dz/ar</loc>");
    expect(xml).toContain(
      `<url><loc>https://amir-parfume.dz/ar/parfum/lattafa-khamrah</loc><lastmod>2026-12-01T10:00:00.000Z</lastmod><xhtml:link rel="alternate" hreflang="fr-DZ" href="https://amir-parfume.dz/parfum/lattafa-khamrah"/><xhtml:link rel="alternate" hreflang="ar-DZ" href="https://amir-parfume.dz/ar/parfum/lattafa-khamrah"/><xhtml:link rel="alternate" hreflang="x-default" href="https://amir-parfume.dz/parfum/lattafa-khamrah"/><image:image><image:loc>https://amir-parfume.dz/perfumes/b1.png</image:loc></image:image></url>`,
    );
    expect(xml).not.toMatch(/panier|commande|admin/);
  });
  it("lists /decants (D-086) after the gender listings only while a perfume is sold as a décant", () => {
    const paths = sitemapEntries({ ...data, decants: "2026-12-02T10:00:00.000Z" }).map((e) => e.path);
    expect(paths.slice(4, 7)).toEqual(["/parfums/mixte", "/decants", "/marques"]);
    expect(buildSitemap({ ...data, decants: "2026-12-02T10:00:00.000Z" }, "https://s.dz")).toContain(
      `<url><loc>https://s.dz/ar/decants</loc><lastmod>2026-12-02T10:00:00.000Z</lastmod><xhtml:link rel="alternate" hreflang="fr-DZ" href="https://s.dz/decants"/>`,
    );
    expect(sitemapEntries({ ...data, decants: null }).map((e) => e.path)).not.toContain("/decants");
  });
  it("escapes XML special characters", () => {
    const xml = buildSitemap({ ...data, products: [{ slug: "a", updatedAt: "x", images: ["https://res.cloudinary.com/i.png?a=1&b=2"] }] }, "https://s.dz");
    expect(xml).toContain("i.png?a=1&amp;b=2");
  });
});

describe("robots.txt", () => {
  it("keeps private flows out in both languages and points to the sitemap", () => {
    const txt = buildRobots("https://amir-parfume.dz");
    for (const p of ["/admin", "/api", "/panier", "/commande", "/suivi", "/recherche", "/ar/panier", "/ar/commande", "/ar/suivi", "/ar/recherche"]) expect(txt).toContain(`Disallow: ${p}\n`);
    expect(txt).not.toContain("Disallow: /parfums");
    expect(txt).toContain("Sitemap: https://amir-parfume.dz/sitemap.xml");
  });
  it("blocks everything on staging", () => {
    expect(buildRobots("https://x.vercel.app", { noindex: true })).toMatch(/Disallow: \/\n$/);
  });
});
