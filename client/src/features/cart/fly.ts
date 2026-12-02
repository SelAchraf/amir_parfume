import { useCallback } from "react";
import { flyTo, pulse } from "~/components/motion/motion";
import { useCart } from "./cart";

/** Marks the picture that flies (product page main image, home hero) and the header cart button it lands in. */
export const FLY_SOURCE = "data-fly-source";
export const CART_TARGET = "data-cart-target";

/**
 * Add to cart, show the bottle flying into the cart button, then open the drawer (D-047).
 * The line is saved first, so nothing depends on the animation finishing.
 */
export function useAddToCart() {
  const cart = useCart();
  const { add, openDrawer } = cart;
  return useCallback(
    /** `origin` is the button pressed: the flight leaves from it when the picture is scrolled away. */
    async (origin: Element | null, ...args: Parameters<typeof add>) => {
      add(...args);
      const target = document.querySelector(`[${CART_TARGET}]`);
      await flyTo(document.querySelector(`[${FLY_SOURCE}]`), target, origin);
      if (target) pulse(target);
      openDrawer();
    },
    [add, openDrawer],
  );
}
