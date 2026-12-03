import { useEffect, useState } from "react";
import { useBlocker, useRevalidator } from "react-router";
import type { Route } from "./+types/delivery";
import { delivery, toApiError } from "~/services/admin";
import { Button, Input, PageHeader, cx, useToast } from "~/components/admin/ui";
import type { Wilaya } from "~/types/admin";

export const meta: Route.MetaFunction = () => [{ title: "Frais de livraison — Amir Parfume" }];

export async function clientLoader() {
  return delivery.list();
}

type Row = Pick<Wilaya, "homeFeeDa" | "deskFeeDa" | "homeEnabled" | "deskEnabled" | "delayMinDays" | "delayMaxDays">;
const FIELDS: (keyof Row)[] = ["homeFeeDa", "deskFeeDa", "homeEnabled", "deskEnabled", "delayMinDays", "delayMaxDays"];
const pick = (w: Wilaya): Row => Object.fromEntries(FIELDS.map((f) => [f, w[f]])) as Row;
/** Accent- and case-insensitive match for the wilaya filter. */
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const int = (s: string) => Math.max(0, Math.trunc(Number(s) || 0));

export default function Delivery({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const toast = useToast();
  const revalidator = useRevalidator();
  const [edits, setEdits] = useState<Record<number, Row>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState({ field: "homeFeeDa", mode: "set", value: "" });

  const row = (w: Wilaya): Row => edits[w.code] ?? pick(w);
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
    if (window.confirm("Des frais modifiés ne sont pas enregistrés. Quitter quand même ?")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  const saveAll = async () => {
    setBusy(true);
    try {
      for (const code of dirtyCodes) {
        const w = items.find((x) => x.code === code);
        const r = edits[code];
        if (!w || !r) continue;
        if (r.delayMinDays > r.delayMaxDays) throw new Error(`${w.nameFr} : le délai minimum dépasse le maximum.`);
        await delivery.update(code, r);
      }
      toast("success", `${dirtyCodes.length} wilaya(s) enregistrée(s).`);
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
      toast("success", `${r.updated} wilaya(s) mises à jour.`);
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
        title="Frais de livraison"
        description="Tarifs affichés au client avant la commande et appliqués par le serveur. Les modifications sont visibles immédiatement sur le site."
        actions={
          <Button variant="primary" busy={busy} disabled={!dirtyCodes.length} onClick={saveAll}>
            {dirtyCodes.length ? `Enregistrer ${dirtyCodes.length} modification(s)` : "Aucune modification"}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Wilaya ou code" aria-label="Filtrer les wilayas" className="max-w-64" />
        {selected.size > 0 && (
          <div className="bg-accent-fond border-accent/30 text-encre flex flex-wrap items-center gap-2 rounded-xs border px-3 py-1.5 text-sm" role="region" aria-label="Modification groupée">
            <span className="num font-semibold">{selected.size} sélectionnée(s)</span>
            <select className="border-trait-fort bg-nacre text-encre h-8 rounded-xs border px-2 text-sm" aria-label="Champ" value={bulk.field} onChange={(e) => setBulk({ ...bulk, field: e.target.value, value: "" })}>
              <option value="homeFeeDa">Tarif domicile</option>
              <option value="deskFeeDa">Tarif stop-desk</option>
              <option value="homeEnabled">Domicile disponible</option>
              <option value="deskEnabled">Stop-desk disponible</option>
              <option value="delayMinDays">Délai minimum</option>
              <option value="delayMaxDays">Délai maximum</option>
            </select>
            {isToggle ? (
              <select className="border-trait-fort bg-nacre text-encre h-8 rounded-xs border px-2 text-sm" aria-label="Valeur" value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })}>
                <option value="">Choisir…</option>
                <option value="on">Activer</option>
                <option value="off">Désactiver</option>
              </select>
            ) : (
              <>
                {(bulk.field === "homeFeeDa" || bulk.field === "deskFeeDa") && (
                  <select className="border-trait-fort bg-nacre text-encre h-8 rounded-xs border px-2 text-sm" aria-label="Opération" value={bulk.mode} onChange={(e) => setBulk({ ...bulk, mode: e.target.value })}>
                    <option value="set">Fixer à</option>
                    <option value="adjust">Ajouter (± DA)</option>
                  </select>
                )}
                <input type="number" className="num border-trait-fort bg-nacre text-encre h-8 w-24 rounded-xs border px-2 text-sm" aria-label="Valeur" value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })} />
              </>
            )}
            <Button size="sm" busy={busy} disabled={bulk.value === "" || dirtyCodes.length > 0} title={dirtyCodes.length ? "Enregistrez d’abord les modifications en cours" : undefined} onClick={applyBulk}>Appliquer</Button>
            <button type="button" className="text-encre-2 hover:text-encre ms-1 min-h-8 text-xs underline" onClick={() => setSelected(new Set())}>Annuler</button>
          </div>
        )}
      </div>

      <div className="border-trait bg-nacre overflow-x-auto rounded-xs border">
        <table className="w-full min-w-215 text-sm">
          <thead className="border-trait text-encre-2 border-b text-xs">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input type="checkbox" className="accent-accent size-4" checked={allVisible} aria-label="Tout sélectionner"
                  onChange={() => setSelected(allVisible ? new Set() : new Set([...selected, ...visible.map((w) => w.code)]))} />
              </th>
              <th className="px-3 py-2.5 text-start font-semibold">Wilaya</th>
              <th className="px-3 py-2.5 text-end font-semibold">Domicile (DA)</th>
              <th className="px-3 py-2.5 text-end font-semibold">Stop-desk (DA)</th>
              <th className="px-3 py-2.5 text-center font-semibold">Délai (jours)</th>
              <th className="px-3 py-2.5 text-end font-semibold">Commandes</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {visible.map((w) => {
              const r = row(w);
              const dirty = dirtyCodes.includes(w.code);
              const badDelay = r.delayMinDays > r.delayMaxDays;
              return (
                <tr key={w.code} className={cx(dirty && "bg-avis-fond/60", selected.has(w.code) && "bg-accent-fond")}>
                  <td className="px-3 py-1.5">
                    <input type="checkbox" className="accent-accent size-4" checked={selected.has(w.code)} aria-label={`Sélectionner ${w.nameFr}`}
                      onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(w.code)) n.delete(w.code); else n.add(w.code); return n; })} />
                  </td>
                  <td className="px-3 py-1.5">
                    <span className="num text-encre-2 inline-block w-7">{w.code}</span>
                    <span className="font-semibold">{w.nameFr}</span> <span className="text-encre-2" lang="ar" dir="rtl">{w.nameAr}</span>
                  </td>
                  {(["home", "desk"] as const).map((m) => {
                    const fee = m === "home" ? "homeFeeDa" : "deskFeeDa";
                    const on = m === "home" ? "homeEnabled" : "deskEnabled";
                    return (
                      <td key={m} className="px-3 py-1.5">
                        <span className="flex items-center justify-end gap-2">
                          <input type="checkbox" className="accent-accent size-4" checked={r[on]} onChange={(e) => set(w, { [on]: e.target.checked })}
                            aria-label={`${m === "home" ? "Domicile" : "Stop-desk"} disponible à ${w.nameFr}`} />
                          <Input type="number" min={0} step={50} value={r[fee]} disabled={!r[on]} onChange={(e) => set(w, { [fee]: int(e.target.value) })}
                            aria-label={`Tarif ${m === "home" ? "domicile" : "stop-desk"} ${w.nameFr}`} className="num h-8 w-24 text-end" />
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-1.5">
                    <span className="flex items-center justify-center gap-1">
                      <Input type="number" min={0} max={30} value={r.delayMinDays} onChange={(e) => set(w, { delayMinDays: int(e.target.value) })} aria-label={`Délai minimum ${w.nameFr}`} aria-invalid={badDelay || undefined} className="num h-8 w-14 text-end" />
                      <span className="text-encre-2">–</span>
                      <Input type="number" min={0} max={30} value={r.delayMaxDays} onChange={(e) => set(w, { delayMaxDays: int(e.target.value) })} aria-label={`Délai maximum ${w.nameFr}`} aria-invalid={badDelay || undefined} className="num h-8 w-14 text-end" />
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
        Décocher une case retire ce mode de livraison pour la wilaya : le client ne peut plus le choisir. Les wilayas 59 à 69 n’existent pour les transporteurs qu’à partir du 1er janvier 2027 (D-023).
      </p>
    </div>
  );
}
