import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TYPING_DELAY, useDebouncedCallback } from "./use-debounced-callback";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("useDebouncedCallback", () => {
  it("calls once, a full delay after the last run", () => {
    const fn = vi.fn();
    const { result } = renderHook(() => useDebouncedCallback(fn));
    result.current.run();
    vi.advanceTimersByTime(TYPING_DELAY - 1);
    result.current.run();
    vi.advanceTimersByTime(TYPING_DELAY - 1);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("drops the waiting call on cancel and on unmount", () => {
    const fn = vi.fn();
    const { result, unmount } = renderHook(() => useDebouncedCallback(fn));
    result.current.run();
    result.current.cancel();
    vi.runAllTimers();
    result.current.run();
    unmount();
    vi.runAllTimers();
    expect(fn).not.toHaveBeenCalled();
  });
  it("calls the function of the latest render", () => {
    const [old, latest] = [vi.fn(), vi.fn()];
    const { result, rerender } = renderHook(({ fn }) => useDebouncedCallback(fn), { initialProps: { fn: old } });
    result.current.run();
    rerender({ fn: latest });
    vi.runAllTimers();
    expect(old).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });
});
