import type { Locale } from "./i18n";
import type { Listing } from "~/types/store";
import { shareImageUrl } from "./image";
import { alternatePath, localizePath } from "./paths";

export const SITE_URL =
  (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? "http://localhost:5173";

type MetaInput = {
  title: string;
  description: string;
  pathname: string;
  locale: Locale;
  image?: string;
  noindex?: boolean;
};

/** Title, description, canonical, hreflang (fr-DZ / ar-DZ / x-default) and Open Graph for a route's `meta`. A Cloudinary `og:image` is served as JPEG. */
export function buildMeta({
  title,
  description,
  pathname,
  locale,
  image = "/og-image.png",
  noindex,
}: MetaInput) {
  const abs = (p: string) => new URL(p, SITE_URL).toString();
  const fr = alternatePath(pathname, "fr");
  const ar = alternatePath(pathname, "ar");
  return [
    { title },
    { name: "description", content: description },
    ...(noindex ? [{ name: "robots", content: "noindex,follow" }] : []),
    { tagName: "link", rel: "canonical", href: abs(pathname) },
    { tagName: "link", rel: "alternate", hrefLang: "fr-DZ", href: abs(fr) },
    { tagName: "link", rel: "alternate", hrefLang: "ar-DZ", href: abs(ar) },
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: abs(fr) },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Amir Parfume" },
    { property: "og:locale", content: locale === "ar" ? "ar_DZ" : "fr_DZ" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: abs(pathname) },
    { property: "og:image", content: abs(shareImageUrl(image)) },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}

/** "Name | Amir Parfume" in the visitor's language. */
export const pageTitle = (title: string, locale: Locale) => `${title} | ${locale === "ar" ? "امير للعطور" : "Amir Parfume"}`;

/** JSON-LD as a React Router meta descriptor. */
export const jsonLd = (data: object) => ({ "script:ld+json": data });

export const absUrl = (p: string) => new URL(p, SITE_URL).toString();

/** Store / LocalBusiness from public settings (SEO.md §4). */
export function storeJsonLd(settings: {
  store: { name: string; addressFr: string; geo: { lat: number; lng: number }; phone: string; mapsUrl: string } | null;
  hours: { day: number; open?: string; close?: string; allDay?: boolean; closed?: boolean }[] | null;
  socials: { instagram?: string; tiktok?: string; facebook?: string } | null;
}) {
  const s = settings.store;
  if (!s) return null;
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    name: s.name,
    url: absUrl("/"),
    image: absUrl("/og-image.png"),
    logo: absUrl("/brand/logo-lockup-dark.svg"),
    telephone: s.phone,
    address: { "@type": "PostalAddress", streetAddress: s.addressFr, addressLocality: "Mohammadia", postalCode: "16131", addressRegion: "Alger", addressCountry: "DZ" },
    geo: { "@type": "GeoCoordinates", latitude: s.geo.lat, longitude: s.geo.lng },
    hasMap: s.mapsUrl,
    paymentAccepted: "Cash",
    currenciesAccepted: "DZD",
    openingHoursSpecification: (settings.hours ?? []).filter((h) => !h.closed).map((h) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${DAYS[h.day]}`,
      opens: h.allDay ? "00:00" : h.open,
      closes: h.allDay ? "23:59" : h.close,
    })),
    sameAs: Object.values(settings.socials ?? {}).filter(Boolean),
  };
}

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
