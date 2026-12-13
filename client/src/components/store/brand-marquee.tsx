import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Link } from "react-router";
import type { Brand } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { prefersReducedMotion } from "~/components/motion/replay";
import { BrandLogo } from "./brand-logo";
import { Icon } from "./icons";
import { wrapOffset } from "./marquee-offset";

const SPEED = 50; // px/s
const DRAG_FROM = 6; // px before a press becomes a drag
const SETTLE = 350; // ms for a throw (or a stop) to fade into the target speed

/**
 * The houses' logos in an endless strip that drifts on its own and can be dragged or swiped. One speed drives it:
 * a throw sets it, then it eases back to the drift, or to zero while paused, hovered or focused from the keyboard.
 */
export function BrandMarquee({ brands }: { brands: Brand[] }) {
  const { t, path, rtl } = useLocale();
  // WCAG 2.2.2: a loop longer than 5 s gets a visible pause control (hover alone misses touch and keyboard).
  const [paused, setPaused] = useState(false);
  const [copies, setCopies] = useState(2);
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const s = useRef({ x: 0, v: 0, row: 0, paused: false, hover: false, focus: false, press: null as null | { id: number; x: number; t: number; moved: boolean }, dragged: false });
  const wake = useRef(() => {});

  /** A compositor layer only while the strip moves (drift, throw or drag), not for the whole visit. */
  const layer = (on: boolean) => {
    if (track.current) track.current.style.willChange = on ? "transform" : "";
  };
  const place = (x: number) => {
    s.current.x = wrapOffset(x, s.current.row, rtl);
    if (track.current) track.current.style.transform = `translateX(${s.current.x}px)`;
  };

  useEffect(() => {
    const boxEl = box.current;
    const row = track.current?.firstElementChild;
    if (!boxEl || !row) return;
    const st = s.current;
    let frame = 0;
    let last = 0;
    let seen = false;
    const tick = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(now - last, 64) : 16;
      last = now;
      const still = prefersReducedMotion();
      const target = still || st.paused || st.hover || st.focus ? 0 : rtl ? SPEED : -SPEED;
      if (still) st.v = 0;
      else if (!st.press) st.v += (target - st.v) * (1 - Math.exp(-dt / SETTLE));
      if (!st.press) {
        if (!target && Math.abs(st.v) < 2) st.v = 0;
        if (st.v) place(st.x + (st.v * dt) / 1000);
      }
      const resting = !target && !st.v;
      layer(Boolean(st.press) || (seen && !resting));
      if (st.press || resting) last = 0;
      else run();
    };
    const run = () => {
      if (!frame && seen) frame = requestAnimationFrame(tick);
    };
    wake.current = run;
    // Enough copies that the strip never runs out, however wide the screen or short the list.
    const size = new ResizeObserver(() => {
      st.row = row.getBoundingClientRect().width;
      if (st.row) setCopies(Math.ceil(boxEl.clientWidth / st.row) + 1);
      place(st.x);
    });
    size.observe(boxEl);
    size.observe(row);
    const view = new IntersectionObserver(([e]) => {
      seen = Boolean(e?.isIntersecting);
      if (!seen) layer(false); // off screen the loop stops: so does the layer
      last = 0;
      run();
    });
    view.observe(boxEl);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", run);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      view.disconnect();
      motion.removeEventListener("change", run);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `place` and `layer` only read refs and `rtl`
  }, [rtl]);

  const set = (change: Partial<typeof s.current>) => {
    Object.assign(s.current, change);
    wake.current();
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    set({ press: { id: e.pointerId, x: e.clientX, t: e.timeStamp, moved: false }, dragged: false, v: 0 });
    layer(true);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const p = s.current.press;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    if (!p.moved) {
      if (Math.abs(dx) < DRAG_FROM) return;
      // Captured only once it is a drag: an earlier capture would take the click away from the link.
      e.currentTarget.setPointerCapture(e.pointerId);
      p.moved = s.current.dragged = true;
      setDragging(true);
    }
    const dt = Math.max(e.timeStamp - p.t, 1);
    s.current.v = 0.7 * ((dx / dt) * 1000) + 0.3 * s.current.v;
    p.x = e.clientX;
    p.t = e.timeStamp;
    place(s.current.x + dx);
  };
  const up = (e: PointerEvent) => {
    const p = s.current.press;
    if (!p || p.id !== e.pointerId) return;
    const held = !p.moved || e.timeStamp - p.t > 80; // stopped before letting go: no throw
    const v = held ? 0 : Math.max(-2500, Math.min(2500, s.current.v));
    setDragging(false);
    // After a drag the strip moves on even with the mouse still over it; entering it again pauses it.
    set({ press: null, v, ...(p.moved ? { hover: false } : null) });
  };
  const click = (e: MouseEvent) => {
    // `detail` 0 is a keyboard click: never the end of a drag.
    if (s.current.dragged && e.detail > 0) {
      e.preventDefault();
      e.stopPropagation();
    }
    s.current.dragged = false;
  };
  /** Tabbing to a logo stops the strip and brings that logo into view. */
  const focus = (e: React.FocusEvent<HTMLElement>) => {
    if (!box.current || !e.target.matches(":focus-visible")) return;
    set({ focus: true, v: 0 });
    const b = box.current.getBoundingClientRect();
    const r = e.target.getBoundingClientRect();
    const edge = b.width * 0.08; // the faded edge
    const by = r.left < b.left + edge ? b.left + edge - r.left : r.right > b.right - edge ? b.right - edge - r.right : 0;
    // Stay on the first copy, the only one in the tab order: never past its start.
    const x = s.current.x + by;
    place(rtl ? Math.max(0, x) : Math.min(0, x));
  };

  return (
    // « Comment commander » follows it and closes the page (it takes back the footer's margin).
    <section aria-label={t("nav.brands")} className="border-ligne bg-creme isolate flex items-center gap-3 border-t pe-4 sm:pe-8">
      {/* The mask isolates what is inside it, so the blend that melts the logos' white ground sits here.
          `clip`, not `hidden`: focus must not scroll the box behind the transform's back. */}
      <div
        ref={box}
        onPointerEnter={(e) => e.pointerType === "mouse" && set({ hover: true })}
        onPointerLeave={() => set({ hover: false })}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={click}
        onDragStart={(e) => e.preventDefault()}
        onFocus={focus}
        onBlur={() => set({ focus: false })}
        className={`min-w-0 flex-1 touch-pan-y overflow-clip mix-blend-multiply select-none mask-[linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] ${dragging ? "cursor-grabbing [&_a]:cursor-grabbing" : "cursor-grab [&_a]:cursor-grab"}`}
      >
        <div ref={track} className="flex w-max py-6">
          {Array.from({ length: copies }, (_, copy) => (
            // Copies only fill the loop: hidden from keyboard and screen readers.
            <ul key={copy} aria-hidden={copy > 0 || undefined} className="flex shrink-0 items-center gap-8 pe-8 sm:gap-14 sm:pe-14">
              {brands.map((b) => (
                <li key={b.slug}>
                  <Link to={path(`/marques/${b.slug}`)} tabIndex={copy ? -1 : undefined} aria-label={b.name} className="block py-2 transition-opacity -outline-offset-2 hover:opacity-70">
                    <BrandLogo brand={b} sizes="(min-width: 640px) 144px, 112px" className="w-28 sm:w-36" />
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setPaused(!paused);
          set({ paused: !paused });
        }}
        aria-pressed={paused}
        aria-label={t(paused ? "home.playBrands" : "home.pauseBrands")}
        className="bg-creme text-brume hover:text-prune border-ligne-forte grid size-11 shrink-0 place-items-center rounded-xs border transition-colors motion-reduce:hidden"
      >
        <Icon name={paused ? "play" : "pause"} className="size-4" />
      </button>
    </section>
  );
}
