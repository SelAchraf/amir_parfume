import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { cloudinaryOptions, cloudinarySettings } from "../../src/lib/cloudinary-config.js";

/**
 * Seed pictures live in client/public: demo placeholders in perfumes/ (800×1000), and the
 * Wikimedia Commons pictures of brands and notes in catalog/ (D-068, sizes in image-credits.json).
 */
const PUBLIC_DIR = resolve(import.meta.dirname, "../../../client/public");
const CREDITS = resolve(import.meta.dirname, "../seeds/image-credits.json");

export type SeedImage = { url: string; publicId: string | null; width: number; height: number };
export type SeedFolder = "products" | "categories" | "brands" | "notes";

const cache = new Map<string, SeedImage>();
let sizes: Record<string, { width: number; height: number }> | undefined;

/** A bare file name (« b4.png ») is a placeholder in perfumes/; anything else is relative to client/public. */
export function seedImagePath(file: string): string {
  return file.includes("/") ? file : `perfumes/${file}`;
}

function sizeOf(path: string): { width: number; height: number } {
  sizes ??= existsSync(CREDITS)
    ? (JSON.parse(readFileSync(CREDITS, "utf8")) as Record<string, { width: number; height: number }>)
    : {};
  return sizes[path] ?? { width: 800, height: 1000 };
}

/**
 * Returns a picture for a seed record. With Cloudinary configured (D-070), the file is uploaded once
 * to `<CLOUDINARY_FOLDER>/seed/<folder>/`
 * (stable public_id, so re-seeding does not duplicate it); otherwise the local path is used.
 */
export async function seedImage(file: string, folder: SeedFolder): Promise<SeedImage> {
  const path = seedImagePath(file);
  const settings = cloudinarySettings(process.env);
  const key = `${settings ? `cloud:${settings.folder}` : "local"}:${folder}/${path}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const local = resolve(PUBLIC_DIR, path);
  if (!existsSync(local)) throw new Error(`Seed image not found: ${local}`);

  let image: SeedImage = { url: `/${path}`, publicId: null, ...sizeOf(path) };
  if (settings) {
    cloudinary.config(cloudinaryOptions(settings));
    const publicId = `${settings.folder}/seed/${folder}/${basename(path).replace(/\.[a-z]+$/i, "")}`;
    const res = await cloudinary.uploader.upload(local, {
      public_id: publicId,
      overwrite: false,
      resource_type: "image",
    });
    image = { url: res.secure_url, publicId: res.public_id, width: res.width, height: res.height };
  }
  cache.set(key, image);
  return image;
}
