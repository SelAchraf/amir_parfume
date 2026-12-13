import { useCallback } from "react";
import { flyTo, pulse } from "~/components/motion/motion";
import { useCart } from "./cart";

/** Marks the picture that flies (product page main image) and the header cart button it lands in. */
export const FLY_SOURCE = "data-fly-source";
export const CART_TARGET = "data-cart-target";

/** One flight at a time, whichever button started it (main button or sticky bar): a second tap is not a second bottle. */
let flying = false;

/**
 * Add to cart, show the bottle flying into the cart button, open the drawer as it arrives (D-047, D-091).
 * The line is saved first, so nothing depends on the animation finishing. Returns false, and adds nothing, when a
 * flight is still on its way (a double tap); the drawer that opens then covers the button.
 */
export function useAddToCart() {
  const cart = useCart();
  const { add, openDrawer } = cart;
  return useCallback(
    /** `origin` is the button pressed: the flight leaves from it when the picture is scrolled away. */
    (origin: Element | null, ...args: Parameters<typeof add>): boolean => {
      if (flying) return false;
      flying = true;
      add(...args);
      const target = document.querySelector(`[${CART_TARGET}]`);
      void flyTo(document.querySelector(`[${FLY_SOURCE}]`), target, origin, openDrawer).finally(() => {
        flying = false;
        if (target) pulse(target);
      });
      return true;
    },
    [add, openDrawer],
  );
}
