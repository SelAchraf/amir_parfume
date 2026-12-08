import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import type { Route } from "./+types/track";
import { apiMessage, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { normalizeAlgerianMobile } from "~/lib/phone";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { OrderSummary } from "~/components/store/order-summary";
import { RequiredMark } from "~/components/ui/required-mark";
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
  const [invalid, setInvalid] = useState({ number: false, phone: false });
  const [busy, setBusy] = useState(false);
  const dtf = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-FR", { dateStyle: "long", timeZone: "Africa/Algiers" });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bad = { number: !number.trim(), phone: !normalizeAlgerianMobile(phone) };
    setInvalid(bad);
    if (bad.number || bad.phone) return document.getElementById(bad.number ? "t-number" : "t-phone")?.focus();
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
  const field = "field num aria-invalid:border-danger h-12 w-full px-3 text-start outline-none rtl:text-end";
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12 *:max-w-176">
      <h1 className="page-title">{t("track.title")}</h1>
      <p className="text-brume mt-3">{t("track.lede")}</p>
      <form onSubmit={submit} noValidate className="mt-8 grid items-start gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <div className="grid gap-1.5">
          <label htmlFor="t-number" className="text-small font-semibold">{t("track.number")}<RequiredMark /></label>
          <input id="t-number" dir="ltr" autoComplete="off" aria-required aria-invalid={invalid.number} aria-describedby={invalid.number ? "e-number" : undefined} placeholder={t("track.numberHint")} value={number} onChange={(e) => { setNumber(e.target.value); setInvalid((v) => ({ ...v, number: false })); }} className={field} />
          {invalid.number && <p id="e-number" className="text-danger text-small">{t("track.errNumber")}</p>}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="t-phone" className="text-small font-semibold">{t("track.phone")}<RequiredMark /></label>
          <input id="t-phone" autoComplete="tel-national" aria-required aria-invalid={invalid.phone} aria-describedby={invalid.phone ? "e-phone" : undefined} type="tel" inputMode="tel" dir="ltr" placeholder="0661 23 45 67" value={phone} onChange={(e) => { setPhone(e.target.value); setInvalid((v) => ({ ...v, phone: false })); }} className={field} />
          {invalid.phone && <p id="e-phone" className="text-danger text-small">{t("checkout.errPhone")}</p>}
        </div>
        <button type="submit" disabled={busy} className="btn-primary h-12 px-6 sm:mt-6.75">{t("track.submit")}</button>
      </form>
      <div aria-live="polite">
        {error && <p role="alert" className="border-danger/50 mt-6 border px-4 py-3">{error}</p>}
        {order && (
          <div className="border-ligne mt-10 border-t pt-8">
            <p className="num text-2xl font-semibold">{order.number}</p>
            <p className="text-brume text-sm">{t("track.placed", { date: dtf.format(new Date(order.createdAt)) })}</p>
            <div className="mt-8"><OrderSummary order={order} /></div>
          </div>
        )}
      </div>
    </div>
  );
}
