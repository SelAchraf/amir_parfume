import type { TFunction } from "i18next";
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

type TFn = (key: string, opts: { count: number; max?: string }) => string;

/**
 * Delivery delay in words: « 2 à 3 jours » / « من 2 إلى 3 أيام ». Each end agrees with its number: the
 * maximum through `delay.exact` (« يومين », « أيام », « يوماً », « يوم »), the minimum through the plural of
 * `delay.range` (« من يوم إلى يومين », « من يومين إلى 4 أيام »). « _zero »: the same day.
 * Takes i18next's `t` (pages and the PDF), which picks the forms from `count`.
 */
export function deliveryDays(translate: TFunction | TFn, min: number, max: number): string {
  const t = translate as TFn;
  const exact = t("delay.exact", { count: max });
  return min < max ? t("delay.range", { count: min, max: exact }) : exact;
}
