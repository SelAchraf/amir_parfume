import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SHOP_PHONE, SHOP_WHATSAPP } from "./shop-contact";

describe("the contact on error pages (D-094)", () => {
  it("is the shop's number from the seed: error pages must work with the api down, so it is built in", () => {
    const seed = JSON.parse(readFileSync(resolve(process.cwd(), "../server/prisma/seeds/settings.json"), "utf8")) as unknown;
    const text = JSON.stringify(seed);
    expect(text).toContain(`"phone":"${SHOP_PHONE}"`);
    expect(text).toContain(`"whatsapp":"${SHOP_WHATSAPP}"`);
  });
});
