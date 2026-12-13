import { describe, expect, it } from "vitest";
import { LIMITS, addressIssue, formatAlgerianMobile, isQty, nameIssue, normalizeAlgerianMobile, normalizeOrderNumber, parseDa, parseMl, parseWhole, withHttps } from "@shared/rules.js";

// The client side of shared/rules.js (D-092). The server runs the same file; server/src/lib/rules-agreement.test.ts
// checks that its Zod schemas accept and refuse what these functions do.
describe("shared rules on the client", () => {
  it.each([
    ["0661234567", "+213661234567"],
    ["0661 23 45 67", "+213661234567"],
    ["06.61.23.45.67", "+213661234567"],
    ["+213 661 23 45 67", "+213661234567"],
    ["+213 (0) 661 23 45 67", "+213661234567"],
    ["00213661234567", "+213661234567"],
    ["٠٦٦١٢٣٤٥٦٧", "+213661234567"],
    ["۰۶۶۱۲۳۴۵۶۷", "+213661234567"],
    ["0761234567", "+213761234567"],
    ["0461234567", null],
    ["066123456", null],
    ["", null],
    ["abc", null],
  ])("reads the phone %j", (typed, e164) => expect(normalizeAlgerianMobile(typed)).toBe(e164));

  it("formats a mobile for reading back", () => expect(formatAlgerianMobile("+213661234567")).toBe("0661 23 45 67"));

  it.each([
    ["AP-2026-000123", "AP-2026-000123"],
    ["ap 2026 000123", "AP-2026-000123"],
    ["2026-000123", "AP-2026-000123"],
    ["AP2026000123", "AP-2026-000123"],
    ["٢٠٢٦-٠٠٠١٢٣", "AP-2026-000123"],
    ["AP-2026-00012", null],
    ["", null],
  ])("reads the order number %j", (typed, number) => expect(normalizeOrderNumber(typed)).toBe(number));

  it.each([
    ["Amina Benali", null],
    ["  ", "NAME_REQUIRED"],
    ["🌹🌹", "NAME_REQUIRED"],
    ["12345", "NAME_REQUIRED"],
    ["أمينة", null],
    ["A".repeat(LIMITS.name + 1), "TOO_LONG"],
  ])("checks the name %j", (typed, issue) => expect(nameIssue(typed)).toBe(issue));

  it("checks the address", () => {
    expect(addressIssue("Cité 120 logements")).toBeNull();
    expect(addressIssue("  ab ")).toBe("ADDRESS_REQUIRED");
    expect(addressIssue("x".repeat(LIMITS.address + 1))).toBe("TOO_LONG");
  });

  it.each([
    ["1500", { ok: true, value: 1500 }],
    ["1 500", { ok: true, value: 1500 }],
    ["1 500 DA", { ok: true, value: 1500 }],
    ["1500 دج", { ok: true, value: 1500 }],
    ["١٥٠٠", { ok: true, value: 1500 }],
    ["", { ok: true, value: null }],
    ["1.500", { ok: false, code: "NUMBER_FORMAT" }],
    ["1,5", { ok: false, code: "NUMBER_FORMAT" }],
    ["-5", { ok: false, code: "NUMBER_FORMAT" }],
    ["abc", { ok: false, code: "NUMBER_FORMAT" }],
    ["99999999999", { ok: false, code: "TOO_BIG" }],
  ])("reads the amount %j", (typed, result) => expect(parseDa(typed)).toEqual(result));

  it("reads ml and whole numbers against their cap", () => {
    expect(parseMl("10 ml")).toEqual({ ok: true, value: 10 });
    expect(parseMl("2.5")).toEqual({ ok: false, code: "NUMBER_FORMAT" });
    expect(parseWhole("31", 30)).toEqual({ ok: false, code: "TOO_BIG" });
  });

  it("caps the quantity per line", () => {
    expect(isQty(LIMITS.qtyMax)).toBe(true);
    expect(isQty(LIMITS.qtyMax + 1)).toBe(false);
    expect(isQty(0)).toBe(false);
    expect(isQty(1.5)).toBe(false);
  });

  it("adds https:// to a bare link, leaves a full one", () => {
    expect(withHttps("instagram.com/amir")).toBe("https://instagram.com/amir");
    expect(withHttps("https://x.dz")).toBe("https://x.dz");
    expect(withHttps("")).toBe("");
  });
});

describe("copies kept out of the rules chunk", () => {
  it("the cart's cap is the shared one", async () => {
    const { MAX_QTY } = await import("~/features/cart/cart");
    expect(MAX_QTY).toBe(LIMITS.qtyMax);
  });
});
