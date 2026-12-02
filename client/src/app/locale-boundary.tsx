import { useMemo } from "react";
import { I18nextProvider } from "react-i18next";
import { Outlet, useLocation, useRouteLoaderData, type ShouldRevalidateFunctionArgs } from "react-router";
import { createI18n, localeFromPath } from "~/lib/i18n";
import { store } from "~/services/store";
import { CartProvider } from "~/features/cart/cart";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import { CartDrawer } from "~/features/cart/cart-drawer";
import { AnnouncementBar, Header } from "~/components/store/header";
import { Footer } from "~/components/store/footer";
import type { Nav, Settings } from "~/types/store";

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

/** Provides the i18n instance for the locale encoded in the URL, plus the shop chrome. */
export default function LocaleBoundary({ loaderData }: { loaderData: ShellData }) {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const i18n = useMemo(() => createI18n(locale), [locale]);
  return (
    <I18nextProvider i18n={i18n}>
      <WishlistProvider>
        <CartProvider>
          <a href="#contenu" className="bg-accent text-noir sr-only z-50 px-3 py-2 focus:not-sr-only focus:fixed focus:inset-s-2 focus:top-2">
            {i18n.t("nav.skip")}
          </a>
          <AnnouncementBar settings={loaderData.settings} />
          <Header categories={loaderData.nav.categories} />
          <main id="contenu">
            <Outlet />
          </main>
          <Footer settings={loaderData.settings} />
          <CartDrawer />
        </CartProvider>
      </WishlistProvider>
    </I18nextProvider>
  );
}
