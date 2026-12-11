import type { OrderDetail, OrderRow, OrderStatus } from "~/types/admin";

/** Pure logic of the order page: which tab is shown, who to call next, the history's grouping. */

const time = (iso: string) => new Date(iso).getTime();

/** Reserved stock, editable lines and customer: until the parcel leaves. */
export const HOLDING: readonly OrderStatus[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE"];
/** Calls that can still confirm or cancel; once shipped, the outcome buttons would mean nothing. */
export const CALLABLE: readonly OrderStatus[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE"];

// ───────────── Tabs ─────────────
export type OrderTab = "articles" | "appel" | "historique";

export const orderTabs = (hasCall: boolean): OrderTab[] => (hasCall ? ["articles", "appel", "historique"] : ["articles", "historique"]);

/** `?tab=` wins when that tab exists for this order; otherwise the call when there is one to make, else the items. */
export function resolveTab(param: string | null, hasCall: boolean): OrderTab {
  return orderTabs(hasCall).find((x) => x === param) ?? (hasCall ? "appel" : "articles");
}

// ───────────── Call queue ─────────────
type Waiting = Pick<OrderRow, "id" | "status" | "createdAt" | "calls" | "nextCallAt">;

/**
 * New orders that can be called now, best first: callbacks whose time has come, then the orders called
 * least (an unanswered one goes behind those never tried), then the oldest. Later callbacks are left out.
 */
export function callQueue<T extends Waiting>(rows: T[], currentId: string, now: number): T[] {
  const due = (r: Waiting) => (r.nextCallAt ? time(r.nextCallAt) : Infinity);
  return rows
    .filter((r) => r.id !== currentId && r.status === "NOUVELLE" && (!r.nextCallAt || due(r) <= now))
    .sort((a, b) => Number(!a.nextCallAt) - Number(!b.nextCallAt) || (a.nextCallAt && b.nextCallAt ? due(a) - due(b) : a.calls - b.calls) || time(a.createdAt) - time(b.createdAt));
}

/**
 * One status for several orders, one after the other through the normal status route (each keeps its own
 * history line and audit entry). Returns how many moved and the numbers that did not (UX audit 2026-12).
 */
export async function setEach<T extends { id: string; number: string }>(rows: T[], set: (id: string) => Promise<unknown>) {
  let done = 0;
  const failed: string[] = [];
  for (const r of rows) {
    try {
      await set(r.id);
      done++;
    } catch {
      failed.push(r.number);
    }
  }
  return { done, failed };
}

// ───────────── History ─────────────
type StatusEvent = OrderDetail["statusEvents"][number];
type Call = OrderDetail["callAttempts"][number];
export type HistoryEntry = { kind: "status"; id: string; at: string; event: StatusEvent } | { kind: "call"; id: string; at: string; call: Call };
export type HistoryFilter = "all" | "status" | "call";

export const newestCalls = (o: Pick<OrderDetail, "callAttempts">): Call[] => [...o.callAttempts].sort((a, b) => time(b.createdAt) - time(a.createdAt));

/** Status changes and calls, newest first; the order's creation (no « from » status) always comes last. */
export function historyOf(o: Pick<OrderDetail, "statusEvents" | "callAttempts">): HistoryEntry[] {
  const created = (e: HistoryEntry) => e.kind === "status" && e.event.fromStatus === null;
  return [
    ...o.statusEvents.map((event): HistoryEntry => ({ kind: "status", id: event.id, at: event.createdAt, event })),
    ...o.callAttempts.map((call): HistoryEntry => ({ kind: "call", id: call.id, at: call.createdAt, call })),
  ].sort((a, b) => Number(created(a)) - Number(created(b)) || time(b.at) - time(a.at));
}

export const filterHistory = (entries: HistoryEntry[], filter: HistoryFilter) => (filter === "all" ? entries : entries.filter((e) => e.kind === filter));

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers", year: "numeric", month: "2-digit", day: "2-digit" });
export type HistoryDay = { key: string; at: string; day: "today" | "yesterday" | null; entries: HistoryEntry[] };

/** Consecutive entries of one Algiers day together. Algiers has no DST, so yesterday is 24 h back. */
export function groupByDay(entries: HistoryEntry[], now: number): HistoryDay[] {
  const today = ymd.format(now);
  const yesterday = ymd.format(now - 86_400_000);
  const days: HistoryDay[] = [];
  for (const e of entries) {
    const key = ymd.format(new Date(e.at));
    const last = days.at(-1);
    if (last?.key === key) last.entries.push(e);
    else days.push({ key, at: e.at, day: key === today ? "today" : key === yesterday ? "yesterday" : null, entries: [e] });
  }
  return days;
}

/** When the order last reached a status, from its history. */
export const reachedAt = (o: Pick<OrderDetail, "statusEvents">, status: OrderStatus): string | null =>
  o.statusEvents.filter((e) => e.toStatus === status).sort((a, b) => time(b.createdAt) - time(a.createdAt))[0]?.createdAt ?? null;
