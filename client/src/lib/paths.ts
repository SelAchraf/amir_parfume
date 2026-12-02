import type { Locale } from "./i18n";

/** Prefix a French path for the given locale: ("/parfums", "ar") → "/ar/parfums". */
export function localizePath(path: string, locale: Locale): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (locale === "fr") return clean;
  return clean === "/" ? "/ar" : `/ar${clean}`;
}

/** Strip the locale prefix: "/ar/parfums" → "/parfums". */
export function unlocalizePath(pathname: string): string {
  if (pathname === "/ar") return "/";
  return pathname.startsWith("/ar/") ? pathname.slice(3) : pathname;
}

/** The same page in the other language (for the language switch and hreflang). */
export function alternatePath(pathname: string, target: Locale): string {
  return localizePath(unlocalizePath(pathname), target);
}
