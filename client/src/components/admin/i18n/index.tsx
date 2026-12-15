import { createInstance, type i18n } from "i18next";
import { useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { formatDA, formatSize } from "~/lib/format";
import { frenchDict } from "~/lib/i18n/french";
import type { CallOutcome, Concentration, DeliveryMode, Gender, NoteLayer, OrderStatus, ProductStatus, Role, StockReason } from "~/types/admin";

/**
 * Admin language (D-054). French is the default; Arabic turns the whole admin RTL.
 * The admin is client-only (D-019), so the choice lives in localStorage and each language's
 * dictionary is a separate chunk loaded on demand: the storefront never imports this module,
 * and the admin downloads only the language it shows.
 */
export type AdminLocale = "fr" | "ar";
export const ADMIN_NS = "admin";
const KEY = "admin.lang";

const DICTS: Record<AdminLocale, () => Promise<{ default: Record<string, unknown> }>> = {
  fr: () => import("./fr.json"),
  ar: () => import("./ar.json"),
};

export function readAdminLocale(): AdminLocale {
  try {
    return localStorage.getItem(KEY) === "ar" ? "ar" : "fr";
  } catch {
    return "fr";
  }
}

const noSubscribe = () => () => {};
/**
 * The stored language for markup that the server also renders (the hydrate fallback): French during
 * hydration, as on the server, then the stored choice. Avoids a hydration mismatch in Arabic.
 */
export const useStoredAdminLocale = (): AdminLocale => useSyncExternalStore(noSubscribe, readAdminLocale, () => "fr");

let instance: i18n | null = null;

// Dev only: the dictionary is cached in `instance`, and the screens keep the instance they started with,
// so hot-swapping after an edit to fr.json / ar.json (Vite reports it as an update of this module) would
// show new keys against the old file (raw keys on screen). Reload the page instead.
if (import.meta.hot) {
  const ownFiles = /\/components\/admin\/i18n\/(index\.tsx|fr\.json|ar\.json)/;
  import.meta.hot.on("vite:beforeUpdate", ({ updates }) => {
    if (updates.some((u) => ownFiles.test(u.path) || ownFiles.test(u.acceptedPath))) location.reload();
  });
}

/** Loads `locale`'s dictionary (once) and makes it the active language. Called by the admin loaders. */
export async function loadAdminI18n(locale: AdminLocale = readAdminLocale()): Promise<i18n> {
  if (!instance) {
    instance = createInstance();
    // Not registered as react-i18next's global instance: the storefront keeps its own (D-046).
    await instance.init({
      lng: locale,
      ns: [ADMIN_NS],
      defaultNS: ADMIN_NS,
      // No fallback: the FR and AR files carry the same keys (tested), and a fallback would download both.
      fallbackLng: false,
      resources: {},
      interpolation: { escapeValue: false },
      returnNull: false,
    });
  }
  if (!instance.hasResourceBundle(locale, ADMIN_NS)) {
    const raw = (await DICTS[locale]()).default;
    const dict = locale === "fr" ? frenchDict(raw) : raw;
    instance.addResourceBundle(locale, ADMIN_NS, dict, true, true);
  }
  if (instance.language !== locale) await instance.changeLanguage(locale);
  return instance;
}

/** The loaded instance, for the provider. Only valid after `loadAdminI18n()` (the admin layout's loader). */
export function adminInstance(): i18n {
  if (!instance) throw new Error("Admin dictionary not loaded");
  return instance;
}

/** For code outside React that runs after the admin loader (route `meta`). */
export const adminT = (key: string, opts?: Record<string, unknown>) => (instance ? instance.t(key, { ns: ADMIN_NS, ...opts }) : key);
/** `meta` title for an admin page: "<page> — Amir Parfume". */
export const adminTitle = (key: string) => [{ title: `${adminT(key)} — Amir Parfume` }];

const dirOf = (l: AdminLocale) => (l === "ar" ? "rtl" : "ltr");
export const langOf = (l: AdminLocale) => (l === "ar" ? "ar-DZ" : "fr-DZ");

/**
 * Provides the admin translator and keeps `<html lang dir>` on the admin language while the admin
 * is mounted (native date inputs, scrollbars and dialogs follow the document direction).
 */
export function AdminI18nProvider({ i18n: inst, children }: { i18n: i18n; children: ReactNode }) {
  return (
    <I18nextProvider i18n={inst} defaultNS={ADMIN_NS}>
      <DocumentLang />
      {children}
    </I18nextProvider>
  );
}

function DocumentLang() {
  const { locale } = useAdminI18n();
  useEffect(() => {
    const html = document.documentElement;
    const before = { lang: html.lang, dir: html.dir };
    html.lang = langOf(locale);
    html.dir = dirOf(locale);
    return () => {
      html.lang = before.lang;
      html.dir = before.dir;
    };
  }, [locale]);
  return null;
}

const ALGIERS = "Africa/Algiers";

/** Locale-aware formatters. Figures with units are meant to be rendered inside `<Num>` (an LTR run). */
function formatters(locale: AdminLocale) {
  const tag = langOf(locale);
  const dateTime = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: ALGIERS });
  const short = new Intl.DateTimeFormat(tag, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ALGIERS });
  const time = new Intl.DateTimeFormat(tag, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ALGIERS });
  const day = new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: ALGIERS });
  // Latin digits and the same grouping as prices in both languages (Algeria writes 0–9).
  const dec = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  return {
    money: (n: number) => formatDA(n, locale),
    size: (size: number, unit: "ML" | "G") => formatSize(size, unit, locale),
    /** Plain count or decimal, narrow spaces between thousands. */
    number: (n: number) => dec.format(n).replace(/\s/g, " "),
    percent: (n: number | null) => (n === null ? "—" : `${dec.format(n)}\u00a0%`),
    dateTime: (iso: string | null) => (iso ? dateTime.format(new Date(iso)) : "—"),
    short: (iso: string | null) => (iso ? short.format(new Date(iso)) : "—"),
    time: (iso: string) => time.format(new Date(iso)),
    /** « vendredi 4 décembre 2026 » */
    day: (iso: string) => day.format(new Date(iso)),
  };
}

/**
 * The admin translator plus the active language:
 * - `t`: admin dictionary;
 * - `pick(fr, ar)`: content in the admin language, Arabic falling back to French when empty;
 * - `fmt`: money, sizes, numbers, dates for the language;
 * - `setLocale`: switch, remember, reload the dictionary if needed.
 */
export function useAdminI18n() {
  const { t, i18n: inst } = useTranslation(ADMIN_NS);
  const locale: AdminLocale = inst.language === "ar" ? "ar" : "fr";
  const fmt = useMemo(() => formatters(locale), [locale]);
  const pick = useCallback((fr: string | null | undefined, ar: string | null | undefined) => (locale === "ar" && ar?.trim() ? ar : (fr ?? "")), [locale]);
  /** `lang` for a `pick()` that fell back to French in the Arabic admin (WCAG 3.1.2, a11y audit A7). */
  const langOf = useCallback((ar: string | null | undefined) => (locale === "ar" && !ar?.trim() ? "fr" : undefined), [locale]);
  const setLocale = useCallback(async (next: AdminLocale) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
    await loadAdminI18n(next);
  }, []);
  /** How long ago: "il y a 5 min", "منذ 3 سا" (how long an order has been waiting). */
  const ago = useCallback(
    (iso: string, now = Date.now()) => {
      const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
      if (min < 1) return t("common.ago.now");
      if (min < 60) return t("common.ago.min", { n: min });
      const h = Math.round(min / 60);
      return h < 24 ? t("common.ago.h", { n: h }) : t("common.ago.d", { n: Math.round(h / 24) });
    },
    [t],
  );
  return { t, locale, fmt, pick, langOf, ago, setLocale };
}

/** Translated enum labels (gender, status, role, concentration, note layer, order status). */
export function useLabels() {
  const { t, i18n: inst } = useTranslation(ADMIN_NS);
  return useMemo(
    () => ({
      gender: (g: Gender) => t(`enum.gender.${g}`),
      productStatus: (s: ProductStatus) => t(`enum.productStatus.${s}`),
      role: (r: Role) => t(`enum.role.${r}`),
      concentration: (c: Concentration | null) => t(`enum.concentration.${c ?? "none"}`),
      layer: (l: NoteLayer) => t(`enum.layer.${l}`),
      orderStatus: (s: OrderStatus) => t(`enum.orderStatus.${s}`),
      /** Verb on the button that moves an order to this status. */
      statusAction: (s: OrderStatus) => t(`enum.statusAction.${s}`),
      callOutcome: (c: CallOutcome) => t(`enum.callOutcome.${c}`),
      deliveryMode: (m: DeliveryMode) => t(`enum.deliveryMode.${m}`),
      stockReason: (r: StockReason) => t(`enum.stockReason.${r}`),
      source: (s: "WEB" | "BOUTIQUE") => t(`enum.source.${s}`),
      /** Audit action code ("order.status") as a phrase read after the person's name. */
      auditAction: (code: string) => {
        const key = `audit.actions.${code}`;
        if (inst.exists(key)) return t(key);
        return code.startsWith("product.bulk.") ? t("audit.bulk") : code;
      },
    }),
    [t, inst],
  );
}

/** Families for the activity filter (the server matches "order." as a prefix; "attribute*" covers values too). */
export const AUDIT_FAMILY_KEYS = ["order.", "pos.", "stock.", "product.", "category.", "brand.", "attribute*", "note.", "delivery.", "settings.", "page.", "blacklist.", "user.", "auth."] as const;

export const GENDER_KEYS: Gender[] = ["HOMME", "FEMME", "MIXTE"];
export const PRODUCT_STATUS_KEYS: ProductStatus[] = ["ACTIVE", "DRAFT", "ARCHIVED"];
export const CONCENTRATION_KEYS: Concentration[] = ["EXTRAIT", "PARFUM", "EDP", "EDT", "EDC", "HUILE", "BRUME"];
export const LAYER_KEYS: NoteLayer[] = ["TOP", "HEART", "BASE"];
