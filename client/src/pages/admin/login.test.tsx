import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { loadAdminI18n } from "~/components/admin/i18n";
import rawFr from "~/components/admin/i18n/fr.json";
import { frenchDict } from "~/lib/i18n/french";
import { auth } from "~/services/admin";
import Login from "./login";
import { axeViolations } from "~/lib/test/axe";

// Accessibility audit (A1, A9, A15, A16): the login page, the one admin page anyone can open.
const fr = frenchDict(rawFr);

beforeAll(async () => {
  await loadAdminI18n("fr");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderLogin() {
  const router = createMemoryRouter([{ path: "/admin/connexion", Component: Login }, { path: "/admin", Component: () => null }], { initialEntries: ["/admin/connexion"] });
  render(<RouterProvider router={router} />);
}

describe("admin login", () => {
  it("names the language button from the word it shows (WCAG 2.5.3)", () => {
    renderLogin();
    const button = screen.getByRole("button", { name: new RegExp(`^${fr.shell.switchTo}`) });
    expect(button.getAttribute("aria-label")).toBeNull();
    expect(button.querySelector(`[lang="ar"]`)?.textContent).toBe(fr.shell.switchTo);
  });

  it("sits in a main landmark and explains the star", () => {
    renderLogin();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === fr.common.requiredNote)).toBeTruthy();
  });

  it("keeps « Se connecter » pressable and names the missing fields instead (D-092)", async () => {
    const login = vi.spyOn(auth, "login");
    renderLogin();
    const submit = screen.getByRole("button", { name: fr.login.submit });
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    await act(async () => {
      fireEvent.click(submit);
      await new Promise((r) => requestAnimationFrame(r));
    });
    expect(login).not.toHaveBeenCalled();
    expect(screen.getAllByText(fr.errors.REQUIRED)).toHaveLength(2);
    const user = screen.getByRole("textbox", { name: new RegExp(fr.users.col.username) });
    expect(user.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(user);
    fireEvent.change(user, { target: { value: "nadia" } });
    expect(screen.getAllByText(fr.errors.REQUIRED)).toHaveLength(1);
  });

  it("passes axe, before and after a refused press (P1)", async () => {
    renderLogin();
    expect(await axeViolations()).toEqual([]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: fr.login.submit }));
      await new Promise((r) => requestAnimationFrame(r));
    });
    expect(await axeViolations()).toEqual([]);
  });
});
