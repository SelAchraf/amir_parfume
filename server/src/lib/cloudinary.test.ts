import { describe, expect, it } from "vitest";
import { uploadOptions } from "./cloudinary.js";

describe("uploadOptions (SEO P4)", () => {
  it("names a product photo after the product, and keeps Cloudinary's random suffix", () => {
    expect(uploadOptions("amir", "products/p1", "lattafa-khamrah")).toMatchObject({ folder: "amir/products/p1", use_filename: true, filename_override: "lattafa-khamrah", unique_filename: true, overwrite: false });
  });
  it("keeps a safe name only, and a random one without a name", () => {
    expect(uploadOptions("amir", "x", "Ard Al Zaafaran / Dirham")).toMatchObject({ filename_override: "ard-al-zaafaran-dirham" });
    expect(uploadOptions("amir", "categories")).not.toHaveProperty("filename_override");
    expect(uploadOptions("amir", "x", "خمرة")).not.toHaveProperty("filename_override");
  });
});
