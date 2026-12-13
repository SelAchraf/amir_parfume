import { animate } from "motion/mini";
import { prefersReducedMotion } from "./replay";

/**
 * WAAPI presets (DESIGN.md §6, D-047, D-091): fly-to-cart and the cart pulse. Built on Motion's mini `animate`, which
 * drives the browser's own Web Animations API (transform and opacity only). Imported only by the cart flight, so pages
 * that never fly a picture don't load it; page enter is CSS (`replay` in ./replay.ts).
 */
export const EASE_EXPO = [0.16, 1, 0.3, 1] as const;
/** For travel the eye has to follow (fly-to-cart): expo-out would be 95 % done in the first third. */
export const EASE_TRAVEL = [0.5, 0, 0.2, 1] as const;
export const DURATION = { state: 0.16, ui: 0.32, reveal: 0.64, travel: 0.48 } as const;
/** Share of the flight after which the cart drawer starts to open (fly-to-cart). */
export const ARRIVE_AT = 0.7;

export { prefersReducedMotion };

/** The cart button acknowledges a new item. */
export function pulse(el: Element) {
  if (prefersReducedMotion()) return;
  animate(el, { transform: ["scale(1)", "scale(1.18)", "scale(1)"] }, { duration: DURATION.ui, ease: EASE_EXPO });
}

const visible = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;

/** Share of a rectangle that is inside the viewport (0–1). */
const shownShare = (r: DOMRect) => {
  const w = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
  const h = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
  return r.width && r.height ? (w * h) / (r.width * r.height) : 0;
};

/**
 * Fly-to-cart: a copy of the product picture arcs into `target` and fades as it shrinks.
 * It leaves from the picture when most of it is on screen, otherwise from `origin` (the button
 * that was pressed), so it never appears from outside the viewport on a scrolled phone page.
 * `onArrive` runs at `ARRIVE_AT` of the flight, so what follows (the cart drawer) is not held back by its tail.
 * Resolves when it lands. With reduced motion, or when nothing suitable is on screen, `onArrive` runs and it resolves
 * at once.
 */
export async function flyTo(source: Element | null, target: Element | null, origin?: Element | null, onArrive?: () => void): Promise<void> {
  let arrived = false;
  const now = () => {
    if (arrived) return;
    arrived = true;
    onArrive?.();
  };
  if (!source || !target || prefersReducedMotion()) return now();
  const img = source instanceof HTMLImageElement ? source : source.querySelector("img");
  const to = target.getBoundingClientRect();
  if (!img || !visible(to)) return now();
  const pic = source.getBoundingClientRect();
  const from = shownShare(pic) >= 0.4 ? pic : origin?.getBoundingClientRect();
  if (!from || !visible(from)) return now();

  const size = from === pic ? Math.min(from.width, from.height, 220) : 72;
  const ghost = document.createElement("img");
  ghost.src = img.currentSrc || img.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed", // physical coordinates from getBoundingClientRect, correct in RTL too
    left: `${from.left + (from.width - size) / 2}px`,
    top: `${from.top + (from.height - size) / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    objectFit: "contain",
    mixBlendMode: "multiply", // photos on a white ground, as on the stage
    pointerEvents: "none",
    zIndex: "60",
    willChange: "transform, opacity",
  });
  document.body.appendChild(ghost);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const lift = Math.min(120, Math.abs(dx) * 0.25 + 40); // arc height: higher for longer flights
  const end = Math.max(0.1, 20 / size); // lands at about the size of the cart icon
  const arrive = window.setTimeout(now, DURATION.travel * ARRIVE_AT * 1000);
  try {
    await animate(
      ghost,
      {
        transform: ["translate(0, 0) scale(1)", `translate(${dx * 0.55}px, ${dy * 0.45 - lift}px) scale(${(1 + end) / 2})`, `translate(${dx}px, ${dy}px) scale(${end})`],
        opacity: [1, 1, 0.25],
      },
      { duration: DURATION.travel, ease: EASE_TRAVEL },
    );
  } catch {
    // A cancelled flight still ends below: the drawer must open.
  } finally {
    ghost.remove();
    window.clearTimeout(arrive);
    now(); // once only: a no-op when the timer already ran
  }
}
