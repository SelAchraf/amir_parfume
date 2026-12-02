#!/usr/bin/env bash
# Subsets the OFL fonts in docs/design/fonts to WOFF2 in public/fonts (Latin + Arabic only).
# Needs fonttools + brotli:  pip install fonttools brotli
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=../docs/design/fonts
OUT=public/fonts
mkdir -p "$OUT"
LATIN="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
ARABIC="U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200F,U+2010-2011,U+204F,U+2E41"
sub() { pyftsubset "$SRC/$1" --unicodes="$2" --flavor=woff2 --layout-features='*' --output-file="$OUT/$3"; }
sub BodoniModa.ttf "$LATIN" bodoni-moda.woff2
sub Manrope.ttf "$LATIN" manrope.woff2
sub Amiri-Regular.ttf "$ARABIC,U+0020-0040" amiri-regular.woff2
sub Amiri-Bold.ttf "$ARABIC,U+0020-0040" amiri-bold.woff2
sub Tajawal-Regular.ttf "$ARABIC,U+0020-0040" tajawal-regular.woff2
sub Tajawal-Medium.ttf "$ARABIC,U+0020-0040" tajawal-medium.woff2
sub Tajawal-Bold.ttf "$ARABIC,U+0020-0040" tajawal-bold.woff2
ls -la "$OUT"
