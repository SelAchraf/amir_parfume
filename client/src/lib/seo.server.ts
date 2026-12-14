import type { MetaDescriptor } from "react-router";
import { INDEX_MIN_PRODUCTS } from "@shared/rules.js";
import type { Brand, Category, Listing, Page, Product, Settings } from "~/types/store";
import fr from "./i18n/locales/fr.json";
import ar from "./i18n/locales/ar.json";
import { frenchDict } from "./i18n/french";
import type { Locale } from "./i18n";
import { makeT, pluralKey } from "./i18n/translate";
import { formatDA, formatSize } from "./format";
import { isCloudinary, shareImageUrl } from "./image";
import { alternatePath, localizePath } from "./paths";
import { SITE_URL, pageTitle } from "./seo";
import { store } from "~/services/store";

/**
 * Titles, descriptions, link previews and JSON-LD of the public pages (SEO.md §3–4, audit 2026-12, D-099).
 * Built in the loaders, on the server only: the route's `meta` just returns them, so none of this code or
 * wording reaches the browser bundle (the storefront JS budget, D-094).
 */

const T = { fr: makeT(frenchDict(fr)), ar: makeT(ar) };
type Tr = (typeof T)["fr"];
/** The storefront dictionary on the server, for headings a loader needs (a listing's title). */
export const serverT = (locale: Locale): Tr => T[locale];

/** SEO wording that is never shown on a page (audit §4.3, approved by the owner on 2026-12-14). */
const TEXT = {
  fr: {
    all: "Tous les parfums — paiement à la livraison | Amir Parfume",
    gender: {
      HOMME: "Parfums homme — paiement à la livraison | Amir Parfume",
      FEMME: "Parfums femme — paiement à la livraison | Amir Parfume",
      MIXTE: "Parfums mixtes — paiement à la livraison | Amir Parfume",
    },
    decants: "Décants de parfum — essayer avant le flacon | Amir Parfume",
    decantsDesc: "Le même parfum que le flacon, en petit format, pour l’essayer plusieurs jours. Paiement à la livraison dans les 69 wilayas.",
    brands: (names: string) => `Marques de parfum — ${names}… | Amir Parfume`,
    brandsDesc: (names: string) => `Les maisons vendues à la boutique de Mohammadia et en ligne : ${names}… Paiement à la livraison dans les 69 wilayas.`,
    from: "Dès",
  },
  ar: {
    all: "كل العطور — الدفع عند الاستلام | امير للعطور",
    gender: {
      HOMME: "عطور رجالية — الدفع عند الاستلام | امير للعطور",
      FEMME: "عطور نسائية — الدفع عند الاستلام | امير للعطور",
      MIXTE: "عطور للجنسين — الدفع عند الاستلام | امير للعطور",
    },
    decants: "عينات العطور — جرّب قبل القارورة | امير للعطور",
    decantsDesc: "نفس عطر القارورة في حجم صغير لتجربته عدة أيام. الدفع عند الاستلام في 69 ولاية.",
    brands: (names: string) => `ماركات العطور — ${names}… | امير للعطور`,
    brandsDesc: (names: string) => `الدور المتوفرة في محل المحمدية وعلى الموقع: ${names}… الدفع عند الاستلام في 69 ولاية.`,
    from: "ابتداءً من",
  },
} as const;

const DEFAULT_IMAGE = { url: "/og-image.jpg", width: 1200, height: 630 };
/** The crown-and-flacon mark, square 512 px PNG: what Google takes as a logo (SEO P5). */
const LOGO = "/icon-512.png";
const TITLE_MAX = 60;
const DESC_MAX = 155;

export const absUrl = (p: string) => new URL(p, SITE_URL).toString();

/** `s` cut to `max` characters at a word, with « … » when something was cut. */
export function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  if ([...t].length <= max) return t;
  const cut = [...t].slice(0, max - 1).join("");
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(max / 2))).replace(/[\s,;:–—-]+$/, "")}…`;
}

type MetaInput = {
  title: string;
  description: string;
  pathname: string;
  locale: Locale;
  /** The page's own picture (Cloudinary is turned into a JPEG); the site's default otherwise. */
  image?: { url: string; width?: number; height?: number; alt?: string | null; card?: boolean } | null;
  ogType?: "website" | "product";
  noindex?: boolean;
  /** Defaults to `pathname`: a filtered listing points to the bare one. */
  canonical?: string;
};

/** Title, description, canonical, hreflang (fr-DZ / ar-DZ / x-default), Open Graph and Twitter card. */
export function buildMeta({ title, description, pathname, locale, image, ogType = "website", noindex, canonical = pathname }: MetaInput): MetaDescriptor[] {
  const fr = alternatePath(pathname, "fr");
  const ar = alternatePath(pathname, "ar");
  const given: NonNullable<MetaInput["image"]> = image ?? DEFAULT_IMAGE;
  // A product photo on Cloudinary becomes a 1200×630 card (P2); otherwise Cloudinary serves it at most 1200 px wide.
  const card = Boolean(given.card && isCloudinary(given.url));
  const img = card ? { ...given, width: 1200, height: 630 } : given;
  const scale = img.width && img.width > 1200 ? 1200 / img.width : 1;
  return [
    { title },
    { name: "description", content: description },
    ...(noindex ? [{ name: "robots", content: "noindex,follow" }] : []),
    { tagName: "link", rel: "canonical", href: absUrl(canonical) },
    { tagName: "link", rel: "alternate", hrefLang: "fr-DZ", href: absUrl(fr) },
    { tagName: "link", rel: "alternate", hrefLang: "ar-DZ", href: absUrl(ar) },
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: absUrl(fr) },
    { property: "og:type", content: ogType },
    { property: "og:site_name", content: "Amir Parfume" },
    { property: "og:locale", content: locale === "ar" ? "ar_DZ" : "fr_DZ" },
    { property: "og:locale:alternate", content: locale === "ar" ? "fr_DZ" : "ar_DZ" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: absUrl(canonical) },
    { property: "og:image", content: absUrl(shareImageUrl(img.url, card)) },
    ...(img.width && img.height
      ? [{ property: "og:image:width", content: String(Math.round(img.width * scale)) }, { property: "og:image:height", content: String(Math.round(img.height * scale)) }]
      : []),
    { property: "og:image:alt", content: (img.alt ?? "") || title },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}

/** JSON-LD as a React Router meta descriptor. */
export const jsonLd = (data: object): MetaDescriptor => ({ "script:ld+json": data });

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absUrl(it.path) })),
  };
}

/** A house, with its logo when there is one. */
export const brandJsonLd = (b: { name: string; logoUrl: string | null }, path: string) => ({
  "@context": "https://schema.org",
  "@type": "Brand",
  name: b.name,
  url: absUrl(path),
  ...(b.logoUrl ? { logo: absUrl(b.logoUrl), image: absUrl(b.logoUrl) } : {}),
});

/** The perfumes shown on a listing page, with their first photo. */
export const itemListJsonLd = (name: string, listing: Pick<Listing, "items" | "page" | "pageSize" | "total">, locale: Locale) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  numberOfItems: listing.total,
  itemListElement: listing.items.map((c, i) => ({
    "@type": "ListItem",
    position: (listing.page - 1) * listing.pageSize + i + 1,
    url: absUrl(localizePath(`/parfum/${c.slug}`, locale)),
    name: `${c.brand.name} ${locale === "ar" && c.nameAr ? c.nameAr : c.nameFr}`,
    ...(c.images[0] ? { image: absUrl(c.images[0].url) } : {}),
  })),
});

/** What Store JSON-LD needs from the shop's settings and its commune (from settings, not written here). */
export type StorePlace = {
  settings: Pick<Settings, "store" | "hours" | "socials"> & { store: (NonNullable<Settings["store"]> & { communeId?: number; wilayaCode?: number }) | null };
  commune?: { nameFr: string } | null;
  wilaya?: { nameFr: string } | null;
  /** Lowest and highest price on sale, for `priceRange`. */
  prices?: { min: number; max: number } | null;
};

/** Store / LocalBusiness from the shop's settings (SEO.md §4, audit G12). */
export function storeJsonLd({ settings, commune, wilaya, prices }: StorePlace) {
  const s = settings.store;
  if (!s) return null;
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // The postcode as the shop writes it (« Mohammadia 16131 »): the commune list's code is the ONS number, not a postcode.
  const postalCode = s.addressFr.match(/\b\d{5}\b/)?.[0];
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    name: s.name,
    url: absUrl("/"),
    image: absUrl(DEFAULT_IMAGE.url),
    logo: absUrl(LOGO),
    telephone: s.phone,
    ...(s.email ? { email: s.email } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: s.addressFr,
      ...(commune ? { addressLocality: commune.nameFr } : {}),
      ...(postalCode ? { postalCode } : {}),
      ...(wilaya ? { addressRegion: wilaya.nameFr } : {}),
      addressCountry: "DZ",
    },
    geo: { "@type": "GeoCoordinates", latitude: s.geo.lat, longitude: s.geo.lng },
    hasMap: s.mapsUrl,
    paymentAccepted: "Cash",
    currenciesAccepted: "DZD",
    ...(prices && prices.max > 0 ? { priceRange: `${prices.min}–${prices.max} DZD` } : {}),
    openingHoursSpecification: (settings.hours ?? []).filter((h) => !h.closed).map((h) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${DAYS[h.day]}`,
      opens: h.allDay ? "00:00" : h.open,
      closes: h.allDay ? "23:59" : h.close,
    })),
    sameAs: Object.values(settings.socials ?? {}).filter(Boolean),
  };
}

const priceText = (n: number, locale: Locale) => formatDA(n, locale).replace(/[\u202f\u00a0]/g, " ");

/** A product's size as shoppers read it: « Eau de parfum 100 ml », « Décant 10 ml ». */
function sizeName(v: Product["variants"][number], t: Tr, locale: Locale) {
  return `${v.decant ? t("product.sizeDecant") : v.concentration ? t(`concentration.${v.concentration}`) : ""} ${formatSize(v.size, v.sizeUnit, locale)}`.replace(/\s+/g, " ").trim();
}

/** The product page: title ≤ 60, description ≤ 155 with the price and cash on delivery, Product + one Offer per size (G3, G4, G10). */
export function productMeta(p: Product, pathname: string, locale: Locale): MetaDescriptor[] {
  const t = T[locale];
  const name = locale === "ar" && p.nameAr ? p.nameAr : p.nameFr;
  const main = p.variants.find((v) => !v.decant) ?? p.variants[0];
  const conc = main?.concentration ? t(`concentration.${main.concentration}`) : "";
  const size = main ? formatSize(main.size, main.sizeUnit, locale) : "";
  // The concentration is left out when the name already says it (« Amber Oud huile parfumée »), then the size, until it fits.
  const shown = name.toLowerCase().includes(conc.toLowerCase()) ? "" : conc;
  const candidates = [`${name} ${shown} ${size} – ${p.brand.name}`, `${name} ${shown} – ${p.brand.name}`, `${name} – ${p.brand.name}`, name];
  const title =
    (locale === "ar" ? p.seoTitleAr : p.seoTitleFr) ??
    candidates.map((c) => pageTitle(c.replace(/\s+/g, " "), locale)).find((c) => [...c].length <= TITLE_MAX) ??
    clip(name, TITLE_MAX);
  const prices = p.variants.map((v) => v.priceDa);
  const min = Math.min(...prices);
  const price = p.variants.length > 1 ? `${TEXT[locale].from} ${priceText(min, locale)}` : priceText(min, locale);
  const suffix = `${price} · ${t("meta.cod")}`;
  const seoDesc = locale === "ar" ? p.seoDescAr : p.seoDescFr;
  const text = (locale === "ar" ? p.descriptionAr : p.descriptionFr) ?? `${p.brand.name} ${name} ${conc} ${size}.`;
  const description = seoDesc ? clip(seoDesc, DESC_MAX) : `${clip(text, DESC_MAX - [...suffix].length - 1)} ${suffix}`;
  const url = absUrl(pathname);
  const photo = p.images[0];
  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${p.brand.name} ${name}`,
    image: p.images.map((i) => absUrl(i.url)),
    description: (locale === "ar" ? p.descriptionAr : p.descriptionFr) ?? description,
    brand: { "@type": "Brand", name: p.brand.name, ...(p.brand.logoUrl ? { logo: absUrl(p.brand.logoUrl), image: absUrl(p.brand.logoUrl) } : {}) },
    category: locale === "ar" ? p.category.nameAr : p.category.nameFr,
    // One Offer per size: its own price, stock (the opened bottle's ml for a décant, D-082), SKU and EAN-13 (G10).
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      name: sizeName(v, t, locale),
      ...(v.sku ? { sku: v.sku } : {}),
      ...(v.gtin ? { gtin13: v.gtin } : {}),
      price: v.priceDa,
      priceCurrency: "DZD",
      availability: v.available > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      url: `${url}?v=${v.id}`,
      seller: { "@type": "Organization", name: "Amir Parfume" },
    })),
  };
  return [
    ...buildMeta({
      title,
      description,
      pathname,
      locale,
      ogType: "product",
      image: photo ? { url: photo.url, width: photo.width, height: photo.height, alt: (locale === "ar" ? photo.altAr : photo.altFr) ?? `${p.brand.name} ${name}`, card: true } : null,
    }),
    jsonLd(productLd),
    jsonLd(
      breadcrumbJsonLd([
        { name: t("nav.home"), path: localizePath("/", locale) },
        { name: locale === "ar" ? p.category.nameAr : p.category.nameFr, path: localizePath(`/rayon/${p.category.slug}`, locale) },
        { name, path: pathname },
      ]),
    ),
  ];
}

export type ListingContext =
  | { kind: "all" | "decants" | "search"; q?: string }
  | { kind: "gender"; gender: "HOMME" | "FEMME" | "MIXTE" }
  | { kind: "family"; family: { slug: string } }
  | { kind: "category"; category: Category }
  | { kind: "brand"; brand: Brand & { nameAr?: string | null } };

/**
 * A listing: its own title and description (owner's seo fields first), canonical to the bare listing, `noindex`
 * when filtered, searched, or a rayon / brand with fewer than INDEX_MIN_PRODUCTS products (G6, G13, G15, G17).
 * `page` alone keeps the page in the canonical.
 */
export function listingMeta(o: { ctx: ListingContext; heading: string; listing: Listing | null; filtered: boolean; pathname: string; page: number; locale: Locale }): MetaDescriptor[] {
  const { ctx: c, heading, listing, filtered, pathname, page, locale } = o;
  const t = T[locale];
  const x = TEXT[locale];
  const count = listing?.total ?? 0;
  const own = c.kind === "category" ? c.category : c.kind === "brand" ? c.brand : null;
  // Arabic shoppers write a house's name in Arabic (« لطافة »): it goes in the Arabic title and description (owner Q2).
  const brandAr = c.kind === "brand" && locale === "ar" && c.brand.nameAr ? `عطور ${c.brand.nameAr} (${c.brand.name})` : null;
  const seoTitle = own ? (locale === "ar" ? own.seoTitleAr : own.seoTitleFr) : null;
  const title =
    seoTitle ??
    (c.kind === "all" ? x.all : c.kind === "gender" ? x.gender[c.gender] : c.kind === "decants" ? x.decants : pageTitle(brandAr ?? heading, locale));
  const seoDesc = own ? ((locale === "ar" ? own.seoDescAr ?? own.descriptionAr : own.seoDescFr ?? own.descriptionFr) ?? null) : null;
  const products = t(pluralKey("listing.count", count, locale), { count });
  const description = clip(
    seoDesc ??
      (c.kind === "decants"
        ? x.decantsDesc
        : // A family's heading already has its colon (« Famille olfactive : Oud & boisé »): the count follows a comma.
          c.kind === "family"
          ? `${heading}${locale === "ar" ? "، " : ", "}${products}. ${t("meta.cod")}`
          : `${brandAr ?? heading}${locale === "ar" ? "" : " "}: ${products}. ${t("meta.cod")}`),
    DESC_MAX,
  );
  // Rayons, brands and scent families (P1) are indexed from INDEX_MIN_PRODUCTS products.
  const thin = (c.kind === "category" || c.kind === "brand" || c.kind === "family") && count < INDEX_MIN_PRODUCTS;
  const canonical = !filtered && page > 1 ? `${pathname}?page=${page}` : pathname;
  return [
    ...buildMeta({
      title,
      description,
      pathname,
      canonical,
      locale,
      noindex: filtered || c.kind === "search" || thin,
      image: c.kind === "category" && c.category.imageUrl ? { url: c.category.imageUrl, alt: heading } : null,
    }),
    jsonLd(breadcrumbJsonLd([{ name: t("nav.home"), path: localizePath("/", locale) }, { name: heading, path: pathname }])),
    ...(c.kind === "brand" ? [jsonLd(brandJsonLd(c.brand, pathname))] : []),
    ...(listing?.items.length && !filtered && c.kind !== "search" ? [jsonLd(itemListJsonLd(heading, listing, locale))] : []),
  ];
}

/** /marques: the houses with products, named in the title and description, plus BreadcrumbList and ItemList (G6, G11). */
export function brandsMeta(brands: Brand[], pathname: string, locale: Locale): MetaDescriptor[] {
  const t = T[locale];
  const withProducts = brands.filter((b) => b.count > 0);
  // Houses named as shoppers write them (« لطافة » in Arabic), as many of the first three as fit in 60 characters.
  const names = (n: number) => withProducts.slice(0, n).map((b) => (locale === "ar" && b.nameAr) || b.name).join(locale === "ar" ? "، " : ", ");
  const fit = [3, 2, 1].map(names).find((x) => x && [...TEXT[locale].brands(x)].length <= TITLE_MAX);
  return [
    ...buildMeta({
      title: fit ? TEXT[locale].brands(fit) : pageTitle(t("brands.title"), locale),
      description: clip(names(3) ? TEXT[locale].brandsDesc(names(3)) : t("brands.lede"), DESC_MAX),
      pathname,
      locale,
    }),
    jsonLd(breadcrumbJsonLd([{ name: t("nav.home"), path: localizePath("/", locale) }, { name: t("brands.title"), path: pathname }])),
    jsonLd({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: t("brands.title"),
      numberOfItems: withProducts.length,
      itemListElement: withProducts.map((b, i) => ({ "@type": "ListItem", position: i + 1, url: absUrl(localizePath(`/marques/${b.slug}`, locale)), name: b.name })),
    }),
  ];
}

/**
 * A CMS page's description when the owner wrote none (G5): its paragraphs' text, never its headings, taken
 * until there is enough to describe the page (70 characters), then cut at a word.
 */
export function excerpt(html: string): string {
  const text = (p: string) => p.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "’").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => text(m[1] ?? "")).filter(Boolean);
  let out = "";
  for (const p of paragraphs.length ? paragraphs : [text(html)]) {
    out = out ? `${out} ${p}` : p;
    if ([...out].length >= 70) break;
  }
  return clip(out, DESC_MAX);
}

/** A CMS page: BreadcrumbList, FAQPage on the FAQ, the Store on Contact. */
export function cmsMeta(o: { page: Pick<Page, "slug" | "titleFr" | "titleAr" | "seoTitleFr" | "seoTitleAr" | "seoDescFr" | "seoDescAr">; excerpt: string; faq: { title: string; text: string }[]; store: object | null; pathname: string; locale: Locale }): MetaDescriptor[] {
  const { page: p, locale } = o;
  const t = T[locale];
  const title = locale === "ar" ? p.titleAr : p.titleFr;
  return [
    ...buildMeta({
      title: (locale === "ar" ? p.seoTitleAr : p.seoTitleFr) ?? pageTitle(title, locale),
      description: clip((locale === "ar" ? p.seoDescAr : p.seoDescFr) ?? o.excerpt, DESC_MAX),
      pathname: o.pathname,
      locale,
    }),
    // « Aide » has no page of its own, and a crumb without a URL is invalid: it is shown but left out here.
    jsonLd(breadcrumbJsonLd([{ name: t("nav.home"), path: localizePath("/", locale) }, { name: title, path: o.pathname }])),
    ...(o.faq.length
      ? [jsonLd({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: o.faq.map((f) => ({ "@type": "Question", name: f.title, acceptedAnswer: { "@type": "Answer", text: f.text } })) })]
      : []),
    ...(o.store ? [jsonLd(o.store)] : []),
  ];
}

/** The home page: its title and description, the Store, the Organization and the WebSite (P5). */
export function homeMeta(ld: object[], pathname: string, locale: Locale): MetaDescriptor[] {
  const t = T[locale];
  return [...buildMeta({ title: t("meta.homeTitle"), description: t("meta.defaultDescription"), pathname, locale }), ...ld.map(jsonLd)];
}

/**
 * The shop as an Organization (name, logo, social profiles, phone and WhatsApp contact) and the site as a WebSite
 * with its Arabic name (SEO P5): what Google uses for the name, logo and profiles in results.
 */
export function identityJsonLd(settings: StorePlace["settings"]): object[] {
  const s = settings.store;
  if (!s) return [];
  const sameAs = Object.values(settings.socials ?? {}).filter(Boolean);
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: s.name,
      alternateName: s.nameAr,
      url: absUrl("/"),
      logo: absUrl(LOGO),
      ...(sameAs.length ? { sameAs } : {}),
      contactPoint: [{ "@type": "ContactPoint", telephone: s.phone, contactType: "customer service", areaServed: "DZ", availableLanguage: ["fr", "ar"] }],
    },
    { "@context": "https://schema.org", "@type": "WebSite", name: s.name, alternateName: s.nameAr, url: absUrl("/"), inLanguage: ["fr-DZ", "ar-DZ"] },
  ];
}

/**
 * The Store JSON-LD from the shop's settings: its commune and wilaya by the ids in Réglages, prices from the
 * catalogue (G12). Each call is cached by the api; a failure only leaves out the part it was for. With `identity`,
 * also the Organization and WebSite (home page).
 */
export async function storeJsonLdFromApi(): Promise<object | null> {
  return (await shopJsonLdFromApi())[0] ?? null;
}

export async function shopJsonLdFromApi({ identity = false } = {}): Promise<object[]> {
  const settings = (await store.settings()) as StorePlace["settings"];
  const s = settings.store;
  if (!s) return [];
  const [communes, wilayas, catalogue] = await Promise.all([
    s.wilayaCode ? store.communes(s.wilayaCode).then((r) => r.items, () => []) : [],
    s.wilayaCode ? store.delivery().then((r) => r.items, () => []) : [],
    store.products({ pageSize: 1 }).then((r) => r.facets.price, () => null),
  ]);
  const shop = storeJsonLd({
    settings,
    commune: communes.find((c) => c.id === s.communeId) ?? null,
    wilaya: wilayas.find((w) => w.code === s.wilayaCode) ?? null,
    prices: catalogue,
  });
  return [...(shop ? [shop] : []), ...(identity ? identityJsonLd(settings) : [])];
}
