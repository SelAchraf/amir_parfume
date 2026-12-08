import type { Dictionary, Locale } from "./index";

/** "a.b.c" lookup with {{var}} interpolation; returns the key when it is missing. */
export function makeT(dict: Dictionary) {
  return (key: string, opts: Record<string, unknown> = {}) => {
    const raw = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
    return typeof raw === "string" ? raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(opts[k] ?? "")) : key;
  };
}

/** The dictionary key for a number, as i18next picks it: "listing.count" → "listing.count_few". */
export const pluralKey = (key: string, count: number, locale: Locale) => `${key}_${new Intl.PluralRules(locale).select(count)}`;

type MatchLike = { handle?: unknown } | undefined;

/**
 * Translator for route `meta` functions, which run outside React: it reads the dictionary that the
 * locale boundary route (locale-fr / locale-ar) carries in its `handle`, so meta never imports both.
 */
export function translator(matches: readonly MatchLike[]) {
  const dict = matches.map((m) => (m?.handle as { dict?: Dictionary } | undefined)?.dict).find(Boolean);
  return makeT(dict ?? {});
}
