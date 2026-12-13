import { useEffect, useMemo, useRef } from "react";
import { I18nextProvider } from "react-i18next";
import { Outlet, useLocation, useRouteLoaderData, type ShouldRevalidateFunctionArgs } from "react-router";
import { createI18n, localeFromPath, type Dictionary } from "~/lib/i18n";
import { store } from "~/services/store";
import { CartProvider } from "~/features/cart/cart";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import { CartDrawer } from "~/features/cart/cart-drawer";
import { AnnouncementBar, Header } from "~/components/store/header";
import { Footer } from "~/components/store/footer";
import type { Nav, Settings } from "~/types/store";
import { replay } from "~/components/motion/replay";
import { ErrorBoundary as PageError } from "./page-boundary";
import { passErrorHeaders } from "./failure";

export const headers = passErrorHeaders;

/** Shop chrome data (settings + navigation), loaded on the server with the page. */
export async function loader() {
  const [settings, nav] = await Promise.all([store.settings(), store.nav()]);
  return { settings, nav };
}

/** Header/footer data rarely changes: only reload when switching language. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate, formMethod }: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== "GET") return defaultShouldRevalidate;
  return localeFromPath(currentUrl.pathname) !== localeFromPath(nextUrl.pathname);
}

export type ShellData = { settings: Settings; nav: Nav };
export const useShell = () => {
  const fr = useRouteLoaderData("locale-fr") as ShellData | undefined;
  const ar = useRouteLoaderData("locale-ar") as ShellData | undefined;
  return (fr ?? ar) as ShellData;
};

/**
 * Provides the i18n instance for the locale encoded in the URL, plus the shop chrome.
 * Rendered by locale-fr.tsx / locale-ar.tsx, each of which imports only its own dictionary (D-046).
 */
export function LocaleShell({ loaderData, dict }: { loaderData: ShellData; dict: Dictionary }) {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const i18n = useMemo(() => createI18n(locale, dict), [locale, dict]);
  // Client-side navigations only: the server-rendered first page is never animated in (D-047).
  // Keyed on the path, so filters and sorting (query string) don't replay it.
  const mainRef = useRef<HTMLElement>(null);
  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    replay(mainRef.current, "page-in");
  }, [pathname]);
  return (
    <I18nextProvider i18n={i18n}>
      <WishlistProvider>
        <CartProvider>
          <a href="#contenu" className="bg-accent text-on-accent sr-only z-50 px-3 py-2 focus:not-sr-only focus:fixed focus:inset-s-2 focus:top-2">
            {i18n.t("nav.skip")}
          </a>
          <AnnouncementBar settings={loaderData.settings} />
          <Header categories={loaderData.nav.categories} />
          {/* Its own ground: the pictures' multiply blend needs one while the page-enter transform isolates <main>. */}
          <main id="contenu" ref={mainRef} className="bg-creme">
            <Outlet />
          </main>
          <Footer settings={loaderData.settings} />
          <CartDrawer />
        </CartProvider>
      </WishlistProvider>
    </I18nextProvider>
  );
}

/**
 * The shop's header data could not be loaded (api down, rate limit): the page error in the page's language, from
 * the dictionary this chunk already carries, rather than the root's last-resort page (D-094).
 */
export function LocaleError({ error, dict }: { error: unknown; dict: Dictionary }) {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const i18n = useMemo(() => createI18n(locale, dict), [locale, dict]);
  return (
    <I18nextProvider i18n={i18n}>
      <main id="contenu" className="bg-creme">
        <PageError error={error} />
      </main>
    </I18nextProvider>
  );
}
