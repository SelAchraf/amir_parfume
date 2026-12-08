import type { Tracked } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { Picture } from "~/components/ui/picture";
import { Icon } from "./icons";

const FLOW = ["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE"] as const;

/** Status timeline + items + totals for a tracked order. */
export function OrderSummary({ order }: { order: Tracked }) {
  const { t, locale, colon, price } = useLocale();
  const dtf = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-FR", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" });
  const ended = order.status === "ANNULEE" || order.status === "RETOURNEE";
  const reached = new Map(order.statusEvents.map((e) => [e.toStatus, e.createdAt]));
  const currentIndex = FLOW.indexOf(order.status as (typeof FLOW)[number]);
  return (
    <div className="grid gap-10">
      <section aria-labelledby="h-status">
        <h2 id="h-status" className="font-display opsz-24 text-2xl">{t("track.status")}</h2>
        {ended ? (
          <p className="border-danger/50 mt-4 border px-4 py-3">{t(`status.${order.status}`)}</p>
        ) : (
          <ol className="mt-6 grid gap-0">
            {FLOW.map((s, i) => {
              const done = i <= currentIndex;
              const at = reached.get(s);
              return (
                <li key={s} className="grid grid-cols-[2rem_1fr] gap-3">
                  <span className="flex flex-col items-center">
                    <span className={`grid size-7 place-items-center rounded-full border ${done ? "bg-accent border-accent text-on-accent" : "border-ligne text-brume"}`}>
                      {done ? <Icon name="check" className="size-4" /> : <span className="num text-small">{i + 1}</span>}
                    </span>
                    {i < FLOW.length - 1 && <span className={`w-px flex-1 ${i < currentIndex ? "bg-accent" : "bg-ligne"} min-h-6`} />}
                  </span>
                  <span className="pb-5">
                    <span className={done ? "font-semibold" : "text-brume"}>{t(`status.${s}`)}</span>
                    {at && <span className="text-brume block text-small">{dtf.format(new Date(at))}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {(order.carrierName || order.trackingNumber) && (
          <p className="text-brume text-sm">
            {order.carrierName && <>{t("track.carrier")}{colon}<span className="text-prune">{order.carrierName}</span> · </>}
            {order.trackingNumber && <>{t("track.trackingNumber")}{colon}<span className="num text-prune">{order.trackingNumber}</span></>}
          </p>
        )}
      </section>
      <section aria-labelledby="h-items">
        <h2 id="h-items" className="font-display opsz-24 text-2xl">{t("track.items")}</h2>
        <ul className="divide-ligne mt-4 divide-y text-sm">
          {order.items.map((it, i) => (
            <li key={i} className="flex gap-3 py-3">
              <span className="stage block size-16 shrink-0 self-start rounded-xs"><Picture preset="product-thumb" src={it.image} alt="" sizes="64px" /></span>
              <span className="min-w-0 flex-1"><span className="num text-brume">{it.qty} × </span>{it.productNameSnapshot}<span className="text-brume block text-small">{it.variantLabelSnapshot}</span></span>
              <span className="num shrink-0">{price(it.lineTotalDa)}</span>
            </li>
          ))}
        </ul>
        <dl className="border-ligne mt-2 grid gap-2 border-t pt-4 text-sm">
          <div className="flex justify-between"><dt>{t("cart.subtotal")}</dt><dd className="num">{price(order.subtotalDa)}</dd></div>
          <div className="flex justify-between"><dt>{t("cart.delivery")}{order.wilaya ? ` · ${locale === "ar" ? order.wilaya.nameAr : order.wilaya.nameFr}` : ""}</dt><dd className="num">{price(order.deliveryFeeDa)}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>{t("cart.total")}</dt><dd className="num">{price(order.totalDa)}</dd></div>
        </dl>
      </section>
    </div>
  );
}
