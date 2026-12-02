import { useState } from "react";
import { NavLink, Outlet, redirect, useLocation, useNavigate, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/layout";
import { auth, toApiError } from "~/services/admin";
import type { Me, Permission } from "~/types/admin";
import { ROLES } from "~/components/admin/labels";
import { Spinner, ToastProvider, cx } from "~/components/admin/ui";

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

type Item = { to: string; label: string; perm: Permission; end?: boolean; soon?: string };
const NAV: { group: string; items: Item[] }[] = [
  { group: "Activité", items: [
    { to: "/admin", label: "Tableau de bord", perm: "catalog:read", end: true },
    { to: "/admin/commandes", label: "Commandes", perm: "orders:read", soon: "Phase 5" },
    { to: "/admin/caisse", label: "Vente boutique", perm: "pos:use", soon: "Phase 6" },
  ]},
  { group: "Catalogue", items: [
    { to: "/admin/produits", label: "Produits", perm: "catalog:read" },
    { to: "/admin/categories", label: "Catégories", perm: "catalog:read" },
    { to: "/admin/marques", label: "Marques", perm: "catalog:read" },
    { to: "/admin/attributs", label: "Attributs", perm: "catalog:read" },
    { to: "/admin/notes", label: "Notes olfactives", perm: "catalog:read" },
    { to: "/admin/stock", label: "Stock", perm: "stock:read", soon: "Phase 5" },
  ]},
  { group: "Boutique", items: [
    { to: "/admin/livraison", label: "Frais de livraison", perm: "delivery:write", soon: "Phase 5" },
    { to: "/admin/pages", label: "Pages", perm: "pages:write", soon: "Phase 5" },
    { to: "/admin/reglages", label: "Informations", perm: "settings:write", soon: "Phase 5" },
    { to: "/admin/utilisateurs", label: "Utilisateurs", perm: "users:read" },
  ]},
];

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Below lg the navigation collapses behind a menu button (desktop-first admin, D-017).
  const [menu, setMenu] = useState<{ open: boolean; at: string }>({ open: false, at: pathname });
  const menuOpen = menu.open && menu.at === pathname;
  const logout = async () => {
    await auth.logout().catch(() => undefined);
    navigate("/admin/connexion");
  };
  return (
    <ToastProvider>
      <div className="admin grid min-h-svh lg:grid-cols-[236px_1fr]">
        <a href="#admin-main" className="bg-encre text-blanc sr-only z-50 px-3 py-2 focus:not-sr-only focus:fixed focus:inset-s-2 focus:top-2">
          Aller au contenu
        </a>
        <aside className="bg-noir text-ivoire flex flex-col lg:sticky lg:top-0 lg:h-svh">
          <div className="flex items-center justify-between px-5 py-4 lg:py-5">
            <img src="/brand/logo-horizontal-dark.svg" alt="Amir Parfume" width={110} height={40} className="h-10 w-auto" />
            <button
              type="button"
              className="border-ligne text-ivoire rounded-xs border px-3 py-1.5 text-sm lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="admin-nav"
              onClick={() => setMenu({ open: !menuOpen, at: pathname })}
            >
              {menuOpen ? "Fermer" : "Menu"}
            </button>
          </div>
          <nav id="admin-nav" aria-label="Administration" className={cx("flex-1 overflow-y-auto px-3 pb-4 lg:block", menuOpen ? "block" : "hidden")}>
            {NAV.map((g) => {
              const items = g.items.filter((i) => user.permissions.includes(i.perm));
              if (!items.length) return null;
              return (
                <div key={g.group} className="mt-4">
                  <p className="text-fumee px-2 pb-1.5 text-micro font-semibold">{g.group}</p>
                  <ul className="grid gap-0.5">
                    {items.map((i) =>
                      i.soon ? (
                        <li key={i.to}>
                          <span className="text-fumee/70 flex items-center justify-between rounded-xs px-2 py-1.5 text-sm" title={`Disponible en ${i.soon}`}>
                            {i.label}
                            <span className="text-micro">{i.soon}</span>
                          </span>
                        </li>
                      ) : (
                        <li key={i.to}>
                          <NavLink
                            to={i.to}
                            end={i.end}
                            className={({ isActive }) =>
                              cx(
                                "block rounded-xs px-2 py-1.5 text-sm no-underline transition-colors",
                                isActive ? "bg-graphite text-ivoire font-semibold" : "text-fumee hover:text-ivoire hover:bg-charbon",
                              )
                            }
                          >
                            {i.label}
                          </NavLink>
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              );
            })}
          </nav>
          <div className={cx("border-ligne border-t px-5 py-4 text-sm lg:block", menuOpen ? "block" : "hidden")}>
            <NavLink to="/admin/compte" className="text-ivoire block font-semibold no-underline hover:underline">
              {user.name}
            </NavLink>
            <p className="text-fumee text-xs">{user.username} · {ROLES[user.role]}</p>
            <button type="button" onClick={logout} className="text-fumee hover:text-ivoire mt-2 text-xs underline">
              Se déconnecter
            </button>
          </div>
        </aside>
        <main id="admin-main" className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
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
      <a href="/admin" className="text-or-fonce mt-6 inline-block font-semibold">
        Retour à l’administration
      </a>
    </div>
  );
}
