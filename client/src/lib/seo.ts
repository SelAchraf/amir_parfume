import type { Locale } from "./i18n";
import { alternatePath } from "./paths";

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

/** Title, description, canonical, hreflang (fr-DZ / ar-DZ / x-default) and Open Graph for a route's `meta`. */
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
    { property: "og:image", content: abs(image) },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
