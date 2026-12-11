import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { CartProvider } from "~/features/cart/cart";
import { WILAYA_KEY } from "~/lib/wilaya-memory";
import { HttpError } from "~/services/api";
import { store } from "~/services/store";
import type { Quote, Wilaya } from "~/types/store";
import Checkout from "./checkout";

// UX audit 2026-12: the wilaya already given is preselected, the optional note waits behind a link,
// and a refused or failed send puts the shop's call and WhatsApp beside the message.
const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };
const alger: Wilaya = { code: 16, nameFr: "Alger", nameAr: "الجزائر", homeFeeDa: 400, deskFeeDa: 250, homeEnabled: true, deskEnabled: true, delayMinDays: 1, delayMaxDays: 2 };
const oran: Wilaya = { ...alger, code: 31, nameFr: "Oran", nameAr: "وهران", homeFeeDa: 700 };
const quote: Quote = {
  lines: [{ variantId: "kh-5", qty: 1, unavailable: false, available: 4, enough: true, unitPriceDa: 700, compareAtDa: null, lineTotalDa: 700, productSlug: "lattafa-khamrah", productNameFr: "Khamrah", productNameAr: "خمرة", brand: "Lattafa", image: null, concentration: "EDP", size: 5, sizeUnit: "ML", label: "EDP 5 ml", decant: true }],
  subtotalDa: 700, discountDa: 0, deliveryFeeDa: 400, totalDa: 1100, delivery: { feeDa: 400, delayMinDays: 1, delayMaxDays: 2, available: true },
};

function renderCheckout(lang: "fr" | "ar") {
  const prefix = lang === "ar" ? "/ar" : "";
  const settings = { store: { name: "Amir Parfume", phone: "+213540567653", whatsapp: "+213540567653" } };
  const router = createMemoryRouter(
    [{
      id: `locale-${lang}`,
      path: prefix || "/",
      loader: () => ({ settings, nav: { categories: [], brands: [], attributes: [] } }),
      Component: () => <I18nextProvider i18n={i18n[lang]}><CartProvider><Outlet /></CartProvider></I18nextProvider>,
      HydrateFallback: () => null,
      children: [{ path: `${prefix}/commande`, Component: () => <Checkout {...({ loaderData: { wilayas: [alger, oran] } } as unknown as Parameters<typeof Checkout>[0])} /> }],
    }],
    { initialEntries: [`${prefix}/commande`] },
  );
  render(<RouterProvider router={router} />);
}
const settle = async () => {
  for (let i = 0; i < 3; i++) await act(() => vi.advanceTimersByTimeAsync(200));
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem("amir.cart.v1", JSON.stringify([{ variantId: "kh-5", qty: 1, display: { slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", brand: "Lattafa", label: "EDP 5 ml", image: null, priceDa: 700 } }]));
  vi.spyOn(store, "quote").mockResolvedValue(quote);
  vi.spyOn(store, "communes").mockResolvedValue({ items: [{ id: 582, nameFr: "Mohammadia", nameAr: "المحمدية", postCode: null }] });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("checkout", () => {
  it("opens on the wilaya chosen before, labels the décant line, and folds the note", async () => {
    localStorage.setItem(WILAYA_KEY, "31");
    renderCheckout("fr");
    await settle();
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /Wilaya/ }).value).toBe("31");
    expect(screen.getByText("Eau de parfum 5 ml (décant)", { normalizer: (s) => s.replace(/\s+/g, " ") })).toBeTruthy();
    expect(screen.queryByLabelText(fr.checkout.note)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.addNote }));
    expect(screen.getByLabelText(fr.checkout.note)).toBeTruthy();
  });

  it.each([
    ["fr", fr, 422, fr.checkout.errRefused],
    ["ar", ar, 0, ar.checkout.errNetwork],
  ] as const)("%s: a refused or failed send offers the shop's WhatsApp beside the message (status %s)", async (lang, dict, status, message) => {
    localStorage.setItem(WILAYA_KEY, "16");
    vi.spyOn(store, "order").mockRejectedValue(status ? new HttpError(status, { error: { message: "refusée" } }) : new TypeError("Failed to fetch"));
    renderCheckout(lang);
    await settle();
    fireEvent.change(screen.getByLabelText(new RegExp(dict.checkout.name)), { target: { value: "Sarah Benali" } });
    fireEvent.change(screen.getByLabelText(new RegExp(dict.checkout.phone)), { target: { value: "0661234567" } });
    fireEvent.change(screen.getByRole("combobox", { name: new RegExp(dict.checkout.commune) }), { target: { value: "582" } });
    fireEvent.change(screen.getByLabelText(new RegExp(dict.checkout.address)), { target: { value: "Cité 200 logements" } });
    fireEvent.click(screen.getByRole("button", { name: dict.checkout.place }));
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(screen.getByRole("link", { name: dict.track.whatsapp }).getAttribute("href")).toContain("wa.me/213540567653");
  });

  it("keeps the contact out of a plain field error", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    vi.spyOn(store, "order").mockRejectedValue(new HttpError(409, {}));
    renderCheckout("fr");
    await settle();
    fireEvent.change(screen.getByLabelText(/Nom et prénom/), { target: { value: "Sarah Benali" } });
    fireEvent.change(screen.getByLabelText(/Téléphone mobile/), { target: { value: "0661234567" } });
    fireEvent.change(screen.getByRole("combobox", { name: /Commune/ }), { target: { value: "582" } });
    fireEvent.change(screen.getByLabelText(/Adresse/), { target: { value: "Cité 200 logements" } });
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(fr.checkout.errStock);
    expect(screen.queryByRole("link", { name: fr.track.whatsapp })).toBeNull();
  });
});
