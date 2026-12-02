import { Form, Link, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/orders";
import { delivery, orders } from "~/services/admin";
import { formatDA } from "~/lib/format";
import { formatAlgerianMobile } from "~/lib/phone";
import { Badge, Button, EmptyState, Input, PageHeader, Select, cx } from "~/components/admin/ui";
import { DELIVERY_MODES, ORDER_STATUSES, STATUS_TONE, formatShort } from "~/components/admin/labels";
import type { OrderStatus } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => [{ title: "Commandes — Amir Parfume" }];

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
  const loading = navigation.state === "loading" && navigation.location.pathname === "/admin/commandes";
  const status = params.get("status") ?? "";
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
        title="Commandes"
        description={<span className="num">{list.total} commande(s){filtered || status ? " pour cette sélection" : ""}</span>}
        actions={
          <>
            <Link to="/admin/commandes/a-confirmer" className="bg-encre text-blanc inline-flex h-10 items-center rounded-xs px-4 text-sm font-semibold no-underline hover:bg-black">
              File d’appels{list.statusCounts.NOUVELLE ? <span className="num ms-2 opacity-80">{list.statusCounts.NOUVELLE}</span> : null}
            </Link>
            {can("orders:write") && (
              <a href={orders.exportUrl(exportParams)} download className="border-trait-fort bg-blanc text-encre hover:border-encre inline-flex h-10 items-center rounded-xs border px-4 text-sm font-semibold no-underline">
                Exporter (CSV)
              </a>
            )}
          </>
        }
      />

      <nav aria-label="Statut" className="border-trait mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((s) => {
          const n = s ? (list.statusCounts[s] ?? 0) : all;
          const active = status === s;
          return (
            <button
              key={s || "all"}
              type="button"
              onClick={() => setParam("status", s)}
              aria-current={active ? "page" : undefined}
              className={cx(
                "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors",
                active ? "border-encre text-encre font-semibold" : "text-encre-2 hover:text-encre border-transparent",
              )}
            >
              {s ? ORDER_STATUSES[s] : "Toutes"} <span className="num text-encre-2 text-xs">{n}</span>
            </button>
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
        <Input name="q" type="search" placeholder="N° de commande, nom, téléphone ou suivi" defaultValue={params.get("q") ?? ""} aria-label="Rechercher une commande" />
        <Select aria-label="Source" value={params.get("source") ?? ""} onChange={(e) => setParam("source", e.target.value)}>
          <option value="">Site et boutique</option>
          <option value="WEB">Site</option>
          <option value="BOUTIQUE">Boutique</option>
        </Select>
        <Select aria-label="Wilaya" value={params.get("wilayaCode") ?? ""} onChange={(e) => setParam("wilayaCode", e.target.value)}>
          <option value="">Toutes wilayas</option>
          {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.nameFr}</option>)}
        </Select>
        <label className="text-encre-2 flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-encre size-4" checked={params.get("flagged") === "true"} onChange={(e) => setParam("flagged", e.target.checked ? "true" : "")} />
          Doublons possibles
        </label>
        <Input type="date" aria-label="Du" value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} className="lg:w-38" />
        <Input type="date" aria-label="Au" value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} className="lg:w-38" />
      </Form>

      <div className={cx("border-trait bg-blanc overflow-x-auto rounded-xs border transition-opacity", loading && "opacity-60")}>
        {list.items.length === 0 ? (
          <EmptyState
            title={filtered || status ? "Aucune commande pour cette sélection" : "Aucune commande pour l’instant"}
            body={filtered || status ? "Changez d’onglet ou retirez un filtre." : "Les commandes passées sur le site apparaîtront ici, avec une alerte sonore."}
            action={(filtered || status) && <Button onClick={() => setParams(new URLSearchParams())}>Tout afficher</Button>}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">Commande</th>
                <th className="px-3 py-2.5 text-start font-semibold">Client</th>
                <th className="px-3 py-2.5 text-start font-semibold">Livraison</th>
                <th className="px-3 py-2.5 text-end font-semibold">Articles</th>
                <th className="px-3 py-2.5 text-end font-semibold">Total</th>
                <th className="px-3 py-2.5 text-start font-semibold">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((o) => (
                <tr key={o.id} className="hover:bg-papier">
                  <td className="px-3 py-2.5">
                    <Link to={`/admin/commandes/${o.id}`} className="num font-semibold no-underline hover:underline">{o.number}</Link>
                    <span className="text-encre-2 block text-xs">
                      <span className="num">{formatShort(o.createdAt)}</span> · {o.source === "WEB" ? "Site" : "Boutique"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="font-medium">{o.customerName}</span>
                    <span className="num text-encre-2 block text-xs" dir="ltr">{formatAlgerianMobile(o.phone)}</span>
                  </td>
                  <td className="text-encre-2 px-3 py-2.5">
                    {o.wilaya ? <><span className="num">{o.wilaya.code}</span> {o.wilaya.nameFr}</> : "—"}
                    <span className="block text-xs">{o.commune?.nameFr ? `${o.commune.nameFr} · ` : ""}{DELIVERY_MODES[o.deliveryMode]}</span>
                  </td>
                  <td className="num px-3 py-2.5 text-end">{o.itemCount}</td>
                  <td className="num px-3 py-2.5 text-end font-semibold whitespace-nowrap">{formatDA(o.totalDa)}</td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <Badge tone={STATUS_TONE[o.status]}>{ORDER_STATUSES[o.status]}</Badge>
                      {o.isFlaggedDuplicate && <Badge tone="danger">Doublon ?</Badge>}
                      {o.status === "NOUVELLE" && o.calls > 0 && <span className="num text-encre-2 text-xs">{o.calls} appel(s)</span>}
                    </span>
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
    </div>
  );
}
