import { prisma } from "../../lib/prisma.js";
import { colName, esc, packXlsx } from "../../lib/xlsx.js";
import {
  CONCENTRATION_LABELS, EXAMPLE_ROWS, GENDER_VALUES, STATUS_VALUES, TEMPLATE_HEADER, TEMPLATE_REQUIRED, UNIT_VALUES, type TemplateColumn,
} from "./import.service.js";

/**
 * The « Importer des produits » model (D-062): a styled workbook built from live data, so its
 * drop-down lists match the catalogue at download time.
 *   1. « Mode d'emploi »: title, generation date, numbered steps (opens first, no gridlines).
 *   2. « Produits »: the TEMPLATE_HEADER columns, two example rows, input area to row 1001 with
 *      list and number validation, notes on every header, frozen header + first two columns.
 *   3. « Listes » (veryHidden): one column per list, exposed as named ranges `liste_<colonne>`.
 * Colours are the admin palette (docs/DESIGN.md §9). Calibri everywhere: Bodoni and Manrope are not
 * embedded in an xlsx file.
 */

export const TEMPLATE_FILENAME = "modele-import-produits.xlsx";
export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Last input row: header + 1 000 rows, the import limit. */
const LAST_ROW = 1001;

const C = {
  accent: "FF8C3A50",
  accentFond: "FFF5E7EA",
  nacre: "FFFFFBF8",
  poudre: "FFEFE3DD",
  trait: "FFE8DCD6",
  encre: "FF2E2026",
  encre2: "FF6E5C62",
} as const;

// ---------------------------------------------------------------------------------------------
// Styles: a small registry, so each cell style is declared once by meaning.

const FONTS = {
  body: `<sz val="11"/><color rgb="${C.encre}"/>`,
  header: `<b/><sz val="11"/><color rgb="${C.nacre}"/>`,
  example: `<i/><sz val="11"/><color rgb="${C.encre2}"/>`,
  title: `<b/><sz val="18"/><color rgb="${C.accent}"/>`,
  muted: `<sz val="11"/><color rgb="${C.encre2}"/>`,
  strong: `<b/><sz val="11"/><color rgb="${C.encre}"/>`,
  step: `<b/><sz val="11"/><color rgb="${C.accent}"/>`,
} as const;
const FILLS = { none: "", accent: C.accent, list: C.accentFond, input: C.nacre, example: C.poudre } as const;
const BORDERS = { none: "", hair: C.trait } as const;

type Style = {
  font?: keyof typeof FONTS;
  fill?: keyof typeof FILLS;
  border?: keyof typeof BORDERS;
  /** Built-in number formats: 3 = « #,##0 » (thousands separator of the reader's locale), 49 = text « @ ». */
  numFmt?: 0 | 3 | 49;
  align?: string;
};
const styles: Style[] = [{}];
const styleIds = new Map<string, number>();
function style(s: Style): number {
  const key = JSON.stringify(s);
  let id = styleIds.get(key);
  if (id === undefined) {
    id = styles.push(s) - 1;
    styleIds.set(key, id);
  }
  return id;
}

const fontKeys = Object.keys(FONTS) as (keyof typeof FONTS)[];
const fillKeys = Object.keys(FILLS) as (keyof typeof FILLS)[];
const borderKeys = Object.keys(BORDERS) as (keyof typeof BORDERS)[];

function stylesXml(): string {
  const fonts = fontKeys.map((k) => `<font>${FONTS[k]}<name val="Calibri"/><family val="2"/><scheme val="none"/></font>`);
  // Fill 1 must be gray125 (Excel reserves fills 0 and 1).
  const fills = [
    `<fill><patternFill patternType="none"/></fill>`,
    `<fill><patternFill patternType="gray125"/></fill>`,
    ...fillKeys.slice(1).map((k) => `<fill><patternFill patternType="solid"><fgColor rgb="${FILLS[k]}"/><bgColor indexed="64"/></patternFill></fill>`),
  ];
  const side = (name: string, color: string) => (color ? `<${name} style="thin"><color rgb="${color}"/></${name}>` : `<${name}/>`);
  const borders = borderKeys.map((k) => `<border>${["left", "right", "top", "bottom"].map((n) => side(n, BORDERS[k])).join("")}<diagonal/></border>`);
  const xfs = styles.map((s) => {
    const fill = s.fill && s.fill !== "none" ? fillKeys.indexOf(s.fill) + 1 : 0;
    const a = [
      `numFmtId="${s.numFmt ?? 0}"`, `fontId="${fontKeys.indexOf(s.font ?? "body")}"`, `fillId="${fill}"`, `borderId="${borderKeys.indexOf(s.border ?? "none")}"`, `xfId="0"`,
      `applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"`, s.align ? `applyAlignment="1"` : "",
    ].filter(Boolean).join(" ");
    return s.align ? `<xf ${a}><alignment ${s.align}/></xf>` : `<xf ${a}/>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${fonts.length}">${fonts.join("")}</fonts>
<fills count="${fills.length}">${fills.join("")}</fills>
<borders count="${borders.length}">${borders.join("")}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="0"/><tableStyles count="0"/>
</styleSheet>`;
}

// ---------------------------------------------------------------------------------------------
// Cells

const cell = {
  text: (ref: string, s: number, text: string) =>
    text === "" ? `<c r="${ref}" s="${s}"/>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`,
  num: (ref: string, s: number, n: number) => `<c r="${ref}" s="${s}"><v>${n}</v></c>`,
  blank: (ref: string, s: number) => `<c r="${ref}" s="${s}"/>`,
};
const value = (ref: string, s: number, v: string | number) => (typeof v === "number" ? cell.num(ref, s, v) : cell.text(ref, s, v));

// ---------------------------------------------------------------------------------------------
// Columns of « Produits »

type Kind = "list" | "text" | "int" | "decimal" | "code" | "wrap" | "rtl" | "rtlWrap";
type ColumnSpec = {
  kind: Kind;
  width: number;
  /** Header note: what goes there, then one example. */
  note: string;
  /** Input message shown when a cell is selected (title ≤ 32 characters). */
  prompt?: [string, string];
  /** Named range on « Listes » for drop-down columns. */
  list?: string[];
  /** Smallest whole number accepted. */
  min?: number;
};

function columnSpecs(lists: { brands: string[]; categories: string[]; inspiredCategories: string[] }): Record<TemplateColumn, ColumnSpec> {
  const inspired = lists.inspiredCategories.length ? lists.inspiredCategories.join(", ") : "aucune pour l’instant";
  return {
    marque: { kind: "list", width: 20, list: lists.brands, note: "Marque du produit, à choisir dans la liste. Elle doit déjà exister dans Catalogue › Marques.\nExemple : Lattafa", prompt: ["Marque", "Choisissez une marque de la liste."] },
    nom: { kind: "text", width: 30, note: "Nom du produit en français, sans la marque ni la contenance.\nExemple : Khamrah", prompt: ["Nom", "Nom en français, sans la marque ni la contenance."] },
    nom_ar: { kind: "rtl", width: 22, note: "Nom du produit en arabe (facultatif).\nExemple : خمرة" },
    categorie: { kind: "list", width: 18, list: lists.categories, note: "Catégorie, à choisir dans la liste. Elle doit déjà exister dans Catalogue › Catégories.\nExemple : orientaux", prompt: ["Catégorie", "Choisissez une catégorie de la liste."] },
    genre: { kind: "list", width: 11, list: GENDER_VALUES, note: "homme, femme ou mixte.\nExemple : mixte", prompt: ["Genre", "homme, femme ou mixte."] },
    concentration: { kind: "list", width: 20, list: CONCENTRATION_LABELS, note: "À choisir dans la liste. Laissez vide pour le bakhoor et les produits sans concentration.\nExemple : Eau de parfum", prompt: ["Concentration", "Choisissez dans la liste, ou laissez vide (bakhoor)."] },
    contenance: { kind: "decimal", width: 14, note: "Taille de ce flacon : un nombre seul, l’unité va dans « unite ».\nExemple : 100", prompt: ["Contenance", "Un nombre seul, par exemple 100."] },
    unite: { kind: "list", width: 9, list: UNIT_VALUES, note: "ml, ou g pour le bakhoor. Vide = ml.\nExemple : ml", prompt: ["Unité", "ml ou g. Vide = ml."] },
    prix: { kind: "int", width: 12, min: 1, note: "Prix de vente en DA, nombre entier sans décimales.\nExemple : 6900", prompt: ["Prix", "Prix en DA, sans décimales."] },
    prix_barre: { kind: "int", width: 12, min: 0, note: "Ancien prix en DA, affiché barré sur le site (facultatif). Plus élevé que le prix.\nExemple : 7900", prompt: ["Prix barré", "En DA, sans décimales. Facultatif."] },
    stock: { kind: "int", width: 9, min: 0, note: "Quantité en boutique, enregistrée comme réception. Vide = 0.\nExemple : 5", prompt: ["Stock", "Nombre entier. Vide = 0."] },
    seuil: { kind: "int", width: 9, min: 0, note: "Alerte de stock bas à partir de ce nombre. Vide = 2.\nExemple : 2", prompt: ["Seuil", "Nombre entier. Vide = 2."] },
    codes_barres: { kind: "code", width: 18, note: "Code-barres de ce flacon, tel qu’imprimé. Plusieurs : séparés par un espace.\nExemple : 6291108730515", prompt: ["Codes-barres", "Plusieurs codes : séparés par un espace."] },
    inspire_de: { kind: "text", width: 24, note: `Parfum dont il s’inspire, seulement dans ces catégories : ${inspired}. Sinon, laissez vide.\nExemple : Aventus — Creed` },
    description: { kind: "wrap", width: 42, note: "Texte de la fiche produit, en français (facultatif).\nExemple : Cannelle, datte et praline." },
    description_ar: { kind: "rtlWrap", width: 42, note: "Texte de la fiche produit, en arabe (facultatif).\nExemple : قرفة وتمر وبرالين." },
    statut: { kind: "list", width: 12, list: STATUS_VALUES, note: "brouillon (caché du site) ou en ligne. Vide = brouillon.\nExemple : brouillon", prompt: ["Statut", "brouillon ou en ligne. Vide = brouillon."] },
  };
}

/** Every input cell gets a one-character indent so values never touch the hairlines. */
const ALIGN: Record<Kind, string> = {
  list: `horizontal="left" vertical="center" indent="1"`,
  text: `horizontal="left" vertical="center" indent="1"`,
  int: `horizontal="right" vertical="center" indent="1"`,
  decimal: `horizontal="right" vertical="center" indent="1"`,
  code: `horizontal="left" vertical="center" indent="1"`,
  wrap: `horizontal="left" vertical="center" wrapText="1" indent="1"`,
  rtl: `horizontal="right" vertical="center" readingOrder="2" indent="1"`,
  rtlWrap: `horizontal="right" vertical="center" wrapText="1" readingOrder="2" indent="1"`,
};
const NUMFMT: Record<Kind, 0 | 3 | 49> = { list: 0, text: 0, int: 3, decimal: 0, code: 49, wrap: 0, rtl: 0, rtlWrap: 0 };

const inputStyle = (kind: Kind) => style({ font: "body", fill: kind === "list" ? "list" : "input", border: "hair", numFmt: NUMFMT[kind], align: ALIGN[kind] });
const exampleStyle = (kind: Kind) => style({ font: "example", fill: "example", border: "hair", numFmt: NUMFMT[kind], align: ALIGN[kind] });
const HEADER_STYLE = style({ font: "header", fill: "accent", border: "hair", align: `horizontal="left" vertical="center" indent="1"` });

const headerLabel = (c: TemplateColumn) => (TEMPLATE_REQUIRED.includes(c) ? `${c} *` : c);

function produitsXml(specs: Record<TemplateColumn, ColumnSpec>): string {
  const cols = TEMPLATE_HEADER.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${specs[c].width}" customWidth="1"/>`).join("");
  const lastCol = colName(TEMPLATE_HEADER.length - 1);
  const rows: string[] = [];
  rows.push(`<row r="1" ht="28" customHeight="1">${TEMPLATE_HEADER.map((c, i) => cell.text(`${colName(i)}1`, HEADER_STYLE, headerLabel(c))).join("")}</row>`);
  EXAMPLE_ROWS.forEach((ex, k) => {
    const r = k + 2;
    rows.push(`<row r="${r}">${TEMPLATE_HEADER.map((c, i) => value(`${colName(i)}${r}`, exampleStyle(specs[c].kind), ex[c])).join("")}</row>`);
  });
  const blanks = TEMPLATE_HEADER.map((c) => inputStyle(specs[c].kind));
  for (let r = EXAMPLE_ROWS.length + 2; r <= LAST_ROW; r++) rows.push(`<row r="${r}">${blanks.map((s, i) => cell.blank(`${colName(i)}${r}`, s)).join("")}</row>`);

  const validations: string[] = [];
  TEMPLATE_HEADER.forEach((c, i) => {
    const spec = specs[c];
    const sqref = `${colName(i)}2:${colName(i)}${LAST_ROW}`;
    const prompt = spec.prompt ? ` showInputMessage="1" promptTitle="${esc(spec.prompt[0])}" prompt="${esc(spec.prompt[1])}"` : "";
    if (spec.list) {
      validations.push(
        `<dataValidation type="list" errorStyle="stop" allowBlank="1" showErrorMessage="1"${prompt} errorTitle="Valeur hors liste" error="${esc("Choisissez une valeur de la liste. Une marque ou une catégorie manque ? Créez-la d’abord dans l’administration, puis téléchargez un nouveau modèle.")}" sqref="${sqref}"><formula1>liste_${c}</formula1></dataValidation>`,
      );
    } else if (spec.kind === "int") {
      validations.push(
        `<dataValidation type="whole" errorStyle="stop" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1"${prompt} errorTitle="Nombre entier attendu" error="${esc(`Saisissez un nombre entier${spec.min ? " supérieur à 0" : " positif ou 0"}, sans décimales ni texte.`)}" sqref="${sqref}"><formula1>${spec.min ?? 0}</formula1></dataValidation>`,
      );
    } else if (spec.kind === "decimal") {
      validations.push(
        `<dataValidation type="decimal" errorStyle="stop" operator="greaterThan" allowBlank="1" showErrorMessage="1"${prompt} errorTitle="Nombre attendu" error="${esc("Saisissez la contenance en nombre seul, par exemple 100. L’unité va dans la colonne « unite ».")}" sqref="${sqref}"><formula1>0</formula1></dataValidation>`,
      );
    } else if (spec.prompt) {
      validations.push(`<dataValidation allowBlank="1"${prompt} sqref="${sqref}"/>`);
    }
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr filterMode="0"><tabColor rgb="${C.accent}"/><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${lastCol}${LAST_ROW}"/>
<sheetViews><sheetView workbookViewId="0" zoomScale="100"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="topRight" activeCell="C1" sqref="C1"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${rows.join("")}</sheetData>
<autoFilter ref="A1:${lastCol}${LAST_ROW}"/>
<dataValidations count="${validations.length}">${validations.join("")}</dataValidations>
<printOptions horizontalCentered="1"/>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
<headerFooter><oddFooter>${esc(`&L&"Calibri"&9Amir Parfume — modèle d’import des produits&R&"Calibri"&9Page &P / &N`)}</oddFooter></headerFooter>
<legacyDrawing r:id="rId2"/>
</worksheet>`;
}

// ---------------------------------------------------------------------------------------------
// Header notes (legacy comments: the only kind both Excel and LibreOffice show as hover notes)

type Note = { ref: string; row: number; col: number; text: string };

function commentsXml(notes: Note[]): string {
  const runs = (text: string) => {
    const [first, ...rest] = text.split("\n");
    const font = `<sz val="10"/><color rgb="${C.encre}"/><rFont val="Calibri"/><family val="2"/>`;
    return `<r><rPr><b/>${font}</rPr><t xml:space="preserve">${esc(first ?? "")}</t></r>${rest.length ? `<r><rPr>${font}</rPr><t xml:space="preserve">${esc(`\n${rest.join("\n")}`)}</t></r>` : ""}`;
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors><author>Amir Parfume</author></authors><commentList>${notes
    .map((n) => `<comment ref="${n.ref}" authorId="0"><text>${runs(n.text)}</text></comment>`)
    .join("")}</commentList></comments>`;
}

function vmlXml(notes: Note[]): string {
  const shapes = notes.map(
    (n, i) => `<v:shape id="_x0000_s${1025 + i}" type="#_x0000_t202" style="position:absolute;margin-left:80pt;margin-top:2pt;width:230pt;height:84pt;z-index:${i + 1};visibility:hidden" fillcolor="#FFFBF8" strokecolor="#E8DCD6" o:insetmode="auto">
<v:fill color2="#FFFBF8"/><v:shadow on="f"/><v:path o:connecttype="none"/>
<v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox>
<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${n.col + 1}, 15, ${n.row}, 2, ${n.col + 4}, 15, ${n.row + 5}, 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${n.row}</x:Row><x:Column>${n.col}</x:Column></x:ClientData>
</v:shape>`,
  );
  return `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout>
<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>
${shapes.join("\n")}
</xml>`;
}

// ---------------------------------------------------------------------------------------------
// « Mode d'emploi »

const STEPS = [
  "Remplissez l’onglet « Produits » : une ligne par contenance (taille de flacon).",
  "Les lignes qui ont la même marque et le même nom forment un seul produit, avec une contenance par ligne (par exemple 100 ml et 10 ml).",
  "Les colonnes marquées « * » sont obligatoires. Les cellules roses se choisissent dans la liste : marque, catégorie, genre, concentration, unité et statut. Survolez un en-tête pour voir ce qu’il attend.",
  "Une marque ou une catégorie manque dans la liste ? Créez-la d’abord dans l’administration (Catalogue › Marques ou Catalogue › Catégories), puis téléchargez un nouveau modèle.",
  "Prix, stock et seuil en nombres entiers, sans décimales. Les codes-barres se saisissent tels qu’imprimés ; plusieurs codes se séparent par un espace.",
  "Les deux lignes d’exemple en italique sont ignorées tant que vous ne les modifiez pas : remplacez-les ou supprimez-les.",
  "Enregistrez le fichier au format Excel (.xlsx), puis déposez-le dans Produits › Importer des produits. Le fichier est vérifié et rien n’est créé avant votre accord.",
];
const CLOSING = "Un produit déjà au catalogue (même marque et même nom) est ignoré : l’import ne modifie jamais un produit existant.";

/** Rough line count for a wrapped cell of `width` characters, so rows open at the right height. */
const lines = (text: string, width: number) => Math.max(1, Math.ceil(text.length / width));

function guideXml(generatedAt: Date): string {
  const TEXT_WIDTH = 92;
  // Calibri 11 fits about 1.15 average characters per unit of column width.
  const PER_LINE = 105;
  const title = style({ font: "title", align: `vertical="center"` });
  const muted = style({ font: "muted", align: `vertical="top"` });
  const strong = style({ font: "strong", align: `vertical="bottom"` });
  const num = style({ font: "step", align: `horizontal="right" vertical="top" indent="1"` });
  const text = style({ font: "body", align: `vertical="top" wrapText="1"` });
  const date = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Algiers", dateStyle: "long", timeStyle: "short" }).format(generatedAt);

  const rows: string[] = [
    `<row r="2" ht="32" customHeight="1">${cell.text("B2", title, "AMIR PARFUME")}</row>`,
    `<row r="3" ht="18" customHeight="1">${cell.text("B3", muted, `Modèle d’import des produits, généré le ${date}`)}</row>`,
    `<row r="5" ht="22" customHeight="1">${cell.text("B5", strong, "Comment remplir ce fichier")}</row>`,
  ];
  STEPS.forEach((s, i) => {
    const r = 6 + i;
    rows.push(`<row r="${r}" ht="${lines(s, PER_LINE) * 15 + 7}" customHeight="1">${cell.text(`B${r}`, num, `${i + 1}.`)}${cell.text(`C${r}`, text, s)}</row>`);
  });
  const closingRow = 6 + STEPS.length + 1;
  rows.push(`<row r="${closingRow}" ht="${lines(CLOSING, PER_LINE) * 15 + 7}" customHeight="1">${cell.text(`C${closingRow}`, style({ font: "muted", align: `vertical="top" wrapText="1"` }), CLOSING)}</row>`);

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="B2:C${closingRow}"/>
<sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0" zoomScale="100"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols><col min="1" max="1" width="3" customWidth="1"/><col min="2" max="2" width="6" customWidth="1"/><col min="3" max="3" width="${TEXT_WIDTH + 4}" customWidth="1"/></cols>
<sheetData>${rows.join("")}</sheetData>
<mergeCells count="2"><mergeCell ref="B2:C2"/><mergeCell ref="B3:C3"/></mergeCells>
<pageMargins left="0.6" right="0.6" top="0.7" bottom="0.7" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

// ---------------------------------------------------------------------------------------------
// « Listes »

function listesXml(lists: { column: TemplateColumn; values: string[] }[]): string {
  const head = style({ font: "strong", fill: "example", border: "hair" });
  const plain = style({ font: "body" });
  const height = Math.max(...lists.map((l) => l.values.length)) + 1;
  const rows: string[] = [`<row r="1">${lists.map((l, i) => cell.text(`${colName(i)}1`, head, l.column)).join("")}</row>`];
  for (let r = 2; r <= height; r++) {
    const cells = lists.map((l, i) => {
      const v = l.values[r - 2];
      return v === undefined ? "" : cell.text(`${colName(i)}${r}`, plain, v);
    });
    rows.push(`<row r="${r}">${cells.join("")}</row>`);
  }
  const cols = lists.map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="24" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${colName(lists.length - 1)}${height}"/>
<sheetViews><sheetView workbookViewId="0"/></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${rows.join("")}</sheetData>
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
</worksheet>`;
}

// ---------------------------------------------------------------------------------------------

const frSort = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" });

/** Builds the model from the current brands and categories. */
export async function buildImportTemplate(now = new Date()): Promise<Buffer> {
  const [brands, categories] = await Promise.all([
    prisma.brand.findMany({ select: { name: true } }),
    prisma.category.findMany({ select: { slug: true, nameFr: true, allowsInspiredBy: true } }),
  ]);
  const lists = {
    brands: [...new Set(brands.map((b) => b.name.trim()).filter(Boolean))].sort(frSort),
    categories: categories.map((c) => c.slug).sort(frSort),
    inspiredCategories: categories.filter((c) => c.allowsInspiredBy).map((c) => c.nameFr).sort(frSort),
  };
  const specs = columnSpecs(lists);
  const listColumns = TEMPLATE_HEADER.flatMap((c) => {
    const values = specs[c].list;
    return values ? [{ column: c, values }] : [];
  });

  const notes: Note[] = TEMPLATE_HEADER.map((c, i) => ({ ref: `${colName(i)}1`, row: 0, col: i, text: `${headerLabel(c)}\n${specs[c].note}` }));
  notes.push({ ref: "C2", row: 1, col: 2, text: "Exemples : remplacez-les ou supprimez-les.\nLes deux lignes en italique sont ignorées à l’import tant qu’elles ne sont pas modifiées." });

  // Sheet XML first: it registers the styles that styles.xml then lists.
  const guide = guideXml(now);
  const produits = produitsXml(specs);
  const listes = listesXml(listColumns);
  const stylesheet = stylesXml();

  const lastCol = colName(TEMPLATE_HEADER.length - 1);
  const names = listColumns.map((l, i) => {
    const col = colName(i);
    return `<definedName name="liste_${l.column}">Listes!$${col}$2:$${col}$${Math.max(2, l.values.length + 1)}</definedName>`;
  });
  names.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">Produits!$A$1:$${lastCol}$${LAST_ROW}</definedName>`);
  names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="1">Produits!$1:$1</definedName>`);

  const iso = now.toISOString().replace(/\.\d+Z$/, "Z");
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return packXlsx({
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/comments1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/>
</Relationships>`,
    "docProps/core.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>Modèle d’import des produits</dc:title><dc:subject>Catalogue Amir Parfume</dc:subject><dc:creator>Amir Parfume</dc:creator><cp:lastModifiedBy>Amir Parfume</cp:lastModifiedBy><dc:language>fr-DZ</dc:language>
<dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified>
</cp:coreProperties>`,
    "docProps/app.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Amir Parfume</Application><Company>Amir Parfume</Company></Properties>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}">
<bookViews><workbookView activeTab="0" firstSheet="0"/></bookViews>
<sheets>
<sheet name="Mode d’emploi" sheetId="1" r:id="rId1"/>
<sheet name="Produits" sheetId="2" r:id="rId2"/>
<sheet name="Listes" sheetId="3" state="veryHidden" r:id="rId3"/>
</sheets>
<definedNames>${names.join("")}</definedNames>
<calcPr calcId="191029"/>
</workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="${REL}/worksheet" Target="worksheets/sheet3.xml"/>
<Relationship Id="rId4" Type="${REL}/styles" Target="styles.xml"/>
</Relationships>`,
    "xl/worksheets/sheet1.xml": guide,
    "xl/worksheets/sheet2.xml": produits,
    "xl/worksheets/sheet3.xml": listes,
    "xl/worksheets/_rels/sheet2.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="${REL}/comments" Target="../comments1.xml"/>
<Relationship Id="rId2" Type="${REL}/vmlDrawing" Target="../drawings/vmlDrawing1.vml"/>
</Relationships>`,
    "xl/comments1.xml": commentsXml(notes),
    "xl/drawings/vmlDrawing1.vml": vmlXml(notes),
    "xl/styles.xml": stylesheet,
  });
}
