import { useCallback, useState } from "react";

/**
 * Single-key shortcuts (« ? », « / », the till's « P ») can be turned off on this device (WCAG 2.1.4, a11y audit A10):
 * voice dictation or a stray key would otherwise fire them. On by default.
 */
const KEY = "amir-admin:single-keys";

export function singleKeysOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

export function useSingleKeys() {
  const [on, setOn] = useState(singleKeysOn);
  const toggle = useCallback(() => {
    setOn((was) => {
      try {
        localStorage.setItem(KEY, was ? "0" : "1");
      } catch {
        /* private mode: the choice lasts for this page */
      }
      return !was;
    });
  }, []);
  return { on, toggle };
}
