import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The CSS half of the physical-direction ban (i18n audit P1, D-098; the class half is an ESLint rule).
 * `margin-left`, `padding-right`, `border-left`, `left:`, `right:`, `text-align: right`, `float: left`
 * do not mirror in Arabic: use `margin-inline-start`, `inset-inline-end`, `text-align: start`…
 * Allowed as they are: `[dir="rtl"]` twins that set the other side themselves, and `env(safe-area-inset-*)`.
 */
const PHYSICAL = /(^|[;{\s])(margin|padding|border|scroll-margin|scroll-padding)-(left|right)\s*:|text-align:\s*(left|right)\b|float:\s*(left|right)\b|(^|[;{\s])(left|right)\s*:/;

describe("stylesheets", () => {
  it("use logical properties only", () => {
    const dir = import.meta.dirname;
    const hits = readdirSync(dir)
      .filter((f) => f.endsWith(".css"))
      .flatMap((f) =>
        readFileSync(join(dir, f), "utf8")
          .split("\n")
          .map((line, i) => ({ where: `${f}:${i + 1}`, line: line.replace(/\/\*.*?\*\//g, "") }))
          .filter(({ line }) => PHYSICAL.test(line) && !line.includes('[dir="rtl"]') && !line.includes("safe-area-inset")),
      );
    expect(hits.map((h) => `${h.where}: ${h.line.trim()}`)).toEqual([]);
  });
  it("catch the usual slips", () => {
    for (const bad of ["margin-left: 1rem;", "  padding-right:0", ".x{left:0}", "text-align: right;", "float: left;", "border-right: 1px solid"]) expect(PHYSICAL.test(bad), bad).toBe(true);
    for (const ok of ["margin-inline-start: 1rem;", "inset-inline-end: 0;", "text-align: start;", "background-position: left center;", "linear-gradient(to right, red, blue)"]) expect(PHYSICAL.test(ok), ok).toBe(false);
  });
});
