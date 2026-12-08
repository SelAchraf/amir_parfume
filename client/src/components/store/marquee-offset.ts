/**
 * Keeps an endless strip's offset within one row width, so the copies always cover the box.
 * LTR rows start at the left edge and run off to the right: offset in (-row, 0]. RTL mirrors it: [0, row).
 */
export function wrapOffset(x: number, row: number, rtl: boolean): number {
  if (row <= 0) return 0;
  const m = ((x % row) + row) % row;
  return rtl || m === 0 ? m : m - row;
}
