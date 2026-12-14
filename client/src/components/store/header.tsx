import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import type { Category, Settings } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { alternatePath } from "~/lib/paths";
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
  const { pathname, search } = useLocation();
  const cart = useCart();
  const wish = useWishlist();
  const [menu, setMenu] = useState(false);
  const other = locale === "ar" ? "fr" : "ar";

  // A new page closes the phone menu.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMenu(false);
  }, [pathname]);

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
    <header data-site-header className="bg-creme/85 border-ligne sticky top-0 z-30 border-b backdrop-blur-md backdrop-saturate-150 short:static">
      {/* Chrome in px, text in rem: with Android "large font" or 200 % text only the words grow, and the label folds away when the row gets tight (a container query in rem). */}
      <div className="@container mx-auto flex h-16 max-w-330 items-center gap-1 px-4 sm:gap-3 sm:px-8 lg:gap-6">
        <button type="button" className="icon-btn -ms-2.5 grid lg:hidden" aria-expanded={menu} aria-controls="site-menu" aria-label={t("nav.menu")} onClick={() => setMenu((m) => !m)}>
          <Icon name={menu ? "close" : "menu"} />
        </button>
        <Link to={path("/")} className="flex h-[44px] min-w-0 shrink items-center" aria-label={t("nav.home")}>
          <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={126} height={46} className="h-[40px] w-auto max-w-full object-contain sm:h-[44px]" />
        </Link>
        <nav aria-label={t("nav.main")} className="hidden min-w-0 lg:block">
          <NavMenus entries={[...entries, track]} />
        </nav>
        <div className="ms-auto -me-2.5 flex items-center">
          {/* Named by the other language in that language, like the admin sidebar's button; icon alone under 360 px. */}
          <Link to={alternatePath(pathname, other) + search} lang={other} hrefLang={other === "ar" ? "ar-DZ" : "fr-DZ"} className="text-brume hover:text-prune hover:bg-poudre flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xs px-1.5 text-small no-underline transition-colors duration-160">
            <Icon name="translate" className="size-5 shrink-0" />
            <span className="@max-[20.4rem]:sr-only">{t("nav.switchLanguage")}</span>
          </Link>
          <Link to={path("/favoris")} className="icon-btn relative hidden sm:grid" aria-label={t("nav.wishlist")}>
            <Icon name="heart" />
            {wish.items.length > 0 && <span className="bg-prune absolute inset-e-2 top-2 size-1.5 rounded-full" aria-hidden />}
          </Link>
          <button type="button" className="icon-btn relative grid" aria-label={t("nav.cartCount", { count: cart.count })} onClick={cart.openDrawer} data-cart-target>
            <Icon name="bag" />
            {cart.count > 0 && <span className="bg-accent text-on-accent num absolute inset-e-0.5 top-1 min-w-4 rounded-full px-1 text-center text-micro leading-4 font-bold">{cart.count}</span>}
          </button>
        </div>
      </div>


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
