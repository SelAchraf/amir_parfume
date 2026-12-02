#!/usr/bin/env bash
# Builds the logo set: generates SVG sources, converts text to paths, exports PNGs.
# Needs: python3, inkscape, and the fonts in ../fonts installed locally (fc-cache).
set -euo pipefail
cd "$(dirname "$0")"
python3 build.py >/dev/null
mkdir -p png
for f in src/*.svg; do
  name=$(basename "$f")
  inkscape "$f" --export-text-to-path --export-plain-svg --export-filename="$name" 2>/dev/null
done
# currentColor icon must stay themeable: keep it as-is (it has no text).
cp src/logo-icon.svg logo-icon.svg

exp() { inkscape "$1" --export-type=png --export-width="$2" --export-filename="$3" 2>/dev/null; }
exp favicon.svg 32 png/favicon-32.png
exp favicon.svg 180 png/apple-touch-icon.png
exp favicon.svg 192 png/icon-192.png
exp favicon.svg 512 png/icon-512.png
exp og-image.svg 1200 png/og-image.png
exp logo-lockup-dark.svg 1200 png/logo-lockup-dark.png
exp logo-lockup-light.svg 1200 png/logo-lockup-light.png
exp logo-horizontal-dark.svg 740 png/logo-horizontal-dark.png
exp logo-horizontal-light.svg 740 png/logo-horizontal-light.png
echo "logo set built"
