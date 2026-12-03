import { useEffect, useState } from "react";
import { useBlocker, useRevalidator } from "react-router";
import type { Route } from "./+types/delivery";
import { delivery, toApiError } from "~/services/admin";
import { Button, Input, PageHeader, Select, cx, useToast } from "~/components/admin/ui";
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
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState({ field: "homeFeeDa", mode: "set", value: "" });

  const row = (w: Wilaya): Row => edits[w.code] ?? rowOf(w);
  const dirtyCodes = Object.keys(edits).map(Number).filter((c) => {
    const w = items.find((x) => x.code === c);
    return w && FIELDS.some((f) => edits[c]?.[f] !== w[f]);
  });
  const set = (w: Wilaya, patch: Partial<Row>) => setEdits((e) => ({ ...e, [w.code]: { ...row(w), ...patch } }));
  const visible = items.filter((w) => !query || String(w.code) === query.trim() || fold(`${w.nameFr} ${w.nameAr}`).includes(fold(query)));
  const allVisible = visible.length > 0 && visible.every((w) => selected.has(w.code));

  // Leaving with unsaved fees asks first.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyCodes.length > 0 && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(t("delivery.leave"))) blocker.proceed();
    else blocker.reset();
  }, [blocker, t]);

  const saveAll = async () => {
    setBusy(true);
    try {
      for (const code of dirtyCodes) {
        const w = items.find((x) => x.code === code);
        const r = edits[code];
        if (!w || !r) continue;
        if (r.delayMinDays > r.delayMaxDays) throw new Error(t("delivery.badDelay", { name: pick(w.nameFr, w.nameAr) }));
        await delivery.update(code, r);
      }
      toast("success", t("delivery.saved", { count: dirtyCodes.length }));
      setEdits({});
      void revalidator.revalidate();
    } catch (err) {
      toast("error", err instanceof Error && !("isAxiosError" in err) ? err.message : toApiError(err).message);
      void revalidator.revalidate();
    } finally {
      setBusy(false);
    }
  };

  const applyBulk = async () => {
    const codes = [...selected];
    if (!codes.length) return;
    const v = bulk.value;
    let body: Parameters<typeof delivery.bulk>[0];
    if (bulk.field === "homeEnabled" || bulk.field === "deskEnabled") body = { codes, set: { [bulk.field]: v === "on" } };
    else if (bulk.mode === "adjust") body = { codes, adjust: bulk.field === "homeFeeDa" ? { homeDa: Math.trunc(Number(v)) } : { deskDa: Math.trunc(Number(v)) } };
    else body = { codes, set: { [bulk.field]: int(v) } };
    setBusy(true);
    try {
      const r = await delivery.bulk(body);
      toast("success", t("delivery.bulkDone", { count: r.updated }));
      setEdits({});
      setSelected(new Set());
      void revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      toast("error", e.details?.[0]?.message ?? e.message);
    } finally {
      setBusy(false);
    }
  };
  const isToggle = bulk.field === "homeEnabled" || bulk.field === "deskEnabled";

  return (
    <div>
      <PageHeader
        title={t("delivery.title")}
        description={t("delivery.intro")}
        actions={
          <Button variant="primary" busy={busy} pristine={!dirtyCodes.length} onClick={saveAll}>
            {dirtyCodes.length ? t("delivery.saveCount", { count: dirtyCodes.length }) : t("delivery.noChange")}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("delivery.filterPlaceholder")} aria-label={t("delivery.filter")} className="max-w-64" />
        {selected.size > 0 && (
          <div className="bg-accent-fond border-accent/30 text-encre flex flex-wrap items-center gap-2 rounded-xs border px-3 py-1.5 text-sm" role="region" aria-label={t("delivery.bulk")}>
            <span className="num font-semibold">{t("delivery.selected", { count: selected.size })}</span>
            <Select size="sm" className="w-auto" aria-label={t("delivery.field")} value={bulk.field} onChange={(e) => setBulk({ ...bulk, field: e.target.value, value: "" })}>
              <option value="homeFeeDa">{t("delivery.f.homeFeeDa")}</option>
              <option value="deskFeeDa">{t("delivery.f.deskFeeDa")}</option>
              <option value="homeEnabled">{t("delivery.f.homeEnabled")}</option>
              <option value="deskEnabled">{t("delivery.f.deskEnabled")}</option>
              <option value="delayMinDays">{t("delivery.f.delayMinDays")}</option>
              <option value="delayMaxDays">{t("delivery.f.delayMaxDays")}</option>
            </Select>
            {isToggle ? (
              <Select size="sm" className="w-auto" aria-label={t("delivery.value")} value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })}>
                <option value="">{t("order.customer.choose")}</option>
                <option value="on">{t("totp.enable")}</option>
                <option value="off">{t("users.deactivate")}</option>
              </Select>
            ) : (
              <>
                {(bulk.field === "homeFeeDa" || bulk.field === "deskFeeDa") && (
                  <Select size="sm" className="w-auto" aria-label={t("delivery.op")} value={bulk.mode} onChange={(e) => setBulk({ ...bulk, mode: e.target.value })}>
                    <option value="set">{t("delivery.set")}</option>
                    <option value="adjust">{t("delivery.adjust")}</option>
                  </Select>
                )}
                <Input type="number" className="num h-8 w-24 px-2.5 text-[13px]" aria-label={t("delivery.value")} value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })} />
              </>
            )}
            <Button size="sm" busy={busy} disabled={bulk.value === "" || dirtyCodes.length > 0} title={dirtyCodes.length ? t("delivery.saveFirst") : undefined} onClick={applyBulk}>{t("common.apply")}</Button>
            <button type="button" className="text-encre-2 hover:text-encre ms-1 min-h-8 text-xs underline" onClick={() => setSelected(new Set())}>{t("common.cancel")}</button>
          </div>
        )}
      </div>

      <div className="border-trait bg-nacre overflow-x-auto rounded-xs border">
        <table className="w-full min-w-215 text-sm">
          <thead className="border-trait text-encre-2 border-b text-xs">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input type="checkbox" className="accent-accent size-4" checked={allVisible} aria-label={t("delivery.selectAll")}
                  onChange={() => setSelected(allVisible ? new Set() : new Set([...selected, ...visible.map((w) => w.code)]))} />
              </th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("orders.wilaya")}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{t("delivery.col.home")}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{t("delivery.col.desk")}</th>
              <th className="px-3 py-2.5 text-center font-semibold">{t("delivery.col.delay")}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{t("orders.title")}</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {visible.map((w) => {
              const r = row(w);
              const dirty = dirtyCodes.includes(w.code);
              const badDelay = r.delayMinDays > r.delayMaxDays;
              const name = pick(w.nameFr, w.nameAr);
              return (
                <tr key={w.code} className={cx(dirty && "bg-avis-fond/60", selected.has(w.code) && "bg-accent-fond")}>
                  <td className="px-3 py-1.5">
                    <input type="checkbox" className="accent-accent size-4" checked={selected.has(w.code)} aria-label={t("delivery.select", { name })}
                      onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(w.code)) n.delete(w.code); else n.add(w.code); return n; })} />
                  </td>
                  <td className="px-3 py-1.5">
                    <span className="num text-encre-2 inline-block w-7">{w.code}</span>
                    <span className="font-semibold">{name}</span>
                  </td>
                  {(["home", "desk"] as const).map((m) => {
                    const fee = m === "home" ? "homeFeeDa" : "deskFeeDa";
                    const on = m === "home" ? "homeEnabled" : "deskEnabled";
                    return (
                      <td key={m} className="px-3 py-1.5">
                        <span className="flex items-center justify-end gap-2">
                          <input type="checkbox" className="accent-accent size-4" checked={r[on]} onChange={(e) => set(w, { [on]: e.target.checked })}
                            aria-label={t(m === "home" ? "delivery.homeOn" : "delivery.deskOn", { name })} />
                          <Input type="number" min={0} step={50} value={r[fee]} disabled={!r[on]} onChange={(e) => set(w, { [fee]: int(e.target.value) })}
                            aria-label={t(m === "home" ? "delivery.homeFee" : "delivery.deskFee", { name })} className="num h-8 w-24 text-end" />
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-1.5">
                    <span className="flex items-center justify-center gap-1">
                      <Input type="number" min={0} max={30} value={r.delayMinDays} onChange={(e) => set(w, { delayMinDays: int(e.target.value) })} aria-label={t("delivery.minOf", { name })} aria-invalid={badDelay || undefined} className="num h-8 w-14 text-end" />
                      <span className="text-encre-2">–</span>
                      <Input type="number" min={0} max={30} value={r.delayMaxDays} onChange={(e) => set(w, { delayMaxDays: int(e.target.value) })} aria-label={t("delivery.maxOf", { name })} aria-invalid={badDelay || undefined} className="num h-8 w-14 text-end" />
                    </span>
                  </td>
                  <td className="num text-encre-2 px-3 py-1.5 text-end">{w._count.orders || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-encre-2 mt-3 max-w-[56ch] text-xs">
        {t("delivery.footnote")}
      </p>
    </div>
  );
}
