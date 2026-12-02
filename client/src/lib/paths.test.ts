import { describe, expect, it } from "vitest";
import { alternatePath, localizePath, unlocalizePath } from "./paths";
import { localeFromPath } from "./i18n";

describe("locale paths (D-020)", () => {
  it("detects the locale from the URL", () => {
    expect(localeFromPath("/")).toBe("fr");
    expect(localeFromPath("/ar")).toBe("ar");
    expect(localeFromPath("/ar/parfum/lattafa-khamrah")).toBe("ar");
    expect(localeFromPath("/arabica")).toBe("fr");
  });
  it("localizes and unlocalizes", () => {
    expect(localizePath("/", "ar")).toBe("/ar");
    expect(localizePath("/parfums", "ar")).toBe("/ar/parfums");
    expect(localizePath("parfums", "fr")).toBe("/parfums");
    expect(unlocalizePath("/ar/parfums")).toBe("/parfums");
    expect(unlocalizePath("/ar")).toBe("/");
  });
  it("maps a page to its other-language twin", () => {
    expect(alternatePath("/parfum/x", "ar")).toBe("/ar/parfum/x");
    expect(alternatePath("/ar/parfum/x", "fr")).toBe("/parfum/x");
  });
});
