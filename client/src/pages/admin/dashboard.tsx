import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { catalog, orders } from "~/services/admin";
import { PageHeader, Panel } from "~/components/admin/ui";
import { formatDA } from "~/lib/format";
import { useMe } from "./layout";

/** Orders waiting and catalogue health. Sales and wilaya analytics arrive in Phase 7. */
export async function clientLoader() {
  const [pulse, all, drafts, low] = await Promise.all([
    orders.pulse(),
    catalog.products({ pageSize: 1 }),
    catalog.products({ pageSize: 1, status: "DRAFT" }),
    catalog.products({ pageSize: 100, lowStock: "true" }),
  ]);
  return { toConfirm: pulse.toConfirm, total: all.total, drafts: drafts.total, low: low.items };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const { toConfirm, total, drafts, low } = loaderData;
  return (
    <div>
      <PageHeader title={`Bonjour ${me.name}`} description="Le suivi des ventes arrivera avec la Caisse et les statistiques (phase 7)." />
      <dl className="border-trait bg-blanc mb-6 grid grid-cols-3 divide-x divide-trait rounded-xs border sm:max-w-3xl">
        <div className="p-5">
          <dt className="text-encre-2 text-[13px]">Commandes à confirmer</dt>
          <dd className={`num mt-1 text-2xl font-bold ${toConfirm ? "text-alerte" : ""}`}><Link to="/admin/commandes/a-confirmer" className="no-underline hover:underline">{toConfirm}</Link></dd>
        </div>
        <div className="p-5">
          <dt className="text-encre-2 text-[13px]">Produits au catalogue</dt>
          <dd className="num mt-1 text-2xl font-bold"><Link to="/admin/produits" className="no-underline hover:underline">{total}</Link></dd>
        </div>
        <div className="p-5">
          <dt className="text-encre-2 text-[13px]">Brouillons à terminer</dt>
          <dd className="num mt-1 text-2xl font-bold"><Link to="/admin/produits?status=DRAFT" className="no-underline hover:underline">{drafts}</Link></dd>
        </div>
      </dl>
      <Panel title="Stock bas" description="Contenances dont le stock disponible est au niveau du seuil d’alerte ou en dessous.">
        {low.length === 0 ? (
          <p className="text-encre-2 text-sm">Aucune alerte de stock.</p>
        ) : (
          <ul className="divide-trait divide-y">
            {low.flatMap((p) =>
              p.variants
                .filter((v) => v.isActive && v.stock - v.reserved <= v.lowStockThreshold)
                .map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <Link to={`/admin/produits/${p.id}`} className="font-semibold no-underline hover:underline">
                      {p.brand.name} {p.nameFr} <span className="text-encre-2 num font-normal">{v.size} {v.sizeUnit === "G" ? "g" : "ml"}</span>
                    </Link>
                    <span className="num text-encre-2">
                      <strong className={v.stock - v.reserved <= 0 ? "text-alerte" : "text-encre"}>{v.stock - v.reserved}</strong> dispo · {formatDA(v.priceDa)}
                    </span>
                  </li>
                )),
            )}
          </ul>
        )}
      </Panel>
    </div>
  );
}
