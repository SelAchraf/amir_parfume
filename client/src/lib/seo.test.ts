import { describe, expect, it } from "vitest";
import type { Card } from "~/types/store";
import { brandJsonLd, buildMeta, itemListJsonLd } from "./seo";

const logo = "https://res.cloudinary.com/demo/image/upload/v1/amir_parfume/brands/dior.svg";
const card = (over: Partial<Card>) => ({ slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", brand: { slug: "lattafa", name: "Lattafa" }, images: [], ...over }) as unknown as Card;

describe("structured data pictures", () => {
  it("gives a brand its logo, and leaves it out when there is none", () => {
    expect(brandJsonLd({ name: "Dior", logoUrl: logo }, "/marques/dior")).toMatchObject({ "@type": "Brand", logo, image: logo });
    expect(brandJsonLd({ name: "Dior", logoUrl: null }, "/marques/dior")).not.toHaveProperty("image");
  });
  it("lists products with localized links, absolute photos and positions that continue across pages", () => {
    const photo = { url: "/catalog/products/khamrah.jpg", width: 800, height: 800, altFr: null, altAr: null };
    const ld = itemListJsonLd("Lattafa", { items: [card({ images: [photo] }), card({ slug: "x", nameAr: null })], page: 2, pageSize: 24, total: 26 }, "ar");
    expect(ld.itemListElement[0]).toMatchObject({ position: 25, name: "Lattafa خمرة", url: expect.stringMatching(/\/ar\/parfum\/lattafa-khamrah$/), image: expect.stringMatching(/^http.*khamrah\.jpg$/) });
    expect(ld.itemListElement[1]).not.toHaveProperty("image");
  });
});

describe("link preview picture", () => {
  const og = (image?: string) =>
    buildMeta({ title: "t", description: "d", pathname: "/parfum/x", locale: "fr", image }).find((m) => "property" in m && m.property === "og:image");
  it("asks Cloudinary for a JPEG, even for an AVIF upload", () => {
    expect(og("https://res.cloudinary.com/demo/image/upload/v1/amir_parfume/products/bakhoor.avif")).toMatchObject({
      content: "https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto,c_limit,w_1200/v1/amir_parfume/products/bakhoor.jpg",
    });
  });
  it("keeps the site's default picture, made absolute", () => {
    expect(og()).toMatchObject({ content: expect.stringMatching(/^http.*\/og-image\.png$/) });
  });
});
