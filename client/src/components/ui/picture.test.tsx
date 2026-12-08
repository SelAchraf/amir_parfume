// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Picture } from "./picture";

afterEach(cleanup);
const cld = "https://res.cloudinary.com/demo/image/upload/v1/amir_parfume/products/khamrah.jpg";

describe("Picture", () => {
  it("is lazy with explicit size and sizes; only the LCP picture is eager", () => {
    render(<><Picture preset="product-card" src={cld} alt="Khamrah" /><Picture preset="product-stage" src={cld} alt="LCP" priority /></>);
    const card = screen.getByAltText("Khamrah");
    expect(card.getAttribute("loading")).toBe("lazy");
    expect(card.getAttribute("width")).toBe("320");
    expect(card.getAttribute("height")).toBe("400");
    expect(card.getAttribute("sizes")).toContain("vw");
    expect(screen.getByAltText("LCP").getAttribute("loading")).toBe("eager");
    expect(screen.getByAltText("LCP").getAttribute("fetchpriority")).toBe("high");
  });
  it("contains bottles and logos, covers scenes, also for local files", () => {
    render(<><Picture preset="brand-logo" src="/catalog/brands/dior.svg" alt="Dior" /><Picture preset="note-chip" src="/catalog/notes/rose.jpg" alt="Rose" /></>);
    expect(screen.getByAltText("Dior").className).toContain("object-contain");
    expect(screen.getByAltText("Rose").className).toContain("object-cover");
    expect(screen.getByAltText("Dior").getAttribute("srcset")).toBeNull();
  });
  it("drops the blurred preview once loaded", () => {
    render(<Picture preset="product-card" src={cld} alt="Khamrah" />);
    const img = screen.getByAltText("Khamrah");
    expect(img.getAttribute("style")).toContain("e_blur");
    fireEvent.load(img);
    expect(img.getAttribute("style") ?? "").not.toContain("e_blur");
  });
  it("shows the fallback when the file is missing or fails, and recovers with a new one", () => {
    const { rerender } = render(<Picture preset="brand-logo" src={null} alt="Dior" fallback={<b>D</b>} />);
    expect(screen.getByText("D")).toBeTruthy();
    rerender(<Picture preset="brand-logo" src="/gone.png" alt="Dior" fallback={<b>D</b>} />);
    expect(screen.queryByText("D")).toBeNull();
    fireEvent.error(screen.getByAltText("Dior"));
    expect(screen.getByText("D")).toBeTruthy();
    rerender(<Picture preset="brand-logo" src="/catalog/brands/dior.svg" alt="Dior" fallback={<b>D</b>} />);
    expect(screen.getByAltText("Dior").tagName).toBe("IMG");
  });
});
