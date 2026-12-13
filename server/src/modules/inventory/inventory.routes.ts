import { Router, type RequestHandler } from "express";
import multer from "multer";
import { decodeText, parseCsv } from "../../lib/csv.js";
import { coded } from "../../lib/errors.js";
import { isZip, readXlsxRows, XlsxError } from "../../lib/xlsx.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { buildImportReport, REPORT_FILENAME } from "./import-report.js";
import { buildImportTemplate, TEMPLATE_FILENAME, XLSX_TYPE } from "./import-template.js";
import { importProducts } from "./import.service.js";
import { adjustSchema, importQuery, movementsQuery, openBottleSchema, poolAdjustSchema, stockListQuery, thresholdSchema, variantParam } from "./inventory.schema.js";
import * as inventory from "./inventory.service.js";

const CSV_TYPES = new Set(["text/csv", "text/plain", "application/vnd.ms-excel", "application/csv", "text/x-csv", "application/octet-stream"]);
const XLSX_TYPES = new Set([XLSX_TYPE, "application/octet-stream", "application/zip", "application/x-zip-compressed"]);
const WRONG_FILE = "Envoyez le modèle Excel (.xlsx) ou un fichier CSV (.csv)";

/**
 * One file, 1 MB max: the import model (.xlsx, a zip: « PK » magic bytes) or a CSV (text, no NUL
 * byte). Extension, declared type and content must agree; the declared type alone is not trusted.
 * The file becomes rows of cells in `res.locals.table`: the « Produits » sheet of a workbook
 * (or its first visible sheet), cell values only.
 */
const importUpload: RequestHandler = (req, res, next) => {
  multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1, fields: 5 } }).single("file")(req, res, (err: unknown) => {
    if (err) return next(err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE" ? coded(400, "IMPORT_TOO_BIG", "Fichier trop lourd (1 Mo max)", { max: "1 Mo" }) : coded(400, "IMPORT_FILE_TYPE", WRONG_FILE));
    const f = req.file;
    if (!f) return next(coded(400, "IMPORT_FILE_TYPE", WRONG_FILE));
    if (/\.xlsx$/i.test(f.originalname)) {
      if (!XLSX_TYPES.has(f.mimetype) || !isZip(f.buffer)) return next(coded(400, "IMPORT_FILE_TYPE", WRONG_FILE));
      try {
        res.locals.table = readXlsxRows(f.buffer, { sheet: "Produits", maxRows: 1001 });
      } catch (e) {
        if (e instanceof XlsxError) return next(coded(400, "XLSX_UNREADABLE", "Fichier Excel illisible : ouvrez-le dans Excel et enregistrez-le de nouveau au format .xlsx"));
        return next(e);
      }
      return next();
    }
    if (!CSV_TYPES.has(f.mimetype) || !/\.(csv|txt)$/i.test(f.originalname) || f.buffer.includes(0)) return next(coded(400, "IMPORT_FILE_TYPE", WRONG_FILE));
    res.locals.table = parseCsv(decodeText(f.buffer));
    next();
  });
};

export const stockRouter = Router();

stockRouter.get("/", requirePermission("stock:read"), validate({ query: stockListQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await inventory.list(req.query as never));
});

stockRouter.get("/movements", requirePermission("stock:read"), validate({ query: movementsQuery }), async (req, res) => {
  res.set("Cache-Control", "no-store").json(await inventory.movements(req.query as never));
});

stockRouter.post("/adjust", requirePermission("stock:write"), validate({ body: adjustSchema }), async (req, res) => {
  res.json(await inventory.adjustStock(actor(req), req.body, req.ip));
});

// D-082: open a full bottle for décants, and correct the ml left in it.
stockRouter.post("/open-bottle", requirePermission("stock:open"), validate({ body: openBottleSchema }), async (req, res) => {
  res.json(await inventory.openBottle(actor(req), req.body, req.ip));
});

stockRouter.post("/open-ml", requirePermission("stock:write"), validate({ body: poolAdjustSchema }), async (req, res) => {
  res.json(await inventory.adjustOpenMl(actor(req), req.body, req.ip));
});

stockRouter.patch("/:id", requirePermission("stock:write"), validate({ params: variantParam, body: thresholdSchema }), async (req, res) => {
  res.json(await inventory.setThreshold(actor(req), String(req.params.id), req.body.lowStockThreshold, req.ip));
});

// The import model, built from the live brands and categories (D-062). Same right as the import.
stockRouter.get("/import/template", requirePermission("catalog:write"), async (_req, res) => {
  const file = await buildImportTemplate();
  res
    .set({ "Content-Type": XLSX_TYPE, "Content-Disposition": `attachment; filename="${TEMPLATE_FILENAME}"`, "Cache-Control": "no-store" })
    .send(file);
});

// Creates products, so it needs catalogue rights (initial stock is recorded as a reception).
stockRouter.post("/import", requirePermission("catalog:write"), validate({ query: importQuery }), importUpload, async (req, res) => {
  const { dryRun } = req.query as unknown as { dryRun: "true" | "false" };
  res.json(await importProducts(actor(req), res.locals.table as string[][], dryRun === "true", req.ip));
});

// The file sent back with an « erreur » column (D-093). A dry run: nothing is written, so no audit row.
stockRouter.post("/import/report", requirePermission("catalog:write"), importUpload, async (req, res) => {
  const table = res.locals.table as string[][];
  const report = await importProducts(actor(req), table, true, req.ip);
  res
    .set({ "Content-Type": XLSX_TYPE, "Content-Disposition": `attachment; filename="${REPORT_FILENAME}"`, "Cache-Control": "no-store" })
    .send(buildImportReport(table, report));
});
