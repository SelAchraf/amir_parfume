import { describe, expect, it } from "vitest";
import { discountPercent, formatDA, formatSize, frenchSpaces } from "./format";

describe("formatDA", () => {
  it("groups thousands with a narrow no-break space", () => {
    expect(formatDA(6900)).toBe("6 900 DA");
    expect(formatDA(58000, "ar")).toBe("58 000 دج");
    expect(formatDA(450)).toBe("450 DA");
  });
  it("refuses non-integer amounts", () => expect(() => formatDA(10.5)).toThrow(RangeError));
});

describe("formatSize", () => {
  it("formats ml and grams per locale", () => {
    expect(formatSize(100, "ML")).toBe("100 ml");
    expect(formatSize(7.5, "ML")).toBe("7,5 ml");
    expect(formatSize(50, "G", "ar")).toBe("50 غ");
  });
});

describe("discountPercent", () => {
  it("rounds down and ignores non-discounts", () => {
    expect(discountPercent(4200, 4900)).toBe(14);
    expect(discountPercent(4900, 4200)).toBeNull();
    expect(discountPercent(4900, null)).toBeNull();
  });
});

describe("frenchSpaces", () => {
  it("ties French punctuation to its word and leaves tags and links alone", () => {
    expect(frenchSpaces("du Golfe : « Oud » ?")).toBe("du Golfe : « Oud » ?");
    expect(frenchSpaces('<a href="/a?b=1">Oui</a>')).toBe('<a href="/a?b=1">Oui</a>');
  });
});
