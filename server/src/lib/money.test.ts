import { describe, expect, it } from "vitest";
import { assertDa, discountPercent, lineTotal, sumDa } from "./money.js";

describe("money (integer DA)", () => {
  it("rejects fractions and negatives", () => {
    expect(() => assertDa(10.5)).toThrow(RangeError);
    expect(() => assertDa(-1)).toThrow(RangeError);
    expect(assertDa(0)).toBe(0);
  });
  it("computes line totals and sums", () => {
    expect(lineTotal(6900, 2)).toBe(13_800);
    expect(() => lineTotal(6900, 0)).toThrow(RangeError);
    expect(sumDa([3900, 4200, 400])).toBe(8500);
  });
  it("rounds discount percentages down and ignores non-discounts", () => {
    expect(discountPercent(4200, 4900)).toBe(14);
    expect(discountPercent(4900, 4900)).toBeNull();
    expect(discountPercent(4200, null)).toBeNull();
  });
});
