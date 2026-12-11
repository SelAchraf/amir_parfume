import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/track";
import { apiMessage, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { normalizeAlgerianMobile } from "~/lib/phone";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { isEnded, StatusTimeline, useOrderDates } from "~/components/store/order-status";
import { ShopContact } from "~/components/store/shop-contact";
import { RequiredMark } from "~/components/ui/required-mark";
import { useOrderPdf } from "~/features/order-pdf/use-order-pdf";
import { PdfButton } from "~/features/order-pdf/pdf-button";
import type { Tracked } from "~/types/store";

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("track.title"), locale) }, { name: "robots", content: "noindex,follow" }];
}

/** Same rule as the server (store.schema.ts): AP, the year, six digits. */
const NUMBER = /^AP-\d{4}-\d{6}$/;
const clean = (n: string) => n.trim().toUpperCase().replace(/\s+/g, "");

type Outcome = { kind: "found"; order: Tracked } | { kind: "notFound" } | { kind: "network" } | { kind: "tooMany" } | null;

export default function Track() {
  const { t } = useLocale();
  const [params] = useSearchParams();
  const [number, setNumber] = useState(params.get("commande") ?? "");
  const [phone, setPhone] = useState("");
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [invalid, setInvalid] = useState<{ number: null | "empty" | "format"; phone: boolean }>({ number: null, phone: false });
  const [busy, setBusy] = useState(false);
  const result = useRef<HTMLDivElement>(null);

  // A screen reader lands on what came back: the order, or what to do when it was not found.
  useEffect(() => {
    if (outcome) result.current?.focus();
  }, [outcome]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const n = clean(number);
    const bad = { number: !n ? ("empty" as const) : !NUMBER.test(n) ? ("format" as const) : null, phone: !normalizeAlgerianMobile(phone) };
    setInvalid(bad);
    if (bad.number || bad.phone) return document.getElementById(bad.number ? "t-number" : "t-phone")?.focus();
    setBusy(true);
    setOutcome(null);
    try {
      setOutcome({ kind: "found", order: await store.track(n, phone) });
    } catch (err) {
      const { status } = apiMessage(err);
      setOutcome({ kind: status === 0 ? "network" : status === 429 ? "tooMany" : "notFound" });
    } finally {
      setBusy(false);
    }
  };
  const field = "field num aria-invalid:border-danger h-12 w-full px-3 text-start outline-none rtl:text-end";
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12 *:max-w-176 *:data-wide:max-w-264">
      <h1 className="page-title">{t("track.title")}</h1>
      <p className="text-brume mt-3">{t("track.lede")}</p>
      <form onSubmit={submit} noValidate className="mt-8 grid items-start gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <div className="grid gap-1.5">
          <label htmlFor="t-number" className="text-small font-semibold">{t("track.number")}<RequiredMark /></label>
          <input
            id="t-number" dir="ltr" autoComplete="off" enterKeyHint="next" autoCapitalize="characters" spellCheck={false} aria-required aria-invalid={Boolean(invalid.number)}
            aria-describedby={invalid.number ? "e-number" : undefined} placeholder={t("track.numberHint")} value={number}
            onChange={(e) => { setNumber(e.target.value); setInvalid((v) => ({ ...v, number: null })); }} className={field}
          />
          {invalid.number && <p id="e-number" className="text-danger text-small">{t(invalid.number === "empty" ? "track.errNumber" : "track.errFormat")}</p>}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="t-phone" className="text-small font-semibold">{t("track.phone")}<RequiredMark /></label>
          <input
            id="t-phone" autoComplete="tel-national" enterKeyHint="search" aria-required aria-invalid={invalid.phone} aria-describedby={invalid.phone ? "e-phone" : undefined}
            type="tel" inputMode="tel" dir="ltr" placeholder="0661 23 45 67" value={phone}
            onChange={(e) => { setPhone(e.target.value); setInvalid((v) => ({ ...v, phone: false })); }} className={field}
          />
          {invalid.phone && <p id="e-phone" className="text-danger text-small">{t("checkout.errPhone")}</p>}
        </div>
        <button type="submit" aria-disabled={busy || undefined} className="btn-primary h-12 px-6 aria-disabled:cursor-progress sm:mt-6.75">
          {busy ? t("track.submitBusy") : t("track.submit")}
        </button>
      </form>

      <div aria-live="polite" aria-busy={busy} data-wide={outcome?.kind === "found" || undefined}>
        {busy && (
          <div className="mt-10">
            <p className="text-brume text-sm">{t("track.searching")}</p>
            <div aria-hidden className="bg-poudre mt-4 h-40 max-w-176 motion-safe:animate-pulse" />
          </div>
        )}
        {outcome && (
          <div ref={result} tabIndex={-1} className="mt-10 scroll-mt-24 outline-none">
            {outcome.kind === "found" ? <Found order={outcome.order} />
              : outcome.kind === "notFound" ? <NotFound />
              : (
                <div className="max-w-176">
                  <p role="alert" className="border-danger/50 border px-4 py-3">{t(outcome.kind === "network" ? "checkout.errNetwork" : "track.errTooMany")}</p>
                  {outcome.kind === "tooMany" && <ShopContact className="mt-4" />}
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}

function NotFound() {
  const { t } = useLocale();
  return (
    <section aria-labelledby="h-notfound" className="border-ligne max-w-176 border-t pt-8">
      <h2 id="h-notfound" className="font-display opsz-24 text-2xl">{t("track.notFoundTitle")}</h2>
      <p className="mt-2">{t("track.notFound")}</p>
      <ul className="text-brume mt-4 grid list-disc gap-2 ps-5">
        <li>{t("track.errFormat")}</li>
        <li>{t("track.tipPhone")}</li>
      </ul>
      <p className="mt-6">{t("track.tipContact")}</p>
      <ShopContact className="mt-3" />
    </section>
  );
}

/**
 * Status card with the timeline beside it on wide screens (end side), under it on phones. A cancelled or returned
 * order says so plainly, without the timeline.
 */
function Found({ order }: { order: Tracked }) {
  const { t, path, price } = useLocale();
  const { day, stamp } = useOrderDates();
  const pdf = useOrderPdf(order);
  const ended = isEnded(order);
  const last = order.statusEvents.at(-1);
  const w = order.wilaya;
  const delay = w && !ended && order.status !== "LIVREE" ? t("track.days", { min: w.delayMinDays, max: w.delayMaxDays }) : null;
  // "ltr": codes that read left to right; "num": an amount, isolated like every price on the site.
  type Kind = "ltr" | "num" | null;
  const facts: [string, string, Kind][] = [
    [t("track.number"), order.number, "ltr"],
    [t("track.date"), day.format(new Date(order.createdAt)), null],
  ];
  if (!ended && order.status !== "LIVREE") facts.push([t("order.due"), price(order.totalDa), "num"]);
  if (delay) facts.push([t("track.delay"), delay, null]);
  if (order.carrierName) facts.push([t("track.carrier"), order.carrierName, null]);
  if (order.trackingNumber) facts.push([t("track.trackingNumber"), order.trackingNumber, "ltr"]);
  return (
    <div className={ended ? "max-w-176" : "grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16"}>
      <section aria-labelledby="h-result" className={`bg-nacre border p-5 sm:p-7 ${order.status === "RETOURNEE" ? "border-danger/50" : "border-ligne"}`}>
        <h2 id="h-result" className="font-display opsz-40 text-3xl">{t(`track.headline.${order.status}`)}</h2>
        {last && <p className="text-brume num mt-1 text-sm">{t("track.since", { date: stamp.format(new Date(last.createdAt)) })}</p>}
        <p className="mt-4 max-w-[56ch]">{t(`track.hint.${order.status}`, { total: price(order.totalDa) })}</p>
        <dl className="border-ligne mt-6 grid gap-x-8 gap-y-4 border-t pt-5 text-sm sm:grid-cols-2">
          {facts.map(([label, value, kind]) => (
            <div key={label}>
              <dt className="text-brume">{label}</dt>
              <dd className="mt-0.5 font-semibold">{kind ? <bdi dir={kind === "ltr" ? "ltr" : undefined} className="num">{value}</bdi> : value}</dd>
            </div>
          ))}
        </dl>
        {ended ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <ShopContact />
            <Link to={path("/parfums")} className="text-link inline-flex min-h-11 items-center text-sm font-semibold">{t("track.shop")}</Link>
          </div>
        ) : null}
        <PdfButton state={pdf.state} onClick={() => void pdf.make()} className="mt-4" />
      </section>
      {!ended && <StatusTimeline order={order} />}
    </div>
  );
}
