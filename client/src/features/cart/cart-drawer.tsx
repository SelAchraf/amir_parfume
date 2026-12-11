import { useCallback, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "~/components/store/icons";
import { useCart } from "./cart";
import { CartLines } from "./cart-lines";
import { useQuote } from "./use-quote";

/** Side drawer from the inline end (mirrors in RTL). Native <dialog>: focus trap + Escape for free. */
export function CartDrawer() {
  const { t, colon, path, price } = useLocale();
  const cart = useCart();
  const { pathname } = useLocation();
  const ref = useRef<HTMLDialogElement>(null);
  const { quote } = useQuote(cart.lines, { enabled: cart.drawerOpen });
  const { closeDrawer } = cart;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (cart.drawerOpen && !el.open) el.showModal();
    if (!cart.drawerOpen && el.open) el.close();
  }, [cart.drawerOpen]);
  const close = useCallback(() => closeDrawer(), [closeDrawer]);
  // Close when the page changes (not when the cart content changes).
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      close();
    }
  }, [pathname, close]);

  const subtotal = quote?.subtotalDa ?? cart.lines.reduce((s, l) => s + l.display.priceDa * l.qty, 0);
  const blocked = quote?.lines.some((l) => l.unavailable || !l.enough);

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
      aria-label={t("cart.title")}
      className="bg-creme text-prune border-ligne fixed inset-y-0 inset-e-0 inset-s-auto m-0 h-dvh max-h-none w-[min(440px,100vw)] max-w-none border-s p-0 safe-x backdrop:bg-prune/45 open:animate-[drawer-in_320ms_var(--ease-expo)] rtl:open:animate-[drawer-in-rtl_320ms_var(--ease-expo)]"
    >
      <div className="flex h-full flex-col">
        <header className="border-ligne flex items-center justify-between border-b px-5 py-4 short:py-1.5">
          <h2 className="opsz-24 font-display text-2xl">{t("cart.title")} <span className="num text-brume font-sans text-sm">({cart.count})</span></h2>
          <button type="button" onClick={close} className="hover:bg-poudre -me-2.5 grid size-11 place-items-center rounded-xs" aria-label={t("nav.close")}>
            <Icon name="close" />
          </button>
        </header>
        {cart.lines.length === 0 ? (
          <div className="grid flex-1 content-center justify-items-center gap-4 px-5 text-center">
            <p className="text-brume">{t("cart.empty")}</p>
            <Link to={path("/parfums")} className="btn-primary h-12 px-6">{t("cart.emptyCta")}</Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5"><CartLines quote={quote} compact /></div>
            <footer className="cart-foot border-ligne grid gap-3 border-t px-5 pt-5 pb-safe-5">
              <div className="flex justify-between"><span>{t("cart.subtotal")}</span><span className="num font-semibold">{price(subtotal)}</span></div>
              <p className="text-brume text-small">{t("cart.delivery")}{colon}{t("cart.deliveryLater")} · {t("cart.cod")}</p>
              <Link
                to={path("/commande")}
                aria-disabled={blocked || undefined}
                onClick={(e) => blocked && e.preventDefault()}
                className="btn-primary h-12"
              >
                {t("cart.checkout")}
              </Link>
              <Link to={path("/panier")} className="text-link text-brume flex min-h-11 items-center justify-center text-sm">{t("cart.viewCart")}</Link>
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
