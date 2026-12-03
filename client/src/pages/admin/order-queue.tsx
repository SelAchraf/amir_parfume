import { useEffect, useRef, useState } from "react";
import { Link, useOutletContext, useRevalidator } from "react-router";
import type { Route } from "./+types/order-queue";
import { orders } from "~/services/admin";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { Badge, EmptyState, Num, PageHeader, buttonClass, cx } from "~/components/admin/ui";
import { CallForm } from "~/components/admin/call-form";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { useOrderAlerts } from "~/components/admin/order-alerts";
import type { QueueItem } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => adminTitle("queue.title");

export async function clientLoader() {
  return { items: await orders.queue(), loadedAt: Date.now() };
}

const GROUP_TONE: Record<QueueItem["group"], "danger" | "warning" | "neutral" | "info"> = { due: "danger", new: "warning", retry: "neutral", later: "neutral" };

/**
 * The confirmation call list (D-009), built for a phone held in one hand (D-017):
 * one card per order, the number is a tap-to-call link, one tap per outcome.
 */
export default function OrderQueue({ loaderData }: Route.ComponentProps) {
  const { items, loadedAt } = loaderData;
  const revalidator = useRevalidator();
  const alerts = useOutletContext<ReturnType<typeof useOrderAlerts>>();
  const can = useCan();
  const { t, fmt, pick, ago } = useAdminI18n();
  const labels = useLabels();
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
        title={t("queue.title")}
        description={items.length ? <span className="num">{t("queue.summary", { count: items.length, due })}</span> : undefined}
        actions={<Link to="/admin/commandes" className="text-accent self-center text-sm font-semibold">{t("queue.allOrders")}</Link>}
      />

      {items.length === 0 ? (
        <div className="border-trait bg-nacre rounded-xs border">
          <EmptyState title={t("queue.empty")} body={t("queue.emptyBody")} />
        </div>
      ) : (
        <ol className="grid gap-3">
          {items.map((o) => {
            const expanded = open === o.id;
            const phone = formatAlgerianMobile(o.phone);
            return (
              <li key={o.id} className="border-trait bg-nacre rounded-xs border">
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : o.id)}
                  aria-expanded={expanded}
                  className="hover:bg-papier flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3 text-start"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{o.customerName}</span>
                      <Badge tone={GROUP_TONE[o.group]}>
                        {t(`queue.group.${o.group}`)}
                        {o.nextCallAt ? ` · ${fmt.short(o.nextCallAt)}` : ""}
                      </Badge>
                      {o.isFlaggedDuplicate && <Badge tone="danger">{t("orders.duplicate")}</Badge>}
                      {o.blacklisted && <Badge tone="danger">{t("queue.blocked")}</Badge>}
                    </span>
                    <span className="text-encre-2 mt-0.5 block text-xs">
                      <span className="num">{o.number}</span> · {ago(o.createdAt, loadedAt)} · {o.wilaya ? pick(o.wilaya.nameFr, o.wilaya.nameAr) : "—"}
                      {o.attempts ? <> · <span className="num">{t("orders.calls", { count: o.attempts })}</span></> : null}
                    </span>
                  </span>
                  <Num className="font-semibold whitespace-nowrap">{fmt.money(o.totalDa)}</Num>
                </button>

                {expanded && (
                  <div className="border-trait grid gap-4 border-t px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      <a href={`tel:${o.phone}`} className={cx(buttonClass("primary", "lg"), "flex-1 sm:flex-none")}>
                        {t("queue.call")} <span className="num whitespace-nowrap" dir="ltr">{phone}</span>
                      </a>
                      <a href={whatsappLink(o.phone)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "lg")}>
                        WhatsApp
                      </a>
                    </div>

                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-encre-2 text-xs">{t("orders.col.delivery")}</dt>
                        <dd>
                          {o.wilaya ? <><span className="num">{o.wilaya.code}</span> {pick(o.wilaya.nameFr, o.wilaya.nameAr)}</> : "—"}
                          {o.commune ? `${t("common.listSep")}${pick(o.commune.nameFr, o.commune.nameAr)}` : ""} · {labels.deliveryMode(o.deliveryMode)} (<Num>{fmt.money(o.deliveryFeeDa)}</Num>)
                          {o.address && <span className="text-encre-2 block">{o.address}</span>}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-encre-2 text-xs">{t("queue.history")}</dt>
                        <dd>
                          {o.history.total === 0 ? (
                            t("queue.firstOrder")
                          ) : (
                            <span className="num">
                              {t("queue.histOrders", { count: o.history.total })} · {t("queue.histDelivered", { count: o.history.delivered })}
                              {o.history.returned ? <strong className="text-alerte"> · {t("queue.histReturned", { count: o.history.returned })}</strong> : null}
                              {o.history.cancelled ? ` · ${t("queue.histCancelled", { count: o.history.cancelled })}` : ""}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-encre-2 text-xs">{t("orders.col.items")}</dt>
                        <dd>
                          <ul>
                            {o.items.map((i, n) => (
                              <li key={n}>
                                <Num>{i.qty} ×</Num> {i.productNameSnapshot} <span className="text-encre-2 num">{i.variantLabelSnapshot}</span>
                              </li>
                            ))}
                          </ul>
                        </dd>
                      </div>
                      {o.note && (
                        <div className="sm:col-span-2">
                          <dt className="text-encre-2 text-xs">{t("queue.customerNote")}</dt>
                          <dd className="bg-avis-fond rounded-xs px-3 py-2">{o.note}</dd>
                        </div>
                      )}
                      {o.lastAttempt && (
                        <div className="sm:col-span-2">
                          <dt className="text-encre-2 text-xs">{t("queue.lastCall")}</dt>
                          <dd>
                            {labels.callOutcome(o.lastAttempt.outcome)} · <span className="num">{fmt.short(o.lastAttempt.createdAt)}</span>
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
                    <Link to={`/admin/commandes/${o.id}`} className="text-accent justify-self-start text-sm font-semibold">
                      {t("queue.detail")}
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
