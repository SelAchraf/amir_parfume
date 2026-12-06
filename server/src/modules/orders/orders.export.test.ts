import { beforeEach, describe, expect, it } from "vitest";
import request, { type Response } from "supertest";
import { strFromU8, unzipSync } from "fflate";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { readXlsxRows } from "../../lib/xlsx.js";
import { excelSerial } from "../../lib/xlsx-writer.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";
import { EXPORT_LIMIT } from "./orders.export.js";

const app = createApp();
const A = "/api/v1/admin/orders";
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  await prisma.user.update({ where: { id: admin.userId }, data: { name: "Amina Kaci" } });
});

let phoneSeq = 10;
async function place(items: { sku: string; qty: number }[], over: { phone?: string; wilayaCode?: number; communeId?: number; name?: string } = {}) {
  const variants = [...fx.khamrah.variants, ...fx.asad.variants];
  const res = await request(app)
    .post("/api/v1/store/orders")
    .send({
      items: items.map((i) => ({ variantId: variants.find((v) => v.sku === i.sku)!.id, qty: i.qty })),
      name: over.name ?? "Yasmine B.", phone: over.phone ?? `06612345${phoneSeq++}`, wilayaCode: over.wilayaCode ?? 16, communeId: over.communeId ?? 582,
      deliveryMode: "HOME", address: "12 rue des Oliviers", elapsedMs: 25_000,
    })
    .expect(201);
  return prisma.order.findUniqueOrThrow({ where: { number: res.body.number } });
}

/** Collects a binary body (supertest only buffers text and JSON by default). */
const binary = (res: Response, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on("data", (c: Buffer) => chunks.push(c));
  res.on("end", () => done(null, Buffer.concat(chunks)));
};
const xlsx = (s: Session, query = "") => s.get(`${A}/export.xlsx${query}`).buffer(true).parse(binary);
const unzip = (buf: Buffer) => Object.fromEntries(Object.entries(unzipSync(buf)).map(([k, v]) => [k, strFromU8(v)]));
/** The <c> element of `ref` in a sheet's XML. */
const cellXml = (sheetXml: string, ref: string) => new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`).exec(sheetXml)?.[0] ?? "";

describe("orders export (D-066)", () => {
  it("builds a three-sheet workbook: typed cells, phone as text, escaped formulas, SUBTOTAL totals", async () => {
    const a = await place([{ sku: "KH-100", qty: 2 }, { sku: "AS-100", qty: 1 }], { phone: "0550 99 88 77" });
    await place([{ sku: "KH-10", qty: 1 }], { name: "أمينة بن علي" });
    await prisma.order.update({ where: { id: a.id }, data: { customerName: '=HYPERLINK("http://x","clic")', address: "+33 rue", status: "LIVREE" } });

    const res = await xlsx(admin).expect(200);
    expect(res.headers["content-type"]).toContain("spreadsheetml.sheet");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="commandes-\d{4}-\d{2}-\d{2}\.xlsx"$/);
    expect(res.headers["x-export-truncated"]).toBe("false");
    expect(res.headers["x-export-count"]).toBe("2");
    const buf = res.body as Buffer;

    // It unzips, and the shared reader gets every sheet back.
    const orders = readXlsxRows(buf, { sheet: "Commandes" });
    expect(orders[0]).toEqual(expect.arrayContaining(["N° commande", "Date", "Téléphone", "Sous-total", "Total", "Appels", "Doublon possible", "Motif d’annulation"]));
    expect(orders[0]).not.toContain("Montant reçu"); // dropped by D-063
    const header = orders[0]!;
    const col = (name: string) => header.indexOf(name);
    const rowA = orders.find((r) => r[0] === a.number)!;
    expect(rowA[col("Client")]).toBe(`'=HYPERLINK("http://x","clic")`); // text, never a formula
    expect(rowA[col("Adresse")]).toBe("'+33 rue");
    expect(rowA[col("Téléphone")]).toBe("0550 99 88 77");
    expect(rowA[col("Statut")]).toBe("Livrée");
    expect(rowA[col("Nb articles")]).toBe("3");
    expect(rowA[col("Total")]).toBe(String(a.totalDa));
    expect(rowA[col("Date")]).toBe(String(excelSerial(a.createdAt, "Africa/Algiers")));
    expect(orders.some((r) => r[col("Client")] === "أمينة بن علي")).toBe(true);
    const totalRow = orders[3]!;
    expect(totalRow[0]).toBe("Total (lignes visibles)");
    expect(Number(totalRow[col("Nb articles")])).toBe(4);

    const parts = unzip(buf);
    const sheet1 = parts["xl/worksheets/sheet1.xml"]!;
    const workbook = parts["xl/workbook.xml"]!;
    expect(workbook).toContain('<sheet name="Commandes"');
    expect(workbook).toContain('<sheet name="Articles"');
    expect(workbook).toContain('<sheet name="Résumé"');
    // Customer text is a shared string, never a formula; the only formulas are the SUBTOTAL totals.
    expect(parts["xl/sharedStrings.xml"]).toContain("أمينة بن علي");
    expect(parts["xl/sharedStrings.xml"]).toContain("'=HYPERLINK(&quot;http://x&quot;");
    const formulas = [...sheet1.matchAll(/<f>([^<]*)<\/f>/g)].map((m) => m[1]);
    expect(formulas.length).toBeGreaterThan(0);
    expect(formulas.every((f) => /^SUBTOTAL\(109,[A-Z]+2:[A-Z]+3\)$/.test(f!))).toBe(true);
    // Header: frozen, filtered; money cells are numbers with the « DA » format, the phone is a string.
    expect(sheet1).toContain('state="frozen"');
    expect(sheet1).toMatch(/<autoFilter ref="A1:Z3"\/>/);
    const rowIndex = orders.indexOf(rowA) + 1;
    const total = cellXml(sheet1, `${String.fromCharCode(65 + col("Total"))}${rowIndex}`);
    expect(total).not.toContain('t="s"');
    expect(total).toContain(`<v>${a.totalDa}</v>`);
    const styleOf = (c: string) => Number(/ s="(\d+)"/.exec(c)?.[1]);
    const xfs = [...parts["xl/styles.xml"]!.matchAll(/<xf numFmtId="(\d+)"/g)].map((m) => Number(m[1])).slice(1); // first is cellStyleXfs
    const fmtId = xfs[styleOf(total)];
    expect(parts["xl/styles.xml"]).toContain(`<numFmt numFmtId="${fmtId}" formatCode="#,##0 &quot;DA&quot;"/>`);
    const phone = cellXml(sheet1, `${String.fromCharCode(65 + col("Téléphone"))}${rowIndex}`);
    expect(phone).toContain('t="s"');
    expect(xfs[styleOf(phone)]).toBe(49);

    // « Articles »: one row per line, with SKU, quantity and line totals as numbers.
    const lines = readXlsxRows(buf, { sheet: "Articles" });
    expect(lines[0]).toEqual(["N° commande", "Date", "Statut", "Produit", "Contenance/variante", "SKU", "Qté", "Prix unitaire", "Total ligne"]);
    const linesA = lines.filter((r) => r[0] === a.number);
    expect(linesA.map((r) => [r[5], r[6], r[7], r[8]])).toEqual(
      expect.arrayContaining([["KH-100", "2", "6900", "13800"], ["AS-100", "1", "4800", "4800"]]),
    );
    expect(lines.at(-1)?.[0]).toBe("Total (lignes visibles)");

    // « Résumé »: who, when, filters, counts per status, delivered amount, from the exported rows.
    const summary = readXlsxRows(buf, { sheet: "Résumé" });
    const value = (label: string) => summary.find((r) => r[0] === label)?.[1];
    expect(value("Exporté par")).toBe("Amina Kaci");
    expect(value("Filtres")).toBe("Aucun : toutes les commandes");
    expect(value("Commandes exportées")).toBe("2");
    expect(summary.find((r) => r[0] === "Livrée")).toEqual(["Livrée", "1", String(a.totalDa)]);
    expect(summary.find((r) => r[0] === "Nouvelle")?.[1]).toBe("1");
    expect(summary.find((r) => r[0] === "Montant des commandes livrées")?.[2]).toBe(String(a.totalDa));
    expect(summary.some((r) => r[0] === "Attention")).toBe(false);

    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "order.export" } });
    expect(log.diff).toEqual({ format: "xlsx", filters: {}, count: 2, truncated: false });
    expect(log.userId).toBe(admin.userId);
  });

  it("applies the filters, writes them out in French, and never logs the search text", async () => {
    const a = await place([{ sku: "KH-100", qty: 1 }], { phone: "0550 11 22 33" });
    const other = await prisma.wilaya.findFirstOrThrow({ where: { code: { not: 16 } } });
    const b = await place([{ sku: "KH-100", qty: 1 }], { phone: "0550 11 22 34" });
    await prisma.order.update({ where: { id: b.id }, data: { status: "CONFIRMEE", wilayaCode: other.code, communeId: null } });
    await place([{ sku: "KH-100", qty: 1 }]); // Nouvelle: left out by the status filter
    await prisma.order.update({ where: { id: a.id }, data: { status: "CONFIRMEE" } });
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());

    const res = await xlsx(admin, `?status=CONFIRMEE,PREPAREE&wilayaCode=16&from=${day}&to=${day}&q=${encodeURIComponent("11 22 3")}`).expect(200);
    const orders = readXlsxRows(res.body as Buffer, { sheet: "Commandes" });
    expect(orders.filter((r) => /^AP-/.test(r[0] ?? "")).map((r) => r[0])).toEqual([a.number]);
    const filters = readXlsxRows(res.body as Buffer, { sheet: "Résumé" }).find((r) => r[0] === "Filtres")?.[1];
    const fr = day.split("-").reverse().join("/");
    expect(filters).toBe(`Statut : Confirmée, Préparée · Wilaya : 16 Alger · Du ${fr} au ${fr} · Recherche : « 11 22 3 »`);

    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "order.export" } });
    expect(log.diff).toMatchObject({ format: "xlsx", count: 1, filters: { status: ["CONFIRMEE", "PREPAREE"], wilayaCode: 16, search: true } });
    expect(JSON.stringify(log.diff)).not.toContain("11 22 3");
  });

  it("keeps the CSV: same order columns, numeric money, and one row per line with ?lines=true", async () => {
    const a = await place([{ sku: "KH-100", qty: 2 }, { sku: "AS-100", qty: 1 }], { phone: "0550 99 88 77" });
    await prisma.order.update({ where: { id: a.id }, data: { customerName: '=HYPERLINK("x")' } });

    const csv = await admin.get(`${A}/export.csv`).expect(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.headers["x-export-truncated"]).toBe("false");
    const [head, row] = csv.text.replace(/^\uFEFF/, "").split("\r\n");
    expect(head).toBe(
      "N° commande;Date;Source;Statut;Vendeur (POS);Client;Téléphone;Wilaya;Commune;Adresse;Mode de livraison;Nb articles;Sous-total (DA);Remise (DA);Frais de livraison (DA);Total (DA);Paiement;Transporteur;N° de suivi;Appels;Date de confirmation;Date d’expédition;Date de livraison/retour;Doublon possible;Note;Motif d’annulation",
    );
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain(";0550 99 88 77;");
    expect(row).toContain(`;3;${a.subtotalDa};0;${a.deliveryFeeDa};${a.totalDa};À la livraison;`);

    const perLine = await admin.get(`${A}/export.csv?lines=true`).expect(200);
    expect(perLine.headers["content-disposition"]).toContain("commandes-articles-");
    const rows = perLine.text.replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(rows[0]).toBe("N° commande;Date;Statut;Produit;Contenance/variante;SKU;Qté;Prix unitaire (DA);Total ligne (DA)");
    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.endsWith(";KH-100;2;6900;13800"))).toBe(true);

    await admin.get(`${A}/export.csv?lines=yes`).expect(400);
    const logs = await prisma.auditLog.findMany({ where: { action: "order.export" }, orderBy: { createdAt: "asc" } });
    expect(logs.map((l) => l.diff)).toEqual([
      { format: "csv", filters: {}, count: 1, truncated: false },
      { format: "csv", perLine: true, filters: {}, count: 1, truncated: false },
    ]);
  });

  it("is for admins only and validates the query", async () => {
    await vendeur.get(`${A}/export.xlsx`).expect(403);
    await request(app).get(`${A}/export.xlsx`).expect(401);
    await admin.get(`${A}/export.xlsx?status=PERDUE`).expect(400);
    await admin.get(`${A}/export.xlsx?from=06/12/2026`).expect(400);
    expect(await prisma.auditLog.count({ where: { action: "order.export" } })).toBe(0);
  });

  it(`stops at ${EXPORT_LIMIT} orders and says so`, async () => {
    const now = Date.now();
    await prisma.order.createMany({
      data: Array.from({ length: EXPORT_LIMIT + 1 }, (_, i) => ({
        number: `AP-T-${String(i).padStart(6, "0")}`, source: "WEB" as const, customerName: "Client test", phone: "0661000000", phoneNormalized: "+213661000000",
        deliveryMode: "HOME" as const, subtotalDa: 1000, totalDa: 1000, paymentMethod: "COD" as const, createdAt: new Date(now - i * 60_000),
      })),
    });
    const res = await xlsx(admin).expect(200);
    expect(res.headers["x-export-truncated"]).toBe("true");
    expect(res.headers["x-export-count"]).toBe(String(EXPORT_LIMIT));
    const summary = readXlsxRows(res.body as Buffer, { sheet: "Résumé" });
    expect(summary.find((r) => r[0] === "Commandes exportées")?.[1]).toBe(String(EXPORT_LIMIT));
    expect(summary.find((r) => r[0] === "Attention")?.[1]).toMatch(/^Fichier incomplet : 5\u202f001 commandes correspondent à ces filtres, seules les 5\u202f000 plus récentes/);
    // The oldest order is the one left out.
    const orders = readXlsxRows(res.body as Buffer, { sheet: "Commandes", maxRows: EXPORT_LIMIT + 2 });
    expect(orders[1]?.[0]).toBe("AP-T-000000");
    expect(orders.some((r) => r[0] === `AP-T-${String(EXPORT_LIMIT).padStart(6, "0")}`)).toBe(false);
    const csv = await admin.get(`${A}/export.csv`).expect(200);
    expect(csv.headers["x-export-truncated"]).toBe("true");
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "order.export" }, orderBy: { createdAt: "asc" } });
    expect(log.diff).toMatchObject({ format: "xlsx", count: EXPORT_LIMIT, truncated: true });
  });
});
