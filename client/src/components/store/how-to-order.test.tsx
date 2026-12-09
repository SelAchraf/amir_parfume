import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import fr from "~/lib/i18n/locales/fr.json";
import { HowToOrder } from "./how-to-order";

const i18n = { ar: createI18n("ar", ar), fr: createI18n("fr", fr) };
const WHATSAPP = "+213540567653";

function renderSection(lang: "fr" | "ar", whatsapp: string | null) {
  const url = lang === "ar" ? "/ar" : "/";
  const router = createMemoryRouter(
    [{ path: url, Component: () => <I18nextProvider i18n={i18n[lang]}><HowToOrder whatsapp={whatsapp} /></I18nextProvider> }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return screen.getByRole("region", { name: (lang === "ar" ? ar : fr).howto.title });
}

afterEach(cleanup);

describe("« Comment commander »", () => {
  it.each([["fr", fr] as const, ["ar", ar] as const])("renders the three steps in order (%s)", (lang, dict) => {
    const section = renderSection(lang, WHATSAPP);
    expect(within(section).getByRole("heading", { level: 2 }).textContent).toBe(dict.howto.title);
    const items = within(within(section).getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    const [first, call, last] = items as [HTMLElement, HTMLElement, HTMLElement];
    items.forEach((li, i) => expect(within(li).getByRole("heading", { level: 3 }).textContent).toBe(dict.howto.steps[i]?.title));
    // Only the call step carries the « answer the call » line.
    expect(within(call).getByText(dict.howto.answer)).toBeTruthy();
    expect(within(first).queryByText(dict.howto.answer)).toBeNull();
    // Numerals and the thread are decoration: the <ol> numbers the steps for assistive tech.
    items.forEach((li) => expect(li.firstElementChild?.getAttribute("aria-hidden")).toBe("true"));
    // « 69 » stays an LTR run inside the sentence.
    const n = last.querySelector("bdi");
    expect(n?.textContent).toBe("69");
    expect(n?.getAttribute("dir")).toBe("ltr");
    expect(within(section).getByRole("link", { name: dict.home.heroCta }).getAttribute("href")).toBe(lang === "ar" ? "/ar/parfums" : "/parfums");
  });

  it("links to WhatsApp only when the shop has a number", () => {
    const withNumber = renderSection("fr", WHATSAPP);
    const wa = within(withNumber).getByRole("link", { name: fr.howto.ask });
    expect(wa.getAttribute("href")).toContain("213540567653");
    expect(wa.getAttribute("rel")).toBe("noopener");
    cleanup();
    const without = renderSection("ar", null);
    expect(within(without).queryByRole("link", { name: ar.howto.ask })).toBeNull();
    expect(within(without).getAllByRole("link")).toHaveLength(1);
  });
});
