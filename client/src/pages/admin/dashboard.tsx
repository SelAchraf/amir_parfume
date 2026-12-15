import { useState, type ReactNode } from "react";
import { Form, Link, useNavigation } from "react-router";
import { Trans } from "react-i18next";
import type { Route } from "./+types/dashboard";
import { catalog, dashboard, orders } from "~/services/admin";
import { Button, DateField, Num, PageHeader, Panel, cx, NUM_COL } from "~/components/admin/ui";
import { AdminIcon } from "~/components/admin/icons";
import { IN_FLIGHT } from "~/components/admin/labels";
import { useAdminI18n, useLabels } from "~/components/admin/i18n";
import { PRESETS, presetOf, presetRange, rangeParts } from "~/components/admin/periods";
import { SERIES, SalesChart } from "~/components/admin/sales-chart";
import type { DashboardStats, OrderStatus } from "~/types/admin";
import { Contain } from "~/app/failure";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Takings for a period (D-044), what needs doing now, and stock alerts.
 * A vendeur's figures are their own counter sales only; the server enforces it (D-015).
 */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const sp = new URL(request.url).searchParams;
  const du = sp.get("du") ?? "";
  const au = sp.get("au") ?? "";
  const range = DAY_RE.test(du) && DAY_RE.test(au) && du <= au ? { from: du, to: au } : presetRange("30j");
  const [stats, pulse, drafts, low, noArabic] = await Promise.all([
    dashboard.stats(range),
    orders.pulse(),
    catalog.products({ pageSize: 1, status: "DRAFT" }),
    catalog.products({ pageSize: 100, lowStock: "true" }),
    // Online products the Arabic site shows partly in French (i18n audit P3).
    catalog.products({ pageSize: 1, status: "ACTIVE", arabic: "missing" }),
  ]);
  return { stats, toConfirm: pulse.toConfirm, drafts: drafts.total, low: low.items, noArabic: noArabic.total };
}

/** "du 3 nov. au 2 déc. 2026" / "le 2 déc. 2026" in the admin language. */
function useRangeLabel() {
  const { t, locale } = useAdminI18n();
  return (r: { from: string; to: string }) => {
    const p = rangeParts(r, locale);
    return "day" in p ? t("periods.onDay", { day: p.day }) : t("periods.range", p);
  };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { t } = useAdminI18n();
  const rangeLabel = useRangeLabel();
  const { stats, toConfirm, drafts, low, noArabic } = loaderData;
  const mine = stats.scope === "me";
  const lowRows = low.flatMap((p) =>
    // `available` follows the opened bottle for a décant (D-082).
    p.variants.filter((v) => v.isActive && v.available <= v.lowStockThreshold).map((v) => ({ p, v, available: v.available })),
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("shell.nav.dashboard")} description={t(mine ? "dashboard.mineIn" : "dashboard.allIn", { range: rangeLabel(stats.period) })} />

      <Now toConfirm={toConfirm} pipeline={stats.pipeline} drafts={drafts} lowCount={lowRows.length} mine={mine} />
      {!mine && noArabic > 0 && (
        <p className="text-encre-2 -mt-3 text-sm">
          {t("dashboard.noArabic", { count: noArabic })}{" "}
          <Link to="/admin/produits?status=ACTIVE&arabic=missing" className="text-accent font-semibold">{t("common.view")}</Link>
        </p>
      )}

      <PeriodPicker period={stats.period} />

      <Takings stats={stats} />

      <Panel
        title={t(stats.period.granularity === "month" ? "dashboard.byMonth" : "dashboard.byDay")}
        description={t("dashboard.chartHint")}
      >
        <Contain name="sales-chart" fallback={<p className="text-encre-2 text-sm">{t("dashboard.chartFailed")}</p>}><SalesChart points={stats.series} showWeb={!mine} /></Contain>
      </Panel>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Panel title={t("dashboard.top")} description={t("dashboard.topHint")}>
          <TopProducts items={stats.topProducts} />
        </Panel>
        {stats.web && (
          <div className="grid content-start gap-6">
          <Panel title={t("dashboard.web")} description={t("dashboard.webHint")}>
            <WebFunnel web={stats.web} period={stats.period} />
          </Panel>
          {stats.sellers && (
            <Panel title={t("dashboard.sellers")}>
              <Sellers rows={stats.sellers} />
            </Panel>
          )}
          </div>
        )}
        {mine && <LowStock rows={lowRows} />}
      </div>

      {stats.web && (
        <Panel title={t("dashboard.wilayas")} description={t("dashboard.wilayasHint")}>
          <Wilayas rows={stats.web.wilayas} />
        </Panel>
      )}
    </div>
  );
}

// ─────────── Right now ───────────

/** Each card opens the list it counts, already filtered. */
function Now({ toConfirm, pipeline, drafts, lowCount, mine }: { toConfirm: number; pipeline: DashboardStats["pipeline"]; drafts: number; lowCount: number; mine: boolean }) {
  const { t, fmt } = useAdminI18n();
  const cells: { key: string; label: string; value: ReactNode; to: string; alert?: boolean; hint?: string }[] = [
    { key: "toConfirm", label: t("dashboard.now.toConfirm"), value: toConfirm, to: "/admin/commandes?status=NOUVELLE", alert: toConfirm > 0 },
    ...(pipeline
      ? [{ key: "pipeline", label: t("dashboard.now.pipeline"), value: <Num>{fmt.money(pipeline.amountDa)}</Num>, to: `/admin/commandes?status=${IN_FLIGHT.join(",")}&source=WEB`, hint: t("dashboard.now.pipelineHint", { count: pipeline.count }) }]
      : []),
    { key: "low", label: t("dashboard.now.low"), value: lowCount, to: "/admin/stock?filter=low", alert: lowCount > 0 },
    ...(!mine ? [{ key: "drafts", label: t("dashboard.now.drafts"), value: drafts, to: "/admin/produits?status=DRAFT" }] : []),
  ];
  return (
    // 1 px gaps over the border colour draw the dividers in every layout (1, 2 or 4 columns).
    <ul className={cx("border-trait bg-trait grid gap-px overflow-hidden rounded-xs border", cells.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
      {cells.map((c) => (
        <li key={c.key} className="bg-nacre flex">
          <Link
            to={c.to}
            className="group hover:bg-papier relative flex w-full items-start justify-between gap-3 px-5 py-4 no-underline transition-colors focus-visible:-outline-offset-2"
          >
            <span className="min-w-0">
              <span className="text-encre-2 block text-[13px]">{c.label}</span>
              <span className={cx("num mt-1 block text-xl font-bold", c.alert && "text-alerte")}>{c.value}</span>
              {c.hint && <span className="text-encre-2 mt-0.5 block text-xs">{c.hint}</span>}
            </span>
            <AdminIcon
              name="chevron-end"
              className="text-encre-2 group-hover:text-encre mt-0.5 size-4 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ─────────── Period ───────────

const SEGMENT = "flex h-[34px] pointer-coarse:h-10 items-center rounded-[1px] px-3 text-[13px] font-semibold no-underline transition-colors";

function PeriodPicker({ period }: { period: DashboardStats["period"] }) {
  const { t } = useAdminI18n();
  const nav = useNavigation();
  const current = presetOf(period);
  const [custom, setCustom] = useState(current === null);
  const busy = nav.state === "loading" && nav.location.pathname === "/admin";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label={t("periods.label")} className="border-trait-fort bg-nacre flex flex-wrap rounded-xs border p-0.5">
        {PRESETS.map((p) => {
          const r = presetRange(p);
          const on = current === p && !custom;
          return (
            <Link
              key={p}
              to={`?du=${r.from}&au=${r.to}`}
              preventScrollReset
              aria-current={on ? "true" : undefined}
              onClick={() => setCustom(false)}
              className={cx(SEGMENT, on ? "bg-accent text-on-accent" : "text-encre-2 hover:text-encre hover:bg-papier")}
            >
              {t(`periods.${p}`)}
            </Link>
          );
        })}
        <button
          type="button"
          aria-expanded={custom}
          aria-controls="period-dates"
          onClick={() => setCustom((c) => !c)}
          className={cx(SEGMENT, custom ? "bg-accent text-on-accent" : "text-encre-2 hover:text-encre hover:bg-papier")}
        >
          {t("periods.custom")}
        </button>
      </nav>
      {custom && (
        <Form id="period-dates" method="get" preventScrollReset className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <DateField label={t("periods.from")} name="du" required defaultValue={period.from} />
          <DateField label={t("periods.to")} name="au" required defaultValue={period.to} />
          <Button type="submit" variant="primary" className="max-sm:col-span-2">{t("periods.show")}</Button>
        </Form>
      )}
      {busy && <span role="status" className="text-encre-2 text-xs">{t("periods.updating")}</span>}
    </div>
  );
}

// ─────────── Takings ───────────

/** Past this rise (%), the earlier period was too small to compare with: only its amount is shown. */
const MAX_DELTA = 200;

function Takings({ stats }: { stats: DashboardStats }) {
  const { t, fmt } = useAdminI18n();
  const r = stats.realised;
  const delta = r.previousAmountDa ? Math.round(((r.amountDa - r.previousAmountDa) / r.previousAmountDa) * 100) : null;
  return (
    <dl className={cx("border-trait bg-nacre grid divide-trait rounded-xs border max-md:divide-y md:divide-x", r.web ? "md:grid-cols-[1.4fr_1fr_1fr]" : "md:grid-cols-[1.4fr_1fr]")}>
      <div className="px-5 py-5">
        <dt className="text-encre-2 text-[13px]">{t(stats.scope === "me" ? "dashboard.takings.mine" : "dashboard.takings.all")}</dt>
        <dd className="mt-1 text-[1.75rem] leading-tight font-bold"><Num>{fmt.money(r.amountDa)}</Num></dd>
        <dd className="text-encre-2 mt-1 text-xs">
          {delta === null ? (
            r.previousCount ? null : t("dashboard.takings.nothingBefore")
          ) : delta > MAX_DELTA ? (
            <>{t("dashboard.takings.before")} <Num>{fmt.money(r.previousAmountDa)}</Num></>
          ) : (
            <>
              <Num className={cx("font-semibold", delta > 0 ? "text-succes" : delta < 0 ? "text-alerte" : "text-encre")}>
                {delta > 0 ? "+" : delta < 0 ? "−" : ""}
                {fmt.percent(Math.abs(delta))}
              </Num>{" "}
              {t("dashboard.takings.vsBefore", { days: stats.period.days })} (<Num>{fmt.money(r.previousAmountDa)}</Num>)
            </>
          )}
        </dd>
      </div>
      <div className="px-5 py-5">
        <dt className="text-encre-2 text-[13px]">{t("dashboard.takings.sales")}</dt>
        <dd className="num mt-1 text-xl font-bold">{r.count}</dd>
        <dd className="text-encre-2 mt-1 text-xs">
          <span className="num">{t("dashboard.takings.units", { count: r.units })}</span> · {t("dashboard.takings.basket")} <Num>{fmt.money(r.averageDa)}</Num>
        </dd>
      </div>
      {r.web && (
        <div className="px-5 py-5">
          <dt className="text-encre-2 text-[13px]">{t("dashboard.takings.split")}</dt>
          <dd className="mt-1.5 grid gap-1 text-sm">
            <Split label={t("chart.web")} value={r.web} total={r.amountDa} tone={SERIES.web.className} />
            <Split label={t("chart.boutique")} value={r.boutique} total={r.amountDa} tone={SERIES.boutique.className} />
          </dd>
        </div>
      )}
    </dl>
  );
}

function Split({ label, value, total, tone }: { label: string; value: { count: number; amountDa: number }; total: number; tone: string }) {
  const { fmt } = useAdminI18n();
  const share = total ? Math.round((value.amountDa / total) * 100) : 0;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2">
        <span aria-hidden className={cx("size-2.5 rounded-xs", tone)} />
        {label}
      </span>
      <Num>
        <strong>{fmt.money(value.amountDa)}</strong> <span className="text-encre-2 text-xs">{fmt.percent(share)}</span>
      </Num>
    </div>
  );
}

// ─────────── Tables ───────────

const TH = "py-2 text-xs font-semibold text-encre-2";

function TopProducts({ items }: { items: DashboardStats["topProducts"] }) {
  const { t, fmt } = useAdminI18n();
  if (!items.length) return <p className="text-encre-2 text-sm">{t("dashboard.noSales")}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-trait border-b">
          <th scope="col" className={cx(TH, "text-start")}>{t("dashboard.product")}</th>
          <th scope="col" className={cx(TH, NUM_COL, "ps-2 sm:w-20")}>{t("dashboard.units")}</th>
          <th scope="col" className={cx(TH, NUM_COL, "ps-3 sm:w-32")}>{t("dashboard.amount")}</th>
        </tr>
      </thead>
      <tbody className="divide-trait divide-y">
        {items.map((p, i) => (
          <tr key={p.productId ?? p.name}>
            <td className="pe-3">
              <span className="text-encre-2 num me-2 inline-block w-4 text-end text-xs max-sm:hidden">{i + 1}</span>
              {p.productId ? <Link to={`/admin/produits/${p.productId}`} className="inline-block py-2.5 font-semibold no-underline hover:underline">{p.name}</Link> : <span className="font-semibold">{p.name}</span>}
            </td>
            <td className={cx(NUM_COL, "num py-2 font-semibold")}>{p.units}</td>
            <td className={cx(NUM_COL, "py-2 ps-3")}><Num>{fmt.money(p.amountDa)}</Num></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const FUNNEL: OrderStatus[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"];

function WebFunnel({ web, period }: { web: NonNullable<DashboardStats["web"]>; period: DashboardStats["period"] }) {
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-3 gap-4">
        <div>
          <dt className="text-encre-2 text-[13px]">{t("dashboard.received")}</dt>
          <dd className="num mt-0.5 text-xl font-bold">{web.received}</dd>
          <dd className="text-encre-2 text-xs"><Num>{fmt.money(web.receivedDa)}</Num></dd>
        </div>
        <div>
          <dt className="text-encre-2 text-[13px]">{t("dashboard.confirmationRate")}</dt>
          <dd className="mt-0.5 text-xl font-bold"><Num>{fmt.percent(web.confirmationRate)}</Num></dd>
          <dd className="text-encre-2 text-xs">{t("dashboard.ofProcessed")}</dd>
        </div>
        <div>
          <dt className="text-encre-2 text-[13px]">{t("dashboard.deliveryRate")}</dt>
          <dd className="mt-0.5 text-xl font-bold"><Num>{fmt.percent(web.deliveryRate)}</Num></dd>
          <dd className="text-encre-2 text-xs">{t("dashboard.ofHanded")}</dd>
        </div>
      </dl>
      <ul className="divide-trait border-trait divide-y border-t text-sm">
        {FUNNEL.map((s) => (
          <li key={s} className="flex items-center justify-between">
            <Link to={`/admin/commandes?status=${s}&source=WEB&from=${period.from}&to=${period.to}`} className="flex-1 py-2.5 no-underline hover:underline">{labels.orderStatus(s)}</Link>
            <span className={cx("num", web.byStatus[s] ? "font-semibold" : "text-encre-2")}>{web.byStatus[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A return rate turns red only once enough parcels were handed over to mean something. */
const MIN_PARCELS = 5;
/** Said in words too, not by the red alone (WCAG 1.4.1, a11y audit A14). */
const high = (w: { returnRate: number | null; delivered: number; returned: number }) => (w.returnRate ?? 0) >= 30 && w.delivered + w.returned >= MIN_PARCELS;

function Wilayas({ rows }: { rows: NonNullable<DashboardStats["web"]>["wilayas"] }) {
  const { t, fmt, pick } = useAdminI18n();
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-encre-2 text-sm">{t("dashboard.noWebOrders")}</p>;
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <>
      {/* Focusable so the keyboard can scroll the columns off screen on a phone (WCAG 2.1.1, a11y audit A2). */}
      <div role="region" tabIndex={0} aria-label={t("dashboard.wilayas")} className="-mx-5 overflow-x-auto px-5 focus-visible:-outline-offset-2">
        <table className="w-full min-w-155 text-sm">
          <thead>
            <tr className="border-trait border-b">
              <th scope="col" className={cx(TH, "text-start")}>{t("dashboard.wilaya")}</th>
              <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.ordersCol")}</th>
              <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.cancelled")}</th>
              <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.delivered")}</th>
              <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.returns")}</th>
              <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.returnRate")}</th>
              <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.cashed")}</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {shown.map((w) => (
              <tr key={w.code}>
                <th scope="row" className="py-2.5 text-start font-semibold">
                  <span className="text-encre-2 num me-2 font-normal">{String(w.code).padStart(2, "0")}</span>
                  {pick(w.name, w.nameAr)}
                </th>
                <td className={cx(NUM_COL, "num py-2.5")}>{w.orders}</td>
                <td className={cx(NUM_COL, "num py-2.5")}>{w.cancelled}</td>
                <td className={cx(NUM_COL, "num py-2.5")}>{w.delivered}</td>
                <td className={cx(NUM_COL, "num py-2.5")}>{w.returned}</td>
                <td className={cx(NUM_COL, "py-2.5", high(w) && "text-alerte font-semibold")}><Num>{fmt.percent(w.returnRate)}</Num>{high(w) && <span className="ms-1.5 text-xs">{t("dashboard.highReturn")}</span>}</td>
                <td className={cx(NUM_COL, "py-2.5")}><Num>{fmt.money(w.deliveredDa)}</Num></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <Button size="sm" variant="ghost" className="mt-3" onClick={() => setAll((a) => !a)}>
          {all ? t("dashboard.showTop10") : t("dashboard.showAllWilayas", { count: rows.length })}
        </Button>
      )}
    </>
  );
}

function Sellers({ rows }: { rows: NonNullable<DashboardStats["sellers"]> }) {
  const { t, fmt } = useAdminI18n();
  if (!rows.length) return <p className="text-encre-2 text-sm">{t("dashboard.noBoutique")}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-trait border-b">
          <th scope="col" className={cx(TH, "text-start")}>{t("dashboard.seller")}</th>
          <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.tickets")}</th>
          <th scope="col" className={cx(TH, NUM_COL)}>{t("dashboard.amount")}</th>
        </tr>
      </thead>
      <tbody className="divide-trait divide-y">
        {rows.map((s, i) => (
          <tr key={s.name ?? `deleted-${i}`}>
            <th scope="row" className="py-2.5 text-start font-semibold">{s.name ?? t("dashboard.deletedAccount")}</th>
            <td className={cx(NUM_COL, "num py-2.5")}>{s.count}</td>
            <td className={cx(NUM_COL, "py-2.5")}><Num>{fmt.money(s.amountDa)}</Num></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type LowRow = { p: { id: string; nameFr: string; nameAr?: string | null; brand: { name: string } }; v: { id: string; size: number; sizeUnit: "ML" | "G"; priceDa: number }; available: number };

function LowStock({ rows }: { rows: LowRow[] }) {
  const { t, fmt, pick } = useAdminI18n();
  return (
    <Panel title={t("dashboard.low")} description={t("dashboard.lowHint")}>
      {rows.length === 0 ? (
        <p className="text-encre-2 text-sm">{t("dashboard.noLow")}</p>
      ) : (
        <ul className="divide-trait divide-y">
          {rows.slice(0, 12).map(({ p, v, available }) => (
            <li key={v.id} className="flex items-center justify-between gap-4 py-2 text-sm">
              <Link to={`/admin/produits/${p.id}`} className="font-semibold no-underline hover:underline">
                {p.brand.name} {pick(p.nameFr, p.nameAr)} <Num className="text-encre-2 font-normal">{fmt.size(v.size, v.sizeUnit)}</Num>
              </Link>
              <span className="num text-encre-2 whitespace-nowrap">
                <Trans t={t} i18nKey="dashboard.available" values={{ count: available }} components={[<strong key="n" className={available <= 0 ? "text-alerte" : "text-encre"} />]} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <p className="border-trait mt-2 border-t pt-3 text-sm">
          <Link to="/admin/stock?filter=low" className="text-accent inline-flex items-center gap-1 font-semibold no-underline hover:underline">
            {t("dashboard.seeAllLow")}
            {rows.length > 12 && <span className="num text-encre-2 font-normal">({rows.length})</span>}
            <AdminIcon name="chevron-end" className="size-4 rtl:-scale-x-100" />
          </Link>
        </p>
      )}
    </Panel>
  );
}
