import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LIMITS, isAlgerianMobile, isDa, isMl, isQty, parseDa, parseMl } from "../../../shared/rules.js";
import { issueCode, toFieldIssues } from "../middleware/validate.js";
import { variantSchema } from "../modules/catalog/catalog.schema.js";
import { poolAdjustSchema } from "../modules/inventory/inventory.schema.js";
import { orderSchema, quoteSchema } from "../modules/store/store.schema.js";

/**
 * The client checks forms with shared/rules.js; the server with its Zod schemas. Both must accept
 * and refuse the same values (forms audit 2026-12, D-092).
 */
const base = { items: [{ variantId: "v1", qty: 1 }], name: "Amina Benali", phone: "0661234567", wilayaCode: 16, communeId: 1, deliveryMode: "HOME", address: "Cité 120 logements", elapsedMs: 5000 };
const variant = { concentration: "EDP", size: 100, priceDa: 1000 };

describe("client and server agree", () => {
  it.each(["0661234567", "0661 23 45 67", "+213 661 23 45 67", "00213661234567", "٠٦٦١٢٣٤٥٦٧", "۰۶۶۱۲۳۴۵۶۷", "+213 (0) 661 23 45 67", "0461234567", "066123456", "", "abc", "06612345678"])(
    "on the phone %j",
    (phone) => expect(orderSchema.safeParse({ ...base, phone }).success).toBe(isAlgerianMobile(phone)),
  );

  it.each([0, 1, 5, LIMITS.qtyMax, LIMITS.qtyMax + 1, 1.5, -1])("on the quantity %j", (qty) =>
    expect(quoteSchema.safeParse({ items: [{ variantId: "v1", qty }] }).success).toBe(isQty(qty)),
  );

  it.each(["1500", "1 500", "1 500 DA", "١٥٠٠", "1.500", "1,5", "abc", "99999999999", "0"])("on the price typed %j", (typed) => {
    const parsed = parseDa(typed);
    const server = parsed.ok && parsed.value !== null ? variantSchema.safeParse({ ...variant, priceDa: parsed.value }).success : false;
    expect(server).toBe(parsed.ok && parsed.value !== null && isDa(parsed.value, 1));
  });

  it.each(["5", "10", "100000", "100001", "2.5", "0"])("on the ml typed %j", (typed) => {
    const parsed = parseMl(typed);
    const ml = parsed.ok ? parsed.value : null;
    const server = ml !== null && poolAdjustSchema.safeParse({ variantId: "v1", reason: "CASSE", ml }).success;
    expect(server).toBe(ml !== null && isMl(ml, 1));
  });
});

describe("stable error codes", () => {
  it.each([
    [z.object({ a: z.string().min(1) }), { a: "" }, "REQUIRED"],
    [z.object({ a: z.string().min(3) }), { a: "x" }, "TOO_SHORT"],
    [z.object({ a: z.string().max(2) }), { a: "xyz" }, "TOO_LONG"],
    [z.object({ a: z.number().max(2) }), { a: 3 }, "TOO_BIG"],
    [z.object({ a: z.union([z.literal(""), z.email()]) }), { a: "pas-un-email" }, "EMAIL_INVALID"],
    [z.object({ a: z.string().regex(/^\d+$/) }), { a: "x" }, "FORMAT"],
    [z.object({ a: z.string() }), {}, "REQUIRED"],
    [z.object({ a: z.string().refine(() => false, { params: { code: "MY_CODE" } }) }), { a: "x" }, "MY_CODE"],
  ] as const)("maps %#", (schema, input, code) => {
    const r = schema.safeParse(input);
    expect(r.success).toBe(false);
    if (!r.success) expect(issueCode(r.error.issues[0]!)).toBe(code);
  });

  it("puts the bounds and a refinement's figures in params", () => {
    const r = z.object({ a: z.string().max(2), b: z.string().refine(() => false, { params: { code: "X", line: 3 } }) }).safeParse({ a: "xyz", b: "" });
    expect(r.success || toFieldIssues("body", r.error.issues)).toEqual([
      { path: "body.a", code: "TOO_LONG", message: expect.any(String), params: { max: 2 } },
      { path: "body.b", code: "X", message: expect.any(String), params: { line: 3 } },
    ]);
  });
});
