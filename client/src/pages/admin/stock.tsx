import { useEffect, useState } from "react";
import { Form, Link, useNavigation, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/stock";
import { catalog, stock, toApiError } from "~/services/admin";
import { Badge, Button, EmptyState, ErrorNote, Field, Input, PageHeader, Select, Sheet, cx, useToast } from "~/components/admin/ui";
import { STOCK_REASONS, formatShort } from "~/components/admin/labels";
import type { StockMovement, StockReason, StockRow } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => [{ title: "Stock — Amir Parfume" }];

const FILTERS = ["q", "filter", "categoryId", "sort", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, categories] = await Promise.all([stock.list({ ...params, pageSize: 50 }), catalog.categories()]);
  return { list, categories };
}

const TABS = [
  ["all", "Toutes les contenances"],
  ["low", "Stock bas"],
  ["out", "En rupture"],
  ["reserved", "Réservées"],
] as const;

export default function Stock({ loaderData }: Route.ComponentProps) {
  const { list, categories } = loaderData;
  const [params, setParams] = useSearchParams();
  const navigation = useNavigation();
  const can = useCan();
  const writable = can("stock:write");
  const [adjusting, setAdjusting] = useState<StockRow | null>(null);
  const [history, setHistory] = useState<{ row: StockRow | null } | null>(null);
  const loading = navigation.state === "loading" && navigation.location.pathname === "/admin/stock";
  const filter = params.get("filter") ?? "all";

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { preventScrollReset: true });
  };

  return (
    <div>
      <PageHeader
        title="Stock"
        description={
          <span className="num">
            {list.counts.units} unité(s) en boutique · {list.counts.reserved} réservée(s) par des commandes en cours
          </span>
        }
        actions={
          <>
            <Button onClick={() => setHistory({ row: null })}>Tous les mouvements</Button>
            {can("catalog:write") && (
              <Link to="/admin/stock/import" className="border-trait-fort bg-blanc text-encre hover:border-encre inline-flex h-10 items-center rounded-xs border px-4 text-sm font-semibold no-underline">
                Importer des produits (CSV)
              </Link>
            )}
          </>
        }
      />

      <nav aria-label="Filtre de stock" className="border-trait mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map(([k, label]) => {
          const n = k === "all" ? list.counts.all : k === "low" ? list.counts.low : k === "out" ? list.counts.out : null;
          return (
            <button
              key={k}
              type="button"
              aria-current={filter === k ? "page" : undefined}
              onClick={() => setParam("filter", k === "all" ? "" : k)}
              className={cx("-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap", filter === k ? "border-encre font-semibold" : "text-encre-2 hover:text-encre border-transparent")}
            >
              {label} {n !== null && <span className={cx("num text-xs", k !== "all" && n > 0 ? "text-alerte font-semibold" : "text-encre-2")}>{n}</span>}
            </button>
          );
        })}
      </nav>

      <Form
        role="search"
        className="mb-4 grid gap-2 sm:grid-cols-[minmax(240px,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
        onSubmit={(e) => {
          e.preventDefault();
          setParam("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <Input name="q" type="search" placeholder="Nom, marque, SKU ou scanner un code-barres" defaultValue={params.get("q") ?? ""} aria-label="Rechercher une contenance" />
        <Select aria-label="Catégorie" value={params.get("categoryId") ?? ""} onChange={(e) => setParam("categoryId", e.target.value)}>
          <option value="">Toutes catégories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.nameFr}</option>)}
        </Select>
        <Select aria-label="Tri" value={params.get("sort") ?? "name"} onChange={(e) => setParam("sort", e.target.value)}>
          <option value="name">Nom A → Z</option>
          <option value="available">Disponible, du plus bas</option>
        </Select>
      </Form>

      <div className={cx("border-trait bg-blanc overflow-x-auto rounded-xs border transition-opacity", loading && "opacity-60")}>
        {list.items.length === 0 ? (
          <EmptyState
            title={filter === "all" && !params.get("q") ? "Aucune contenance au catalogue" : "Rien à signaler pour ce filtre"}
            body={filter === "low" || filter === "out" ? "Toutes les contenances sont au-dessus de leur seuil d’alerte." : "Retirez un filtre ou cherchez autrement."}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">Produit</th>
                <th className="px-3 py-2.5 text-start font-semibold">SKU · code-barres</th>
                <th className="px-3 py-2.5 text-end font-semibold">En stock</th>
                <th className="px-3 py-2.5 text-end font-semibold">Réservé</th>
                <th className="px-3 py-2.5 text-end font-semibold">Disponible</th>
                <th className="px-3 py-2.5 text-end font-semibold">Seuil</th>
                <th className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((v) => (
                <tr key={v.id} className={cx("hover:bg-papier", !v.isActive && "text-encre-2")}>
                  <td className="px-3 py-2">
                    <Link to={`/admin/produits/${v.product.id}`} className="no-underline hover:underline">
                      <span className="font-semibold">{v.product.brand.name} {v.product.nameFr}</span>{" "}
                      <span className="num text-encre-2">{v.label}</span>
                    </Link>
                    {!v.isActive && <span className="ms-2"><Badge>Désactivée</Badge></span>}
                    {v.product.status !== "ACTIVE" && <span className="ms-2"><Badge tone="warning">{v.product.status === "DRAFT" ? "Brouillon" : "Archivé"}</Badge></span>}
                  </td>
                  <td className="num text-encre-2 px-3 py-2 text-xs">
                    {v.sku}
                    {v.barcodes[0] && <span className="block">{v.barcodes[0].code}{v.barcodes.length > 1 ? ` +${v.barcodes.length - 1}` : ""}</span>}
                  </td>
                  <td className="num px-3 py-2 text-end">{v.stock}</td>
                  <td className="num text-encre-2 px-3 py-2 text-end">{v.reserved || "—"}</td>
                  <td className={cx("num px-3 py-2 text-end font-semibold", v.low && "text-alerte")}>{v.available}</td>
                  <td className="num text-encre-2 px-3 py-2 text-end">{v.lowStockThreshold}</td>
                  <td className="px-3 py-2 text-end whitespace-nowrap">
                    {writable && <Button size="sm" onClick={() => setAdjusting(v)}>Ajuster</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setHistory({ row: v })}>Historique</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {list.pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          <span className="num text-encre-2">Page {list.page} sur {list.pages}</span>
          <div className="flex gap-2">
            <Button size="sm" disabled={list.page <= 1} onClick={() => setParam("page", String(list.page - 1))}>Précédente</Button>
            <Button size="sm" disabled={list.page >= list.pages} onClick={() => setParam("page", String(list.page + 1))}>Suivante</Button>
          </div>
        </nav>
      )}

      {adjusting && <AdjustSheet key={adjusting.id} row={adjusting} onClose={() => setAdjusting(null)} />}
      {history && <HistorySheet key={history.row?.id ?? "all"} row={history.row} onClose={() => setHistory(null)} />}
    </div>
  );
}

type Reason = "RECEPTION" | "CASSE" | "INVENTAIRE" | "RETOUR";
const REASON_HELP: Record<Reason, string> = {
  RECEPTION: "Marchandise reçue du fournisseur : ajoute au stock.",
  RETOUR: "Article rendu en boutique, scellé : ajoute au stock.",
  CASSE: "Flacon cassé, perdu ou offert : retire du stock.",
  INVENTAIRE: "Après un comptage : saisissez la quantité réellement présente en boutique.",
};

function AdjustSheet({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const toast = useToast();
  const revalidator = useRevalidator();
  const [reason, setReason] = useState<Reason>("RECEPTION");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [threshold, setThreshold] = useState(String(row.lowStockThreshold));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = Math.trunc(Number(qty));
  const valid = qty !== "" && Number.isFinite(n) && (reason === "INVENTAIRE" ? n >= 0 : n > 0);
  const after = !valid ? null : reason === "INVENTAIRE" ? n : reason === "CASSE" ? row.stock - n : row.stock + n;
  const belowReserved = after !== null && after < row.reserved;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (valid) {
        const body = reason === "INVENTAIRE" ? { variantId: row.id, reason, counted: n, note } : { variantId: row.id, reason, quantity: n, note };
        const r = await stock.adjust(body);
        toast("success", r.delta === 0 ? "Aucun écart : stock inchangé." : `Stock mis à jour : ${r.stock} en boutique.`);
      }
      const t = Math.trunc(Number(threshold));
      if (Number.isFinite(t) && t >= 0 && t !== row.lowStockThreshold) {
        await stock.setThreshold(row.id, t);
        if (!valid) toast("success", "Seuil d’alerte enregistré.");
      }
      void revalidator.revalidate();
      onClose();
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Ajuster : ${row.product.brand.name} ${row.product.nameFr} ${row.label}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" busy={busy} disabled={belowReserved || (!valid && Number(threshold) === row.lowStockThreshold)} onClick={save}>Enregistrer</Button>
        </>
      }
    >
      <div className="grid gap-5">
        <dl className="border-trait grid grid-cols-3 divide-x divide-trait rounded-xs border text-center">
          {[["En stock", row.stock], ["Réservé", row.reserved], ["Disponible", row.available]].map(([l, v]) => (
            <div key={l} className="p-3">
              <dt className="text-encre-2 text-xs">{l}</dt>
              <dd className="num text-xl font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        {error && <ErrorNote>{error}</ErrorNote>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-semibold">Motif</legend>
          {(Object.keys(REASON_HELP) as Reason[]).map((r) => (
            <label key={r} className={cx("border-trait flex cursor-pointer gap-3 rounded-xs border px-3 py-2.5 text-sm", reason === r && "border-encre bg-papier")}>
              <input type="radio" name="reason" className="accent-encre mt-0.5 size-4" checked={reason === r} onChange={() => setReason(r)} />
              <span>
                <span className="font-semibold">{STOCK_REASONS[r]}</span>
                <span className="text-encre-2 block text-xs">{REASON_HELP[r]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field
          label={reason === "INVENTAIRE" ? "Quantité comptée" : reason === "CASSE" ? "Quantité retirée" : "Quantité ajoutée"}
          error={belowReserved ? `Impossible : ${row.reserved} unité(s) sont réservées par des commandes en cours.` : undefined}
          hint={after !== null ? <>Stock après : <strong className="num">{after}</strong></> : undefined}
        >
          {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={belowReserved || undefined} type="number" min={0} inputMode="numeric" className="num" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />}
        </Field>
        <Field label="Note (facultatif)" hint="Ex. : n° de bon fournisseur, cause de la casse.">
          {(id, d) => <Input id={id} aria-describedby={d} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <Field label="Seuil d’alerte" hint="« Stock bas » quand le disponible atteint ce nombre.">
          {(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} className="num w-28" value={threshold} onChange={(e) => setThreshold(e.target.value)} />}
        </Field>
      </div>
    </Sheet>
  );
}

function HistorySheet({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const [state, setState] = useState<{ items: StockMovement[]; page: number; pages: number; loading: boolean; error: string | null; reason: string }>({
    items: [], page: 0, pages: 1, loading: true, error: null, reason: "",
  });
  const load = async (page: number, reason = state.reason) => {
    setState((s) => ({ ...s, loading: true, error: null, reason }));
    try {
      const r = await stock.movements({ variantId: row?.id, reason: reason || undefined, page, pageSize: 40 });
      setState((s) => ({ ...s, items: page === 1 ? r.items : [...s.items, ...r.items], page: r.page, pages: r.pages, loading: false }));
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: toApiError(err).message }));
    }
  };
  // First page on open (setState only in the promise callbacks).
  useEffect(() => {
    let live = true;
    stock
      .movements({ variantId: row?.id, page: 1, pageSize: 40 })
      .then((r) => live && setState((s) => ({ ...s, items: r.items, page: r.page, pages: r.pages, loading: false })))
      .catch((err: unknown) => live && setState((s) => ({ ...s, loading: false, error: toApiError(err).message })));
    return () => {
      live = false;
    };
  }, [row?.id]);
  return (
    <Sheet open onClose={onClose} title={row ? `Mouvements : ${row.product.nameFr} ${row.label}` : "Tous les mouvements de stock"}>
      <div className="grid gap-4">
        <Select aria-label="Motif" value={state.reason} onChange={(e) => void load(1, e.target.value)}>
          <option value="">Tous les motifs</option>
          {(Object.keys(STOCK_REASONS) as StockReason[]).map((r) => <option key={r} value={r}>{STOCK_REASONS[r]}</option>)}
        </Select>
        {state.error && <ErrorNote>{state.error}</ErrorNote>}
        {!state.loading && state.items.length === 0 && !state.error && <p className="text-encre-2 text-sm">Aucun mouvement.</p>}
        <ol className="divide-trait divide-y text-sm">
          {state.items.map((m) => {
            const onReserved = m.reason === "RESERVATION" || m.reason === "LIBERATION";
            return (
              <li key={m.id} className="grid grid-cols-[1fr_auto] gap-x-3 py-2.5">
                <span>
                  <span className="font-semibold">{STOCK_REASONS[m.reason]}</span>
                  {!row && <span className="text-encre-2"> · {m.variant.product.brand.name} {m.variant.product.nameFr} <span className="num">{m.variant.label}</span></span>}
                  <span className="text-encre-2 block text-xs">
                    <span className="num">{formatShort(m.createdAt)}</span>
                    {m.user ? ` · ${m.user.name}` : ""}
                    {m.order && <> · <Link to={`/admin/commandes/${m.order.id}`} className="num">{m.order.number}</Link></>}
                    {m.note && !m.order ? ` · ${m.note}` : ""}
                  </span>
                </span>
                <span className={cx("num text-end font-semibold", onReserved ? "text-encre-2" : m.delta < 0 ? "text-alerte" : "text-succes")}>
                  {m.delta > 0 ? "+" : "−"}{Math.abs(m.delta)}
                  {onReserved && <span className="block text-xs font-normal">réservé</span>}
                </span>
              </li>
            );
          })}
        </ol>
        {state.page < state.pages && <Button busy={state.loading} onClick={() => void load(state.page + 1)}>Afficher plus</Button>}
      </div>
    </Sheet>
  );
}
