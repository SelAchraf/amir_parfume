import { colName } from "../../lib/xlsx.js";
import { XlsxWriter, type XRow } from "../../lib/xlsx-writer.js";
import type { ImportReport } from "./import.service.js";

/**
 * The import error report (D-093): the file the owner sent, as they sent it, with an « erreur »
 * column first and the lines to fix tinted. Rows keep their position, so a line number in a message
 * is still the Excel row number. The importer ignores the « erreur » column (an unknown header),
 * so the corrected file can be imported as it is. A second sheet lists every error, including the
 * ones about the whole file (line 1) that no row can carry.
 *
 * Messages are the importer's French text (D-054), the same the import page shows.
 */

export const REPORT_FILENAME = "import-erreurs.xlsx";
/** Same limit as the import: header + 1 000 rows. */
const MAX_ROWS = 1001;

const C = { accent: "FF8C3A50", alerteFond: "FFFBEAE8", nacre: "FFFFFBF8", trait: "FFE8DCD6", encre: "FF2E2026", alerte: "FFA3312A" } as const;

export function buildImportReport(table: string[][], report: ImportReport, now = new Date()): Buffer {
  const w = new XlsxWriter();
  // Text format (49): barcodes and sizes typed back into the file stay as written.
  const header = w.style({ bold: true, color: C.nacre, fill: C.accent, align: `horizontal="left" vertical="center" wrapText="1"` });
  const cell = w.style({ color: C.encre, numFmt: 49, align: `vertical="top"` });
  const bad = w.style({ color: C.encre, fill: C.alerteFond, numFmt: 49, align: `vertical="top"` });
  const message = w.style({ bold: true, color: C.alerte, fill: C.alerteFond, align: `horizontal="left" vertical="top" wrapText="1"` });
  const plain = w.style({ color: C.encre, align: `horizontal="left" vertical="top" wrapText="1"` });
  const lineNo = w.style({ color: C.encre, align: `horizontal="right" vertical="top"` });

  const byLine = new Map<number, string[]>();
  for (const e of report.errors) byLine.set(e.line, [...(byLine.get(e.line) ?? []), e.message]);

  const head = table[0] ?? [];
  const width = Math.max(head.length, ...table.slice(0, MAX_ROWS).map((r) => r.length));
  const rows: (XRow | null)[] = [{ height: 30, cells: [{ v: "erreur", s: header }, ...Array.from({ length: width }, (_, i) => ({ v: head[i] ?? "", s: header }))] }];
  table.slice(1, MAX_ROWS).forEach((cells, i) => {
    const msgs = byLine.get(i + 2);
    if (!msgs && !cells.some((c) => c.trim())) return void rows.push(null);
    rows.push({
      cells: [
        msgs ? { v: msgs.join("\n"), s: message } : null,
        ...Array.from({ length: width }, (_, c) => ({ v: cells[c] ?? "", s: msgs ? bad : cell })),
      ],
    });
  });
  w.addSheet({
    name: "Produits",
    widths: [48, ...Array.from({ length: width }, (_, i) => Math.min(30, Math.max(12, (head[i]?.length ?? 0) + 4)))],
    rows,
    freezeRows: 1,
    autoFilter: `A1:${colName(width)}${rows.length}`,
    tabColor: C.alerte,
  });

  const list: XRow[] = [{ height: 22, cells: [{ v: "ligne", s: header }, { v: "erreur", s: header }] }];
  for (const e of [...report.errors].sort((a, b) => a.line - b.line)) list.push({ cells: [{ v: e.line, s: lineNo }, { v: e.message, s: plain }] });
  w.addSheet({ name: "Erreurs", widths: [8, 100], rows: list, freezeRows: 1, tabColor: C.accent });

  return w.build({ title: "Import de produits : erreurs", created: now });
}
