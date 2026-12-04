import { useEffect, useState } from "react";
import { Form, Link, useNavigation, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/stock";
import { catalog, stock, toApiError } from "~/services/admin";
import { Badge, Button, EmptyState, ErrorNote, Field, Input, Num, PageHeader, Select, Sheet, cx, useToast, buttonClass, SheetCancel } from "~/components/admin/ui";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { StockMovement, StockReason, StockRow } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => adminTitle("stock.title");

const FILTERS = ["q", "filter", "categoryId", "sort", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, categories] = await Promise.all([stock.list({ ...params, pageSize: 50 }), catalog.categories()]);
  return { list, categories };
}

const TABS = ["all", "low", "out", "reserved"] as const;
const STOCK_REASON_KEYS: StockReason[] = ["RECEPTION", "CASSE", "INVENTAIRE", "RETOUR", "VENTE_WEB", "VENTE_BOUTIQUE", "RESERVATION", "LIBERATION"];

export default function Stock({ loaderData }: Route.ComponentProps) {
  const { list, categories } = loaderData;
  const [params, setParams] = useSearchParams();
  const navigation = useNavigation();
  const can = useCan();
  const { t, pick } = useAdminI18n();
  const labels = useLabels();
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
        title={t("stock.title")}
        description={<span className="num">{t("stock.summary", { units: list.counts.units, reserved: list.counts.reserved })}</span>}
        actions={
          <>
            <Button onClick={() => setHistory({ row: null })}>{t("stock.allMoves")}</Button>
            {can("catalog:write") && (
              <Link to="/admin/stock/import" className={buttonClass("secondary")}>
                {t("stock.import")}
              </Link>
            )}
          </>
        }
      />

      <nav aria-label={t("stock.filter")} className="border-trait mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((k) => {
          const n = k === "all" ? list.counts.all : k === "low" ? list.counts.low : k === "out" ? list.counts.out : null;
          return (
            <button
              key={k}
              type="button"
              aria-current={filter === k ? "page" : undefined}
              onClick={() => setParam("filter", k === "all" ? "" : k)}
              className={cx("-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap", filter === k ? "border-accent text-encre font-semibold" : "text-encre-2 hover:text-encre border-transparent")}
            >
              {t(`stock.tab.${k}`)} {n !== null && <span className={cx("num text-xs", k !== "all" && n > 0 ? "text-alerte font-semibold" : "text-encre-2")}>{n}</span>}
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
        <Input name="q" type="search" placeholder={t("stock.searchPlaceholder")} defaultValue={params.get("q") ?? ""} aria-label={t("stock.searchLabel")} />
        <Select aria-label={t("stock.category")} value={params.get("categoryId") ?? ""} onChange={(e) => setParam("categoryId", e.target.value)}>
          <option value="">{t("stock.allCategories")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}
        </Select>
        <Select aria-label={t("stock.sort")} value={params.get("sort") ?? "name"} onChange={(e) => setParam("sort", e.target.value)}>
          <option value="name">{t("stock.sortName")}</option>
          <option value="available">{t("stock.sortAvailable")}</option>
        </Select>
      </Form>

      <div className={cx("border-trait bg-nacre relative overflow-x-auto rounded-xs border transition-opacity", loading && "opacity-60")}>
        {list.items.length === 0 ? (
          <EmptyState
            title={t(filter === "all" && !params.get("q") ? "stock.empty" : "stock.emptyFiltered")}
            body={t(filter === "low" || filter === "out" ? "stock.emptyLowBody" : "stock.emptyBody")}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">{t("order.items.product")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("stock.col.sku")}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t("stock.col.stock")}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t("stock.col.reserved")}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t("stock.col.available")}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t("stock.col.threshold")}</th>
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
                    {v.product.status !== "ACTIVE" && <span className="ms-2"><Badge tone="warning">{labels.productStatus(v.product.status)}</Badge></span>}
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
                    {writable && <Button size="sm" onClick={() => setAdjusting(v)}>{t("stock.adjust")}</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setHistory({ row: v })}>{t("order.timeline.title")}</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {list.pages > 1 && (
        <nav aria-label={t("common.pagination")} className="mt-4 flex items-center justify-between text-sm">
          <span className="num text-encre-2">{t("common.pageOf", { page: list.page, pages: list.pages })}</span>
          <div className="flex gap-2">
            <Button size="sm" disabled={list.page <= 1} onClick={() => setParam("page", String(list.page - 1))}>{t("common.previous")}</Button>
            <Button size="sm" disabled={list.page >= list.pages} onClick={() => setParam("page", String(list.page + 1))}>{t("common.next")}</Button>
          </div>
        </nav>
      )}

      {adjusting && <AdjustSheet key={adjusting.id} row={adjusting} onClose={() => setAdjusting(null)} />}
      {history && <HistorySheet key={history.row?.id ?? "all"} row={history.row} onClose={() => setHistory(null)} />}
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

function HistorySheet({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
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
    <Sheet open onClose={onClose} title={row ? t("stock.moves.of", { name: `${pick(row.product.nameFr, row.product.nameAr)} ${row.label}` }) : t("stock.moves.all")}>
      <div className="grid gap-4">
        <Select aria-label={t("stock.adj.reason")} value={state.reason} onChange={(e) => void load(1, e.target.value)}>
          <option value="">{t("stock.moves.allReasons")}</option>
          {STOCK_REASON_KEYS.map((r) => <option key={r} value={r}>{labels.stockReason(r)}</option>)}
        </Select>
        {state.error && <ErrorNote>{state.error}</ErrorNote>}
        {!state.loading && state.items.length === 0 && !state.error && <p className="text-encre-2 text-sm">{t("stock.moves.none")}</p>}
        <ol className="divide-trait divide-y text-sm">
          {state.items.map((m) => {
            const onReserved = m.reason === "RESERVATION" || m.reason === "LIBERATION";
            return (
              <li key={m.id} className="grid grid-cols-[1fr_auto] gap-x-3 py-2.5">
                <span>
                  <span className="font-semibold">{labels.stockReason(m.reason)}</span>
                  {!row && <span className="text-encre-2"> · {m.variant.product.brand.name} {pick(m.variant.product.nameFr, m.variant.product.nameAr)} <span className="num">{m.variant.label}</span></span>}
                  <span className="text-encre-2 block text-xs">
                    <span className="num">{fmt.short(m.createdAt)}</span>
                    {m.user ? ` · ${m.user.name}` : ""}
                    {m.order && <> · <Link to={`/admin/commandes/${m.order.id}`} className="num">{m.order.number}</Link></>}
                    {m.note && !m.order ? ` · ${m.note}` : ""}
                  </span>
                </span>
                <span className={cx("text-end font-semibold", onReserved ? "text-encre-2" : m.delta < 0 ? "text-alerte" : "text-succes")}>
                  <Num>{m.delta > 0 ? "+" : "−"}{Math.abs(m.delta)}</Num>
                  {onReserved && <span className="block text-xs font-normal">{t("stock.moves.reserved")}</span>}
                </span>
              </li>
            );
          })}
        </ol>
        {state.page < state.pages && <Button busy={state.loading} onClick={() => void load(state.page + 1)}>{t("stock.moves.more")}</Button>}
      </div>
    </Sheet>
  );
}
