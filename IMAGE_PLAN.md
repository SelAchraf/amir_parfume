# Image plan (non-product storefront images)

Product photos are covered by D-014 (gathered after the build from a source with reuse rights, plus an in-store photo guide).

| Slot | Where | Spec | Source | Status |
|---|---|---|---|---|
| Logo set | header, footer, favicon, OG | SVG / PNG | `docs/design/logo/` (drawn from scratch) | done (proposal) |
| Hero flacon | Home hero | transparent PNG or WebP, ≥ 1600 px tall, lit from above | photo of a featured bottle in the shop, cut out | needed |
| Category tiles | Home, category pages | 1:1 and 2:1, bottle cut out on a transparent background (sits on the light stage, D-051) | one representative bottle per category | needed (8) |
| Boutique | Home "La boutique", Contact | 4:3, real shop interior (daylight or warm interior light suits the light storefront, D-051) | owner's phone, landscape, lights on | needed |
| Brand logos | Brands page | monochrome SVG | Wikimedia Commons where a free file exists (D-068): Dior, Saint Laurent, Jean Paul Gaultier, Creed; text wordmarks for the others until their press assets are obtained | 4 of 13 (admin only for now) |
| Note pictures | admin notes table | 800 px JPEG | Wikimedia Commons, free licences, credits in `client/public/catalog/CREDITS.md` (D-068) | 36 of 36 |

## In-store photo guide (short)
- White or pale card behind and under the bottle, soft daylight from a window or one diffused lamp above and slightly in front. A plain pale ground cuts out cleanly to a transparent PNG for the light stage (D-051).
- Phone on a stand, 1× lens (no wide angle), at bottle height; tap to focus on the label and lower the exposure slightly.
- One front shot, one 3/4 shot, one with the box. Remove dust and fingerprints first.
- Name files `brand-name-size.jpg`. Upload through the admin and Cloudinary handles format and size.
