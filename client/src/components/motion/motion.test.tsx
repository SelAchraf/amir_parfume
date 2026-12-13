import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** DESIGN.md §6 / D-047 / D-091: every motion preset does nothing under prefers-reduced-motion. */

const animate = vi.fn(() => Promise.resolve());
vi.mock("motion/mini", () => ({ animate }));

const media = (reduce: boolean) =>
  vi.fn((query: string) => ({ matches: reduce && query.includes("reduce"), media: query, addEventListener: () => {}, removeEventListener: () => {} }));

describe("motion presets under reduced motion", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", media(true));
    animate.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("replay leaves the element alone", async () => {
    const { replay } = await import("./replay");
    const el = document.createElement("main");
    replay(el, "page-in");
    expect(el.classList.contains("page-in")).toBe(false);
  });

  it("pulse starts no animation", async () => {
    const { pulse } = await import("./motion");
    pulse(document.createElement("button"));
    expect(animate).not.toHaveBeenCalled();
  });

  it("flyTo flies nothing, runs onArrive at once and resolves", async () => {
    const { flyTo } = await import("./motion");
    const source = document.createElement("div");
    source.appendChild(document.createElement("img"));
    const onArrive = vi.fn();
    await flyTo(source, document.createElement("button"), null, onArrive);
    expect(animate).not.toHaveBeenCalled();
    expect(onArrive).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll("body > img")).toHaveLength(0);
  });

  it("replay plays the class again when motion is allowed", async () => {
    vi.stubGlobal("matchMedia", media(false));
    const { replay } = await import("./replay");
    const el = document.createElement("main");
    replay(el, "page-in");
    expect(el.classList.contains("page-in")).toBe(true);
  });
});

describe("fly-to-cart: one bottle per flight (A1)", () => {
  it("ignores a second tap while the first flight is on its way", async () => {
    let land = () => {};
    vi.doMock("~/components/motion/motion", () => ({
      flyTo: (_s: unknown, _t: unknown, _o: unknown, onArrive?: () => void) =>
        new Promise<void>((resolve) => {
          land = () => {
            onArrive?.();
            resolve();
          };
        }),
      pulse: () => {},
    }));
    vi.resetModules();
    const { CartProvider, useCart } = await import("~/features/cart/cart");
    const { useAddToCart } = await import("~/features/cart/fly");
    const wrapper = ({ children }: { children: ReactNode }) => <CartProvider>{children}</CartProvider>;
    const { result } = renderHook(() => ({ add: useAddToCart(), cart: useCart() }), { wrapper });
    const display = { slug: "x", nameFr: "X", nameAr: null, brand: "B", label: "100 ml", image: null, priceDa: 1000 };

    let first = false;
    let second = true;
    act(() => {
      first = result.current.add(null, "v1", 1, display);
      second = result.current.add(null, "v1", 1, display);
    });
    expect([first, second]).toEqual([true, false]);
    expect(result.current.cart.count).toBe(1);
    expect(result.current.cart.drawerOpen).toBe(false);

    await act(async () => land());
    expect(result.current.cart.drawerOpen).toBe(true);
    let third = false;
    act(() => {
      third = result.current.add(null, "v1", 1, display);
    });
    expect(third).toBe(true);
    expect(result.current.cart.count).toBe(2);
    vi.doUnmock("~/components/motion/motion");
  });
});

/** CSS and class strings: an animation that starts by itself must sit behind a reduced-motion guard. */
describe("CSS animations respect reduced motion", () => {
  const css = readFileSync(join(__dirname, "../../styles/app.css"), "utf8");

  it("every @utility that animates is guarded by prefers-reduced-motion", () => {
    const blocks = [...css.matchAll(/@utility ([\w-]+) \{/g)].map((m) => {
      let depth = 0;
      let i = (m.index ?? 0) + m[0].length - 1;
      const start = i;
      for (; i < css.length; i++) {
        if (css[i] === "{") depth++;
        else if (css[i] === "}" && --depth === 0) break;
      }
      return { name: m[1], body: css.slice(start, i) };
    });
    const unguarded = blocks.filter((b) => /\banimation(-timeline)?:/.test(b.body) && !b.body.includes("prefers-reduced-motion")).map((b) => b.name);
    expect(unguarded).toEqual([]);
  });

  it("no component uses a Tailwind animate-* class without motion-safe:", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !f.includes(".test.")) files.push(p);
      }
    };
    walk(join(__dirname, "../.."));
    // `animate-spin` is a busy indicator: the global reduced-motion rule stops it after one frame.
    const bad = files.flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(/(\S*)animate-(?!spin\b|none\b)[\w[\]-]+/g)].filter((m) => !m[1]?.includes("motion-safe:") && !m[1]?.includes("motion-reduce:")).map((m) => `${f}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });
});
