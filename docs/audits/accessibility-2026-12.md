# Accessibility audit — December 2026 (WCAG 2.2 AA)

Owner brief of 2026-12-14, **step 1 only** (audit, no code changed). Scope: storefront, admin, POS, print views and the order PDF, in French and Arabic (RTL).

## 1. Method

- **Stack:** production builds of the client and the api on a scratch database (`amir_a11y_check`: every migration plus `SEED_DEMO=true`, Cloudinary off), behind a node proxy on :8080 that gives each request its own `X-Real-IP`, like nginx. The owner's dev database was not touched: every prisma command named its database.
- **axe-core 4.11** in a scratch folder outside the repo (`@axe-core/playwright` installed too; axe was injected directly into `playwright-core` 1.65.2 with the system Chrome). Tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`. Every page in FR and AR at 360 and 1280 px, plus each open state:
  - **storefront (108 states):**
    - the 17 public pages (home, listings, family, /decants, rayon, brands, brand, search with results and empty, product, empty and full cart, tracking, favourites, two « Aide » pages, 404);
    - header menus open (desktop) and the phone menu;
    - the filter sheet;
    - the listing search with text typed;
    - photo zoom;
    - the cart drawer after an add;
    - checkout with and without errors;
    - tracking with errors and with a result;
    - the confirmation page with the PDF button.
  - **admin and POS (124 states):**
    - login with and without an error;
    - all 18 admin pages;
    - an order;
    - the product editor: « Contenances et prix », the size sheet with and without errors, a new product saved empty;
    - a catalogue edit sheet, the « ? » panel, the icon rail and the phone menu;
    - POS with results and with a cart;
    - the order print view.
- **Keyboard** (scripted Tab walks, ≤ 160 stops a page). For every stop it recorded:
  - the focus ring;
  - whether `elementFromPoint` hits a sticky bar (2.4.11);
  - the reading direction of stops on the same row (mirrored in RTL);
  - hidden focusable controls.

  Walks covered home, /parfums, a product, checkout, tracking and /decants (FR + AR × 360 + 1280), plus the admin product editor, dashboard and POS. The script also opened and closed every dialog and sheet by keyboard.
- **Visual:**
  - hero title contrast measured from pixels (the title made transparent, every pixel of its box compared with `nacre`), at 360 × 780, 1280 × 900, 1024 × 1366 and 844 × 390;
  - the focus ring on the hero button measured the same way;
  - the WCAG 1.4.12 text-spacing override on 7 pages × FR/AR × 360/1280;
  - colour-only cues checked on screenshots.
- **PDF:** two orders placed through the checkout (FR and AR). `pdfinfo` and `pdftotext` were run on the downloaded summaries, and the catalog was read.
- **Code read** where a script can't judge: header menus, gallery, tabs, toasts, order alerts, the session timeout, the re-sign-in dialog, keyboard shortcuts, image reordering.
- **Earlier audits referenced, not redone:**
  - slop audits D-076 to D-079;
  - UX (`ux-2026-12.md`);
  - mobile (`mobile-responsive-2026-12.md`: targets, 200 % text, reflow, keyboard covering fields);
  - motion (`animations-2026-12.md`: reduced motion, 2.2.2);
  - forms (`forms-2026-12.md`: focus on the first error, autocomplete, inputmode, error wording);
  - i18n/RTL (`i18n-rtl-2026-12.md`: `dir`/`lang`, mirroring, `<Num>`);
  - error handling and SEO.

### Corrections to the brief (the docs win)

- **JS budget:** 172 KB gzip (D-094, owner, 2026-12-13), not 170.
- **AGENTS.md rule 7** already says `motion/mini` + CSS (D-047, D-091); nothing to correct there.
- **`docs/design/slop-audit-2026-12/`** no longer exists (noted by earlier passes); the slop findings live in D-076 to D-079.
- **Target level:** PRODUCT.md (« Accessibility & Inclusion ») says WCAG **2.1** AA. This audit uses 2.2 AA as the brief asks; step 2 should update PRODUCT.md and record it as a decision.
- **« The sizes table and size sheet »** are in the admin product editor (D-083). On the storefront, the sizes are the priced size chips. Both were covered.
- **The hero title** is noted « at worst 3.5:1 » in DESIGN.md §5. The pixel measurement below finds a few pixels lower (A11).

## 2. What holds up

- **axe on the storefront: 0 violations in 104 of 108 states.** The other 4 are A5, on the Arabic cart button. No `color-contrast`, `target-size`, `aria-*`, `label`, `image-alt`, `link-name` or `button-name` failure anywhere, FR or AR.
- **Structure:**
  - exactly one H1 on every page and state;
  - one `<main>` (except A16);
  - `lang` and `dir` right on `<html>` everywhere;
  - no horizontal overflow at 360 in any state.
- **Skip link** (« Aller au contenu » / « انتقل إلى المحتوى ») is the first stop, visible on focus, and moves the sequential focus into `<main>`. The admin has its own (`#admin-main`).
- **Dialogs and sheets** are all native `<dialog>`:
  - the cart drawer, the filter sheet and the photo zoom (FR/AR, 360/1280);
  - the admin size sheet, the catalogue edit sheet and the « ? » panel.

  Each takes focus when it opens and keeps Tab inside. Escape closes it and focus returns to the opener. A dirty size sheet asks « Abandonner les modifications ? » on Escape.
- **Header menus** are disclosure buttons with `aria-expanded`. ↓ enters the list, ↓ ↑ Home End move, Tab leaves, and Escape closes and returns to the button, in FR and AR. The phone menu groups are disclosures too.
- **Focus:**
  - no stop was hidden behind the sticky header, the phone buy bar or the admin save bar (2.4.11);
  - every stop had a visible ring;
  - card links draw theirs on `::after`;
  - the hero button's nacre ring measures a median 10:1 (1280) and 5.4:1 (360) against the unfocused pixels;
  - no focusable control is invisible;
  - in RTL the focus order follows the visual order (no same-row reversals).
- **Live regions:**
  - listing count (`role=status`, « 22 parfums »);
  - cart quantity and product price (`aria-live=polite`);
  - PDF state (`role=status`);
  - tracking result (`aria-live`);
  - admin toasts (`aria-live=polite`), field errors (`role=alert`), the polling banner (`role=status`).

  Adding to the cart opens the drawer with focus on « Fermer », so the screen reader hears « Panier, dialogue ».
- **States:** size chips `aria-pressed`; gallery thumbnails `aria-current`; nav links `aria-current="page"` (NavLink); admin tabs `role=tab` with arrow keys.
- **Tables:** the « Livraison » fee table (`th scope=col/row`), the hours table, the admin sizes table (a `<table>` from 640 px, a headed list under it), and the 14 admin tables. These are simple tables with their header row in `<thead>`, so the scope is implied; the dashboard, stock, sizes and chart tables also set `scope`. No fake tables (no `role=table` on divs).
- **Forms** (forms audit, re-checked here):
  - visible labels and `aria-required`;
  - errors tied with `aria-describedby` and `aria-invalid`, and focus moves to the first error (checkout, tracking, the admin size sheet);
  - `autocomplete` `name` / `tel-national` / `address-line1`;
  - `inputmode=tel`;
  - pristine save buttons use `aria-disabled`, with « Aucune modification » as the title and « Tout est enregistré » in the save bar.
- **Colour is never the only cue:**
  - stock shows the figure, the threshold and the tab names;
  - « Plus que 1 en stock » and « Épuisé » are words;
  - selected sizes add a ring and `aria-pressed`;
  - order statuses name themselves;
  - charts have « Voir les chiffres ».

  The one exception is A14.
- **Motion:** reduced motion is respected everywhere and the brand marquee has a pause button (motion audit, `motion.test.tsx`).
- **Dragging (2.5.7):**
  - the gallery has thumbnails and arrows;
  - admin photos have ← → buttons;
  - every marquee brand is also under « Marques » in the header.
- **Timing:** checkout has no time limit; the 3 s rule is a minimum, not a deadline. Polling and the chime never move focus; the « / » shortcut focuses the search only when pressed. Rail tooltips show on focus and close with Escape (1.4.13).
- **PDF:**
  - title « Récapitulatif de commande AP-… » / « ملخص الطلب AP-… »;
  - `/Lang` fr-DZ / ar-DZ;
  - selectable text in a sensible reading order: shop, number and date, then customer, delivery, lines and totals;
  - ink on white.
- **Print views:** black on white, in document order (mobile audit: A4 and 58/80 mm, nothing clipped).

## 3. Findings

Severity: **blocker** (a task can't be done), **serious** (a group of users is shut out of part of a task, or axe « serious » on many pages), **moderate**, **minor**.

| ID | Page | WCAG | Issue | Evidence | Severity | Fix | FR/AR |
|---|---|---|---|---|---|---|---|
| A1 | Admin, every page (sidebar footer) and login | 2.5.3 Label in Name; 3.1.2 | The language button shows « العربية » (« Français » in Arabic) but is named « Afficher l’administration en arabe » (« عرض لوحة الإدارة بالفرنسية »). A voice-control user who says what they see can't press it. The visible word has no `lang` of its own | axe `label-content-name-mismatch`, 54 of 124 states, FR + AR, 360 + 1280; `button[aria-label="Afficher l’administration en arabe"]`; `before/admin-fr-1280-dashboard.jpg` | serious | Drop `aria-label`. Name it from the visible text: `<span lang="ar">العربية</span><span class="sr-only"> — afficher l’administration en arabe</span>`. Same on the login page | both |
| A2 | Admin dashboard, « Wilayas » table, phones | 2.1.1 Keyboard | At 360 the wilaya table (`min-w-155`) scrolls sideways in a `div` that can't take focus, so a keyboard user can't reach the return-rate and revenue columns | axe `scrollable-region-focusable`, `pages/admin/dashboard.tsx:340` `.-mx-5.overflow-x-auto`; FR + AR at 360; `before/admin-fr-360-dashboard.jpg` | serious | Use the shared table wrapper, or `tabIndex={0}` + `role="region"` + `aria-labelledby` the panel title + the focus ring. Check that the other `scroll-cue-x` wrappers do the same | both |
| A3 | Admin « Attributs » | 2.5.3 | The « … +6 » chip is named « Toutes les valeurs (8) »; the visible « +6 » is not in the name | axe `label-content-name-mismatch` on `button[aria-label^="Toutes les valeurs"]`, FR + AR; `before/admin-fr-1280-attributes.jpg` | moderate | Name = visible text + context: no `aria-label`, add `<span class="sr-only">valeurs de plus, voir toutes</span>` | both |
| A4 | Admin « Importer des produits » | 2.5.3 | The file drop zone button is `aria-labelledby` a label whose text is not the button's visible text | axe `label-content-name-mismatch` on `button[aria-labelledby][aria-describedby].w-full` (the drop zone), FR + AR; `before/admin-fr-1280-import.jpg` | moderate | Let the button's own text be its name and keep the label as `aria-describedby` | both |
| A5 | Storefront header, Arabic, cart with 1 or 2 items | 2.5.3 | The badge shows « 1 » but the button is named « السلة، منتج واحد » (the Arabic `_one` / `_two` forms spell the number out), so « 1 » is not in the name | axe `label-content-name-mismatch` on `button[data-cart-target]`, AR 360 (cart, checkout, tracking); `before/ar-360-cart-full.jpg` | moderate | Keep the figure in the name for every count: e.g. « السلة، عدد المنتجات: 1 » (D-054 neutral pattern). **Arabic wording: needs your OK** | AR |
| A6 | Home « Nos parfums » tabs | 4.1.2; 2.1.1 (expected pattern) | `role=tab` buttons with no arrow keys and no roving `tabIndex`: all four are Tab stops. The tabs have no `id` and the panel no `aria-labelledby`, so a screen reader announces tabs that don't behave as tabs | `pages/home.tsx:165-183` | moderate | ← → (mirrored in RTL), Home, End; `tabIndex=-1` on unselected tabs; ids + `aria-labelledby`. Or drop the tab roles and use `aria-pressed` buttons (cheaper) | both |
| A7 | Storefront and admin in Arabic: product names, descriptions, card « Inspiré de » | 3.1.2 Language of Parts | When a product has no Arabic name or description, the French text shows on Arabic pages with no `lang="fr"`, so an Arabic voice reads « Coffret Khamrah », « Amber Oud huile parfumée » or « Yara brume corps & cheveux » as Arabic. (Brand and perfume names are proper names: exempt.) 14–62 Latin runs per Arabic page inside `lang="ar"` | DOM walk on `/ar`, `/ar/parfums`, a product, `/ar/decants` | moderate | `pick()` returns which language it used; the fallback is wrapped in `<span lang="fr" dir="auto">` (storefront cards, product title and description, cart, admin lists). French pages carry no Arabic run without `lang="ar"` (checked) | AR |
| A8 | Order PDF, Arabic | 1.3.1, 4.1.2 (the text layer) | Every word with the lam-alef ligature comes out reversed when the text is copied or read aloud: « الولاية » → « الوالية », « الاسم » → « االسم », « الاستلام » → « االستالم ». The text is drawn in visual order and the ligature glyph maps to « لا » | `pdftotext` on `before/order-summary-ar.pdf` | moderate | Map the ligature glyph to its reversed pair in the visual run (or draw with ActualText), and test with `pdftotext`. No tagged PDF (see A17) | AR |
| A9 | Checkout, tracking, admin forms | 3.3.2 Labels or Instructions | The red « * » is not explained in text anywhere. Fields have `aria-required`, so screen readers are fine; sighted users get no key | `before/fr-1280-checkout_errors.jpg`; no key in `fr.json` / `ar.json` | minor | One line under each form title: « Les champs marqués * sont obligatoires. » / « الحقول التي تحمل * إجبارية. » (storefront `Field` area and the admin `Field` forms) | both |
| A10 | Admin, every page and the POS | 2.1.4 Character Key Shortcuts | « ? » and « / » (« ؟ », « ظ »), and « P » on the till's done screen, are single-key shortcuts with no way to turn them off. They don't fire in text fields | `pages/admin/layout.tsx:170-182`, `pages/admin/pos.tsx:304-308` | minor | A « Raccourcis clavier » switch in « Mon compte » next to the sound switch (per device), or Shift/Alt as a modifier. The till's any-key → scan field is fine (it is focus, not an action) | both |
| A11 | Home hero title | 1.4.3 (large text, 3:1) | Most of the title is well above 3:1 (5th percentile 5.3–9.4:1), but bright pixels of the photo under the strokes drop to 2.8:1 (FR 1280 × 900) and 2.9:1 (FR 844 × 390). Arabic is ≥ 4.5:1 everywhere | Pixel measurement: FR 1280 × 900 min 2.83 / p5 5.82; FR 844 × 390 min 2.89 / p5 5.35; FR 1024 × 1366 min 3.16; FR 360 min 5.36; AR min 4.50–6.02 | minor | Deepen `hero-scrim` slightly on the reading side (wide crop) until the minimum is ≥ 3:1. **A colour you chose: needs your OK**. Update DESIGN.md §5 « at worst » | FR |
| A12 | Product cards, « Inspiré de … » line, phones | 1.4.12 Text Spacing | With the WCAG spacing override the `line-clamp-2` line cuts the original's name (« Inspiré de Baccarat Rouge 540 — Maison… ») on 2–3 cards per listing. Nothing else clips or overflows on 7 pages × FR/AR × 360/1280 | text-spacing run; `span.line-clamp-2`; `before/spacing-fr-360-_parfums.jpg` | minor | `line-clamp-3`, or clamp only the house name (the perfume name stays whole) | both |
| A13 | Admin session | 2.2.1 Timing Adjustable | A session ends after 12 h idle (`IDLE_MS`, under the 20 h exception) with no warning before it. Nothing typed is lost (the sign-in dialog opens over the form, D-092), but the user can't extend it beforehand | `server/src/middleware/auth.ts:15`, `components/admin/reauth.tsx` | minor | A banner 2 min before idle expiry, « Votre session va expirer. Rester connecté », that pings the api. Or record that re-sign-in without loss is the accepted answer | both |
| A14 | Admin dashboard, wilaya return rate | 1.4.1 Use of Color | A high return rate (≥ 30 % over ≥ 5 parcels) is shown only in red + bold, with no word saying it is high | `pages/admin/dashboard.tsx:364` | minor | Add « élevé » / « مرتفع » (or a labelled icon) next to the figure | both |
| A15 | Admin login | 3.3.1 (D-092 « never a silent refusal ») | « Se connecter » is `disabled` until both fields are filled, and the 2FA button until 6 digits, with no reason on screen; the disabled button also leaves the tab order | `pages/admin/login.tsx:113,142` | minor | `aria-disabled` + field errors on press (the forms rule), as on the storefront | both |
| A16 | Admin login, order print view, POS ticket | 1.3.1 (landmarks) | No `<main>` landmark (0 on these pages) | axe facts `mains=0` | minor | Wrap the form / document in `<main>` | both |
| A17 | Order PDF | 1.3.1 (PDF), PDF/UA | Untagged (no structure tree), as expected for pdf-lib. Also no `DisplayDocTitle`, so viewers show the file name instead of the title | `pdfinfo`: `Tagged: no`; catalog without `/ViewerPreferences` | minor | **Untagged: noted, not fixed** (brief). `DisplayDocTitle`: `setTitle(…, { showInWindowTitleBar: true })`, one line | both |

**Count: blocker 0 · serious 2 · moderate 6 · minor 9** (A17 is half a note).

## 4. Brief checklist, item by item

| Brief item | Result |
|---|---|
| 1. axe, every page, FR + AR, 360 + 1280, open states | 232 states: storefront 0 violations except A5; admin A1–A4 |
| 2. Keyboard: reachable, no traps, focus not hidden | Holds (§2). One unreachable region: A2 |
| Logical order, mirrored in RTL; skip link | Holds |
| Dialogs trap, Escape, return focus | Holds, all seven |
| Header lists and selects follow arrow keys | Menus hold. Selects are native `<select>` (browser keys). Home tabs: A6 |
| Brand strip and gallery: single-pointer alternative (2.5.7) | Holds |
| 3. Landmarks, one H1, heading order | Holds; A16 |
| Names on icon buttons (cart, favourite, menu, language, quantity, photo arrows, clear search) | All named. A1 and A5 for label in name |
| Alt text; links that make sense alone | axe clean. Product photos have « {name}, flacon » alts; the zoom slide is named « Agrandir l’image : … » |
| Live regions | Holds (§2) |
| `aria-current`, `aria-expanded`, `aria-pressed`, `aria-selected` | Holds; A6 for the tab pattern |
| Real tables | Holds |
| 4. Forms | Holds (forms audit); A9, A15 |
| 5. lang/dir, mixed-language runs, `<Num>`, mirroring | `<html>` holds; mixed runs A7; `<Num>` is an LTR `bdi`-like run, read in order (prices such as « 58 000 DA » are read by the synthesiser: to hear on TalkBack, §6) |
| 6. Contrast (text, icons, borders, focus, disabled) | axe clean; tokens in DESIGN.md §2 / §9 all ≥ AA (borders `ligne-forte` 3.2–3.9:1). Hero: A11. Disabled states are exempt |
| Reflow 320, 200 % text, text spacing | Reflow and 200 %: mobile audit (D-090, M4), and 0 overflow at 360 here. Text spacing: A12 |
| Not by colour alone | Holds; A14 |
| Targets ≥ 24 px, project 44 / 40 | axe `target-size` clean on 232 states. The 16 px checkboxes and radios sit inside full-row labels. 44 / 40 px: mobile audit (M9 fixed) |
| 7. Reduced motion, pause > 5 s | Holds (motion audit) |
| Polling and sound don't steal focus | Holds |
| Warning before session expiry | A13 |
| 8. PDF title and selectable text; tagging; print contrast | Title and text hold; A8, A17; ink on white |

## 5. Not exercised

- **Real screen readers:** TalkBack on Android (FR, AR), NVDA on Windows, VoiceOver on iOS. The tree was checked, not heard. Owner items in TASKS.
- **iOS Safari, real phones, a real keyboard on the POS,** and Windows forced colours (High Contrast).
- **The Arabic 1280 product and checkout states** after the first add. My own test orders sold out the products the script picked (stock is real on the scratch DB). The same states ran at AR 360 and FR 1280.
- **Printing on paper** and on a thermal printer.

## 6. Step-2 plan (after your go-ahead)

1. A1, A2 (serious), then A3, A4, A6, A7, A8.
2. A5 and A11 need your OK first (Arabic wording; a colour you chose).
3. Minor: A9, A10, A12–A17, all cheap. A13: a warning, or record re-sign-in without loss as the accepted answer.
4. Tests: roles and names in component tests (the language button, the cart button in AR for counts 1 and 2, the home tabs' keys, the dashboard region). An axe check of the main pages is possible only with `axe-core` as a dev dependency: I'll ask before adding it.
5. Docs: PRODUCT.md to WCAG 2.2 AA; DESIGN.md if the hero scrim changes; a D-101 decision; TASKS owner items (TalkBack FR + AR, NVDA, phone with large text, real keyboard on the POS).

## 7. Step 2: what changed (2026-12-14)

Same scratch stack, production build, demo data. Decision D-101.

| # | Severity | Status | How |
|---|---|---|---|
| A1 | serious | fixed | Visible « العربية » / « Français » is the name; the explanation follows in an `sr-only` span. `login.test.tsx` checks it |
| A2 | serious | fixed | Wilaya scroller is `role=region`, `tabIndex=0`, labelled « Wilayas » |
| A3 | moderate | fixed | « +n » stays in the name, « Toutes les valeurs (n) » follows in `sr-only` |
| A4 | moderate | fixed | Drop zone named by its own visible title and rules |
| A5 | moderate | fixed (owner OK) | `cartCount_one` / `_two`: « السلة، عدد المنتجات: {{count}} »; `labels-a11y.test.ts` checks every count in FR and AR |
| A6 | moderate | fixed | Tabs pattern: roving `tabIndex`, ← → (mirrored in AR), Home/End, tab `id` + panel `aria-labelledby`; `home-tabs.test.tsx` |
| A7 | moderate | fixed | `langOf()` puts `lang="fr"` on French fallbacks (cards, product title and description, cart, checkout recap, admin product list) |
| A8 | moderate | fixed | `fixLigatureText` maps lam-alef glyphs in reading order; « الاسم », « الولاية », « الاستلام » extract correctly |
| A9 | minor | fixed | `RequiredNote` on checkout, tracking, admin login, product editor and size sheet |
| A10 | minor | fixed | « Mon compte » → « Clavier » turns « ? », « / » and « P » off per device |
| A11 | minor | fixed (owner OK) | Scrim 76 % → 60 % at 40 % → transparent 70 %; worst title pixel 3.16:1 (1024 × 1366), 3.52 (1280 × 900), 3.56 (844 × 390), 5.36 (360); AR 4.50–6.37 |
| A12 | minor | fixed | « Inspiré de » no longer clamped; spacing override: 0 clipped on 21 pages (FR 1280, AR 360 and 1280) |
| A13 | minor | closed by decision | No warning built: the 30 s orders poll keeps a visible admin alive, and re-sign-in keeps every input (D-092). See D-101 |
| A14 | minor | fixed | « élevé » / « مرتفع » beside the red rate |
| A15 | minor | fixed | Buttons stay enabled; a press names the missing field and focuses it |
| A16 | minor | fixed | `<main>` on login, order print and POS ticket |
| A17 | minor | half fixed | `DisplayDocTitle` set (title shown in FR and AR); the PDF stays untagged (pdf-lib), by choice |

**Counts, before → after:** blocker 0 → 0, serious 2 → 0, moderate 6 → 0, minor 9 → 1 (A17: untagged PDF, accepted). A13 is closed by decision.

**axe (WCAG 2.2 AA tags), before → after:**
- storefront: 0 violations in 110 states → 0; the A5 failure (AR cart with 1–2 items) is gone;
- admin: 58 failing states (54 `label-content-name-mismatch`, 4 `scrollable-region-focusable`) → 0 in 128 states;
- states the step-1 scripts never reached, run separately on the new build, all 0: the admin size sheet (FR and AR, 360 and 1280) and the order confirmation page (FR 1280, AR 360).

**Other checks:** `pnpm check` green (client 358 tests, server 541, no prod vulnerabilities). Storefront JS: Arabic product page 170.587 KB, checkout 167.574 (budget 172).

**Not re-run in step 2:** the keyboard walks (`keys`, `admin-keys`); the tabs and the login are covered by component tests. They are left for step 4, along with real screen readers, which stay owner items.


## 8. Step 3: proposals (pick any; nothing is built yet)

The ideas in the brief, checked against the code. One was dropped: a "pause animations" control. No animation on the site runs longer than 5 s or loops: the only CSS `animation`s are entrances and state ticks under 1 s. Every one of them waits for `prefers-reduced-motion: no-preference`, and the fly-to-cart follows the same rule (D-091). WCAG 2.2.2 does not apply, and a control would be a switch with nothing to stop. A forced-colours check replaces it (P4).

| # | Proposal | What it means | Cost and limits |
|---|---|---|---|
| **P1** | **axe in `pnpm check`** | A Vitest suite renders the risky widgets in jsdom and runs axe on each: login, checkout form (with errors), cart drawer, home tabs, size sheet, admin language button, wilaya table. It fails on any WCAG A/AA violation. Optionally, a `pnpm --filter client a11y:walk` script (same shape as `i18n:walk`, D-098) runs axe on a running stack at 360 / 1280, FR / AR; it stays out of `pnpm check`, which has no stack | **Needs `axe-core` as a dev dependency** (MPL-2.0, no runtime code, about 3 MB in `node_modules`). Your OK is needed. jsdom can't measure contrast or layout, so those rules stay with the walk. About 8 test files |
| **P2** | **« Accessibilité » page under « Aide »** | A CMS page seeded FR + AR (`pages.json`, upsert, editable in admin « Pages »), linked in the footer's « Aide » column, with title, description, canonical and hreflang like the other CMS pages. Text: the shop *aims at* WCAG 2.2 AA (no claim of conformance); what was tested and how (this audit, December 2026); known limits (the PDF summary has no tags; not yet tried with every screen reader); how to report a problem (the existing contact page) | No code beyond a seed entry and a footer link. **You approve the wording**: I draft it in FR and AR, with no invented facts and only the channels already on « Contact » |
| **P3** | **Checkout error summary** | When a press of « Confirmer la commande » finds **two or more** errors, a box above the form says « 3 champs à corriger » with a link to each field (name, phone, commune…), and focus goes to the box. A single error keeps today's behaviour (focus on the field). Same on the « Suivre ma commande » form if it ever has more than one field in error | Small: one component, FR + AR strings, a component test. Phones: the box is at the top of the form, so a long form no longer sends people searching. Storefront JS + about 0.3 KB on checkout (167.6 → ~167.9, budget 172) |
| **P4** | **Windows high-contrast (forced colours)** | Emulated in Chrome (screenshots in `docs/design/accessibility/forced-colors/`). Three gaps: (1) filled buttons lose their fill and show no edge: « Ajouter au panier », « Confirmer la commande » and « Enregistrer » read as plain text; (2) the selected size on the product page differs from the others only by bold (« 90 ml » vs « 50 ml »); (3) in admin tabs (« Mon compte ») every tab shows the same line, so the open one can't be told apart. Fix: buttons get a transparent border (visible only in forced colours), and selected chips and tabs get a `@media (forced-colors: active)` rule using system colours (`Highlight`). A DESIGN.md line records it | CSS only, in the existing button / chip / tab classes. No colour you chose changes in normal mode. Not a WCAG failure as such, but it is the mode many low-vision Windows users run |
| **P5** | **Admin shortcuts easier to find** | Today: the « ? » button in the sidebar header opens the list, and the till shows F2 and Entrée. Add the key where it acts: a small « / » `kbd` at the end of each admin search field (hidden on touch, hidden when « Clavier » is off); `aria-keyshortcuts` on the search fields, the till's scan field (F2) and pay button (F9); and in the shortcut list, a line « Désactiver les raccourcis à une touche » linking to « Mon compte » → « Clavier » | Small, admin-only (no storefront JS). FR + AR strings |

Out of bounds, unchanged: no accounts, reviews, promotions or tracking. No new runtime dependency in any proposal; only P1 adds a dev dependency, and only with your OK.
