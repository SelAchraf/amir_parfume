import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, Outlet, RouterProvider, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { TYPING_DELAY } from "~/lib/use-debounced-callback";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import { store } from "~/services/store";
import type { Brand, Card, Listing } from "~/types/store";
import ListingPage, { loader } from "./listing";

// Search within every listing (D-087): the field sets or clears `q` on the page's own URL.
const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };
const dior = { slug: "dior", name: "Dior", country: null, descriptionFr: null, descriptionAr: null, logoUrl: null, count: 3, seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null } satisfies Brand;
const card: Card = {
  id: "sauvage", slug: "dior-sauvage", nameFr: "Sauvage", nameAr: null, gender: "HOMME", brand: { slug: "dior", name: "Dior" },
  category: { slug: "grands", nameFr: "Grands parfums", nameAr: "عطور عالمية" }, inspiredByName: null, isNew: false, isBestSeller: false,
  images: [], concentration: "EDT", size: 100, sizeUnit: "ML", priceDa: 9000, compareAtDa: null, discountPercent: null, hasPromo: false,
  multipleSizes: false, inStock: true, defaultVariantId: "sauvage-100",
};
const listingOf = (items: Card[]): Listing => ({
  items, total: items.length, page: 1, pages: 1, pageSize: 24,
  facets: { gender: {}, brand: {}, concentration: {}, size: {}, attrs: {}, price: { min: 0, max: 0 }, inStock: 0, promo: 0, decant: 0 },
});

let products: MockInstance<typeof store.products>;
function renderListing(url: string) {
  const lang = url.startsWith("/ar") ? "ar" : "fr";
  const page = {
    loader: ({ request, params }: LoaderFunctionArgs) => loader({ url: new URL(request.url), params } as unknown as Parameters<typeof loader>[0]),
    Component: () => <ListingPage {...({ loaderData: useLoaderData() } as unknown as Parameters<typeof ListingPage>[0])} />,
  };
  const prefix = lang === "ar" ? "/ar" : "";
  const router = createMemoryRouter(
    [{
      id: `locale-${lang}`,
      path: prefix || "/",
      loader: () => ({ settings: {}, nav: { categories: [], brands: [], attributes: [] } }),
      Component: () => <I18nextProvider i18n={i18n[lang]}><WishlistProvider><Outlet /></WishlistProvider></I18nextProvider>,
      HydrateFallback: () => null,
      children: ["marques/:slug", "parfums/:gender", "parfums", "recherche"].map((path) => ({ path: `${prefix}/${path}`, ...page })),
    }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}
const wait = (ms = TYPING_DELAY) => act(() => vi.advanceTimersByTimeAsync(ms));
const field = () => screen.getByRole<HTMLInputElement>("searchbox");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const query = (router: ReturnType<typeof renderListing>) => Object.fromEntries(new URLSearchParams(router.state.location.search));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(store, "brand").mockResolvedValue(dior);
  products = vi.spyOn(store, "products").mockResolvedValue(listingOf([card]));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("listing search within a scope (D-087)", () => {
  it("searches within the brand: names the scope, pushes once, then refines in place, and the server gets brand and q", async () => {
    const router = renderListing("/marques/dior");
    await wait(0);
    const input = screen.getByRole<HTMLInputElement>("searchbox", { name: "Chercher dans Dior" });
    expect(input.placeholder).toBe("Chercher dans Dior");
    type("o");
    await wait();
    expect(router.state.location.search).toBe(""); // one letter is not searched
    type("ou");
    await wait();
    expect(router.state.location).toMatchObject({ pathname: "/marques/dior", search: "?q=ou" });
    expect(router.state.historyAction).toBe("PUSH");
    type("oud");
    await wait();
    expect(router.state.location.search).toBe("?q=oud");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(products).toHaveBeenLastCalledWith({ pageSize: 24, brand: "dior", q: "oud" });
    // The field never remounts and keeps the focus while results land.
    expect(field()).toBe(input);
    // The title stays the brand; the live region says what was searched.
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Dior");
    expect(screen.getByRole("status").textContent).toContain("Résultats pour « oud »");
  });

  it("keeps the filters and sort, and drops the page number, when the text changes", async () => {
    const router = renderListing("/parfums/homme?inStock=1&sort=price-asc&page=2");
    await wait(0);
    expect(field().placeholder).toBe("Chercher un parfum homme");
    type("vanille");
    fireEvent.submit(screen.getByRole("search"));
    await wait(0);
    expect(query(router)).toEqual({ inStock: "1", sort: "price-asc", q: "vanille" });
    expect(products).toHaveBeenLastCalledWith({ pageSize: 24, gender: "HOMME", inStock: "1", sort: "price-asc", q: "vanille" });
  });

  it("counts q as a filter: in the « Filtrer » badge, and « Tout effacer » clears it with the others but keeps the sort", async () => {
    const router = renderListing("/parfums?q=oud&inStock=1&sort=price-asc");
    await wait(0);
    expect(field().placeholder).toBe("Chercher un parfum");
    expect(field().value).toBe("oud");
    expect(screen.getByRole("button", { name: /Filtrer/ }).textContent).toContain("2");
    fireEvent.click(screen.getAllByRole("button", { name: fr.listing.clear })[0] as HTMLElement);
    await wait(0);
    expect(query(router)).toEqual({ sort: "price-asc" });
    expect(field().value).toBe("");
  });

  it("clears the text at once with the field's own button, replacing the history entry", async () => {
    const router = renderListing("/marques/dior?q=oud&page=3");
    await wait(0);
    fireEvent.click(screen.getByRole("button", { name: fr.search.clear }));
    await wait(0);
    expect(router.state.location.search).toBe("");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(document.activeElement).toBe(field());
  });

  it("offers the whole catalogue when nothing matches in the scope", async () => {
    products.mockResolvedValue(listingOf([]));
    renderListing("/marques/dior?q=bakhoor");
    await wait(0);
    expect(screen.getByText("Aucun résultat pour «\u00a0bakhoor\u00a0» dans Dior.", { normalizer: (s) => s })).toBeTruthy();
    expect(screen.getByRole("link", { name: fr.search.everywhere }).getAttribute("href")).toBe("/recherche?q=bakhoor");
    expect(screen.getAllByRole("button", { name: fr.listing.clear }).length).toBeGreaterThan(0);
    // Only the words are to blame: spelling help, not « retirez un filtre » (UX audit 2026-12).
    expect(screen.getByText(fr.listing.noMatchHint)).toBeTruthy();
    expect(screen.queryByText(fr.listing.emptyHint)).toBeNull();
  });

  it("still suggests removing a filter when the text is not alone", async () => {
    products.mockResolvedValue(listingOf([]));
    renderListing("/marques/dior?q=bakhoor&inStock=1");
    await wait(0);
    expect(screen.getByText(fr.listing.emptyHint)).toBeTruthy();
  });

  it("says when it searched a corrected spelling, on screen and in the live region (D-088)", async () => {
    products.mockResolvedValue({ ...listingOf([card]), corrected: "sauvage" });
    renderListing("/marques/dior?q=sauvge");
    await wait(0);
    expect(screen.getByText("Aucun résultat pour «\u00a0sauvge\u00a0». Voici «\u00a0sauvage\u00a0».", { normalizer: (s) => s })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Voici « sauvage »");
  });

  it("speaks Arabic under /ar: scope in the placeholder, the way out under /ar", async () => {
    products.mockResolvedValue(listingOf([]));
    renderListing("/ar/marques/dior?q=oud");
    await wait(0);
    expect(field().placeholder).toBe("ابحث في Dior");
    expect(screen.getByRole("button", { name: ar.search.clear })).toBeTruthy();
    expect(screen.getByRole("link", { name: ar.search.everywhere }).getAttribute("href")).toBe("/ar/recherche?q=oud");
  });
});

describe("the search page keeps its behaviour", () => {
  it("field above the title with its button; q is the page, so « Tout effacer » keeps it and the badge leaves it out", async () => {
    const router = renderListing("/recherche?q=oud&inStock=1");
    await wait(0);
    expect(screen.getAllByRole("searchbox")).toHaveLength(1);
    expect(screen.getByRole("button", { name: fr.search.submit })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Résultats pour «\u00a0oud\u00a0»"); // no-break spaces (D-073)
    expect(screen.getByRole("button", { name: /Filtrer/ }).textContent).toContain("1");
    fireEvent.click(screen.getAllByRole("button", { name: fr.listing.clear })[0] as HTMLElement);
    await wait(0);
    expect(query(router)).toEqual({ q: "oud" });
    type("rose");
    await wait();
    expect(router.state.historyAction).toBe("REPLACE");
    expect(query(router)).toEqual({ q: "rose" });
  });
});
