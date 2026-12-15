import axe from "axe-core";

/** WCAG 2.2 A + AA rules, the same set as the audit walks (D-101). */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Runs axe on a rendered tree and returns one line per failing rule (empty when clean), for
 * `expect(await axeViolations()).toEqual([])`. jsdom has no layout, so colour contrast and target size are left to
 * the `a11y:walk` script on a running stack.
 */
export async function axeViolations(root: Element = document.body): Promise<string[]> {
  // jsdom lays nothing out and draws nothing. Every box is 0 × 0, so axe would take all text for hidden; and
  // label-in-name (A1, A3) first asks a canvas whether the text is an icon font, which jsdom can't answer,
  // so the rule ends "incomplete". While axe runs: a nominal box, and a canvas on which every glyph has ink.
  const proto = Element.prototype;
  const { getBoundingClientRect, getClientRects } = proto;
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return {
      canvas: this,
      font: "",
      textAlign: "left",
      textBaseline: "top",
      measureText: (text: string) => ({ width: text.length * 16 }),
      fillText: () => {},
      clearRect: () => {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.ceil(w) * Math.ceil(h) * 4).fill(255) }),
    } as unknown as CanvasRenderingContext2D;
  } as typeof getContext;
  const box = () => new DOMRect(0, 0, 100, 20);
  proto.getBoundingClientRect = box;
  proto.getClientRects = function () {
    return Object.assign([box()], { item: (i: number) => (i === 0 ? box() : null) }) as unknown as DOMRectList;
  };
  try {
    const result = await axe.run(root, { runOnly: { type: "tag", values: TAGS }, rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } }, resultTypes: ["violations"] });
    return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  } finally {
    proto.getBoundingClientRect = getBoundingClientRect;
    proto.getClientRects = getClientRects;
    HTMLCanvasElement.prototype.getContext = getContext;
  }
}
