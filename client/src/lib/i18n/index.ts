import { createInstance, type i18n } from "i18next";
import { initReactI18next } from "react-i18next";
import fr from "./locales/fr.json";
import ar from "./locales/ar.json";

export const LOCALES = ["fr", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

export const dirOf = (locale: Locale) => (locale === "ar" ? "rtl" : "ltr");
export const hreflangOf = (locale: Locale) => (locale === "ar" ? "ar-DZ" : "fr-DZ");

/** Locale from a URL path: "/ar" and "/ar/..." are Arabic, everything else French (D-020). */
export function localeFromPath(pathname: string): Locale {
  return pathname === "/ar" || pathname.startsWith("/ar/") ? "ar" : "fr";
}

/** One instance per render: safe for concurrent SSR requests in different languages. */
export function createI18n(locale: Locale): i18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    resources: { fr: { translation: fr }, ar: { translation: ar } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return instance;
}
