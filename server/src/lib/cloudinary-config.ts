/**
 * Cloudinary account and root folder, from the environment (D-070):
 *   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_FOLDER.
 * The older single CLOUDINARY_URL (cloudinary://<key>:<secret>@<cloud>) is still accepted.
 * Every picture of the site goes under the folder: admin uploads in `<folder>/<kind>/…`,
 * seed pictures in `<folder>/seed/<kind>/…`.
 */
export type CloudinarySettings = { cloudName: string; apiKey: string; apiSecret: string; folder: string };
type Source = Partial<
  Record<"CLOUDINARY_CLOUD_NAME" | "CLOUDINARY_API_KEY" | "CLOUDINARY_API_SECRET" | "CLOUDINARY_FOLDER" | "CLOUDINARY_URL", string | undefined>
>;

export const DEFAULT_CLOUDINARY_FOLDER = "amir_parfume";
/** Folder names: letters, digits, `_` and `-`, optionally nested with `/`. */
export const CLOUDINARY_FOLDER_PATTERN = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;
const PARTS = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"] as const;

/** Variables of the three-part form that are set while others are missing (empty = not set). */
export function missingCloudinaryParts(source: Source): string[] {
  const set = PARTS.filter((k) => source[k]?.trim());
  return set.length === 0 || set.length === PARTS.length ? [] : PARTS.filter((k) => !source[k]?.trim());
}

export function cloudinaryFolder(source: Source): string {
  const folder = source.CLOUDINARY_FOLDER?.trim().replace(/^\/+|\/+$/g, "");
  return folder || DEFAULT_CLOUDINARY_FOLDER;
}

/** The account to use, or null when none is configured (dev fallback to local files). */
export function cloudinarySettings(source: Source): CloudinarySettings | null {
  const folder = cloudinaryFolder(source);
  const [cloudName, apiKey, apiSecret] = PARTS.map((k) => source[k]?.trim() ?? "");
  if (cloudName && apiKey && apiSecret) return { cloudName, apiKey, apiSecret, folder };
  const url = source.CLOUDINARY_URL?.trim();
  if (!url) return null;
  const [, key, secret, cloud] = /^cloudinary:\/\/([^:@/]+):([^@/]+)@([^/?#]+)$/.exec(url) ?? [];
  if (!key || !secret || !cloud) return null;
  return { apiKey: decodeURIComponent(key), apiSecret: decodeURIComponent(secret), cloudName: cloud, folder };
}

/** SDK options for the account (both forms of the environment end up here). */
export function cloudinaryOptions(settings: CloudinarySettings) {
  return { cloud_name: settings.cloudName, api_key: settings.apiKey, api_secret: settings.apiSecret, secure: true };
}

/**
 * True when a stored public id was placed by the seed (`…/seed/<kind>/…`), in this folder or an
 * older one such as the pre-D-070 `amir/seed/`. The seed may upload it again to put it in
 * `<folder>/seed/<kind>` and in the matching Media Library folder. Staff uploads never match.
 */
export function isSeedPicture(publicId: string): boolean {
  return /(^|\/)seed\/(products|categories|brands|notes)\/[^/]+$/.test(publicId);
}
