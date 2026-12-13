import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, data, Outlet, RouterProvider, useRouteError } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import PageBoundary, { ErrorBoundary } from "./page-boundary";

// D-094: a shop page that fails says why, in the page's language, with a way forward, the contact when trying
// again may not be enough, and the request's reference.
const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };

async function renderFailure(lang: "fr" | "ar", fail: () => never) {
  const prefix = lang === "ar" ? "/ar" : "";
  const settings = { store: { name: "Amir Parfume", phone: "+213540567653", whatsapp: "+213540567653" } };
  const router = createMemoryRouter(
    [{
      id: `locale-${lang}`,
      path: prefix || "/",
      loader: () => ({ settings, nav: { categories: [], brands: [], attributes: [] } }),
      Component: () => <I18nextProvider i18n={i18n[lang]}><Outlet /></I18nextProvider>,
      HydrateFallback: () => null,
      children: [{
        Component: PageBoundary,
        ErrorBoundary: () => <ErrorBoundary error={useRouteError()} />,
        children: [{ path: `${prefix}/parfums`, loader: fail, Component: () => null }],
      }],
    }],
    { initialEntries: [`${prefix}/parfums`] },
  );
  render(<RouterProvider router={router} />);
  return screen.findByRole("heading", { level: 1 });
}

afterEach(cleanup);

describe("shop error pages", () => {
  it.each([["fr", fr], ["ar", ar]] as const)("%s: the api down gives « unavailable », a retry, the contact and the reference", async (lang, dict) => {
    const h1 = await renderFailure(lang, () => { throw data({ kind: "unavailable", requestId: "abcdef12-3456" }, { status: 503 }); });
    expect(h1.textContent).toBe(dict.error.unavailableTitle);
    expect(screen.getByRole("button", { name: dict.error.retry })).toBeTruthy();
    expect(screen.getByRole("link", { name: dict.track.whatsapp }).getAttribute("href")).toContain("wa.me/213540567653");
    expect(screen.getByText(dict.error.ref.replace("{{id}}", "abcdef12"))).toBeTruthy();
  });

  it("a rate limit says « busy », not « error »", async () => {
    const h1 = await renderFailure("fr", () => { throw data({ kind: "busy" }, { status: 429 }); });
    expect(h1.textContent).toBe(fr.error.busyTitle);
  });

  it("a missing page offers the catalogue, not a retry or the contact", async () => {
    const h1 = await renderFailure("ar", () => { throw data(null, { status: 404 }); });
    expect(h1.textContent).toBe(ar.notFound.title);
    expect(screen.queryByRole("button", { name: ar.error.retry })).toBeNull();
    expect(screen.queryByRole("link", { name: ar.track.whatsapp })).toBeNull();
  });
});
