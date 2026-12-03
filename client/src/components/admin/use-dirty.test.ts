import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { sameValues, useDirty } from "./use-dirty";

describe("sameValues", () => {
  it("compares nested objects and arrays by value", () => {
    expect(sameValues({ a: 1, b: [1, { c: "x" }] }, { b: [1, { c: "x" }], a: 1 })).toBe(true);
    expect(sameValues({ a: 1, b: [1, { c: "x" }] }, { a: 1, b: [1, { c: "y" }] })).toBe(false);
    expect(sameValues([1, 2], [2, 1])).toBe(false);
    expect(sameValues([1], { 0: 1 })).toBe(false);
  });
  it("treats null, undefined, empty string and a missing key as the same empty value", () => {
    expect(sameValues({ a: null }, { a: "" })).toBe(true);
    expect(sameValues({ a: undefined }, {})).toBe(true);
    expect(sameValues({ a: 0 }, { a: null })).toBe(false);
    expect(sameValues(false, null)).toBe(false);
  });
  it("compares dates by time", () => {
    expect(sameValues(new Date(5), new Date(5))).toBe(true);
    expect(sameValues(new Date(5), new Date(6))).toBe(false);
  });
});

describe("useDirty", () => {
  it("is clean until the values differ, and clean again when they go back", () => {
    const { result, rerender } = renderHook(({ cur }) => useDirty({ name: "Oud" }, cur), { initialProps: { cur: { name: "Oud" } } });
    expect(result.current.dirty).toBe(false);
    rerender({ cur: { name: "Oud noir" } });
    expect(result.current.dirty).toBe(true);
    rerender({ cur: { name: "Oud" } });
    expect(result.current.dirty).toBe(false);
  });

  it("takes the saved values as the new baseline after commit()", () => {
    const { result, rerender } = renderHook(({ cur }) => useDirty({ name: "Oud" }, cur), { initialProps: { cur: { name: "Ambre" } } });
    expect(result.current.dirty).toBe(true);
    act(() => result.current.commit());
    expect(result.current.dirty).toBe(false);
    rerender({ cur: { name: "Oud" } });
    expect(result.current.dirty).toBe(true);
  });

  it("resets the baseline when another record is opened", () => {
    const { result, rerender } = renderHook(({ init, cur }) => useDirty(init, cur), {
      initialProps: { init: { name: "Oud" }, cur: { name: "Oud" } },
    });
    rerender({ init: { name: "Musc" }, cur: { name: "Musc" } });
    expect(result.current.dirty).toBe(false);
  });
});
