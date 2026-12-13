import { Fragment, useState } from "react";
import { Form, Link, useLocation, useNavigate, useRevalidator } from "react-router";
import type { Route } from "./+types/orders";
import { delivery, orders, ORDER_EXPORT_LIMIT } from "~/services/admin";
import { ExportMenu } from "~/components/admin/export-menu";
import { formatAlgerianMobile } from "~/lib/phone";
import { Badge, Button, DateField, RowCheck, useToast, EmptyState, ListPanel, Filters, Num, PageHeader, Select, cx, tabBarClass, tabClass, useActiveInView, NUM_COL, Pager, ListSearchInput, ListStatus, useListParams, useListSearch } from "~/components/admin/ui";
import { ADMIN_PAGE_SIZE } from "~/components/admin/list-page";
import { IN_FLIGHT, STATUS_TONE } from "~/components/admin/labels";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { OrderStatus } from "~/types/admin";
import { useCan } from "./layout";
import { CallbackBadge } from "~/components/admin/call-form";
import { waitingOrders } from "~/components/admin/call-queue";
import { callQueue, setEach } from "~/components/admin/order-view";
import { errorMessage } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("orders.title");

const FILTERS = ["q", "status", "source", "wilayaCode", "from", "to", "flagged", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, wilayas] = await Promise.all([orders.list({ ...params, pageSize: ADMIN_PAGE_SIZE }), delivery.rates()]);
  return { list, wilayas, params };
}

/** Filters behind « Filtres » on a phone. */
const MORE = ["source", "wilayaCode", "flagged", "from", "to"] as const;

const TABS: (OrderStatus | "")[] = ["", "NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"];

export default function Orders({ loaderData }: Route.ComponentProps) {
  const { list, wilayas, params: current } = loaderData;
  const { params, setParams, setParam, loading } = useListParams();
  const listSearch = useListSearch();
  const { search } = useLocation();
  const navigate = useNavigate();
  const can = useCan();
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const status = params.get("status") ?? "";
  /** Several statuses at once (`?status=CONFIRMEE,PREPAREE,EXPEDIEE`, from the dashboard) show as one extra, selected tab. */
  const group = status.includes(",") ? status.split(",").filter((s): s is OrderStatus => s in STATUS_TONE) : null;
  const groupLabel = group
    ? group.length === IN_FLIGHT.length && IN_FLIGHT.every((s) => group.includes(s))
      ? t("orders.inFlight")
      : group.map((s) => labels.orderStatus(s)).join(t("common.listSep"))
    : "";
  const statusBarRef = useActiveInView<HTMLElement>(status);
  const all = Object.values(list.statusCounts).reduce((a, b) => a + (b ?? 0), 0);
  const filtered = FILTERS.some((k) => k !== "page" && k !== "status" && params.get(k));

  const { page: _p, ...exportParams } = current;

  // The round of calls starts with the order due first (D-079 order), not the newest one on the list.
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const startCalls = async () => {
    setStarting(true);
    try {
      const first = callQueue(await waitingOrders(), "", Date.now())[0];
      if (first) void navigate(`/admin/commandes/${first.id}`, { state: { ordersSearch: search, fromCall: true } });
      else toast("success", t("order.next.none"));
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setStarting(false);
    }
  };
  const toCall = list.statusCounts.NOUVELLE ?? 0;

  // Shipping day: confirmed parcels are packed together, then marked « Préparée » in one go (UX audit 2026-12).
  // Each order goes through the usual status route, so each gets its own history line and audit entry.
  const bulk = can("orders:write") && status === "CONFIRMEE";
  const revalidator = useRevalidator();
  const [selection, setSelection] = useState<{ list: unknown; ids: Set<string> }>({ list, ids: new Set() });
  const selected = selection.list === list ? selection.ids : new Set<string>();
  const setSelected = (ids: Set<string>) => setSelection({ list, ids });
  const allOnPage = list.items.length > 0 && list.items.every((o) => selected.has(o.id));
  const toggle = (id: string) => { const n = new Set(selected); if (n.has(id)) n.delete(id); else n.add(id); setSelected(n); };
  const [preparing, setPreparing] = useState(false);
  const prepareSelected = async () => {
    setPreparing(true);
    const { done, failed } = await setEach(list.items.filter((x) => selected.has(x.id)), (id) => orders.setStatus(id, { status: "PREPAREE" }));
    setPreparing(false);
    setSelected(new Set());
    if (done) toast("success", t("orders.prepared", { count: done }));
    if (failed.length) toast("error", t("orders.prepareFailed", { numbers: failed.join(t("common.listSep")) }));
    revalidator.revalidate();
  };

  return (
    <div>
      <PageHeader
        title={t("orders.title")}
        description={<span className="num">{t(filtered || status ? "orders.countFiltered" : "orders.count", { count: list.total })}</span>}
        actions={
          <>
            {can("orders:confirm") && toCall > 0 && (!status || status === "NOUVELLE") && (
              <Button variant="primary" busy={starting} onClick={() => void startCalls()}>{t("orders.startCalls")}</Button>
            )}
            {can("orders:write") && list.total > 0 && (
              <ExportMenu
                label={t("orders.exportMenu.button")}
                count={t("orders.exportMenu.count", { count: Math.min(list.total, ORDER_EXPORT_LIMIT), n: fmt.number(Math.min(list.total, ORDER_EXPORT_LIMIT)) })}
                notice={list.total > ORDER_EXPORT_LIMIT ? t("orders.exportMenu.truncated", { total: fmt.number(list.total), limit: fmt.number(ORDER_EXPORT_LIMIT) }) : undefined}
                options={[
                  { href: orders.exportUrl(exportParams, "xlsx"), label: t("orders.exportMenu.xlsx"), hint: t("orders.exportMenu.xlsxHint"), isDefault: true },
                  { href: orders.exportUrl(exportParams, "csv"), label: t("orders.exportMenu.csv"), hint: t("orders.exportMenu.csvHint") },
                  { href: orders.exportUrl(exportParams, "csv-lines"), label: t("orders.exportMenu.csvLines"), hint: t("orders.exportMenu.csvLinesHint") },
                ]}
              />
            )}
          </>
        }
      />

      <nav ref={statusBarRef} aria-label={t("orders.status")} className={cx(tabBarClass, "mb-4")}>
        {TABS.map((s) => {
          const n = s ? (list.statusCounts[s] ?? 0) : all;
          const active = status === s;
          return (
            <Fragment key={s || "all"}>
            <button
              type="button"
              onClick={() => setParam("status", s)}
              aria-current={active ? "page" : undefined}
              data-active={active && !group}
              className={tabClass(active)}
            >
              {s ? labels.orderStatus(s) : t("orders.allStatuses")} <span className="num text-encre-2 text-xs">{n}</span>
            </button>
            {/* The group sits right after « Tous », so it is in view on a phone. */}
            {!s && group && (
              <span aria-current="page" data-active className={tabClass(true)}>
                {groupLabel} <span className="num text-encre-2 text-xs">{group.reduce((sum, x) => sum + (list.statusCounts[x] ?? 0), 0)}</span>
              </span>
            )}
            </Fragment>
          );
        })}
      </nav>

      <Form
        role="search"
        className="mb-4 flex flex-wrap gap-2 max-sm:flex-col"
        onSubmit={listSearch.onSubmit}
      >
        <div className="sm:min-w-64 sm:flex-1">
          <ListSearchInput search={listSearch} placeholder={t("orders.searchPlaceholder")} label={t("orders.searchLabel")} />
        </div>
        <Filters active={MORE.filter((k) => params.get(k)).length}>
        <Select className="sm:w-40" aria-label={t("orders.source")} value={params.get("source") ?? ""} onChange={(e) => setParam("source", e.target.value)}>
          <option value="">{t("orders.allSources")}</option>
          <option value="WEB">{labels.source("WEB")}</option>
          <option value="BOUTIQUE">{labels.source("BOUTIQUE")}</option>
        </Select>
        <Select className="sm:w-40" aria-label={t("orders.wilaya")} value={params.get("wilayaCode") ?? ""} onChange={(e) => setParam("wilayaCode", e.target.value)}>
          <option value="">{t("orders.allWilayas")}</option>
          {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} · {pick(w.nameFr, w.nameAr)}</option>)}
        </Select>
        <label className="text-encre-2 flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" className="accent-accent size-4" checked={params.get("flagged") === "true"} onChange={(e) => setParam("flagged", e.target.checked ? "true" : "")} />
          {t("orders.duplicates")}
        </label>
        <div className="flex gap-2 max-sm:flex-col">
          <DateField label={t("periods.from")} value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} />
          <DateField label={t("periods.to")} value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} />
        </div>
        </Filters>
      </Form>
      <ListStatus total={list.total} />

      {bulk && selected.size > 0 && (
        <div className="bg-accent-fond border-accent/30 text-encre mb-3 flex flex-wrap items-center gap-3 rounded-xs border px-4 py-2.5 text-sm" role="region" aria-label={t("orders.bulkRegion")}>
          <span className="num font-semibold">{t("orders.selected", { count: selected.size })}</span>
          <Button size="sm" variant="secondary" busy={preparing} onClick={() => void prepareSelected()}>{t("orders.markPrepared")}</Button>
          <button type="button" className="text-encre-2 hover:text-encre ms-auto min-h-8 text-xs underline" onClick={() => setSelected(new Set())}>{t("products.clearSelection")}</button>
        </div>
      )}

      <ListPanel loading={loading}>
        {list.items.length === 0 ? (
          <EmptyState
            title={t(filtered || status ? "orders.emptyFiltered" : "orders.empty")}
            body={t(filtered || status ? "orders.emptyFilteredBody" : "orders.emptyBody")}
            action={(filtered || status) && <Button onClick={() => setParams(new URLSearchParams())}>{t("common.showAll")}</Button>}
          />
        ) : (
          <table className="w-full min-w-160 text-sm sm:min-w-215">
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                {bulk && <th className="w-10 px-0.5"><RowCheck checked={allOnPage} onChange={() => setSelected(allOnPage ? new Set() : new Set(list.items.map((o) => o.id)))} label={t("orders.selectAll")} /></th>}
                <th className="px-3 py-2.5 text-start font-semibold max-sm:w-46">{t("orders.col.order")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("orders.col.customer")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("orders.col.delivery")}</th>
                <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("orders.col.items")}</th>
                <th className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}>{t("orders.col.total")}</th>
                <th className="px-3 py-2.5 text-start font-semibold max-sm:hidden">{t("orders.col.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((o) => {
                const href = `/admin/commandes/${o.id}`;
                const state = (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <Badge tone={STATUS_TONE[o.status]}>{labels.orderStatus(o.status)}</Badge>
                    {o.isFlaggedDuplicate && <Badge tone="danger">{t("orders.duplicate")}</Badge>}
                    {o.nextCallAt && <CallbackBadge at={o.nextCallAt} />}
                    {o.status === "NOUVELLE" && o.calls > 0 && <span className="num text-encre-2 text-xs">{t("orders.calls", { count: o.calls })}</span>}
                  </span>
                );
                return (
                // The number is the link (keyboard, new tab); a click anywhere else on the row opens the order too,
                // unless it ends a text selection or lands on the phone link.
                <tr
                  key={o.id}
                  className={cx("hover:bg-papier cursor-pointer", selected.has(o.id) && "bg-accent-fond")}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a, label") || window.getSelection()?.toString()) return;
                    void navigate(href, { state: { ordersSearch: search } });
                  }}
                >
                  {bulk && <td className="px-0.5"><RowCheck checked={selected.has(o.id)} onChange={() => toggle(o.id)} label={t("orders.select", { number: o.number })} /></td>}
                  <td className="px-3 py-2.5">
                    <Link to={href} state={{ ordersSearch: search }} className="num font-semibold whitespace-nowrap no-underline hover:underline">{o.number}</Link>
                    <span className="text-encre-2 block text-xs">
                      <span className="num">{fmt.short(o.createdAt)}</span> · {labels.source(o.source)}
                    </span>
                    <span className="mt-1.5 block sm:hidden [&_span]:whitespace-normal">{state}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="font-medium">{o.customerName}</span>
                    {o.phone && (
                      <span className="block text-xs">
                        <a href={`tel:${o.phone}`} dir="ltr" className="num text-encre-2 hover:text-encre inline-block no-underline hover:underline relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3 pointer-coarse:after:content-[''] whitespace-nowrap max-sm:py-2.5 max-sm:text-sm">{formatAlgerianMobile(o.phone)}</a>
                      </span>
                    )}
                  </td>
                  <td className="text-encre-2 px-3 py-2.5">
                    {o.wilaya ? <><span className="num">{o.wilaya.code}</span> {pick(o.wilaya.nameFr, o.wilaya.nameAr)}</> : "—"}
                    <span className="block text-xs">{o.commune ? `${pick(o.commune.nameFr, o.commune.nameAr)} · ` : ""}{labels.deliveryMode(o.deliveryMode)}</span>
                  </td>
                  <td className={cx(NUM_COL, "num px-3 py-2.5")}>{o.itemCount}</td>
                  <td className={cx(NUM_COL, "px-3 py-2.5 font-semibold")}><Num>{fmt.money(o.totalDa)}</Num></td>
                  <td className="px-3 py-2.5 max-sm:hidden">{state}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </ListPanel>

      <Pager page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} onPage={(p) => setParam("page", String(p))} />
    </div>
  );
}
