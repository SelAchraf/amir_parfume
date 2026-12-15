import { Link } from "react-router";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "~/components/store/icons";
import { Picture } from "~/components/ui/picture";
import type { Quote } from "~/types/store";
import { MAX_QTY, useCart } from "./cart";
import { useLineLabel } from "./line-label";

/** Cart lines with qty stepper; prices come from the server quote when available. */
export function CartLines({ quote, compact }: { quote: Quote | null; compact?: boolean }) {
  const { t, pick, langOf, path, price } = useLocale();
  const label = useLineLabel();
  const cart = useCart();
  return (
    <ul className="divide-ligne divide-y">
      {cart.lines.map((l) => {
        const q = quote?.lines.find((x) => x.variantId === l.variantId);
        const unavailable = q?.unavailable;
        const notEnough = q && !q.unavailable && !q.enough;
        const unit = q && !q.unavailable ? q.unitPriceDa : l.display.priceDa;
        const name = pick(l.display.nameFr, l.display.nameAr);
        return (
          <li key={l.variantId} className="flex gap-4 py-4">
            <Link to={path(`/parfum/${l.display.slug}`)} tabIndex={-1} aria-hidden className="stage block size-20 shrink-0 overflow-hidden rounded-xs">
              <Picture preset="cart-line" src={(q && !q.unavailable && q.image) || l.display.image} alt="" />
            </Link>
            <div className="grid min-w-0 flex-1 content-start gap-1">
              <div className="-my-3 flex items-start justify-between gap-2">
                <Link to={path(`/parfum/${l.display.slug}`)} className="opsz-24 font-display min-w-0 py-3 text-lg leading-tight text-link"><span className="line-clamp-2"><bdi lang={langOf(l.display.nameAr)}>{name}</bdi></span></Link>
                {/* -me-3: the icon, not its touch area, lines up with the price below. */}
                <button type="button" className="text-brume hover:text-danger -me-3 grid size-11 shrink-0 place-items-center rounded-xs transition-colors" onClick={() => cart.remove(l.variantId)} aria-label={`${t("cart.remove")} ${name}`} title={t("cart.remove")}>
                  <Icon name="trash" />
                </button>
              </div>
              <span className="text-sm">{l.display.brand}</span>
              <span className="text-brume text-sm">{label(l, q)}</span>
              {unavailable && <span className="text-danger text-sm">{t("cart.unavailable")}</span>}
              {notEnough && <span className="text-danger text-sm">{t("cart.notEnough", { count: q.available })}</span>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="border-ligne-forte inline-flex items-center rounded-xs border" role="group" aria-label={t("product.qty")}>
                  <button type="button" className="hover:bg-poudre grid size-11 place-items-center disabled:opacity-40" onClick={() => cart.setQty(l.variantId, l.qty - 1)} disabled={l.qty <= 1} aria-label={t("product.decrease")}>
                    <Icon name="minus" className="size-4" />
                  </button>
                  <span className="num w-8 text-center text-sm" aria-live="polite">{l.qty}</span>
                  <button type="button" className="hover:bg-poudre grid size-11 place-items-center disabled:opacity-40" onClick={() => cart.setQty(l.variantId, l.qty + 1)} disabled={l.qty >= MAX_QTY} aria-label={t("product.increase")}>
                    <Icon name="plus" className="size-4" />
                  </button>
                </div>
                <span className={`num font-semibold ${compact ? "text-sm" : ""}`}>{price(unit * l.qty)}</span>
              </div>
              {/* Why « + » stopped: the cap is per line, not a stock problem. */}
              {l.qty >= MAX_QTY && <span className="text-brume text-small">{t("cart.maxQty", { max: MAX_QTY })}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
