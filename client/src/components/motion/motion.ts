import { animate } from "motion/mini";

/**
 * Shared motion presets (DESIGN.md §6, D-047). Built on Motion's mini `animate`, which drives the
 * browser's own Web Animations API: compositor-friendly on mid-range Android and ~2 KB, against
 * ~20 KB for LazyMotion + `m` + domAnimation. Transform and opacity only.
 */
export const EASE_EXPO = [0.16, 1, 0.3, 1] as const;
/** For travel the eye has to follow (fly-to-cart): expo-out would be 95 % done in the first third. */
export const EASE_TRAVEL = [0.5, 0, 0.2, 1] as const;
export const DURATION = { state: 0.16, ui: 0.32, reveal: 0.64 } as const;

/** WAAPI animations ignore the CSS reduced-motion override, so every preset checks this first. */
export const prefersReducedMotion = () =>
  typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Page content arriving after a client-side navigation: a short rise from an already-legible start. */
export function pageEnter(el: Element) {
  if (prefersReducedMotion()) return;
  void animate(el, { opacity: [0.35, 1], transform: ["translateY(8px)", "translateY(0)"] }, { duration: DURATION.ui, ease: EASE_EXPO }).then(() => clear(el));
}

/** Motion leaves its last frame inline, and any transform isolates blend modes (white boxes round the logos) and traps `fixed` children. */
function clear(el: Element) {
  if (el instanceof HTMLElement) el.style.opacity = el.style.transform = "";
}

/**
 * Staggered rise the first time `root` scrolls into view. Opt-in: without JS, with reduced motion, or when it is
 * already on screen, the items just stay visible. Returns the cleanup.
 */
export function revealOnScroll(root: Element, items: HTMLElement[]) {
  if (prefersReducedMotion() || root.getBoundingClientRect().top < window.innerHeight) return () => {};
  for (const el of items) el.style.opacity = "0";
  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      items.forEach((el, i) => {
        void animate(el, { opacity: [0, 1], transform: ["translateY(20px)", "translateY(0)"] }, { duration: DURATION.reveal, delay: i * 0.06, ease: EASE_EXPO }).then(() => clear(el));
      });
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  io.observe(root);
  return () => {
    io.disconnect();
    items.forEach(clear);
  };
}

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
 * Resolves when it lands (at once when motion is reduced or nothing suitable is on screen).
 */
export async function flyTo(source: Element | null, target: Element | null, origin?: Element | null): Promise<void> {
  if (!source || !target || prefersReducedMotion()) return;
  const img = source instanceof HTMLImageElement ? source : source.querySelector("img");
  const to = target.getBoundingClientRect();
  if (!img || !visible(to)) return;
  const pic = source.getBoundingClientRect();
  const from = shownShare(pic) >= 0.4 ? pic : origin?.getBoundingClientRect();
  if (!from || !visible(from)) return;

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
  try {
    await animate(
      ghost,
      {
        transform: ["translate(0, 0) scale(1)", `translate(${dx * 0.55}px, ${dy * 0.45 - lift}px) scale(${(1 + end) / 2})`, `translate(${dx}px, ${dy}px) scale(${end})`],
        opacity: [1, 1, 0.25],
      },
      { duration: 0.6, ease: EASE_TRAVEL },
    );
  } finally {
    ghost.remove();
  }
}
