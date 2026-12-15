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
import { axeViolations } from "~/lib/test/axe";
import Checkout, { SHOPPER_KEY } from "./checkout";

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
/** After « Commander »: the page holds the send until 3 s after it opened (the server's bot guard), then waits for the answer. */
const afterSend = async () => {
  await act(() => vi.advanceTimersByTimeAsync(3500));
  await settle();
};
const fill = (dict: typeof fr, values: { name?: string; phone?: string; address?: string } = {}) => {
  fireEvent.change(screen.getByLabelText(new RegExp(dict.checkout.name)), { target: { value: values.name ?? "Sarah Benali" } });
  fireEvent.change(screen.getByLabelText(new RegExp(dict.checkout.phone)), { target: { value: values.phone ?? "0661234567" } });
  fireEvent.change(screen.getByRole("combobox", { name: new RegExp(dict.checkout.commune) }), { target: { value: "582" } });
  fireEvent.change(screen.getByLabelText(new RegExp(dict.checkout.address)), { target: { value: values.address ?? "Cité 200 logements" } });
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
  sessionStorage.clear();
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
    await afterSend();
    // No answer at all: one quiet retry 1.5 s later, with the same key (D-094).
    if (!status) await act(() => vi.advanceTimersByTimeAsync(1600));
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(screen.getByRole("link", { name: dict.track.whatsapp }).getAttribute("href")).toContain("wa.me/213540567653");
  });

  it("sends one key per attempt: the same after a failure, the retry included; forgotten once the order is made", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    const order = vi.spyOn(store, "order")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ id: "o1", number: "AP-2026-000001", totalDa: 1100 });
    renderCheckout("fr");
    await settle();
    fill(fr);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await afterSend();
    await act(() => vi.advanceTimersByTimeAsync(1600));
    expect(order).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert").textContent).toBe(fr.checkout.errNetwork);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await afterSend();
    expect(order).toHaveBeenCalledTimes(3);
    const keys = order.mock.calls.map((c) => (c[0] as { idempotencyKey?: string }).idempotencyKey);
    expect(keys[0]).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(new Set(keys).size).toBe(1);
    expect(sessionStorage.getItem("amir.checkout.attempt")).toBeNull();
  });

  it("an offline send says so and is not retried", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    // What the fetch client throws when the device says it is offline.
    const order = vi.spyOn(store, "order").mockRejectedValue(new HttpError(0, null, "offline"));
    renderCheckout("fr");
    await settle();
    fill(fr);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await afterSend();
    expect(order).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toBe(fr.checkout.errOffline);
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
    await afterSend();
    expect(screen.getByRole("alert").textContent).toBe(fr.checkout.errStock);
    expect(screen.queryByRole("link", { name: fr.track.whatsapp })).toBeNull();
  });

  // Forms audit 2026-12 (D-092): shared rules, codes from the server, typed input kept.
  it.each([
    ["fr", fr],
    ["ar", ar],
  ] as const)("%s: takes Arabic digits and a pasted +213 (0), and sends once however many taps", async (lang, dict) => {
    localStorage.setItem(WILAYA_KEY, "16");
    const order = vi.spyOn(store, "order").mockResolvedValue({ id: "o1", number: "AP-2026-000001", totalDa: 1100 } as Awaited<ReturnType<typeof store.order>>);
    renderCheckout(lang);
    await settle();
    fill(dict, { phone: "+213 (0) ٦٦١ ٢٣ ٤٥ ٦٧" });
    const button = screen.getByRole("button", { name: dict.checkout.place });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    await afterSend();
    expect(order).toHaveBeenCalledTimes(1);
    expect(order.mock.calls[0]?.[0]).toMatchObject({ phone: "+213 (0) ٦٦١ ٢٣ ٤٥ ٦٧", name: "Sarah Benali" });
    expect((order.mock.calls[0]?.[0] as { elapsedMs: number }).elapsedMs).toBeGreaterThanOrEqual(3000);
  });

  it("refuses a name that is only spaces or emoji, and an over-long one, before sending", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    const order = vi.spyOn(store, "order");
    renderCheckout("fr");
    await settle();
    fill(fr, { name: "   " });
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    expect(screen.getByLabelText(/Nom et prénom/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(fr.checkout.errName)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Nom et prénom/), { target: { value: "🌹🌹" } });
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    expect(screen.getByText(fr.checkout.errName)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Nom et prénom/), { target: { value: "A".repeat(81) } });
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    expect(screen.getByText(fr.checkout.errNameLong.replace("{{max}}", "80"))).toBeTruthy();
    expect(order).not.toHaveBeenCalled();
  });

  it("puts the server's field codes on their fields, in Arabic too", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    vi.spyOn(store, "order").mockRejectedValue(new HttpError(400, { error: { code: "BAD_REQUEST", message: "Données invalides", details: [{ path: "body.communeId", code: "COMMUNE_MISMATCH", message: "x" }] } }));
    renderCheckout("ar");
    await settle();
    fill(ar);
    fireEvent.click(screen.getByRole("button", { name: ar.checkout.place }));
    await afterSend();
    const commune = screen.getByRole("combobox", { name: new RegExp(ar.checkout.commune) });
    expect(commune.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(commune.getAttribute("aria-describedby") ?? "")?.textContent).toBe(ar.checkout.errCommune);
  });

  it.each([
    ["TOO_MANY_ORDERS", fr.checkout.errTooMany],
    ["TOO_MANY_REQUESTS", fr.checkout.errBusy],
    ["BOT_SUSPECT", fr.checkout.errRetry],
    ["ORDER_REFUSED", fr.checkout.errRefused],
  ])("says what to do on %s", async (code, message) => {
    localStorage.setItem(WILAYA_KEY, "16");
    vi.spyOn(store, "order").mockRejectedValue(new HttpError(code.startsWith("TOO") ? 429 : 422, { error: { code, message: "x" } }));
    renderCheckout("fr");
    await settle();
    fill(fr);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await afterSend();
    expect(screen.getByRole("alert").textContent).toBe(message);
  });

  it("keeps what was typed through a reload of the tab, and forgets it once the order is placed", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    renderCheckout("fr");
    await settle();
    fill(fr, { name: "Amina Haddad", address: "Rue des Pins 4" });
    await settle();
    cleanup();
    renderCheckout("fr");
    await settle();
    expect(screen.getByLabelText<HTMLInputElement>(/Nom et prénom/).value).toBe("Amina Haddad");
    expect(screen.getByLabelText<HTMLInputElement>(/Adresse/).value).toBe("Rue des Pins 4");
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /Commune/ }).value).toBe("582");
    vi.spyOn(store, "order").mockResolvedValue({ id: "o1", number: "AP-2026-000001", totalDa: 1100 } as Awaited<ReturnType<typeof store.order>>);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await afterSend();
    expect(sessionStorage.getItem("amir.checkout.draft")).toBeNull();
  });

  it("reads the phone back beside the button once it is a valid mobile (D-093)", async () => {
    renderCheckout("fr");
    await settle();
    const readBack = () => screen.queryByText(/Nous vous appellerons au/);
    fireEvent.change(screen.getByLabelText(new RegExp(fr.checkout.phone)), { target: { value: "066123" } });
    expect(readBack()).toBeNull();
    fireEvent.change(screen.getByLabelText(new RegExp(fr.checkout.phone)), { target: { value: "+213 (0) ٦٦١ ٢٣ ٤٥ ٦٧" } });
    expect(readBack()?.textContent?.replace(/[\u2066\u2069]/g, "")).toBe("Nous vous appellerons au 0661 23 45 67 pour confirmer.");
  });

  it("remembers the shopper on this device only when asked, without the address, and forgets on « Ce n'est pas moi » (D-093)", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    const order = vi.spyOn(store, "order").mockResolvedValue({ id: "o1", number: "AP-2026-000001", totalDa: 1100 } as Awaited<ReturnType<typeof store.order>>);
    renderCheckout("fr");
    await settle();
    fill(fr, { name: "Amina Haddad" });
    const box = screen.getByRole<HTMLInputElement>("checkbox", { name: fr.checkout.remember });
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await afterSend();
    expect(order).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(SHOPPER_KEY) ?? "null")).toEqual({ name: "Amina Haddad", phone: "0661 23 45 67", wilayaCode: 16, communeId: 582 });

    // Next visit: filled, ticked, and « Ce n'est pas moi » clears the fields and the device.
    cleanup();
    localStorage.setItem("amir.cart.v1", JSON.stringify([{ variantId: "kh-5", qty: 1, display: { slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", brand: "Lattafa", label: "EDP 5 ml", image: null, priceDa: 700 } }]));
    renderCheckout("fr");
    await settle();
    expect(screen.getByLabelText<HTMLInputElement>(/Nom et prénom/).value).toBe("Amina Haddad");
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /Commune/ }).value).toBe("582");
    expect(screen.getByLabelText<HTMLInputElement>(/Adresse/).value).toBe("");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: fr.checkout.remember }).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.notMe }));
    expect(screen.getByLabelText<HTMLInputElement>(/Nom et prénom/).value).toBe("");
    expect(screen.getByLabelText<HTMLInputElement>(/Téléphone/).value).toBe("");
    expect(localStorage.getItem(SHOPPER_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: fr.checkout.notMe })).toBeNull();
  });

  it("keeps nothing on the device when the box is left unticked, and unticking forgets (D-093)", async () => {
    localStorage.setItem(SHOPPER_KEY, JSON.stringify({ name: "Amina Haddad", phone: "0661234567", wilayaCode: 16, communeId: 582 }));
    vi.spyOn(store, "order").mockResolvedValue({ id: "o1", number: "AP-2026-000001", totalDa: 1100 } as Awaited<ReturnType<typeof store.order>>);
    renderCheckout("ar");
    await settle();
    expect(screen.getByText(ar.checkout.remembered)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: ar.checkout.remember }));
    fireEvent.change(screen.getByLabelText(new RegExp(ar.checkout.address)), { target: { value: "Cité 200 logements" } });
    fireEvent.click(screen.getByRole("button", { name: ar.checkout.place }));
    await afterSend();
    expect(localStorage.getItem(SHOPPER_KEY)).toBeNull();
  });

  it("offers a retry when the communes fail to load", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    const communes = vi.spyOn(store, "communes").mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderCheckout("fr");
    await settle();
    expect(screen.getByText(fr.checkout.communesFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.retry }));
    await settle();
    expect(communes).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(fr.checkout.communesFailed)).toBeNull();
  });

  it("lists two or more fields to fix above the form, focuses the list, and links each field (P3)", async () => {
    renderCheckout("fr");
    await settle();
    fireEvent.click(screen.getByRole("button", { name: fr.checkout.place }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    const box = document.getElementById("err-summary");
    expect(box).toBeTruthy();
    expect(document.activeElement).toBe(box);
    const heading = screen.getByRole("heading", { name: /champs à corriger/ });
    expect(box?.getAttribute("aria-labelledby")).toBe(heading.id);
    const links = screen.getAllByRole("link", { name: (n) => [fr.checkout.errName, fr.checkout.errPhone, fr.checkout.errWilaya].includes(n) });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["#f-name", "#f-phone", "#f-wilaya"]);
    fireEvent.click(links[1] as HTMLElement);
    expect(document.activeElement?.id).toBe("f-phone");
    // Fixed fields leave the list; the last one gone, the list goes.
    fireEvent.change(screen.getByLabelText(new RegExp(fr.checkout.name)), { target: { value: "Sarah Benali" } });
    expect(screen.queryByRole("link", { name: fr.checkout.errName })).toBeNull();
    vi.useRealTimers();
    expect(await axeViolations()).toEqual([]);
  });

  it("keeps a single error on its field, with no summary", async () => {
    localStorage.setItem(WILAYA_KEY, "16");
    renderCheckout("ar");
    await settle();
    fill(ar, { phone: "123" });
    fireEvent.click(screen.getByRole("button", { name: ar.checkout.place }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(document.getElementById("err-summary")).toBeNull();
    expect(document.activeElement?.id).toBe("f-phone");
  });

  it("passes axe in French and Arabic (P1)", async () => {
    for (const lang of ["fr", "ar"] as const) {
      localStorage.setItem(WILAYA_KEY, "16");
      renderCheckout(lang);
      await settle();
      vi.useRealTimers();
      expect(await axeViolations()).toEqual([]);
      cleanup();
      vi.useFakeTimers();
    }
  });
});
