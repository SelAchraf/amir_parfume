import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { v2 as cloudinary } from "cloudinary";

/** Demo/placeholder pictures live in client/public/perfumes (800×1000). */
const PUBLIC_DIR = resolve(import.meta.dirname, "../../../client/public");

export type SeedImage = { url: string; publicId: string | null; width: number; height: number };

const cache = new Map<string, SeedImage>();

/**
 * Returns a picture for a seed record. With CLOUDINARY_URL set, the file is uploaded once
 * (stable public_id, so re-seeding does not duplicate it); otherwise the local /perfumes path is used.
 */
export async function seedImage(
  file: string,
  folder: "products" | "categories" | "brands",
): Promise<SeedImage> {
  const key = `${folder}/${file}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const local = resolve(PUBLIC_DIR, "perfumes", file);
  if (!existsSync(local)) throw new Error(`Seed image not found: ${local}`);

  let image: SeedImage = { url: `/perfumes/${file}`, publicId: null, width: 800, height: 1000 };
  if (process.env.CLOUDINARY_URL) {
    const publicId = `amir/seed/${folder}/${file.replace(/\.[a-z]+$/i, "")}`;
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
