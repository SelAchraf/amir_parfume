import type { RequestHandler } from "express";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import { coded } from "../lib/errors.js";

const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const multerImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 10, fields: 10 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.has(file.mimetype)),
}).array("images", 10);

export type CheckedImage = { buffer: Buffer; ext: string; width: number; height: number };

/** Reads width/height from PNG / JPEG / WebP headers (enough for layout; Cloudinary reports exact values). */
export function imageSize(buf: Buffer, ext: string): { width: number; height: number } {
  if (ext === "png" && buf.length > 24) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (ext === "jpg") {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1] ?? 0;
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  if (ext === "webp" && buf.length > 30 && buf.toString("ascii", 12, 16) === "VP8X") {
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  return { width: 1000, height: 1250 };
}

/** multer (size, count, declared type) + magic-byte check: the declared MIME type is never trusted alone. */
export const imageUpload: RequestHandler = (req, res, next) => {
  multerImages(req, res, async (err: unknown) => {
    if (err) return next(err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE" ? coded(400, "IMAGE_TOO_BIG", "Image trop lourde (5 Mo max)", { max: "5 Mo" }) : coded(400, "IMAGE_INVALID", "Envoi invalide"));
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) return next(coded(400, "IMAGE_INVALID", "Aucune image valide (JPEG, PNG, WebP, AVIF)"));
    const checked: CheckedImage[] = [];
    for (const f of files) {
      const type = await fileTypeFromBuffer(f.buffer);
      const ext = type && ALLOWED.get(type.mime);
      if (!ext) return next(coded(400, "FILE_TYPE", `« ${f.originalname} » n’est pas une image valide`, { name: f.originalname }));
      checked.push({ buffer: f.buffer, ext, ...imageSize(f.buffer, ext) });
    }
    res.locals.images = checked;
    next();
  });
};
