import { describe, expect, it } from "vitest";
import { canonicalPath } from "./canonical-path";

describe("canonicalPath (SEO audit G1, G2)", () => {
  it("lowercases the path and drops a trailing slash, in one step", () => {
    expect(canonicalPath("/Parfum/Lattafa-Khamrah")).toBe("/parfum/lattafa-khamrah");
    expect(canonicalPath("/PARFUMS/")).toBe("/parfums");
    expect(canonicalPath("/ar/")).toBe("/ar");
    expect(canonicalPath("/ar/parfums//")).toBe("/ar/parfums");
  });
  it("leaves canonical paths, the home page, files, .data requests, the admin and the api alone", () => {
    for (const p of ["/", "/parfums", "/ar", "/parfum/lattafa-khamrah", "/og-image.jpg", "/assets/entry.client-D16B_TE6.js", "/parfums.data", "/admin/Produits", "/api/v1/X"]) expect(canonicalPath(p), p).toBeNull();
  });
  it("keeps the case of percent escapes", () => {
    expect(canonicalPath("/recherche/%C3%A9t%C3%A9")).toBeNull();
    expect(canonicalPath("/Page/%C3%A9T%C3%A9")).toBe("/page/%C3%A9t%C3%A9");
  });
});
