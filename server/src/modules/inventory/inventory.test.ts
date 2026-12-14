import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Response } from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { invalidateCache } from "../../lib/cache.js";
import { prisma } from "../../lib/prisma.js";
import { packXlsx, readXlsxRows } from "../../lib/xlsx.js";
import { resetDb } from "../../test/db.js";
import { seedStore } from "../../test/catalog-fixture.js";
import { loginAs, type Session } from "../../test/admin-session.js";

const app = createApp();
let fx: Awaited<ReturnType<typeof seedStore>>;
let admin: Session;
let vendeur: Session;
let kh100: string;
const S = "/api/v1/admin/stock";

beforeEach(async () => {
  await resetDb();
  invalidateCache();
  fx = await seedStore();
  admin = await loginAs(app, "ADMIN");
  vendeur = await loginAs(app, "VENDEUR");
  kh100 = fx.khamrah.variants.find((v) => v.sku === "KH-100")!.id;
});

describe("stock", () => {
  it("lists variants with availability, low-stock and search filters", async () => {
    const all = await vendeur.get(S).expect(200);
    expect(all.body.counts).toMatchObject({ all: 5, units: 18 });
    const low = await vendeur.get(`${S}?filter=low`).expect(200);
    expect(low.body.items.map((v: { sku: string }) => v.sku).sort()).toEqual(["AV-100", "KH-10"]);
    const found = await vendeur.get(`${S}?q=khamrah`).expect(200);
    expect(found.body.items).toHaveLength(2);
    expect(found.body.items[0]).toMatchObject({ label: expect.stringMatching(/EDP/), available: expect.any(Number) });
  });

  it("records receptions, breakage and counts as movements, never below reserved units", async () => {
    await vendeur.post(`${S}/adjust`, { variantId: kh100, reason: "RECEPTION", quantity: 3 }).expect(403);
    expect((await admin.post(`${S}/adjust`, { variantId: kh100, reason: "RECEPTION", quantity: 3, note: "Arrivage" }).expect(200)).body).toMatchObject({ stock: 8, delta: 3 });
    await prisma.variant.update({ where: { id: kh100 }, data: { reserved: 6 } });
    await admin.post(`${S}/adjust`, { variantId: kh100, reason: "CASSE", quantity: 3 }).expect(409);
    expect((await admin.post(`${S}/adjust`, { variantId: kh100, reason: "CASSE", quantity: 2 }).expect(200)).body).toMatchObject({ stock: 6, available: 0 });
    expect((await admin.post(`${S}/adjust`, { variantId: kh100, reason: "INVENTAIRE", counted: 7 }).expect(200)).body).toMatchObject({ stock: 7, delta: 1 });
    await admin.post(`${S}/adjust`, { variantId: kh100, reason: "INVENTAIRE", counted: 2 }).expect(409);

    const moves = await vendeur.get(`${S}/movements?variantId=${kh100}`).expect(200);
    expect(moves.body.items.map((m: { reason: string; delta: number }) => [m.reason, m.delta])).toEqual([["INVENTAIRE", 1], ["CASSE", -2], ["RECEPTION", 3]]);
    expect(moves.body.items[2]).toMatchObject({ note: "Arrivage", user: { name: "ADMIN" } });
    await admin.patch(`${S}/${kh100}`, { lowStockThreshold: 4 }).expect(200);
  });
});

const csv = (text: string, dryRun: boolean, s: Session = admin) =>
  s.agent.post(`${S}/import?dryRun=${dryRun}`).set("X-CSRF-Token", s.csrf).attach("file", Buffer.from(text, "utf8"), { filename: "produits.csv", contentType: "text/csv" });
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const xlsx = (file: Buffer, dryRun: boolean, filename = "modele-import-produits.xlsx", contentType = XLSX) =>
  admin.agent.post(`${S}/import?dryRun=${dryRun}`).set("X-CSRF-Token", admin.csrf).attach("file", file, { filename, contentType });

/** Collects a binary body (supertest only buffers text and JSON by default). */
const binary = (res: Response, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on("data", (c: Buffer) => chunks.push(c));
  res.on("end", () => done(null, Buffer.concat(chunks)));
};
const downloadTemplate = async () => (await admin.get(`${S}/import/template`).buffer(true).parse(binary).expect(200)).body as Buffer;
const unzip = (buf: Buffer) => Object.fromEntries(Object.entries(unzipSync(buf)).map(([k, v]) => [k, strFromU8(v)]));

/** Fills rows of the model's « Produits » sheet the way Excel would (inline strings, numbers), keeping the styles. */
function fillTemplate(template: Buffer, rows: Record<number, (string | number)[]>): Buffer {
  const parts = unzip(template);
  let sheet = parts["xl/worksheets/sheet2.xml"]!;
  for (const [r, values] of Object.entries(rows)) {
    const cells = values.map((v, i) => {
      const ref = `${String.fromCharCode(65 + i)}${r}`;
      if (v === "") return `<c r="${ref}" s="1"/>`;
      return typeof v === "number" ? `<c r="${ref}" s="1"><v>${v}</v></c>` : `<c r="${ref}" s="1" t="inlineStr"><is><t>${v}</t></is></c>`;
    });
    sheet = sheet.replace(new RegExp(`<row r="${r}">[\\s\\S]*?</row>`), `<row r="${r}">${cells.join("")}</row>`);
  }
  parts["xl/worksheets/sheet2.xml"] = sheet;
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)]))));
}

const GOOD = [
  "marque;nom;nom_ar;categorie;genre;concentration;contenance;unite;prix;prix_barre;stock;seuil;codes_barres;inspire_de;description;description_ar;statut",
  "Armaf;Club de Nuit Intense;كلوب دي نوي;Orientaux;Homme;EDT;105;ml;5 900;;4;2;2000000000107;Aventus — Creed;Boisé fumé.;;en ligne",
  "Armaf;Club de Nuit Intense;;Orientaux;Homme;EDT;10;ml;900;;6;;;;;;",
  "Lattafa;Khamrah;;Orientaux;Mixte;EDP;100;ml;6900;;1;;;;;;",
  "Ard Al Zaafaran;Bakhoor Oud;;orientaux;mixte;;50;g;1500;;10;;;;;;",
].join("\n");
const addBrands = (...names: string[]) => prisma.brand.createMany({ data: names.map((name) => ({ name, slug: name.toLowerCase().replace(/\s+/g, "-") })) });

describe("CSV import", () => {
  it("previews, then creates new products with their stock movements and skips existing ones", async () => {
    await addBrands("Armaf", "Ard Al Zaafaran");
    const preview = await csv(GOOD, true).expect(200);
    expect(preview.body).toMatchObject({ rows: 4, examples: 0, committed: false, created: 0, errors: [] });
    expect(preview.body).not.toHaveProperty("newBrands");
    expect(preview.body.products.map((p: { name: string; action: string; variants: number }) => [p.name, p.action, p.variants])).toEqual([
      ["Club de Nuit Intense", "create", 2], ["Khamrah", "skip", 1], ["Bakhoor Oud", "create", 1],
    ]);
    expect(await prisma.product.count()).toBe(4);

    const done = await csv(GOOD, false).expect(200);
    expect(done.body).toMatchObject({ committed: true, created: 2 });
    const club = await prisma.product.findFirstOrThrow({ where: { nameFr: "Club de Nuit Intense" }, include: { variants: { include: { barcodes: true } }, brand: true } });
    expect(club).toMatchObject({ status: "ACTIVE", gender: "HOMME", nameAr: "كلوب دي نوي", inspiredByName: "Aventus — Creed", brand: { name: "Armaf" } });
    expect(club.variants.map((v) => [Number(v.size), v.priceDa, v.stock])).toEqual([[105, 5900, 4], [10, 900, 6]]);
    expect(club.variants[0]!.barcodes[0]!.code).toBe("2000000000107");
    expect(await prisma.stockMovement.count({ where: { variant: { productId: club.id }, reason: "RECEPTION" } })).toBe(2);
    const bakhoor = await prisma.product.findFirstOrThrow({ where: { nameFr: "Bakhoor Oud" }, include: { variants: true } });
    expect(bakhoor).toMatchObject({ status: "DRAFT", variants: [{ concentration: null, sizeUnit: "G" }] });

    // Second run: everything already exists.
    expect((await csv(GOOD, false).expect(200)).body).toMatchObject({ created: 0, committed: false });
  });

  it("reports errors per line and writes nothing", async () => {
    await addBrands("Armaf");
    const bad = [
      "marque;nom;categorie;genre;contenance;prix;codes_barres",
      "Armaf;A;Inconnue;Homme;100;5000;",
      "Armaf;B;Orientaux;Robot;100;5000;",
      "Armaf;C;Orientaux;Homme;100;50,5;",
      "Armaf;D;Orientaux;Homme;100;5000;123456789",
      "Armaf;E;Orientaux;Homme;100;5000;123456789",
    ].join("\n");
    const res = await csv(bad, false).expect(200);
    expect(res.body.committed).toBe(false);
    expect(res.body.errors.map((e: { line: number }) => e.line)).toEqual([2, 3, 4, 6]);
    expect(await prisma.product.count()).toBe(4);
    expect((await csv("nom;prix\nX;1", true).expect(200)).body.errors[0].message).toMatch(/Colonnes obligatoires/);
    await csv(GOOD, true, vendeur).expect(403);
    await admin.agent.post(`${S}/import`).set("X-CSRF-Token", admin.csrf).attach("file", Buffer.from([0, 1, 2]), { filename: "x.csv", contentType: "text/csv" }).expect(400);
  });

  it("sends the file back with an « erreur » column that a re-import ignores (D-093)", async () => {
    await addBrands("Armaf");
    const bad = [
      "marque;nom;categorie;genre;contenance;prix;codes_barres",
      "Armaf;A;Inconnue;Homme;100;5000;",
      "Armaf;C;Orientaux;Homme;100;5000;0012345",
      "Armaf;D;Orientaux;Homme;100;50,5;",
    ].join("\n");
    const report = (text: string, s: Session = admin) =>
      s.agent.post(`${S}/import/report`).set("X-CSRF-Token", s.csrf).attach("file", Buffer.from(text, "utf8"), { filename: "produits.csv", contentType: "text/csv" }).buffer(true).parse(binary);
    const res = await report(bad).expect(200);
    expect(res.headers["content-type"]).toContain("spreadsheetml");
    expect(res.headers["content-disposition"]).toContain("import-erreurs.xlsx");
    const rows = readXlsxRows(res.body as Buffer, { sheet: "Produits" });
    expect(rows[0]).toEqual(["erreur", "marque", "nom", "categorie", "genre", "contenance", "prix", "codes_barres"]);
    // Rows keep their line number; a good line has no message; a barcode keeps its leading zeros.
    expect(rows[1]![0]).toMatch(/Inconnue/);
    expect([rows[2]![0], rows[2]!.at(-1)]).toEqual(["", "0012345"]);
    expect(rows[3]![0]).toMatch(/entiers/);
    const list = readXlsxRows(res.body as Buffer, { sheet: "Erreurs" });
    expect(list.slice(1).map((r) => r[0])).toEqual(["2", "4"]);
    expect(await prisma.product.count()).toBe(4);

    // The same file, imported as it came back: the « erreur » column is ignored, the same lines are refused.
    const again = await xlsx(res.body as Buffer, true, "import-erreurs.xlsx").expect(200);
    expect(again.body.errors.map((e: { line: number }) => e.line)).toEqual([2, 4]);

    await report(bad, vendeur).expect(403);
  });

  it("refuses the same size twice for one product, on the second line (D-092)", async () => {
    await addBrands("Armaf");
    const twice = [
      "marque;nom;categorie;genre;concentration;contenance;prix",
      "Armaf;Club de Nuit Intense;Orientaux;Homme;EDT;105;5900",
      "Armaf;Club de Nuit Intense;Orientaux;Homme;EDT;105;6100",
    ].join("\n");
    const res = await csv(twice, true).expect(200);
    expect(res.body.errors).toEqual([expect.objectContaining({ line: 3, message: expect.stringMatching(/contenance|taille/i) })]);
  });

  it("reports « inspire_de » on a category that does not allow it as a row error (D-061)", async () => {
    await addBrands("Armaf");
    const text = [
      "marque;nom;categorie;genre;contenance;prix;inspire_de",
      "Armaf;Club;Orientaux;Homme;100;5000;Aventus — Creed",
      "Creed;Viking;Niche;Homme;100;50000;Sauvage — Dior",
      "Creed;Silver;Niche;Homme;100;50000;",
    ].join("\n");
    const res = await csv(text, false).expect(200);
    expect(res.body).toMatchObject({ committed: false, errors: [{ line: 3, message: expect.stringMatching(/« Inspiré de » n’est disponible/) }] });
    expect(await prisma.product.count()).toBe(4);
  });

  it("creates nothing that does not exist: unknown brand, category, gender, concentration, unit or status is a line error (D-062)", async () => {
    const brands = await prisma.brand.count();
    const text = [
      "marque;nom;categorie;genre;concentration;contenance;unite;prix;statut",
      "Inconnue;A;orientaux;homme;EDP;100;ml;5000;",
      "Lattafa;B;Inconnue;homme;EDP;100;ml;5000;",
      "Lattafa;C;orientaux;robot;EDP;100;ml;5000;",
      "Lattafa;D;orientaux;constructor;EDP;100;ml;5000;",
      "Lattafa;E;orientaux;homme;Eau de vie;100;ml;5000;",
      "Lattafa;F;orientaux;homme;__proto__;100;ml;5000;",
      "Lattafa;G;orientaux;homme;EDP;100;litre;5000;",
      "Lattafa;H;orientaux;homme;EDP;100;ml;5000;publié partout",
      "Lattafa;I;orientaux;homme;EDP;100;ml;5000;constructor",
      "Lattafa;J;orientaux;homme;;50;;5000;",
    ].join("\n");
    const res = await csv(text, false).expect(200);
    expect(res.body.committed).toBe(false);
    expect(res.body.errors).toEqual([
      { line: 2, message: "Marque « Inconnue » inconnue : créez-la d’abord dans Catalogue › Marques" },
      { line: 3, message: expect.stringMatching(/^Catégorie « Inconnue » inconnue/) },
      { line: 4, message: expect.stringMatching(/^Genre « robot » inconnu/) },
      { line: 5, message: expect.stringMatching(/^Genre « constructor » inconnu/) },
      { line: 6, message: "Concentration « Eau de vie » inconnue" },
      { line: 7, message: "Concentration « __proto__ » inconnue" },
      { line: 8, message: expect.stringMatching(/^Unité « litre » inconnue/) },
      { line: 9, message: expect.stringMatching(/^Statut « publié partout » inconnu/) },
      { line: 10, message: expect.stringMatching(/^Statut « constructor » inconnu/) },
    ]);
    // Line 11 is valid: an empty unit means ml, an empty status brouillon, no concentration is allowed (bakhoor).
    expect(res.body.products).toContainEqual(expect.objectContaining({ name: "J", action: "create" }));
    expect(await prisma.brand.count()).toBe(brands);
    expect(await prisma.product.count()).toBe(4);
  });
});

describe("import model (xlsx)", () => {
  it("is a styled workbook built from the live brands and categories", async () => {
    await addBrands("Zeta Parfums");
    await prisma.category.create({ data: { slug: "bakhoor", nameFr: "Bakhoor", nameAr: "بخور" } });
    const res = await admin.get(`${S}/import/template`).buffer(true).parse(binary).expect(200);
    expect(res.headers["content-type"]).toContain(XLSX);
    expect(res.headers["content-disposition"]).toBe('attachment; filename="modele-import-produits.xlsx"');
    const parts = unzip(res.body as Buffer);

    const workbook = parts["xl/workbook.xml"]!;
    expect([...workbook.matchAll(/<sheet name="([^"]+)"[^>]*\/>/g)].map((m) => [m[1], /state="(\w+)"/.exec(m[0])?.[1] ?? "visible"])).toEqual([
      ["Mode d’emploi", "visible"], ["Produits", "visible"], ["Listes", "veryHidden"],
    ]);
    expect(workbook).toContain('<definedName name="liste_marque">Listes!$A$2:$A$4</definedName>');
    expect(parts["docProps/core.xml"]).toContain("<dc:creator>Amir Parfume</dc:creator>");

    // « Listes »: current brands and categories, sorted.
    const listes = parts["xl/worksheets/sheet3.xml"]!;
    const column = (letter: string) => [...listes.matchAll(new RegExp(`<c r="${letter}(\\d+)"[^>]*><is><t[^>]*>([^<]*)</t>`, "g"))].map((m) => m[2]);
    expect(column("A")).toEqual(["marque", "Creed", "Lattafa", "Zeta Parfums"]);
    expect(column("B")).toEqual(["categorie", "bakhoor", "niche", "orientaux"]);
    expect(column("C")).toEqual(["genre", "homme", "femme", "mixte"]);
    expect(column("D")).toEqual(["concentration", "Extrait de parfum", "Parfum", "Eau de parfum", "Eau de toilette", "Eau de cologne", "Huile parfumée", "Brume parfumée"]);
    expect(column("F")).toEqual(["statut", "brouillon", "en ligne"]);

    // « Produits »: header, frozen panes, filter, validation, formats, notes.
    const produits = parts["xl/worksheets/sheet2.xml"]!;
    expect(produits).toContain('<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>');
    expect(produits).toContain('<autoFilter ref="A1:Q1001"/>');
    expect(produits).toMatch(/<dataValidation type="list" errorStyle="stop"[^>]*showErrorMessage="1"[^>]*sqref="A2:A1001"><formula1>liste_marque<\/formula1>/);
    expect(produits).toMatch(/<dataValidation type="whole" errorStyle="stop" operator="greaterThanOrEqual"[^>]*sqref="I2:I1001"><formula1>1<\/formula1>/);
    for (const c of ["D", "E", "F", "H", "Q"]) expect(produits).toMatch(new RegExp(`type="list"[^>]*sqref="${c}2:${c}1001"`));
    const header = /<row r="1" ht="28" customHeight="1">(.*?)<\/row>/.exec(produits)![1]!;
    expect([...header.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1])).toEqual([
      "marque *", "nom *", "nom_ar", "categorie *", "genre *", "concentration", "contenance *", "unite", "prix *", "prix_barre", "stock", "seuil", "codes_barres", "inspire_de", "description", "description_ar", "statut",
    ]);
    expect([...produits.matchAll(/<row r="(\d+)"/g)].at(-1)![1]).toBe("1001");

    const styles = parts["xl/styles.xml"]!;
    const xfs = [.../<cellXfs[^>]*>(.*)<\/cellXfs>/s.exec(styles)![1]!.matchAll(/<xf [^>]*?(?:\/>|>.*?<\/xf>)/g)].map((m) => m[0]);
    const fonts = [.../<fonts[^>]*>(.*)<\/fonts>/s.exec(styles)![1]!.matchAll(/<font>(.*?)<\/font>/g)].map((m) => m[1]!);
    const fills = [.../<fills[^>]*>(.*)<\/fills>/s.exec(styles)![1]!.matchAll(/<fill>(.*?)<\/fill>/g)].map((m) => m[1]!);
    const styleOf = (ref: string) => {
      const s = Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(produits)![1]);
      const xf = xfs[s]!;
      const attr = (n: string) => Number(new RegExp(`${n}="(\\d+)"`).exec(xf)![1]);
      return { xf, font: fonts[attr("fontId")]!, fill: fills[attr("fillId")]!, numFmt: attr("numFmtId") };
    };
    expect(styleOf("A1")).toMatchObject({ font: expect.stringMatching(/<b\/>.*FFFFFBF8/), fill: expect.stringContaining("FF8C3A50") });
    expect(styleOf("A1").xf).toMatch(/vertical="center" indent="1"/);
    expect(styleOf("A5").fill).toContain("FFF5E7EA"); // drop-down column
    expect(styleOf("B5").fill).toContain("FFFFFBF8"); // free text
    expect(styleOf("I5").numFmt).toBe(3); // prix: #,##0
    expect(styleOf("M5").numFmt).toBe(49); // codes_barres: text
    expect(styleOf("P5").xf).toContain('readingOrder="2"');
    expect(styleOf("A2")).toMatchObject({ font: expect.stringMatching(/<i\/>.*FF6E5C62/), fill: expect.stringContaining("FFEFE3DD") });
    expect([...parts["xl/comments1.xml"]!.matchAll(/<comment ref="([A-Z]+1)"/g)]).toHaveLength(17);
    expect(parts["xl/worksheets/sheet1.xml"]).toContain('showGridLines="0" tabSelected="1"');

    await vendeur.get(`${S}/import/template`).expect(403);
  });

  it("imports the downloaded model once filled, skipping its untouched example rows", async () => {
    await addBrands("Armaf");
    const filled = fillTemplate(await downloadTemplate(), {
      6: ["Armaf", "Club de Nuit Intense", "كلوب دي نوي", "orientaux", "homme", "Eau de toilette", 105, "ml", 5900, "", 4, 2, "2000000000107", "Aventus — Creed", "Boisé fumé.", "", "en ligne"],
      7: ["Armaf", "Club de Nuit Intense", "", "orientaux", "homme", "Eau de toilette", 10, "ml", 900, "", 6],
    });
    const preview = await xlsx(filled, true).expect(200);
    expect(preview.body).toMatchObject({ rows: 2, examples: 2, errors: [], products: [{ name: "Club de Nuit Intense", lines: [6, 7], variants: 2, action: "create" }] });

    const done = await xlsx(filled, false).expect(200);
    expect(done.body).toMatchObject({ committed: true, created: 1 });
    const club = await prisma.product.findFirstOrThrow({ where: { nameFr: "Club de Nuit Intense" }, include: { variants: { include: { barcodes: true } } } });
    expect(club).toMatchObject({ status: "ACTIVE", gender: "HOMME", nameAr: "كلوب دي نوي" });
    expect(club.variants.map((v) => [Number(v.size), v.priceDa, v.stock, v.concentration])).toEqual([[105, 5900, 4, "EDT"], [10, 900, 6, "EDT"]]);
    expect(club.variants[0]!.barcodes[0]!.code).toBe("2000000000107");

    // An edited example row is a real row.
    const edited = fillTemplate(await downloadTemplate(), { 3: ["Lattafa", "Khamrah", "", "orientaux", "mixte", "Eau de parfum", 30, "ml", 3000, "", 8, "", "", "", "", "", "brouillon"] });
    expect((await xlsx(edited, true).expect(200)).body).toMatchObject({ rows: 1, examples: 1, products: [{ name: "Khamrah", action: "skip" }] });
  });

  it("reads an Excel-saved workbook: shared strings, numbers, first visible sheet, line numbers kept", async () => {
    const shared = ["marque *", "nom *", "categorie *", "genre *", "contenance *", "prix *", "codes_barres", "Lattafa", "Oud Mood", "orientaux", "mixte", "Inconnue"];
    const s = (i: number) => `t="s"><v>${i}</v>`;
    const sheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1"><c r="A1" ${s(0)}</c><c r="B1" ${s(1)}</c><c r="C1" ${s(2)}</c><c r="D1" ${s(3)}</c><c r="E1" ${s(4)}</c><c r="F1" ${s(5)}</c><c r="G1" ${s(6)}</c></row>
<row r="2"><c r="A2" ${s(7)}</c><c r="B2" ${s(8)}</c><c r="C2" ${s(9)}</c><c r="D2" ${s(10)}</c><c r="E2"><v>100</v></c><c r="F2"><f>5000+500</f><v>5500</v></c><c r="G2"><v>6.291108730516E+12</v></c></row>
<row r="3" s="4" customFormat="1"><c r="A3" s="4"/><c r="B3" s="4"/></row>
<row r="5"><c r="A5" ${s(11)}</c><c r="B5" ${s(8)}</c><c r="C5" ${s(9)}</c><c r="D5" ${s(10)}</c><c r="E5"><v>50</v></c><c r="F5"><v>3000</v></c></row>
</sheetData></worksheet>`;
    const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const file = packXlsx({
      "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`,
      "xl/workbook.xml": `<workbook xmlns:r="${R}"><sheets><sheet name="Cachée" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Feuil1" sheetId="2" r:id="rId2"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
      "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>rien</t></is></c></row></sheetData></worksheet>`,
      "xl/worksheets/sheet2.xml": sheet,
      "xl/sharedStrings.xml": `<sst>${shared.map((t) => `<si><t>${t.replace("&", "&amp;")}</t></si>`).join("")}</sst>`,
    });
    const res = await xlsx(file, true, "Classeur1.xlsx").expect(200);
    expect(res.body).toMatchObject({ rows: 2, errors: [{ line: 5, message: expect.stringMatching(/^Marque « Inconnue » inconnue/) }] });
    expect(res.body.products).toEqual([{ brand: "Lattafa", name: "Oud Mood", lines: [2], variants: 1, action: "create" }]);
    await addBrands("Inconnue");
    await xlsx(file, false, "Classeur1.xlsx").expect(200);
    const oud = await prisma.product.findFirstOrThrow({ where: { nameFr: "Oud Mood" }, include: { variants: { include: { barcodes: true } } } });
    expect(oud.variants[0]).toMatchObject({ priceDa: 5500, barcodes: [{ code: "6291108730516" }] });
  });

  it("refuses files that are not what they claim to be", async () => {
    const text = Buffer.from("marque;nom\nA;B");
    expect((await xlsx(text, true).expect(400)).body.error.message).toMatch(/\.xlsx\) ou un fichier CSV/);
    expect((await xlsx(Buffer.from(zipSync({ "hello.txt": strToU8("hi") })), true).expect(400)).body.error.message).toMatch(/Fichier Excel illisible/);
    await xlsx(await downloadTemplate(), true, "modele.xlsx", "image/png").expect(400);
    await xlsx(await downloadTemplate(), true, "modele.pdf").expect(400);
  });
});

describe("an import that stops partway (server audit B5)", () => {
  it("says why the line was refused, not only where", async () => {
    await addBrands("Armaf", "Ard Al Zaafaran");
    // Stands in for any refusal that appears between the check and the write.
    await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION refuse_bakhoor() RETURNS trigger AS $$ BEGIN IF NEW."nameFr" = 'Bakhoor Oud' THEN RAISE EXCEPTION 'refused' USING ERRCODE = 'check_violation'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER refuse_bakhoor BEFORE INSERT ON "products" FOR EACH ROW EXECUTE FUNCTION refuse_bakhoor()`);
    try {
      const res = await csv(GOOD, false).expect(409);
      expect(res.body.error.code).toBe("IMPORT_PARTIAL");
      expect(res.body.error.message).toContain("Opération refusée");
      expect(res.body.error.fields[0].params).toMatchObject({ line: 5, created: 1, reason: "CONSTRAINT" });
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER refuse_bakhoor ON "products"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION refuse_bakhoor()`);
    }
  });
});
