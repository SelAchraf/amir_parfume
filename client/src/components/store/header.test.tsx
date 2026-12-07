import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import { TYPING_DELAY } from "~/lib/use-debounced-callback";
import { CartProvider } from "~/features/cart/cart";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import { Header } from "./header";

const i18n = createI18n("ar", ar);
async function setup(url: string) {
  const router = createMemoryRouter(
    [{
      Component: () => <I18nextProvider i18n={i18n}><WishlistProvider><CartProvider><Header categories={[]} /><Outlet /></CartProvider></WishlistProvider></I18nextProvider>,
      children: [{ path: "/ar", Component: () => null }, { path: "/ar/recherche", loader: () => null, Component: () => null }],
      HydrateFallback: () => null,
    }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  await wait(0);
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
