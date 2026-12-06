import { describe, expect, it } from "vitest";
import { pageItems } from "./list-page";

describe("pageItems", () => {
  it("lists every page when they fit", () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(2, 2)).toEqual([1, 2]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("keeps seven slots with gaps on long lists", () => {
    expect(pageItems(1, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageItems(4, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageItems(5, 12)).toEqual([1, "gap", 4, 5, 6, "gap", 12]);
    expect(pageItems(9, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
    expect(pageItems(12, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
  });
  it("shrinks to five slots on phones (no siblings)", () => {
    expect(pageItems(1, 3, 0)).toEqual([1, 2, 3]);
    expect(pageItems(1, 12, 0)).toEqual([1, 2, 3, "gap", 12]);
    expect(pageItems(6, 12, 0)).toEqual([1, "gap", 6, "gap", 12]);
    expect(pageItems(12, 12, 0)).toEqual([1, "gap", 10, 11, 12]);
  });
});
