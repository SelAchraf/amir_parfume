import { describe, expect, it } from "vitest";
import { plainText, splitCms } from "./cms-sections";

describe("splitCms", () => {
  it("takes the first paragraph as the intro and cuts at each h2", () => {
    expect(splitCms("<p>Intro</p><p>Suite</p><h2>Délais &amp; frais</h2><p>A</p><h2>Retours</h2><p>B</p>")).toEqual({
      intro: "Intro",
      lead: "<p>Suite</p>",
      sections: [
        { id: "delais-frais", title: "Délais & frais", html: "<p>A</p>" },
        { id: "retours", title: "Retours", html: "<p>B</p>" },
      ],
    });
  });

  it("has no intro when the page starts with a heading, and numbers Arabic and repeated titles", () => {
    const r = splitCms("<h2>الدفع</h2><p>نقداً</p><h2>FAQ</h2><h2>FAQ</h2>");
    expect(r.intro).toBeNull();
    expect(r.sections.map((s) => s.id)).toEqual(["section-1", "faq", "faq-3"]);
  });

  it("reads text without tags or entities, decoding each entity once", () => {
    expect(plainText("<p>Un <strong>décant</strong>, &amp;lt; 5 ml</p><p>Oui</p>")).toBe("Un décant, &lt; 5 ml Oui");
  });
});
