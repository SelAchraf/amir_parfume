/** Money is integer dinars everywhere (D-022). */
export function assertDa(value: number, field = "amount"): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field} must be a non-negative integer number of dinars`);
  }
  return value;
}

export function lineTotal(unitPriceDa: number, qty: number): number {
  assertDa(unitPriceDa, "unitPriceDa");
  if (!Number.isSafeInteger(qty) || qty < 1) throw new RangeError("qty must be a positive integer");
  return unitPriceDa * qty;
}

export function sumDa(values: readonly number[]): number {
  return values.reduce((acc, v) => acc + assertDa(v), 0);
}

/** Percentage shown on promo badges, rounded down so we never overstate a discount. */
export function discountPercent(
  priceDa: number,
  compareAtDa: number | null | undefined,
): number | null {
  if (compareAtDa == null || compareAtDa <= priceDa) return null;
  return Math.floor(((compareAtDa - priceDa) / compareAtDa) * 100);
}
