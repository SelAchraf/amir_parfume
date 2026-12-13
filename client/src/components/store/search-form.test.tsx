import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createI18n } from "~/lib/i18n";
import ar from "~/lib/i18n/locales/ar.json";
import { SearchForm } from "./search-form";

// The plain form of the 404 views (D-087): a GET to the search page, no live search.
afterEach(cleanup);

describe("SearchForm without live search", () => {
  it("sends the text to /ar/recherche on submit, with no browser bubble, and clears from its own button", async () => {
    const router = createMemoryRouter(
      [
        { path: "/ar/introuvable", Component: () => <I18nextProvider i18n={createI18n("ar", ar)}><SearchForm action="/ar/recherche" label={ar.search.title} placeholder={ar.search.placeholder} submit /></I18nextProvider> },
        { path: "/ar/recherche", Component: () => null },
      ],
      { initialEntries: ["/ar/introuvable"] },
    );
    render(<RouterProvider router={router} />);
    const input = screen.getByRole<HTMLInputElement>("searchbox", { name: ar.search.title });
    // The browser's validation bubble speaks its own language, not the page's (forms audit 2026-12).
    expect(input.required).toBe(false);
    expect(input.form?.noValidate).toBe(true);
    fireEvent.change(input, { target: { value: "عود" } });
    fireEvent.click(screen.getByRole("button", { name: ar.search.clear }));
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "oud" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: ar.search.submit }));
    });
    expect(router.state.location).toMatchObject({ pathname: "/ar/recherche", search: "?q=oud" });
  });
});
