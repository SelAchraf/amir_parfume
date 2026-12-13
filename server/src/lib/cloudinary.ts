import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { env } from "../config/env.js";
import { cloudinaryOptions, cloudinarySettings } from "./cloudinary-config.js";
import { AppError } from "./errors.js";

export type StoredImage = { url: string; publicId: string | null; width: number; height: number };

/** Dev-only fallback: files land in the web app's public folder, never served by the API (SECURITY.md). */
const DEV_UPLOAD_DIR =
  env.NODE_ENV === "test" ? resolve(tmpdir(), "amir-test-uploads") : resolve(import.meta.dirname, "../../../client/public/uploads");

const settings = cloudinarySettings(env);
if (settings) cloudinary.config(cloudinaryOptions(settings));

export const cloudinaryEnabled = () => settings !== null;

/** One picture of at most 5 MB: 30 s is generous on the VPS link, and short enough not to hold a request forever. */
const UPLOAD_TIMEOUT_MS = 30_000;

/**
 * Signed upload (API secret server-side). Cloudinary re-encodes the image; we keep publicId + size.
 * `dims` is required for the dev fallback, which cannot measure images itself.
 */
export async function storeImage(buffer: Buffer, folder: string, ext: string, dims: { width: number; height: number }): Promise<StoredImage> {
  if (cloudinaryEnabled()) {
    const res = await new Promise<UploadApiResponse>((ok, fail) => {
      cloudinary.uploader
        .upload_stream({ folder: `${settings?.folder}/${folder}`, asset_folder: `${settings?.folder}/${folder}`, resource_type: "image", overwrite: false, unique_filename: true, timeout: UPLOAD_TIMEOUT_MS }, (err, out) =>
          // Cloudinary down, slow or refusing: a retryable 502 with a code, the cause kept for the log (audit E5).
          err || !out ? fail(Object.assign(new AppError(502, "UPLOAD_FAILED", "Envoi de l’image impossible pour le moment, réessayez"), { cause: err })) : ok(out),
        )
        .end(buffer);
    });
    return { url: res.secure_url, publicId: res.public_id, width: res.width, height: res.height };
  }
  if (env.NODE_ENV === "production") throw new AppError(503, "UPLOAD_UNAVAILABLE", "Stockage d’images non configuré");
  const dir = resolve(DEV_UPLOAD_DIR, folder);
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(resolve(dir, name), buffer);
  return { url: `/uploads/${folder}/${name}`, publicId: null, width: dims.width, height: dims.height };
}

export async function deleteImage(img: { url: string; publicId: string | null }) {
  try {
    if (img.publicId && cloudinaryEnabled()) await cloudinary.uploader.destroy(img.publicId);
    else if (img.url.startsWith("/uploads/") && env.NODE_ENV !== "production") await unlink(resolve(DEV_UPLOAD_DIR, img.url.slice("/uploads/".length)));
  } catch {
    // Best effort: a missing remote file must not block deleting the record.
  }
}
