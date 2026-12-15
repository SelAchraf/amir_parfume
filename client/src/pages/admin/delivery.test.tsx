import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AdminI18nProvider, adminInstance, loadAdminI18n } from "~/components/admin/i18n";
import { ConfirmProvider, ToastProvider } from "~/components/admin/ui";
import rawFr from "~/components/admin/i18n/fr.json";
import { frenchDict } from "~/lib/i18n/french";
import { delivery } from "~/services/admin";
import type { Wilaya } from "~/types/admin";
import Delivery from "./delivery";
import { axeViolations } from "~/lib/test/axe";

// The admin loads French through frenchDict (no-break spaces before « : ; ! ? »).
const fr = frenchDict(rawFr);

// Bulk fees (D-093): the change lands in the table as unsaved edits, then the usual one-request save.
const w = (code: number, nameFr: string, homeFeeDa: number, deskFeeDa: number): Wilaya => ({
  code, nameFr, nameAr: nameFr, homeFeeDa, deskFeeDa, homeEnabled: true, deskEnabled: true, delayMinDays: 1, delayMaxDays: 2, _count: { communes: 1, orders: 0 },
});
const items = [w(9, "Blida", 600, 400), w(16, "Alger", 400, 250), w(31, "Oran", 700, 450)];

beforeAll(async () => {
  await loadAdminI18n("fr");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderPage() {
  const router = createMemoryRouter(
    [{ path: "/", Component: () => <Delivery {...({ loaderData: { items, ratesNeedReview: false } } as unknown as Parameters<typeof Delivery>[0])} /> }],
    { initialEntries: ["/"] },
  );
  render(
    <AdminI18nProvider i18n={adminInstance()}>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </AdminI18nProvider>,
  );
}
const tick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name: fr.delivery.select.replace("{{name}}", name) }));
const fee = (label: "homeFee" | "deskFee", name: string) => screen.getByRole<HTMLInputElement>("textbox", { name: fr.delivery[label].replace("{{name}}", name) });

describe("delivery fees, bulk change", () => {
  it("removes an amount from both fees of the chosen wilayas, shows it, and saves only on « Enregistrer »", async () => {
    const save = vi.spyOn(delivery, "save").mockResolvedValue({ updated: 2 });
    renderPage();
    tick("Blida");
    tick("Oran");
    fireEvent.change(screen.getByRole("combobox", { name: fr.delivery.op }), { target: { value: "sub" } });
    const amount = screen.getByRole("textbox", { name: fr.delivery.amount });
    fireEvent.click(screen.getByRole("button", { name: fr.common.apply }));
    expect(screen.getByRole("alert").textContent).toBe(fr.errors.REQUIRED);

    fireEvent.change(amount, { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: fr.common.apply }));
    // Blida's stop-desk fee is 400: nothing is applied rather than a fee clamped to 0.
    expect(screen.getByRole("alert").textContent).toBe(fr.delivery.belowZero.replace("{{name}}", "Blida"));
    expect(fee("homeFee", "Oran").value).toBe("700");

    fireEvent.change(amount, { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: fr.common.apply }));
    expect([fee("homeFee", "Blida").value, fee("deskFee", "Blida").value, fee("homeFee", "Oran").value, fee("deskFee", "Oran").value]).toEqual(["500", "300", "600", "350"]);
    expect(fee("homeFee", "Alger").value).toBe("400");
    expect(screen.getByRole("status").textContent).toBe(fr.delivery.applied.replace("{{count}}", "2"));
    expect(save).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: fr.delivery.saveCount.replace("{{count}}", "2") }));
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0].map((r) => [r.code, r.homeFeeDa, r.deskFeeDa])).toEqual([[9, 500, 300], [31, 600, 350]]);
  });

  it("sets one fee for every visible wilaya and refuses an amount over the cap", () => {
    renderPage();
    fireEvent.click(screen.getByRole("checkbox", { name: fr.delivery.selectAll }));
    fireEvent.change(screen.getByRole("combobox", { name: fr.delivery.target }), { target: { value: "desk" } });
    const amount = screen.getByRole("textbox", { name: fr.delivery.amount });
    fireEvent.change(amount, { target: { value: "200 000" } });
    fireEvent.click(screen.getByRole("button", { name: fr.common.apply }));
    expect(screen.getByRole("alert").textContent).toBe(fr.errors.TOO_BIG.replace("{{max}}", "100000"));
    fireEvent.change(amount, { target: { value: "350" } });
    fireEvent.click(screen.getByRole("button", { name: fr.common.apply }));
    expect(items.map((x) => fee("deskFee", x.nameFr).value)).toEqual(["350", "350", "350"]);
    expect(items.map((x) => fee("homeFee", x.nameFr).value)).toEqual(["600", "400", "700"]);
  });

  it("passes axe (P1)", async () => {
    renderPage();
    expect(await axeViolations()).toEqual([]);
  });
});
