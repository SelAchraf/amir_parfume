import { Link, Outlet, type MetaArgs } from "react-router";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { SHOP_PHONE, SHOP_WHATSAPP } from "~/lib/shop-contact";
import { failureOf, passErrorHeaders, retryable, type FailureKind } from "./failure";

/** Sits between the shop shell and its pages, so a page that fails keeps the header, the menu and the footer (D-076). */
export default function PageBoundary() {
  return <Outlet />;
}

export const headers = passErrorHeaders;

/** Dictionary keys per kind: the page's title and its one line (D-094). */
const KEYS: Record<FailureKind, [string, string]> = {
  notFound: ["notFound.title", "notFound.body"],
  gone: ["gone.title", "gone.body"],
  busy: ["error.busyTitle", "error.busyBody"],
  unavailable: ["error.unavailableTitle", "error.unavailableBody"],
  offline: ["error.offlineTitle", "error.offlineBody"],
  error: ["error.title", "error.body"],
};

/** Only used when a page fails: otherwise the page's own meta replaces it. */
export function meta({ error, location, matches }: MetaArgs) {
  if (!error) return [];
  return [{ title: pageTitle(translator(matches)(KEYS[failureOf(error).kind][0]), localeFromPath(location.pathname)) }, { name: "robots", content: "noindex" }];
}

/**
 * Text, a way forward and the shop's contact (error-handling audit E6, E17). This file travels with every page,
 * so it stays plain: no picture, no lazy view (D-077).
 */
export function ErrorBoundary({ error }: { error: unknown }) {
  const { t, path } = useLocale();
  const { kind, requestId } = failureOf(error);
  const [title, body] = KEYS[kind];
  const button = "btn-primary h-12 px-6";
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="page-title">{t(title)}</h1>
      <p className="text-brume mt-4 max-w-[52ch]">{t(body)}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {retryable(kind) ? (
          <button type="button" onClick={() => window.location.reload()} className={button}>{t("error.retry")}</button>
        ) : (
          <Link to={path("/parfums")} className={button}>{t("cart.emptyCta")}</Link>
        )}
      </div>
      {retryable(kind) && (
        // Built-in number, not the settings: this page also shows when the settings could not be loaded. Not
        // <ShopContact> and no icons: they would add their chunks to every page (JS budget).
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={`tel:${SHOP_PHONE}`} className="btn-ghost h-11 gap-2 px-4">
            <span className="sr-only">{t("track.call")} </span><bdi dir="ltr" className="num">{formatAlgerianMobile(SHOP_PHONE)}</bdi>
          </a>
          <a href={whatsappLink(SHOP_WHATSAPP)} target="_blank" rel="noopener" className="btn-ghost h-11 gap-2 px-4">
            {t("track.whatsapp")}
          </a>
        </div>
      )}
      {requestId && <p className="text-brume mt-8 text-xs">{t("error.ref", { id: requestId.slice(0, 8) })}</p>}
    </div>
  );
}
