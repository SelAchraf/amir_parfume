import { describe, expect, it } from "vitest";
import { allowedEdits, correctWords, editDistance, fold } from "./text.js";
import { plainArabic, tidy } from "../../../shared/rules.js";

describe("editDistance", () => {
  it("counts inserts, deletes, replacements and swapped neighbours", () => {
    expect(editDistance("kamrah", "khamrah", 2)).toBe(1);
    expect(editDistance("bakhour", "bakhoor", 2)).toBe(1);
    expect(editDistance("lattaaf", "lattafa", 2)).toBe(1); // swap
    expect(editDistance("lataffa", "lattafa", 2)).toBe(2);
    expect(editDistance("عوود", "عود", 1)).toBe(1);
  });
  it("gives up past the limit", () => {
    expect(editDistance("vanille", "sauvage", 2)).toBe(3);
    expect(editDistance("oud", "khamrah", 1)).toBe(2);
  });
});

describe("correctWords", () => {
  const vocab = new Map([["khamrah", 1], ["lattafa", 6], ["oud", 4], ["bakhoor", 1], ["latte", 9]]);
  it("keeps words found as typed, even inside a longer word, and fixes the others", () => {
    expect(correctWords(["oud", "kamrah"], vocab)).toEqual(["oud", "khamrah"]);
    expect(correctWords(["khamr"], vocab)).toBeNull(); // found as typed: nothing to correct
  });
  it("prefers the closest word, then the most common", () => {
    expect(correctWords(["lattafaa"], vocab)).toEqual(["lattafa"]);
  });
  it("forgives nothing under 4 letters and returns null when a word has no close match", () => {
    expect(allowedEdits(3)).toBe(0);
    expect(correctWords(["odu"], vocab)).toBeNull();
    expect(correctWords(["kamrah", "zzzzzz"], vocab)).toBeNull();
  });
});

describe("Arabic as people type it (i18n audit P5)", () => {
  it("folds tatweel, presentation forms, Persian and Maghreb letters and Arabic-Indic digits", () => {
    expect(fold("تــيـــت")).toBe(fold("تيت"));
    expect(fold("\uFEED\uFE8D\uFEAD\uFEF3\uFEAF\uFE8D\uFEE5")).toBe(fold("واريزان"));
    expect(fold("رڨان")).toBe(fold("رقان"));
    expect(fold("ڤانيلا")).toBe(fold("فانيلا"));
    expect(fold("کافور ملکی")).toBe(fold("كافور ملكي"));
    expect(fold("٩ PM")).toBe("9 pm");
  });
  it("stores names and addresses with plain letters, everything else as typed", () => {
    expect(tidy("  أمـيـنـة   ب. ")).toBe("أمينة ب.");
    expect(plainArabic("حي ﺳﻮق اﻻﺛﻨﻴﻦ\nعمارة 3")).toBe("حي سوق الاثنين\nعمارة 3");
    expect(plainArabic("Cité 200 logements, bât. 3")).toBe("Cité 200 logements, bât. 3");
    expect(plainArabic("لـ")).toBe("ل");
  });
});
