import { describe, expect, it } from "vitest";
import { formatAlgerianMobile, normalizeAlgerianMobile, phoneSearch } from "./phone.js";

describe("normalizeAlgerianMobile", () => {
  it.each([
    ["0540567653", "+213540567653"],
    ["0540 56 76 53", "+213540567653"],
    ["06.12.34.56.78", "+213612345678"],
    ["+213 7 71 23 45 67", "+213771234567"],
    ["00213555123456", "+213555123456"],
  ])("accepts %s", (input, expected) => expect(normalizeAlgerianMobile(input)).toBe(expected));

  it.each(["0212345678", "054056765", "05405676531", "0840567653", "abc", ""])(
    "rejects %s",
    (input) => expect(normalizeAlgerianMobile(input)).toBeNull(),
  );
});

describe("formatAlgerianMobile", () => {
  it("groups digits for display", () =>
    expect(formatAlgerianMobile("+213540567653")).toBe("0540 56 76 53"));
});

describe("formatAlgerianMobile (anonymous sale)", () => {
  it("leaves an empty phone empty", () => expect(formatAlgerianMobile("")).toBe(""));
});

describe("phoneSearch", () => {
  it.each([
    ["0555 12 34 56", { startsWith: "+213555123456" }],
    ["+213 555 12 34 56", { startsWith: "+213555123456" }],
    ["00213555123456", { startsWith: "+213555123456" }],
    ["0555", { startsWith: "+213555" }],
    ["12 34 56", { contains: "123456" }],
    ["213555", { contains: "213555" }],
  ])("reads %s", (input, expected) => expect(phoneSearch(input)).toEqual(expected));

  it.each(["refus", "12", "05a", ""])("ignores %s", (input) => expect(phoneSearch(input)).toBeNull());
});
