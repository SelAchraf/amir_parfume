import { useCallback, useEffect, useState } from "react";
import { singleKeysOn } from "~/components/admin/single-keys";
import type { FocusEvent, KeyboardEvent as ReactKeyboardEvent, PointerEvent } from "react";
import { NavLink, Outlet, redirect, useLocation, useNavigate, useNavigation, useRevalidator, useRouteLoaderData } from "react-router";
import { Trans } from "react-i18next";
import type { Route } from "./+types/layout";
import { auth, toApiError } from "~/services/admin";
import { errorTextOf } from "~/components/admin/form-errors";
import { isChunkError, reloadOnce } from "~/app/failure";
import type { Me, Permission } from "~/types/admin";
import { AdminI18nProvider, adminInstance, adminT, adminTitle, loadAdminI18n, useAdminI18n, useStoredAdminLocale, useLabels, type AdminLocale } from "~/components/admin/i18n";
import { ConfirmProvider, Spinner, ToastProvider, buttonClass, cx } from "~/components/admin/ui";
import { useOrderAlerts } from "~/components/admin/order-alerts";
import { ShortcutsSheet } from "~/components/admin/shortcuts";
import { ReauthProvider } from "~/components/admin/reauth";
import { AdminIcon, type AdminIconName } from "~/components/admin/icons";

export const meta: Route.MetaFunction = () => [...adminTitle("shell.title"), { name: "robots", content: "noindex,nofollow" }];

/**
 * Client-only: the admin never renders on the server and its code never reaches storefront pages.
 * The admin dictionary (D-054) loads alongside the session, so the first paint is already translated.
 */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  try {
    const [{ user }] = await Promise.all([auth.me(), loadAdminI18n()]);
    return { user };
  } catch (err) {
    if (toApiError(err).status === 401) {
      const url = new URL(request.url);
      throw redirect(`/admin/connexion?suite=${encodeURIComponent(url.pathname + url.search)}`);
    }
    throw err;
  }
}

// Shown before any dictionary has loaded, so these two lines are the only inline strings of the shell.
const LOADING: Record<AdminLocale, string> = { fr: "Chargement de l’administration…", ar: "جارٍ تحميل لوحة الإدارة…" };

export function HydrateFallback() {
  const locale = useStoredAdminLocale();
  return (
    <div className="admin grid min-h-svh place-items-center" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <p className="text-encre-2 flex items-center gap-2 text-sm">
        <Spinner /> {LOADING[locale]}
      </p>
    </div>
  );
}

export const useMe = () => (useRouteLoaderData("admin") as { user: Me }).user;
export const useCan = () => {
  const me = useMe();
  return (p: Permission) => me.permissions.includes(p);
};

/** `label` is a key under `shell.nav`. */
type Item = { to: string; label: string; icon: AdminIconName; perm: Permission; end?: boolean; soon?: string; badge?: boolean };
const NAV: { group: string; items: Item[] }[] = [
  { group: "Activité", items: [
    { to: "/admin", label: "dashboard", icon: "dashboard", perm: "catalog:read", end: true },
    // « Commandes » carries the count of orders to confirm; the banner and the dashboard open the list on « Nouvelle » (D-055, D-057).
    { to: "/admin/commandes", label: "orders", icon: "orders", perm: "orders:read", badge: true },
    { to: "/admin/caisse", label: "pos", icon: "register", perm: "pos:use" },
  ]},
  { group: "Catalogue", items: [
    { to: "/admin/produits", label: "products", icon: "bottle", perm: "catalog:read" },
    { to: "/admin/categories", label: "categories", icon: "tree", perm: "catalog:read" },
    { to: "/admin/marques", label: "brands", icon: "seal", perm: "catalog:read" },
    { to: "/admin/attributs", label: "attributes", icon: "sliders", perm: "catalog:read" },
    { to: "/admin/notes", label: "notes", icon: "leaf", perm: "catalog:read" },
    { to: "/admin/stock", label: "stock", icon: "boxes", perm: "stock:read" },
  ]},
  { group: "Boutique", items: [
    { to: "/admin/livraison", label: "delivery", icon: "truck", perm: "delivery:write" },
    { to: "/admin/pages", label: "pages", icon: "document", perm: "pages:write" },
    { to: "/admin/reglages", label: "settings", icon: "shop", perm: "settings:write" },
    { to: "/admin/numeros-bloques", label: "blacklist", icon: "phone-off", perm: "orders:write" },
    { to: "/admin/utilisateurs", label: "users", icon: "users", perm: "users:read" },
    { to: "/admin/activite", label: "activity", icon: "clock", perm: "audit:read" },
  ]},
];

/** The icon rail exists from `lg` up only; below it the « Menu » disclosure takes over (D-017, D-053). */
const LG = "(min-width: 64rem)";
const RAIL_KEY = "admin.sidebar.collapsed";
// The admin is client-only (D-019), so reading storage in the initialiser cannot cause a hydration mismatch.
const readRail = () => {
  try {
    return localStorage.getItem(RAIL_KEY) === "1";
  } catch {
    return false;
  }
};
const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase() || "?";
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.closest("input, textarea, select") !== null);
const tipTarget = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-tip]") : null);

/** One row: 40 px tall; in the rail a centred 40 px square. `tight` for two buttons sharing a row. */
const rowClass = (rail: boolean, tight = false) =>
  cx("flex min-h-10 items-center rounded-xs text-sm no-underline transition-colors duration-160", tight ? "gap-1.5 px-1.5" : "gap-3 px-2.5", rail && "lg:justify-center lg:px-0");
const headButton = "border-trait-fort bg-nacre text-encre-2 hover:text-encre hover:border-encre-2 grid size-9 shrink-0 place-items-center rounded-xs border pointer-coarse:size-10 transition-[border-color,color,transform] duration-160 ease-expo active:translate-y-px";
const idleRow = "text-encre-2 hover:text-encre hover:bg-nacre/60";

type Tip = { text: string; top: number; start: number };

export default function AdminLayout(props: Route.ComponentProps) {
  // The loader has loaded the dictionary; the provider must wrap everything that translates.
  const [inst] = useState(() => adminInstance());
  return (
    <AdminI18nProvider i18n={inst}>
      <Shell {...props} />
    </AdminI18nProvider>
  );
}

function Shell({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const { t, locale, setLocale } = useAdminI18n();
  const labels = useLabels();
  const revalidator = useRevalidator();
  const [switching, setSwitching] = useState(false);
  const switchLanguage = async () => {
    setSwitching(true);
    setTip(null);
    try {
      await setLocale(t("shell.switchToLang") as AdminLocale);
      // Re-runs the route `meta` titles in the new language.
      void revalidator.revalidate();
    } finally {
      setSwitching(false);
    }
  };
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Below lg the navigation collapses behind a menu button (desktop-first admin, D-017).
  const [menu, setMenu] = useState<{ open: boolean; at: string }>({ open: false, at: pathname });
  const menuOpen = menu.open && menu.at === pathname;
  // From lg up the sidebar folds to an icon rail; the choice is kept on this device.
  const [rail, setRail] = useState(readRail);
  const [tip, setTip] = useState<Tip | null>(null);
  const toggleRail = useCallback(() => {
    setTip(null);
    setRail((r) => !r);
  }, [setRail, setTip]);
  useEffect(() => {
    try {
      localStorage.setItem(RAIL_KEY, rail ? "1" : "0");
    } catch {
      /* storage refused (private mode): the choice lasts for this visit */
    }
  }, [rail]);
  // Ctrl/⌘ + B folds the sidebar, except while typing (the POS scan field, forms).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "b") return;
      if (isTyping(e.target) || !window.matchMedia(LG).matches) return;
      e.preventDefault();
      toggleRail();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleRail]);
  // « / » goes to the page's search, « ? » lists the shortcuts (ظ and ؟ are the same keys on an Arabic keyboard).
  // Not at the till: there, every key typed outside a field belongs to the scanner.
  const [shortcuts, setShortcuts] = useState(false);
  const atTill = pathname.startsWith("/admin/caisse");
  useEffect(() => {
    if (atTill) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target) || document.querySelector("dialog[open]") || !singleKeysOn()) return;
      if (e.key === "?" || e.key === "؟") {
        e.preventDefault();
        setShortcuts(true);
      } else if (e.key === "/" || e.key === "ظ") {
        const field = [...document.querySelectorAll<HTMLInputElement>("#admin-main input[type=search]")].find((x) => x.offsetParent);
        if (!field) return;
        e.preventDefault();
        field.focus();
        field.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [atTill]);
  // Another page is loading: the current one dims, like a list that reloads.
  const navigation = useNavigation();
  const opening = navigation.state === "loading" && navigation.location.pathname !== pathname;
  const alerts = useOrderAlerts(user.permissions.includes("orders:read"));
  // Unread count in the tab title, re-applied after each route sets its own title.
  useEffect(() => {
    const t = setTimeout(() => {
      const base = document.title.replace(/^\(\d+\) /, "");
      document.title = alerts.toConfirm ? `(${alerts.toConfirm}) ${base}` : base;
    }, 50);
    return () => clearTimeout(t);
  }, [alerts.toConfirm, pathname]);
  const logout = async () => {
    await auth.logout().catch(() => undefined);
    navigate("/admin/connexion");
  };

  /*
   * Rail tooltips: one fixed-position label shared by every icon, so the scrolling nav cannot clip it.
   * Shown on mouse hover and on keyboard focus (:focus-visible), hidden on leave, blur, scroll and Échap.
   * It repeats the accessible name, so it is aria-hidden.
   */
  const showTip = (el: HTMLElement | null) => {
    const text = el?.dataset.tip;
    if (!el || !text || !window.matchMedia(LG).matches || !(rail || el.dataset.tipAlways !== undefined)) return setTip(null);
    const r = el.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === "rtl";
    setTip({ text, top: r.top + r.height / 2, start: (rtl ? window.innerWidth - r.left : r.right) + 10 });
  };
  const tipEvents = {
    onPointerOver: (e: PointerEvent) => {
      if (e.pointerType === "mouse") showTip(tipTarget(e.target));
    },
    onPointerLeave: () => setTip(null),
    onFocus: (e: FocusEvent) => {
      const el = tipTarget(e.target);
      showTip(el?.matches(":focus-visible") ? el : null);
    },
    onBlur: () => setTip(null),
    onKeyDown: (e: ReactKeyboardEvent) => {
      if (e.key === "Escape") setTip(null);
    },
  };
  const count = alerts.toConfirm;
  const railLabel = rail ? t("shell.expand") : t("shell.collapse");

  return (
    <ToastProvider>
      <ConfirmProvider>
      <ReauthProvider username={user.username} />
      <div
        dir={locale === "ar" ? "rtl" : "ltr"}
        lang={locale === "ar" ? "ar-DZ" : "fr-DZ"}
        className={cx(
          // Phones stack the header over the page: the page row takes the spare height, so a short page never stretches the header.
          "admin grid min-h-svh max-lg:grid-rows-[auto_1fr]",
          rail ? "lg:grid-cols-[72px_1fr]" : "lg:grid-cols-[236px_1fr]",
        )}
      >
        <a href="#admin-main" className="bg-accent text-on-accent sr-only z-50 px-3 py-2 focus:not-sr-only focus:fixed focus:inset-s-2 focus:top-2">
          {t("shell.skip")}
        </a>
        {/* One scroll area (lg+): the column is pinned to the viewport, the aside clips, and only the nav scrolls. */}
        <div className="bg-poudre border-trait min-w-0 border-b lg:sticky lg:top-0 lg:h-svh lg:self-start lg:border-e lg:border-b-0">
          <aside className="text-encre flex flex-col lg:h-full lg:overflow-hidden" {...tipEvents}>
            <div className={cx("flex shrink-0 items-center justify-between gap-2 px-5 py-4 lg:py-5", rail && "lg:flex-col lg:gap-3 lg:px-3")}>
              <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={110} height={40} className={cx("h-10 w-auto", rail && "lg:hidden")} />
              {/* Compact mark for the rail: the crown and flacon of the logo, same ink. */}
              <img src="/brand/logo-icon.svg" alt="Amir Parfume" width={120} height={168} className={cx("hidden h-10 w-auto", rail && "lg:block")} />
              <div className={cx("hidden gap-1 lg:flex", rail && "lg:flex-col")}>
                <button type="button" onClick={() => setShortcuts(true)} aria-label={t("shortcuts.title")} aria-haspopup="dialog" data-tip={t(atTill ? "shortcuts.title" : "shortcuts.tip")} data-tip-always="" className={headButton}>
                  <span aria-hidden className="text-sm font-bold">{t("shortcuts.mark")}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleRail}
                  aria-label={railLabel}
                  aria-expanded={!rail}
                  aria-controls="admin-nav"
                  aria-keyshortcuts="Control+B Meta+B"
                  data-tip={t("shell.shortcut", { label: railLabel })}
                  data-tip-always=""
                  className={headButton}
                >
                  <AdminIcon name={rail ? "chevrons-end" : "chevrons-start"} className="size-5 rtl:-scale-x-100" />
                </button>
              </div>
              <button
                type="button"
                className={cx(buttonClass("secondary", "sm"), "min-h-11 lg:hidden")}
                aria-expanded={menuOpen}
                aria-controls="admin-nav"
                onClick={() => setMenu({ open: !menuOpen, at: pathname })}
              >
                {menuOpen ? t("shell.close") : t("shell.menu")}
              </button>
            </div>
            <nav
              id="admin-nav"
              aria-label={t("shell.navLabel")}
              onScroll={() => setTip(null)}
              className={cx(
                "px-3 pb-3 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain",
                // A thin token-coloured scrollbar; the gutter is reserved on both edges so rail icons stay centred when it appears.
                "lg:[scrollbar-color:var(--color-trait-fort)_var(--color-poudre)] lg:scrollbar-gutter-both lg:scrollbar-thin",
                rail && "lg:px-0",
                menuOpen ? "block" : "hidden",
              )}
            >
              {NAV.map((g) => ({ ...g, items: g.items.filter((i) => user.permissions.includes(i.perm)) }))
                .filter((g) => g.items.length)
                .map((g, n) => (
                  // Groups have no heading (owner's request); a hairline separates them, never before the first one.
                  <div key={g.group}>
                    {n > 0 && <hr className="border-trait my-2 border-t" />}
                    <ul className="grid gap-0.5">
                      {g.items.map((i) =>
                        i.soon ? (
                          <li key={i.to}>
                            <span className={cx(rowClass(rail), "text-encre-2")} data-tip={t(`shell.nav.${i.label}`)}>
                              <AdminIcon name={i.icon} className="size-5 shrink-0" />
                              <span className={cx("flex-1 truncate", rail && "lg:sr-only")}>{t(`shell.nav.${i.label}`)}</span>
                              <span className={cx("text-micro", rail && "lg:hidden")}>{i.soon}</span>
                            </span>
                          </li>
                        ) : (
                          <li key={i.to}>
                            <NavLink
                              to={i.to}
                              end={i.end}
                              data-tip={t(`shell.nav.${i.label}`)}
                              className={({ isActive }) =>
                                cx(
                                  rowClass(rail),
                                  // Active: a nacre fill, rose ink and bold text; no coloured side bar (D-027, D-052). The icon follows the text colour.
                                  isActive ? "bg-nacre text-accent font-bold shadow-[0_0_0_1px_var(--color-trait)]" : idleRow,
                                )
                              }
                            >
                              <span className="relative shrink-0">
                                <AdminIcon name={i.icon} className="size-5" />
                                {i.badge && count && rail ? (
                                  <span
                                    className="bg-accent text-on-accent num ring-poudre absolute -top-2 -inset-e-2.5 hidden h-4 min-w-4 rounded-full px-1 text-center text-micro leading-4 font-bold ring-2 lg:block"
                                    aria-label={t("shell.toConfirm", { count })}
                                  >
                                    {count}
                                  </span>
                                ) : null}
                              </span>
                              <span className={cx("min-w-0 flex-1 truncate", rail && "lg:sr-only")}>{t(`shell.nav.${i.label}`)}</span>
                              {i.badge && count ? (
                                <span
                                  className={cx("bg-accent text-on-accent num min-w-6 rounded-full px-1.5 text-center text-micro leading-5 font-bold", rail && "lg:hidden")}
                                  aria-label={t("shell.toConfirm", { count })}
                                >
                                  {count}
                                </span>
                              ) : null}
                            </NavLink>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                ))}
            </nav>
            <div className={cx("border-trait shrink-0 border-t px-3 py-3 text-sm lg:block", menuOpen ? "block" : "hidden")}>
              <NavLink
                to="/admin/compte"
                data-tip={t("shell.account", { name: user.name })}
                className={({ isActive }) => cx(rowClass(rail), "py-1.5", isActive ? "bg-nacre shadow-[0_0_0_1px_var(--color-trait)]" : "hover:bg-nacre/60")}
              >
                <span aria-hidden className="bg-encre text-nacre ring-cuivre ring-offset-poudre grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ring-1 ring-offset-2">
                  {initials(user.name)}
                </span>
                <span className={cx("min-w-0 flex-1", rail && "lg:sr-only")}>
                  <span className="text-encre block truncate font-semibold">{user.name}</span>
                  <span className="text-encre-2 block truncate text-xs">{labels.role(user.role)}</span>
                </span>
                <AdminIcon name="chevron-end" className={cx("text-encre-2 size-4 shrink-0 rtl:-scale-x-100", rail && "lg:hidden")} />
              </NavLink>
              {/* The new-order sound is set in « Mon compte », not here. */}
              {/* Language (D-054): the label is the other language, written in that language. */}
              {/* Side by side, at either end; stacked in the rail, which is one icon wide. */}
              <div className={cx("mt-1 flex justify-between gap-2", rail && "lg:flex-col lg:gap-0")}>
                <button
                  type="button"
                  onClick={switchLanguage}
                  disabled={switching}
                  data-tip={t("shell.switchTo")}
                  className={cx(rowClass(rail, true), idleRow, "shrink-0 text-xs disabled:opacity-60")}
                >
                  <AdminIcon name="translate" className="size-5 shrink-0" />
                  <span lang={t("shell.switchToLang")} className={cx(rail && "lg:sr-only")}>{t("shell.switchTo")}</span>
                  <span className="sr-only"> — {t("shell.switchLabel")}</span>
                </button>
                <button type="button" onClick={logout} data-tip={t("shell.logout")} className={cx(rowClass(rail, true), idleRow, "min-w-0 text-xs")}>
                  <AdminIcon name="logout" className="size-5 shrink-0 rtl:-scale-x-100" />
                  <span className={cx("truncate", rail && "lg:sr-only")}>{t("shell.logout")}</span>
                </button>
              </div>
            </div>
          </aside>
          {tip && (
            <span
              aria-hidden
              style={{ top: tip.top, insetInlineStart: tip.start }}
              className="bg-nacre text-encre border-trait-fort pointer-events-none fixed z-50 -translate-y-1/2 rounded-xs border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shadow-[0_8px_24px_color-mix(in_oklab,var(--color-prune)_14%,transparent)]"
            >
              {tip.text}
            </span>
          )}
        </div>
        <main id="admin-main" className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
          {alerts.unreachable && (
            <div role="status" className="bg-avis-fond text-avis border-avis/25 mb-5 flex border flex-wrap items-center gap-x-4 gap-y-1 rounded-xs px-4 py-2.5 text-sm">
              <span>{t("shell.pollFailing")}</span>
              <button type="button" onClick={() => void alerts.refresh()} className="text-accent font-semibold">
                {t("common.retry")}
              </button>
            </div>
          )}
          {alerts.fresh && (
            <div role="status" className="bg-info-fond text-encre border-info/30 mb-5 flex border flex-wrap items-center gap-x-4 gap-y-1 rounded-xs px-4 py-2.5 text-sm">
              <span>
                <Trans t={t} i18nKey="shell.fresh" values={{ number: alerts.fresh }} components={{ strong: <strong className="num" dir="ltr" /> }} />
              </span>
              <NavLink to="/admin/commandes?status=NOUVELLE" onClick={alerts.dismiss} className="text-accent font-semibold">
                {t("shell.openNew")}
              </NavLink>
              {alerts.silenced && <span className="text-encre-2 text-xs">{t("shell.soundBlocked")}</span>}
              <button type="button" onClick={alerts.dismiss} className="text-encre-2 hover:text-encre ms-auto text-xs underline">
                {t("shell.hide")}
              </button>
            </div>
          )}
          <div aria-busy={opening || undefined} className="busy">
            <Outlet context={alerts} />
          </div>
        </main>
        {shortcuts && <ShortcutsSheet pos={user.permissions.includes("pos:use")} onClose={() => setShortcuts(false)} />}
      </div>
      </ConfirmProvider>
    </ToastProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const ar = useStoredAdminLocale() === "ar";
  // The admin's code or its dictionary gone after a deploy: one reload fetches the new build (audit E11).
  if (isChunkError(error) && typeof window !== "undefined" && reloadOnce()) return null;
  const e = toApiError(error);
  // adminT falls back to the key only if the dictionary never loaded; the French wording then stays readable.
  const tr = (key: string, fr: string) => (adminT(key) === key ? fr : adminT(key));
  return (
    <div className="admin min-h-svh px-8 py-16" dir={ar ? "rtl" : "ltr"}>
      <h1 className="font-display text-3xl">{e.status === 403 ? tr("shell.forbiddenTitle", "Accès refusé") : tr("shell.errorTitle", "Une erreur est survenue")}</h1>
      <p className="text-encre-2 mt-2">{e.status === 403 ? tr("shell.forbiddenBody", "Votre rôle ne permet pas d’ouvrir cette page.") : adminT("errors.GENERIC") === "errors.GENERIC" ? e.message : errorTextOf(e)}</p>
      <a href="/admin" className="text-accent mt-6 inline-block font-semibold">
        {tr("shell.back", "Retour à l’administration")}
      </a>
    </div>
  );
}
