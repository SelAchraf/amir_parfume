import { describe, expect, it } from "vitest";
import { algiersToday, bucketLabel, presetOf, presetRange, rangeParts } from "./periods";

describe("dashboard periods", () => {
  it("uses the Algiers day (UTC+1)", () => {
    expect(algiersToday(Date.parse("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
    expect(algiersToday(Date.parse("2026-12-01T22:30:00Z"))).toBe("2026-12-01");
  });
  it("computes presets, including across a year boundary", () => {
    expect(presetRange("7j", "2026-12-02")).toEqual({ from: "2026-11-26", to: "2026-12-02" });
    expect(presetRange("mois", "2026-12-02")).toEqual({ from: "2026-12-01", to: "2026-12-02" });
    expect(presetRange("mois-dernier", "2026-01-15")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(presetRange("mois-dernier", "2026-03-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(presetRange("annee", "2026-12-02")).toEqual({ from: "2026-01-01", to: "2026-12-02" });
  });
  it("recognises a preset and formats range dates in French and Arabic", () => {
    expect(presetOf({ from: "2026-11-03", to: "2026-12-02" }, "2026-12-02")).toBe("30j");
    expect(presetOf({ from: "2026-11-04", to: "2026-12-02" }, "2026-12-02")).toBeNull();
    expect(rangeParts({ from: "2026-11-03", to: "2026-12-02" })).toEqual({ from: "3 nov.", to: "2 déc. 2026" });
    expect(rangeParts({ from: "2026-12-02", to: "2026-12-02" })).toEqual({ day: "2 déc. 2026" });
    expect(rangeParts({ from: "2025-12-30", to: "2026-01-02" })).toEqual({ from: "30 déc. 2025", to: "2 janv. 2026" });
    expect(bucketLabel("2026-11")).toMatch(/^nov\. 26$/);
    // Arabic month names, Latin digits (Algeria).
    expect(bucketLabel("2026-11-03", "ar")).toMatch(/3/);
    expect(bucketLabel("2026-11-03", "ar")).not.toMatch(/nov/);
  });
});
