import { describe, expect, it } from "vitest";
import { IMAGE_ACCEPT, matchesAccept } from "./image-dropzone";

const file = (name: string, type: string) => new File(["x"], name, { type });

describe("matchesAccept", () => {
  it("keeps the four image types and drops the rest", () => {
    expect(matchesAccept(file("a.jpg", "image/jpeg"), IMAGE_ACCEPT)).toBe(true);
    expect(matchesAccept(file("a.avif", "image/avif"), IMAGE_ACCEPT)).toBe(true);
    expect(matchesAccept(file("a.gif", "image/gif"), IMAGE_ACCEPT)).toBe(false);
    expect(matchesAccept(file("a.pdf", "application/pdf"), IMAGE_ACCEPT)).toBe(false);
  });
  it("matches extensions and wildcards like <input accept>", () => {
    expect(matchesAccept(file("Stock.CSV", ""), ".csv,text/csv")).toBe(true);
    expect(matchesAccept(file("a.txt", "text/plain"), ".csv,text/csv")).toBe(false);
    expect(matchesAccept(file("a.heic", "image/heic"), "image/*")).toBe(true);
  });
});
