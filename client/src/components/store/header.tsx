import { useEffect, useRef, useState } from "react";
import { Form, Link, NavLink, useLocation } from "react-router";
import type { Category, Settings } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { alternatePath } from "~/lib/paths";
import { useCart } from "~/features/cart/cart";
import { useWishlist } from "~/features/wishlist/wishlist";
import { Icon } from "./icons";

export function AnnouncementBar({ settings }: { settings: Settings }) {
  const { locale } = useLocale();
  const a = settings.announcement;
  if (!a?.enabled) return null;
  return (
    <div className="border-ligne text-fumee border-b text-center text-[0.8125rem]">
      <p className="mx-auto max-w-330 px-4 py-2.5">{locale === "ar" ? a.ar : a.fr}</p>
    </div>
  );
}

export function Header({ categories }: { categories: Category[] }) {
  const { t, locale, path, pick } = useLocale();
  const { pathname } = useLocation();
  const cart = useCart();
  const wish = useWishlist();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const other = locale === "ar" ? "fr" : "ar";

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMenu(false); setSearch(false); }, [pathname]);
  useEffect(() => { if (search) searchRef.current?.focus(); }, [search]);

  const links = [
    { to: "/parfums/homme", label: t("nav.homme") },
    { to: "/parfums/femme", label: t("nav.femme") },
    { to: "/parfums/mixte", label: t("nav.mixte") },
    ...categories.filter((c) => c.count > 0).map((c) => ({ to: `/rayon/${c.slug}`, label: pick(c.nameFr, c.nameAr) })),
    { to: "/marques", label: t("nav.brands") },
  ];

  return (
    <header className="bg-noir/90 border-ligne sticky top-0 z-30 border-b backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-330 items-center gap-3 px-4 sm:px-8 lg:gap-6">
        <button type="button" className="hover:bg-charbon grid size-10 place-items-center rounded-xs lg:hidden" aria-expanded={menu} aria-controls="site-menu" aria-label={t("nav.menu")} onClick={() => setMenu((m) => !m)}>
          <Icon name={menu ? "close" : "menu"} />
        </button>
        <Link to={path("/")} className="shrink-0" aria-label={t("nav.home")}>
          <img src="/brand/logo-horizontal-dark.svg" alt="Amir Parfume" width={126} height={46} className="h-10 w-auto sm:h-11" />
        </Link>
        <nav aria-label={t("nav.main")} className="hidden min-w-0 lg:block">
          <ul className="flex gap-5 text-sm">
            {links.map((l) => (
              <li key={l.to}>
                <NavLink to={path(l.to)} prefetch="intent" className={({ isActive }) => `py-1.5 whitespace-nowrap no-underline transition-colors ${isActive ? "text-ivoire" : "text-fumee hover:text-ivoire"}`}>
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <Link to={alternatePath(pathname, other)} lang={other} hrefLang={other === "ar" ? "ar-DZ" : "fr-DZ"} aria-label={t("nav.switchLanguageLabel")} className="border-ligne text-fumee hover:text-ivoire hover:border-fumee-fonce me-1 rounded-xs border px-2.5 py-1.5 text-[0.8125rem] no-underline">
            {t("nav.switchLanguage")}
          </Link>
          <button type="button" className="hover:bg-charbon grid size-10 place-items-center rounded-xs" aria-label={t("nav.search")} aria-expanded={search} onClick={() => setSearch((s) => !s)}>
            <Icon name="search" />
          </button>
          <Link to={path("/favoris")} className="hover:bg-charbon relative hidden size-10 place-items-center rounded-xs sm:grid" aria-label={t("nav.wishlist")}>
            <Icon name="heart" />
            {wish.items.length > 0 && <span className="bg-ivoire absolute inset-e-2 top-2 size-1.5 rounded-full" aria-hidden />}
          </Link>
          <button type="button" className="hover:bg-charbon relative grid size-10 place-items-center rounded-xs" aria-label={t("nav.cartCount", { count: cart.count })} onClick={cart.openDrawer} data-cart-target>
            <Icon name="bag" />
            {cart.count > 0 && <span className="bg-accent text-noir num absolute inset-e-0.5 top-1 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold">{cart.count}</span>}
          </button>
        </div>
      </div>

      {search && (
        <div className="border-ligne border-t">
          <Form method="get" action={path("/recherche")} role="search" className="mx-auto flex max-w-330 gap-2 px-4 py-3 sm:px-8">
            <input ref={searchRef} type="search" name="q" required minLength={2} placeholder={t("search.placeholder")} aria-label={t("nav.search")} className="border-ligne bg-charbon text-ivoire placeholder:text-fumee focus:border-fumee h-11 flex-1 rounded-xs border px-3 outline-none" />
            <button type="submit" className="bg-accent text-noir hover:bg-accent-vif h-11 rounded-xs px-5 text-sm font-semibold">{t("search.submit")}</button>
          </Form>
        </div>
      )}

      {menu && (
        <nav id="site-menu" aria-label={t("nav.main")} className="border-ligne bg-noir max-h-[calc(100svh-4rem)] overflow-y-auto border-t lg:hidden">
          <ul className="px-4 py-3">
            {[{ to: "/parfums", label: t("nav.all") }, ...links, { to: "/favoris", label: t("nav.wishlist") }, { to: "/suivi", label: t("nav.track") }].map((l) => (
              <li key={l.to} className="border-ligne border-b last:border-0">
                <Link to={path(l.to)} className="opsz-24 font-display block py-3.5 text-xl no-underline">{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
