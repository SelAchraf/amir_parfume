import { useState } from "react";
import { useBlocker, useRevalidator } from "react-router";
import type { Route } from "./+types/delivery";
import { delivery, toApiError } from "~/services/admin";
import { Button, Input, PageHeader, RowCheck, SaveBar, cx, useLeaveGuard, useToast, NUM_COL } from "~/components/admin/ui";
import type { Wilaya } from "~/types/admin";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";

export const meta: Route.MetaFunction = () => adminTitle("delivery.title");

export async function clientLoader() {
  return delivery.list();
}

type Row = Pick<Wilaya, "homeFeeDa" | "deskFeeDa" | "homeEnabled" | "deskEnabled" | "delayMinDays" | "delayMaxDays">;
const FIELDS: (keyof Row)[] = ["homeFeeDa", "deskFeeDa", "homeEnabled", "deskEnabled", "delayMinDays", "delayMaxDays"];
const rowOf = (w: Wilaya): Row => Object.fromEntries(FIELDS.map((f) => [f, w[f]])) as Row;
/** Accent- and case-insensitive match for the wilaya filter. */
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const int = (s: string) => Math.max(0, Math.trunc(Number(s) || 0));

export default function Delivery({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const toast = useToast();
  const { t, pick } = useAdminI18n();
  const revalidator = useRevalidator();
  const [edits, setEdits] = useState<Record<number, Row>>({});
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const row = (w: Wilaya): Row => edits[w.code] ?? rowOf(w);
  const dirtyCodes = Object.keys(edits).map(Number).filter((c) => {
    const w = items.find((x) => x.code === c);
    return w && FIELDS.some((f) => edits[c]?.[f] !== w[f]);
  });
  const set = (w: Wilaya, patch: Partial<Row>) => setEdits((e) => ({ ...e, [w.code]: { ...row(w), ...patch } }));
  const visible = items.filter((w) => !query || String(w.code) === query.trim() || fold(`${w.nameFr} ${w.nameAr}`).includes(fold(query)));

  // Leaving with unsaved fees asks first.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyCodes.length > 0 && currentLocation.pathname !== nextLocation.pathname);
  useLeaveGuard(blocker, t("delivery.leave"));

  const saveAll = async () => {
    // Checked before the first write, so a wrong delay never leaves half of the wilayas saved.
    const bad = dirtyCodes.find((c) => edits[c] && edits[c].delayMinDays > edits[c].delayMaxDays);
    if (bad !== undefined) {
      // The row says what is wrong; a toast here would cover the save bar.
      setQuery("");
      requestAnimationFrame(() => {
        const field = document.getElementById(`delay-${bad}`);
        field?.scrollIntoView({ block: "center" });
        field?.focus({ preventScroll: true });
      });
      return;
    }
    setBusy(true);
    try {
      for (const code of dirtyCodes) {
        const w = items.find((x) => x.code === code);
        const r = edits[code];
        if (!w || !r) continue;
        await delivery.update(code, r);
      }
      toast("success", t("delivery.saved", { count: dirtyCodes.length }));
      setEdits({});
      void revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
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
      </div>

      <div className="border-trait bg-nacre scroll-cue-x overflow-x-auto rounded-xs border xl:overflow-visible">
        <table className="w-full min-w-215 text-sm">
          <thead className="bg-nacre text-encre-2 text-xs shadow-[inset_0_-1px_0_var(--color-trait)] xl:sticky xl:top-0 xl:z-10">
            <tr>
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
              const badDelay = r.delayMinDays > r.delayMaxDays;
              const name = pick(w.nameFr, w.nameAr);
              return (
                <tr key={w.code} className={cx(dirty && "bg-avis-fond/60")}>
                  <td className="px-3 py-0.5">
                    <span className="num text-encre-2 inline-block w-7">{w.code}</span>
                    <span className="font-semibold">{name}</span>
                  </td>
                  {(["home", "desk"] as const).map((m) => {
                    const fee = m === "home" ? "homeFeeDa" : "deskFeeDa";
                    const on = m === "home" ? "homeEnabled" : "deskEnabled";
                    return (
                      <td key={m} className="px-3 py-0.5">
                        <span className="flex items-center justify-end">
                          <RowCheck checked={r[on]} onChange={(e) => set(w, { [on]: e.target.checked })} label={t(m === "home" ? "delivery.homeOn" : "delivery.deskOn", { name })} />
                          <Input type="number" min={0} step={50} value={r[fee]} disabled={!r[on]} onChange={(e) => set(w, { [fee]: int(e.target.value) })}
                            inputMode="numeric" aria-label={t(m === "home" ? "delivery.homeFee" : "delivery.deskFee", { name })} className="num h-8 w-24 text-end pointer-coarse:h-10" />
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-0.5">
                    <span className="flex items-center justify-end gap-1">
                      <Input id={`delay-${w.code}`} aria-describedby={badDelay ? `delay-${w.code}-err` : undefined} type="number" min={0} max={30} value={r.delayMinDays} onChange={(e) => set(w, { delayMinDays: int(e.target.value) })} inputMode="numeric" aria-label={t("delivery.minOf", { name })} aria-invalid={badDelay || undefined} className="num pointer-coarse:h-10 h-8 w-14 text-end" />
                      <span className="text-encre-2">–</span>
                      <Input type="number" min={0} max={30} value={r.delayMaxDays} onChange={(e) => set(w, { delayMaxDays: int(e.target.value) })} inputMode="numeric" aria-label={t("delivery.maxOf", { name })} aria-invalid={badDelay || undefined} className="num h-8 w-14 text-end pointer-coarse:h-10" />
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
          <Button variant="ghost" disabled={busy} onClick={() => setEdits({})}>{t("common.cancel")}</Button>
          <Button variant="primary" busy={busy} onClick={saveAll}>{t("delivery.saveCount", { count: dirtyCodes.length })}</Button>
        </SaveBar>
      )}
    </div>
  );
}
