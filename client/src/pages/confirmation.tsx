import { Link } from "react-router";
import type { Route } from "./+types/confirmation";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { readLastOrder } from "~/features/cart/last-order";
import { OrderSummary } from "~/components/store/order-summary";
import { Icon } from "~/components/store/icons";

/** Browser only: the phone needed to read the order lives in this tab's sessionStorage. */
export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const last = readLastOrder();
  if (!last || last.number !== params.number) return { order: null, phone: null };
  const order = await store.track(last.number, last.phone).catch(() => null);
  return { order, phone: last.phone };
}
export function HydrateFallback() {
  return <div className="min-h-[60svh]" />;
}

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("confirm.title"), locale) }, { name: "robots", content: "noindex,nofollow" }];
}

export default function Confirmation({ loaderData, params }: Route.ComponentProps) {
  const { t, path, price } = useLocale();
  const { order, phone } = loaderData;
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 pb-16 sm:px-8 lg:pt-16">
      <span className="bg-accent text-noir grid size-12 place-items-center rounded-full"><Icon name="check" className="size-6" /></span>
      <h1 className="font-display opsz-60 mt-6 text-[clamp(2.4rem,6vw,4rem)] leading-[1.02]">{t("confirm.title")}</h1>
      <p className="mt-6"><span className="text-fumee text-sm">{t("confirm.number")}</span><br /><strong className="num text-2xl select-all">{params.number}</strong></p>
      {phone && <p className="mt-4 max-w-[52ch]">{t("confirm.next", { phone })}</p>}
      {order && <p className="text-fumee mt-2">{t("confirm.codNote", { total: price(order.totalDa) })}</p>}
      {!order && <p className="text-fumee mt-4">{t("confirm.lost")}</p>}
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to={`${path("/suivi")}?commande=${params.number}`} className="bg-accent text-noir inline-flex h-12 items-center rounded-xs px-6 text-sm font-semibold no-underline">{t("confirm.track")}</Link>
        <Link to={path("/parfums")} className="border-ligne hover:border-fumee inline-flex h-12 items-center rounded-xs border px-6 text-sm font-semibold no-underline">{t("confirm.continue")}</Link>
      </div>
      {order && <div className="border-ligne mt-12 border-t pt-10"><OrderSummary order={order} /></div>}
    </div>
  );
}
