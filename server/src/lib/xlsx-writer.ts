import { neutralizeFormula } from "./csv.js";
import { colName, esc, packXlsx } from "./xlsx.js";

/**
 * A small SpreadsheetML writer for server-built workbooks (D-066), on top of `packXlsx`: a style
 * registry, shared strings (UTF-8, so Arabic text round-trips), real dates, custom number formats,
 * frozen header rows, autofilters and formula cells.
 *
 * Text values always go through `neutralizeFormula`, and strings are stored as shared strings, never
 * as formulas: the only formulas in a workbook are the `{ formula }` cells the server writes itself.
 */

export type XStyle = {
  bold?: boolean;
  italic?: boolean;
  size?: number;
  /** ARGB, e.g. "FF2E2026". */
  color?: string;
  /** ARGB solid fill. */
  fill?: string;
  /** A built-in format id (3 = « #,##0 », 49 = text « @ ») or a custom format code. */
  numFmt?: number | string;
  /** Raw attributes of <alignment>, e.g. `horizontal="left" vertical="center"`. */
  align?: string;
  /** Thin border on these sides, in `borderColor`. */
  border?: ("top" | "bottom" | "left" | "right")[];
  borderColor?: string;
};

export type XValue = string | number | Date | null | undefined | { formula: string; cached?: number };
export type XCell = { v: XValue; s?: number };
export type XRow = { cells: (XCell | null)[]; height?: number };
export type XSheet = {
  name: string;
  /** Column widths in characters, from column A. */
  widths: number[];
  /** Row N of the sheet is rows[N − 1]; null leaves the row empty. */
  rows: (XRow | null)[];
  /** Rows kept in view at the top (1 = the header). */
  freezeRows?: number;
  /** Autofilter range, e.g. "A1:Z120". */
  autoFilter?: string;
  merges?: string[];
  tabColor?: string;
  showGridLines?: boolean;
  landscape?: boolean;
};

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;

/** Days since 1899-12-30 of the wall-clock time in `timeZone`: what Excel stores for a date. */
export function excelSerial(d: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(d)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)]),
  ) as Record<string, number>;
  const wall = Date.UTC(parts.year ?? 1970, (parts.month ?? 1) - 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0);
  return wall / 86_400_000 + 25_569;
}

export class XlsxWriter {
  private readonly styles: XStyle[] = [{}];
  private readonly styleIds = new Map<string, number>();
  private readonly strings: string[] = [];
  private readonly stringIds = new Map<string, number>();
  private readonly sheets: XSheet[] = [];

  /** Dates are written as the wall-clock time of this zone (Excel dates carry no zone). */
  constructor(private readonly timeZone = "Africa/Algiers") {}

  /** Registers a cell style once and returns its id. */
  style(s: XStyle): number {
    const key = JSON.stringify(s);
    let id = this.styleIds.get(key);
    if (id === undefined) {
      id = this.styles.push(s) - 1;
      this.styleIds.set(key, id);
    }
    return id;
  }

  addSheet(sheet: XSheet): void {
    this.sheets.push(sheet);
  }

  private shared(text: string): number {
    let id = this.stringIds.get(text);
    if (id === undefined) {
      id = this.strings.push(text) - 1;
      this.stringIds.set(text, id);
    }
    return id;
  }

  private cellXml(ref: string, c: XCell): string {
    const s = c.s ? ` s="${c.s}"` : "";
    const v = c.v;
    if (v === null || v === undefined || v === "") return s ? `<c r="${ref}"${s}/>` : "";
    if (typeof v === "string") return `<c r="${ref}"${s} t="s"><v>${this.shared(neutralizeFormula(v))}</v></c>`;
    if (typeof v === "number") return Number.isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>` : `<c r="${ref}"${s}/>`;
    if (v instanceof Date) return `<c r="${ref}"${s}><v>${excelSerial(v, this.timeZone)}</v></c>`;
    const cached = v.cached !== undefined && Number.isFinite(v.cached) ? `<v>${v.cached}</v>` : "";
    return `<c r="${ref}"${s}><f>${esc(v.formula)}</f>${cached}</c>`;
  }

  private sheetXml(sheet: XSheet, index: number): string {
    const lastRow = Math.max(1, sheet.rows.length);
    const width = Math.max(sheet.widths.length, ...sheet.rows.map((r) => r?.cells.length ?? 0), 1);
    const rows = sheet.rows
      .map((row, i) => {
        if (!row) return "";
        const r = i + 1;
        const cells = row.cells.map((c, j) => (c ? this.cellXml(`${colName(j)}${r}`, c) : "")).join("");
        const ht = row.height ? ` ht="${row.height}" customHeight="1"` : "";
        return cells || ht ? `<row r="${r}"${ht}>${cells}</row>` : "";
      })
      .join("");
    const cols = sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
    const freeze = sheet.freezeRows
      ? `<pane ySplit="${sheet.freezeRows}" topLeftCell="A${sheet.freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sheet.freezeRows + 1}" sqref="A${sheet.freezeRows + 1}"/>`
      : `<selection activeCell="A1" sqref="A1"/>`;
    const view = [`workbookViewId="0"`, sheet.showGridLines === false ? `showGridLines="0"` : "", index === 0 ? `tabSelected="1"` : ""].filter(Boolean).join(" ");
    const merges = sheet.merges?.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
    return `${XML}
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}">
<sheetPr>${sheet.tabColor ? `<tabColor rgb="${sheet.tabColor}"/>` : ""}<pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${colName(width - 1)}${lastRow}"/>
<sheetViews><sheetView ${view}>${freeze}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
${cols ? `<cols>${cols}</cols>` : ""}
<sheetData>${rows}</sheetData>
${sheet.autoFilter ? `<autoFilter ref="${sheet.autoFilter}"/>` : ""}
${merges}
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="${sheet.landscape ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  }

  private stylesXml(): string {
    const fonts: string[] = [];
    const fontIds = new Map<string, number>();
    const fills: string[] = [`<fill><patternFill patternType="none"/></fill>`, `<fill><patternFill patternType="gray125"/></fill>`];
    const fillIds = new Map<string, number>();
    const borders: string[] = [`<border><left/><right/><top/><bottom/><diagonal/></border>`];
    const borderIds = new Map<string, number>();
    const numFmts: string[] = [];
    const numFmtIds = new Map<string, number>();
    const intern = (map: Map<string, number>, list: string[], key: string, xml: () => string) => {
      let id = map.get(key);
      if (id === undefined) {
        id = list.push(xml()) - 1;
        map.set(key, id);
      }
      return id;
    };

    const xfs = this.styles.map((s) => {
      const fontKey = JSON.stringify([s.bold, s.italic, s.size, s.color]);
      const fontId = intern(fontIds, fonts, fontKey, () =>
        `<font>${s.bold ? "<b/>" : ""}${s.italic ? "<i/>" : ""}<sz val="${s.size ?? 11}"/>${s.color ? `<color rgb="${s.color}"/>` : ""}<name val="Calibri"/><family val="2"/><scheme val="none"/></font>`,
      );
      const fillId = s.fill
        ? intern(fillIds, fills, s.fill, () => `<fill><patternFill patternType="solid"><fgColor rgb="${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`)
        : 0;
      const sides = s.border ?? [];
      const borderId = sides.length
        ? intern(borderIds, borders, JSON.stringify([sides, s.borderColor]), () => {
            const side = (n: "left" | "right" | "top" | "bottom") =>
              sides.includes(n) ? `<${n} style="thin">${s.borderColor ? `<color rgb="${s.borderColor}"/>` : ""}</${n}>` : `<${n}/>`;
            return `<border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border>`;
          })
        : 0;
      let numFmtId = 0;
      if (typeof s.numFmt === "number") numFmtId = s.numFmt;
      else if (typeof s.numFmt === "string") {
        const code = s.numFmt;
        numFmtId = 164 + intern(numFmtIds, numFmts, code, () => `<numFmt numFmtId="${164 + numFmts.length}" formatCode="${esc(code)}"/>`);
      }
      const a = `numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"`;
      return s.align ? `<xf ${a} applyAlignment="1"><alignment ${s.align}/></xf>` : `<xf ${a}/>`;
    });
    // Font 0 is the workbook default (Calibri 11), whatever style 0 asked for.
    return `${XML}
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join("")}</numFmts>` : ""}
<fonts count="${fonts.length}">${fonts.join("")}</fonts>
<fills count="${fills.length}">${fills.join("")}</fills>
<borders count="${borders.length}">${borders.join("")}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="0"/><tableStyles count="0"/>
</styleSheet>`;
  }

  build(meta: { title: string; created: Date; author?: string }): Buffer {
    // Sheets first: they register the shared strings and styles listed after them.
    const sheetParts = this.sheets.map((s, i) => this.sheetXml(s, i));
    const sst = `${XML}
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" uniqueCount="${this.strings.length}">${this.strings
      .map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`)
      .join("")}</sst>`;
    const stylesheet = this.stylesXml();
    const quoted = (name: string) => `'${name.replace(/'/g, "''")}'`;
    const names = this.sheets.flatMap((s, i) => {
      if (!s.autoFilter) return [];
      const [from, to] = s.autoFilter.split(":");
      const abs = (ref = "") => ref.replace(/^([A-Z]+)(\d+)$/, "$$$1$$$2");
      return [`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(`${quoted(s.name)}!${abs(from)}:${abs(to)}`)}</definedName>`];
    });
    const iso = meta.created.toISOString().replace(/\.\d+Z$/, "Z");
    const author = esc(meta.author ?? "Amir Parfume");

    const parts: Record<string, string> = {
      "[Content_Types].xml": `${XML}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${this.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n")}
<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`,
      "_rels/.rels": `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/>
</Relationships>`,
      "docProps/core.xml": `${XML}
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(meta.title)}</dc:title><dc:creator>${author}</dc:creator><cp:lastModifiedBy>${author}</cp:lastModifiedBy><dc:language>fr-DZ</dc:language>
<dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified>
</cp:coreProperties>`,
      "docProps/app.xml": `${XML}
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Amir Parfume</Application><Company>Amir Parfume</Company></Properties>`,
      "xl/workbook.xml": `${XML}
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}">
<bookViews><workbookView activeTab="0" firstSheet="0"/></bookViews>
<sheets>${this.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>
${names.length ? `<definedNames>${names.join("")}</definedNames>` : ""}
<calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`,
      "xl/_rels/workbook.xml.rels": `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${this.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("\n")}
<Relationship Id="rId${this.sheets.length + 1}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/>
<Relationship Id="rId${this.sheets.length + 2}" Type="${REL}/styles" Target="styles.xml"/>
</Relationships>`,
      "xl/sharedStrings.xml": sst,
      "xl/styles.xml": stylesheet,
    };
    sheetParts.forEach((xml, i) => (parts[`xl/worksheets/sheet${i + 1}.xml`] = xml));
    return packXlsx(parts);
  }
}
