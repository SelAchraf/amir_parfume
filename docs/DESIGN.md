# Design system — "Atelier Rosé"

> Approved 2026-12-02: homepage composition **A « Vitrine »** (D-002). Palette **« Atelier Rosé »** replaced the dark « Boutique noir » ground on 2026-12-02 (D-051). Logo: `docs/design/logo/`.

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

**Shared with the admin (D-052):** the admin uses the same family; its tokens point at these values where they match (§9). The former dark tokens (`noir`, `charbon`, `graphite`, `ivoire`, `fumee`, `champagne`, `ligne-noir`) and the admin's `or-fonce` are gone.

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
| `--t-title` | clamp(2.4rem, 6vw, 4rem) | page titles (`page-title`), display, opsz 60 |
| `--t-h2` | clamp(1.9rem, 4.2vw, 3.25rem) | display, opsz 40 |
| `--t-h3` | 1.375rem | display, opsz 24 |
| `--t-body` | 1rem / 1.6 | UI |
| `--t-small` | 0.8125rem | UI |
| `--t-micro` | 0.6875rem, 600, tracking 0.18em, uppercase | admin only, and badges at this size without the caps. Not used for text on the storefront (D-076). |

Arabic: no uppercase, no letter-spacing, line height 1.3 for display, sizes about 10% larger for micro labels. Figures with units (`6 900 DA`, `100 ml`) are isolated as LTR runs inside RTL text. In Arabic the currency label is « دج ».

Wording (D-097):
- **Agreement:** a number or an adjective is never glued to a noun by interpolation in Arabic. Gender listings have one phrase each (« عطور رجالية »). Delays go through `deliveryDays()`, so both ends agree (« من يوم إلى يومين », « 12 يوماً »).
- **Arabic buttons:** no letter-spacing (`:lang(ar)`).
- **French typography:** no-break spaces before `: ; ! ? »` and after `«` are added when the French dictionaries load (`frenchDict`); the JSON keeps plain spaces.
- **Codes beside place names:** a wilaya code next to its name sits in its own LTR run (`<Num>`), like any figure.
- **Terms:** one word per concept, from the glossary in `docs/audits/i18n-rtl-2026-12.md` §5:
  - the physical shop is « المحل »;
  - delivery is « إلى المنزل » / « مكتب التوصيل »;
  - notes are « نفحات المقدمة / القلب / القاعدة »;
  - unisex is « للجنسين »;
  - in the admin: an order is « طلبية », a receipt « وصل », filters « عوامل التصفية ».

## 4. Space, shape, layout

- 4 px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section padding clamps from 64 to 128 px.
- Gutter clamp(16px, 4vw, 48px), max width 1320 px. Mobile-first and verified at 360 px.
- Touch targets: 44 px on phones and tablets (the box may look smaller; padding or a pseudo-element extends it). Sizes that shrink for a mouse key on `pointer-fine`, never on width alone (an iPad in landscape is 1024 px and touch). Text fields are 16 px on every touch screen, admin included (one unlayered rule in `app.css`, D-090), so iOS does not zoom; desktop keeps its sizes.
- Phones (D-090): `viewport-fit=cover`; every bar or sheet footer at the bottom pads `max(its padding, env(safe-area-inset-bottom))`, and the page and full-width sheets pad symmetric side insets in landscape. `scroll-padding` keeps a focused field clear of the sticky header and the bottom bars. On short screens (`short:`, height ≤ 30 rem: phone landscape, keyboard open) the header and the admin save bar scroll with the page, the till's total bar stays in flow, the cart drawer packs its footer into two columns and the hero fits under the header.
- Large text: header chrome (icon buttons, logo, 64 px bar) is in px and its words in rem, and the language label folds away when the row gets tight (container query), so 130 % and 200 % text never scroll the page sideways.
- Lay out by the container when a component sits in columns of changing width (container queries: till cart lines). Grid and flex children that hold `truncate` or long names get `min-w-0`. `pnpm sweep:overflow` checks 320–2560 px in FR and AR.
- The display serif starts at 18 px; smaller headings (footer, « Estimer la livraison ») use the sans. Large Arabic titles take a 1.5 line height: 1.02 is for Latin only.
- **Accessible names (D-101):** a control with visible text is named by that text; extra words go in an `sr-only` span after it, never in an `aria-label` that replaces it. French text shown on an Arabic page because the Arabic is empty carries `lang="fr"` (`langOf()`). A scroller with no focusable content inside is a focusable, labelled region.
- Every page starts on the same inline-start edge; reading pages cap their text at 44 rem.
- Empty pages use `EmptyState`: one sentence, one button, four departments with photos.
- Radius: **0** on images and tiles (one exception: note pictures in the olfactory pyramid are circles, 56 / 64 / 72 px from head to base, hairline ring, name underneath), **2 px** on buttons, inputs and chips (chips in direction B are pills). Nothing over-rounded.
- Hairlines (1 px `--ligne`) structure the page rather than cards with shadows. Asymmetric grids: the lead product spans 2×2, and family and category lists are typographic.

## 5. Components

Announcement bar · sticky header (cream at 85 % with a backdrop blur so content passes softly under it, 64 px; functional, not decoration) · FR/عربي switch · icon buttons (40 px targets, authored 1.5 px stroke icons) · primary and ghost buttons (48 px) · size chips (`aria-pressed`) · price (now / was / −% badge) · product card (daylight stage, Bodoni name, brand, concentration · size, price of that size; D-076) · tabs (accent underline) · trust ledger · family index · category mosaic or list · brand marquee (drag or swipe, with a pause button, WCAG 2.2.2) · hours table (today highlighted) · footer.

Product stage (`@utility stage`): a radial gradient from `--nacre` (centre, upper third) to `--poudre` (edges), plus a faint floor ellipse in 7 % `--prune` at 90 % height so a cut-out without its own shadow still stands on something. On hover the flacon rises 6 px and scales 1.02. Photos on a white ground are multiplied into the stage, so no white box shows (D-072). Real photos are shot on a pale card and cut out on a transparent background (IMAGE_PLAN.md).

Buttons: one pair, `btn-primary` (accent fill, deeper on hover, 1 px press) and `btn-ghost` (`ligne-forte` border, ink border and nacre fill on hover). Fields: `field` (nacre fill, `ligne-forte` border, accent border on focus). Selected chips and delivery options: accent border with a 1 px inner accent ring and nacre fill. Dialog backdrops: 45 % prune, never black.

Category mosaic: photo tiles with the name on a nacre caption below, never over the picture; a tall lead tile with six tiles beside it on desktop, two per row on phones, and the last row always fills its width. Brand logos sit in a 2:1 box, whole, in their own colours, multiplied into the ground. Logos lose their white ground and blank margins on Cloudinary, so they all fill that box.

Home hero (D-074): the owner's picture edge to edge, `nacre` title and one primary button on a `prune` scrim (`hero-scrim`) that covers the reading side only (the top on upright screens). Title contrast: no pixel under 3:1 (large text); measured pixel by pixel at 360, 844 × 390, 1024 × 1366 and 1280, worst 3.16:1 (D-101). On wide screens the scrim runs 76 % → 60 % at 40 % → transparent at 70 %. Portrait crop on upright screens, wide crop on the others (`wide:` variant), each mirrored for Arabic.

Families index: a `--poudre` band with ruled tiles (two per row on phones, four on desktop, the last row fills its width): perfume count, serif name, three notes. On hover an `accent` fill rises from the bottom.

Trust strip: text only, no icons; ruled cells: cash on delivery, 69 wilayas, the shop, the confirmation call (D-086), and WhatsApp when set (a link). One row from `lg` (four or five columns); two per row below, the odd last cell spanning the row. Product characteristics are underlined text links, not chips. Footer column and filter group titles: 14 px semibold sans, normal case. Filters: Genre and Famille start open, plus any group in use; the price sits right after Genre. Search (D-087) is not in the header: on every listing a 44 px `field` with a start magnifier and an end clear button (shown only with text) heads the filter column, in the same 272 px track from `lg` (count and sort stay over the grid), and is the toolbar's first row on phones; its placeholder names the scope (« Chercher dans Lattafa »). On `/recherche` and the 404 page it is 48 px with « Rechercher », the button full width under the field on phones.

Text links (`text-link`): accent and underlined on hover, the global ring on focus. Header bar, tiles and tabs change colour only; buttons and filter rows keep their own states.

Product photo on phones: 32 % of the screen height (at least 13 rem), the whole flacon, full screen on tap.

Phone buy bar: shown while the main « Ajouter au panier » is not fully on screen; the page keeps room for it under the footer.

Header, in order: Parfums (disclosure list on `nacre`, flush under the bar), Décants (a plain link, D-086), Catégories (disclosure list), Marques, Suivre ma commande; the phone menu keeps the same order, then Favoris. Language switch as in the admin sidebar: translate icon and the other language's name. Selects use the storefront `Select` only (own chevron, 12 px from the inline end).

Home sections, in order (D-086): hero · trust strip · « Nos parfums » (tabs, lead card 2×2) · « Choisir par l’odeur » (`poudre` band) · « Par rayon » (photo mosaic) · brand marquee · « Décants » (`poudre` band, last).

« Décants » (home, last section, D-086): a `poudre` band on the footer's hairline (`-mb-24`). From `lg`: the editorial picture (16:10, 5 columns) on the start side, beside it the Bodoni heading, the one-paragraph explanation, « Dès 700 DA » (the server's lowest fillable décant price, amount in a `bdi`) and the primary button « Voir tous les décants »; under both, one row of four product cards showing the décant's size and price, each opening the product page on that size (`?v=`). Phones: picture, text, the four cards two per row, then the full-width button. Hidden when no perfume is sold as a décant. The picture is mirrored for Arabic and settles from 104 % as it scrolls in (CSS scroll timeline, `settle-in`; static without support or with reduced motion).

Generated imagery (D-086): an editorial mood picture may be generated only when it shows no brand, logo, label, readable text or recognisable product (plain unbranded glass), in the palette; the owner's own photo replaces it when supplied.

Forms (D-092), storefront and admin alike:
- **One field shape.** Label above (13–14 px semibold, a red `*` when required, explained once per form by `RequiredNote`: « Les champs marqués * sont obligatoires. », D-101), the control, then one line under it: the hint, or the error in its place (never both, so the field grows once). Use `Field` from `components/store/form.tsx` or `components/admin/ui.tsx`: it wires `aria-describedby`, `aria-invalid` and `aria-required`.
- **Errors** name the problem and the way out in words, in the page's language (« Mobile algérien : 05, 06 ou 07 puis 8 chiffres. »). They come from codes, never from the server's French text. A field error shows after submit or after the field is left, never from the first key typed; fixing the field clears it at once. A message about the whole form (`FormAlert`, `role="alert"`) sits next to the button that was pressed; when the fields carry their own messages, it only counts them.
- **The same rules as the server** (`shared/rules.js`): what the page accepts, the server accepts.
- **Numbers** are typed into text inputs with `inputMode="numeric"` (`NumberInput` in the admin), never `type="number"`. « 1 500 DA » and Arabic digits are read; « 1.500 » is refused with a message; empty stays empty, never 0.
- **Never lose input.** The checkout keeps its fields for the tab until the order is placed. Admin forms ask before leaving with unsaved changes, and an expired session signs in again over the form.
- **Never a silent refusal.** A file of the wrong type or size is named. A button is not disabled without the reason on screen: prefer letting the press show the field errors.
- **Read the phone back** where the order is placed, once it is a valid mobile (« Nous vous appellerons au 0661 23 45 67 »), the number isolated as an LTR run (D-093).
- **Remembering is opt-in** and says what is kept and where; a « Ce n'est pas moi » link sits next to fields that were filled from the device (D-093).
- **Bulk edits land as unsaved edits** in the table, highlighted, and go through the page's normal save; they never write on their own (D-093).
- **Phones:** `type="tel"`, `autocomplete="tel-national"`, `dir="ltr"`. **Names:** `autocomplete="name"`, `autoCapitalize="words"`.

Help pages (D-075): title and intro over a hairline, then a 13 rem sticky list and a 40 rem column (Contact uses the full width). Sections are ruled, never boxed; a `blockquote` is a `poudre` callout; step numbers and FAQ questions use the sans. Each page ends with the `poudre` « Besoin d’aide ? » block.

## 6. Motion

Revised by the motion audit (D-091, `docs/audits/animations-2026-12.md`). Every animation gives feedback, orientation or continuity; the one exception is the hero's entrance, signature A.

**Tokens.** Easing expo-out `cubic-bezier(0.16, 1, 0.3, 1)` (`--ease-expo`). Durations: 160 ms state change, 320 ms UI, 640 ms reveal (`--duration-state` / `-ui` / `-reveal` in `app.css`, `DURATION` in `motion.ts`). Tailwind's bare `transition*` utilities take 160 ms and expo-out through `@theme`, so a class never names a duration or easing unless it needs `duration-320`. Travel the eye must follow (fly-to-cart) uses `EASE_TRAVEL` `cubic-bezier(0.5, 0, 0.2, 1)` over `DURATION.travel` (480 ms); expo-out would be 95 % done in the first third. No other values.

**Properties.** Movement is transform and opacity only (`translate`, `scale`, `rotate` included). State changes may also fade colour, border and background (hover, selected) at 160 ms. Never layout properties (width, height, grid tracks, margins), never `box-shadow` or `filter` in a transition.

**Rules.**
- Content is visible without JS, and JS never hides content to reveal it later. No scroll reveals, no staggered cards, no fade-up on sections.
- `prefers-reduced-motion` turns every movement off. CSS animations sit inside `@media (prefers-reduced-motion: no-preference)`, the global rule zeroes transitions, and every WAAPI preset returns early (WAAPI ignores the CSS rule). Feedback that confirms an action stays visible without movement (the POS tint holds, the drawer opens at once). `motion.test.tsx` holds this.
- Motion mirrors in RTL: logical insets, `flip-rtl` for arrows, the marquee drifts the other way, the drawer comes from the inline end. Spinners don't mirror.
- `will-change` is set only while something moves (the marquee track while it drifts or is dragged, the fly-to-cart ghost); never in a class.
- Anything that moves for more than 5 s has a visible pause control and stops off screen (WCAG 2.2.2). Nothing flashes.
- Admin and POS: 160 ms at most, and no motion on anything staff repeat all day except the POS add cue. Sheets and dialogs open at once.
- CSS for state changes and single animations; `motion/mini` (`animate`, WAAPI, D-047) only for the fly-to-cart sequence, imported only by the product page. No LazyMotion, no full `motion`, no other animation library, no Lenis, no scroll-jacking.

**The allowed animations (the complete list).**

| Where | Animation | Trigger | Duration | Properties | Reduced motion |
|---|---|---|---|---|---|
| Home hero (signature A) | picture settles 106 % → 100 % from 40 % opacity (`hero-settle`); title, then button one step (120 ms) later, rise 16 px (`hero-rise`) | first paint, CSS | 640 | transform, opacity | still |
| Every page after a client navigation | `<main>` rises 8 px from 35 % opacity (`page-in`, replayed by `replay()`); never on the first load | navigation | 320 | transform, opacity | none |
| Home « Nos parfums » tabs | the panel replays `page-in` | tab change | 320 | transform, opacity | none |
| Home brand marquee | 50 px/s drift, drag and throw (350 ms settle), pause / play button, stops on hover, focus and off screen | always on screen | continuous | transform | still, draggable, no button |
| Home décants picture | settles from 104 % as it scrolls in (`settle-in`, CSS scroll timeline) | scroll | scroll-linked | transform | still |
| Product: add to cart | the picture flies to the header cart (`flyTo`); the drawer opens at 70 % of the flight; the cart icon pulses on landing (`pulse`, 1.18). One flight at a time: a second tap adds nothing | add | 480 · 320 | transform, opacity | drawer opens at once |
| Cart drawer, filter sheet, photo zoom | `sheet`: in 320, out 160, backdrop fades with it. Drawer from the inline end; filter sheet rises 2 rem and fades (`sheet-rise`); photo zoom fades (`sheet-fade`) | open / close | 320 / 160 | transform, opacity | instant |
| Product buy bar | slides up from the bottom | main button leaves the screen | 320 | translate | instant |
| Header menus | list rises 16 px; chevron turns | open | 160 | transform, opacity, rotate | instant |
| Order placed (`/commande/confirmee`) | the done mark scales in from 60 % (`check-in`), once, only when this tab placed the order | first paint | 320 | transform, opacity | static |
| Hover answers (pointer only) | product card picture lifts 6 px and zooms 1.02, second photo cross-fades; category tiles zoom 1.03; family tile accent wipes up and its arrow nudges | hover | 320 | translate, scale, opacity | instant |
| Buttons | press 1 px | `:active` | 160 | transform | instant |
| Links, tabs, rows, chips | colour, border or background change | hover, selected | 160 | colour | instant |
| Waiting results (listing, admin page) | dim to 60 % after 200 ms (`busy`, `aria-busy`) | fetch | 160 | opacity | instant |
| Photo arrows | appear on hover (mouse) | hover | 160 | opacity | instant |
| POS cart line | accent tint holds, then fades (`pos-hit`); the quantity ticks from 125 % when it grew (`pos-tick`) | scan or Enter | 400 (160 fade) · 160 | opacity, transform | tint held 600 ms, no fade, no tick |
| Busy indicators | admin spinner (`animate-spin`), tracking map placeholder (`motion-safe:animate-pulse`) | while loading | 1 s / 2 s loops | rotate, opacity | stopped |

Anything not in this table is added only with a decision and a row here.

## 7. Browser surfaces

`::selection` uses the accent, `:focus-visible` is a 1.5 px accent outline with a 3 px offset, scrollbars are `ligne-forte` on `creme`, underline offset is 0.22em, and prices use tabular numerals.

## 8. Logo

Crown-stopper flacon, single-weight line art, drawn from scratch (no stock artwork). Wordmark "AMIR" in Bodoni Moda (opsz 28) and "PARFUME" in tracked Manrope between hairlines. Tagline in Amiri. The storefront uses `logo-horizontal-light.svg` (noir ink for light grounds); the admin sidebar and login use it too (D-052); the dark-ground variant is kept for dark plates such as the OG image. Files: lockup and horizontal in dark and light, icon (`currentColor`), favicon SVG plus 32 / 180 / 192 / 512 PNG, OG image 1200×630. Text is converted to outlines, so no fonts are needed. Rebuild with `docs/design/logo/build.sh`.

## 9. Admin surface (D-027, D-052)

Operate mode: clarity and speed over expression, for a desktop used all day under shop lighting and for the counter POS. The admin is the storefront's daylight family, calmer: no black, no champagne, and none of the logo colours.

**Colour.** Tokens in `client/src/styles/app.css`; where a value matches the storefront, the admin token points at it (`var(--color-…)`), and no admin component hard-codes a hex value (the print views excepted, see below).

| Token | Value | Use | Contrast |
|---|---|---|---|
| `papier` | = `creme` `#F8F2EE` | page ground | |
| `nacre` | `#FFFBF8` | panels, tables, inputs, sheets (chosen over pure white: calmer next to the cream ground, still reads as a clean table surface) | |
| `poudre` | `#EFE3DD` | sidebar, hover fills, disabled fills | |
| `trait` | `#E8DCD6` | table and panel hairlines (decorative) | |
| `trait-fort` | = `ligne-forte` `#8F7A82` | borders of controls: inputs, outlined buttons, chips, checkbox groups | 3.9:1 nacre · 3.2:1 poudre |
| `encre` | = `prune` `#2E2026` | ink | 15.1:1 nacre |
| `encre-2` | = `brume` `#6E5C62` | secondary text, table headers | 6.1:1 nacre · 5.0:1 poudre |
| `accent` | `#8C3A50` | primary buttons, active nav item, selected period, active tab underline, links, focus ring, the « à confirmer » count (on « Commandes », D-055) | 7.2:1 nacre · 5.9:1 poudre |
| `accent-vif` | `#742B40` | accent hover (deepens) | |
| `accent-fond` | `#F5E7EA` | selection: selected rows, bulk-action bar, selected chips and radio cards, `::selection` | ink 13.0:1 · accent 6.2:1 |
| `succes` / `succes-fond` | `#2B6E46` / `#E6F0E8` | delivered, active, success toasts | 5.3:1 on its tint |
| `alerte` / `alerte-fond` | = `danger` `#B3261E` / `#FBEAE8` | errors, returned orders, low stock, danger buttons | 5.6:1 on its tint |
| `avis` / `avis-fond` | `#8A5A0B` / `#F8EDD7` | warning: new order to call, read-only notes, customer notes | 5.1:1 on its tint |
| `info` / `info-fond` | `#2D5A80` / `#E7EEF5` | confirmed / prepared orders, the new-order banner, « Accueil » flag | 6.2:1 on its tint |
| `cuivre` | `#A4744A` | second chart series (boutique) | 3.9:1 nacre (chart mark) |

The rose accent is kept for actions and selection; whole tables and cards are never rose. Status hues are each different from the accent (red is orange-red, amber, blue, green), and every status also names itself in words, so "error" never reads as "brand". A cancelled order is neutral (closed, not an error); a returned parcel is red.

**Sidebar.** `poudre` column with a `trait` hairline on its inline-end edge, the light-ground logo, group labels in `encre-2`. The active item is a `nacre` fill with a 1 px `trait` ring, `accent` text and bold weight, with no coloured side bar. Hover: `nacre` at 60 %. Below `lg` the navigation collapses behind a « Menu » button (outlined). The items are not grouped under headings: a 1 px `trait` hairline separates Activité / Catalogue / Boutique in both states. The sidebar has one scroll area: the column is pinned to the viewport from `lg` up and only the nav scrolls (thin scrollbar, `trait-fort` thumb on `poudre`, gutter reserved on both edges so rail icons stay centred). Every item carries an icon from `components/admin/icons.tsx` (24 px grid, 1.5 stroke, `currentColor`, so it follows the row's text colour) with a 12 px gap; rows are at least 40 px tall. From `lg` up the sidebar folds to a 72 px icon rail (D-053): a bordered 36 px toggle with a double chevron (mirrored in RTL) beside the logo, Ctrl/⌘ + B, state kept per device. In the rail: centred icons, the crown-and-flacon mark instead of the wordmark, the count as an accent dot-badge on the icon's top-end corner, an initials avatar then logout as an icon button. The new-order sound is a switch in « Mon compte », not in the sidebar; so are the one-key shortcuts (« ? », « / », the till's « P »), on by default and turned off per device under « Clavier » (WCAG 2.1.4, D-101). Rail tooltips are a nacre card with a `trait-fort` border on the inline-end side, shown on hover and keyboard focus.

**Type.** Page titles in Bodoni at opsz 40 (2 rem); panel titles Manrope 15 px bold; everything else Manrope 13–15 px (text fields 16 px on touch screens, §4). Tables: 12 px `encre-2` headers, hairline row dividers, tabular lining figures on every admin table, numbers end-aligned.

**Buttons.** One hierarchy in `components/admin/ui.tsx` (`Button` and `buttonClass()` for links that act as buttons): primary is the only filled button (accent, deeper on hover); secondary is outlined (`trait-fort` border on nacre, ink border on hover); ghost is bare text; danger is outlined in `alerte`. All step on hover and press 1 px on click. Disabled: `poudre` fill with `encre-2` text, no press. Heights 32 (sm), 40 (default), 48 (lg: the call button in the queue). **Save buttons** stay off until the form differs from its starting values (`useDirty` in `components/admin/use-dirty.ts`, deep compare, `null` = `""` = missing); they use `pristine` (`aria-disabled`, same muted look, still in the tab order, a click or Enter does nothing) rather than `disabled`. After a successful save the saved values become the new baseline.

**Catalogue tables** (categories, brands, attributes, notes; `components/admin/catalog-table.tsx`). Full width, `nacre` card with `trait` hairlines, `encre-2` 12 px headers, rows 48–56 px. The whole row opens the edit sheet: a real button in the name cell whose hit area is stretched over the row (`::after`), so it is one tab stop, Enter opens it, and the focus ring (2 px accent, inset) outlines the whole row. Only controls (chips, « Modifier », « Supprimer ») sit above it; the space around them still opens the row. Hover: `papier` tint. A leading 40 px thumbnail (cover for photos, contained on a bordered `nacre` tile for logos) or, without one, the item's initial on `poudre`. « Supprimer » stays in the tab order but is refused, with the reason, while products use the item. Attribute values show the first two as chips and a dashed « … +n » chip that opens every value, with product counts and « Ajouter une valeur », in a row underneath.

**Forms.** 40 px controls on `nacre` with a `trait-fort` border; focus turns the border `accent` with a 1 px accent ring (2 px total). Selects use `Select` only (never a raw `<select>`): `appearance-none` with an authored 16 px chevron (`encre-2`, 1.5 stroke) placed at the inline end with a 12 px gap, so it mirrors in RTL; `size="sm"` gives the 32 px bulk-bar variant. Labels 13 px semibold above the field, hint or error below (the error replaces the hint); error text uses `alerte` and names the problem in words, from the `errors` dictionary (§5 « Forms », D-092). `Field` marks its control invalid itself, and with a `name` it shows the server's message for that field (`FieldErrors`). Money, ml, stock, days and sort orders use `NumberInput`. Checkboxes and radios use the accent. Selected chips (attributes) and radio cards (stock reasons): accent border, inner accent ring, `accent-fond` fill.

**Surfaces.** Panels: `nacre` with a 1 px `trait` border, 2 px radius, no shadow. Side sheets: native `<dialog>` on `nacre`, backdrop 40 % `prune`, opened and closed at once (no motion, §6). The rail folds at once too. Toasts sit bottom-end, tinted (`succes-fond` / `alerte-fond` with their text colour and a soft prune shadow); errors stay up longer. Bulk-action bars: `accent-fond` with an accent hairline, real outlined controls inside. Empty states: 15 px semibold title, one line of help, one action. The chart tooltip is a nacre card with a `trait-fort` border.

**Charts.** Site = `accent`, boutique = `cuivre`, separated by a 2 px gap in stacked bars, with a legend and the figures table (« Voir les chiffres ») so colour is never the only cue.

**POS.** Same palette, high contrast and large targets: a 56 px scan field with a 2 px ink border (accent on focus), 48 px result rows, a 56 px « Encaisser » button and a 36 px total in ink. Every other POS target is at least 44 px. Below 1024 px the total and « Encaisser » sit in a bar fixed to the bottom (in flow on short screens). Cart lines follow the cart's own width: under 36 rem the name takes the whole row and the stepper and line total go under it (the 1024 × 768 counter tablet). Keyboard hints are hidden on touch screens (D-078). A scanned or added item tints its cart line for a moment and a raised quantity ticks (`pos-hit`, `pos-tick`, §6), so the counter sees which line changed without reading the status line.

**Print views** (`order-print.tsx`, `pos-ticket.tsx`, `receipt.tsx`) stay black on white with their own literal values: they are printed on paper and on thermal receipt printers. **The 2FA QR code** stays black modules on a white quiet zone so phones can scan it.

**Language and RTL (D-054).** The admin runs in French (default) or Arabic, switched from the sidebar footer. Arabic sets `dir="rtl"` and `lang="ar-DZ"` on the shell and `<html>`; every layout uses logical properties and mirrors (checked at 1440 and 360). Admin strings live in `components/admin/i18n/{fr,ar}.json` (namespace `admin`, one language downloaded at a time); content shows the field of the admin language, Arabic falling back to French when empty, while edit forms keep both inputs (the French one `dir="ltr"`). Money, sizes, percentages, slugs and SKUs sit in `<Num>` (an isolated LTR run with tabular figures); Arabic uses « دج », « مل », « غ » and Latin digits. Printed tickets, invoices and delivery notes are unchanged in both languages.
