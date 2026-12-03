import { useCallback, useState } from "react";

/** Empty form values: `null`, `undefined` and `""` all mean "nothing typed". */
const blank = (v: unknown) => v === null || v === undefined || v === "";

/**
 * Deep equality for form values (plain objects, arrays, primitives, dates).
 * `null`, `undefined`, `""` and a missing key count as equal, so clearing an optional
 * field back to empty does not count as a change.
 */
export function sameValues(a: unknown, b: unknown): boolean {
  if (Object.is(a, b) || (blank(a) && blank(b))) return true;
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValues(v, b[i]));
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
  for (const k of keys) if (!sameValues(ra[k], rb[k])) return false;
  return true;
}

/**
 * Whether a form differs from its starting values.
 *
 * - The baseline is `initial`; when `initial` changes in value (another record opened,
 *   loader data revalidated), it becomes the new baseline.
 * - `commit(saved?)` makes the saved values (default: `current`) the new baseline after a
 *   successful save.
 */
export function useDirty<T>(initial: T, current: T) {
  const [base, setBase] = useState({ initial, baseline: initial });
  let baseline = base.baseline;
  if (!sameValues(base.initial, initial)) {
    // Adjust state during render (React's documented pattern) instead of an effect.
    baseline = initial;
    setBase({ initial, baseline: initial });
  }
  const dirty = !sameValues(baseline, current);
  const commit = useCallback((saved?: T) => setBase((b) => ({ ...b, baseline: saved === undefined ? current : saved })), [current]);
  return { dirty, commit };
}
