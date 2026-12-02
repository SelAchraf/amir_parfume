import { Link } from "react-router";
import type { Route } from "./+types/cart";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { useCart } from "~/features/cart/cart";
import { CartLines } from "~/features/cart/cart-lines";
import { useQuote } from "~/features/cart/use-quote";

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("cart.title"), locale) }, { name: "robots", content: "noindex,nofollow" }];
}

export default function CartPage() {
  const { t, path, price } = useLocale();
  const cart = useCart();
  const { quote } = useQuote(cart.lines);
  const blocked = quote?.lines.some((l) => l.unavailable || !l.enough);
  return (
    <div className="mx-auto max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4rem)] leading-[1.02]">{t("cart.title")}</h1>
      {cart.ready && cart.lines.length === 0 ? (
        <div className="mt-8 grid justify-items-start gap-4">
          <p className="text-fumee">{t("cart.empty")}</p>
          <Link to={path("/parfums")} className="bg-accent text-noir inline-flex h-12 items-center rounded-xs px-6 text-sm font-semibold no-underline">{t("cart.emptyCta")}</Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <CartLines quote={quote} />
          <aside className="border-ligne grid content-start gap-4 border p-6 lg:sticky lg:top-24">
            <div className="flex justify-between text-lg"><span>{t("cart.subtotal")}</span><span className="num font-semibold">{price(quote?.subtotalDa ?? cart.lines.reduce((s, l) => s + l.display.priceDa * l.qty, 0))}</span></div>
            <p className="text-fumee text-sm">{t("cart.delivery")} : {t("cart.deliveryLater")}</p>
            <Link to={path("/commande")} aria-disabled={blocked || undefined} onClick={(e) => blocked && e.preventDefault()} className="bg-accent text-noir hover:bg-accent-vif aria-disabled:bg-graphite aria-disabled:text-fumee inline-flex h-12 items-center justify-center rounded-xs text-sm font-semibold no-underline">{t("cart.checkout")}</Link>
            <Link to={path("/parfums")} className="text-fumee hover:text-ivoire text-center text-sm">{t("cart.continue")}</Link>
            <p className="text-fumee text-[0.8125rem]">{t("product.cod")}</p>
          </aside>
        </div>
      )}
    </div>
  );
}
