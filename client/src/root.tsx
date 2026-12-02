import {
  isRouteErrorResponse,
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
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0b0b0c" />
        <Meta />
        <Links />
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

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const ar = localeFromPath(useLocation().pathname) === "ar";
  const status = isRouteErrorResponse(error) ? error.status : 500;
  return (
    <main className="mx-auto max-w-2xl px-4 py-24">
      <p className="num text-fumee text-sm">{status}</p>
      <h1 className="mt-2 text-h2 opsz-40">{ar ? "حدث خطأ" : "Une erreur est survenue"}</h1>
      <p className="text-fumee mt-4">
        {ar ? "أعد المحاولة بعد قليل." : "Réessayez dans un instant."}
      </p>
      {import.meta.env.DEV && error instanceof Error && (
        <pre className="bg-charbon mt-8 overflow-x-auto p-4 text-xs">{error.stack}</pre>
      )}
    </main>
  );
}
