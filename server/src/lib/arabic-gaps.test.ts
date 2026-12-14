import { describe, expect, it } from "vitest";
import { productArabicGaps } from "./arabic-gaps.js";

const p = (over: Partial<Parameters<typeof productArabicGaps>[0]> = {}) => ({ nameFr: "Khamrah", nameAr: null, descriptionFr: null, descriptionAr: null, ...over });

describe("productArabicGaps (i18n audit P3)", () => {
  it("lets a brand-style name through in French", () => {
    expect(productArabicGaps(p({ nameFr: "Club de Nuit Intense Man" }))).toEqual([]);
    expect(productArabicGaps(p({ nameFr: "Aventus" }))).toEqual([]);
    // An English name kept by the house (« Gold Edition ») is not French.
    expect(productArabicGaps(p({ nameFr: "Amber Oud Gold Edition" }))).toEqual([]);
  });
  it("flags a name with French words and no Arabic", () => {
    for (const nameFr of ["Coffret Khamrah", "Yara brume corps & cheveux", "Amber Oud huile parfumée", "Fakhar Femme", "Supremacy Édition"]) expect(productArabicGaps(p({ nameFr })), nameFr).toEqual(["name"]);
    expect(productArabicGaps(p({ nameFr: "Coffret Khamrah", nameAr: "علبة خمرة" }))).toEqual([]);
    // « hommes », « coffrets »: whole words only, so « Homme » inside another word is not caught.
    expect(productArabicGaps(p({ nameFr: "Hommage" }))).toEqual([]);
  });
  it("flags a French description with no Arabic one", () => {
    expect(productArabicGaps(p({ descriptionFr: "Un oud fumé.", descriptionAr: " " }))).toEqual(["description"]);
    expect(productArabicGaps(p({ descriptionFr: "Un oud fumé.", descriptionAr: "عود مدخّن." }))).toEqual([]);
    expect(productArabicGaps(p({ descriptionFr: "" }))).toEqual([]);
  });
});
