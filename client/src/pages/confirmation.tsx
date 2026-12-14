import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/confirmation";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { deliveryDays, translator } from "~/lib/i18n/translate";
import { formatAlgerianMobile } from "~/lib/phone";
import { normalizeAlgerianMobile } from "@shared/rules.js";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { lastOrderFor } from "~/features/cart/last-order";
import { useOrderPdf } from "~/features/order-pdf/use-order-pdf";
import { PdfButton } from "~/features/order-pdf/pdf-button";
import { Icon } from "~/components/store/icons";
import { ShopContact } from "~/components/store/shop-contact";
import type { Tracked } from "~/types/store";

/** Browser only: the phone needed to read the order lives in this tab's sessionStorage. */
export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const last = lastOrderFor(params.number);
  if (!last) return { order: null, phone: null };
  const order = await store.track(last.number, last.phone).catch(() => null);
  return { order, phone: last.phone };
}
export function HydrateFallback() {
  return <div className="min-h-[60svh]" />;
}

/** Without the order in this tab (a typed or shared link), nothing says that an order was received (D-078). */
const titleKey = (known: boolean) => (known ? "confirm.title" : "track.title");

export function meta({ location, matches, loaderData }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)(titleKey(Boolean(loaderData?.phone))), locale) }, { name: "robots", content: "noindex,nofollow" }];
}

export default function Confirmation({ loaderData, params }: Route.ComponentProps) {
  const { t, path } = useLocale();
  const { order, phone } = loaderData;
  const known = Boolean(phone);
  // Downloads the summary once per order when the order is in this tab; a reload does not (sessionStorage flag).
  const pdf = useOrderPdf(order, { auto: true });
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-10 pb-16 sm:px-8 lg:pt-16 *:max-w-176">
      {/* The order placed moment (D-091): the same done mark as the tracking steps, settling once. Only when this tab
          placed the order: a typed or shared link says nothing was received (D-078). */}
      <div className="flex items-start gap-3 sm:gap-4">
        {known && (
          <span aria-hidden className="check-in bg-accent text-on-accent mt-1 grid size-10 shrink-0 place-items-center rounded-full sm:mt-2 sm:size-12">
            <Icon name="check" className="size-5 sm:size-6" />
          </span>
        )}
        <h1 className="page-title">{t(titleKey(known))}</h1>
      </div>

      <OrderNumber number={params.number} />

      {order ? <NextSteps order={order} phone={phone ?? ""} /> : (
        <>
          {phone && <p className="mt-6 max-w-[52ch]">{t("confirm.next", { phone: formatAlgerianMobile(normalizeAlgerianMobile(phone) ?? phone) })}</p>}
          <p className="text-brume mt-4 max-w-[52ch]">{t("confirm.lost")}</p>
        </>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Link to={`${path("/suivi")}?commande=${params.number}`} className="btn-primary h-12 px-6 max-sm:w-full">{t("confirm.track")}</Link>
        <Link to={path("/parfums")} className="btn-ghost h-12 px-6 max-sm:w-full">{t("confirm.continue")}</Link>
      </div>
      {order && <PdfButton state={pdf.state} onClick={() => void pdf.make()} className="mt-4" />}

      {/* Before the call, the shop is one tap away (UX audit 2026-12). */}
      <section aria-labelledby="h-ask" className="border-ligne mt-10 grid gap-3 border-t pt-6">
        <h2 id="h-ask" className="font-sans text-base font-semibold">{t("confirm.question")}</h2>
        <ShopContact />
      </section>

    </div>
  );
}

/** The number, large, selectable in one tap, with a copy button that says when it worked. */
function OrderNumber({ number }: { number: string }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(number);
    } catch {
      // No clipboard (old browser, http): select the number so a long press copies it.
      const el = document.getElementById("order-number");
      if (el) window.getSelection()?.selectAllChildren(el);
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2500);
  };
  return (
    <div className="border-ligne mt-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-y py-5">
      <p className="grid gap-1">
        <span className="text-brume text-sm">{t("confirm.number")}</span>
        <strong id="order-number" dir="ltr" className="num text-2xl tracking-wide select-all sm:text-3xl">{number}</strong>
      </p>
      <button type="button" onClick={() => void copy()} className="btn-ghost h-11 gap-2 px-4">
        <Icon name={copied ? "check" : "copy"} className="size-5" />
        {copied ? t("confirm.copied") : t("confirm.copy")}
      </button>
      <span role="status" className="sr-only">{copied ? t("confirm.copied") : ""}</span>
    </div>
  );
}

/** We call, we ship, you pay on delivery: with this order's phone, delay, place and total. */
function NextSteps({ order, phone }: { order: Tracked; phone: string }) {
  const { t, pick, price } = useLocale();
  const w = order.wilaya;
  const place = w && (order.commune ? t("order.place", { commune: pick(order.commune.nameFr, order.commune.nameAr), wilaya: pick(w.nameFr, w.nameAr) }) : pick(w.nameFr, w.nameAr));
  const steps: ReactNode[] = [
    rich(t("confirm.step1", { phone: "{phone}" }), { phone: <bdi dir="ltr" className="num whitespace-nowrap">{formatAlgerianMobile(normalizeAlgerianMobile(phone) ?? phone)}</bdi> }),
    w && place ? t("confirm.step2", { place, days: deliveryDays(t, w.delayMinDays, w.delayMaxDays) }) : t("confirm.step2Short"),
    rich(t("confirm.step3", { total: "{total}" }), { total: <bdi className="num font-semibold whitespace-nowrap">{price(order.totalDa)}</bdi> }),
  ];
  return (
    <section aria-labelledby="h-next" className="mt-10">
      <h2 id="h-next" className="font-display opsz-24 text-2xl">{t("confirm.nextTitle")}</h2>
      <ol className="mt-5 grid gap-4">
        {steps.map((s, i) => (
          <li key={i} className="grid grid-cols-[2rem_1fr] items-baseline gap-3">
            <span className="border-ligne-forte num grid size-7 place-items-center self-start rounded-full border text-small">{i + 1}</span>
            <p className="max-w-[56ch] pt-0.5">{s}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Puts elements where a translated sentence has {name}: numbers stay isolated runs inside Arabic text. */
function rich(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? <span key={i}>{parts[piece]}</span> : piece));
}
