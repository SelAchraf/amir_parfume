import { useEffect, useRef, useState } from "react";
import { Form, Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import type { Category, Settings } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { alternatePath } from "~/lib/paths";
import { SEARCH_MAX, useIsLeaving, useLatestParams, useLiveSearch } from "~/lib/use-live-search";
import { useCart } from "~/features/cart/cart";
import { useWishlist } from "~/features/wishlist/wishlist";
import { Icon } from "./icons";
import { MobileNavGroup, NavMenus, isGroup, type NavEntry } from "./nav-menus";

export function AnnouncementBar({ settings }: { settings: Settings }) {
  const { locale } = useLocale();
  const a = settings.announcement;
  if (!a?.enabled) return null;
  return (
    <div className="border-ligne text-brume border-b text-center text-small">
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
  const searchToggle = useRef<HTMLButtonElement>(null);
  const searchPath = path("/recherche");
  const other = locale === "ar" ? "fr" : "ar";

  // A new page closes both panels, except the results page reached by typing: the shopper is still in the field.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMenu(false);
    setSearch((open) => open && pathname === searchPath);
  }, [pathname, searchPath]);

  const decants = { to: "/decants", label: t("nav.decants") };
  const brands = { to: "/marques", label: t("nav.brands") };
  const track = { to: "/suivi", label: t("nav.track") };
  // « Décants » right after « Parfums » (D-086).
  const entries: NavEntry[] = [
    {
      id: "perfumes",
      label: t("nav.perfumes"),
      items: [
        { to: "/parfums", label: t("nav.all") },
        { to: "/parfums/homme", label: t("nav.homme") },
        { to: "/parfums/femme", label: t("nav.femme") },
        { to: "/parfums/mixte", label: t("nav.mixte") },
      ],
    },
    decants,
    { id: "categories", label: t("nav.categories"), items: categories.filter((c) => c.count > 0).map((c) => ({ to: `/rayon/${c.slug}`, label: pick(c.nameFr, c.nameAr) })) },
    brands,
  ].filter((e) => !isGroup(e) || e.items.length > 0);

  return (
    <header className="bg-creme/85 border-ligne sticky top-0 z-30 border-b backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-330 items-center gap-1 px-4 sm:gap-3 sm:px-8 lg:gap-6">
        <button type="button" className="hover:bg-poudre -ms-2.5 grid size-11 shrink-0 place-items-center rounded-xs lg:hidden" aria-expanded={menu} aria-controls="site-menu" aria-label={t("nav.menu")} onClick={() => setMenu((m) => !m)}>
          <Icon name={menu ? "close" : "menu"} />
        </button>
        <Link to={path("/")} className="flex h-11 shrink-0 items-center" aria-label={t("nav.home")}>
          <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={126} height={46} className="h-10 w-auto sm:h-11" />
        </Link>
        <nav aria-label={t("nav.main")} className="hidden min-w-0 lg:block">
          <NavMenus entries={[...entries, track]} />
        </nav>
        <div className="ms-auto -me-2.5 flex items-center">
          {/* Named by the other language in that language, like the admin sidebar's button; icon alone under 360 px. */}
          <Link to={alternatePath(pathname, other)} lang={other} hrefLang={other === "ar" ? "ar-DZ" : "fr-DZ"} className="text-brume hover:text-prune hover:bg-poudre flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xs px-1.5 text-small no-underline transition-colors duration-160">
            <Icon name="translate" className="size-5 shrink-0" />
            <span className="max-[359px]:sr-only">{t("nav.switchLanguage")}</span>
          </Link>
          <button ref={searchToggle} type="button" className="hover:bg-poudre grid size-11 place-items-center rounded-xs" aria-label={t("nav.search")} aria-expanded={search} onClick={() => setSearch((s) => !s)}>
            <Icon name="search" />
          </button>
          <Link to={path("/favoris")} className="hover:bg-poudre relative hidden size-11 place-items-center rounded-xs sm:grid" aria-label={t("nav.wishlist")}>
            <Icon name="heart" />
            {wish.items.length > 0 && <span className="bg-prune absolute inset-e-2 top-2 size-1.5 rounded-full" aria-hidden />}
          </Link>
          <button type="button" className="hover:bg-poudre relative grid size-11 place-items-center rounded-xs" aria-label={t("nav.cartCount", { count: cart.count })} onClick={cart.openDrawer} data-cart-target>
            <Icon name="bag" />
            {cart.count > 0 && <span className="bg-accent text-on-accent num absolute inset-e-0.5 top-1 min-w-4 rounded-full px-1 text-center text-micro leading-4 font-bold">{cart.count}</span>}
          </button>
        </div>
      </div>

      {search && (
        <HeaderSearch
          searchPath={searchPath}
          onSubmitted={() => {
            setSearch(false);
            searchToggle.current?.focus();
          }}
        />
      )}

      {menu && (
        <nav id="site-menu" aria-label={t("nav.main")} className="border-ligne bg-creme max-h-[calc(100svh-4rem)] overflow-y-auto border-t lg:hidden">
          <ul className="px-4 py-3">
            {[...entries, { to: "/favoris", label: t("nav.wishlist") }, track].map((e) =>
              isGroup(e) ? (
                <MobileNavGroup key={e.id} group={e} defaultOpen={e.id === "perfumes"} />
              ) : (
                <li key={e.to} className="border-ligne border-b last:border-0">
                  <NavLink to={path(e.to)} end className={({ isActive }) => `opsz-24 font-display block py-3.5 text-xl no-underline ${isActive ? "text-accent" : ""}`}>{e.label}</NavLink>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}

/** Searches while typing: opens the results page, then refines it in place (one history entry). Enter also closes the panel. */
function HeaderSearch({ searchPath, onSubmitted }: { searchPath: string; onSubmitted: () => void }) {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onResults = pathname === searchPath;
  const [current] = useSearchParams();
  const latest = useLatestParams();
  const q = onResults ? (current.get("q") ?? "").trim() : "";
  const leaving = useIsLeaving(searchPath);
  const { input, onChange, onSubmit } = useLiveSearch({
    q,
    min: 2,
    onSearch: (next, submitted) => {
      if ((!next && !onResults) || (leaving && !submitted)) return;
      const params = new URLSearchParams(onResults ? latest : undefined);
      if (next) params.set("q", next);
      else params.delete("q");
      params.delete("page");
      void navigate({ pathname: searchPath, search: params.toString() }, { replace: onResults });
      if (submitted) onSubmitted();
    },
  });
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [input]);
  return (
    <div className="border-ligne border-t">
      <Form method="get" action={searchPath} role="search" onSubmit={onSubmit} className="mx-auto flex max-w-330 gap-2 px-4 py-3 sm:px-8">
        <input ref={input} type="search" name="q" required minLength={2} maxLength={SEARCH_MAX} defaultValue={q} onChange={onChange} autoComplete="off" placeholder={t("search.placeholder")} aria-label={t("nav.search")} className="field h-11 min-w-0 flex-1 px-3 outline-none" />
        <button type="submit" className="btn-primary h-11 px-5">{t("search.submit")}</button>
      </Form>
    </div>
  );
}
