/**
 * The one address of a page (SEO audit G1, G2, D-099): lowercase, no trailing slash (except « / »).
 * « /Parfum/Lattafa-Khamrah » and « /parfums/ » answer 301 to it, in one hop with the query kept. Percent
 * escapes keep their case, and a file (a dot in the last segment) or `.data` request is left alone.
 * Returns null when the path is already canonical.
 */
export function canonicalPath(pathname: string): string | null {
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (last.includes(".") || pathname.startsWith("/admin") || pathname.startsWith("/api")) return null;
  const lower = pathname.replace(/%[0-9A-Fa-f]{2}|[^%]+/g, (m) => (m.startsWith("%") ? m : m.toLowerCase()));
  const trimmed = lower.length > 1 ? lower.replace(/\/+$/, "") || "/" : lower;
  return trimmed === pathname ? null : trimmed;
}
