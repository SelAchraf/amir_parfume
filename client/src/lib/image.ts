/**
 * Image URLs. Cloudinary assets get f_auto,q_auto + width transforms; local paths
 * (demo placeholders under /perfumes) are returned unchanged.
 */
export const IMAGE_WIDTHS = [320, 480, 768, 1080, 1440] as const;

const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export function imageUrl(src: string, width?: number): string {
  const m = CLOUDINARY.exec(src);
  if (!m) return src;
  const t = ["f_auto", "q_auto", "c_limit", width ? `w_${width}` : null].filter(Boolean).join(",");
  return `${m[1]}${t}/${m[2]}`;
}

/** srcset for responsive <img>; undefined for local images (single file). */
export function imageSrcSet(
  src: string,
  widths: readonly number[] = IMAGE_WIDTHS,
): string | undefined {
  if (!CLOUDINARY.test(src)) return undefined;
  return widths.map((w) => `${imageUrl(src, w)} ${w}w`).join(", ");
}

/** Tiny blurred preview used as a placeholder while the real image loads. */
export function blurPlaceholder(src: string): string | undefined {
  const m = CLOUDINARY.exec(src);
  return m ? `${m[1]}e_blur:1000,q_1,w_24,f_auto/${m[2]}` : undefined;
}
