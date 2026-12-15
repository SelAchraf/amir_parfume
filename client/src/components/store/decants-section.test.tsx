import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import type { Card, Home } from "~/types/store";
import { WishlistProvider } from "~/features/wishlist/wishlist";
import { DecantsSection } from "./decants-section";
import { axeViolations } from "~/lib/test/axe";

const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };

const card = (slug: string, size: number, priceDa: number): Card => ({
  id: slug, slug, nameFr: slug, nameAr: null, gender: "MIXTE", brand: { slug: "lattafa", name: "Lattafa" },
  category: { slug: "orientaux", nameFr: "Orientaux", nameAr: "شرقية" }, inspiredByName: null, isNew: false, isBestSeller: false,
  images: [], concentration: "EDP", size, sizeUnit: "ML", priceDa, compareAtDa: null, discountPercent: null, hasPromo: false,
  multipleSizes: true, inStock: true, defaultVariantId: `${slug}-${size}`, decant: true,
});

function renderSection(lang: "fr" | "ar", decants: Home["decants"]) {
  const url = lang === "ar" ? "/ar" : "/";
  const router = createMemoryRouter(
    [{ path: url, Component: () => <I18nextProvider i18n={i18n[lang]}><WishlistProvider><DecantsSection decants={decants} /></WishlistProvider></I18nextProvider> }],
    { initialEntries: [url] },
  );
  return render(<RouterProvider router={router} />);
}

afterEach(cleanup);

describe("home « Décants » (D-086)", () => {
  it.each([
    ["fr", fr, "", "700DA"],
    ["ar", ar, "/ar", "700دج"],
  ] as const)("%s: heading, the lowest price, décant cards opening on their size, and the link to the page", (lang, dict, prefix, amount) => {
    renderSection(lang, { minPrice: 700, products: [card("khamrah", 5, 700), card("sauvage", 5, 2000)] });
    const section = screen.getByRole("region", { name: dict.nav.decants });
    expect(within(section).getByText(dict.decants.intro)).toBeTruthy();
    // The amount is isolated from the sentence around it.
    const bdi = section.querySelector("bdi");
    expect(bdi?.parentElement?.textContent?.startsWith(dict.decants.from)).toBe(true);
    expect(bdi?.textContent?.replace(/\s/g, "")).toBe(amount);
    expect(within(section).getByRole("img", { name: dict.decants.imageAlt }).getAttribute("src")).toBe(`/home/decants${lang === "ar" ? "-rtl" : ""}-800.webp`);
    expect(within(section).getByRole("link", { name: "khamrah" }).getAttribute("href")).toBe(`${prefix}/parfum/khamrah?v=khamrah-5`);
    expect(within(section).getByRole("link", { name: dict.decants.cta }).getAttribute("href")).toBe(`${prefix}/decants`);
  });

  it("renders nothing when no perfume is sold as a décant", () => {
    const { container } = renderSection("fr", { minPrice: null, products: [] });
    expect(container.querySelector("section")).toBeNull();
  });

  it.each(["fr", "ar"] as const)("passes axe in %s (P1)", async (lang) => {
    renderSection(lang, { minPrice: 700, products: [card("khamrah", 5, 700), card("sauvage", 5, 2000)] });
    expect(await axeViolations()).toEqual([]);
  });
});
