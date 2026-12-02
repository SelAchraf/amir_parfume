import { Router, type RequestHandler } from "express";
import multer from "multer";
import { decodeText } from "../../lib/csv.js";
import { badRequest } from "../../lib/errors.js";
import { actor, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { importProducts } from "./import.service.js";
import { adjustSchema, importQuery, movementsQuery, stockListQuery, thresholdSchema, variantParam } from "./inventory.schema.js";
import * as inventory from "./inventory.service.js";

const CSV_TYPES = new Set(["text/csv", "text/plain", "application/vnd.ms-excel", "application/csv", "text/x-csv", "application/octet-stream"]);

/** One CSV file, 1 MB max, must be text (no NUL bytes): the declared type alone is not trusted. */
const csvUpload: RequestHandler = (req, res, next) => {
  multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1, fields: 5 } }).single("file")(req, res, (err: unknown) => {
    if (err) return next(badRequest(err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE" ? "Fichier trop lourd (1 Mo max)" : "Envoi invalide"));
    const f = req.file;
    if (!f || !CSV_TYPES.has(f.mimetype) || !/\.(csv|txt)$/i.test(f.originalname) || f.buffer.includes(0)) {
      return next(badRequest("Envoyez un fichier CSV (.csv)"));
    }
    res.locals.csv = decodeText(f.buffer);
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

stockRouter.patch("/:id", requirePermission("stock:write"), validate({ params: variantParam, body: thresholdSchema }), async (req, res) => {
  res.json(await inventory.setThreshold(actor(req), String(req.params.id), req.body.lowStockThreshold, req.ip));
});

// Creates products, so it needs catalogue rights (initial stock is recorded as a reception).
stockRouter.post("/import", requirePermission("catalog:write"), validate({ query: importQuery }), csvUpload, async (req, res) => {
  const { dryRun } = req.query as unknown as { dryRun: "true" | "false" };
  res.json(await importProducts(actor(req), res.locals.csv as string, dryRun === "true", req.ip));
});
