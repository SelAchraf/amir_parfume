import type { Prisma } from "../../generated/prisma/client.js";
import { audit } from "../../lib/audit.js";
import { toCsv, type Cell } from "../../lib/csv.js";
import { formatAlgerianMobile } from "../../lib/phone.js";
import { prisma } from "../../lib/prisma.js";
import { colName } from "../../lib/xlsx.js";
import { XlsxWriter, type XCell, type XRow, type XStyle } from "../../lib/xlsx-writer.js";
import type { AuthUser } from "../../middleware/auth.js";
import { STATUSES, type OrderFilters, type Status } from "./orders.schema.js";
import { whereOf } from "./orders.service.js";

/**
 * Orders export (D-066). One query feeds both formats; the column lists below are the only place a
 * column is defined, so the CSV and the workbook cannot drift apart.
 *   .xlsx: « Commandes » (one row per order), « Articles » (one row per line), « Résumé ».
 *   .csv:  the « Commandes » columns, or with `lines` the « Articles » columns.
 * At most EXPORT_LIMIT orders, most recent first; past that the export says it is truncated.
 */

export const EXPORT_LIMIT = 5000;
export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const TZ = "Africa/Algiers";

export const STATUS_FR: Record<Status, string> = {
  NOUVELLE: "Nouvelle", CONFIRMEE: "Confirmée", PREPAREE: "Préparée", EXPEDIEE: "Expédiée", LIVREE: "Livrée", RETOURNEE: "Retournée", ANNULEE: "Annulée",
};
const MODE_FR = { HOME: "Domicile", DESK: "Stop-desk", PICKUP: "Boutique" } as const;
const PAYMENT_FR = { COD: "À la livraison", CASH: "Espèces" } as const;
const SOURCE_FR = { WEB: "Site", BOUTIQUE: "Boutique" } as const;

const exportSelect = {
  number: true, createdAt: true, source: true, status: true, customerName: true, phoneNormalized: true, address: true, deliveryMode: true, note: true,
  subtotalDa: true, discountDa: true, deliveryFeeDa: true, totalDa: true, paymentMethod: true, carrierName: true, trackingNumber: true,
  isFlaggedDuplicate: true, cancelReason: true, confirmedAt: true, shippedAt: true, deliveredAt: true,
  wilaya: { select: { code: true, nameFr: true } },
  commune: { select: { nameFr: true } },
  seller: { select: { name: true } },
  items: { orderBy: { id: "asc" }, select: { productNameSnapshot: true, variantLabelSnapshot: true, qty: true, unitPriceDa: true, lineTotalDa: true, variant: { select: { sku: true } } } },
  statusEvents: { orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } },
  _count: { select: { callAttempts: true } },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof exportSelect }>;
type LineRow = { order: OrderRow; item: OrderRow["items"][number] };

// ───────────── Columns (shared by CSV and XLSX) ─────────────

type Kind = "text" | "phone" | "int" | "money" | "date";
type Value = string | number | Date | null;
type Column<T> = { header: string; kind: Kind; width: number; value: (r: T) => Value; total?: boolean };

/** First time the order reached one of `to` (history first, then the date stamped on the order). */
const firstEvent = (o: OrderRow, to: Status[], fallback: Date | null) => o.statusEvents.find((e) => to.includes(e.toStatus as Status))?.createdAt ?? fallback;
const lastEvent = (o: OrderRow, to: Status[]) => o.statusEvents.findLast((e) => to.includes(e.toStatus as Status))?.createdAt ?? null;

const ORDER_COLUMNS: Column<OrderRow>[] = [
  { header: "N° commande", kind: "text", width: 18, value: (o) => o.number },
  { header: "Date", kind: "date", width: 17, value: (o) => o.createdAt },
  { header: "Source", kind: "text", width: 10, value: (o) => SOURCE_FR[o.source] },
  { header: "Statut", kind: "text", width: 11, value: (o) => STATUS_FR[o.status as Status] },
  { header: "Vendeur (POS)", kind: "text", width: 18, value: (o) => o.seller?.name ?? null },
  { header: "Client", kind: "text", width: 24, value: (o) => o.customerName },
  { header: "Téléphone", kind: "phone", width: 15, value: (o) => formatAlgerianMobile(o.phoneNormalized) },
  { header: "Wilaya", kind: "text", width: 18, value: (o) => (o.wilaya ? `${o.wilaya.code} ${o.wilaya.nameFr}` : null) },
  { header: "Commune", kind: "text", width: 18, value: (o) => o.commune?.nameFr ?? null },
  { header: "Adresse", kind: "text", width: 32, value: (o) => o.address },
  { header: "Mode de livraison", kind: "text", width: 15, value: (o) => MODE_FR[o.deliveryMode] },
  { header: "Nb articles", kind: "int", width: 10, total: true, value: (o) => o.items.reduce((s, i) => s + i.qty, 0) },
  { header: "Sous-total", kind: "money", width: 13, total: true, value: (o) => o.subtotalDa },
  { header: "Remise", kind: "money", width: 11, total: true, value: (o) => o.discountDa },
  { header: "Frais de livraison", kind: "money", width: 13, total: true, value: (o) => o.deliveryFeeDa },
  { header: "Total", kind: "money", width: 13, total: true, value: (o) => o.totalDa },
  { header: "Paiement", kind: "text", width: 14, value: (o) => PAYMENT_FR[o.paymentMethod] },
  { header: "Transporteur", kind: "text", width: 14, value: (o) => o.carrierName },
  { header: "N° de suivi", kind: "text", width: 16, value: (o) => o.trackingNumber },
  { header: "Appels", kind: "int", width: 8, total: true, value: (o) => o._count.callAttempts },
  { header: "Date de confirmation", kind: "date", width: 17, value: (o) => firstEvent(o, ["CONFIRMEE"], o.confirmedAt) },
  { header: "Date d’expédition", kind: "date", width: 17, value: (o) => firstEvent(o, ["EXPEDIEE"], o.shippedAt) },
  { header: "Date de livraison/retour", kind: "date", width: 17, value: (o) => lastEvent(o, ["LIVREE", "RETOURNEE"]) ?? o.deliveredAt },
  { header: "Doublon possible", kind: "text", width: 10, value: (o) => (o.isFlaggedDuplicate ? "Oui" : "Non") },
  { header: "Note", kind: "text", width: 32, value: (o) => o.note },
  { header: "Motif d’annulation", kind: "text", width: 28, value: (o) => o.cancelReason },
];

const LINE_COLUMNS: Column<LineRow>[] = [
  { header: "N° commande", kind: "text", width: 18, value: (r) => r.order.number },
  { header: "Date", kind: "date", width: 17, value: (r) => r.order.createdAt },
  { header: "Statut", kind: "text", width: 11, value: (r) => STATUS_FR[r.order.status as Status] },
  { header: "Produit", kind: "text", width: 34, value: (r) => r.item.productNameSnapshot },
  { header: "Contenance/variante", kind: "text", width: 20, value: (r) => r.item.variantLabelSnapshot },
  { header: "SKU", kind: "text", width: 16, value: (r) => r.item.variant?.sku ?? null },
  { header: "Qté", kind: "int", width: 7, total: true, value: (r) => r.item.qty },
  { header: "Prix unitaire", kind: "money", width: 13, value: (r) => r.item.unitPriceDa },
  { header: "Total ligne", kind: "money", width: 13, total: true, value: (r) => r.item.lineTotalDa },
];

// ───────────── Loading ─────────────

type ExportData = { orders: OrderRow[]; truncated: boolean; matching: number };

async function load(f: OrderFilters): Promise<ExportData> {
  const where = whereOf(f);
  const rows = await prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: EXPORT_LIMIT + 1, select: exportSelect });
  const truncated = rows.length > EXPORT_LIMIT;
  const orders = truncated ? rows.slice(0, EXPORT_LIMIT) : rows;
  return { orders, truncated, matching: truncated ? await prisma.order.count({ where }) : orders.length };
}

const linesOf = (orders: OrderRow[]): LineRow[] => orders.flatMap((order) => order.items.map((item) => ({ order, item })));

// ───────────── Text helpers ─────────────

const dateTimeFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: TZ });
const intFr = new Intl.NumberFormat("fr-FR");
/** "2026-12-06" in Algiers time, for file names. */
const isoDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
/** "2026-12-01" → "01/12/2026". */
const dayFr = (day: string) => day.split("-").reverse().join("/");

/** The filters as a sentence: « Statut : Confirmée, Préparée · Wilaya : 16 Alger · Du 01/12/2026 au 06/12/2026 ». */
export async function describeFilters(f: OrderFilters): Promise<string> {
  const parts: string[] = [];
  if (f.status?.length) parts.push(`Statut : ${f.status.map((s) => STATUS_FR[s]).join(", ")}`);
  if (f.source) parts.push(`Source : ${SOURCE_FR[f.source]}`);
  if (f.wilayaCode) {
    const w = await prisma.wilaya.findUnique({ where: { code: f.wilayaCode }, select: { nameFr: true } });
    parts.push(`Wilaya : ${f.wilayaCode}${w ? ` ${w.nameFr}` : ""}`);
  }
  if (f.from && f.to) parts.push(`Du ${dayFr(f.from)} au ${dayFr(f.to)}`);
  else if (f.from) parts.push(`Depuis le ${dayFr(f.from)}`);
  else if (f.to) parts.push(`Jusqu’au ${dayFr(f.to)}`);
  if (f.flagged) parts.push("Doublons possibles uniquement");
  if (f.q) parts.push(`Recherche : « ${f.q} »`);
  return parts.length ? parts.join(" · ") : "Aucun : toutes les commandes";
}

const truncationNote = (d: ExportData) =>
  `Fichier incomplet : ${intFr.format(d.matching)} commandes correspondent à ces filtres, seules les ${intFr.format(EXPORT_LIMIT)} plus récentes sont exportées. Affinez les filtres (dates, statut, wilaya) pour tout exporter.`;

// ───────────── CSV ─────────────

function csvOf<T>(columns: Column<T>[], rows: T[]): string {
  const cell = (c: Column<T>, r: T): Cell => {
    const v = c.value(r);
    return v instanceof Date ? dateTimeFr.format(v) : v;
  };
  return toCsv([columns.map((c) => (c.kind === "money" ? `${c.header} (DA)` : c.header)), ...rows.map((r) => columns.map((c) => cell(c, r)))]);
}

// ───────────── XLSX ─────────────

/** Admin palette (docs/DESIGN.md §9), as in the import model (D-062). */
const C = { accent: "FF8C3A50", accentFond: "FFF5E7EA", nacre: "FFFFFBF8", poudre: "FFEFE3DD", trait: "FFE8DCD6", encre: "FF2E2026", encre2: "FF6E5C62", alerte: "FFA3312A" } as const;
const MONEY = `#,##0 "DA"`;
const DATE_TIME = "dd/mm/yyyy hh:mm";

function styleSet(w: XlsxWriter) {
  const base: XStyle = { color: C.encre, align: `vertical="center"` };
  const numFmt: Record<Kind, number | string> = { text: 0, phone: 49, int: 3, money: MONEY, date: DATE_TIME };
  const horizontal: Record<Kind, string> = { text: "left", phone: "left", int: "right", money: "right", date: "left" };
  const byKind = (k: Kind, extra: XStyle = {}) => w.style({ ...base, numFmt: numFmt[k], align: `horizontal="${horizontal[k]}" vertical="center"`, ...extra });
  return {
    cell: (k: Kind) => byKind(k),
    total: (k: Kind) => byKind(k, { bold: true, fill: C.poudre, border: ["top"], borderColor: C.encre2 }),
    header: w.style({ bold: true, color: C.nacre, fill: C.accent, align: `horizontal="left" vertical="center" wrapText="1"` }),
    title: w.style({ bold: true, size: 16, color: C.accent, align: `vertical="center"` }),
    label: w.style({ bold: true, color: C.encre2, align: `vertical="top"` }),
    value: w.style({ ...base, align: `horizontal="left" vertical="top" wrapText="1"` }),
    valueDate: w.style({ ...base, numFmt: DATE_TIME, align: `horizontal="left" vertical="top"` }),
    valueInt: w.style({ ...base, numFmt: 3, align: `horizontal="left" vertical="top"` }),
    alert: w.style({ bold: true, color: C.alerte, fill: C.accentFond, align: `horizontal="left" vertical="top" wrapText="1"` }),
    tableHead: w.style({ bold: true, color: C.encre, fill: C.poudre, border: ["bottom"], borderColor: C.trait, align: `vertical="center"` }),
    tableHeadNum: w.style({ bold: true, color: C.encre, fill: C.poudre, border: ["bottom"], borderColor: C.trait, align: `horizontal="right" vertical="center"` }),
    tableText: w.style({ ...base, border: ["bottom"], borderColor: C.trait }),
    tableInt: w.style({ ...base, numFmt: 3, border: ["bottom"], borderColor: C.trait, align: `horizontal="right" vertical="center"` }),
    tableMoney: w.style({ ...base, numFmt: MONEY, border: ["bottom"], borderColor: C.trait, align: `horizontal="right" vertical="center"` }),
    tableTotalText: w.style({ ...base, bold: true }),
    tableTotalInt: w.style({ ...base, bold: true, numFmt: 3, align: `horizontal="right" vertical="center"` }),
    tableTotalMoney: w.style({ ...base, bold: true, numFmt: MONEY, align: `horizontal="right" vertical="center"` }),
  };
}
type Styles = ReturnType<typeof styleSet>;

/** A data sheet: header, one row per record, then a SUBTOTAL row that follows Excel's filters. */
function dataSheet<T>(w: XlsxWriter, st: Styles, name: string, columns: Column<T>[], records: T[]) {
  const cellStyles = columns.map((c) => st.cell(c.kind));
  const rows: XRow[] = [{ height: 30, cells: columns.map((c) => ({ v: c.header, s: st.header })) }];
  for (const r of records) rows.push({ cells: columns.map((c, i) => ({ v: c.value(r), s: cellStyles[i] })) });
  const last = colName(columns.length - 1);
  const lastData = records.length + 1;
  if (records.length) {
    const totals: XCell[] = columns.map((c, i) => {
      const s = st.total(c.kind);
      if (i === 0) return { v: "Total (lignes visibles)", s };
      if (!c.total) return { v: null, s };
      const col = colName(i);
      // 109 = SUM that skips rows hidden by a filter. The cached value is the unfiltered sum.
      const cached = records.reduce((sum, r) => sum + Number(c.value(r) ?? 0), 0);
      return { v: { formula: `SUBTOTAL(109,${col}2:${col}${lastData})`, cached }, s };
    });
    rows.push({ cells: totals, height: 20 });
  }
  w.addSheet({ name, widths: columns.map((c) => c.width), rows, freezeRows: 1, autoFilter: `A1:${last}${lastData}`, tabColor: C.accent, landscape: true });
}

function summarySheet(w: XlsxWriter, st: Styles, d: ExportData, filters: string, by: AuthUser, now: Date) {
  const rows: (XRow | null)[] = [];
  const merges: string[] = [];
  const info = (label: string, cell: XCell, height?: number) => {
    const r = rows.length + 1;
    rows.push({ cells: [{ v: label, s: st.label }, cell], height });
    merges.push(`B${r}:D${r}`);
  };
  const wrapHeight = (text: string) => Math.max(1, Math.ceil(text.length / 72)) * 15 + 4;

  rows.push({ cells: [{ v: "Export des commandes", s: st.title }], height: 28 });
  rows.push(null);
  info("Exporté le", { v: now, s: st.valueDate });
  info("Exporté par", { v: by.name, s: st.value });
  info("Filtres", { v: filters, s: st.value }, wrapHeight(filters));
  info("Commandes exportées", { v: d.orders.length, s: st.valueInt });
  if (d.truncated) {
    const note = truncationNote(d);
    info("Attention", { v: note, s: st.alert }, wrapHeight(note));
  }
  rows.push(null);

  // Per status, in the order of the flow; every figure comes from the exported rows.
  rows.push({ cells: [{ v: "Statut", s: st.tableHead }, { v: "Commandes", s: st.tableHeadNum }, { v: "Montant total", s: st.tableHeadNum }] });
  const sum = (os: OrderRow[]) => os.reduce((s, o) => s + o.totalDa, 0);
  for (const status of STATUSES) {
    const of = d.orders.filter((o) => o.status === status);
    rows.push({ cells: [{ v: STATUS_FR[status], s: st.tableText }, { v: of.length, s: st.tableInt }, { v: sum(of), s: st.tableMoney }] });
  }
  rows.push({ cells: [{ v: "Total", s: st.tableTotalText }, { v: d.orders.length, s: st.tableTotalInt }, { v: sum(d.orders), s: st.tableTotalMoney }] });
  rows.push(null);
  const delivered = d.orders.filter((o) => o.status === "LIVREE");
  rows.push({ cells: [{ v: "Montant des commandes livrées", s: st.tableTotalText }, { v: delivered.length, s: st.tableTotalInt }, { v: sum(delivered), s: st.tableTotalMoney }] });

  w.addSheet({ name: "Résumé", widths: [32, 14, 18, 40], rows, merges, showGridLines: false, tabColor: C.encre2 });
}

function workbookOf(d: ExportData, filters: string, by: AuthUser, now: Date): Buffer {
  const w = new XlsxWriter(TZ);
  const st = styleSet(w);
  dataSheet(w, st, "Commandes", ORDER_COLUMNS, d.orders);
  dataSheet(w, st, "Articles", LINE_COLUMNS, linesOf(d.orders));
  summarySheet(w, st, d, filters, by, now);
  return w.build({ title: "Export des commandes", created: now });
}

// ───────────── Entry point ─────────────

export type ExportFormat = "xlsx" | "csv";
export type ExportResult = { body: Buffer | string; contentType: string; filename: string; truncated: boolean; count: number };

export async function exportOrders(format: ExportFormat, f: OrderFilters, opts: { lines?: boolean }, by: AuthUser, ip?: string, now = new Date()): Promise<ExportResult> {
  const d = await load(f);
  // Exports contain customer data: who exported what is recorded, never the data itself. The search
  // text can be a name or a phone number, so only its presence is kept.
  const { q, ...rest } = f;
  await audit(prisma, {
    userId: by.id, action: "order.export", entity: "Order",
    diff: { format, ...(opts.lines ? { perLine: true } : {}), filters: { ...rest, ...(q ? { search: true } : {}) } as Prisma.InputJsonValue, count: d.orders.length, truncated: d.truncated },
    ip,
  });

  const day = isoDay(now);
  const common = { truncated: d.truncated, count: d.orders.length };
  if (format === "xlsx") {
    return { ...common, body: workbookOf(d, await describeFilters(f), by, now), contentType: XLSX_TYPE, filename: `commandes-${day}.xlsx` };
  }
  return opts.lines
    ? { ...common, body: csvOf(LINE_COLUMNS, linesOf(d.orders)), contentType: "text/csv; charset=utf-8", filename: `commandes-articles-${day}.csv` }
    : { ...common, body: csvOf(ORDER_COLUMNS, d.orders), contentType: "text/csv; charset=utf-8", filename: `commandes-${day}.csv` };
}
