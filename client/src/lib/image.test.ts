import { describe, expect, it } from "vitest";
import { IMAGE_PRESETS, imageUrl, presetImage, shareImageUrl, type ImagePreset } from "./image";

const base = "https://res.cloudinary.com/demo/image/upload/";
const cld = `${base}v1/amir_parfume/products/khamrah.jpg`;
const local = "/catalog/products/khamrah.jpg";
const names = Object.keys(IMAGE_PRESETS) as ImagePreset[];
const widthsOf = (srcSet = "") => srcSet.split(", ").map((s) => Number(/ (\d+)w$/.exec(s)?.[1]));

describe("image presets", () => {
  it.each(names)("%s: every Cloudinary candidate has f_auto,q_auto and its own width", (name) => {
    const img = presetImage(cld, name);
    expect(img?.src).toContain("/f_auto,q_auto/v1/amir_parfume/");
    expect(widthsOf(img?.srcSet)).toEqual([...IMAGE_PRESETS[name].widths]);
    for (const c of (img?.srcSet ?? "").split(", ")) {
      const w = / (\d+)w$/.exec(c)?.[1];
      expect(c).toContain(`w_${w},h_`);
      expect(c).toContain("/f_auto,q_auto/");
    }
  });
  it.each(names)("%s: a local file keeps its URL and still gets a size", (name) => {
    const img = presetImage(local, name);
    expect(img).toMatchObject({ src: local });
    expect(img?.srcSet).toBeUndefined();
    expect(img?.blur).toBeUndefined();
    expect((img?.width ?? 0) / (img?.height ?? 1)).toBeCloseTo(IMAGE_PRESETS[name].ratio, 1);
  });
  it.each(names)("%s: no picture gives null", (name) => {
    expect(presetImage(null, name)).toBeNull();
    expect(presetImage(undefined, name)).toBeNull();
    expect(presetImage("", name)).toBeNull();
  });
  it("never crops a bottle or a logo; crops categories and notes on their subject", () => {
    for (const name of ["product-card", "product-stage", "product-thumb", "cart-line"] as const) {
      expect(presetImage(cld, name)?.srcSet).toMatch(/c_fit,.*c_lpad,b_auto/);
      expect(presetImage(cld, name)?.srcSet).not.toContain("c_fill");
    }
    expect(presetImage(cld, "brand-logo")?.src).toContain("/co_white,e_make_transparent:10/e_trim/c_pad,b_transparent,");
    for (const name of ["category-lead", "category-tile", "note-chip"] as const) expect(presetImage(cld, name)?.src).toContain("c_fill,g_auto");
  });
  it("keeps a margin round the bottle", () => {
    expect(presetImage(cld, "product-card")?.srcSet).toContain("c_fit,w_269,h_336/c_lpad,b_auto,w_320,h_400/");
  });
  it("stops at the first width that shows the whole original", () => {
    // 340×510 in a 4:5 tile with 6 % margins is worth about 464 px.
    expect(widthsOf(presetImage(cld, "product-stage", { width: 340, height: 510 })?.srcSet)).toEqual([320, 480]);
    expect(widthsOf(presetImage(cld, "product-stage", { width: 4000, height: 5000 })?.srcSet)).toEqual([320, 480, 720, 960, 1280]);
    expect(widthsOf(presetImage(cld, "product-stage", { width: 0, height: 0 })?.srcSet)).toHaveLength(5);
  });
  it("gives a blurred preview of the same shape for large pictures only", () => {
    expect(presetImage(cld, "product-card")?.blur).toContain("w_24,h_30/e_blur");
    expect(presetImage(cld, "note-chip")?.blur).toBeUndefined();
    expect(presetImage(cld, "brand-logo")?.blur).toBeUndefined();
  });
});

describe("imageUrl", () => {
  it("limits the width on Cloudinary and leaves local files alone", () => {
    expect(imageUrl(cld, 480)).toBe(`${base}f_auto,q_auto,c_limit,w_480/v1/amir_parfume/products/khamrah.jpg`);
    expect(imageUrl(local, 480)).toBe(local);
  });
});

describe("shareImageUrl", () => {
  it("serves a Cloudinary picture as a JPEG at most 1200 wide, whatever its stored format", () => {
    expect(shareImageUrl(cld)).toBe(`${base}f_jpg,q_auto,c_limit,w_1200/v1/amir_parfume/products/khamrah.jpg`);
    expect(shareImageUrl(`${base}v1/amir_parfume/products/bakhoor.avif`)).toBe(`${base}f_jpg,q_auto,c_limit,w_1200/v1/amir_parfume/products/bakhoor.jpg`);
  });
  it("leaves local files alone", () => {
    expect(shareImageUrl(local)).toBe(local);
    expect(shareImageUrl("/og-image.png")).toBe("/og-image.png");
  });
});
