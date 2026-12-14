import { afterEach, expect, it, vi } from "vitest";
import { LAST_ORDER_KEY, readLastOrder, saveLastOrder } from "./last-order";

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
});

// Security audit S8: the name, phone and address of the last order do not outlive the confirmation (shared phone, shop tablet).
it("keeps the last order for an hour, then forgets it and removes it", () => {
  vi.useFakeTimers({ now: new Date("2026-12-14T10:00:00Z") });
  saveLastOrder({ number: "AP-2026-000001", phone: "0661234567", name: "Amina", address: "Rue 1" });
  vi.setSystemTime(new Date("2026-12-14T10:59:00Z"));
  expect(readLastOrder()).toMatchObject({ number: "AP-2026-000001", phone: "0661234567", name: "Amina" });
  vi.setSystemTime(new Date("2026-12-14T11:01:00Z"));
  expect(readLastOrder()).toBeNull();
  expect(sessionStorage.getItem(LAST_ORDER_KEY)).toBeNull();
});

it("drops an entry saved without a date (written before S8)", () => {
  sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ number: "AP-2026-000001", phone: "0661234567" }));
  expect(readLastOrder()).toBeNull();
  expect(sessionStorage.getItem(LAST_ORDER_KEY)).toBeNull();
});
