import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import type { Card } from "~/types/store";
import { Shop } from "./home";
import { axeViolations } from "~/lib/test/axe";

// « Nos parfums » follows the tabs pattern (a11y audit A6): one tab stop, arrows move and select (mirrored in
// Arabic), Home and End, and the panel is labelled by its tab.
const card = (id: string): Card =>
  ({
    id, slug: id, nameFr: id, nameAr: null, gender: "MIXTE", brand: { slug: "b", name: "B" }, category: { slug: "c", nameFr: "C", nameAr: "ج" },
    inspiredByName: null, isNew: false, isBestSeller: false, images: [], concentration: "EDP", size: 100, sizeUnit: "ML", priceDa: 1000,
    compareAtDa: null, discountPercent: null, hasPromo: false, multipleSizes: false, inStock: true, defaultVariantId: `${id}-v`,
  }) as unknown as Card;
const i18n = { fr: createI18n("fr", fr), ar: createI18n("ar", ar) };

function renderShop(lang: "fr" | "ar") {
  const router = createMemoryRouter([{ path: "/", Component: () => <Shop newest={[card("n")]} best={[card("b")]} promo={[card("p")]} /> }], { initialEntries: ["/"] });
  render(
    <div dir={lang === "ar" ? "rtl" : "ltr"}>
      <I18nextProvider i18n={i18n[lang]}>
        <WishlistProvider>
          <RouterProvider router={router} />
        </WishlistProvider>
      </I18nextProvider>
    </div>,
  );
  return { dict: lang === "ar" ? ar : fr };
}
// jsdom has no matchMedia; the panel's replay asks for reduced motion.
beforeEach(() => void vi.stubGlobal("matchMedia", (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("home « Nos parfums » tabs", () => {
  it("is one tab stop, with the panel labelled by the selected tab", () => {
    const { dict } = renderShop("fr");
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    expect(screen.getByRole("tabpanel", { name: dict.home.tabNew })).toBeTruthy();
  });

  it.each([["fr", "ArrowRight", "ArrowLeft"], ["ar", "ArrowLeft", "ArrowRight"]] as const)("%s: %s goes forward, %s back, Home and End", (lang, forward, back) => {
    const { dict } = renderShop(lang);
    const tab = (name: string) => screen.getByRole("tab", { name });
    fireEvent.keyDown(tab(dict.home.tabNew), { key: forward });
    expect(tab(dict.home.tabBest).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab(dict.home.tabBest));
    fireEvent.keyDown(tab(dict.home.tabBest), { key: back });
    expect(document.activeElement).toBe(tab(dict.home.tabNew));
    fireEvent.keyDown(tab(dict.home.tabNew), { key: back });
    expect(document.activeElement).toBe(tab(dict.home.tabPromo));
    fireEvent.keyDown(tab(dict.home.tabPromo), { key: "Home" });
    expect(tab(dict.home.tabNew).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tab(dict.home.tabNew), { key: "End" });
    expect(screen.getByRole("tabpanel", { name: dict.home.tabPromo })).toBeTruthy();
  });

  it.each(["fr", "ar"] as const)("passes axe in %s (P1)", async (lang) => {
    renderShop(lang);
    expect(await axeViolations()).toEqual([]);
  });
});
