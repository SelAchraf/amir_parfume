import { useEffect, useState } from "react";
import { Form, Link, useRevalidator } from "react-router";
import { Trans } from "react-i18next";
import type { Route } from "./+types/stock";
import { catalog, stock, toApiError } from "~/services/admin";
import { Badge, Button, useConfirm, EmptyState, ListPanel, LoadState, ErrorNote, Field, Input, Num, PageHeader, Select, Sheet, cx, useToast, SheetCancel, NUM_COL, tabBarClass, tabClass, Pager, ListSearchInput, ListStatus, useListParams, useListSearch } from "~/components/admin/ui";
import { ADMIN_PAGE_SIZE } from "~/components/admin/list-page";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { StockMovement, StockReason, StockRow } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => adminTitle("stock.title");

const FILTERS = ["q", "filter", "categoryId", "sort", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, categories] = await Promise.all([stock.list({ ...params, pageSize: ADMIN_PAGE_SIZE }), catalog.categories()]);
  return { list, categories };
}

const TABS = ["all", "low", "out", "reserved", "decants"] as const;
const STOCK_REASON_KEYS: StockReason[] = ["RECEPTION", "CASSE", "INVENTAIRE", "RETOUR", "VENTE_WEB", "VENTE_BOUTIQUE", "RESERVATION", "LIBERATION", "OUVERTURE_FLACON"];

/**
 * DESIGN.md: 44 px targets on touch screens. The admin's small buttons are 32 px (40 px default);
 * on a coarse pointer an invisible pseudo-element extends the new décant controls to 44 px.
 */
const TOUCH_SM = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:content-['']";
const TOUCH_MD = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5 pointer-coarse:after:content-['']";

/** D-082: an opened bottle, as the ml sheet and the history need it. */
type PoolTarget = { id: string; name: string; openMl: number; reservedMl: number };
type HistoryScope = { kind: "all" } | { kind: "variant"; row: StockRow } | { kind: "pool"; id: string; name: string };

export default function Stock({ loaderData }: Route.ComponentProps) {
  const { list, categories } = loaderData;
  const { params, setParam, loading } = useListParams();
  const search = useListSearch();
  const can = useCan();
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const writable = can("stock:write");
  const [adjusting, setAdjusting] = useState<StockRow | null>(null);
  const [history, setHistory] = useState<HistoryScope | null>(null);
  const [poolOf, setPoolOf] = useState<PoolTarget | null>(null);
  const filter = params.get("filter") ?? "all";
  const nameOf = (v: StockRow) => `${v.product.brand.name} ${pick(v.product.nameFr, v.product.nameAr)}`;


  return (
    <div>
      <PageHeader
        title={t("stock.title")}
        description={<span className="num">{t("stock.summary", { units: list.counts.units, reserved: list.counts.reserved })}</span>}
        actions={<Button onClick={() => setHistory({ kind: "all" })}>{t("stock.allMoves")}</Button>}
      />

      <nav aria-label={t("stock.filter")} className={cx(tabBarClass, "mb-4")}>
        {TABS.map((k) => {
          const n = k === "all" ? list.counts.all : k === "low" ? list.counts.low : k === "out" ? list.counts.out : k === "decants" ? list.counts.decants : null;
          return (
            <button
              key={k}
              type="button"
              aria-current={filter === k ? "page" : undefined}
              onClick={() => setParam("filter", k === "all" ? "" : k)}
              className={tabClass(filter === k)}
            >
              {t(`stock.tab.${k}`)} {n !== null && <span className={cx("num text-xs", (k === "low" || k === "out") && n > 0 ? "text-alerte font-semibold" : "text-encre-2")}>{n}</span>}
            </button>
          );
        })}
      </nav>

      <Form
        role="search"
        className="mb-4 grid gap-2 sm:grid-cols-[minmax(240px,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
        onSubmit={search.onSubmit}
      >
        <ListSearchInput search={search} placeholder={t("stock.searchPlaceholder")} label={t("stock.searchLabel")} />
        <Select aria-label={t("stock.category")} value={params.get("categoryId") ?? ""} onChange={(e) => setParam("categoryId", e.target.value)}>
          <option value="">{t("stock.allCategories")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}
        </Select>
        <Select aria-label={t("stock.sort")} value={params.get("sort") ?? "name"} onChange={(e) => setParam("sort", e.target.value)}>
          <option value="name">{t("stock.sortName")}</option>
          <option value="available">{t("stock.sortAvailable")}</option>
        </Select>
      </Form>
      <ListStatus total={list.total} />

      <ListPanel loading={loading}>
        {list.items.length === 0 ? (
          filter === "decants" && !params.get("q") && !params.get("categoryId") ? (
            <EmptyState title={t("stock.dec.empty")} body={t("stock.dec.emptyBody")} />
          ) : (
            <EmptyState
              title={t(filter === "all" && !params.get("q") ? "stock.empty" : "stock.emptyFiltered")}
              body={t(filter === "low" || filter === "out" ? "stock.emptyLowBody" : "stock.emptyBody")}
            />
          )
        ) : filter === "decants" ? (
          <PoolTable
            rows={list.items}
            nameOf={nameOf}
            onAdjust={(v) => setPoolOf({ id: v.id, name: `${nameOf(v)} ${v.label}`, openMl: v.pool?.openMl ?? 0, reservedMl: v.pool?.reservedMl ?? 0 })}
            onHistory={(v) => setHistory({ kind: "pool", id: v.id, name: `${nameOf(v)} ${v.label}` })}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">{t("order.items.product")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("stock.col.sku")}</th>
                <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.col.stock")}</th>
                <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.col.reserved")}</th>
                <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.col.available")}</th>
                <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.col.threshold")}</th>
                <th className="px-3 py-2.5"><span className="sr-only">{t("stock.col.actions")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((v) => (
                <tr key={v.id} className={cx("hover:bg-papier", !v.isActive && "text-encre-2")}>
                  <td className="px-3 py-2">
                    <Link to={`/admin/produits/${v.product.id}`} className="no-underline hover:underline">
                      <span className="font-semibold">{v.product.brand.name} {pick(v.product.nameFr, v.product.nameAr)}</span>{" "}
                      <span className="num text-encre-2">{v.label}</span>
                    </Link>
                    {!v.isActive && <span className="ms-2"><Badge>{t("stock.disabled")}</Badge></span>}
                    {/* D-082: where a décant is poured from, and what an opened bottle holds. */}
                    {v.decantOf && (
                      <span className="text-encre-2 block text-xs">
                        <Trans t={t} i18nKey="decant.of" values={{ bottle: v.decantOf.label }} components={[<Num key="n">{""}</Num>]} />
                      </span>
                    )}
                    {v.pool && (
                      <span className="text-encre-2 block text-xs">
                        <Trans t={t} i18nKey="decant.pool" values={{ open: fmt.size(v.pool.openMl, "ML"), reserved: fmt.size(v.pool.reservedMl, "ML") }} components={[<Num key="n">{""}</Num>]} />
                      </span>
                    )}
                    {v.product.status !== "ACTIVE" && <span className="ms-2"><Badge tone="warning">{labels.productStatus(v.product.status)}</Badge></span>}
                  </td>
                  <td className="num text-encre-2 px-3 py-2 text-xs">
                    {v.sku}
                    {v.barcodes[0] && <span className="block">{v.barcodes[0].code}{v.barcodes.length > 1 ? ` +${v.barcodes.length - 1}` : ""}</span>}
                  </td>
                  <td className={cx(NUM_COL, "num px-3 py-2", v.decantOf && "text-encre-2")}>{v.decantOf ? "—" : v.stock}</td>
                  <td className={cx(NUM_COL, "num text-encre-2 px-3 py-2")}>{v.decantOf ? "—" : v.reserved || "—"}</td>
                  <td className={cx(NUM_COL, "num px-3 py-2 font-semibold", v.low && "text-alerte")}>{v.available}</td>
                  <td className={cx(NUM_COL, "num text-encre-2 px-3 py-2")}>{v.lowStockThreshold}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      {writable && (
                        <Button
                          size="sm"
                          onClick={() => (v.decantOf
                            ? setPoolOf({ id: v.decantOf.id, name: `${nameOf(v)} ${v.decantOf.label}`, openMl: v.decantOf.openMl, reservedMl: v.decantOf.reservedMl })
                            : setAdjusting(v))}
                        >
                          {t("stock.adjust")}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setHistory({ kind: "variant", row: v })}>{t("order.timeline.title")}</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ListPanel>

      <Pager page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} onPage={(p) => setParam("page", String(p))} />

      {adjusting && <AdjustSheet key={adjusting.id} row={adjusting} onClose={() => setAdjusting(null)} />}
      {history && <HistorySheet key={history.kind === "all" ? "all" : history.kind === "variant" ? history.row.id : `pool-${history.id}`} scope={history} onClose={() => setHistory(null)} />}
      {poolOf && <PoolSheet key={poolOf.id} target={poolOf} onClose={() => setPoolOf(null)} />}
    </div>
  );
}

type Reason = "RECEPTION" | "CASSE" | "INVENTAIRE" | "RETOUR";
const REASONS: Reason[] = ["RECEPTION", "RETOUR", "CASSE", "INVENTAIRE"];

function AdjustSheet({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const toast = useToast();
  const { t, pick } = useAdminI18n();
  const labels = useLabels();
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
        toast("success", r.delta === 0 ? t("stock.adj.noDiff") : t("stock.adj.done", { count: r.stock }));
      }
      const limit = Math.trunc(Number(threshold));
      if (Number.isFinite(limit) && limit >= 0 && limit !== row.lowStockThreshold) {
        await stock.setThreshold(row.id, limit);
        if (!valid) toast("success", t("stock.adj.thresholdSaved"));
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
      dirty={qty !== "" || note.trim() !== "" || reason !== "RECEPTION" || Number(threshold) !== row.lowStockThreshold}
      busy={busy}
      title={t("stock.adj.title", { name: `${row.product.brand.name} ${pick(row.product.nameFr, row.product.nameAr)} ${row.label}` })}
      footer={
        <>
          <SheetCancel variant="ghost" />
          <Button variant="primary" busy={busy} disabled={belowReserved} pristine={!valid && Number(threshold) === row.lowStockThreshold} onClick={save}>{t("common.save")}</Button>
        </>
      }
    >
      <div className="grid gap-5">
        <dl className="border-trait grid grid-cols-3 divide-x divide-trait rounded-xs border text-center">
          {([["stock.col.stock", row.stock], ["stock.col.reserved", row.reserved], ["stock.col.available", row.available]] as const).map(([l, v]) => (
            <div key={l} className="p-3">
              <dt className="text-encre-2 text-xs">{t(l)}</dt>
              <dd className="num text-xl font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        {error && <ErrorNote>{error}</ErrorNote>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-semibold">{t("stock.adj.reason")}</legend>
          {REASONS.map((r) => (
            <label key={r} className={cx("border-trait flex cursor-pointer gap-3 rounded-xs border px-3 py-2.5 text-sm", reason === r && "border-accent bg-accent-fond")}>
              <input type="radio" name="reason" className="accent-accent mt-0.5 size-4" checked={reason === r} onChange={() => setReason(r)} />
              <span>
                <span className="font-semibold">{labels.stockReason(r)}</span>
                <span className="text-encre-2 block text-xs">{t(`stock.adj.help.${r}`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field
          label={t(reason === "INVENTAIRE" ? "stock.adj.counted" : reason === "CASSE" ? "stock.adj.removed" : "stock.adj.added")}
          error={belowReserved ? t("stock.adj.belowReserved", { count: row.reserved }) : undefined}
          hint={after !== null ? <>{t("stock.adj.after")} <strong className="num">{after}</strong></> : undefined}
        >
          {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={belowReserved || undefined} type="number" min={0} inputMode="numeric" className="num" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />}
        </Field>
        <Field label={t("order.status.note")} hint={t("stock.adj.noteHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <Field label={t("stock.adj.threshold")} hint={t("stock.adj.thresholdHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} className="num w-28" value={threshold} onChange={(e) => setThreshold(e.target.value)} />}
        </Field>
      </div>
    </Sheet>
  );
}

function HistorySheet({ scope, onClose }: { scope: HistoryScope; onClose: () => void }) {
  const row = scope.kind === "variant" ? scope.row : null;
  const query = scope.kind === "variant" ? { variantId: scope.row.id } : scope.kind === "pool" ? { poolOf: scope.id } : {};
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const [state, setState] = useState<{ items: StockMovement[]; page: number; pages: number; loading: boolean; error: string | null; reason: string }>({
    items: [], page: 0, pages: 1, loading: true, error: null, reason: "",
  });
  const load = async (page: number, reason = state.reason) => {
    setState((s) => ({ ...s, loading: true, error: null, reason, ...(page === 1 ? { items: [], page: 0 } : {}) }));
    try {
      const r = await stock.movements({ ...query, reason: reason || undefined, page, pageSize: 40 });
      setState((s) => ({ ...s, items: page === 1 ? r.items : [...s.items, ...r.items], page: r.page, pages: r.pages, loading: false }));
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: toApiError(err).message }));
    }
  };
  // First page on open (setState only in the promise callbacks).
  useEffect(() => {
    let live = true;
    stock
      .movements({ ...query, page: 1, pageSize: 40 })
      .then((r) => live && setState((s) => ({ ...s, items: r.items, page: r.page, pages: r.pages, loading: false })))
      .catch((err: unknown) => live && setState((s) => ({ ...s, loading: false, error: toApiError(err).message })));
    return () => {
      live = false;
    };
    // The sheet is keyed by its scope, so the query never changes while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Sheet
      open
      onClose={onClose}
      title={row ? t("stock.moves.of", { name: `${pick(row.product.nameFr, row.product.nameAr)} ${row.label}` }) : scope.kind === "pool" ? t("stock.moves.of", { name: scope.name }) : t("stock.moves.all")}
    >
      <div className="grid gap-4">
        <Select aria-label={t("stock.adj.reason")} value={state.reason} onChange={(e) => void load(1, e.target.value)}>
          <option value="">{t("stock.moves.allReasons")}</option>
          {STOCK_REASON_KEYS.map((r) => <option key={r} value={r}>{labels.stockReason(r)}</option>)}
        </Select>
        {(state.error || state.items.length === 0) && <LoadState loading={state.loading} error={state.error} empty={t("stock.moves.none")} onRetry={() => void load(state.page + 1)} />}
        <ol className="divide-trait divide-y text-sm">
          {state.items.map((m) => {
            const onReserved = m.reason === "RESERVATION" || m.reason === "LIBERATION";
            return (
              <li key={m.id} className="grid grid-cols-[1fr_auto] gap-x-3 py-2.5">
                <span>
                  <span className="font-semibold">{labels.stockReason(m.reason)}</span>
                  {scope.kind === "all" && <span className="text-encre-2"> · {m.variant.product.brand.name} {pick(m.variant.product.nameFr, m.variant.product.nameAr)} <Num>{m.variant.label}</Num>{m.variant.decant && ` ${t("decant.tag")}`}</span>}
                  {scope.kind === "pool" && <span className="text-encre-2"> · <Num>{m.variant.label}</Num>{m.variant.decant && ` ${t("decant.tag")}`}</span>}
                  <span className="text-encre-2 block text-xs">
                    <span className="num">{fmt.short(m.createdAt)}</span>
                    {m.user ? ` · ${m.user.name}` : ""}
                    {m.order && <> · <Link to={`/admin/commandes/${m.order.id}`} className="num">{m.order.number}</Link></>}
                    {m.note && !m.order ? ` · ${m.note}` : ""}
                  </span>
                </span>
                <span className={cx("text-end font-semibold", onReserved ? "text-encre-2" : (m.quantityMl ?? m.delta) < 0 ? "text-alerte" : "text-succes")}>
                  {/* D-082: a décant or pool move is shown in ml, what the opened bottle gained or lost. */}
                  {m.quantityMl != null ? <Num>{m.quantityMl > 0 ? "+" : "−"}{fmt.size(Math.abs(m.quantityMl), "ML")}</Num> : <Num>{m.delta > 0 ? "+" : "−"}{Math.abs(m.delta)}</Num>}
                  {onReserved && <span className="block text-xs font-normal">{t("stock.moves.reserved")}</span>}
                </span>
              </li>
            );
          })}
        </ol>
        {state.items.length > 0 && !state.error && state.page < state.pages && <Button busy={state.loading} onClick={() => void load(state.page + 1)}>{t("stock.moves.more")}</Button>}
      </div>
    </Sheet>
  );
}

/**
 * D-082: one row per full bottle that has décants: bottles still sealed, ml in the opened bottle,
 * ml held by open orders, and what the free ml make (« 33 ml → 1 × 30 ml, 3 × 10 ml ou 6 × 5 ml »).
 */
function PoolTable({ rows, nameOf, onAdjust, onHistory }: { rows: StockRow[]; nameOf: (v: StockRow) => string; onAdjust: (v: StockRow) => void; onHistory: (v: StockRow) => void }) {
  const { t, fmt, locale } = useAdminI18n();
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const revalidator = useRevalidator();
  const [opening, setOpening] = useState<string | null>(null);
  const or = new Intl.ListFormat(locale, { type: "disjunction" });

  const open = async (v: StockRow) => {
    if (!(await confirm({
      title: t("stock.dec.openTitle", { name: `${nameOf(v)} ${v.label}` }),
      body: t("stock.dec.openBody", { stock: v.stock, after: v.stock - 1, ml: v.size }),
      confirmLabel: t("stock.dec.open"),
    }))) return;
    setOpening(v.id);
    try {
      const r = await stock.openBottle(v.id);
      toast("success", t("stock.dec.opened", { ml: r.ml }));
      void revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setOpening(null);
    }
  };

  /** « 6 × 10 ml ou 12 × 5 ml », largest first; each count-and-size kept as one left-to-right run. */
  const makes = (pool: NonNullable<StockRow["pool"]>) => {
    const free = pool.openMl - pool.reservedMl;
    const sizes = pool.decants.filter((d) => d.isActive && d.available > 0).sort((a, b) => b.size - a.size);
    if (pool.openMl === 0) return <span className="text-encre-2">{t("stock.dec.closed")}</span>;
    if (!sizes.length) return <span className="text-encre-2"><Num>{fmt.size(free, "ML")}</Num></span>;
    const parts = or.formatToParts(sizes.map((d) => `${d.available} × ${fmt.size(d.size, "ML")}`));
    return (
      <span>
        <Num>{fmt.size(free, "ML")}</Num> <span aria-hidden="true">→</span>{" "}
        {parts.map((p, k) => (p.type === "element" ? <Num key={k} className="font-semibold">{p.value}</Num> : <span key={k}>{p.value}</span>))}
      </span>
    );
  };

  return (
    <table className="w-full min-w-215 text-sm">
      <thead className="border-trait text-encre-2 border-b text-xs">
        <tr>
          <th className="px-3 py-2.5 text-start font-semibold">{t("stock.dec.col.bottle")}</th>
          <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.dec.col.bottles")}</th>
          <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.dec.col.open")}</th>
          <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("stock.dec.col.reserved")}</th>
          <th className="px-3 py-2.5 text-start font-semibold">{t("stock.dec.col.makes")}</th>
          <th className="px-3 py-2.5"><span className="sr-only">{t("stock.col.actions")}</span></th>
        </tr>
      </thead>
      <tbody className="divide-trait divide-y">
        {rows.map((v) => {
          const pool = v.pool;
          if (!pool) return null;
          const free = v.stock - v.reserved;
          return (
            <tr key={v.id} className="hover:bg-papier">
              <td className="px-3 py-2">
                <Link to={`/admin/produits/${v.product.id}`} className="no-underline hover:underline">
                  <span className="font-semibold">{nameOf(v)}</span> <Num className="text-encre-2">{v.label}</Num>
                </Link>
              </td>
              <td className={cx(NUM_COL, "num px-3 py-2", free < 1 && "text-alerte font-semibold")}>{free}</td>
              <td className={cx(NUM_COL, "px-3 py-2 font-semibold")}><Num>{fmt.size(pool.openMl, "ML")}</Num></td>
              <td className={cx(NUM_COL, "text-encre-2 px-3 py-2")}>{pool.reservedMl ? <Num>{fmt.size(pool.reservedMl, "ML")}</Num> : "—"}</td>
              <td className="px-3 py-2">{makes(pool)}</td>
              <td className="px-3 py-2">
                <div className="flex justify-end gap-2">
                  {can("stock:open") && (
                    <Button size="sm" className={TOUCH_SM} busy={opening === v.id} disabled={free < 1} title={free < 1 ? t("stock.dec.noFree") : undefined} onClick={() => void open(v)}>
                      {t("stock.dec.open")}
                    </Button>
                  )}
                  {can("stock:write") && <Button size="sm" className={TOUCH_SM} onClick={() => onAdjust(v)}>{t("stock.adjust")}</Button>}
                  <Button size="sm" variant="ghost" className={TOUCH_SM} onClick={() => onHistory(v)}>{t("order.timeline.title")}</Button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type PoolReason = "CASSE" | "INVENTAIRE";

/** D-082: ml lost from an opened bottle, or measured; never below the ml open orders hold. */
function PoolSheet({ target, onClose }: { target: PoolTarget; onClose: () => void }) {
  const toast = useToast();
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  const revalidator = useRevalidator();
  const [reason, setReason] = useState<PoolReason>("CASSE");
  const [ml, setMl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = Math.trunc(Number(ml));
  const valid = ml !== "" && Number.isFinite(n) && (reason === "INVENTAIRE" ? n >= 0 : n > 0);
  const after = !valid ? null : reason === "INVENTAIRE" ? n : target.openMl - n;
  const belowReserved = after !== null && after < target.reservedMl;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await stock.adjustOpenMl(reason === "INVENTAIRE" ? { variantId: target.id, reason, counted: n, note } : { variantId: target.id, reason, ml: n, note });
      toast("success", r.deltaMl === 0 ? t("stock.pool.noDiff") : t("stock.pool.done", { ml: r.openMl }));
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
      dirty={ml !== "" || note.trim() !== "" || reason !== "CASSE"}
      busy={busy}
      title={t("stock.pool.title", { name: target.name })}
      footer={
        <>
          <SheetCancel variant="ghost" />
          <Button variant="primary" className={TOUCH_MD} busy={busy} disabled={belowReserved} pristine={!valid} onClick={save}>{t("common.save")}</Button>
        </>
      }
    >
      <div className="grid gap-5">
        <dl className="border-trait divide-trait grid grid-cols-3 divide-x rounded-xs border text-center rtl:divide-x-reverse">
          {([["stock.dec.col.open", target.openMl], ["stock.dec.col.reserved", target.reservedMl], ["stock.pool.free", target.openMl - target.reservedMl]] as const).map(([l, v]) => (
            <div key={l} className="p-3">
              <dt className="text-encre-2 text-xs">{t(l)}</dt>
              <dd className="text-xl font-bold"><Num>{fmt.size(v, "ML")}</Num></dd>
            </div>
          ))}
        </dl>
        {error && <ErrorNote>{error}</ErrorNote>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-semibold">{t("stock.adj.reason")}</legend>
          {(["CASSE", "INVENTAIRE"] as const).map((r) => (
            <label key={r} className={cx("border-trait flex min-h-11 cursor-pointer gap-3 rounded-xs border px-3 py-2.5 text-sm", reason === r && "border-accent bg-accent-fond")}>
              <input type="radio" name="pool-reason" className="accent-accent mt-0.5 size-4" checked={reason === r} onChange={() => setReason(r)} />
              <span>
                <span className="font-semibold">{labels.stockReason(r)}</span>
                <span className="text-encre-2 block text-xs">{t(`stock.pool.help.${r}`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field
          label={t(reason === "INVENTAIRE" ? "stock.pool.counted" : "stock.pool.removed")}
          error={belowReserved ? t("stock.pool.belowReserved", { ml: target.reservedMl }) : undefined}
          hint={after !== null ? <>{t("stock.pool.after")} <strong><Num>{fmt.size(after, "ML")}</Num></strong></> : undefined}
        >
          {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={belowReserved || undefined} type="number" min={0} inputMode="numeric" className="num w-32 pointer-coarse:h-11" value={ml} onChange={(e) => setMl(e.target.value)} autoFocus />}
        </Field>
        <Field label={t("order.status.note")} hint={t("stock.adj.noteHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Sheet>
  );
}
