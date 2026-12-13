/**
 * Motion helpers that need no animation library (DESIGN.md §6). Every route can import them: the WAAPI presets in
 * `motion.ts` (with `motion/mini`) stay on the pages that fly a picture into the cart.
 */

/** WAAPI animations ignore the CSS reduced-motion override, so every JS-started motion checks this first. */
export const prefersReducedMotion = () =>
  typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Plays a CSS animation class again from its start (`page-in` after a client navigation, on a tab panel). The class is
 * dropped when it ends, so nothing (no transform) is left on the element. Does nothing with reduced motion.
 */
export function replay(el: HTMLElement | null, className: string) {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove(className);
  void el.offsetWidth; // restart: the browser must see the class leave before it comes back
  el.classList.add(className);
  const done = (e: AnimationEvent) => {
    if (e.target !== el) return; // a child's own animation bubbling up
    el.classList.remove(className);
    el.removeEventListener("animationend", done);
    el.removeEventListener("animationcancel", done);
  };
  el.addEventListener("animationend", done);
  el.addEventListener("animationcancel", done);
}
