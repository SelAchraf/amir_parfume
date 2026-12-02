import { createInstance, type i18n } from "i18next";
import { initReactI18next } from "react-i18next";

export const LOCALES = ["fr", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

export const dirOf = (locale: Locale) => (locale === "ar" ? "rtl" : "ltr");
export const hreflangOf = (locale: Locale) => (locale === "ar" ? "ar-DZ" : "fr-DZ");

/** Locale from a URL path: "/ar" and "/ar/..." are Arabic, everything else French (D-020). */
export function localeFromPath(pathname: string): Locale {
  return pathname === "/ar" || pathname.startsWith("/ar/") ? "ar" : "fr";
}

export type Dictionary = Record<string, unknown>;

/**
 * One instance per render: safe for concurrent SSR requests in different languages.
 * Only the visitor's dictionary is passed in, so a page never ships the other language (D-046).
 */
export function createI18n(locale: Locale, dict: Dictionary): i18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: false,
    resources: { [locale]: { translation: dict } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return instance;
}
