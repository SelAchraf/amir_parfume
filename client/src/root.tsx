import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from "react-router";
import type { Route } from "./+types/root";
import { dirOf, localeFromPath } from "~/lib/i18n";
import { useNonce } from "~/lib/security-headers";
import { requestMiddleware } from "~/lib/visitor.server";
import { failureOf, reloadOnce } from "~/app/failure";
import "./styles/app.css";

export const middleware: Route.MiddlewareFunction[] = [requestMiddleware];

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/favicon-32.png", sizes: "32x32", type: "image/png" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  {
    rel: "preload",
    href: "/fonts/bodoni-moda.woff2",
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
  {
    rel: "preload",
    href: "/fonts/manrope.woff2",
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const locale = localeFromPath(useLocation().pathname);
  const nonce = useNonce();
  return (
    <html lang={locale === "ar" ? "ar-DZ" : "fr-DZ"} dir={dirOf(locale)}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#f8f2ee" />
        <Meta />
        <Links />
        {/* Arabic faces, only on Arabic pages: text and headings no longer reflow when they arrive. */}
        {locale === "ar" &&
          ["tajawal-regular", "amiri-bold"].map((f) => (
            <link key={f} rel="preload" href={`/fonts/${f}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
          ))}
      </head>
      <body>
        {children}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

/** Last resort (the shop shell itself failed: the api down, slow or busy; or the admin). No dictionary is loaded here, hence the literals. */
/**
 * Last resort (D-094): the shop's own failures (api down, rate limit, offline) are shown by the locale and page
 * boundaries in the page's language and dictionary. This one only sees a crash of the shell itself, or the print
 * views, so it stays short: its words ship with every page (JS budget).
 */
const TEXT = {
  fr: ["Une erreur est survenue", "Réessayez dans un instant. Votre panier reste sur cet appareil.", "Réessayer", "Accueil", "Référence"],
  ar: ["حدث خطأ", "أعد المحاولة بعد قليل. سلتك محفوظة على هذا الجهاز.", "أعد المحاولة", "الرئيسية", "المرجع"],
} as const;

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const [title, body, retry, home, ref] = TEXT[locale];
  const admin = pathname.startsWith("/admin");
  const { requestId } = failureOf(error);
  return (
    <main className="mx-auto max-w-2xl px-4 py-24">
      <h1 className="text-h2 opsz-40">{title}</h1>
      <p className="text-brume mt-4">{body}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={() => window.location.reload()} className="btn-primary h-12 px-6">{retry}</button>
        <a href={admin ? "/admin" : locale === "ar" ? "/ar" : "/"} className="btn-ghost h-12 px-5">{admin ? "Administration" : home}</a>
      </div>
      {requestId && <p className="text-brume mt-8 text-xs">{ref} <bdi dir="ltr" className="num">{requestId.slice(0, 8)}</bdi></p>}
      {import.meta.env.DEV && error instanceof Error && (
        <pre className="bg-nacre mt-8 overflow-x-auto p-4 text-xs">{error.stack}</pre>
      )}
    </main>
  );
}

// A chunk missing after a deploy (an open tab, a lazy part): reload once for the new build (audit E11).
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadOnce()) event.preventDefault();
  });
}
