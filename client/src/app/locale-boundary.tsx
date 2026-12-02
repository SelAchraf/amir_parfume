import { useMemo } from "react";
import { I18nextProvider } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { createI18n, localeFromPath } from "~/lib/i18n";

/** Provides the i18n instance for the locale encoded in the URL. */
export default function LocaleBoundary() {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const i18n = useMemo(() => createI18n(locale), [locale]);
  return (
    <I18nextProvider i18n={i18n}>
      <Outlet />
    </I18nextProvider>
  );
}
