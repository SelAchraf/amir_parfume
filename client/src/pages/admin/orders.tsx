import { Fragment } from "react";
import { Form, Link, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/orders";
import { delivery, orders } from "~/services/admin";
import { formatAlgerianMobile } from "~/lib/phone";
import { Badge, Button, EmptyState, Input, Num, PageHeader, Select, cx, buttonClass } from "~/components/admin/ui";
import { IN_FLIGHT, STATUS_TONE } from "~/components/admin/labels";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { OrderStatus } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => adminTitle("orders.title");

const FILTERS = ["q", "status", "source", "wilayaCode", "from", "to", "flagged", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, wilayas] = await Promise.all([orders.list({ ...params, pageSize: 30 }), delivery.rates()]);
  return { list, wilayas, params };
}

const TABS: (OrderStatus | "")[] = ["", "NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"];

export default function Orders({ loaderData }: Route.ComponentProps) {
  const { list, wilayas, params: current } = loaderData;
  const [params, setParams] = useSearchParams();
  const navigation = useNavigation();
  const can = useCan();
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const loading = navigation.state === "loading" && navigation.location.pathname === "/admin/commandes";
  const status = params.get("status") ?? "";
  /** Several statuses at once (`?status=CONFIRMEE,PREPAREE,EXPEDIEE`, from the dashboard) show as one extra, selected tab. */
  const group = status.includes(",") ? status.split(",").filter((s): s is OrderStatus => s in STATUS_TONE) : null;
  const groupLabel = group
    ? group.length === IN_FLIGHT.length && IN_FLIGHT.every((s) => group.includes(s))
      ? t("orders.inFlight")
      : group.map((s) => labels.orderStatus(s)).join(t("common.listSep"))
    : "";
  const all = Object.values(list.statusCounts).reduce((a, b) => a + (b ?? 0), 0);
  const filtered = FILTERS.some((k) => k !== "page" && k !== "status" && params.get(k));

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { preventScrollReset: true });
  };
  const { page: _p, ...exportParams } = current;

  return (
    <div>
      <PageHeader
        title={t("orders.title")}
        description={<span className="num">{t(filtered || status ? "orders.countFiltered" : "orders.count", { count: list.total })}</span>}
        actions={
          <>
            <Link to="/admin/commandes/a-confirmer" className={buttonClass("primary")}>
              {t("orders.queue")}{list.statusCounts.NOUVELLE ? <span className="num ms-2 opacity-80">{list.statusCounts.NOUVELLE}</span> : null}
            </Link>
            {can("orders:write") && (
              <a href={orders.exportUrl(exportParams)} download className={buttonClass("secondary")}>
                {t("orders.export")}
              </a>
            )}
          </>
        }
      />

      <nav aria-label={t("orders.status")} className="border-trait mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((s) => {
          const n = s ? (list.statusCounts[s] ?? 0) : all;
          const active = status === s;
          return (
            <Fragment key={s || "all"}>
            <button
              type="button"
              onClick={() => setParam("status", s)}
              aria-current={active ? "page" : undefined}
              className={cx(
                "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors",
                active ? "border-accent text-encre font-semibold" : "text-encre-2 hover:text-encre border-transparent",
              )}
            >
              {s ? labels.orderStatus(s) : t("orders.allStatuses")} <span className="num text-encre-2 text-xs">{n}</span>
            </button>
            {/* The group sits right after « Tous », so it is in view on a phone. */}
            {!s && group && (
              <span aria-current="page" className="border-accent text-encre -mb-px border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap">
                {groupLabel} <span className="num text-encre-2 text-xs">{group.reduce((sum, x) => sum + (list.statusCounts[x] ?? 0), 0)}</span>
              </span>
            )}
            </Fragment>
          );
        })}
      </nav>

      <Form
        role="search"
        className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(240px,2fr)_repeat(3,minmax(0,1fr))_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setParam("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <Input name="q" type="search" placeholder={t("orders.searchPlaceholder")} defaultValue={params.get("q") ?? ""} aria-label={t("orders.searchLabel")} />
        <Select aria-label={t("orders.source")} value={params.get("source") ?? ""} onChange={(e) => setParam("source", e.target.value)}>
          <option value="">{t("orders.allSources")}</option>
          <option value="WEB">{labels.source("WEB")}</option>
          <option value="BOUTIQUE">{labels.source("BOUTIQUE")}</option>
        </Select>
        <Select aria-label={t("orders.wilaya")} value={params.get("wilayaCode") ?? ""} onChange={(e) => setParam("wilayaCode", e.target.value)}>
          <option value="">{t("orders.allWilayas")}</option>
          {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} · {pick(w.nameFr, w.nameAr)}</option>)}
        </Select>
        <label className="text-encre-2 flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-accent size-4" checked={params.get("flagged") === "true"} onChange={(e) => setParam("flagged", e.target.checked ? "true" : "")} />
          {t("orders.duplicates")}
        </label>
        <Input type="date" aria-label={t("common.from")} value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} className="lg:w-38" />
        <Input type="date" aria-label={t("common.to")} value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} className="lg:w-38" />
      </Form>

      <div className={cx("border-trait bg-nacre overflow-x-auto rounded-xs border transition-opacity", loading && "opacity-60")}>
        {list.items.length === 0 ? (
          <EmptyState
            title={t(filtered || status ? "orders.emptyFiltered" : "orders.empty")}
            body={t(filtered || status ? "orders.emptyFilteredBody" : "orders.emptyBody")}
            action={(filtered || status) && <Button onClick={() => setParams(new URLSearchParams())}>{t("common.showAll")}</Button>}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">{t("orders.col.order")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("orders.col.customer")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("orders.col.delivery")}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t("orders.col.items")}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t("orders.col.total")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("orders.col.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((o) => (
                <tr key={o.id} className="hover:bg-papier">
                  <td className="px-3 py-2.5">
                    <Link to={`/admin/commandes/${o.id}`} className="num font-semibold no-underline hover:underline">{o.number}</Link>
                    <span className="text-encre-2 block text-xs">
                      <span className="num">{fmt.short(o.createdAt)}</span> · {labels.source(o.source)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="font-medium">{o.customerName}</span>
                    <span className="num text-encre-2 block text-xs" dir="ltr">{formatAlgerianMobile(o.phone)}</span>
                  </td>
                  <td className="text-encre-2 px-3 py-2.5">
                    {o.wilaya ? <><span className="num">{o.wilaya.code}</span> {pick(o.wilaya.nameFr, o.wilaya.nameAr)}</> : "—"}
                    <span className="block text-xs">{o.commune ? `${pick(o.commune.nameFr, o.commune.nameAr)} · ` : ""}{labels.deliveryMode(o.deliveryMode)}</span>
                  </td>
                  <td className="num px-3 py-2.5 text-end">{o.itemCount}</td>
                  <td className="px-3 py-2.5 text-end font-semibold whitespace-nowrap"><Num>{fmt.money(o.totalDa)}</Num></td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <Badge tone={STATUS_TONE[o.status]}>{labels.orderStatus(o.status)}</Badge>
                      {o.isFlaggedDuplicate && <Badge tone="danger">{t("orders.duplicate")}</Badge>}
                      {o.status === "NOUVELLE" && o.calls > 0 && <span className="num text-encre-2 text-xs">{t("orders.calls", { count: o.calls })}</span>}
                    </span>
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
    </div>
  );
}
