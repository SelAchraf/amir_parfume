import { useCallback, useEffect, useState } from "react";
import type { FocusEvent, KeyboardEvent as ReactKeyboardEvent, PointerEvent } from "react";
import { NavLink, Outlet, redirect, useLocation, useNavigate, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/layout";
import { auth, toApiError } from "~/services/admin";
import type { Me, Permission } from "~/types/admin";
import { ROLES } from "~/components/admin/labels";
import { Spinner, ToastProvider, buttonClass, cx } from "~/components/admin/ui";
import { useOrderAlerts } from "~/components/admin/order-alerts";
import { AdminIcon, type AdminIconName } from "~/components/admin/icons";

export const meta: Route.MetaFunction = () => [{ title: "Administration — Amir Parfume" }, { name: "robots", content: "noindex,nofollow" }];

/** Client-only: the admin never renders on the server and its code never reaches storefront pages. */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  try {
    const { user } = await auth.me();
    return { user };
  } catch (err) {
    if (toApiError(err).status === 401) {
      const url = new URL(request.url);
      throw redirect(`/admin/connexion?suite=${encodeURIComponent(url.pathname + url.search)}`);
    }
    throw err;
  }
}

export function HydrateFallback() {
  return (
    <div className="admin grid min-h-svh place-items-center">
      <p className="text-encre-2 flex items-center gap-2 text-sm">
        <Spinner /> Chargement de l’administration…
      </p>
    </div>
  );
}

export const useMe = () => (useRouteLoaderData("admin") as { user: Me }).user;
export const useCan = () => {
  const me = useMe();
  return (p: Permission) => me.permissions.includes(p);
};

type Item = { to: string; label: string; icon: AdminIconName; perm: Permission; end?: boolean; soon?: string; badge?: boolean };
const NAV: { group: string; items: Item[] }[] = [
  { group: "Activité", items: [
    { to: "/admin", label: "Tableau de bord", icon: "dashboard", perm: "catalog:read", end: true },
    { to: "/admin/commandes/a-confirmer", label: "À confirmer", icon: "confirm", perm: "orders:read", badge: true },
    { to: "/admin/commandes", label: "Commandes", icon: "orders", perm: "orders:read", end: true },
    { to: "/admin/caisse", label: "Vente boutique", icon: "register", perm: "pos:use" },
  ]},
  { group: "Catalogue", items: [
    { to: "/admin/produits", label: "Produits", icon: "bottle", perm: "catalog:read" },
    { to: "/admin/categories", label: "Catégories", icon: "tree", perm: "catalog:read" },
    { to: "/admin/marques", label: "Marques", icon: "seal", perm: "catalog:read" },
    { to: "/admin/attributs", label: "Attributs", icon: "sliders", perm: "catalog:read" },
    { to: "/admin/notes", label: "Notes olfactives", icon: "leaf", perm: "catalog:read" },
    { to: "/admin/stock", label: "Stock", icon: "boxes", perm: "stock:read" },
  ]},
  { group: "Boutique", items: [
    { to: "/admin/livraison", label: "Frais de livraison", icon: "truck", perm: "delivery:write" },
    { to: "/admin/pages", label: "Pages", icon: "document", perm: "pages:write" },
    { to: "/admin/reglages", label: "Informations", icon: "shop", perm: "settings:write" },
    { to: "/admin/numeros-bloques", label: "Numéros bloqués", icon: "phone-off", perm: "orders:write" },
    { to: "/admin/utilisateurs", label: "Utilisateurs", icon: "users", perm: "users:read" },
    { to: "/admin/activite", label: "Journal d’activité", icon: "clock", perm: "audit:read" },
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

/** One row: 40 px tall; in the rail a centred 40 px square. */
const rowClass = (rail: boolean) =>
  cx("flex min-h-10 items-center gap-3 rounded-xs px-2.5 text-sm no-underline transition-colors duration-150", rail && "lg:justify-center lg:px-0");
const idleRow = "text-encre-2 hover:text-encre hover:bg-nacre/60";

type Tip = { text: string; top: number; start: number };

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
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
  }, []);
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
  const canHear = user.permissions.includes("orders:read");
  const railLabel = rail ? "Déplier le menu" : "Réduire le menu";

  return (
    <ToastProvider>
      <div
        className={cx(
          "admin grid min-h-svh motion-safe:lg:transition-[grid-template-columns] motion-safe:lg:duration-200 motion-safe:lg:ease-expo",
          rail ? "lg:grid-cols-[72px_1fr]" : "lg:grid-cols-[236px_1fr]",
        )}
      >
        <a href="#admin-main" className="bg-accent text-on-accent sr-only z-50 px-3 py-2 focus:not-sr-only focus:fixed focus:inset-s-2 focus:top-2">
          Aller au contenu
        </a>
        <div className="bg-poudre border-trait min-w-0 border-b lg:border-e lg:border-b-0">
          <aside className="text-encre flex flex-col lg:sticky lg:top-0 lg:h-svh lg:overflow-x-hidden" {...tipEvents}>
            <div className={cx("flex items-center justify-between gap-2 px-5 py-4 lg:py-5", rail && "lg:flex-col lg:gap-3 lg:px-3")}>
              <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={110} height={40} className={cx("h-10 w-auto", rail && "lg:hidden")} />
              {/* Compact mark for the rail: the crown and flacon of the logo, same ink. */}
              <img src="/brand/logo-icon.svg" alt="Amir Parfume" width={120} height={168} className={cx("hidden h-10 w-auto", rail && "lg:block")} />
              <button
                type="button"
                onClick={toggleRail}
                aria-label={railLabel}
                aria-expanded={!rail}
                aria-controls="admin-nav"
                aria-keyshortcuts="Control+B Meta+B"
                data-tip={`${railLabel} (Ctrl + B)`}
                data-tip-always=""
                className="border-trait-fort bg-nacre text-encre-2 hover:text-encre hover:border-encre-2 hidden size-9 shrink-0 place-items-center rounded-xs border transition-[border-color,color,transform] duration-150 ease-expo active:translate-y-px lg:grid"
              >
                <AdminIcon name={rail ? "chevrons-end" : "chevrons-start"} className="size-5 rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                className={cx(buttonClass("secondary", "sm"), "lg:hidden")}
                aria-expanded={menuOpen}
                aria-controls="admin-nav"
                onClick={() => setMenu({ open: !menuOpen, at: pathname })}
              >
                {menuOpen ? "Fermer" : "Menu"}
              </button>
            </div>
            <nav
              id="admin-nav"
              aria-label="Administration"
              onScroll={() => setTip(null)}
              className={cx("flex-1 overflow-y-auto px-3 pb-4 lg:block", menuOpen ? "block" : "hidden")}
            >
              {NAV.map((g) => {
                const items = g.items.filter((i) => user.permissions.includes(i.perm));
                if (!items.length) return null;
                return (
                  <div key={g.group} className={cx("mt-4", rail && "lg:border-trait lg:mx-1 lg:mt-3 lg:border-t lg:pt-3 lg:first:mt-0 lg:first:border-t-0 lg:first:pt-0")}>
                    {/* In the rail the group name stays for screen readers; a hairline marks the group instead. */}
                    <p className={cx("text-encre-2 px-2.5 pb-1.5 text-micro font-semibold", rail && "lg:sr-only")}>{g.group}</p>
                    <ul className="grid gap-0.5">
                      {items.map((i) =>
                        i.soon ? (
                          <li key={i.to}>
                            <span className={cx(rowClass(rail), "text-encre-2")} title={`Disponible en ${i.soon}`} data-tip={i.label}>
                              <AdminIcon name={i.icon} className="size-5 shrink-0" />
                              <span className={cx("flex-1 truncate", rail && "lg:sr-only")}>{i.label}</span>
                              <span className={cx("text-micro", rail && "lg:hidden")}>{i.soon}</span>
                            </span>
                          </li>
                        ) : (
                          <li key={i.to}>
                            <NavLink
                              to={i.to}
                              end={i.end}
                              data-tip={i.label}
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
                                    className="bg-accent text-on-accent num ring-poudre absolute -top-2 -end-2.5 hidden h-4 min-w-4 rounded-full px-1 text-center text-micro leading-4 font-bold ring-2 lg:block"
                                    aria-label={`${count} à confirmer`}
                                  >
                                    {count}
                                  </span>
                                ) : null}
                              </span>
                              <span className={cx("min-w-0 flex-1 truncate", rail && "lg:sr-only")}>{i.label}</span>
                              {i.badge && count ? (
                                <span
                                  className={cx("bg-accent text-on-accent num min-w-6 rounded-full px-1.5 text-center text-micro leading-5 font-bold", rail && "lg:hidden")}
                                  aria-label={`${count} à confirmer`}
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
                );
              })}
            </nav>
            <div className={cx("border-trait border-t px-3 py-3 text-sm lg:block", menuOpen ? "block" : "hidden")}>
              <NavLink
                to="/admin/compte"
                data-tip={`Mon compte · ${user.name}`}
                className={({ isActive }) => cx(rowClass(rail), "py-1.5", isActive ? "bg-nacre shadow-[0_0_0_1px_var(--color-trait)]" : "hover:bg-nacre/60")}
              >
                <span aria-hidden className="bg-nacre text-accent ring-trait-fort grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ring-1">
                  {initials(user.name)}
                </span>
                <span className={cx("min-w-0 flex-1", rail && "lg:sr-only")}>
                  <span className="text-encre block truncate font-semibold">{user.name}</span>
                  <span className="text-encre-2 block truncate text-xs">
                    {user.username} · {ROLES[user.role]}
                  </span>
                </span>
              </NavLink>
              <div className={cx("mt-1 flex flex-wrap gap-x-1", rail && "lg:flex-col lg:items-stretch")}>
                <button type="button" onClick={logout} data-tip="Se déconnecter" className={cx(rowClass(rail), idleRow, "text-xs")}>
                  <AdminIcon name="logout" className="size-5 shrink-0 rtl:-scale-x-100" />
                  <span className={cx(rail && "lg:sr-only")}>Se déconnecter</span>
                </button>
                {canHear && (
                  <button
                    type="button"
                    onClick={alerts.toggleMute}
                    data-tip={alerts.muted ? "Activer le son" : "Couper le son"}
                    className={cx(rowClass(rail), idleRow, "text-xs")}
                  >
                    {/* The icon shows the current state; the words name the action. */}
                    <AdminIcon name={alerts.muted ? "sound-off" : "sound"} className="size-5 shrink-0" />
                    <span className={cx(rail && "lg:sr-only")}>{alerts.muted ? "Activer le son" : "Couper le son"}</span>
                  </button>
                )}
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
          {alerts.fresh && (
            <div role="status" className="bg-info-fond text-encre border-info/30 mb-5 flex border flex-wrap items-center gap-x-4 gap-y-1 rounded-xs px-4 py-2.5 text-sm">
              <span>
                Nouvelle commande <strong className="num">{alerts.fresh}</strong> reçue sur le site.
              </span>
              <NavLink to="/admin/commandes/a-confirmer" onClick={alerts.dismiss} className="text-accent font-semibold">
                Ouvrir la file d’appels
              </NavLink>
              <button type="button" onClick={alerts.dismiss} className="text-encre-2 hover:text-encre ms-auto text-xs underline">
                Masquer
              </button>
            </div>
          )}
          <Outlet context={alerts} />
        </main>
      </div>
    </ToastProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const e = toApiError(error);
  return (
    <div className="admin min-h-svh px-8 py-16">
      <h1 className="font-display text-3xl">{e.status === 403 ? "Accès refusé" : "Une erreur est survenue"}</h1>
      <p className="text-encre-2 mt-2">{e.status === 403 ? "Votre rôle ne permet pas d’ouvrir cette page." : e.message}</p>
      <a href="/admin" className="text-accent mt-6 inline-block font-semibold">
        Retour à l’administration
      </a>
    </div>
  );
}
