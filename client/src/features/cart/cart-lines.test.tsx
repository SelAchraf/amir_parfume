import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { CartProvider, MAX_QTY } from "./cart";
import { CartLines } from "./cart-lines";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const line = (qty: number) => [{ variantId: "v1", qty, display: { slug: "x", nameFr: "Khamrah", nameAr: "خمرة", brand: "Lattafa", label: "EDP 100 ml", image: null, priceDa: 6900 } }];

describe("cart lines at the per-line cap (forms pass 2026-12)", () => {
  it.each([["fr", fr], ["ar", ar]] as const)("%s: says why « + » stopped, with the figure filled in", async (lang, dict) => {
    localStorage.setItem("amir.cart.v1", JSON.stringify(line(MAX_QTY)));
    const router = createMemoryRouter([{ path: "/", Component: () => <I18nextProvider i18n={createI18n(lang, dict)}><CartProvider><CartLines quote={null} /></CartProvider></I18nextProvider> }]);
    await act(async () => { render(<RouterProvider router={router} />); });
    const note = screen.getByText(dict.cart.maxQty.replace("{{max}}", String(MAX_QTY)));
    expect(note.textContent).not.toContain("{{");
    expect(screen.getByRole("button", { name: dict.product.increase }).hasAttribute("disabled")).toBe(true);
  });
});
