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

/** Last resort (the shop shell itself failed, or the admin): no dictionary is loaded here, hence the two literals. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const ar = localeFromPath(useLocation().pathname) === "ar";
  return (
    <main className="mx-auto max-w-2xl px-4 py-24">
      <h1 className="text-h2 opsz-40">{ar ? "حدث خطأ" : "Une erreur est survenue"}</h1>
      <p className="text-brume mt-4">
        {ar ? "أعد المحاولة بعد قليل." : "Réessayez dans un instant."}
      </p>
      {import.meta.env.DEV && error instanceof Error && (
        <pre className="bg-nacre mt-8 overflow-x-auto p-4 text-xs">{error.stack}</pre>
      )}
    </main>
  );
}
