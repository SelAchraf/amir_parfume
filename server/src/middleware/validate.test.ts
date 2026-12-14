import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toFieldIssues } from "./validate.js";

const issues = (schema: z.ZodType, value: unknown) => {
  const r = schema.safeParse(value);
  return r.success ? [] : toFieldIssues("body", r.error.issues);
};

describe("French text for bounds (server audit B8)", () => {
  it("an excluded bound is not written as allowed", () => {
    expect(issues(z.number().positive(), 0)[0]).toMatchObject({ code: "TOO_SMALL", message: "Plus de 0", params: { min: 0 } });
    expect(issues(z.number().lt(10), 10)[0]).toMatchObject({ code: "TOO_BIG", message: "Moins de 10", params: { max: 10 } });
  });
  it("an included bound keeps « Au moins » / « Au plus »", () => {
    expect(issues(z.number().min(1), 0)[0]?.message).toBe("Au moins 1");
    expect(issues(z.number().max(5), 6)[0]?.message).toBe("Au plus 5");
    expect(issues(z.string().max(3), "abcd")[0]?.message).toBe("Au plus 3 caractères");
  });
});
