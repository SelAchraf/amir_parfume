import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { CartProvider } from "~/features/cart/cart";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import type { Card, Product, ProductVariant } from "~/types/store";
import { AddToCart } from "./add-to-cart";
import { ProductCard } from "./product-card";
import { axeViolations } from "~/lib/test/axe";

// UX audit 2026-12: every size shows its price, a décant says what it is, a sold-out size leads somewhere,
// cash on delivery sits under the button, and a card names the perfume it is inspired by.
const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };
const v = (id: string, size: number, priceDa: number, available: number, decant = false): ProductVariant => ({
  id, concentration: "EDP", size, sizeUnit: "ML", priceDa, compareAtDa: null, discountPercent: null, available, decant,
});
const product = (variants: ProductVariant[]): Product => ({
  id: "kh", slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", gender: "MIXTE", descriptionFr: null, descriptionAr: null,
  seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null, isNew: false, isBestSeller: false,
  category: { slug: "orientaux", nameFr: "Orientaux", nameAr: "شرقية" }, brand: { slug: "lattafa", name: "Lattafa", country: null, logoUrl: null },
  inspiredBy: null, images: [], variants, notes: { TOP: [], HEART: [], BASE: [] }, attributes: [], related: [], alsoLike: [],
});

function renderIn(lang: "fr" | "ar", node: React.ReactNode) {
  const url = lang === "ar" ? "/ar/parfum/x" : "/parfum/x";
  const router = createMemoryRouter(
    [{ path: url, Component: () => <I18nextProvider i18n={i18n[lang]}><CartProvider><WishlistProvider>{node}</WishlistProvider></CartProvider></I18nextProvider> }],
    { initialEntries: [url] },
  );
  return render(<RouterProvider router={router} />);
}
const squash = (s: string | null | undefined) => (s ?? "").replace(/\s/g, "");
/** Accessible names carry no-break spaces inside « 5 ml » and « 700 DA ». */
const named = (text: string) => (name: string) => squash(name).startsWith(squash(text));

afterEach(cleanup);

describe("size picker", () => {
  it("shows each size's price and explains the décant group", () => {
    renderIn("fr", <AddToCart product={product([v("b", 100, 6900, 3), v("d5", 5, 700, 5, true)])} />);
    expect(squash(screen.getByRole("button", { name: named("5 ml") }).textContent)).toBe("5ml700DA");
    expect(squash(screen.getByRole("button", { name: named("100 ml") }).textContent)).toBe("100ml6900DA");
    expect(screen.getByText(new RegExp(fr.product.decantHint))).toBeTruthy();
    expect(screen.getByText(fr.product.reassure)).toBeTruthy();
  });

  it("offers a size in stock when the chosen one is sold out", () => {
    renderIn("fr", <AddToCart product={product([v("b", 100, 6900, 0), v("d5", 5, 700, 4, true)])} initial="b" />);
    const way = screen.getByRole("button", { name: named("Disponible en 5 ml (décant)") });
    fireEvent.click(way);
    expect(screen.getByRole("button", { name: named("5 ml") }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: /Disponible en/ })).toBeNull();
  });

  it("sends to the same rayon's perfumes in stock when nothing is left, in Arabic under /ar", () => {
    renderIn("ar", <AddToCart product={product([v("b", 100, 6900, 0)])} />);
    expect(screen.getByRole("link", { name: ar.product.inStockNearby }).getAttribute("href")).toBe("/ar/rayon/orientaux?inStock=1");
    expect(screen.getByText(ar.product.reassure)).toBeTruthy();
  });
});

describe("product card", () => {
  const card: Card = {
    id: "asad", slug: "lattafa-asad", nameFr: "Asad", nameAr: null, gender: "HOMME", brand: { slug: "lattafa", name: "Lattafa" },
    category: { slug: "inspires", nameFr: "Inspirés", nameAr: "مستوحاة" }, inspiredByName: "Sauvage Elixir — Dior", isNew: false, isBestSeller: false,
    images: [], concentration: "EDP", size: 100, sizeUnit: "ML", priceDa: 4800, compareAtDa: null, discountPercent: null, hasPromo: false,
    multipleSizes: false, inStock: true, defaultVariantId: "asad-100",
  };
  it.each([["fr", fr], ["ar", ar]] as const)("%s: names the original it is inspired by", (lang, dict) => {
    renderIn(lang, <ProductCard card={card} />);
    expect(screen.getByText(dict.inspired.label, { exact: false }).textContent).toBe(`${dict.inspired.label} Sauvage Elixir — Dior`);
  });
  it("says nothing for a perfume that is not inspired by another", () => {
    renderIn("fr", <ProductCard card={{ ...card, inspiredByName: null }} />);
    expect(screen.queryByText(fr.inspired.label, { exact: false })).toBeNull();
  });

  it.each(["fr", "ar"] as const)("passes axe in %s (P1)", async (lang) => {
    renderIn(lang, <AddToCart product={product([v("b", 100, 6900, 3), v("d5", 5, 700, 5, true), v("s", 50, 4900, 0)])} />);
    expect(await axeViolations()).toEqual([]);
  });
});
