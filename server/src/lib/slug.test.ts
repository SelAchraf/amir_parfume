import { describe, expect, it } from "vitest";
import { slugify } from "./slug.js";

describe("slugify", () => {
  it.each([
    ["Lattafa Khamrah", "lattafa-khamrah"],
    ["Ard Al Zaafaran — Dirham Oud", "ard-al-zaafaran-dirham-oud"],
    ["Brumes & huiles", "brumes-et-huiles"],
    ["L’Homme Idéal", "lhomme-ideal"],
    ["  9 PM  ", "9-pm"],
  ])("%s → %s", (input, expected) => expect(slugify(input)).toBe(expected));
});
