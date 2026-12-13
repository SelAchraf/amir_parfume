import dict from "~/lib/i18n/locales/fr.json";
import * as boundary from "./locale-boundary";
import type { ShellData } from "./locale-boundary";

/** The French tree's boundary: its chunk carries only the FR dictionary (D-046). */
export const loader = boundary.loader;
export const shouldRevalidate = boundary.shouldRevalidate;
export const headers = boundary.headers;
export const handle = { dict };

export default function LocaleFr({ loaderData }: { loaderData: ShellData }) {
  return <boundary.LocaleShell loaderData={loaderData} dict={dict} />;
}

export function ErrorBoundary({ error }: { error: unknown }) {
  return <boundary.LocaleError error={error} dict={dict} />;
}
