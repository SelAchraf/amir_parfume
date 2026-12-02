import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import type { Route } from "./+types/track";
import { apiMessage, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { OrderSummary } from "~/components/store/order-summary";
import type { Tracked } from "~/types/store";

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("track.title"), locale) }, { name: "robots", content: "noindex,follow" }];
}

export default function Track() {
  const { t, locale } = useLocale();
  const [params] = useSearchParams();
  const [number, setNumber] = useState(params.get("commande") ?? "");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<Tracked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dtf = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-FR", { dateStyle: "long", timeZone: "Africa/Algiers" });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOrder(null);
    try {
      setOrder(await store.track(number.trim().toUpperCase(), phone));
    } catch (err) {
      setError(apiMessage(err).status === 0 ? t("checkout.errNetwork") : t("track.notFound"));
    } finally {
      setBusy(false);
    }
  };
  const field = "border-ligne bg-charbon focus:border-fumee num h-12 w-full rounded-xs border px-3 outline-none";
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4rem)] leading-[1.02]">{t("track.title")}</h1>
      <p className="text-fumee mt-3">{t("track.lede")}</p>
      <form onSubmit={submit} className="mt-8 grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <div className="grid gap-1.5">
          <label htmlFor="t-number" className="text-[0.8125rem] font-semibold">{t("track.number")}</label>
          <input id="t-number" required dir="ltr" placeholder={t("track.numberHint")} value={number} onChange={(e) => setNumber(e.target.value)} className={field} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="t-phone" className="text-[0.8125rem] font-semibold">{t("track.phone")}</label>
          <input id="t-phone" required type="tel" inputMode="tel" dir="ltr" placeholder="0661 23 45 67" value={phone} onChange={(e) => setPhone(e.target.value)} className={field} />
        </div>
        <button type="submit" disabled={busy} className="bg-accent text-noir hover:bg-accent-vif disabled:bg-graphite h-12 rounded-xs px-6 text-sm font-semibold">{t("track.submit")}</button>
      </form>
      <div aria-live="polite">
        {error && <p role="alert" className="border-danger/50 mt-6 border px-4 py-3">{error}</p>}
        {order && (
          <div className="border-ligne mt-10 border-t pt-8">
            <p className="num text-2xl font-semibold">{order.number}</p>
            <p className="text-fumee text-sm">{t("track.placed", { date: dtf.format(new Date(order.createdAt)) })}</p>
            <div className="mt-8"><OrderSummary order={order} /></div>
          </div>
        )}
      </div>
    </div>
  );
}
