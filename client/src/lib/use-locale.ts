import { useTranslation } from "react-i18next";
import type { Locale } from "./i18n";
import { formatDA, formatSize } from "./format";
import { localizePath } from "./paths";

/** Locale-aware helpers for storefront components. */
export function useLocale() {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "ar" ? "ar" : "fr";
  return {
    locale,
    t,
    rtl: locale === "ar",
    /** Arabic value when present, French otherwise. */
    pick: (fr: string, ar: string | null | undefined) => (locale === "ar" && ar ? ar : fr),
    path: (p: string) => localizePath(p, locale),
    price: (n: number) => formatDA(n, locale),
    size: (s: number, unit: "ML" | "G") => formatSize(s, unit, locale),
  };
}
