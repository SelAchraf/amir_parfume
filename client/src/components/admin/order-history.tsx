import { Fragment, useEffect, useState, type ReactNode } from "react";
import type { CallOutcome, OrderDetail, OrderStatus } from "~/types/admin";
import { CallForm, CallbackBadge } from "./call-form";
import { AdminIcon, type AdminIconName } from "./icons";
import { useAdminI18n, useLabels } from "./i18n";
import { STATUS_TONE } from "./labels";
import { filterHistory, groupByDay, historyOf, newestCalls, type HistoryEntry, type HistoryFilter } from "./order-view";
import { Badge, Num, Panel, TONE_CLASS, cx } from "./ui";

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

/** A note someone typed, set apart by its ground: quote marks break around French text in the Arabic admin. */
const Quote = ({ children }: { children: string }) => (
  <p className="bg-papier mt-2 w-fit max-w-[65ch] rounded-xs px-3 py-2 break-words whitespace-pre-line">
    <bdi>{children}</bdi>
  </p>
);

// ───────────── « Appel de confirmation » ─────────────

/** Everything for the call on one panel (D-009, D-057): what to know first, the outcome, the earlier attempts. */
/**
 * What the agent reads back on the phone, without leaving the call tab (UX audit 2026-12):
 * the lines, where it goes and the amount to collect.
 */
function CallSummary({ order: o }: { order: OrderDetail }) {
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const commune = o.commune && pick(o.commune.nameFr, o.commune.nameAr);
  // The wilaya number is its own LTR run: in a plain string it slid next to the customer's Latin address (i18n audit, step 4).
  const wilaya = o.wilaya && <><Num>{o.wilaya.code}</Num> {pick(o.wilaya.nameFr, o.wilaya.nameAr)}</>;
  return (
    <div className="border-trait grid gap-2 border-b pb-4 text-sm">
      <ul className="grid gap-1">
        {o.items.map((i) => (
          <li key={i.id}>
            <Num>{i.qty} ×</Num> <span className="font-semibold">{i.productNameSnapshot}</span> <Num>{i.variantLabelSnapshot}</Num>
            {i.variant?.decant && <span className="text-encre-2"> {t("decant.tag")}</span>}
          </li>
        ))}
      </ul>
      <p className="text-encre-2">
        {labels.deliveryMode(o.deliveryMode)}
        {commune && <> · {commune}</>}
        {wilaya && <>{commune ? t("common.listSep") : " · "}{wilaya}</>}
        {o.deliveryMode === "HOME" && o.address && <> · <bdi>{o.address}</bdi></>}
      </p>
      <p>
        {t("order.sum.toCollect")} <Num className="text-base font-bold">{fmt.money(o.totalDa)}</Num>
      </p>
    </div>
  );
}

export function CallPanel({ order: o, onDone }: { order: OrderDetail; onDone: (o: OrderDetail) => void }) {
  const { t } = useAdminI18n();
  const labels = useLabels();
  const calls = newestCalls(o);
  const last = calls[0];
  return (
    <Panel>
      <h2 className="sr-only">{t("order.callTitle")}</h2>
      <div className="grid gap-5">
        <CallSummary order={o} />
        <div className="grid gap-3">
          {o.nextCallAt && <div><CallbackBadge at={o.nextCallAt} /></div>}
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

type Tone = keyof typeof TONE_CLASS;
const STATUS_ICON: Record<OrderStatus, AdminIconName> = {
  NOUVELLE: "orders", CONFIRMEE: "check-circle", PREPAREE: "boxes", EXPEDIEE: "truck", LIVREE: "check", RETOURNEE: "return", ANNULEE: "close",
};
/** Same meaning as the status tones: red only for what needs attention (D-052). */
const CALL_TONE: Record<CallOutcome, Tone> = { CONFIRMEE: "info", RAPPELER: "warning", PAS_DE_REPONSE: "neutral", ANNULEE: "neutral", FAUX_NUMERO: "danger" };

export function Timeline({ order: o }: { order: OrderDetail }) {
  const { t, fmt } = useAdminI18n();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  // The page stays open all day: « Aujourd’hui » must not outlive midnight.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const all = historyOf(o);
  // Only one kind of entry: nothing to filter.
  const mixed = o.statusEvents.length > 0 && o.callAttempts.length > 0;
  const days = groupByDay(filterHistory(all, mixed ? filter : "all"), now);
  return (
    <Panel>
      <h2 className="sr-only">{t("order.timeline.title")}</h2>
      {mixed && (
        <div role="group" aria-label={t("order.timeline.filter")} className="border-trait-fort mb-6 inline-flex overflow-hidden rounded-xs border">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cx(
                "inline-flex h-10 items-center gap-1.5 px-3 text-sm font-semibold transition-colors duration-160 ease-expo focus-visible:outline-offset-[-4px] sm:px-4",
                filter === f ? "bg-encre text-nacre" : "bg-nacre text-encre-2 hover:bg-poudre hover:text-encre",
              )}
            >
              {t(`order.timeline.show.${f}`)} <span className="num text-xs font-medium">{filterHistory(all, f).length}</span>
            </button>
          ))}
        </div>
      )}
      {days.length === 0 && <p className="text-encre-2 text-sm">{t("order.timeline.empty")}</p>}
      <div className="grid gap-7">
        {days.map((d) => (
          <section key={d.key}>
            <h3 className="border-trait flex flex-wrap items-baseline gap-x-2 border-b pb-2 font-sans text-sm font-bold">
              {d.day && <span>{t(`order.timeline.${d.day}`)}</span>}
              <span className={cx("inline-block first-letter:uppercase", d.day && "text-encre-2 text-[13px] font-medium")}>{fmt.day(d.at)}</span>
            </h3>
            <ol className="mt-4">
              {d.entries.map((e, i) => (
                <Entry key={`${e.kind}-${e.id}`} entry={e} source={o.source} last={i === d.entries.length - 1} />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Panel>
  );
}

/** Marker, what happened, then who; the time at the end. A status is a square, a call a circle: told apart without colour. */
function Entry({ entry: e, source, last }: { entry: HistoryEntry; source: OrderDetail["source"]; last: boolean }) {
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  let icon: AdminIconName;
  let tone: Tone;
  let title: ReactNode;
  let meta: (string | null | undefined)[];
  let note: string | null;
  if (e.kind === "call") {
    icon = e.call.outcome === "FAUX_NUMERO" ? "phone-off" : "phone";
    tone = CALL_TONE[e.call.outcome];
    title = t("order.timeline.call", { outcome: labels.callOutcome(e.call.outcome) });
    meta = [e.call.agent?.name];
    note = e.call.note;
  } else {
    const { fromStatus: from, toStatus: to, user } = e.event;
    tone = STATUS_TONE[to];
    note = e.event.note;
    if (from) {
      icon = STATUS_ICON[to];
      title = labels.orderStatus(to);
      meta = [user?.name ?? t("order.timeline.auto"), t("order.timeline.before", { status: labels.orderStatus(from) })];
    } else {
      icon = source === "WEB" ? "orders" : "shop";
      title = <>{t("order.timeline.created")} <Badge tone={tone}>{labels.orderStatus(to)}</Badge></>;
      meta = [t(source === "WEB" ? "order.fromWeb" : "order.fromShop"), user?.name];
    }
  }
  const details = meta.filter(Boolean);
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-x-3 text-sm">
      <span aria-hidden className="flex flex-col items-center">
        <span className={cx("grid size-8 shrink-0 place-items-center border", TONE_CLASS[tone], e.kind === "call" ? "rounded-full" : "rounded-xs")}>
          <AdminIcon name={icon} className={cx("size-4.5", (icon === "return" || icon === "truck") && "rtl:-scale-x-100")} />
        </span>
        {!last && <span className="bg-trait my-1 w-px flex-1" />}
      </span>
      <div className={cx("min-w-0", !last && "pb-6")}>
        <p className="flex flex-wrap items-center gap-x-2 leading-5 font-bold">{title}</p>
        {details.length > 0 && (
          <p className="text-encre-2 text-[13px] leading-5">
            {details.map((x, i) => <Fragment key={i}>{i > 0 && " · "}<bdi>{x}</bdi></Fragment>)}
          </p>
        )}
        {e.kind === "call" && e.call.callbackAt && (
          <p className="mt-1 flex items-center gap-1.5 text-[13px]">
            <AdminIcon name="clock" className="size-4 shrink-0" />
            <span>{t("order.calls.callback")} <DateText at={e.call.callbackAt} /></span>
          </p>
        )}
        {note && <Quote>{note}</Quote>}
      </div>
      <time dateTime={e.at} className="text-encre-2 text-[13px] leading-5"><Num>{fmt.time(e.at)}</Num></time>
    </li>
  );
}
