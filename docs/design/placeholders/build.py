#!/usr/bin/env python3
"""Placeholder flacon images for the demo seed (client/public/perfumes/b1..b5.png).
Clearly labelled "Visuel provisoire". Replace with real photos (IMAGE_PLAN.md, D-014)."""
import subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "client/public/perfumes"
OUT.mkdir(parents=True, exist_ok=True)
GOLD, GOLD2 = "#C8A96A", "#DCC392"

DEFS = f"""<defs>
<radialGradient id="stage" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="#2a2a2e"/><stop offset=".55" stop-color="#151517"/><stop offset="1" stop-color="#0b0b0c"/></radialGradient>
<linearGradient id="glass" x1="0" x2="1"><stop offset="0" stop-color="#3b3b40"/><stop offset=".18" stop-color="#1b1b1e"/><stop offset=".55" stop-color="#121214"/><stop offset=".82" stop-color="#26262a"/><stop offset="1" stop-color="#46464c"/></linearGradient>
<linearGradient id="juice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a22"/><stop offset="1" stop-color="#2c1e0f"/></linearGradient>
<linearGradient id="juice2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b1f1a"/><stop offset="1" stop-color="#220c0a"/></linearGradient>
<linearGradient id="cap" x1="0" x2="1"><stop offset="0" stop-color="{GOLD}" stop-opacity=".6"/><stop offset=".45" stop-color="{GOLD2}"/><stop offset="1" stop-color="{GOLD}" stop-opacity=".55"/></linearGradient>
<linearGradient id="capnoir" x1="0" x2="1"><stop offset="0" stop-color="#1a1a1c"/><stop offset=".5" stop-color="#3c3c41"/><stop offset="1" stop-color="#141416"/></linearGradient>
<radialGradient id="floor" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>"""

SHAPES = {
 "b1": '<rect x="78" y="18" width="44" height="52" rx="3" fill="url(#cap)"/><rect x="86" y="70" width="28" height="16" fill="#2b2b2f"/><rect x="34" y="86" width="132" height="196" rx="10" fill="url(#glass)" stroke="#55555b"/><rect x="44" y="130" width="112" height="142" rx="6" fill="url(#juice)" opacity=".9"/><rect x="48" y="96" width="5" height="170" rx="2.5" fill="#fff" opacity=".12"/>',
 "b2": '<path d="M100 6c13 0 22 9 22 22v4H78v-4c0-13 9-22 22-22z" fill="url(#cap)"/><rect x="74" y="32" width="52" height="40" fill="url(#cap)"/><rect x="84" y="72" width="32" height="14" fill="#2b2b2f"/><rect x="58" y="86" width="84" height="200" rx="6" fill="url(#glass)" stroke="#55555b"/><rect x="66" y="118" width="68" height="160" rx="3" fill="url(#juice2)" opacity=".9"/><rect x="70" y="94" width="4" height="180" rx="2" fill="#fff" opacity=".13"/>',
 "b3": '<rect x="82" y="40" width="36" height="46" rx="4" fill="url(#capnoir)" stroke="#55555b"/><rect x="88" y="86" width="24" height="14" fill="#2b2b2f"/><ellipse cx="100" cy="196" rx="84" ry="92" fill="url(#glass)" stroke="#55555b"/><path d="M28 206a72 72 0 0 0 144 0z" fill="url(#juice)" opacity=".9"/><path d="M40 160c8-30 30-52 56-58" stroke="#fff" stroke-opacity=".14" stroke-width="5" fill="none" stroke-linecap="round"/>',
 "b4": '<path d="M78 40 81 16 92 30 100 8 108 30 119 16 122 40z" fill="url(#cap)"/><rect x="84" y="40" width="32" height="20" fill="url(#cap)"/><rect x="76" y="60" width="48" height="12" fill="#2b2b2f"/><path d="M52 72h96l22 22v168l-22 22H52l-22-22V94z" fill="url(#glass)" stroke="#55555b"/><path d="M60 118h80l12 12v116l-12 12H60l-12-12V130z" fill="url(#juice)" opacity=".85"/><rect x="58" y="88" width="5" height="176" rx="2.5" fill="#fff" opacity=".12"/>',
 # bakhoor: lidded jar (mabkhara-style tin)
 "b5": '<ellipse cx="100" cy="118" rx="72" ry="14" fill="url(#cap)"/><rect x="28" y="104" width="144" height="16" fill="url(#cap)"/><path d="M100 70c10 0 16 8 16 16v18H84V86c0-8 6-16 16-16z" fill="url(#cap)"/><rect x="34" y="120" width="132" height="150" rx="8" fill="url(#glass)" stroke="#55555b"/><path d="M50 200h100M50 214h100" stroke="#C8A96A" stroke-opacity=".5"/><rect x="40" y="130" width="5" height="128" rx="2.5" fill="#fff" opacity=".12"/>',
}

for name, shape in SHAPES.items():
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">{DEFS}
<rect width="800" height="1000" fill="url(#stage)"/>
<ellipse cx="400" cy="905" rx="230" ry="26" fill="url(#floor)"/>
<g transform="translate(160 40) scale(2.4 2.9)">{shape}</g>
<text x="760" y="56" text-anchor="end" font-family="Manrope" font-size="26" fill="#9A9A9F">Visuel provisoire</text>
</svg>"""
    src = OUT / f"{name}.svg"
    src.write_text(svg)
    subprocess.run(["inkscape", str(src), "--export-type=png", f"--export-filename={OUT / (name + '.png')}"], check=True, capture_output=True)
    src.unlink()
print("ok")
