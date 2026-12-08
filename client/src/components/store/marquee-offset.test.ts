import { describe, expect, it } from "vitest";
import { wrapOffset } from "./marquee-offset";

describe("wrapOffset", () => {
  it("stays within one row, on the side the copies cover", () => {
    expect([0, -30, -100, -130, 30, 230].map((x) => wrapOffset(x, 100, false))).toEqual([0, -30, 0, -30, -70, -70]);
    expect([0, 30, 100, 130, -30, -230].map((x) => wrapOffset(x, 100, true))).toEqual([0, 30, 0, 30, 70, 70]);
  });
  it("does nothing before the row is measured", () => {
    expect(wrapOffset(-40, 0, false)).toBe(0);
  });
});
