import { describe, expect, it } from "vitest";
import type { VariantInput } from "~/types/admin";
import { applyDraft, decantsOf, draftChanged, draftProblems, duplicateOf, emptyVariant, hasProblems, newDraft, stockState, variantPath, withoutLine } from "./variant-draft";

const line = (patch: Partial<VariantInput>): VariantInput => ({ ...emptyVariant(), priceDa: 9000, ...patch });

describe("newDraft", () => {
  it("takes the first size's concentration and starts at 10 ml", () => {
    expect(newDraft([line({ concentration: "EDT" })])).toMatchObject({ concentration: "EDT", size: 10, sizeUnit: "ML", priceDa: 0, isActive: true });
    expect(newDraft([line({ concentration: null })]).concentration).toBeNull();
    expect(newDraft([]).concentration).toBe("EDP");
  });
});

describe("duplicateOf / draftProblems", () => {
  const ten = line({ id: "b", size: 10 });
  const vs = [line({ id: "a", size: 100 }), ten];

  it("finds another line with the same concentration, size and unit", () => {
    expect(duplicateOf(vs, line({ size: 10 }), null)).toBe(1);
    expect(duplicateOf(vs, line({ size: 10, concentration: "EDT" }), null)).toBeNull();
    expect(duplicateOf(vs, line({ size: 10, sizeUnit: "G" }), null)).toBeNull();
  });

  it("ignores the line being edited", () => {
    expect(duplicateOf(vs, { ...ten, priceDa: 2000 }, 1)).toBeNull();
    expect(duplicateOf(vs, { ...ten, size: 100 }, 1)).toBe(0);
  });

  it("refuses a size or a price of 0", () => {
    expect(draftProblems(vs, line({ size: 0, priceDa: 0 }), null)).toEqual({ size: true, price: true });
    expect(draftProblems(vs, line({ size: Number.NaN, priceDa: 500 }), null)).toEqual({ size: true });
    expect(hasProblems(draftProblems(vs, line({ size: 30 }), null))).toBe(false);
    expect(hasProblems(draftProblems(vs, line({ size: 100 }), null))).toBe(true);
  });
});

describe("draftChanged", () => {
  it("compares deeply and treats empty values alike", () => {
    const a = line({ barcodes: ["2000000000107"], compareAtDa: null });
    expect(draftChanged(a, { ...a, barcodes: ["2000000000107"] })).toBe(false);
    expect(draftChanged(a, { ...a, barcodes: [] })).toBe(true);
    expect(draftChanged(a, { ...a, priceDa: 9050 })).toBe(true);
  });
});

describe("applyDraft", () => {
  it("appends a new size and replaces an edited one", () => {
    const vs = [line({ id: "a" })];
    expect(applyDraft(vs, line({ size: 10 }), null)).toHaveLength(2);
    expect(applyDraft(vs, line({ id: "a", priceDa: 1 }), 0)[0]?.priceDa).toBe(1);
  });
});

describe("décants", () => {
  it("counts the lines poured from a bottle and frees them when it goes", () => {
    const vs = [line({ id: "a" }), line({ id: "b", size: 10, decantSourceId: "a" }), line({ size: 5, decantSourceIndex: 0 })];
    expect(decantsOf(vs, 0)).toBe(2);
    expect(decantsOf(vs, 1)).toBe(0);
    const left = withoutLine(vs, 0);
    expect(left.map((v) => [v.decantSourceId, v.decantSourceIndex])).toEqual([[null, null], [null, null]]);
  });
});

describe("stockState", () => {
  it("names out, low and ok for a bottle, nothing for a décant", () => {
    expect(stockState({ stock: 0, lowStockThreshold: 2 }, false)).toBe("out");
    expect(stockState({ stock: 2, lowStockThreshold: 2 }, false)).toBe("low");
    expect(stockState({ stock: 3, lowStockThreshold: 2 }, false)).toBe("ok");
    expect(stockState({ stock: 0, lowStockThreshold: 2 }, true)).toBeNull();
  });
});

describe("variantPath", () => {
  it("reads the line and the field of a server error path", () => {
    expect(variantPath("variants.3.priceDa")).toEqual({ index: 3, field: "priceDa" });
    expect(variantPath("body.variants.0.barcodes.1")).toEqual({ index: 0, field: "barcodes" });
    expect(variantPath("variants.2")).toEqual({ index: 2, field: null });
    expect(variantPath("brandId")).toBeNull();
    expect(variantPath(null)).toBeNull();
  });
});
