# Mobile and responsive audit, December 2026 (step 1: audit only)

Owner brief of 2026-12-11. This audit checks that every page works from 320 to 2560 px and holds up under real phone behaviour: the on-screen keyboard, notches, in-app browsers, landscape, touch, large text and print. **No application code was changed.** Fixes wait for the owner's go-ahead (step 2).

Screenshots: `docs/design/mobile-responsive/before/` (named `mNN-…`, matching the finding ids below).

## How it was checked

- **Build.** Production build (`react-router build` + server `dist/`) from the current working tree. Served by `react-router-serve` on :3200, with the API from `dist/` on :4200 behind a small local proxy on :8090. The owner's dev servers and dev database were not touched.
- **Database.** Scratch database `amir_mobile_check` (`migrate deploy`, then the `SEED_DEMO=true` seed with Cloudinary off). The demo password is in the session scratchpad, not in the repo. Long content was added on top of the seed:
  - one product with an 88-character French name and a 113-character Arabic name;
  - 6 bottle sizes and 4 décants, with prices up to 125 000 DA (6 digits) and a struck-through compare price;
  - an 88-character « Inspiré de »;
  - three 20-line orders (web « Nouvelle », web « Expédiée », counter sale) with a 47-character customer name, a long address and a 300-character note;
  - a long staff name.
- **Browser.** `playwright-core` driving the system Google Chrome. No WebKit and no bundled Chromium are installed, so **every phone result below is Chromium**, iPhone sizes included. iOS Safari behaviour (zoom on focus, toolbars, home indicator) is reasoned from the code and listed for a real device. Viewports were set by hand (`isMobile`, `hasTouch`, a set device pixel ratio), not with named device profiles. Reduced motion was on during sweeps, so animations did not move layouts mid-measure.
- **Sweeps.** Five scripts:
  - **Width sweep.** Every page and state, FR and AR, at every 40 px from 320 to 2560, plus 375 / 390 / 412 / 639 / 641 / 767 / 768 / 820 / 844 / 1023 / 1024 / 1279 / 1366. At each width a probe looked for:
    - page overflow;
    - text off screen, clipped, truncated or spilling out of its button or cell;
    - two lines of text overlapping;
    - button labels that wrap;
    - boxes that scroll sideways;
    - lines over 95 characters.
    A screenshot was taken only where something first broke. 40 storefront pages and states, 45 admin pages and states.
  - **Touch targets.** Every visible control at 360 and 1024 px. The size is measured by hit-testing outwards from the centre, so padding and `::after` hit areas count. Inline links in running text are left out. Storefront and POS need 44 px, admin rows 40 px.
  - **Keyboard.** The layout viewport is shrunk to the space left above a keyboard (360 × 380 upright, 740 × 170 landscape), the way Android WebView (Instagram, TikTok) and Firefox resize. Each field is focused and checked against the sticky header and the fixed bottom bars. The same script lists each field's `type`, `inputmode`, `enterkeyhint`, `autocomplete` and font size.
  - **Mixed checks:**
    - layout shift on load and while scrolling;
    - served image width against rendered width × DPR at 360@3, 412@2.6, 768@2, 1366 and 2560;
    - hero crops at six sizes;
    - text at 130 % (Android "large font") and 200 %;
    - touch-scroll gestures (CDP `synthesizeScrollGesture`) on the sheets, the drawer, the menu and the brand strip;
    - the POS at six counter sizes;
    - admin tables at 768 to 1024;
    - rotation in the middle of a task;
    - print to PDF (A4 invoice and delivery note, 80 and 58 mm tickets).
- **Not exercised here:** a real phone, iOS Safari, the Instagram and TikTok in-app browsers, a real keyboard opening and closing, a real counter tablet, a thermal printer (see « Only on a real phone »).

### Corrections to the brief (the docs win)

1. **WebKit is not available.** Only `playwright-core` and the system Chrome are installed. Every phone size ran in Chromium, as the brief allows. Named device profiles were not used, so the "don't set deviceScaleFactor" rule did not apply. The DPR was set by hand (2, and 1 for screenshots).
2. **"The sizes table and size sheet" are admin screens (D-083).** On the storefront the shopper picks sizes from chips grouped « Flacon » / « Décant » (D-085). Both were covered. The UX audit made the same correction (`docs/audits/ux-2026-12.md`, correction 3).
3. **`docs/audits/` held one earlier file,** `ux-2026-12.md`. Its findings F20 (PDF in in-app browsers) and the step-3 proposals are referenced, not redone. The slop audits (D-076 to D-079) found no responsive problem that is still open.
4. **16 px inputs.** DESIGN.md §4 requires 16 px text inputs on storefront phones and tablets. §9 sets admin controls at 13 to 15 px for a desktop. The brief asks for 16 px wherever iOS would zoom, admin included. That changes §9, so it is an owner decision (M3).
5. **`100vh` is not used anywhere.** Full-height layouts already use `svh` / `dvh`. That part of step 2 is already done; this audit reports only what still breaks.

---

## Audit health score

| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 3 | At 130 % text the header overflows on every storefront page (M4). Admin controls under 40 px at 360 (M9) |
| 2 | Performance | 4 | Layout shift 0.000 on 20 page loads (FR / AR, 360 / 1366). Served image widths match the rendered size |
| 3 | Theming | 4 | Tokens hold at every width. The print views keep their own black-on-white values by design |
| 4 | Responsive design | 2 | POS cart unreadable at 1024 × 768 (M1). Product editor overflows with long names (M2). Admin inputs make iOS zoom (M3) |
| 5 | Implementation integrity | 3 | One pattern repeats: `truncate` / fixed-width content inside grid or flex items without `min-w-0` (M1, M2, M12) |
| **Total** | | **16/20** | **Good**: the storefront is solid; the admin and POS on tablets need work |

**Implementation integrity verdict: pass, with one systemic gap.**
- The storefront is built mobile-first:
  - `svh` / `dvh`, logical properties and real `<dialog>`s;
  - no scroll chaining behind sheets;
  - zero layout shift;
  - a swipe strip that keeps vertical scrolling.
- The admin was built desktop-first (D-008 note in DECISIONS: "admin … not optimised for phone, except the POS and the order queue"). Its controls, tables and type assume a mouse, and at the one tablet width that matters for the till (1024 × 768) the POS breaks.

**Executive summary.** 4 × P1, 10 × P2, 5 × P3. No P0: every task can be finished in Chromium. The P1s:
1. **M1:** the POS cart is unreadable on a 1024 × 768 counter tablet.
2. **M2:** the product editor breaks with a long product name.
3. **M3:** iOS zooms into every admin field.
4. **M4:** at the Android "large font" setting the storefront header overflows.

---

## Findings

Severity:
- **P1:** a task becomes hard, or a WCAG AA failure.
- **P2:** an annoyance with a workaround.
- **P3:** polish.

FR / AR: « both » means it was seen in both languages.

| # | Page | Device / width | FR / AR | Issue | Screenshot | Sev. | Fix (step 2) |
|---|---|---|---|---|---|---|---|
| **M1** | POS `/admin/caisse` | 1024 × 768, 1024–1150 px with the sidebar open (counter tablet in landscape, iPad landscape, small laptops) | both | The cart column shrinks to about 210 px between the 236 px sidebar and the 360 px total panel. Each line puts 44 px picture + qty stepper (140 px) + line total (104 px) side by side, so the name column falls to about 10 px. « Eau de parfum 200 ml » stacks one word per line, and the product name is clipped (probe: `CLIPPED 35px` at 1024–1120). At 1366 and 1280 it is fine. At 768 / 820 upright the phone layout with the bottom bar takes over and works | `m01-pos-1024x768-fr.png`, `m01-pos-1024x768-ar.png` | **P1** | Lay the cart line out by the cart column's width, not the viewport (container query on the cart list). Under about 520 px: name and size on a full row, then qty and total. Also open the till with the sidebar folded to the rail at `lg`–`xl` |
| **M2** | Product editor `/admin/produits/:id`, every section, and the size sheet | **all widths** with a long name (88 characters: 482 px overflow from 320 to 2560). Demo « Supremacy Collector's Edition »: 11 px overflow at 360 | both | The SEO title hint shows the generated title in a `truncate` span inside the field's grid. A grid item without `min-w-0` takes the text's full width, so the whole form grows past the screen. Every field, tab and the « Enregistrer » bar then sit partly off screen, and the size sheet inherits it | `m02-product-editor-long-name-390-fr.png` | **P1** | `min-w-0` on the hint row and on `Field`'s grid (`components/admin/ui.tsx`, `product-edit.tsx:595`). Add a long-name case to the overflow test |
| **M3** | All admin forms (365 fields), admin login, POS discount and customer fields. Storefront: listing search, sort and price fields from 1024 px | iPhone, iPad, any iOS browser | both | Admin inputs, selects and textareas are 14 px (12 px for photo alt text). The storefront drops to 14 px at `lg`. iOS zooms into any field under 16 px and stays zoomed, so the owner (TASKS: "use the admin on your phone") and a till on an iPad see the page jump on every field | — (font sizes listed in the keyboard script output) | **P1** | 16 px on coarse pointers only (`pointer-coarse:text-base` in the admin `INPUT` token and the storefront `lg:text-sm` fields). Desktop keeps 14 px. DESIGN.md §9 changes, so **owner decision** |
| **M4** | Every storefront page (header) | 360 px at 130 % text (Android "large font"); 200 % | both | At 130 % the header row is wider than the screen: 12 px of sideways scroll in FR, 29 px in AR, and the cart badge is cut. At 200 % the language switch and the cart are 200 px off screen and the page scrolls sideways (WCAG 1.4.4 / 1.4.10). The checkout and confirmation reflow correctly | `m04-text-130pc-home-360-fr.png`, `m04-text-200pc-home-360-fr.png` | **P1** | Header items in `rem` with a cap; the language label already hides under 360 px, so also hide it when the row is too tight (container query on the header). The logo may shrink. Test at 130 / 200 % in the overflow sweep |
| **M5** | Home, product, cart drawer, checkout | phone landscape 740 × 360, 844 × 390 | both | Height is the constraint: the announcement bar (40 px) + the sticky header (64 px) take 29 % of the first screen, and on the product page the header + buy bar keep 120 of 360 px. The home hero's « Voir les parfums » ends at y 384, under the fold (FR; AR 351, just in). The cart drawer shows about one line between its 72 px header and 200 px footer | `m05-landscape-home-740x360-fr.png`, `m05-landscape-product-740x360-fr.png`, `m05-landscape-cart-drawer-740x360-fr.png` | P2 | Short screens (`max-height: 30rem`): a 48 px header that slides away on scroll down and back on scroll up; hero height from `svh` minus the header, so the button stays in; a compact drawer footer (subtotal and button on one row) |
| **M6** | Product editor, settings, any long admin form; storefront forms in landscape | Android WebView / Firefox with the keyboard open (layout shrinks): 360 × 380 upright, 740 × 170 landscape | both | The admin `SaveBar` (sticky, about 65 px) covers the field being typed in: 8 of the new-product fields sat behind it at 360 × 380. In landscape with the keyboard up, 64 of the 170 px left go to the storefront's sticky header. A focused field lands right at its edge (4 px under), and the error jump on checkout relies on Chrome centring it (Safari scrolls to "nearest") | — (keyboard script output) | P2 | `scroll-padding-top` = header height and `scroll-padding-bottom` = bar height on `html`. Hide the SaveBar and the buy bar while a text field has focus on a coarse pointer, or make them `static` under 30rem of height |
| **M7** | Product buy bar, filter sheet footer, cart drawer footer, admin SaveBar, toasts, POS bottom bar | iPhone with a home indicator or notch; landscape | both | The viewport meta has no `viewport-fit=cover`, so `env(safe-area-inset-*)` is 0 everywhere. The POS bar's `max(0.75rem, env(safe-area-inset-bottom))` does nothing, and no other fixed bar reserves the home-indicator area. Not visible in Chromium: **confirm on an iPhone** | — | P2 | `viewport-fit=cover`, then `padding-bottom: max(…, env(safe-area-inset-bottom))` on every bottom bar and sheet footer, and `padding-inline: env(safe-area-inset-left/right)` on the header and footer in landscape |
| **M8** | Admin lists: Produits, Commandes, Stock, Frais de livraison, Utilisateurs | 320 to 1320 px depending on the table (Produits needs 978 px with normal names, 1044 with the long one; Commandes 792; Livraison 860; Utilisateurs 934) | both | Tables scroll sideways inside their card with no cue: no fade, no sticky first column. At 768 to 1279 « Statut » and « Actions » of Produits start off screen. On Commandes at 768 the status badge is cut in half. At 1024 the Produits filter selects read « Tous st », « Toutes », « Tous ge ». At 360 the 69-wilaya fee table shows two of its six columns | `m08-admin-products-1024x768-fr.png`, `m08-admin-orders-768x1024-fr.png`, `m08-admin-delivery-fees-360-fr.png` | P2 | Shared table: sticky first column, an end-edge fade while more is to the right, filters that wrap rather than shrink. Orders and delivery fees: a card or stacked-row layout under a container width (see step 3) |
| **M9** | Admin at 360 (phone) | 360 | both | Controls under the 40 px row minimum: checkbox labels 20 px tall (« Afficher le bandeau », 58 / 80 mm, « Doublons possibles »), note « × » 20 × 20, attribute chips 32, the switch 44 × 24, fee inputs 32, « Afficher les 13 wilayas » 32, dashboard periods 34, the « ? » shortcut button 36 | `m09-admin-attributes-chips-360-fr.png` | P2 | `pointer-coarse:min-h-10` on `Check`, chips, `Switch`'s hit area, row inputs and small buttons (one change in `ui.tsx`, plus the chip and × in the product editor) |
| **M10** | Listings (filter rows 32 px, group titles 36), footer links (40), help page list (32), desktop nav (« Homme » 32) | touch screens from 1024 px (iPad landscape, touch laptops) | both | DESIGN.md §4 asks 44 px "on phones and tablets", but these drop to their desktop size at `lg` (`lg:min-h-0`, `lg:min-h-9`) whatever the pointer | — | P2 | Key the smaller sizes to `pointer-fine` instead of `lg` |
| **M11** | Product page | 768–1023 (two columns), long names | both | `page-title` is `clamp(2.4rem, 6vw, 4rem)` in a 340 px column. The 88-character name runs 8 lines and pushes the sizes and « Ajouter au panier » under the fold on an upright tablet. Ordinary names (≤ 25 characters) are fine | `m11-product-long-name-820-fr.png` | P2 | Size the product H1 by its column (container query) or step it down for long names |
| **M12** | Marques | 640 px | AR (overflow), FR (cramped) | Two columns of logo + name at 640: « Al Haramain » runs 9 px off screen in Arabic, so the page scrolls sideways at 640–641. Names break one word per line in both languages | `m12-brands-640-ar.png` | P2 | `min-w-0` + `wrap-break-word` on the name, or one column until about 720 px |
| **M13** | Invoice / bon de commande (A4 print) | print | FR (documents are French only) | With 5-digit prices the unit price and line total columns touch: « 14 500 DA29 000 DA » | `m13-invoice-columns-a4.png` | P2 | `ps-4` on numeric cells and fixed widths for the two money columns. The 20-line order prints on 2 pages with the header repeated; nothing is cut |
| **M14** | Confirmation (PDF button) | Instagram / TikTok on Android (WebView) | both | `useOrderPdf` sets « Récapitulatif téléchargé » once `a.click()` returns. Android WebView usually ignores `blob:` downloads, so the message can claim a file that was never saved. Same root as UX audit F20; the button stays (D-080) | — | P2 | Real-phone test first (TASKS). If confirmed: in a WebView, word it as « Si rien ne s'ouvre, ouvrez la page dans votre navigateur » |
| **M15** | Checkout, tracking, admin settings and fees | phones | both | Keyboard hints: checkout and tracking fields have no `enterkeyhint` (« suivant » / « envoyer »). Settings phone / WhatsApp are `type=text` with no `inputmode=tel`; e-mail is `type=text`; fee and delay fields are `type=number` without `inputmode=numeric` (iOS shows the full keyboard). The address uses `street-address` on an `<input>` (`address-line1` fits a single line) | — | P3 | Add the attributes; no layout change |
| **M16** | 58 mm ticket | print | — | The order number wraps « AP-2026- / 123458 » beside the date | — (`print-t58` in the scratch run) | P3 | Number and date on two lines at 58 mm |
| **M17** | Home hero | 2560 px; 768 px at 2× | both | The largest file is 1916 px (2560 needs 2560). Upright tablets at 2× get the 1122 px portrait crop for 1536 px. Slightly soft; no shift | — | P3 | A 2560 wide crop and a 1600 portrait crop in `public/home/` |
| **M18** | Admin page intros, order note, call summary | ≥ 1280 | both | Lines of 101 to 178 characters (`LONG-LINE`): page descriptions, the order note, the « Domicile · commune, wilaya » line | — | P3 | `max-w-prose` on descriptions and notes |
| **M19** | Home hero | 640–900 upright | both | The tall crop puts the title over the bottle tops; the scrim keeps it readable (3.5:1 minimum, D-074). Taste, not a defect | — | P3 | Leave it, or nudge `object-position` at `sm` |

### Checked and fine

- **Overflow.** On the storefront, no sideways scroll on any of 40 pages and states from 320 to 2560 px in FR or AR, except M12 at 640. That covers:
  - the cart and checkout;
  - the confirmation with the PDF button, and tracking;
  - all six « Aide » pages, /decants and the listing search;
  - the menu, cart drawer, filter sheet and full-screen gallery.

  The sideways strips are intended swipe tracks: home tabs, product rails, gallery, help-page list.
- **Layout shift.** 0.000 on every load measured: 10 pages × FR / AR × 360 / 1366, with a scroll to the bottom.
- **Viewport units.** `svh` / `dvh` throughout; no `100vh`. Sheets and drawers are `h-dvh`.
- **Scroll chaining.** None. A touch scroll on the filter sheet, the cart drawer or the open menu leaves the page where it was, and scrolling the filter list past its end does not move the page.
- **Brand strip.** A vertical swipe scrolls the page (`touch-pan-y`); a horizontal swipe moves the strip.
- **Hover.** Nothing works on hover only. The gallery's arrows are hover-only from `lg`, but swipe and the thumbnails do the same job; rail tooltips also show on focus.
- **Rotation.** The values kept their state in each case:
  - **Checkout:** name, phone, wilaya, commune and address all kept across 390 ↔ 844, focus too.
  - **Size sheet:** an edited price kept from 820 × 1180 to 1180 × 820, and the 560 px sheet fits.
  - **POS:** cart lines and the customer name kept from 768 to 1024.
- **POS at counter sizes.** At 1366 × 768 and 1280 × 800, and at 1024 × 768 apart from M1, the scan field, total and « Encaisser » are on the first screen. Long carts scroll under the sticky total. At 768 / 820 upright the bottom bar holds the total and « Encaisser ».
- **Keyboard (upright phone).** On the storefront every field stays visible with the layout shrunk to 380 px. Fonts are 16 px, and phone fields have `type=tel` and `inputmode=tel` with `tel-national`. The search fields have `enterkeyhint=search`, and the name and address fields have autocomplete.
- **Images.**
  - `srcset` / `sizes` choose a file within 0.75–1.9× of the rendered width × DPR on every catalogue picture tested (home, listing, product, /decants, rayon, brands at 360@3 to 2560).
  - Every picture reserves its ratio.
  - The hero and the décants picture use the portrait crop on upright screens and the wide one otherwise, mirrored in Arabic (`-rtl` files served on `/ar`).
- **Print.** Invoice and delivery note: A4, 2 pages for 20 lines, header row repeated, nothing clipped. Tickets: 80 mm (227 pt) and 58 mm (164 pt) wide, page height cut to the ticket, one page.

## Patterns and systemic issues

1. **`min-w-0` missing on grid and flex items that hold `truncate` or long text.** This causes M1, M2 and M12. One rule in step 2: shared containers (`Field`, panels, cart lines, brand tiles) get `min-w-0`, and the overflow test includes a long-name product.
2. **The admin keys sizes to the viewport (`lg`), not to the pointer or its container.** This causes M3, M8, M9 and M10. The sidebar takes 236 px, so "lg" content is really 724 px wide at 1024. Container queries on the main column, and `pointer-coarse` for target and font sizes, fix the family.
3. **Fixed and sticky bars know nothing about the keyboard, short screens or safe areas** (M5, M6, M7). They need one shared rule: `scroll-padding`, safe-area padding, and a "short screen" variant.

## Only on a real phone (owner items, added to TASKS in step 2)

- **Instagram and TikTok in-app browsers (Android):**
  - the cart and favourites survive a reload (localStorage is per app: a cart started in Instagram is not in Chrome);
  - `tel:` and WhatsApp (`wa.me`, `target=_blank`) open the dialer and WhatsApp;
  - the Maps link on « Contact » opens Maps;
  - the FR / عربي switch keeps the cart;
  - the PDF button (M14).
- **iPhone (Safari):**
  - no zoom on checkout fields (16 px; should pass);
  - the buy bar and checkout clear the home indicator (M7);
  - the toolbar collapsing does not jump the buy bar or the sheets;
  - an error on « Confirmer la commande » scrolls the field below the sticky header;
  - the PDF opens or downloads.
- **Admin on the owner's phone:** zoom on admin fields (M3), orders and confirmation calls at 360 px (M8, M9).
- **The counter device once chosen:** POS at its real size (M1 if it is a 1024 × 768 tablet), the scanner with the on-screen keyboard closed, a thermal print at 58 or 80 mm.
- **Android "font size: largest"** in Chrome and in Instagram (M4).

## Step 3 candidates (not built; the brief's list, as they look after this audit)

- **A sticky « Commander » bar on product pages** already exists (the phone buy bar, DESIGN.md §5). What is missing is its safe-area padding and its short-screen behaviour (M5, M7). That becomes a fix, not a new feature.
- **A bottom sheet for filters and sort.** Filters already open in a full-screen sheet with no scroll chaining. Sort is a native select, which already opens the system picker on phones. Low value.
- **An admin orders card layout** for confirming orders from a phone: answers M8 and M9 on the screen the owner will use most on a phone. Strong candidate.
- **A POS layout for a counter tablet:** M1's fix, plus the rail by default and larger cart rows at 1024 × 768. Strong candidate once the device is known.
- **An automated overflow sweep in the test suite:** the probe from this audit as a Vitest + Playwright check over a page list at 320 / 768 / 1024 / 1440 in FR and AR, with the long-name fixture. It would have caught M2 and M12. Needs `playwright-core` as a dev dependency (**owner approval**).

---

## Step 2 and step 4: what changed, before → after (2026-12-11)

The owner approved step 2 and left M3, M4 and the sweep's dependency to our judgment. Details are in D-090 (DECISIONS.md) and DESIGN.md §4 and §9. Screenshots: `docs/design/mobile-responsive/after/`, with the same names as `before/`.

| # | Before | After | Screenshot (after/) |
|---|---|---|---|
| M1 | POS cart unreadable at 1024 × 768: name clipped 35 px, size one word per line | Cart lines follow the cart's width: name on its own row, stepper and line total under it. Total panel 320 px at `lg`. Every line readable, FR and AR | `m01-pos-1024x768-fr.png`, `-ar.png` |
| M2 | Product editor 482 px too wide at every width with a long name | No overflow 320–2560 (`Field` is a `minmax(0, 1fr)` grid, the hint can shrink) | `m02-product-editor-long-name-390-fr.png` |
| M3 | Admin fields 14 px (12 px alt text): iOS zooms | 16 px on every touch screen (365 admin fields, login, POS, storefront filters at `lg`). The 18 px scan field is unchanged; desktop sizes are unchanged | — |
| M4 | 130 % text: 12 px (FR) / 29 px (AR) sideways on every page; 200 %: 210–257 px | **130 %: 0 px on every page tested**, checkout with a 4-line cart included. 200 %: 0 px on home, listings, cart, help, /decants; a few px are left on the product and checkout pages (see « Left ») | `m04-text-130pc-home-360-fr.png`, `m04-text-200pc-home-360-fr.png`, `-ar.png` |
| M5 | Landscape 740 × 360: hero button under the fold (bottom at 384 px); cart drawer about one line | Hero fits under the header (button bottom at 330 px FR, 297 AR). Header scrolls away on short screens. The drawer footer is two columns, so one full line plus its stepper shows | `m05-landscape-home-740x360-fr.png`, `m05-landscape-cart-drawer-740x360-fr.png`, `m05-landscape-product-740x360-fr.png` |
| M6 | Save bar covered 8 fields with the keyboard open; storefront fields 4 px under the header in landscape | `scroll-padding` for the header and the bottom bars; save bar and POS total bar in flow on short screens. Keyboard probe: every storefront field visible at 360 × 380 and 740 × 170 (only the autofocused login and scan fields flag, a false positive: focus() on a focused field does not scroll) | — |
| M7 | No `viewport-fit=cover`; safe-area padding inert | `viewport-fit=cover`; every bottom bar, sheet footer and toast clears the home bar; page and full-width sheets clear the notch in landscape. Needs an iPhone to see | — |
| M8 | Tables scroll with no cue; filter selects cut to « Tous st » | Scroll shadow on the side with more; product filters wrap (« Tous les statuts » in full at 1024) | `m08-admin-products-1024x768-fr.png`, `m08-admin-orders-768x1024-fr.png`, `m08-admin-delivery-fees-360-fr.png` |
| M9 | Admin controls 20–36 px at 360 | Checkboxes, switch, chips, fee and hours inputs, period tabs, « ? », table links, note and barcode « × » are 40 px or more on touch. Left at 37–39 px: the rich-text « G »/« I » buttons (30 × 40) and the photo-order arrows (37 × 40) | `m09-admin-attributes-chips-360-fr.png` |
| M10 | Filter rows 32 px, footer links 40 px on touch ≥ 1024 | 44 px on touch at every width; smaller only with a mouse | — |
| M11 | 88-character name: 8 lines at 820 | Names over 40 characters step down (`data-long`): 4 lines | `m11-product-long-name-820-fr.png` |
| M12 | Brands page 9 px sideways at 640 (AR) | One column to 768 px; names wrap | `m12-brands-640-ar.png` |
| M13 | « 14 500 DA29 000 DA » | Fixed-width money columns with padding | `m13-invoice-columns-a4.png` |
| M14 | « Récapitulatif téléchargé. » even when nothing saved | « Récapitulatif prêt. Rien ne s’est ouvert ? Ouvrez la page dans votre navigateur. » | — |
| M15 | No `enterkeyhint`; tel / email as plain text | `enterkeyhint` next / search; `address-line1`; `inputmode` tel, email, url, numeric | — |
| M16 | « AP-2026- / 123458 » on 58 mm | Number and date on their own lines | `m16-ticket-58mm.png` |
| M17 | Hero at 2560 uses the 1916 px file | **Not changed:** no larger master exists. Owner item: a 2560 px photo | — |
| M18 | Admin intros 101–178 characters a line | 75–80 ch cap on page and panel descriptions | — |
| M19 | Hero crop at 640–900 | Not changed (taste) | — |

**Step 4 checks (final build, demo data plus the long-content fixtures):**
- **Overflow sweep** (`pnpm sweep:overflow`, 80 px steps plus the usual device widths, 320–2560, FR and AR, storefront, admin and POS, long-name product included): **1158 storefront page checks, no overflow** on the final build (the full run with admin and POS, 2120 checks, found nothing beyond the 200 % pages fixed since).
- **Text size:**
  - 130 %: no overflow on home, listing, product (long name), checkout with cart, tracking, confirmation, FR and AR.
  - 200 %: no sideways scroll on any page in the sweep's list (home, listings, search, cart, checkout, tracking, wishlist, help pages), FR and AR. Product pages: see « Left ».
- **Layout shift:** no shift over 0.005 on the 40 loads measured (10 pages × FR / AR × 360 / 1366, scrolled), same as before.
- **Touch at 360 and 1024:**
  - Storefront: one link under 44 px left, a 42 × 27 brand link in the phone menu.
  - Admin: the items listed under M9.
- **Console:** no error or page error on 18 pages (storefront FR / AR with a cart, POS, product editor, orders, delivery fees, settings) at 360 and 1280 px.
- **Print:** invoice 2 pages, A4, header repeated; 58 mm ticket 1 page, 164 pt wide.
- **JS budget** (gzip KB, D-080 method, FR / AR):

  | Page | Before | After |
  |---|---|---|
  | Home | 167.5 / 167.9 | 167.7 / 168.1 |
  | Listings | 169.4 / 169.8 | 169.5 / 169.9 |
  | Product | 169.1 / 169.5 | 169.3 / 169.7 |
  | Cart | 161.9 / 162.3 | 162.1 / 162.5 |
  | Checkout | 166.5 / 166.9 | 166.6 / 167.0 |
  | Confirmation | 164.9 / 165.3 | 165.0 / 165.5 |
  | Tracking | 166.2 / 166.6 | 166.3 / 166.7 |

  Most of the new rules live in CSS utilities (`pb-safe-*`, `safe-x`, `cart-foot`, `icon-btn`, `scroll-cue-x`, `narrow-1col`), not in JS class strings, to stay under 170.

**Left (P3, not fixed):**
- **200 % text** (root font doubled; Android's own maximum is lower):
  - the product page with the 88-character name: 64 px of sideways scroll (one long word in the title);
  - the ordinary product page: 6 px;
  - checkout with a filled cart: 3 px (the sweep checks it empty);
  - the product cards' clamped names overlap the next line on listings.
- **M17:** needs a larger photo from the owner.
- One 42 × 27 brand link in the phone menu.

## Step 3: proposals (not built; the owner picks)

1. **Admin orders as cards on phones.** Each order becomes a card: number, name, wilaya, total, status and « Appeler ». It replaces the 792 px table under about 640 px, with no column hidden (the brief asks for approval before content moves). It serves the screen the owner will use most on a phone.
2. **POS layout for the counter device.** Once the device is known:
   - the rail folded by default at `lg`–`xl`;
   - 56 px cart rows;
   - the result list under the scan field kept to the cart's width.
   One layout for the real screen instead of the generic 1024 one.
3. **Header that hides on scroll down on short screens.** Today the header simply scrolls away there. A 48 px bar that comes back on scroll up would keep the cart one swipe away in landscape. Small JS (a scroll listener); about 0.3 KB against the 0.1 KB left on the Arabic listing, so something else would have to go.
4. **The overflow sweep in CI.** It is on hand today (`pnpm sweep:overflow`). It could run in GitHub Actions on each push against a built site with the demo seed and the long-name fixture (needs a Postgres service in CI).
5. **A sticky « Commander » bar on the cart page,** like the product buy bar: total and the button at the bottom on phones. The cart's summary sits under the lines today, so with 4+ lines the button is two screens down.
