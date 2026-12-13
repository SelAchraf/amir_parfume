import { useState } from "react";
import { useBlocker, useRevalidator } from "react-router";
import type { Route } from "./+types/delivery";
import { delivery } from "~/services/admin";
import { Button, Input, isBadNumber, NumberInput, PageHeader, RowCheck, SaveBar, Select, cx, useLeaveGuard, useToast, NUM_COL, type NumberValue } from "~/components/admin/ui";
import { LIMITS } from "@shared/rules.js";
import type { Wilaya } from "~/types/admin";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { errorMessage } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("delivery.title");

export async function clientLoader() {
  return delivery.list();
}

/** Fees and delays are `null` while left empty and NaN while the text is not a number (NumberInput). */
type Row = Pick<Wilaya, "homeEnabled" | "deskEnabled"> & { homeFeeDa: number | null; deskFeeDa: number | null; delayMinDays: number | null; delayMaxDays: number | null };
const FIELDS: (keyof Row)[] = ["homeFeeDa", "deskFeeDa", "homeEnabled", "deskEnabled", "delayMinDays", "delayMaxDays"];
const rowOf = (w: Wilaya): Row => Object.fromEntries(FIELDS.map((f) => [f, w[f]])) as Row;
/** Accent- and case-insensitive match for the wilaya filter. */
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** A figure the row cannot save: not a number, or empty where it is needed (a fee left empty is not « free »). */
const missing = (n: number | null, needed = true) => isBadNumber(n) || (needed && n === null);
const rowProblem = (r: Row) =>
  missing(r.homeFeeDa, r.homeEnabled) || missing(r.deskFeeDa, r.deskEnabled) || missing(r.delayMinDays) || missing(r.delayMaxDays);
const FIELDS_NUM = ["homeFeeDa", "deskFeeDa", "delayMinDays", "delayMaxDays"] as const;
type Target = "both" | "home" | "desk";
type Op = "set" | "add" | "sub";
const FEES_OF: Record<Target, ("homeFeeDa" | "deskFeeDa")[]> = { both: ["homeFeeDa", "deskFeeDa"], home: ["homeFeeDa"], desk: ["deskFeeDa"] };
const badDelayOf = (r: Row) => r.delayMinDays !== null && r.delayMaxDays !== null && r.delayMinDays > r.delayMaxDays;

export default function Delivery({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const toast = useToast();
  const { t, pick } = useAdminI18n();
  const revalidator = useRevalidator();
  const [edits, setEdits] = useState<Record<number, Row>>({});
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  // Bulk change (D-093): written into the table as unsaved edits, so every row can be checked before « Enregistrer ».
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState<Target>("both");
  const [op, setOp] = useState<Op>("set");
  const [amount, setAmount] = useState<NumberValue>(null);
  const [bulkError, setBulkError] = useState<string>();
  const [applied, setApplied] = useState<string>();

  const row = (w: Wilaya): Row => edits[w.code] ?? rowOf(w);
  const dirtyCodes = Object.keys(edits).map(Number).filter((c) => {
    const w = items.find((x) => x.code === c);
    return w && FIELDS.some((f) => edits[c]?.[f] !== w[f]);
  });
  const set = (w: Wilaya, patch: Partial<Row>) => setEdits((e) => ({ ...e, [w.code]: { ...row(w), ...patch } }));
  const visible = items.filter((w) => !query || String(w.code) === query.trim() || fold(`${w.nameFr} ${w.nameAr}`).includes(fold(query)));

  const allVisible = visible.length > 0 && visible.every((w) => selected.has(w.code));
  const toggle = (code: number) => setSelected((s) => { const n = new Set(s); if (n.has(code)) n.delete(code); else n.add(code); return n; });
  const toggleVisible = () => setSelected((s) => {
    const n = new Set(s);
    for (const w of visible) if (allVisible) n.delete(w.code); else n.add(w.code);
    return n;
  });

  const applyBulk = () => {
    setApplied(undefined);
    if (amount === null || isBadNumber(amount)) return setBulkError(t(amount === null ? "errors.REQUIRED" : "errors.NUMBER_FORMAT"));
    const fees = FEES_OF[target];
    const chosen = items.filter((w) => selected.has(w.code));
    const next: Record<number, Row> = {};
    for (const w of chosen) {
      const r = row(w);
      const patch: Partial<Row> = {};
      for (const f of fees) {
        const base = r[f] === null || isBadNumber(r[f]) ? w[f] : (r[f] as number);
        const v = op === "set" ? amount : op === "add" ? base + amount : base - amount;
        // Said, never clamped: a fee under 0 or over the cap would not be what the owner asked for.
        if (v < 0) return setBulkError(t("delivery.belowZero", { name: pick(w.nameFr, w.nameAr) }));
        if (v > LIMITS.feeMax) return setBulkError(t("errors.TOO_BIG", { max: LIMITS.feeMax }));
        patch[f] = v;
      }
      next[w.code] = { ...r, ...patch };
    }
    setBulkError(undefined);
    setEdits((e) => ({ ...e, ...next }));
    setApplied(t("delivery.applied", { count: chosen.length }));
  };

  // Leaving with unsaved fees asks first.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyCodes.length > 0 && currentLocation.pathname !== nextLocation.pathname);
  useLeaveGuard(blocker, t("delivery.leave"));

  const saveAll = async () => {
    // The row says what is wrong; a toast here would cover the save bar.
    const bad = dirtyCodes.find((c) => edits[c] && (rowProblem(edits[c]) || badDelayOf(edits[c])));
    if (bad !== undefined) {
      setQuery("");
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>(`#row-${bad} [aria-invalid="true"], #delay-${bad}`);
        field?.scrollIntoView({ block: "center" });
        field?.focus({ preventScroll: true });
      });
      return;
    }
    setBusy(true);
    try {
      // One request: the server saves every row or none, so a refusal never leaves half of the table saved.
      const rows = dirtyCodes.flatMap((code) => {
        const r = edits[code];
        if (!r) return [];
        const w = items.find((x) => x.code === code);
        return [{
          code, homeEnabled: r.homeEnabled, deskEnabled: r.deskEnabled,
          homeFeeDa: r.homeFeeDa ?? w?.homeFeeDa ?? 0, deskFeeDa: r.deskFeeDa ?? w?.deskFeeDa ?? 0,
          delayMinDays: r.delayMinDays ?? 0, delayMaxDays: r.delayMaxDays ?? 0,
        }];
      });
      await delivery.save(rows);
      toast("success", t("delivery.saved", { count: dirtyCodes.length }));
      setEdits({});
      setApplied(undefined);
      void revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
      void revalidator.revalidate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={t("delivery.title")}
        description={t("delivery.intro")}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("delivery.filterPlaceholder")} aria-label={t("delivery.filter")} className="max-w-64" />
        {selected.size > 0 && (
          <div role="group" aria-label={t("delivery.bulk")} className="bg-accent-fond border-accent/30 text-encre flex flex-wrap items-center gap-2 rounded-xs border px-3 py-1.5 text-sm">
            <span className="font-semibold">{t("delivery.selected", { count: selected.size })}</span>
            <Select size="sm" className="w-auto" aria-label={t("delivery.target")} value={target} onChange={(e) => setTarget(e.target.value as Target)}>
              <option value="both">{t("delivery.targetBoth")}</option>
              <option value="home">{t("delivery.f.homeFeeDa")}</option>
              <option value="desk">{t("delivery.f.deskFeeDa")}</option>
            </Select>
            <Select size="sm" className="w-auto" aria-label={t("delivery.op")} value={op} onChange={(e) => setOp(e.target.value as Op)}>
              <option value="set">{t("delivery.set")}</option>
              <option value="add">{t("delivery.opAdd")}</option>
              <option value="sub">{t("delivery.opSub")}</option>
            </Select>
            <NumberInput quiet value={amount} onValue={(n) => { setAmount(n); setBulkError(undefined); }}
              aria-label={t("delivery.amount")} aria-invalid={!!bulkError || undefined} aria-describedby={bulkError ? "bulk-error" : undefined}
              onKeyDown={(e) => { if (e.key === "Enter") applyBulk(); }} className="h-8 w-24 text-end" />
            <Button size="sm" onClick={applyBulk}>{t("common.apply")}</Button>
            <button type="button" className="text-encre-2 hover:text-encre ms-1 min-h-8 text-xs underline" onClick={() => { setSelected(new Set()); setBulkError(undefined); setApplied(undefined); }}>{t("delivery.unselect")}</button>
            {bulkError && <span id="bulk-error" role="alert" className="text-alerte basis-full text-xs font-medium">{bulkError}</span>}
            {applied && <span role="status" className="text-encre-2 basis-full text-xs">{applied}</span>}
          </div>
        )}
      </div>

      <div className="border-trait bg-nacre scroll-cue-x overflow-x-auto rounded-xs border xl:overflow-visible">
        <table className="w-full min-w-215 text-sm">
          <thead className="bg-nacre text-encre-2 text-xs shadow-[inset_0_-1px_0_var(--color-trait)] xl:sticky xl:top-0 xl:z-10">
            <tr>
              <th className="w-10 ps-1">
                <RowCheck checked={allVisible} onChange={toggleVisible} label={t("delivery.selectAll")} />
              </th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("orders.wilaya")}</th>
              <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("delivery.col.home")}</th>
              <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("delivery.col.desk")}</th>
              <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("delivery.col.delay")}</th>
              <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("orders.title")}</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {visible.map((w) => {
              const r = row(w);
              const dirty = dirtyCodes.includes(w.code);
              const badDelay = badDelayOf(r);
              const name = pick(w.nameFr, w.nameAr);
              return (
                <tr key={w.code} id={`row-${w.code}`} className={cx(dirty && "bg-avis-fond/60", !dirty && selected.has(w.code) && "bg-accent-fond")}>
                  <td className="ps-1">
                    <RowCheck checked={selected.has(w.code)} onChange={() => toggle(w.code)} label={t("delivery.select", { name })} />
                  </td>
                  <td className="px-3 py-0.5">
                    <span className="num text-encre-2 inline-block w-7">{w.code}</span>
                    <span className="font-semibold">{name}</span>
                    {/* A fee or a delay that cannot be saved: said once for the row (the cells are too narrow). */}
                    {rowProblem(r) && <span role="alert" className="text-alerte block pb-1 text-xs font-medium">{t(FIELDS_NUM.some((f) => isBadNumber(r[f])) ? "errors.NUMBER_FORMAT" : "delivery.emptyRow")}</span>}
                  </td>
                  {(["home", "desk"] as const).map((m) => {
                    const fee = m === "home" ? "homeFeeDa" : "deskFeeDa";
                    const on = m === "home" ? "homeEnabled" : "deskEnabled";
                    return (
                      <td key={m} className="px-3 py-0.5">
                        <span className="flex items-center justify-end">
                          <RowCheck checked={r[on]} onChange={(e) => set(w, { [on]: e.target.checked })} label={t(m === "home" ? "delivery.homeOn" : "delivery.deskOn", { name })} />
                          <NumberInput quiet value={r[fee]} max={LIMITS.feeMax} disabled={!r[on]} onValue={(n) => set(w, { [fee]: n })}
                            aria-invalid={(r[on] && r[fee] === null) || undefined}
                            aria-label={t(m === "home" ? "delivery.homeFee" : "delivery.deskFee", { name })} className="h-8 w-24 text-end pointer-coarse:h-10" />
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-0.5">
                    <span className="flex items-center justify-end gap-1">
                      <NumberInput quiet id={`delay-${w.code}`} aria-describedby={badDelay ? `delay-${w.code}-err` : undefined} max={30} value={r.delayMinDays} onValue={(n) => set(w, { delayMinDays: n })} aria-label={t("delivery.minOf", { name })} aria-invalid={badDelay || r.delayMinDays === null || undefined} className="pointer-coarse:h-10 h-8 w-14 text-end" />
                      <span className="text-encre-2">–</span>
                      <NumberInput quiet max={30} value={r.delayMaxDays} onValue={(n) => set(w, { delayMaxDays: n })} aria-label={t("delivery.maxOf", { name })} aria-invalid={badDelay || r.delayMaxDays === null || undefined} className="h-8 w-14 text-end pointer-coarse:h-10" />
                    </span>
                    {badDelay && <span id={`delay-${w.code}-err`} className="text-alerte block pb-1 text-end text-xs font-medium">{t("delivery.badDelayRow")}</span>}
                  </td>
                  <td className={cx(NUM_COL, "num text-encre-2 px-3 py-0.5")}>{w._count.orders || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {dirtyCodes.length > 0 && (
        <SaveBar>
          <Button variant="ghost" disabled={busy} onClick={() => { setEdits({}); setApplied(undefined); }}>{t("common.cancel")}</Button>
          <Button variant="primary" busy={busy} onClick={saveAll}>{t("delivery.saveCount", { count: dirtyCodes.length })}</Button>
        </SaveBar>
      )}
    </div>
  );
}
