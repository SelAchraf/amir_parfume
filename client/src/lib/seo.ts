import type { Locale } from "./i18n";

/**
 * What pages share with the browser. Titles, descriptions, previews and JSON-LD are built by the loaders,
 * on the server only (`seo.server.ts`, D-099), so they cost the storefront bundle nothing.
 */
export const SITE_URL =
  (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? "http://localhost:5173";

/** "Name | Amir Parfume" in the visitor's language. */
export const pageTitle = (title: string, locale: Locale) => `${title} | ${locale === "ar" ? "امير للعطور" : "Amir Parfume"}`;
