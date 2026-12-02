import fr from "./locales/fr.json";
import ar from "./locales/ar.json";
import type { Locale } from "./index";

/** Tiny translator for route `meta` functions, which run outside React (no i18n context). */
export function translator(locale: Locale) {
  const dict = (locale === "ar" ? ar : fr) as Record<string, unknown>;
  return (key: string, opts: Record<string, unknown> = {}) => {
    const raw = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
    return typeof raw === "string" ? raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(opts[k] ?? "")) : key;
  };
}
