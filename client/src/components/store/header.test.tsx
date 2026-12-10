import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { TYPING_DELAY } from "~/lib/use-debounced-callback";
import { CartProvider } from "~/features/cart/cart";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import type { Category } from "~/types/store";
import { Header } from "./header";

const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };
const category = (slug: string, nameAr: string, count: number): Category => ({ slug, nameFr: slug, nameAr, count, descriptionFr: null, descriptionAr: null, imageUrl: null, seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null });
const categories = [category("bakhoor", "بخور", 2), category("niche", "نيش", 1), category("vide", "فارغ", 0)];
async function renderHeader(url: string) {
  const lang = url.startsWith("/ar") ? "ar" : "fr";
  const router = createMemoryRouter(
    [{
      Component: () => <I18nextProvider i18n={i18n[lang]}><WishlistProvider><CartProvider><Header categories={categories} /><Outlet /></CartProvider></WishlistProvider></I18nextProvider>,
      children: [...["/", "/suivi", "/decants", "/ar", "/ar/suivi", "/ar/decants", "/ar/rayon/:slug"].map((path) => ({ path, Component: () => null })), { path: "/ar/recherche", loader: () => null, Component: () => null }],
      HydrateFallback: () => null,
    }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  await wait(0);
  return router;
}
async function setup(url: string) {
  const router = await renderHeader(url);
  fireEvent.click(screen.getByRole("button", { name: ar.nav.search }));
  return router;
}
const field = () => screen.getByRole<HTMLInputElement>("searchbox");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const wait = (ms = TYPING_DELAY) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("header search", () => {
  it("opens the results once, then refines them in place, with the field still open and focused", async () => {
    const router = await setup("/ar");
    const input = field();
    type("o");
    await wait();
    expect(router.state.location.pathname).toBe("/ar");
    type("ou");
    await wait();
    expect(router.state.location).toMatchObject({ pathname: "/ar/recherche", search: "?q=ou" });
    expect(router.state.historyAction).toBe("PUSH");
    type("oud");
    await wait();
    expect(router.state.location.search).toBe("?q=oud");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(field()).toBe(input);
    expect(document.activeElement).toBe(input);
    await act(() => router.navigate(-1));
    await wait(0);
    expect(router.state.location.pathname).toBe("/ar");
  });
  it("keeps the filters and drops the page on the results page; Enter closes the panel", async () => {
    const router = await setup("/ar/recherche?q=oud&inStock=true&page=2");
    expect(field().value).toBe("oud");
    type("rose");
    fireEvent.submit(screen.getByRole("search"));
    await wait(0);
    expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toEqual({ q: "rose", inStock: "true" });
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("header navigation", () => {
  const trigger = () => screen.getByRole("button", { name: ar.nav.categories });
  const expanded = () => trigger().getAttribute("aria-expanded");
  const frame = () => wait(20);

  it("keeps five entries: perfumes, décants, categories, brands, order tracking; empty categories are left out", async () => {
    await renderHeader("/ar");
    const nav = screen.getByRole("navigation", { name: ar.nav.main });
    expect([...nav.querySelectorAll(":scope > ul > li > :first-child")].map((x) => x.textContent)).toEqual([ar.nav.perfumes, ar.nav.decants, ar.nav.categories, ar.nav.brands, ar.nav.track]);
    expect(screen.queryByRole("link", { name: "بخور" })).toBeNull();
    fireEvent.click(trigger());
    expect(screen.getByRole("link", { name: "بخور" }).getAttribute("href")).toBe("/ar/rayon/bakhoor");
    expect(screen.queryByRole("link", { name: "فارغ" })).toBeNull();
  });

  it("opens from the keyboard, moves with the arrows, and Escape gives the focus back", async () => {
    await renderHeader("/ar");
    trigger().focus();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    await frame();
    expect(document.activeElement?.textContent).toBe("بخور");
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowDown" });
    await frame();
    expect(document.activeElement?.textContent).toBe("نيش");
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(expanded()).toBe("false");
    expect(document.activeElement).toBe(trigger());
  });

  it("closes on a click outside, on a second click and on a new page", async () => {
    const router = await renderHeader("/ar");
    fireEvent.click(trigger());
    expect(expanded()).toBe("true");
    fireEvent.click(trigger());
    expect(expanded()).toBe("false");
    fireEvent.click(trigger());
    fireEvent.pointerDown(document.body);
    expect(expanded()).toBe("false");
    fireEvent.click(trigger());
    await act(() => router.navigate("/ar/rayon/niche"));
    await wait(0);
    expect(expanded()).toBe("false");
  });

  it("groups the phone menu, categories folded at first", async () => {
    await renderHeader("/ar");
    fireEvent.click(screen.getByRole("button", { name: ar.nav.menu }));
    const menu = document.getElementById("site-menu") as HTMLElement;
    const fold = within(menu).getByRole("button", { name: ar.nav.categories });
    expect(within(menu).getByRole("link", { name: ar.nav.homme })).toBeTruthy();
    expect(within(menu).queryByRole("link", { name: "نيش" })).toBeNull();
    fireEvent.click(fold);
    expect(within(menu).getByRole("link", { name: "نيش" })).toBeTruthy();
  });

  it("names the other language in that language and keeps the page", async () => {
    await renderHeader("/ar/rayon/niche");
    const link = screen.getByRole("link", { name: "Français" });
    expect([link.getAttribute("href"), link.getAttribute("lang"), link.getAttribute("hreflang")]).toEqual(["/rayon/niche", "fr", "fr-DZ"]);
  });
});

describe("header: « Décants » (D-086)", () => {
  it.each([
    ["fr", "/decants", fr.nav],
    ["ar", "/ar/decants", ar.nav],
  ])("desktop (%s): right after « Parfums », a plain link marked current on its page", async (_, href, { main, decants, brands, perfumes }) => {
    await renderHeader(href);
    const nav = screen.getByRole("navigation", { name: main });
    const link = within(nav).getByRole("link", { name: decants });
    expect(link.getAttribute("href")).toBe(href);
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(link.closest("li")?.previousElementSibling?.querySelector("button")?.textContent).toBe(perfumes);
    expect(link.className.replace("text-prune", "text-brume")).toBe(within(nav).getByRole("link", { name: brands }).className);
  });

  it.each([
    ["fr", "/", fr],
    ["ar", "/ar", ar],
  ])("phone menu (%s): right after the « Parfums » group", async (_, url, dict) => {
    await renderHeader(url);
    fireEvent.click(screen.getByRole("button", { name: dict.nav.menu }));
    const menu = document.getElementById("site-menu") as HTMLElement;
    const link = within(menu).getByRole("link", { name: dict.nav.decants });
    expect(link.getAttribute("href")).toBe(`${url === "/" ? "" : url}/decants`);
    expect(link.closest("li")?.previousElementSibling?.querySelector("button")?.textContent).toBe(dict.nav.perfumes);
  });
});

describe("header: order tracking", () => {
  it.each([
    ["fr", "/suivi", fr.nav],
    ["ar", "/ar/suivi", ar.nav],
  ])("desktop: « Suivre ma commande » after « Marques », styled and marked like it (%s)", async (_, href, { main, track, brands }) => {
    await renderHeader(href);
    const link = within(screen.getByRole("navigation", { name: main })).getByRole("link", { name: track });
    expect(link.getAttribute("href")).toBe(href);
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(link.closest("li")?.previousElementSibling?.textContent).toBe(brands);
    const brandsLink = within(link.closest("ul") as HTMLElement).getByRole("link", { name: brands });
    expect(brandsLink.getAttribute("aria-current")).toBeNull();
    // Same classes as « Marques » but for the active tone.
    expect(link.className.replace("text-prune", "text-brume")).toBe(brandsLink.className);
  });

  it.each([
    ["fr", "/", fr],
    ["ar", "/ar", ar],
  ])("phone menu (%s): keeps its own « Suivre ma commande » link, and no contact block", async (_, url, dict) => {
    await renderHeader(url);
    fireEvent.click(screen.getByRole("button", { name: dict.nav.menu }));
    const menu = document.getElementById("site-menu") as HTMLElement;
    expect(within(menu).getAllByRole("link", { name: dict.nav.track }).map((a) => a.getAttribute("href"))).toEqual([`${url === "/" ? "" : url}/suivi`]);
    expect(within(menu).queryByRole("heading")).toBeNull();
    expect(menu.querySelector('a[href^="tel:"]')).toBeNull();
  });
});
