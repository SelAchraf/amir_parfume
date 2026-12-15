/**
 * Draws the order summary as an A4 PDF (D-080). Loaded with import() only when a PDF is made: pdf-lib, fontkit and
 * bidi-js never reach the page bundles.
 *
 * pdf-lib places glyphs; fontkit shapes them (Arabic joining, lam-alef, marks) and returns an Arabic run in visual
 * order. pdf-lib has no bidi, so each line goes through the Unicode bidi algorithm here: it is cut into runs of one
 * level and one font, the runs are reordered (rule L2), and a right-to-left run without Arabic letters (spaces,
 * punctuation) is reversed by hand, since fontkit only reverses Arabic script.
 */
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import bidiFactory from "bidi-js";
import type { OrderPdfData } from "./order-pdf-data";
import type { FontName } from "./font-files";

const bidi = bidiFactory();

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN = /[A-Za-z0-9À-\u024F]/;
/** Direction marks and isolates steer the algorithm, then are dropped: the fonts have no glyph for them. */
const CONTROL = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/;
/**
 * Latin words, numbers, phones and addresses inside Arabic stay one left-to-right run. An amount is laid out as the
 * page lays out its `num` span (a first-strong isolate): the figure runs left to right, « دج » before it on the left.
 */
const LTR_SPAN = /[A-Za-z0-9À-\u024F+(][A-Za-z0-9À-\u024F +\-/.:,_?=&%#@'’()\u00A0\u202F]*[A-Za-z0-9À-\u024F)]|[A-Za-z0-9]/g;


type Face = { latin: Font; arabic: Font };
type Font = { pdf: PDFFont; chars: Set<number> };
type Run = { text: string; font: Font; level: number };

const C = {
  ink: rgb(0x2e / 255, 0x20 / 255, 0x26 / 255),
  muted: rgb(0x6e / 255, 0x5c / 255, 0x62 / 255),
  accent: rgb(0x8c / 255, 0x3a / 255, 0x50 / 255),
  line: rgb(0xe2 / 255, 0xd3 / 255, 0xcc / 255),
  band: rgb(0xf5 / 255, 0xec / 255, 0xe8 / 255),
};

const PAGE: [number, number] = [595.28, 841.89];
const M = 48;
const WIDTH = PAGE[0] - 2 * M;

/** Splits one line into runs in visual (left to right) order, ready for drawText. */
export function visualRuns(input: string, face: Face, rtl: boolean): Run[] {
  const isolate = (s: string) => `\u2066${s}\u2069`;
  const text = (rtl ? input.replace(LTR_SPAN, (s) => (ARABIC.test(s) ? s : isolate(s))) : input).replace(/[\uD800-\uDFFF]/g, "");
  const { levels } = bidi.getEmbeddingLevels(text, rtl ? "rtl" : "ltr");
  const chars = [...text];
  // Script of each character; neutrals (spaces, punctuation) take their neighbour's, so an Arabic phrase stays one run.
  const script = chars.map((ch) => (ARABIC.test(ch) ? "ar" : LATIN.test(ch) ? "la" : null));
  const resolved = script.map((s, i) => {
    if (s) return s;
    for (let j = i - 1; j >= 0; j--) if (script[j]) return script[j];
    for (let j = i + 1; j < script.length; j++) if (script[j]) return script[j];
    return rtl ? "ar" : "la";
  });
  const runs: Run[] = [];
  chars.forEach((raw, i) => {
    if (CONTROL.test(raw)) return;
    const cp = raw.codePointAt(0) ?? 32;
    const preferred = resolved[i] === "ar" ? face.arabic : face.latin;
    const other = preferred === face.arabic ? face.latin : face.arabic;
    const font = preferred.chars.has(cp) ? preferred : other.chars.has(cp) ? other : preferred;
    const ch = font.chars.has(cp) ? raw : " ";
    const last = runs.at(-1);
    if (last && last.font === font && last.level === levels[i]) last.text += ch;
    else runs.push({ text: ch, font, level: levels[i] ?? 0 });
  });
  if (!runs.length) return runs;
  // Rule L2: from the highest level down to the lowest odd one, reverse every stretch at that level or above.
  const max = Math.max(...runs.map((r) => r.level));
  const minOdd = Math.min(...runs.map((r) => (r.level % 2 ? r.level : r.level + 1)));
  for (let lvl = max; lvl >= minOdd; lvl--) {
    const at = (k: number) => runs[k]?.level ?? -1;
    for (let i = 0; i < runs.length; i++) {
      if (at(i) < lvl) continue;
      let j = i;
      while (j + 1 < runs.length && at(j + 1) >= lvl) j++;
      runs.splice(i, j - i + 1, ...runs.slice(i, j + 1).reverse());
      i = j;
    }
  }
  return runs.map((r) =>
    r.level % 2 && !ARABIC.test(r.text) ? { ...r, text: [...r.text].reverse().map((c) => bidi.getMirroredCharacter(c) ?? c).join("") } : r,
  );
}

const runsWidth = (runs: Run[], size: number) => runs.reduce((w, r) => w + r.font.pdf.widthOfTextAtSize(r.text, size), 0);

type TextStyle = { size: number; bold?: boolean; display?: boolean; color?: RGB };

class Writer {
  private doc: PDFDocument;
  private faces: { regular: Face; bold: Face; display: Face };
  readonly rtl: boolean;
  page!: PDFPage;
  y = M;

  constructor(doc: PDFDocument, faces: Writer["faces"], rtl: boolean) {
    this.doc = doc;
    this.faces = faces;
    this.rtl = rtl;
    this.addPage();
  }

  addPage() {
    this.page = this.doc.addPage(PAGE);
    this.y = M;
  }

  /** Starts a new page when the next `h` points would not fit. */
  ensure(h: number) {
    if (this.y + h > PAGE[1] - M) this.addPage();
  }

  private face(s: TextStyle) {
    return s.display ? this.faces.display : s.bold ? this.faces.bold : this.faces.regular;
  }

  width(text: string, s: TextStyle) {
    return runsWidth(visualRuns(text, this.face(s), this.rtl), s.size);
  }

  /** Left x of a box that sits `offset` points from the start edge (right edge in Arabic). */
  boxX(offset: number, width: number) {
    return this.rtl ? PAGE[0] - M - offset - width : M + offset;
  }

  /** One line at the cursor's top `top`, aligned to the start or the end of the box. */
  line(text: string, s: TextStyle, box: { offset: number; width: number; align?: "start" | "end" } = { offset: 0, width: WIDTH }, top = this.y) {
    const runs = visualRuns(text, this.face(s), this.rtl);
    const w = runsWidth(runs, s.size);
    const left = this.boxX(box.offset, box.width);
    const toRight = (box.align ?? "start") === "start" ? this.rtl : !this.rtl;
    let x = toRight ? left + box.width - w : left;
    const baseline = PAGE[1] - top - s.size * 0.92;
    for (const r of runs) {
      this.page.drawText(r.text, { x, y: baseline, size: s.size, font: r.font.pdf, color: s.color ?? C.ink });
      x += r.font.pdf.widthOfTextAtSize(r.text, s.size);
    }
  }

  /** Greedy word wrap on the logical text; a word longer than the box is cut. */
  wrap(text: string, s: TextStyle, width: number): string[] {
    const lines: string[] = [];
    let cur = "";
    for (const word of text.split(/ +/)) {
      const next = cur ? `${cur} ${word}` : word;
      if (this.width(next, s) <= width) {
        cur = next;
        continue;
      }
      if (cur) lines.push(cur);
      cur = word;
      while (this.width(cur, s) > width && cur.length > 1) {
        let cut = cur.length - 1;
        while (cut > 1 && this.width(cur.slice(0, cut), s) > width) cut--;
        lines.push(cur.slice(0, cut));
        cur = cur.slice(cut);
      }
    }
    if (cur || !lines.length) lines.push(cur);
    return lines;
  }

  /** Wrapped paragraph; returns its height. Moves the cursor unless `at` is given. */
  para(text: string, s: TextStyle, box: { offset: number; width: number; align?: "start" | "end" }, at?: number) {
    const lh = s.size * 1.4;
    const lines = this.wrap(text, s, box.width);
    let top = at ?? this.y;
    for (const l of lines) {
      if (at === undefined) {
        this.ensure(lh);
        top = this.y;
      }
      this.line(l, s, box, top);
      if (at === undefined) this.y += lh;
      else top += lh;
    }
    return lines.length * lh;
  }

  rule(offset = 0, width = WIDTH, color = C.line, thickness = 0.75) {
    const x = this.boxX(offset, width);
    const y = PAGE[1] - this.y;
    this.page.drawLine({ start: { x, y }, end: { x: x + width, y }, thickness, color });
  }

  band(height: number) {
    this.page.drawRectangle({ x: M, y: PAGE[1] - this.y - height, width: WIDTH, height, color: C.band });
  }
}

export async function renderOrderPdf(data: OrderPdfData, fonts: Record<FontName, ArrayBuffer | Uint8Array>): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const embed = async (k: FontName): Promise<Font> => {
    const pdf = await doc.embedFont(fonts[k], { subset: true });
    return { pdf, chars: new Set(pdf.getCharacterSet()) };
  };
  const [latin, latinBold, display, arabic, arabicBold] = await Promise.all([embed("latin"), embed("latinBold"), embed("display"), embed("arabic"), embed("arabicBold")]);
  doc.setTitle(`${data.title} ${data.number[1]}`, { showInWindowTitleBar: true });
  doc.setAuthor(data.shop.name);
  doc.setSubject(data.title);
  doc.setLanguage(data.locale === "ar" ? "ar-DZ" : "fr-DZ");
  doc.setCreator(data.shop.name);
  doc.setProducer(data.shop.name);

  const w = new Writer(doc, { regular: { latin, arabic }, bold: { latin: latinBold, arabic: arabicBold }, display: { latin: display, arabic: arabicBold } }, data.rtl);
  const small: TextStyle = { size: 8.5, color: C.muted };
  const body: TextStyle = { size: 10 };
  const strong: TextStyle = { size: 10, bold: true };

  // Header: the shop on the start side, the document on the end side.
  const half = WIDTH / 2 - 8;
  const top = w.y;
  w.line(data.shop.name, { size: 22, display: true }, { offset: 0, width: half });
  let hStart = 30;
  for (const l of data.shop.lines) hStart += w.para(l, small, { offset: 0, width: half }, top + hStart);
  w.line(data.title, { size: 15, bold: true }, { offset: half + 16, width: half, align: "end" }, top + 4);
  w.line(data.number[1], { size: 13, bold: true, color: C.accent }, { offset: half + 16, width: half, align: "end" }, top + 26);
  w.line(`${data.date[0]}${data.rtl ? ": " : "\u00a0: "}${data.date[1]}`, small, { offset: half + 16, width: half, align: "end" }, top + 46);
  w.y = top + Math.max(hStart, 62) + 14;
  w.rule(0, WIDTH, C.ink, 1);
  w.y += 18;

  // Customer and delivery side by side (delivery alone, full width, without the customer block).
  const blocks = [data.customer, data.delivery].filter((b): b is NonNullable<typeof b> => Boolean(b));
  const colW = blocks.length > 1 ? half : WIDTH;
  const blockTop = w.y;
  let blockH = 0;
  blocks.forEach((b, i) => {
    const offset = i * (half + 16);
    let y = blockTop;
    w.line(b.title, { size: 11, bold: true }, { offset, width: colW }, y);
    y += 20;
    for (const [label, value] of b.rows) {
      w.line(label, small, { offset, width: colW }, y);
      y += 12;
      y += w.para(value, body, { offset, width: colW }, y) + 6;
    }
    blockH = Math.max(blockH, y - blockTop);
  });
  w.y = blockTop + blockH + 8;

  // Items: product, size, qty, unit price, line total; figures at the end of their column.
  const widths = [WIDTH - 80 - 36 - 78 - 78 - 24, 80, 36, 78, 78] as const;
  const col = (i: number) => ({
    offset: widths.slice(0, i).reduce((s, x) => s + x + 6, 0),
    width: widths[i] ?? 0,
    align: i < 2 ? ("start" as const) : ("end" as const),
  });
  const head = () => {
    w.ensure(40);
    data.items.head.forEach((h, i) => w.line(h, { size: 8.5, bold: true, color: C.muted }, col(i)));
    w.y += 16;
    w.rule();
    w.y += 8;
  };
  w.ensure(60);
  head();
  for (const row of data.items.rows) {
    const [name, variant, qty, unit, total] = row;
    const nameLines = w.wrap(name, strong, col(0).width);
    const variantLines = w.wrap(variant, body, col(1).width);
    const h = Math.max(nameLines.length, variantLines.length) * 14 + 10;
    if (w.y + h > PAGE[1] - M) {
      w.addPage();
      head();
    }
    const y = w.y;
    nameLines.forEach((l, k) => w.line(l, strong, col(0), y + k * 14));
    variantLines.forEach((l, k) => w.line(l, body, col(1), y + k * 14));
    w.line(qty, body, col(2), y);
    w.line(unit, body, col(3), y);
    w.line(total, strong, col(4), y);
    w.y += h - 4;
    w.rule();
    w.y += 8;
  }

  // Totals on the end side.
  const totW = 230;
  const totOff = WIDTH - totW;
  w.ensure(110);
  w.y += 4;
  for (const [label, value] of data.totals.rows) {
    w.line(label, body, { offset: totOff, width: totW });
    w.line(value, body, { offset: totOff, width: totW, align: "end" });
    w.y += 16;
  }
  w.y += 2;
  w.rule(totOff, totW, C.ink, 1);
  w.y += 8;
  w.line(data.totals.total[0], { size: 12, bold: true }, { offset: totOff, width: totW });
  w.line(data.totals.total[1], { size: 13, bold: true, color: C.accent }, { offset: totOff, width: totW, align: "end" });
  w.y += 20;
  w.para(data.totals.payment, small, { offset: totOff, width: totW, align: "end" });
  w.y += 18;

  // Status and tracking on a tinted band.
  const pad = 14;
  const inner = WIDTH - 2 * pad;
  const labelW = 110;
  const statusH = 20 + data.status.rows.reduce((h, [, v]) => h + Math.max(1, w.wrap(v, body, inner - labelW).length) * 14 + 6, 0) + pad;
  w.ensure(statusH + 10);
  w.band(statusH);
  let sy = w.y + pad;
  w.line(data.status.title, { size: 11, bold: true }, { offset: pad, width: inner }, sy);
  sy += 20;
  for (const [label, value] of data.status.rows) {
    w.line(label, { ...small, bold: true }, { offset: pad, width: labelW }, sy + 1);
    sy += w.para(value, body, { offset: pad + labelW, width: inner - labelW }, sy) + 6;
  }
  w.y += statusH + 20;

  // Contact, then the note that this is not an invoice (D-042).
  w.ensure(30 + data.contact.rows.length * 16);
  w.line(data.contact.title, { size: 11, bold: true });
  w.y += 20;
  for (const [label, value] of data.contact.rows) {
    w.line(label, small, { offset: 0, width: labelW }, w.y + 1);
    w.para(value, body, { offset: labelW, width: WIDTH - labelW });
    w.y += 2;
  }
  w.y += 10;
  w.rule();
  w.y += 8;
  w.para(data.footnote, small, { offset: 0, width: WIDTH });

  fixLigatureText(arabic, arabicBold);
  return doc.save();
}

/**
 * The text layer of an Arabic ligature (lam-alef). fontkit returns Arabic glyphs in visual order and pdf-lib maps a
 * ligature glyph to its code points in logical order (« لا »). A reader that copies or reads the line aloud reverses
 * the visual run, so « الولاية » came out « الوالية ». Each multi-letter Arabic glyph's code points are reversed
 * once, after drawing and before saving: drawing is unchanged (a11y audit A8).
 */
function fixLigatureText(...fonts: Font[]) {
  for (const f of fonts) {
    const glyphs = (f.pdf as unknown as { embedder?: { glyphs?: ({ codePoints?: number[] } | undefined)[] } }).embedder?.glyphs ?? [];
    for (const g of glyphs) {
      const cp = g?.codePoints;
      if (g && cp && cp.length > 1 && cp.every((c) => ARABIC.test(String.fromCodePoint(c)))) g.codePoints = [...cp].reverse();
    }
  }
}
