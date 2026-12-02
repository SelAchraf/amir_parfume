# Design system — "Atelier Rosé"

> Approved 2026-12-02: homepage composition **A « Vitrine »** (D-002). Palette **« Atelier Rosé »** replaced the dark « Boutique noir » ground on 2026-12-02 (D-051). Mockups (dark, historical): `docs/design/mockups/`. Logo: `docs/design/logo/`.

## 1. World

A perfume counter in daylight: blush plaster walls, a pale powder counter, glass catching soft window light, and one deep-rose note, the colour of a dried petal or a bordeaux ribbon on a gift box. The mood is warm, powdery and calm: an attentive shop assistant, not a nightclub. The ground stays light so the dark oud and amber flacons stand out against it, the way they do on a white shelf. Every product stands on a soft-lit stage (nacre fading into powder) with a faint floor under it.

The logo stays monochrome and the site palette does not reuse its colours (noir, ivoire, smoke grey, champagne): the identity lives in the mark and the Bodoni lettering, the warmth in the palette.

**Never:** purple, lavender or blue gradients, glassmorphism as decoration, emoji or Unicode icons, gradient text, eyebrow labels above headings, identical icon-card grids, invented stats or reviews, "copie" for dupes, pure white or pure black.

## 2. Colour

Strategy: **Restrained**. Warm tinted neutrals plus one accent that does real work: the primary action, the selected state, the price badge, the focus ring, and one region at most. Tokens are in `client/src/styles/app.css` (`@theme`); no component hard-codes a hex value.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--creme` | `#F8F2EE` | page ground | |
| `--nacre` | `#FFFBF8` | raised surfaces, cards, the product stage centre, inputs | |
| `--poudre` | `#EFE3DD` | hover fills, section bands (families index), stage edge, disabled fill | |
| `--ligne` | `#E2D3CC` | 1 px hairlines that structure the page (decorative) | |
| `--ligne-forte` | `#8F7A82` | borders that must be seen: inputs, chips, ghost buttons, qty steppers | 3.6:1 creme · 3.9:1 nacre · 3.2:1 poudre |
| `--prune` | `#2E2026` | ink: text, headings (the brief's `--encre`; named `prune` because `encre` is the admin ink) | 14.0:1 creme · 15.1:1 nacre · 12.4:1 poudre |
| `--brume` | `#6E5C62` | secondary text | 5.6:1 creme · 6.1:1 nacre · 5.0:1 poudre |
| `--accent` | `#8C3A50` | deep rose: primary button, selected state, price badge, focus ring, low-stock and « today » text | 6.7:1 creme · 7.2:1 nacre · 5.9:1 poudre |
| `--accent-vif` | `#742B40` | accent hover: **deepens** (a lighter fill reads as disabled on a light ground) | on-accent on it 9.4:1 · 8.8:1 on creme |
| `--on-accent` | `#FFFBF8` | text on accent | 7.2:1 on accent |
| `--sauge` | `#56695A` | optional quiet second tone for trust or success hints only, sparingly (not used yet) | 5.3:1 creme · 4.7:1 poudre |
| `--danger` | `#B3261E` | errors, sold out | 5.9:1 creme · 6.4:1 nacre · 5.2:1 poudre |

All body-text pairs pass WCAG AA (4.5:1). A live check of every visible text element on 11 pages × FR/AR × 1440/360 px found none below AA (PROGRESS 2026-12-02). Selection is accent with on-accent text. `theme-color` is `--creme`.

**Shared with the admin (D-027):** the former dark tokens `--noir #0B0B0C`, `--charbon`, `--graphite`, `--ivoire`, `--fumee`, plus `--champagne #C8A96A` and `--ligne-noir #2F2F33`, remain **for the admin sidebar and login backdrop only**. Storefront code never uses them.

## 3. Type

| Role | Latin | Arabic | Notes |
|---|---|---|---|
| Display / headings | **Bodoni Moda** (OFL) | **Amiri** (OFL), bold | Bodoni is a variable font: set `opsz` 24 to 60 by size. The 96 pt cut is too thin on phones. |
| UI / body | **Manrope** (OFL) | **Tajawal** (OFL) | Tajawal is common on Algerian and Maghreb sites and reads well at 14 to 16 px |

All four are SIL Open Font License: self-hosted, subset to Latin + Arabic, `font-display: swap`. Bodoni Moda was chosen over Playfair or Cormorant because its Didone contrast matches the logo's fashion-house lettering.

Scale (fluid):

| Token | Size | Face |
|---|---|---|
| `--t-display` | clamp(2.6rem, 7.4vw, 5.75rem) | display, opsz 56–60 |
| `--t-h2` | clamp(1.9rem, 4.2vw, 3.25rem) | display, opsz 40 |
| `--t-h3` | 1.375rem | display, opsz 24 |
| `--t-body` | 1rem / 1.6 | UI |
| `--t-small` | 0.8125rem | UI |
| `--t-micro` | 0.6875rem, 600, tracking 0.18em, uppercase | brand names on cards, concentration tags. **Never above a heading.** |

Arabic: no uppercase, no letter-spacing, line height 1.3 for display, sizes about 10% larger for micro labels. Figures with units (`6 900 DA`, `100 ml`) are isolated as LTR runs inside RTL text. In Arabic the currency label is « دج ».

## 4. Space, shape, layout

- 4 px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section padding clamps from 64 to 128 px.
- Gutter clamp(16px, 4vw, 48px), max width 1320 px. Mobile-first and verified at 360 px.
- Radius: **0** on images and tiles, **2 px** on buttons, inputs and chips (chips in direction B are pills). Nothing over-rounded.
- Hairlines (1 px `--ligne`) structure the page rather than cards with shadows. Asymmetric grids: the lead product spans 2×2, and family and category lists are typographic.

## 5. Components (in the mockups)

Announcement bar · sticky header (cream at 85 % with a backdrop blur so content passes softly under it, 64 px; functional, not decoration) · FR/عربي switch · icon buttons (40 px targets, authored 1.5 px stroke icons) · primary and ghost buttons (48 px) · size chips (`aria-pressed`) · price (now / was / −% badge) · product card (daylight stage, BRAND micro, Bodoni name, concentration · size, price) · tabs (accent underline) · trust ledger · family index · « Inspiré de » pairing · category mosaic or list · brand marquee (with a pause button, WCAG 2.2.2) · hours table (today highlighted) · footer.

Product stage (`@utility stage`): a radial gradient from `--nacre` (centre, upper third) to `--poudre` (edges), plus a faint floor ellipse in 7 % `--prune` at 90 % height so a cut-out without its own shadow still stands on something. On hover the flacon rises 6 px and scales 1.02. The hero flacon gets `drop-shadow-flacon` (20 % prune). Real photos are shot on a pale card and cut out on a transparent background (IMAGE_PLAN.md).

Buttons: one pair, `btn-primary` (accent fill, deeper on hover, 1 px press) and `btn-ghost` (`ligne-forte` border, ink border and nacre fill on hover). Fields: `field` (nacre fill, `ligne-forte` border, accent border on focus). Selected chips and delivery options: accent border with a 1 px inner accent ring and nacre fill. Dialog backdrops: 45 % prune, never black.

Category mosaic: the lead tile spans 2×2; the last tile stretches over whatever the final row leaves empty, so the grid never ends in blank cells. Families index sits on a `--poudre` band.

## 6. Motion

- Easing `cubic-bezier(0.16, 1, 0.3, 1)` (expo out). Durations 160 (state) / 320 (UI) / 640 ms (reveal). Transform and opacity only, except the hero light.
- **One signature moment per direction.** A: the window light (`vitrine-light`, a nacre glow over the cream ground) follows the pointer and the flacon drifts on scroll. B: choosing a flacon on the lit shelf raises it and fills the quick-buy bar.
- Content is visible without JS; reveals are opt-in. `prefers-reduced-motion` turns off marquee, parallax and reveals. Motion mirrors correctly in RTL (marquee direction, arrow flips).
- Shared presets live in `client/src/components/motion/motion.ts` and use Motion's `motion/mini` `animate` (WAAPI, about 2 KB), not LazyMotion (D-047): `pageEnter`, `pulse`, `flyTo`. Each checks `prefers-reduced-motion` itself, because WAAPI ignores the CSS override.
- Travel the eye must follow (fly-to-cart) uses `EASE_TRAVEL` `cubic-bezier(0.5, 0, 0.2, 1)` over 600 ms; expo-out would be 95 % done in the first third.

## 7. Browser surfaces

`::selection` uses the accent, `:focus-visible` is a 1.5 px accent outline with a 3 px offset, scrollbars are `ligne-forte` on `creme`, underline offset is 0.22em, and prices use tabular numerals.

## 8. Logo

Crown-stopper flacon, single-weight line art, drawn from scratch (no stock artwork). Wordmark "AMIR" in Bodoni Moda (opsz 28) and "PARFUME" in tracked Manrope between hairlines. Tagline in Amiri. The storefront uses `logo-horizontal-light.svg` (noir ink for light grounds); the admin sidebar keeps the dark-ground variant. Files: lockup and horizontal in dark and light, icon (`currentColor`), favicon SVG plus 32 / 180 / 192 / 512 PNG, OG image 1200×630. Text is converted to outlines, so no fonts are needed. Rebuild with `docs/design/logo/build.sh`.

## 9. Admin surface (D-027)

Operate mode: clarity over expression. Light ground (`papier`), white panels with 1 px `trait` borders, ink `encre`, secondary text `encre-2` (6.3:1 on white). Noir sidebar with the transparent horizontal logo; the active item is shown by a graphite fill and bold text (no colored side bar). Page titles in Bodoni (opsz 40); everything else in Manrope at 13–15 px. Buttons: primary is ink-filled; secondary, ghost and danger are outlined. Forms: 40 px controls and 13 px semibold labels above the field, hint or error below. Error text uses `alerte` and also names the problem in words. Tables: 12 px headers and hairline row dividers, with numbers in tabular figures and right-aligned. Side sheets use the native `<dialog>`. Toasts sit bottom-end, and errors stay up longer. Below `lg` the navigation collapses behind a "Menu" button.
