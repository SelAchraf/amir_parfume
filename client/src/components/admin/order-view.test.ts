import { describe, expect, it } from "vitest";
import type { OrderDetail } from "~/types/admin";
import { callQueue, filterHistory, setEach, groupByDay, historyOf, orderTabs, reachedAt, resolveTab } from "./order-view";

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

describe("callQueue", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const row = (id: string, createdAt: string, extra: Partial<{ calls: number; nextCallAt: string; status: "NOUVELLE" | "CONFIRMEE" }> = {}) => ({ id, createdAt, calls: 0, nextCallAt: null, status: "NOUVELLE" as const, ...extra });
  const ids = (rows: ReturnType<typeof row>[]) => callQueue(rows, "current", now).map((r) => r.id);

  it("puts due callbacks first, then the least called, then the oldest", () => {
    expect(ids([
      row("new", "2026-12-08T10:00:00Z"),
      row("old", "2026-12-07T10:00:00Z"),
      row("unanswered", "2026-12-06T10:00:00Z", { calls: 1 }),
      row("due", "2026-12-08T11:00:00Z", { calls: 2, nextCallAt: "2026-12-08T11:30:00Z" }),
      row("due-longer", "2026-12-08T11:00:00Z", { calls: 1, nextCallAt: "2026-12-08T09:00:00Z" }),
    ])).toEqual(["due-longer", "due", "old", "new", "unanswered"]);
  });

  it("leaves out the current order, later callbacks and settled orders", () => {
    expect(ids([
      row("current", "2026-12-07T10:00:00Z"),
      row("later", "2026-12-07T10:00:00Z", { nextCallAt: "2026-12-08T18:00:00Z" }),
      row("confirmed", "2026-12-07T10:00:00Z", { status: "CONFIRMEE" }),
    ])).toEqual([]);
  });

  it("starts a round of calls from the list with the order due first (« Commencer les appels »)", () => {
    const rows = [row("newest", "2026-12-08T11:00:00Z"), row("due", "2026-12-01T10:00:00Z", { calls: 1, nextCallAt: "2026-12-08T10:00:00Z" })];
    expect(callQueue(rows, "", now)[0]?.id).toBe("due");
  });
});

describe("setEach", () => {
  it("moves each order in turn and names the ones that failed, without stopping", async () => {
    const seen: string[] = [];
    const result = await setEach(
      [{ id: "a", number: "AP-1" }, { id: "b", number: "AP-2" }, { id: "c", number: "AP-3" }],
      async (id) => { seen.push(id); if (id === "b") throw new Error("409"); },
    );
    expect(seen).toEqual(["a", "b", "c"]);
    expect(result).toEqual({ done: 2, failed: ["AP-2"] });
  });
});
