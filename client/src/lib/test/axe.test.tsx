import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { axeViolations } from "./axe";

afterEach(cleanup);

// The guard itself: it must see the faults the December audit found (A1, A3), or a green run means nothing.
describe("axeViolations", () => {
  it("reports a name that drops the visible text (2.5.3) and an image with no text", async () => {
    render(<main><button type="button" aria-label="Afficher l’administration en arabe">العربية</button><img src="x.png" /></main>);
    const found = (await axeViolations()).map((v) => v.split(" ")[0]);
    expect(found).toEqual(expect.arrayContaining(["label-content-name-mismatch", "image-alt"]));
  });

  it("is empty for a clean tree", async () => {
    render(<main><h1>Commande</h1><button type="button">العربية<span className="sr-only"> — Afficher l’administration en arabe</span></button></main>);
    expect(await axeViolations()).toEqual([]);
  });
});
