import { describe, expect, it } from "vitest";
import type { OrderDetail } from "~/types/admin";
import { courierAddress, filterHistory, groupByDay, historyOf, orderTabs, reachedAt, resolveTab } from "./order-view";

type Event = OrderDetail["statusEvents"][number];
const ev = (id: string, createdAt: string, fromStatus: Event["fromStatus"], toStatus: Event["toStatus"]): Event => ({ id, createdAt, fromStatus, toStatus, note: null, user: null });
const call = (id: string, createdAt: string): OrderDetail["callAttempts"][number] => ({ id, createdAt, outcome: "PAS_DE_REPONSE", note: null, callbackAt: null, agent: null });

describe("order tabs", () => {
  it("opens on the call when there is one to make, else on the items", () => {
    expect(resolveTab(null, true)).toBe("appel");
    expect(resolveTab(null, false)).toBe("articles");
  });
  it("lets a valid ?tab= win", () => {
    expect(resolveTab("articles", true)).toBe("articles");
    expect(resolveTab("historique", false)).toBe("historique");
    expect(resolveTab("appel", true)).toBe("appel");
  });
  it("falls back to the default for an unknown tab, and for « appel » without calls", () => {
    expect(resolveTab("nimporte", true)).toBe("appel");
    expect(resolveTab("", false)).toBe("articles");
    expect(resolveTab("appel", false)).toBe("articles");
    expect(orderTabs(false)).toEqual(["articles", "historique"]);
  });
});

describe("order history", () => {
  const o = {
    statusEvents: [
      ev("new", "2026-12-04T22:30:00.000Z", null, "NOUVELLE"),
      ev("ok", "2026-12-06T09:00:00.000Z", "NOUVELLE", "CONFIRMEE"),
    ],
    callAttempts: [call("c2", "2026-12-06T08:59:00.000Z"), call("c1", "2026-12-04T23:30:00.000Z")],
  };
  const ids = (x: { id: string }[]) => x.map((e) => e.id);

  it("merges newest first and filters by kind", () => {
    const all = historyOf(o);
    expect(ids(all)).toEqual(["ok", "c2", "c1", "new"]);
    expect(ids(filterHistory(all, "status"))).toEqual(["ok", "new"]);
    expect(ids(filterHistory(all, "call"))).toEqual(["c2", "c1"]);
    expect(filterHistory(all, "all")).toHaveLength(4);
  });
  it("keeps the creation last even when another entry has the same or an earlier time", () => {
    const at = "2026-12-04T22:30:00.000Z";
    expect(ids(historyOf({ statusEvents: [ev("new", at, null, "NOUVELLE")], callAttempts: [call("same", at), call("before", "2026-12-04T22:29:00.000Z")] }))).toEqual(["same", "before", "new"]);
  });
  it("groups by Algiers day (UTC+1), with today and yesterday named", () => {
    // 23:30 UTC on the 4th is already the 5th in Algiers; the creation at 22:30 UTC is still the 4th.
    const days = groupByDay(historyOf(o), Date.parse("2026-12-06T12:00:00.000Z"));
    expect(days.map((d) => [d.key, d.day, ids(d.entries)])).toEqual([
      ["2026-12-06", "today", ["ok", "c2"]],
      ["2026-12-05", "yesterday", ["c1"]],
      ["2026-12-04", null, ["new"]],
    ]);
    expect(groupByDay([], 0)).toEqual([]);
  });
  it("finds when a status was last reached", () => {
    expect(reachedAt(o, "CONFIRMEE")).toBe("2026-12-06T09:00:00.000Z");
    expect(reachedAt(o, "EXPEDIEE")).toBeNull();
  });
});

describe("address copied for the courier", () => {
  const wilaya = { code: 16, nameFr: "Alger", nameAr: "الجزائر", homeFeeDa: 400, deskFeeDa: 300 };
  const commune = { id: 1, nameFr: "Mohammadia", nameAr: "المحمدية", postCode: null };
  it("has one item per line", () => {
    expect(courierAddress({ customerName: " Yasmine B. ", phoneDisplay: "0661 23 45 67", address: "Cité 5 Juillet\nBt 12", commune, wilaya })).toBe(
      "Yasmine B.\n0661 23 45 67\nCité 5 Juillet\nBt 12\nMohammadia\n16 Alger",
    );
  });
  it("skips what is missing (office delivery has no street address)", () => {
    expect(courierAddress({ customerName: "Yasmine", phoneDisplay: "0661 23 45 67", address: null, commune, wilaya })).toBe("Yasmine\n0661 23 45 67\nMohammadia\n16 Alger");
    expect(courierAddress({ customerName: "Yasmine", phoneDisplay: "", address: " ", commune: null, wilaya: null })).toBe("Yasmine");
  });
});
