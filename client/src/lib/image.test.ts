import { describe, expect, it } from "vitest";
import { blurPlaceholder, imageSrcSet, imageUrl } from "./image";

const cld = "https://res.cloudinary.com/demo/image/upload/v1/amir/products/khamrah.jpg";

describe("image URLs", () => {
  it("adds f_auto,q_auto and width to Cloudinary URLs", () => {
    expect(imageUrl(cld, 480)).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_480/v1/amir/products/khamrah.jpg",
    );
  });
  it("builds a srcset for Cloudinary and leaves local files alone", () => {
    expect(imageSrcSet(cld, [320, 768])).toContain("w_320/v1/amir/products/khamrah.jpg 320w");
    expect(imageSrcSet("/perfumes/b1.png")).toBeUndefined();
    expect(imageUrl("/perfumes/b1.png", 480)).toBe("/perfumes/b1.png");
  });
  it("gives a tiny blurred placeholder", () => {
    expect(blurPlaceholder(cld)).toContain("e_blur:1000,q_1,w_24");
    expect(blurPlaceholder("/perfumes/b1.png")).toBeUndefined();
  });
});
