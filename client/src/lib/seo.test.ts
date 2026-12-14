import { describe, expect, it } from "vitest";
import type { MetaDescriptor } from "react-router";
import type { Brand, Card, Category, Listing, Product } from "~/types/store";
import { brandJsonLd, brandsMeta, buildMeta, clip, excerpt, identityJsonLd, itemListJsonLd, listingMeta, productMeta, storeJsonLd } from "./seo.server";

const card = (over: Partial<Card> = {}) => ({ slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", brand: { slug: "lattafa", name: "Lattafa" }, images: [], ...over }) as Card;
const prop = (m: MetaDescriptor[], key: string) => m.find((x) => ("property" in x && x.property === key) || ("name" in x && x.name === key)) as { content: string } | undefined;
const all = (m: MetaDescriptor[], key: string) => m.filter((x) => "property" in x && x.property === key);
const title = (m: MetaDescriptor[]) => (m.find((x) => "title" in x) as { title: string }).title;
const canonical = (m: MetaDescriptor[]) => (m.find((x) => "rel" in x && x.rel === "canonical") as { href: string }).href;
const ld = (m: MetaDescriptor[], type: string) => m.map((x) => (x as { "script:ld+json"?: { "@type": string } })["script:ld+json"]).find((x) => x?.["@type"] === type) as Record<string, unknown> | undefined;

describe("structured data pictures", () => {
  it("gives a brand its logo, and leaves it out when there is none", () => {
    const logo = "https://res.cloudinary.com/demo/image/upload/v1/brands/dior.png";
    expect(brandJsonLd({ name: "Dior", logoUrl: logo }, "/marques/dior")).toMatchObject({ "@type": "Brand", logo, image: logo });
    expect(brandJsonLd({ name: "Dior", logoUrl: null }, "/marques/dior")).not.toHaveProperty("image");
  });
  it("lists products with localized links, absolute photos and positions that continue across pages", () => {
    const photo = { url: "https://res.cloudinary.com/demo/image/upload/v1/p.jpg", width: 800, height: 1000, altFr: null, altAr: null };
    const list = itemListJsonLd("Lattafa", { items: [card({ images: [photo] }), card({ slug: "x", nameAr: null })], page: 2, pageSize: 24, total: 26 }, "ar");
    expect(list.itemListElement[0]).toMatchObject({ position: 25, url: expect.stringMatching(/\/ar\/parfum\/lattafa-khamrah$/), name: "Lattafa خمرة", image: photo.url });
    expect(list.itemListElement[1]).not.toHaveProperty("image");
  });
});

describe("link preview (SEO audit G7–G9)", () => {
  const meta = (image?: { url: string; width?: number; height?: number; alt?: string }) => buildMeta({ title: "Khamrah | Amir Parfume", description: "d", pathname: "/parfum/x", locale: "fr", image });
  it("asks Cloudinary for a JPEG, even for an AVIF upload, and scales its size to the 1200 px it serves", () => {
    const m = meta({ url: "https://res.cloudinary.com/demo/image/upload/v1/amir_parfume/products/bakhoor.avif", width: 2400, height: 3000, alt: "Bakhoor Dirham, boîte" });
    expect(prop(m, "og:image")?.content).toBe("https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto,c_limit,w_1200/v1/amir_parfume/products/bakhoor.jpg");
    expect([prop(m, "og:image:width")?.content, prop(m, "og:image:height")?.content, prop(m, "og:image:alt")?.content]).toEqual(["1200", "1500", "Bakhoor Dirham, boîte"]);
  });
  it("turns a product photo into a 1200×630 card on the page ground, the whole bottle visible (SEO P2)", () => {
    const m = buildMeta({ title: "t", description: "d", pathname: "/parfum/x", locale: "fr", image: { url: "https://res.cloudinary.com/demo/image/upload/v1/p/khamrah.png", width: 800, height: 1400, card: true } });
    expect(prop(m, "og:image")?.content).toBe("https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto,c_pad,b_rgb:f8f2ee,w_1200,h_630/v1/p/khamrah.jpg");
    expect([prop(m, "og:image:width")?.content, prop(m, "og:image:height")?.content]).toEqual(["1200", "630"]);
    // A local picture (no Cloudinary) is left as it is, with its own size.
    const local = buildMeta({ title: "t", description: "d", pathname: "/parfum/x", locale: "fr", image: { url: "/catalog/p.png", width: 374, height: 659, card: true } });
    expect([prop(local, "og:image")?.content, prop(local, "og:image:width")?.content]).toEqual([expect.stringMatching(/\/catalog\/p\.png$/), "374"]);
  });
  it("uses the site's JPEG by default, with its size and the page title as alt", () => {
    const m = meta();
    expect(prop(m, "og:image")?.content).toMatch(/^http.*\/og-image\.jpg$/);
    expect([prop(m, "og:image:width")?.content, prop(m, "og:image:height")?.content, prop(m, "og:image:alt")?.content]).toEqual(["1200", "630", "Khamrah | Amir Parfume"]);
  });
  it("names the other language and writes one og:type", () => {
    const m = buildMeta({ title: "t", description: "d", pathname: "/ar/parfum/x", locale: "ar", ogType: "product" });
    expect([prop(m, "og:locale")?.content, prop(m, "og:locale:alternate")?.content]).toEqual(["ar_DZ", "fr_DZ"]);
    expect(all(m, "og:type")).toEqual([{ property: "og:type", content: "product" }]);
  });
});

describe("clip", () => {
  it("cuts at a word with an ellipsis, and leaves short text alone", () => {
    expect(clip("Cannelle, datte et praline", 40)).toBe("Cannelle, datte et praline");
    const cut = clip("Cannelle, datte et praline sur un fond d’oud et d’ambre, chaud et gourmand.", 40);
    expect(cut).toBe("Cannelle, datte et praline sur un fond…");
    expect([...cut].length).toBeLessThanOrEqual(40);
  });
});

const size = (over: Partial<Product["variants"][number]>): Product["variants"][number] => ({
  id: "v", concentration: "EDP", size: 100, sizeUnit: "ML", priceDa: 6900, compareAtDa: null, discountPercent: null, available: 3, decant: false, sku: "KH-100", gtin: null, ...over,
});
const product = (over: Partial<Product> = {}): Product => ({
  id: "p", slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", gender: "MIXTE",
  descriptionFr: "Cannelle, datte et praline sur un fond d’oud et d’ambre. Chaud et gourmand, pour les soirs d’hiver, à porter près de la peau.",
  descriptionAr: "قرفة وتمر وبرالين على قاعدة من العود والعنبر.",
  seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null, isNew: false, isBestSeller: false,
  category: { slug: "orientaux", nameFr: "Orientaux", nameAr: "عطور شرقية" },
  brand: { slug: "lattafa", name: "Lattafa", nameAr: "لطافة", country: null, logoUrl: null },
  inspiredBy: null, images: [], notes: { TOP: [], HEART: [], BASE: [] }, attributes: [], related: [], alsoLike: [],
  variants: [size({ id: "b", gtin: "6291108735411" }), size({ id: "d", size: 10, priceDa: 700, sku: "KH-10", decant: true, available: 0 })],
  ...over,
});

describe("product page (SEO audit G3, G4, G10)", () => {
  it("fits the title in 60 characters, leaving out a concentration the name already holds", () => {
    expect(title(productMeta(product(), "/parfum/lattafa-khamrah", "fr"))).toBe("Khamrah Eau de parfum 100 ml – Lattafa | Amir Parfume");
    const oil = product({ nameFr: "Amber Oud huile parfumée", variants: [size({ concentration: "HUILE", size: 12 })] });
    expect(title(productMeta(oil, "/parfum/x", "fr"))).toBe("Amber Oud huile parfumée 12 ml – Al Haramain | Amir Parfume".replace("Al Haramain", "Lattafa"));
    const long = product({ nameFr: "Supremacy Collector’s Edition Pour Homme Intense" });
    expect([...title(productMeta(long, "/parfum/x", "fr"))].length).toBeLessThanOrEqual(60);
  });
  it("ends the description with the price and cash on delivery, within 155 characters", () => {
    const fr = prop(productMeta(product(), "/parfum/lattafa-khamrah", "fr"), "description")?.content ?? "";
    expect(fr).toMatch(/^Cannelle, datte et praline/);
    expect(fr).toMatch(/Dès 700 DA · Paiement à la livraison, livraison dans les 69 wilayas\.$/);
    expect([...fr].length).toBeLessThanOrEqual(155);
    const ar = prop(productMeta(product(), "/ar/parfum/lattafa-khamrah", "ar"), "description")?.content ?? "";
    expect(ar).toBe("قرفة وتمر وبرالين على قاعدة من العود والعنبر. ابتداءً من 700 دج · الدفع عند الاستلام، التوصيل إلى 69 ولاية.");
    // The owner's own description wins, as written.
    expect(prop(productMeta(product({ seoDescFr: "Le Khamrah de Lattafa." }), "/parfum/x", "fr"), "description")?.content).toBe("Le Khamrah de Lattafa.");
  });
  it("gives each size its own Offer: price, stock (the décant's pool), SKU, EAN-13, condition, seller and size link", () => {
    const m = productMeta(product(), "/parfum/lattafa-khamrah", "fr");
    const offers = (ld(m, "Product") as { offers: Record<string, unknown>[] }).offers;
    expect(offers).toEqual([
      expect.objectContaining({ "@type": "Offer", name: "Eau de parfum 100 ml", sku: "KH-100", gtin13: "6291108735411", price: 6900, priceCurrency: "DZD", availability: "https://schema.org/InStock", itemCondition: "https://schema.org/NewCondition", url: expect.stringMatching(/\/parfum\/lattafa-khamrah\?v=b$/) }),
      expect.objectContaining({ name: "Décant 10 ml", sku: "KH-10", price: 700, availability: "https://schema.org/OutOfStock" }),
    ]);
    expect(offers[1]).not.toHaveProperty("gtin13");
    expect(all(m, "og:type")).toEqual([{ property: "og:type", content: "product" }]);
    expect(JSON.stringify(m)).not.toMatch(/AggregateRating|"Review"/);
  });
});

const listing = (total: number, page = 1): Listing => ({ items: [card()], total, page, pages: 2, pageSize: 24, facets: {} as Listing["facets"] });
const brand = (over: Partial<Brand> = {}): Brand => ({ slug: "lattafa", name: "Lattafa", nameAr: "لطافة", country: null, descriptionFr: null, descriptionAr: null, logoUrl: null, count: 7, seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null, ...over });
const category = (over: Partial<Category> = {}): Category => ({ slug: "coffrets", nameFr: "Coffrets", nameAr: "علب هدايا", descriptionFr: "Coffrets prêts à offrir.", descriptionAr: null, imageUrl: null, count: 1, seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null, ...over });
const robots = (m: MetaDescriptor[]) => prop(m, "robots")?.content ?? null;

describe("listings (SEO audit G6, G13, G15, G17)", () => {
  it("gives the shop, the genders and /decants their own titles", () => {
    expect(title(listingMeta({ ctx: { kind: "all" }, heading: "Tous les parfums", listing: listing(21), filtered: false, pathname: "/parfums", page: 1, locale: "fr" }))).toBe("Tous les parfums — paiement à la livraison | Amir Parfume");
    expect(title(listingMeta({ ctx: { kind: "gender", gender: "MIXTE" }, heading: "عطور للجنسين", listing: listing(8), filtered: false, pathname: "/ar/parfums/mixte", page: 1, locale: "ar" }))).toBe("عطور للجنسين — الدفع عند الاستلام | امير للعطور");
    const decants = listingMeta({ ctx: { kind: "decants" }, heading: "Décants de parfum", listing: listing(6), filtered: false, pathname: "/decants", page: 1, locale: "fr" });
    expect([...(prop(decants, "description")?.content ?? "")].length).toBeLessThanOrEqual(155);
  });
  it("describes a scent family with one colon, and indexes it from 3 products (SEO P1)", () => {
    const m = (count: number, locale: "fr" | "ar") =>
      listingMeta({ ctx: { kind: "family", family: { slug: "ambre" } }, heading: locale === "fr" ? "Famille olfactive : Ambré" : "العائلة العطرية: عنبري", listing: listing(count), filtered: false, pathname: "/parfums/famille/ambre", page: 1, locale });
    expect(prop(m(6, "fr"), "description")?.content).toBe("Famille olfactive : Ambré, 6 parfums. Paiement à la livraison, livraison dans les 69 wilayas.");
    expect(prop(m(6, "ar"), "description")?.content).toBe("العائلة العطرية: عنبري، 6 عطور. الدفع عند الاستلام، التوصيل إلى 69 ولاية.");
    expect([robots(m(2, "fr")), robots(m(3, "fr"))]).toEqual(["noindex,follow", null]);
  });
  it("keeps a rayon or a brand with fewer than 3 products out of the index, and lets it back at 3", () => {
    const m = (count: number) => listingMeta({ ctx: { kind: "category", category: category({ count }) }, heading: "Coffrets", listing: listing(count), filtered: false, pathname: "/rayon/coffrets", page: 1, locale: "fr" });
    expect(robots(m(2))).toBe("noindex,follow");
    expect(robots(m(3))).toBeNull();
  });
  it("points page 2 to itself, and a filtered page to the bare listing with noindex", () => {
    const m = (filtered: boolean) => listingMeta({ ctx: { kind: "all" }, heading: "Tous les parfums", listing: listing(40, 2), filtered, pathname: "/parfums", page: 2, locale: "fr" });
    expect([canonical(m(false)), robots(m(false))]).toEqual([expect.stringMatching(/\/parfums\?page=2$/), null]);
    expect([canonical(m(true)), robots(m(true))]).toEqual([expect.stringMatching(/\/parfums$/), "noindex,follow"]);
  });
  it("names a house in Arabic in the Arabic title and description, as shoppers search for it (owner Q2)", () => {
    const m = listingMeta({ ctx: { kind: "brand", brand: brand() }, heading: "Lattafa", listing: listing(7), filtered: false, pathname: "/ar/marques/lattafa", page: 1, locale: "ar" });
    expect(title(m)).toBe("عطور لطافة (Lattafa) | امير للعطور");
    expect(prop(m, "description")?.content).toMatch(/^عطور لطافة \(Lattafa\): /);
    expect(title(listingMeta({ ctx: { kind: "brand", brand: brand() }, heading: "Lattafa", listing: listing(7), filtered: false, pathname: "/marques/lattafa", page: 1, locale: "fr" }))).toBe("Lattafa | Amir Parfume");
  });
});

describe("/marques (SEO audit G6, G11)", () => {
  it("names the first houses with products, and lists them in JSON-LD", () => {
    const m = brandsMeta([brand(), brand({ slug: "armaf", name: "Armaf", count: 0 }), brand({ slug: "dior", name: "Dior", count: 1 })], "/marques", "fr");
    expect(title(m)).toBe("Marques de parfum — Lattafa, Dior… | Amir Parfume");
    // Three long names do not fit in 60 characters: two, then one.
    const long = [brand({ name: "Ard Al Zaafaran" }), brand({ slug: "a", name: "Maison Alhambra" }), brand({ slug: "b", name: "Jean Paul Gaultier" })];
    expect(title(brandsMeta(long, "/marques", "fr"))).toBe("Marques de parfum — Ard Al Zaafaran… | Amir Parfume");
    expect(title(brandsMeta([brand(), brand({ slug: "dior", name: "Dior", nameAr: "ديور", count: 1 })], "/ar/marques", "ar"))).toBe("ماركات العطور — لطافة، ديور… | امير للعطور");
    expect(ld(m, "ItemList")).toMatchObject({ numberOfItems: 2, itemListElement: [{ position: 1, name: "Lattafa" }, { position: 2, name: "Dior", url: expect.stringMatching(/\/marques\/dior$/) }] });
    expect(ld(m, "BreadcrumbList")).toBeDefined();
  });
});

describe("CMS description (SEO audit G5)", () => {
  it("is the first paragraph, cut at a word, never the headings run together", () => {
    expect(excerpt("<h2>Prix</h2><p>Les prix sont en dinars algériens, livraison en plus.</p><h2>Paiement</h2><p>À la livraison.</p>")).toBe("Les prix sont en dinars algériens, livraison en plus. À la livraison.");
    expect([...excerpt(`<p>${"mot ".repeat(80)}</p>`)].length).toBeLessThanOrEqual(155);
    // A short first answer (the FAQ) takes the next ones, never the questions between them.
    expect(excerpt("<h2>Comment payer ?</h2><p>En espèces, à la livraison.</p><h2>Quand ?</h2><p>Après confirmation par téléphone, d’un à huit jours.</p>")).toBe(
      "En espèces, à la livraison. Après confirmation par téléphone, d’un à huit jours.",
    );
  });
});

describe("Store JSON-LD (SEO audit G12)", () => {
  const settings = {
    store: { name: "Amir Parfume", nameAr: "امير للعطور", addressFr: "Mohammadia 16131, Alger", addressAr: "المحمدية 16131، الجزائر", geo: { lat: 36.7, lng: 3.1 }, mapsUrl: "https://maps.example", phone: "+213540567653", whatsapp: "+213540567653", email: null, communeId: 582, wilayaCode: 16 },
    hours: [{ day: 1, open: "09:00", close: "23:30" }, { day: 2, allDay: true }, { day: 0, closed: true }],
    socials: { instagram: "https://instagram.com/amir" },
  };
  it("reads the town and wilaya from settings, the postcode from the address (not the commune's ONS code), adds the price range, and skips closed days", () => {
    const s = storeJsonLd({ settings, commune: { nameFr: "Mohammadia", postCode: "16029" } as { nameFr: string }, wilaya: { nameFr: "Alger" }, prices: { min: 700, max: 58000 } });
    expect(s).toMatchObject({
      "@type": "Store",
      address: { streetAddress: "Mohammadia 16131, Alger", addressLocality: "Mohammadia", postalCode: "16131", addressRegion: "Alger", addressCountry: "DZ" },
      priceRange: "700–58000 DZD",
      image: expect.stringMatching(/og-image\.jpg$/),
    });
    expect((s as { openingHoursSpecification: unknown[] }).openingHoursSpecification).toEqual([
      expect.objectContaining({ dayOfWeek: "https://schema.org/Monday", opens: "09:00", closes: "23:30" }),
      expect.objectContaining({ dayOfWeek: "https://schema.org/Tuesday", opens: "00:00", closes: "23:59" }),
    ]);
  });
  it("names the shop as an Organization with its PNG logo, profiles and contact, and the site with its Arabic name (SEO P5)", () => {
    const [org, site] = identityJsonLd(settings) as Record<string, unknown>[];
    expect(org).toMatchObject({
      "@type": "Organization", name: "Amir Parfume", alternateName: "امير للعطور", logo: expect.stringMatching(/\/icon-512\.png$/),
      sameAs: ["https://instagram.com/amir"], contactPoint: [{ telephone: "+213540567653", availableLanguage: ["fr", "ar"] }],
    });
    expect(site).toMatchObject({ "@type": "WebSite", name: "Amir Parfume", alternateName: "امير للعطور", url: expect.stringMatching(/\/$/) });
    expect(identityJsonLd({ ...settings, store: null })).toEqual([]);
  });
  it("still writes the postcode from the address when the commune could not be read", () => {
    expect(storeJsonLd({ settings })).toMatchObject({ address: { postalCode: "16131", addressCountry: "DZ" } });
    expect(storeJsonLd({ settings: { ...settings, store: null } })).toBeNull();
  });
});
