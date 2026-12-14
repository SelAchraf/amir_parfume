import { localizePath } from "./paths";

/** What /api/v1/store/sitemap returns. */
export type SitemapData = {
  catalogUpdatedAt: string | null;
  /** Every photo of the product, in order (SEO P4). */
  products: { slug: string; updatedAt: string; images: string[] }[];
  categories: { slug: string; updatedAt: string }[];
  brands: { slug: string; updatedAt: string }[];
  pages: { slug: string; updatedAt: string }[];
  /** Scent families with enough products to be indexed (SEO P1); absent on an older api. */
  families?: { slug: string; updatedAt: string }[];
  /** D-086: last change on a perfume sold as a décant; null (or absent) when there is none, and /decants is left out. */
  decants?: string | null;
};

type Entry = { path: string; lastmod: string | null; images?: string[] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Indexable French paths (SEO.md §2); each one is listed with its Arabic twin. */
export function sitemapEntries(d: SitemapData): Entry[] {
  const listing = d.catalogUpdatedAt;
  return [
    { path: "/", lastmod: listing },
    { path: "/parfums", lastmod: listing },
    ...["homme", "femme", "mixte"].map((g) => ({ path: `/parfums/${g}`, lastmod: listing })),
    ...(d.decants ? [{ path: "/decants", lastmod: d.decants }] : []),
    { path: "/marques", lastmod: listing },
    ...d.categories.map((c) => ({ path: `/rayon/${c.slug}`, lastmod: c.updatedAt })),
    ...d.brands.map((b) => ({ path: `/marques/${b.slug}`, lastmod: b.updatedAt })),
    ...(d.families ?? []).map((f) => ({ path: `/parfums/famille/${f.slug}`, lastmod: f.updatedAt })),
    ...d.products.map((p) => ({ path: `/parfum/${p.slug}`, lastmod: p.updatedAt, images: p.images })),
    ...d.pages.map((p) => ({ path: `/page/${p.slug}`, lastmod: p.updatedAt })),
  ];
}

/** sitemap.xml with hreflang alternates (fr-DZ, ar-DZ, x-default) on every URL, and every product photo (SEO P4). */
export function buildSitemap(d: SitemapData, siteUrl: string): string {
  const abs = (p: string) => esc(new URL(p, siteUrl).toString());
  const urls = sitemapEntries(d).flatMap((e) => {
    const fr = localizePath(e.path, "fr");
    const ar = localizePath(e.path, "ar");
    const alternates = [
      `<xhtml:link rel="alternate" hreflang="fr-DZ" href="${abs(fr)}"/>`,
      `<xhtml:link rel="alternate" hreflang="ar-DZ" href="${abs(ar)}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${abs(fr)}"/>`,
    ].join("");
    const lastmod = e.lastmod ? `<lastmod>${esc(e.lastmod)}</lastmod>` : "";
    const image = (e.images ?? []).map((src) => `<image:image><image:loc>${abs(src)}</image:loc></image:image>`).join("");
    return [fr, ar].map((loc) => `<url><loc>${abs(loc)}</loc>${lastmod}${alternates}${image}</url>`);
  });
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`,
    ...urls,
    `</urlset>`,
    "",
  ].join("\n");
}

/** Private flows are kept out of crawlers (SEO.md §5); filtered listings stay crawlable and carry noindex themselves. */
const PRIVATE = ["/admin", "/api", "/panier", "/commande", "/suivi", "/recherche", "/favoris"];

export function buildRobots(siteUrl: string, opts: { noindex?: boolean } = {}): string {
  if (opts.noindex) return "# Staging: nothing here is meant for search engines.\nUser-agent: *\nDisallow: /\n";
  const paths = [...PRIVATE, ...PRIVATE.filter((p) => p !== "/admin" && p !== "/api").map((p) => `/ar${p}`)];
  return ["User-agent: *", ...paths.map((p) => `Disallow: ${p}`), "", `Sitemap: ${new URL("/sitemap.xml", siteUrl).toString()}`, ""].join("\n");
}
