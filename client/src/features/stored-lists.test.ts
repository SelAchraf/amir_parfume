import { afterEach, describe, expect, it } from "vitest";
import { storage } from "./storage";
import { isCartLine } from "./cart/cart";
import { isCard } from "./wishlist/wishlist";

afterEach(() => localStorage.clear());

const line = { variantId: "v1", qty: 2, display: { slug: "s", nameFr: "N", nameAr: null, brand: "B", label: "EDP 5 ml", image: null, priceDa: 700 } };

describe("stored lists never break a page (audit E4)", () => {
  it.each([["{}"], ["\"text\""], ["null"], ["42"], ["{broken"]])("a cart stored as %s reads as empty", (raw) => {
    localStorage.setItem("c", raw);
    expect(storage.list("c", isCartLine)).toEqual([]);
  });

  it("keeps good lines and drops the others", () => {
    localStorage.setItem("c", JSON.stringify([line, { variantId: "v2", qty: 1 }, { ...line, qty: 99 }, { ...line, qty: 1.5 }, "x", null]));
    expect(storage.list("c", isCartLine)).toEqual([line]);
  });

  it("checks wishlist cards the same way", () => {
    const card = { id: "p", slug: "s", nameFr: "N", priceDa: 1, brand: { name: "B" }, category: { slug: "c" }, images: [] };
    localStorage.setItem("w", JSON.stringify([card, { id: "q" }]));
    expect(storage.list("w", isCard)).toEqual([card]);
  });
});
