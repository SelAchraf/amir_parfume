import { describe, expect, it } from "vitest";
import { readCart, scanBurst } from "./pos-input";

const item = { variantId: "v1", name: "Lattafa Khamrah", label: "EDP 100 ml", priceDa: 6900, available: 5, image: null, online: true };

describe("readCart", () => {
  it("keeps good lines and drops damaged ones", () => {
    const good = { item, qty: 2 };
    expect(readCart([good, { qty: 1 }, null, { ...item, qty: 1 }, { item, qty: 0 }, { item: { ...item, priceDa: "6900" }, qty: 1 }])).toEqual([good]);
  });
  it("starts empty when the saved value is not a list", () => {
    for (const raw of [null, {}, "x", 3]) expect(readCart(raw)).toEqual([]);
  });
});

describe("scanBurst", () => {
  const type = (b: ReturnType<typeof scanBurst>, text: string, gap: number, from = 1000) => {
    const out = [...text].map((k, i) => b.feed(k, from + i * gap));
    return { out, enter: b.feed("Enter", from + text.length * gap) };
  };
  it("recognises a scanned code", () => {
    const { out, enter } = type(scanBurst(), "2000000000022", 12);
    expect(out[0]).toBe("start");
    expect(out.slice(1).every((x) => x === null)).toBe(true);
    expect(enter).toEqual({ code: "2000000000022" });
  });
  it("leaves typing alone", () => {
    expect(type(scanBurst(), "0661234567", 90).enter).toBeNull();
    expect(type(scanBurst(), "500", 10).enter).toBeNull();
  });
  it("does not mix digits typed earlier with the scan", () => {
    const b = scanBurst();
    b.feed("5", 100);
    expect(type(b, "2000000000022", 12).enter).toEqual({ code: "2000000000022" });
  });
  it("ignores Shift inside a code", () => {
    const b = scanBurst();
    [..."ABC"].forEach((k, i) => { b.feed("Shift", i * 20); b.feed(k, i * 20 + 10); });
    [..."123"].forEach((k, i) => b.feed(k, 70 + i * 10));
    expect(b.feed("Enter", 100)).toEqual({ code: "ABC123" });
  });
});
