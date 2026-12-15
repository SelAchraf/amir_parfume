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
    /** Between a label and its value: French sets a no-break space first. */
    colon: locale === "ar" ? ": " : "\u00a0: ",
    /** Arabic value when present, French otherwise. */
    pick: (fr: string, ar: string | null | undefined) => (locale === "ar" && ar ? ar : fr),
    /** `lang` for a `pick()` that fell back to French on an Arabic page (WCAG 3.1.2, a11y audit A7). */
    langOf: (ar: string | null | undefined) => (locale === "ar" && !ar ? "fr" : undefined),
    path: (p: string) => localizePath(p, locale),
    price: (n: number) => formatDA(n, locale),
    size: (s: number, unit: "ML" | "G") => formatSize(s, unit, locale),
  };
}
