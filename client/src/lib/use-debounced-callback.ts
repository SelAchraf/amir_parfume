import { useCallback, useEffect, useRef } from "react";

/** Pause in typing after which a search runs. */
export const TYPING_DELAY = 300;

/**
 * `run()` calls `fn` once, `delay` ms after the last `run()`; `cancel()` drops the waiting call, and so does unmounting.
 * The `fn` of the latest render is the one called, so it never works on old state.
 */
export function useDebouncedCallback(fn: () => void, delay = TYPING_DELAY) {
  const latest = useRef(fn);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    latest.current = fn;
  });
  const cancel = useCallback(() => clearTimeout(timer.current), []);
  const run = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current(), delay);
  }, [delay]);
  useEffect(() => cancel, [cancel]);
  return { run, cancel };
}
