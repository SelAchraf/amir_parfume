import { useEffect, useRef } from "react";

/**
 * Storefront tab bar, same pattern as the admin's. The hairline is an inset shadow, not a border: the active
 * underline paints over it without hanging 1 px below the box, which used to make the bar scroll vertically.
 */
export const tabBarClass =
  "no-scrollbar flex snap-x snap-proximity gap-5 overflow-x-auto overflow-y-hidden overscroll-x-contain shadow-[inset_0_-1px_0_var(--color-ligne)] sm:gap-6";
export const tabClass =
  "text-brume hover:text-prune aria-selected:border-accent aria-selected:text-prune inline-flex h-11 min-w-11 shrink-0 snap-center items-center border-b-2 border-transparent text-sm font-medium whitespace-nowrap transition-colors focus-visible:-outline-offset-2 sm:text-[0.9375rem]";

/** Keeps the selected tab in view inside a sideways-scrolling bar. */
export function useActiveInView<T extends HTMLElement>(active: string | undefined) {
  const barRef = useRef<T>(null);
  useEffect(() => {
    const bar = barRef.current;
    const el = bar?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!bar || !el || bar.scrollWidth <= bar.clientWidth) return;
    const b = bar.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    bar.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: "instant" });
  }, [active]);
  return barRef;
}
