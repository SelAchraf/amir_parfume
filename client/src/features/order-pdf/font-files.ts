/** TrueType subsets in public/fonts/pdf, built by scripts/subset-fonts.sh (the PDF library cannot read WOFF2). */
export const FONT_FILES = {
  latin: "manrope-regular.ttf",
  latinBold: "manrope-bold.ttf",
  display: "bodoni-moda.ttf",
  arabic: "tajawal-regular.ttf",
  arabicBold: "tajawal-bold.ttf",
} as const;
export type FontName = keyof typeof FONT_FILES;
