import { useEffect, useRef, useState } from "react";
import { Link, useOutletContext, useRevalidator } from "react-router";
import type { Route } from "./+types/order-queue";
import { orders } from "~/services/admin";
import { formatDA } from "~/lib/format";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { Badge, EmptyState, PageHeader } from "~/components/admin/ui";
import { CallForm } from "~/components/admin/call-form";
import { CALL_OUTCOMES, DELIVERY_MODES, ago, formatShort } from "~/components/admin/labels";
import type { useOrderAlerts } from "~/components/admin/order-alerts";
import type { QueueItem } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => [{ title: "À confirmer — Amir Parfume" }];

export async function clientLoader() {
  return { items: await orders.queue(), loadedAt: Date.now() };
}

const GROUP: Record<QueueItem["group"], { label: string; tone: "danger" | "warning" | "neutral" | "dark" }> = {
  due: { label: "Rappel à faire", tone: "danger" },
  new: { label: "Jamais appelée", tone: "warning" },
  retry: { label: "Déjà essayée", tone: "neutral" },
  later: { label: "Rappel prévu", tone: "neutral" },
};

/**
 * The confirmation call list (D-009), built for a phone held in one hand (D-017):
 * one card per order, the number is a tap-to-call link, one tap per outcome.
 */
export default function OrderQueue({ loaderData }: Route.ComponentProps) {
  const { items, loadedAt } = loaderData;
  const revalidator = useRevalidator();
  const alerts = useOutletContext<ReturnType<typeof useOrderAlerts>>();
  const can = useCan();
  const [open, setOpen] = useState<string | null>(items[0]?.id ?? null);

  // A new order arriving (pulse count change) refreshes the list.
  const lastCount = useRef(alerts?.toConfirm);
  useEffect(() => {
    if (alerts?.toConfirm !== lastCount.current) {
      lastCount.current = alerts?.toConfirm;
      if (revalidator.state === "idle") void revalidator.revalidate();
    }
  }, [alerts?.toConfirm, revalidator]);

  const due = items.filter((i) => i.group === "due" || i.group === "new").length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="À confirmer"
        description={
          items.length ? (
            <span className="num">
              {items.length} commande(s) en attente · {due} à appeler maintenant
            </span>
          ) : undefined
        }
        actions={<Link to="/admin/commandes" className="text-or-fonce self-center text-sm font-semibold">Toutes les commandes</Link>}
      />

      {items.length === 0 ? (
        <div className="border-trait bg-blanc rounded-xs border">
          <EmptyState title="Tout est confirmé" body="Aucune commande n’attend d’appel. Les nouvelles commandes du site arrivent ici automatiquement, avec une alerte sonore." />
        </div>
      ) : (
        <ol className="grid gap-3">
          {items.map((o) => {
            const expanded = open === o.id;
            const phone = formatAlgerianMobile(o.phone);
            return (
              <li key={o.id} className="border-trait bg-blanc rounded-xs border">
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : o.id)}
                  aria-expanded={expanded}
                  className="hover:bg-papier flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3 text-start"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{o.customerName}</span>
                      <Badge tone={GROUP[o.group].tone}>
                        {GROUP[o.group].label}
                        {o.nextCallAt ? ` · ${formatShort(o.nextCallAt)}` : ""}
                      </Badge>
                      {o.isFlaggedDuplicate && <Badge tone="danger">Doublon ?</Badge>}
                      {o.blacklisted && <Badge tone="danger">Numéro bloqué</Badge>}
                    </span>
                    <span className="text-encre-2 mt-0.5 block text-xs">
                      <span className="num">{o.number}</span> · {ago(o.createdAt, loadedAt)} · {o.wilaya ? `${o.wilaya.nameFr}` : "—"}
                      {o.attempts ? <> · <span className="num">{o.attempts}</span> appel(s)</> : null}
                    </span>
                  </span>
                  <span className="num font-semibold whitespace-nowrap">{formatDA(o.totalDa)}</span>
                </button>

                {expanded && (
                  <div className="border-trait grid gap-4 border-t px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      <a href={`tel:${o.phone}`} className="bg-encre text-blanc inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xs px-4 text-base font-semibold no-underline hover:bg-black sm:flex-none">
                        Appeler <span className="num whitespace-nowrap" dir="ltr">{phone}</span>
                      </a>
                      <a href={whatsappLink(o.phone)} target="_blank" rel="noopener noreferrer" className="border-trait-fort text-encre hover:border-encre inline-flex h-12 items-center justify-center rounded-xs border px-4 text-sm font-semibold no-underline">
                        WhatsApp
                      </a>
                    </div>

                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-encre-2 text-xs">Livraison</dt>
                        <dd>
                          {o.wilaya ? <><span className="num">{o.wilaya.code}</span> {o.wilaya.nameFr}</> : "—"}
                          {o.commune ? `, ${o.commune.nameFr}` : ""} · {DELIVERY_MODES[o.deliveryMode]} (<span className="num">{formatDA(o.deliveryFeeDa)}</span>)
                          {o.address && <span className="text-encre-2 block">{o.address}</span>}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-encre-2 text-xs">Historique de ce numéro</dt>
                        <dd>
                          {o.history.total === 0 ? (
                            "Premier achat"
                          ) : (
                            <span className="num">
                              {o.history.total} commande(s) · {o.history.delivered} livrée(s)
                              {o.history.returned ? <strong className="text-alerte"> · {o.history.returned} retournée(s)</strong> : null}
                              {o.history.cancelled ? ` · ${o.history.cancelled} annulée(s)` : ""}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-encre-2 text-xs">Articles</dt>
                        <dd>
                          <ul>
                            {o.items.map((i, n) => (
                              <li key={n}>
                                <span className="num">{i.qty} ×</span> {i.productNameSnapshot} <span className="text-encre-2 num">{i.variantLabelSnapshot}</span>
                              </li>
                            ))}
                          </ul>
                        </dd>
                      </div>
                      {o.note && (
                        <div className="sm:col-span-2">
                          <dt className="text-encre-2 text-xs">Note du client</dt>
                          <dd className="bg-avis-fond rounded-xs px-3 py-2">{o.note}</dd>
                        </div>
                      )}
                      {o.lastAttempt && (
                        <div className="sm:col-span-2">
                          <dt className="text-encre-2 text-xs">Dernier appel</dt>
                          <dd>
                            {CALL_OUTCOMES[o.lastAttempt.outcome]} · <span className="num">{formatShort(o.lastAttempt.createdAt)}</span>
                            {o.lastAttempt.agent ? ` · ${o.lastAttempt.agent.name}` : ""}
                            {o.lastAttempt.note && <span className="text-encre-2 block">« {o.lastAttempt.note} »</span>}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {can("orders:confirm") && (
                      <CallForm
                        orderId={o.id}
                        compact
                        onDone={() => {
                          const next = items[items.findIndex((x) => x.id === o.id) + 1];
                          setOpen(next?.id ?? null);
                          void revalidator.revalidate();
                          void alerts?.refresh();
                        }}
                      />
                    )}
                    <Link to={`/admin/commandes/${o.id}`} className="text-or-fonce justify-self-start text-sm font-semibold">
                      Détail de la commande
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
