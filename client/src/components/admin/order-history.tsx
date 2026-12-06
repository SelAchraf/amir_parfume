import { useEffect, useState, type ReactNode } from "react";
import type { OrderDetail } from "~/types/admin";
import { whatsappLink } from "~/lib/phone";
import { CallForm, CallbackBadge } from "./call-form";
import { AdminIcon, type AdminIconName } from "./icons";
import { useAdminI18n, useLabels } from "./i18n";
import { STATUS_TONE } from "./labels";
import { filterHistory, groupByDay, historyOf, newestCalls, type HistoryEntry, type HistoryFilter } from "./order-view";
import { Badge, Num, Panel, buttonClass, cx } from "./ui";

/** What this number did before: orders, delivered, returned (in red: the agent should know), cancelled. */
export function PhoneHistoryLine({ history: h }: { history: OrderDetail["phoneHistory"] }) {
  const { t } = useAdminI18n();
  if (h.total === 0) return <p className="text-sm font-semibold">{t("order.phone.firstOrder")}</p>;
  return (
    <p className="text-sm">
      <span className="num font-semibold">{t("order.phone.histOrders", { count: h.total })}</span>
      <span className="num"> · {t("order.phone.histDelivered", { count: h.delivered })}</span>
      {h.returned > 0 && <strong className="text-alerte num"> · {t("order.phone.histReturned", { count: h.returned })}</strong>}
      {h.cancelled > 0 && <span className="num"> · {t("order.phone.histCancelled", { count: h.cancelled })}</span>}
    </p>
  );
}

/** Day and time. Not a `<Num>`: the Arabic format carries its own direction marks, which a forced LTR run scrambles. */
function DateText({ at, className }: { at: string; className?: string }) {
  const { fmt } = useAdminI18n();
  return <bdi className={cx("num whitespace-nowrap", className)}>{fmt.short(at)}</bdi>;
}

/** A note someone typed, quoted. */
const Quote = ({ children }: { children: string }) => (
  <p className="text-encre-2 mt-1 break-words whitespace-pre-line">
    {"«\u00a0"}<bdi>{children}</bdi>{"\u00a0»"}
  </p>
);

// ───────────── « Appel de confirmation » ─────────────

/** Everything for the call on one panel (D-009, D-057): dial, what to know first, the outcome, the earlier attempts. */
export function CallPanel({ order: o, onDone }: { order: OrderDetail; onDone: (o: OrderDetail) => void }) {
  const { t } = useAdminI18n();
  const labels = useLabels();
  const calls = newestCalls(o);
  const last = calls[0];
  return (
    <Panel>
      <h2 className="sr-only">{t("order.callTitle")}</h2>
      <div className="grid gap-5">
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {o.phoneNormalized && (
              <>
                <a href={`tel:${o.phoneNormalized}`} className={cx(buttonClass("primary", "lg"), "flex-1 sm:flex-none")}>
                  <AdminIcon name="phone" className="size-5" />
                  {t("order.callNow")} <Num className="whitespace-nowrap">{o.phoneDisplay}</Num>
                </a>
                <a href={whatsappLink(o.phoneNormalized, t("order.customer.whatsapp", { number: o.number }))} target="_blank" rel="noopener noreferrer" className={cx(buttonClass("secondary", "lg"), "flex-1 sm:flex-none")}>
                  WhatsApp
                </a>
              </>
            )}
            {o.nextCallAt && <CallbackBadge at={o.nextCallAt} />}
          </div>
          <div className="grid gap-1">
            <PhoneHistoryLine history={o.phoneHistory} />
            <p className="text-encre-2 text-sm">
              {last ? (
                <>
                  <span className="num">{t("order.calls.count", { count: calls.length })}</span> · {t("order.calls.last", { outcome: labels.callOutcome(last.outcome) })} <DateText at={last.createdAt} />
                </>
              ) : (
                t("order.calls.none")
              )}
            </p>
          </div>
        </div>

        <div className="border-trait grid gap-3 border-t pt-4">
          <div>
            <h3 className="font-sans text-sm font-bold">{t("order.calls.result")}</h3>
            <p className="text-encre-2 mt-0.5 text-xs">{t("order.callHint")}</p>
          </div>
          <CallForm orderId={o.id} onDone={onDone} />
        </div>

        {calls.length > 0 && (
          <div className="border-trait border-t pt-4">
            <h3 className="font-sans text-sm font-bold">{t("order.calls.past")}</h3>
            <ul className="divide-trait mt-1 divide-y text-sm">
              {calls.map((c) => (
                <li key={c.id} className="py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span>
                      <span className="font-semibold">{labels.callOutcome(c.outcome)}</span>
                      {c.agent && <span className="text-encre-2"> · <bdi>{c.agent.name}</bdi></span>}
                    </span>
                    <DateText className="text-encre-2 text-xs" at={c.createdAt} />
                  </div>
                  {c.callbackAt && <p className="text-encre-2">{t("order.calls.callback")} <DateText at={c.callbackAt} /></p>}
                  {c.note && <Quote>{c.note}</Quote>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}

// ───────────── « Historique » ─────────────

const FILTERS: HistoryFilter[] = ["all", "status", "call"];

export function Timeline({ order: o }: { order: OrderDetail }) {
  const { t, fmt } = useAdminI18n();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  // The page stays open all day: « Aujourd’hui » must not outlive midnight.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const days = groupByDay(filterHistory(historyOf(o), filter), now);
  return (
    <Panel>
      <h2 className="sr-only">{t("order.timeline.title")}</h2>
      <div role="group" aria-label={t("order.timeline.filter")} className="border-trait-fort inline-flex overflow-hidden rounded-xs border">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cx(
              "h-10 px-4 text-sm font-semibold transition-colors duration-150 ease-expo focus-visible:outline-offset-[-4px]",
              filter === f ? "bg-encre text-nacre" : "bg-nacre text-encre-2 hover:bg-poudre hover:text-encre",
            )}
          >
            {t(`order.timeline.show.${f}`)}
          </button>
        ))}
      </div>
      {days.length === 0 && <p className="text-encre-2 mt-5 text-sm">{t(filter === "call" ? "order.calls.none" : "order.timeline.empty")}</p>}
      {days.map((d) => (
        <section key={d.key} className="mt-5">
          <h3 className="font-sans text-[13px] font-bold">{d.day ? t(`order.timeline.${d.day}`) : fmt.day(d.at)}</h3>
          <ol className="mt-3">
            {d.entries.map((e, i) => (
              <Entry key={`${e.kind}-${e.id}`} entry={e} source={o.source} last={i === d.entries.length - 1} />
            ))}
          </ol>
        </section>
      ))}
    </Panel>
  );
}

/** Time, marker, text. A status change is a square with an arrow, a call a round handset: told apart without colour. */
function Entry({ entry: e, source, last }: { entry: HistoryEntry; source: OrderDetail["source"]; last: boolean }) {
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  let icon: AdminIconName;
  let title: ReactNode;
  let who: string | null;
  let note: string | null;
  if (e.kind === "call") {
    icon = "phone";
    title = <span className="font-semibold">{t("order.timeline.call", { outcome: labels.callOutcome(e.call.outcome) })}</span>;
    who = e.call.agent?.name ?? null;
    note = e.call.note;
  } else {
    const { fromStatus: from, toStatus: to, user } = e.event;
    icon = from ? "arrow-end" : source === "WEB" ? "orders" : "shop";
    title = (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {from ? (
          <>
            <Badge tone={STATUS_TONE[from]}>{labels.orderStatus(from)}</Badge>
            <AdminIcon name="arrow-end" className="text-encre-2 size-3.5 rtl:-scale-x-100" />
            <span className="sr-only">{t("order.timeline.to")}</span>
          </>
        ) : (
          <span className="font-semibold">{t("order.timeline.created")}</span>
        )}
        <Badge tone={STATUS_TONE[to]}>{labels.orderStatus(to)}</Badge>
      </span>
    );
    who = user?.name ?? (from ? t("order.timeline.auto") : null);
    note = e.event.note;
  }
  return (
    <li className="grid grid-cols-[2.5rem_1.75rem_minmax(0,1fr)] gap-x-3 text-sm">
      <Num className="text-encre-2 pt-1 text-xs leading-5">{fmt.time(e.at)}</Num>
      <span aria-hidden className="flex flex-col items-center">
        <span className={cx("border-trait-fort grid size-7 shrink-0 place-items-center border", e.kind === "call" ? "bg-poudre rounded-full" : "bg-nacre rounded-xs")}>
          <AdminIcon name={icon} className={cx("size-4", icon === "arrow-end" && "rtl:-scale-x-100")} />
        </span>
        {!last && <span className="bg-trait w-px flex-1" />}
      </span>
      <div className={cx("min-w-0 pt-1", last ? "pb-1" : "pb-5")}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {title}
          {who && <bdi className="text-encre-2">{who}</bdi>}
        </div>
        {e.kind === "call" && e.call.callbackAt && <p className="text-encre-2">{t("order.calls.callback")} <DateText at={e.call.callbackAt} /></p>}
        {note && <Quote>{note}</Quote>}
      </div>
    </li>
  );
}
