/**
 * Image URLs (D-072). Storefront pictures go through a named preset: one shape, one crop and the widths that
 * shape is really shown at (1x, 2x, 3x phones). Local files (/catalog/…) have no transforms and come back unchanged.
 */
type Preset = {
  /** width / height of the served picture and of its box */
  ratio: number;
  /** pad: whole picture + its own ground colour; logo: whole picture on transparent; fill: cropped on the subject */
  mode: "pad" | "logo" | "fill";
  /** Share of the width kept clear on each side, so a bottle never touches the tile edge. */
  inset: number;
  widths: readonly number[];
  /** Default `sizes`; pass another one when the same preset is shown at another size. */
  sizes: string;
  blur: boolean;
};

export const IMAGE_PRESETS = {
  "product-card": { ratio: 4 / 5, mode: "pad", inset: 0.08, widths: [160, 240, 320, 480, 640], sizes: "(min-width: 1320px) 300px, (min-width: 1024px) 23vw, 44vw", blur: true },
  "product-stage": { ratio: 4 / 5, mode: "pad", inset: 0.06, widths: [320, 480, 720, 960, 1280], sizes: "(min-width: 1320px) 700px, (min-width: 1024px) 53vw, 92vw", blur: true },
  "product-thumb": { ratio: 1, mode: "pad", inset: 0.06, widths: [72, 144, 216], sizes: "72px", blur: false },
  "cart-line": { ratio: 1, mode: "pad", inset: 0.06, widths: [80, 160, 240], sizes: "80px", blur: false },
  "brand-logo": { ratio: 2, mode: "logo", inset: 0, widths: [80, 160, 240, 320, 480], sizes: "160px", blur: false },
  "category-tile": { ratio: 4 / 3, mode: "fill", inset: 0, widths: [180, 320, 480, 680, 960, 1280], sizes: "(min-width: 1320px) 299px, (min-width: 1024px) 23vw, 44vw", blur: true },
  "category-lead": { ratio: 1, mode: "fill", inset: 0, widths: [360, 480, 680, 960, 1400], sizes: "(min-width: 1024px) 700px, 92vw", blur: true },
  "note-chip": { ratio: 1, mode: "fill", inset: 0, widths: [56, 112, 168], sizes: "56px", blur: false },
} as const satisfies Record<string, Preset>;

export type ImagePreset = keyof typeof IMAGE_PRESETS;

const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export const isCloudinary = (src: string) => CLOUDINARY.test(src);

function transform({ ratio, mode, inset }: Preset, w: number): string {
  const h = Math.round(w / ratio);
  if (mode === "fill") return `c_fill,g_auto,w_${w},h_${h}`;
  // White ground removed (white only: a white logo on a dark plate keeps its plate), then blank margins trimmed,
  // so every logo fills the same box.
  if (mode === "logo") return `co_white,e_make_transparent:10/e_trim/c_pad,b_transparent,w_${w},h_${h}`;
  // Fit first, then pad without scaling back up: that is what keeps the margin.
  const keep = 1 - 2 * inset;
  return `c_fit,w_${Math.round(w * keep)},h_${Math.round(h * keep)}/c_lpad,b_auto,w_${w},h_${h}`;
}

/** Widths worth serving: one step past what the original can fill, never an enlarged file beyond that. */
function usefulWidths({ widths, ratio, mode, inset }: Preset, source?: { width: number; height: number }): readonly number[] {
  if (!source?.width || !source.height) return widths;
  const byWidth = source.width;
  const byHeight = source.height * ratio;
  const native = mode === "fill" ? Math.min(byWidth, byHeight) : Math.max(byWidth, byHeight) / (1 - 2 * inset);
  const enough = widths.findIndex((w) => w >= native);
  return enough < 0 ? widths : widths.slice(0, enough + 1);
}

export type PresetImage = { src: string; srcSet?: string; width: number; height: number; blur?: string };

/** Everything an <img> needs for a preset; null when there is no picture. */
export function presetImage(src: string | null | undefined, name: ImagePreset, source?: { width: number; height: number }): PresetImage | null {
  if (!src) return null;
  const preset: Preset = IMAGE_PRESETS[name];
  const widths = usefulWidths(preset, source);
  // Browsers without srcset get the middle step, not the largest.
  const width = widths[Math.floor(widths.length / 2)] ?? preset.widths[0] ?? 320;
  const size = { width, height: Math.round(width / preset.ratio) };
  const m = CLOUDINARY.exec(src);
  if (!m) return { src, ...size };
  const url = (w: number) => `${m[1]}${transform(preset, w)}/f_auto,q_auto/${m[2]}`;
  return {
    src: url(width),
    srcSet: widths.map((w) => `${url(w)} ${w}w`).join(", "),
    ...size,
    blur: preset.blur ? `${m[1]}${transform(preset, 24)}/e_blur:200,f_auto,q_auto/${m[2]}` : undefined,
  };
}

/** Whole picture, at most `width` wide (zoom view, admin thumbnails). */
export function imageUrl(src: string, width?: number): string {
  const m = CLOUDINARY.exec(src);
  if (!m) return src;
  const t = ["f_auto", "q_auto", "c_limit", width ? `w_${width}` : null].filter(Boolean).join(",");
  return `${m[1]}${t}/${m[2]}`;
}

/**
 * Link-preview picture (`og:image`): always a JPEG, at most 1200 wide. `f_auto` would let Cloudinary answer with
 * AVIF or WebP, and an uploaded AVIF is kept as is; WhatsApp and Facebook previews do not show every format.
 */
export function shareImageUrl(src: string, card = false): string {
  const m = CLOUDINARY.exec(src);
  if (!m) return src;
  // `card` (a product photo, SEO P2): the whole bottle centred on a 1200×630 card of the page ground (creme
  // #f8f2ee), the shape previews show, instead of a tall photo cropped to a strip.
  const t = card ? "f_jpg,q_auto,c_pad,b_rgb:f8f2ee,w_1200,h_630" : "f_jpg,q_auto,c_limit,w_1200";
  // Strip the stored extension too, so the URL itself ends in .jpg for crawlers that judge by it.
  return `${m[1]}${t}/${(m[2] ?? "").replace(/\.[a-z0-9]+$/i, "")}.jpg`;
}
