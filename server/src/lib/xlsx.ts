import { strFromU8, strToU8, unzipSync, zipSync, type UnzipFileInfo } from "fflate";

/**
 * Minimal SpreadsheetML (.xlsx) helpers on top of fflate (zip only, no other dependency).
 * The writer packs XML parts the caller builds; the reader returns cell values (never formulas)
 * of one sheet as rows of strings, the same shape `parseCsv` returns. No XML parser is used:
 * the reader only scans the few elements it needs and decodes the predefined entities, so there
 * is no DTD, external entity or entity expansion to worry about.
 */

/** "PK\x03\x04": every .xlsx is a zip file. */
export const isZip = (buf: Uint8Array) => buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;

/** Escapes text for XML content or an attribute and drops characters XML 1.0 cannot hold. */
export function esc(s: string): string {
  return s
    // eslint-disable-next-line no-control-regex -- removing control characters is the point: XML 1.0 cannot hold them.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function colName(index: number): string {
  let s = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** "A" → 0, "AA" → 26. */
export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Packs XML parts into a zip; `[Content_Types].xml` should come first. */
export function packXlsx(parts: Record<string, string>): Buffer {
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)])), { level: 6 }));
}

export class XlsxError extends Error {}

/** Per-part and total limits on the declared uncompressed size: a 1 MB upload must not inflate into gigabytes. */
const MAX_PART = 24 * 1024 * 1024;
const MAX_TOTAL = 48 * 1024 * 1024;

function unzipParts(buf: Uint8Array, wanted: (name: string) => boolean): Record<string, string> {
  let total = 0;
  const filter = (f: UnzipFileInfo) => {
    if (!wanted(f.name)) return false;
    total += f.originalSize;
    if (f.originalSize > MAX_PART || total > MAX_TOTAL) throw new XlsxError("too large");
    return true;
  };
  try {
    const files = unzipSync(buf, { filter });
    return Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]));
  } catch {
    throw new XlsxError("unreadable");
  }
}

function decode(s: string): string {
  return s
    .replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e: string) => {
      const k = e.toLowerCase();
      if (k === "lt") return "<";
      if (k === "gt") return ">";
      if (k === "quot") return '"';
      if (k === "apos") return "'";
      if (k === "amp") return "&";
      const code = k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/_x([0-9A-F]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function attrs(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out.set(m[1] ?? "", decode(m[2] ?? m[3] ?? ""));
  return out;
}

/** Text of every <t> in a fragment, phonetic runs (<rPh>) excluded. */
function textOf(fragment: string): string {
  let s = "";
  for (const m of fragment.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/t>)/g)) s += decode(m[1] ?? "");
  return s;
}

/** Excel may write a 13-digit number as 6.291108730515E+12: give back the digits. */
function numberText(v: string): string {
  if (/^-?\d+(\.\d+)?e[+-]?\d+$/i.test(v)) {
    const n = Number(v);
    if (Number.isSafeInteger(n)) return String(n);
  }
  return v;
}

function resolveTarget(target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = `xl/${target}`.split("/");
  const out: string[] = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p && p !== ".") out.push(p);
  }
  return out.join("/");
}

export type ReadOptions = {
  /** Sheet to read by name (case- and accent-insensitive); else the first visible sheet. */
  sheet?: string;
  /** Rows kept at their position (row N at index N − 1). A non-empty row further down is kept once, at index `maxRows`, so the caller can report the limit. */
  maxRows?: number;
  maxCols?: number;
};

const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/**
 * Cell values of one sheet as rows of strings. Row N of the sheet is at index N − 1 so line numbers
 * in error messages match Excel's; rows with no value come back empty. Styled but empty cells are
 * ignored. Formula cells give their last computed value.
 */
export function readXlsxRows(buf: Uint8Array, opts: ReadOptions = {}): string[][] {
  const { sheet: wantedName, maxRows = 1001, maxCols = 64 } = opts;
  if (!isZip(buf)) throw new XlsxError("not a zip");
  const meta = unzipParts(buf, (n) => n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels");
  const workbook = meta["xl/workbook.xml"];
  const rels = meta["xl/_rels/workbook.xml.rels"];
  if (!workbook || !rels) throw new XlsxError("no workbook");

  const targets = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const a = attrs(m[0]);
    const id = a.get("Id");
    const target = a.get("Target");
    if (id && target) targets.set(id, resolveTarget(target));
  }
  const sheets = [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((m) => {
    const a = attrs(m[0]);
    const rid = [...a.entries()].find(([k]) => /(^|:)id$/.test(k) && k !== "sheetId")?.[1] ?? "";
    return { name: a.get("name") ?? "", hidden: (a.get("state") ?? "visible") !== "visible", path: targets.get(rid) };
  });
  const chosen = (wantedName && sheets.find((s) => norm(s.name) === norm(wantedName))) || sheets.find((s) => !s.hidden);
  if (!chosen?.path) throw new XlsxError("no sheet");
  const path = chosen.path;

  const data = unzipParts(buf, (n) => n === path || n === "xl/sharedStrings.xml");
  const xml = data[path];
  if (xml === undefined) throw new XlsxError("no sheet");
  const shared = [...(data["xl/sharedStrings.xml"] ?? "").matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textOf(m[1] ?? ""));

  const rows: string[][] = [];
  let overflow: string[] | null = null;
  let nextRow = 1;
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attrs(rm[1] ?? "").get("r")) || nextRow;
    nextRow = r + 1;
    if (!rm[2]) continue;
    const cells: string[] = [];
    let nextCol = 0;
    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = attrs(cm[1] ?? "");
      const letters = /^([A-Z]+)\d*$/i.exec(a.get("r") ?? "")?.[1];
      const col = letters ? colIndex(letters) : nextCol;
      nextCol = col + 1;
      const inner = cm[2] ?? "";
      if (col >= maxCols || !inner) continue;
      const type = a.get("t") ?? "n";
      const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value: string;
      if (type === "inlineStr") value = textOf(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inner)?.[1] ?? "");
      else if (v === undefined || type === "e") value = "";
      else if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "b") value = v.trim() === "1" ? "TRUE" : "FALSE";
      else if (type === "str") value = decode(v);
      else value = numberText(decode(v).trim());
      if (value !== "") cells[col] = value;
    }
    if (!cells.length) continue;
    const row = Array.from(cells, (c) => c ?? "");
    if (r <= maxRows) rows[r - 1] = row;
    else overflow ??= row;
  }
  const out = Array.from(rows, (r) => r ?? []);
  if (overflow) {
    while (out.length < maxRows) out.push([]);
    out.push(overflow);
  }
  return out;
}
