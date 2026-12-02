# Design system — "Boutique noir"

> Approved 2026-12-02: accent **champagne**, homepage composition **A « Vitrine »**. Mockups: `docs/design/mockups/`. Logo: `docs/design/logo/`.

## 1. World

The shop seen at night: a black room, one light from above, glass that catches it, and a warm metal or spice note. Shoppers browse on phones in the evening, often after an Instagram or TikTok video, so the dark ground is chosen for that setting and is not a stylistic default. The light is the signature. Every product sits in a spotlight on a dark stage, echoing the logo's grey glow.

**Never:** purple/blue gradients, glassmorphism as decoration, emoji or Unicode icons, gradient text, eyebrow labels above headings, identical icon-card grids, invented stats or reviews, "copie" for dupes.

## 2. Colour

Strategy: **Restrained**. Tinted neutrals plus one accent that does real work: the primary action, the selected state, the price badge, and one region at most.

| Token | Value | Use |
|---|---|---|
| `--noir` | `#0B0B0C` | page ground |
| `--charbon` | `#161618` | raised surfaces, the selected card |
| `--graphite` | `#2A2A2D` | inputs, hover fills, scrollbar |
| `--ligne` | `#2F2F33` | 1 px hairlines, borders |
| `--ivoire` | `#F5F2EC` | text, primary ink (17.6:1 on noir) |
| `--fumee` | `#9A9A9F` | secondary text (7.0:1 on noir) |
| `--fumee-fonce` | `#6E6E74` | **non-text only** (separators, hover borders) |
| `--danger` | `#E5484D` | errors, stock-out |

Accent (choose one):

| Option | `--accent` | `--accent-vif` (hover) | On noir | Character |
|---|---|---|---|---|
| A · Champagne | `#C8A96A` | `#DCC392` | 8.7:1 | classic luxury; quiet, recedes behind the bottles |
| B · Safran | `#D9822B` | `#EB9A4A` | 6.7:1 (noir text on safran: 6.7:1) | tied to "Ard Al Zaafaran"; warmer and more oriental, strong enough to carry a full section |

`--on-accent` is always `--noir`. Selection colour is accent on noir.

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

Announcement bar · sticky header (blurred noir, 64 px) · FR/عربي switch · icon buttons (40 px targets, authored 1.5 px stroke icons) · primary and ghost buttons (48 px) · size chips (`aria-pressed`) · price (now / was / −% badge) · product card (stage with spotlight, BRAND micro, Bodoni name, concentration · size, price) · tabs (accent underline) · trust ledger · family index · « Inspiré de » pairing · category mosaic or list · brand marquee · hours table (today highlighted) · footer.

Product stage: `radial-gradient(60% 55% at 50% 38%, #26262A, #151517 55%, #0D0D0E)`, with a contact shadow under the flacon and brighter light on hover. Real photos will be shot or cut out on a transparent or black background so they sit in this stage (see IMAGE_PLAN.md).

## 6. Motion

- Easing `cubic-bezier(0.16, 1, 0.3, 1)` (expo out). Durations 160 (state) / 320 (UI) / 640 ms (reveal). Transform and opacity only, except the hero light.
- **One signature moment per direction.** A: the spotlight follows the pointer and the flacon drifts on scroll. B: choosing a flacon on the lit shelf raises it and fills the quick-buy bar.
- Content is visible without JS; reveals are opt-in. `prefers-reduced-motion` turns off marquee, parallax and reveals. Motion mirrors correctly in RTL (marquee direction, arrow flips).
- Shared presets live in `client/src/components/motion/motion.ts` and use Motion's `motion/mini` `animate` (WAAPI, about 2 KB), not LazyMotion (D-047): `pageEnter`, `pulse`, `flyTo`. Each checks `prefers-reduced-motion` itself, because WAAPI ignores the CSS override.
- Travel the eye must follow (fly-to-cart) uses `EASE_TRAVEL` `cubic-bezier(0.5, 0, 0.2, 1)` over 600 ms; expo-out would be 95 % done in the first third.

## 7. Browser surfaces

`::selection` uses the accent, `:focus-visible` is a 1.5 px accent outline with a 3 px offset, scrollbars are graphite on noir, underline offset is 0.22em, and prices use tabular numerals.

## 8. Logo

Crown-stopper flacon, single-weight line art, drawn from scratch (no stock artwork). Wordmark "AMIR" in Bodoni Moda (opsz 28) and "PARFUME" in tracked Manrope between hairlines. Tagline in Amiri. Files: lockup and horizontal in dark and light, icon (`currentColor`), favicon SVG plus 32 / 180 / 192 / 512 PNG, OG image 1200×630. Text is converted to outlines, so no fonts are needed. Rebuild with `docs/design/logo/build.sh`.

## 9. Admin surface (D-027)

Operate mode: clarity over expression. Light ground (`papier`), white panels with 1 px `trait` borders, ink `encre`, secondary text `encre-2` (6.3:1 on white). Noir sidebar with the transparent horizontal logo; the active item is shown by a graphite fill and bold text (no colored side bar). Page titles in Bodoni (opsz 40); everything else in Manrope at 13–15 px. Buttons: primary is ink-filled; secondary, ghost and danger are outlined. Forms: 40 px controls and 13 px semibold labels above the field, hint or error below. Error text uses `alerte` and also names the problem in words. Tables: 12 px headers and hairline row dividers, with numbers in tabular figures and right-aligned. Side sheets use the native `<dialog>`. Toasts sit bottom-end, and errors stay up longer. Below `lg` the navigation collapses behind a "Menu" button.
