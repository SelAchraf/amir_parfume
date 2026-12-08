import { isRouteErrorResponse, Link, Outlet, type MetaArgs } from "react-router";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";

/** Sits between the shop shell and its pages, so a page that fails keeps the header, the menu and the footer (D-076). */
export default function PageBoundary() {
  return <Outlet />;
}

const keyOf = (error: unknown) => {
  const status = isRouteErrorResponse(error) ? error.status : 500;
  return status === 410 ? "gone" : status === 404 ? "notFound" : "error";
};

/** Only used when a page fails: otherwise the page's own meta replaces it. */
export function meta({ error, location, matches }: MetaArgs) {
  if (!error) return [];
  return [{ title: pageTitle(translator(matches)(`${keyOf(error)}.title`), localeFromPath(location.pathname)) }, { name: "robots", content: "noindex" }];
}

/** Text and one button only: this file travels with every page, and a lazy view would cost more than it saves (D-077). */
export function ErrorBoundary({ error }: { error: unknown }) {
  const { t, path } = useLocale();
  const key = keyOf(error);
  const button = "btn-primary mt-6 h-12 px-6";
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="page-title">{t(`${key}.title`)}</h1>
      <p className="text-brume mt-4 max-w-[52ch]">{t(`${key}.body`)}</p>
      {key === "error" ? (
        <button type="button" onClick={() => window.location.reload()} className={button}>{t("error.retry")}</button>
      ) : (
        <Link to={path("/parfums")} className={button}>{t("cart.emptyCta")}</Link>
      )}
    </div>
  );
}
