import { Link } from "react-router";
import type { Route } from "./+types/confirmation";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { readLastOrder } from "~/features/cart/last-order";
import { OrderSummary } from "~/components/store/order-summary";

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

/** Without the order in this tab (a typed or shared link), nothing says that an order was received. */
const titleKey = (known: boolean) => (known ? "confirm.title" : "track.title");

export function meta({ location, matches, loaderData }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)(titleKey(Boolean(loaderData?.phone))), locale) }, { name: "robots", content: "noindex,nofollow" }];
}

export default function Confirmation({ loaderData, params }: Route.ComponentProps) {
  const { t, path, price } = useLocale();
  const { order, phone } = loaderData;
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-10 pb-16 sm:px-8 lg:pt-16 *:max-w-176">
      <h1 className="page-title">{t(titleKey(Boolean(phone)))}</h1>
      <p className="mt-6"><span className="text-brume text-sm">{t("confirm.number")}</span><br /><strong className="num text-2xl select-all">{params.number}</strong></p>
      {phone && <p className="mt-4 max-w-[52ch]">{t("confirm.next", { phone })}</p>}
      {order && <p className="text-brume mt-2">{t("confirm.codNote", { total: price(order.totalDa) })}</p>}
      {!order && <p className="text-brume mt-4">{t("confirm.lost")}</p>}
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to={`${path("/suivi")}?commande=${params.number}`} className="btn-primary h-12 px-6">{t("confirm.track")}</Link>
        <Link to={path("/parfums")} className="btn-ghost h-12 px-6">{t("confirm.continue")}</Link>
      </div>
      {order && <div className="border-ligne mt-12 border-t pt-10"><OrderSummary order={order} /></div>}
    </div>
  );
}
