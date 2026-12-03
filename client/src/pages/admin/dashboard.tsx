import { useState, type ReactNode } from "react";
import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/dashboard";
import { catalog, dashboard, orders } from "~/services/admin";
import { Button, Input, PageHeader, Panel, cx } from "~/components/admin/ui";
import { ORDER_STATUSES } from "~/components/admin/labels";
import { PRESETS, presetOf, presetRange, rangeLabel } from "~/components/admin/periods";
import { SERIES, SalesChart } from "~/components/admin/sales-chart";
import { formatDA } from "~/lib/format";
import type { DashboardStats, OrderStatus } from "~/types/admin";
import { useMe } from "./layout";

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
  const [stats, pulse, drafts, low] = await Promise.all([
    dashboard.stats(range),
    orders.pulse(),
    catalog.products({ pageSize: 1, status: "DRAFT" }),
    catalog.products({ pageSize: 100, lowStock: "true" }),
  ]);
  return { stats, toConfirm: pulse.toConfirm, drafts: drafts.total, low: low.items };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const { stats, toConfirm, drafts, low } = loaderData;
  const mine = stats.scope === "me";
  const lowRows = low.flatMap((p) =>
    p.variants.filter((v) => v.isActive && v.stock - v.reserved <= v.lowStockThreshold).map((v) => ({ p, v, available: v.stock - v.reserved })),
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={`Bonjour ${me.name}`} description={`${mine ? "Vos ventes en boutique" : "Ventes encaissées"} ${rangeLabel(stats.period)}.`} />

      <Now toConfirm={toConfirm} pipeline={stats.pipeline} drafts={drafts} lowCount={lowRows.length} mine={mine} />

      <PeriodPicker period={stats.period} />

      <Takings stats={stats} />

      <Panel
        title={stats.period.granularity === "month" ? "Encaissé par mois" : "Encaissé par jour"}
        description="Montant des articles des commandes livrées et des ventes en boutique, hors frais de livraison."
      >
        <SalesChart points={stats.series} showWeb={!mine} />
      </Panel>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Meilleures ventes" description="Toutes contenances confondues, sur les ventes encaissées.">
          <TopProducts items={stats.topProducts} />
        </Panel>
        {stats.web && (
          <Panel title="Commandes du site" description="Commandes reçues sur la période, selon leur statut aujourd’hui.">
            <WebFunnel web={stats.web} period={stats.period} />
          </Panel>
        )}
        {mine && <LowStock rows={lowRows} />}
      </div>

      {stats.web && (
        <Panel title="Par wilaya" description="Commandes du site reçues sur la période. Le taux de retour compare les retours aux colis remis.">
          <Wilayas rows={stats.web.wilayas} />
        </Panel>
      )}

      {!mine && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {stats.sellers && (
            <Panel title="Ventes en boutique par vendeur">
              <Sellers rows={stats.sellers} />
            </Panel>
          )}
          <LowStock rows={lowRows} />
        </div>
      )}
    </div>
  );
}

// ─────────── Right now ───────────

function Now({ toConfirm, pipeline, drafts, lowCount, mine }: { toConfirm: number; pipeline: DashboardStats["pipeline"]; drafts: number; lowCount: number; mine: boolean }) {
  const cells: { label: string; value: ReactNode; to: string; alert?: boolean; hint?: string }[] = [
    { label: "Commandes à confirmer", value: toConfirm, to: "/admin/commandes/a-confirmer", alert: toConfirm > 0 },
    ...(pipeline ? [{ label: "Confirmé, pas encore livré", value: formatDA(pipeline.amountDa), to: "/admin/commandes?source=WEB", hint: `${pipeline.count} commande${pipeline.count > 1 ? "s" : ""} à encaisser, livraison comprise` }] : []),
    { label: "Contenances en stock bas", value: lowCount, to: "/admin/stock?filter=low", alert: lowCount > 0 },
    ...(!mine ? [{ label: "Brouillons à terminer", value: drafts, to: "/admin/produits?status=DRAFT" }] : []),
  ];
  return (
    <dl className={cx("border-trait bg-nacre grid divide-trait rounded-xs border max-sm:divide-y sm:divide-x", cells.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
      {cells.map((c) => (
        <div key={c.label} className="px-5 py-4">
          <dt className="text-encre-2 text-[13px]">{c.label}</dt>
          <dd className={cx("num mt-1 text-xl font-bold", c.alert && "text-alerte")}>
            <Link to={c.to} className="no-underline hover:underline">{c.value}</Link>
          </dd>
          {c.hint && <dd className="text-encre-2 mt-0.5 text-xs">{c.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

// ─────────── Period ───────────

function PeriodPicker({ period }: { period: DashboardStats["period"] }) {
  const nav = useNavigation();
  const current = presetOf(period);
  const [custom, setCustom] = useState(current === null);
  const busy = nav.state === "loading" && nav.location.pathname === "/admin";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <nav aria-label="Période" className="border-trait-fort bg-nacre flex flex-wrap rounded-xs border p-0.5">
        {PRESETS.map((p) => {
          const r = presetRange(p.id);
          const on = current === p.id && !custom;
          return (
            <Link
              key={p.id}
              to={`?du=${r.from}&au=${r.to}`}
              preventScrollReset
              aria-current={on ? "true" : undefined}
              onClick={() => setCustom(false)}
              className={cx("rounded-[1px] px-3 py-1.5 text-[13px] font-semibold no-underline transition-colors", on ? "bg-accent text-on-accent" : "text-encre-2 hover:text-encre hover:bg-papier")}
            >
              {p.label}
            </Link>
          );
        })}
        <button
          type="button"
          aria-expanded={custom}
          onClick={() => setCustom((c) => !c)}
          className={cx("rounded-[1px] px-3 py-1.5 text-[13px] font-semibold transition-colors", custom ? "bg-accent text-on-accent" : "text-encre-2 hover:text-encre hover:bg-papier")}
        >
          Dates…
        </button>
      </nav>
      {custom && (
        <Form method="get" preventScrollReset className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[13px] font-semibold">
            Du
            <Input type="date" name="du" required defaultValue={period.from} className="num w-40" />
          </label>
          <label className="grid gap-1 text-[13px] font-semibold">
            Au
            <Input type="date" name="au" required defaultValue={period.to} className="num w-40" />
          </label>
          <Button type="submit" variant="primary">Afficher</Button>
        </Form>
      )}
      {busy && <span role="status" className="text-encre-2 text-xs">Mise à jour…</span>}
    </div>
  );
}

// ─────────── Takings ───────────

function Takings({ stats }: { stats: DashboardStats }) {
  const r = stats.realised;
  const delta = r.previousAmountDa ? Math.round(((r.amountDa - r.previousAmountDa) / r.previousAmountDa) * 100) : null;
  return (
    <dl className={cx("border-trait bg-nacre grid divide-trait rounded-xs border max-md:divide-y md:divide-x", r.web ? "md:grid-cols-[1.4fr_1fr_1fr]" : "md:grid-cols-[1.4fr_1fr]")}>
      <div className="px-5 py-5">
        <dt className="text-encre-2 text-[13px]">{stats.scope === "me" ? "Mes ventes encaissées" : "Encaissé"}</dt>
        <dd className="num mt-1 text-[1.75rem] leading-tight font-bold">{formatDA(r.amountDa)}</dd>
        <dd className="text-encre-2 mt-1 text-xs">
          {delta === null ? (
            r.previousCount ? null : "Rien sur la période précédente."
          ) : (
            <>
              <span className={cx("num font-semibold", delta > 0 ? "text-succes" : delta < 0 ? "text-alerte" : "text-encre")}>
                {delta > 0 ? "+" : delta < 0 ? "−" : ""}
                {Math.abs(delta)} %
              </span>{" "}
              par rapport aux {stats.period.days} jours précédents (<span className="num">{formatDA(r.previousAmountDa)}</span>)
            </>
          )}
        </dd>
      </div>
      <div className="px-5 py-5">
        <dt className="text-encre-2 text-[13px]">Ventes</dt>
        <dd className="num mt-1 text-xl font-bold">{r.count}</dd>
        <dd className="text-encre-2 mt-1 text-xs">
          <span className="num">{r.units}</span> article{r.units > 1 ? "s" : ""} · panier moyen <span className="num">{formatDA(r.averageDa)}</span>
        </dd>
      </div>
      {r.web && (
        <div className="px-5 py-5">
          <dt className="text-encre-2 text-[13px]">Site / boutique</dt>
          <dd className="mt-1.5 grid gap-1 text-sm">
            <Split label="Site" value={r.web} total={r.amountDa} tone={SERIES.web.className} />
            <Split label="Boutique" value={r.boutique} total={r.amountDa} tone={SERIES.boutique.className} />
          </dd>
        </div>
      )}
    </dl>
  );
}

function Split({ label, value, total, tone }: { label: string; value: { count: number; amountDa: number }; total: number; tone: string }) {
  const share = total ? Math.round((value.amountDa / total) * 100) : 0;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2">
        <span aria-hidden className={cx("size-2.5 rounded-xs", tone)} />
        {label}
      </span>
      <span className="num">
        <strong>{formatDA(value.amountDa)}</strong> <span className="text-encre-2 text-xs">{share} %</span>
      </span>
    </div>
  );
}

// ─────────── Tables ───────────

const TH = "py-2 text-xs font-semibold text-encre-2";

function TopProducts({ items }: { items: DashboardStats["topProducts"] }) {
  if (!items.length) return <p className="text-encre-2 text-sm">Aucune vente encaissée sur cette période.</p>;
  const max = Math.max(1, ...items.map((p) => p.units));
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-trait border-b">
          <th scope="col" className={cx(TH, "text-start")}>Produit</th>
          <th scope="col" className={cx(TH, "ps-2 text-end sm:w-20")}>Unités</th>
          <th scope="col" className={cx(TH, "ps-3 text-end sm:w-32")}>Montant</th>
        </tr>
      </thead>
      <tbody className="divide-trait divide-y">
        {items.map((p, i) => (
          <tr key={p.productId ?? p.name}>
            <td className="py-2 pe-3">
              <span className="text-encre-2 num me-2 inline-block w-4 text-end text-xs max-sm:hidden">{i + 1}</span>
              {p.productId ? <Link to={`/admin/produits/${p.productId}`} className="font-semibold no-underline hover:underline">{p.name}</Link> : <span className="font-semibold">{p.name}</span>}
              <span aria-hidden className="bg-trait mt-1 block h-1 rounded-full sm:ms-6">
                <span className="bg-accent block h-1 rounded-full" style={{ width: `${(p.units / max) * 100}%` }} />
              </span>
            </td>
            <td className="num py-2 text-end font-semibold">{p.units}</td>
            <td className="num py-2 ps-3 text-end whitespace-nowrap">{formatDA(p.amountDa)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const FUNNEL: OrderStatus[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"];

function WebFunnel({ web, period }: { web: NonNullable<DashboardStats["web"]>; period: DashboardStats["period"] }) {
  const rate = (r: number | null) => (r === null ? "—" : `${r.toLocaleString("fr-FR")} %`);
  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-3 gap-4">
        <div>
          <dt className="text-encre-2 text-[13px]">Reçues</dt>
          <dd className="num mt-0.5 text-xl font-bold">{web.received}</dd>
          <dd className="num text-encre-2 text-xs">{formatDA(web.receivedDa)}</dd>
        </div>
        <div>
          <dt className="text-encre-2 text-[13px]">Taux de confirmation</dt>
          <dd className="num mt-0.5 text-xl font-bold">{rate(web.confirmationRate)}</dd>
          <dd className="text-encre-2 text-xs">des commandes traitées</dd>
        </div>
        <div>
          <dt className="text-encre-2 text-[13px]">Taux de livraison</dt>
          <dd className="num mt-0.5 text-xl font-bold">{rate(web.deliveryRate)}</dd>
          <dd className="text-encre-2 text-xs">des colis remis</dd>
        </div>
      </dl>
      <ul className="divide-trait border-trait divide-y border-t text-sm">
        {FUNNEL.map((s) => (
          <li key={s} className="flex items-center justify-between py-1.5">
            <Link to={`/admin/commandes?status=${s}&source=WEB&from=${period.from}&to=${period.to}`} className="no-underline hover:underline">{ORDER_STATUSES[s]}</Link>
            <span className={cx("num", web.byStatus[s] ? "font-semibold" : "text-encre-2")}>{web.byStatus[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Wilayas({ rows }: { rows: NonNullable<DashboardStats["web"]>["wilayas"] }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-encre-2 text-sm">Aucune commande du site sur cette période.</p>;
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <>
      <div className="-mx-5 overflow-x-auto px-5">
        <table className="w-full min-w-155 text-sm">
          <thead>
            <tr className="border-trait border-b">
              <th scope="col" className={cx(TH, "text-start")}>Wilaya</th>
              <th scope="col" className={cx(TH, "text-end")}>Commandes</th>
              <th scope="col" className={cx(TH, "text-end")}>Annulées</th>
              <th scope="col" className={cx(TH, "text-end")}>Livrées</th>
              <th scope="col" className={cx(TH, "text-end")}>Retours</th>
              <th scope="col" className={cx(TH, "text-end")}>Taux de retour</th>
              <th scope="col" className={cx(TH, "text-end")}>Encaissé</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {shown.map((w) => (
              <tr key={w.code}>
                <th scope="row" className="py-2 text-start font-semibold">
                  <span className="text-encre-2 num me-2 font-normal">{String(w.code).padStart(2, "0")}</span>
                  {w.name}
                </th>
                <td className="num py-2 text-end">{w.orders}</td>
                <td className="num py-2 text-end">{w.cancelled}</td>
                <td className="num py-2 text-end">{w.delivered}</td>
                <td className="num py-2 text-end">{w.returned}</td>
                <td className={cx("num py-2 text-end", (w.returnRate ?? 0) >= 30 && "text-alerte font-semibold")}>{w.returnRate === null ? "—" : `${w.returnRate.toLocaleString("fr-FR")} %`}</td>
                <td className="num py-2 text-end">{formatDA(w.deliveredDa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <Button size="sm" variant="ghost" className="mt-3" onClick={() => setAll((a) => !a)}>
          {all ? "Afficher les 10 premières" : `Afficher les ${rows.length} wilayas`}
        </Button>
      )}
    </>
  );
}

function Sellers({ rows }: { rows: NonNullable<DashboardStats["sellers"]> }) {
  if (!rows.length) return <p className="text-encre-2 text-sm">Aucune vente en boutique sur cette période.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-trait border-b">
          <th scope="col" className={cx(TH, "text-start")}>Vendeur</th>
          <th scope="col" className={cx(TH, "text-end")}>Tickets</th>
          <th scope="col" className={cx(TH, "text-end")}>Montant</th>
        </tr>
      </thead>
      <tbody className="divide-trait divide-y">
        {rows.map((s) => (
          <tr key={s.name}>
            <th scope="row" className="py-2 text-start font-semibold">{s.name}</th>
            <td className="num py-2 text-end">{s.count}</td>
            <td className="num py-2 text-end">{formatDA(s.amountDa)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type LowRow = { p: { id: string; nameFr: string; brand: { name: string } }; v: { id: string; size: number; sizeUnit: "ML" | "G"; priceDa: number }; available: number };

function LowStock({ rows }: { rows: LowRow[] }) {
  return (
    <Panel title="Stock bas" description="Contenances dont le stock disponible est au niveau du seuil d’alerte ou en dessous.">
      {rows.length === 0 ? (
        <p className="text-encre-2 text-sm">Aucune alerte de stock.</p>
      ) : (
        <ul className="divide-trait divide-y">
          {rows.slice(0, 12).map(({ p, v, available }) => (
            <li key={v.id} className="flex items-center justify-between gap-4 py-2 text-sm">
              <Link to={`/admin/produits/${p.id}`} className="font-semibold no-underline hover:underline">
                {p.brand.name} {p.nameFr} <span className="text-encre-2 num font-normal">{v.size} {v.sizeUnit === "G" ? "g" : "ml"}</span>
              </Link>
              <span className="num text-encre-2 whitespace-nowrap">
                <strong className={available <= 0 ? "text-alerte" : "text-encre"}>{available}</strong> dispo
              </span>
            </li>
          ))}
          {rows.length > 12 && (
            <li className="pt-2 text-sm">
              <Link to="/admin/stock?filter=low" className="text-accent font-semibold">Voir les {rows.length} contenances</Link>
            </li>
          )}
        </ul>
      )}
    </Panel>
  );
}
