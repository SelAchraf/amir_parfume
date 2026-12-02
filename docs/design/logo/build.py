#!/usr/bin/env python3
"""Generate the Amir Parfume logo set.

Writes text-based SVG sources to ./src/. Converting text to paths, plus the PNG
exports, is done by ./build.sh with Inkscape, so the final SVGs need no fonts.

Mark: a faceted flacon whose stopper is a crown. Line-art, single stroke
weight, drawn from scratch (no stock artwork).
"""
from pathlib import Path

HERE = Path(__file__).parent
SRC = HERE / "src"
SRC.mkdir(exist_ok=True)

NOIR = "#0B0B0C"
IVOIRE = "#F5F2EC"
FUMEE = "#9A9A9F"

# Optical size 28 keeps the hairlines solid at logo sizes (default opsz is poster-thin).
BODONI_VAR = "font-variation-settings:'opsz' 28, 'wght' 500"

TAGLINE = "عطور لطافة و أرض زعفران"


def mark(stroke: str, sw: float = 2.5, detail: bool = True) -> str:
    """Icon on a 120x168 grid. `detail=False` drops the fine facets for tiny sizes."""
    crown = (
        f'<path d="M42 36 L44 15 L52 27 L60 9 L68 27 L76 15 L78 36 Z" '
        f'fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>'
        f'<line x1="42" y1="36" x2="78" y2="36" stroke="{stroke}" stroke-width="{sw}"/>'
    )
    if detail:
        crown += "".join(
            f'<circle cx="{x}" cy="{y}" r="2.2" fill="{stroke}"/>'
            for x, y in ((44, 11.5), (60, 5.5), (76, 11.5))
        )
    neck = (
        f'<rect x="51" y="36" width="18" height="12" fill="none" stroke="{stroke}" stroke-width="{sw}"/>'
        f'<rect x="45" y="48" width="30" height="7" fill="none" stroke="{stroke}" stroke-width="{sw}"/>'
    )
    body = (
        f'<path d="M32 55 H88 L100 67 V150 L88 162 H32 L20 150 V67 Z" fill="none" '
        f'stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>'
    )
    if detail:
        thin = sw * 0.5
        body += (
            f'<path d="M38 71 H82 L86 75 V142 L82 146 H38 L34 142 V75 Z" fill="none" '
            f'stroke="{stroke}" stroke-width="{thin}" stroke-linejoin="round"/>'
            f'<line x1="42" y1="82" x2="42" y2="132" stroke="{stroke}" stroke-width="{thin}" stroke-linecap="round"/>'
        )
    return crown + neck + body


def spotlight(cx: float, cy: float, rx: float, ry: float) -> str:
    return (
        '<defs><radialGradient id="spot" cx="50%" cy="50%" r="50%">'
        '<stop offset="0" stop-color="#3a3a3e" stop-opacity="0.85"/>'
        '<stop offset="0.55" stop-color="#1c1c1f" stop-opacity="0.5"/>'
        f'<stop offset="1" stop-color="{NOIR}" stop-opacity="0"/>'
        "</radialGradient></defs>"
        f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#spot)"/>'
    )


def svg(w: int, h: int, body: str, bg: str | None = None) -> str:
    rect = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
        f"{rect}{body}</svg>\n"
    )


def wordmark_stack(cx: float, y: float, ink: str, sub: str, tagline: bool) -> str:
    # letter-spacing adds trailing space after the last glyph; shift by half to recentre.
    out = (
        f'<text x="{cx}" y="{y}" text-anchor="middle" font-family="Bodoni Moda" '
        f'font-weight="500" font-size="84" letter-spacing="22" style="{BODONI_VAR}" fill="{ink}">AMIR</text>'
        f'<line x1="{cx - 150}" y1="{y + 33}" x2="{cx - 80}" y2="{y + 33}" stroke="{sub}" stroke-width="1"/>'
        f'<line x1="{cx + 80}" y1="{y + 33}" x2="{cx + 150}" y2="{y + 33}" stroke="{sub}" stroke-width="1"/>'
        f'<text x="{cx}" y="{y + 38}" text-anchor="middle" font-family="Manrope" '
        f'font-weight="600" font-size="15" letter-spacing="9" fill="{ink}">PARFUME</text>'
    )
    if tagline:
        out += (
            f'<text x="{cx}" y="{y + 92}" text-anchor="middle" direction="rtl" font-family="Amiri" '
            f'font-size="27" fill="{sub}">{TAGLINE}</text>'
        )
    return out


def lockup(dark: bool) -> str:
    ink, sub, bg = (IVOIRE, FUMEE, NOIR) if dark else (NOIR, "#5C5C61", IVOIRE)
    body = spotlight(300, 140, 230, 150) if dark else ""
    body += f'<g transform="translate(240 36)">{mark(ink)}</g>'
    body += wordmark_stack(300, 300, ink, sub, tagline=True)
    return svg(600, 430, body, bg)


def horizontal(dark: bool) -> str:
    ink, sub, bg = (IVOIRE, FUMEE, NOIR) if dark else (NOIR, "#5C5C61", IVOIRE)
    body = f'<g transform="translate(20 16) scale(0.62)">{mark(ink, sw=3.2)}</g>'
    body += (
        f'<text x="118" y="76" font-family="Bodoni Moda" font-weight="500" font-size="60" '
        f'letter-spacing="15" style="{BODONI_VAR}" fill="{ink}">AMIR</text>'
        f'<text x="121" y="103" font-family="Manrope" font-weight="600" font-size="12.5" '
        f'letter-spacing="8.4" fill="{ink}">PARFUME</text>'
    )
    # Transparent ground: the horizontal mark sits on headers and spotlit grounds of any shade.
    return svg(370, 136, body, None)


def icon(stroke: str = "currentColor") -> str:
    return svg(120, 168, mark(stroke))


def favicon() -> str:
    # Square, noir tile, heavier stroke, no fine facets: legible at 16-32 px.
    body = (
        f'<rect width="64" height="64" rx="12" fill="{NOIR}"/>'
        f'<g transform="translate(14.5 5) scale(0.3)">{mark(IVOIRE, sw=8.5, detail=False)}</g>'
    )
    return svg(64, 64, body)


def og() -> str:
    body = spotlight(600, 260, 520, 330)
    body += f'<g transform="translate(540 70) scale(1)">{mark(IVOIRE)}</g>'
    body += wordmark_stack(600, 340, IVOIRE, FUMEE, tagline=True)
    return svg(1200, 630, body, NOIR)


files = {
    "logo-lockup-dark.svg": lockup(True),
    "logo-lockup-light.svg": lockup(False),
    "logo-horizontal-dark.svg": horizontal(True),
    "logo-horizontal-light.svg": horizontal(False),
    "logo-icon.svg": icon(),
    "logo-icon-noir.svg": icon(NOIR),
    "logo-icon-ivoire.svg": icon(IVOIRE),
    "favicon.svg": favicon(),
    "og-image.svg": og(),
}
for name, content in files.items():
    (SRC / name).write_text(content, encoding="utf-8")
print("\n".join(files))
