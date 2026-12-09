#!/usr/bin/env bash
# Subsets the OFL fonts in docs/design/fonts to WOFF2 in public/fonts (Latin + Arabic only).
# Needs fonttools + brotli (pyftsubset and fonttools on the PATH):  pip install fonttools brotli
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=../docs/design/fonts
OUT=public/fonts
mkdir -p "$OUT"
LATIN="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
# Arabic as written in Algeria: the core block only. Persian/Urdu extensions and presentation-form
# code points never appear in typed text; shaping reaches those glyphs through GSUB anyway (Phase 8).
ARABIC="U+0600-06FF,U+200C-200F,U+2010-2011,U+00A0,U+FD3E-FD3F"
# Amiri (headings): required Arabic shaping only, none of its optional stylistic sets.
SHAPING="ccmp,locl,isol,init,medi,fina,rlig,rclt,calt,liga,mark,mkmk,kern,curs"
sub() { pyftsubset "$SRC/$1" --unicodes="$2" --flavor=woff2 --layout-features="${4:-*}" --output-file="$OUT/$3"; }
sub BodoniModa.ttf "$LATIN" bodoni-moda.woff2
sub Manrope.ttf "$LATIN" manrope.woff2
sub Amiri-Regular.ttf "$ARABIC,U+0020-0040" amiri-regular.woff2 "$SHAPING"
sub Amiri-Bold.ttf "$ARABIC,U+0020-0040" amiri-bold.woff2 "$SHAPING"
sub Tajawal-Regular.ttf "$ARABIC,U+0020-0040" tajawal-regular.woff2
sub Tajawal-Medium.ttf "$ARABIC,U+0020-0040" tajawal-medium.woff2
sub Tajawal-Bold.ttf "$ARABIC,U+0020-0040" tajawal-bold.woff2
ls -la "$OUT"

# Order summary PDF (D-080): TrueType, because the PDF library cannot read WOFF2. Loaded only when a PDF is made.
# The variable Latin faces are fixed at one weight first: the library would take their default (Manrope 200).
PDF="$OUT/pdf"
TMP=$(mktemp -d)
mkdir -p "$PDF"
fonttools varLib.instancer -q "$SRC/Manrope.ttf" wght=400 -o "$TMP/manrope-400.ttf"
fonttools varLib.instancer -q "$SRC/Manrope.ttf" wght=700 -o "$TMP/manrope-700.ttf"
fonttools varLib.instancer -q "$SRC/BodoniModa.ttf" wght=500 opsz=28 -o "$TMP/bodoni-500.ttf"
pdf() { pyftsubset "$1" --unicodes="$2" --layout-features="$4" --output-file="$PDF/$3"; }
pdf "$TMP/manrope-400.ttf" "$LATIN" manrope-regular.ttf "kern,liga"
pdf "$TMP/manrope-700.ttf" "$LATIN" manrope-bold.ttf "kern,liga"
pdf "$TMP/bodoni-500.ttf" "$LATIN" bodoni-moda.ttf "kern,liga"
# Arabic headings use Tajawal Bold: Amiri Bold would weigh 108 KB gzip for one title.
pdf "$SRC/Tajawal-Regular.ttf" "$ARABIC,U+0020-0040" tajawal-regular.ttf "$SHAPING"
pdf "$SRC/Tajawal-Bold.ttf" "$ARABIC,U+0020-0040" tajawal-bold.ttf "$SHAPING"
rm -r "$TMP"
ls -la "$PDF"
