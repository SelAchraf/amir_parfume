# Animation and motion audit — December 2026

Step 1 of the owner's motion brief (2026-12-13): audit only, no code changed. Storefront, admin and POS.

## Method

- **Build and data.** Production build (`pnpm build`) with the demo seed (22 demo products, 40 orders, five `demo.*` staff accounts), in the scratch database `amir_motion_check`. The API ran from `dist` on :4300, `react-router-serve` on :3300, and a local proxy on :8070.
- **Browser.** `playwright-core` 1.65.2 driving the system Google Chrome, headless.
  - Phone: 360 × 780 at 2×, touch, CPU throttled 4× through CDP.
  - Desktop: 1280 × 800, no throttling.
  - Counter tablet: admin and POS at 1024 × 800 with 4× throttling.
  - Each in FR and AR, with `prefers-reduced-motion` both on and off.
- **What was measured in each window:**
  - **Frames:** intervals between rAF callbacks (p95, worst, frames over 34 ms).
  - **Rendering work:** Layout, Paint and UpdateLayoutTree events from a `devtools.timeline` trace.
  - **Main thread:** long tasks.
  - **Running animations:** `document.getAnimations()`, with name, duration, easing and the properties animated.
  - **WAAPI calls:** every `Element.prototype.animate` call, logged by an init script.
  - **Load:** LCP and CLS on first load.
- **Scenarios:**
  - first load of the home page;
  - the marquee on screen, off screen, dragged and paused;
  - the families reveal and the décants settle;
  - the home tabs;
  - a client navigation, and one interrupted by back and forward;
  - a listing search;
  - add to cart, then a double tap;
  - the cart drawer closed mid-open;
  - the product buy bar;
  - the admin rail fold, the « ? » panel, opening an order and a catalogue sheet;
  - a POS keyboard add.
- **Not exercised:**
  - A real mid-range Android phone. 4× throttling on a desktop CPU stands in for it, and it does not reproduce a weak GPU.
  - Safari / WebKit, which is not installed.
  - A tab that is really hidden: headless pages are always visible. The marquee stops there by design, because rAF does not run in hidden tabs (see A3).
  - The counter device itself.
  - INP from real taps.
- **Corrections to the brief:**
  - `docs/design/slop-audit-2026-12/` no longer exists. It was removed once all its findings were fixed; it is in git at 05ecd26. The slop-audit motion findings that still apply are in PROGRESS and in `.impeccable/config.json`: the marquee got its pause button, and the `marquee` detector finding is accepted there.
  - The storefront tabs have no sliding indicator: the underline changes colour in place, so there is nothing to mirror.
  - The new-order badge, the « ? » panel, the size sheet (D-083) and every admin sheet open with no motion at all.
  - AGENTS.md says "LazyMotion + m" in its Stack line. (Rule 7, which the brief named, never mentioned it.) D-047 and D-074 win; the Stack line was changed with the owner's approval on 2026-12-13.

## Measurements (before)

| Scenario (360 px, 4× CPU) | p95 frame | worst | frames > 34 ms | Layout / Paint in window | Notes |
|---|---|---|---|---|---|
| Home first load | — | — | — | — | LCP = hero `IMG` at 336–404 ms; CLS 0; one long task (62–93 ms, hydration) |
| Marquee drifting, 2 s on screen | 16.7 | 16.8 | 0 | 0 / 0 | one style recalc per frame, no layout or paint: compositor only |
| Marquee off screen, 1.5 s | 16.7 | 16.8 | 0 | 0 / 0 | 0 style recalcs, offset unchanged: the loop stops |
| Families reveal (7 tiles) | 16.8 | 16.8 | 0 | 8 / 26 | tiles go to opacity 0 after hydration, then rise 640 ms + 60 ms stagger (≈1 s in all) |
| Home tab switch | 16.8 | 33.3 | 0 | 4–5 / 27–29 | `pageEnter` on the panel + 4 border-colour transitions per tab |
| Client navigation (pageEnter) | 33.3–33.4 | 50–67 | 2–3 | 27–28 / 53–55 | one long task (51 ms) while `<main>` animates: the first frames of the 320 ms are lost to rendering |
| Add to cart → drawer | 16.8 | 33–50 | 0–1 | 6 / 20–22 | **tap → drawer 1010–1033 ms** (600 ms flight + throttled JS) |
| Buy bar slide | 16.8 | 33.4 | 0 | 1 / 8–9 | `translate` 320 ms on Tailwind's default ease, over `backdrop-filter: blur(8px)` |
| Listing search | 16.7 | 16.8 | 0 | 8 / 7–9 | results dim to 50 % at once: no delay, default ease |
| Admin rail fold (1280, 1×) | 16.7 | 33.4 | 0 | **14 / 33** | `grid-template-columns` over 200 ms: layout on every frame |
| Admin rail fold (1024, 4×) | 16.8 | 33.4 | 0 | **13 / 30** | same |
| POS keyboard add (1024, 4×) | 16.8 | 16.8 | 0 | 2 / 24 | no motion; the status line changes text |

With reduced motion, every scenario above showed no running animation except near-zero CSS transitions, which the global override sets to 0.01 ms. In detail:

- The marquee stood still (offset change 0) and dragging still moved it (−80 px FR; AR wraps to the same position).
- The pause button is hidden, as designed.
- Fly-to-cart was skipped, and the drawer opened 265–289 ms after the tap: Playwright's own overhead, with no animation in between.

Desktop (1280, FR and AR) had no frame over 34 ms in any scenario. LCP 236–252 ms, CLS 0.

## Inventory

Purpose: **F** feedback · **O** orientation · **C** continuity · **D** delight · **—** none. Durations in ms. "Default ease" means Tailwind's `cubic-bezier(0.4, 0, 0.2, 1)` at 150 ms, which is outside the tokens.

| # | Animation | Where | Trigger | Duration · easing | Properties | Purpose | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Hero picture settle (`hero-in`) | `pages/home.tsx` | first paint (CSS) | **1600** · expo | transform, opacity (from 0.4) | D (signature A) | **fix**: 640 token |
| 2 | Hero title + button rise (`rise`) | `pages/home.tsx` | first paint (CSS) | **900** · expo, stagger delays **lost** (computed 0 s) | transform, opacity (from 0) | O | **fix**: 640, restore one 120 ms step |
| 3 | `pageEnter` on `<main>` | `app/locale-boundary.tsx`, `motion.ts` | client navigation (not first load ✓) | 320 · expo | transform, opacity 0.35 → 1 | C | **fix**: CSS, not WAAPI (A2, A10) |
| 4 | `pageEnter` on the home tab panel | `pages/home.tsx` | tab click | 320 · expo | transform, opacity | C | keep (moves with #3) |
| 5 | `revealOnScroll`: families index | `pages/home.tsx`, `motion.ts` | first scroll into view | 640 + 6 × 60 stagger · expo | transform, opacity (from 0) | D | **remove** (A4) |
| 6 | Décants picture `settle-in` | `decants-section.tsx`, `app.css` | scroll timeline (CSS) | scroll-linked · expo | transform (scale 1.04 → 1) | D | keep |
| 7 | Brand marquee drift / drag / throw | `brand-marquee.tsx` | always, on screen; pointer | 50 px/s, 350 ms settle | transform | D + O (the houses) | **fix**: `will-change` only while moving (A7) |
| 8 | Marquee logo hover dim | `brand-marquee.tsx` | hover | default ease | opacity | F | fix (token) |
| 9 | Marquee pause / play button | `brand-marquee.tsx` | — | — | — | WCAG 2.2.2 | keep |
| 10 | Fly-to-cart (`flyTo`) | `motion.ts`, `features/cart/fly.ts` | add to cart (product, buy bar) | 600 · `EASE_TRAVEL` | transform, opacity | F + C | **fix**: no double add, drawer sooner (A1, A5) |
| 11 | Cart icon `pulse` | `motion.ts` | after the flight | 320 · expo | transform (scale 1.18) | F | keep |
| 12 | « Ajouté » label on the button | `add-to-cart.tsx` | add | 1800 hold, no motion | — | F | keep |
| 13 | Cart drawer slide in (`drawer-in` / `-rtl`) | `cart-drawer.tsx` | open | 320 · expo | transform | C | **fix**: matching exit and backdrop fade (A8) |
| 14 | Filter sheet (listing), photo zoom (gallery) | `listing.tsx`, `gallery.tsx` | open / close | none | — | — | **fix**: same sheet motion as #13 (A8) |
| 15 | Product buy bar | `pages/product.tsx` | main button leaves the screen | 320 · **default ease** | translate, over a blur | O | **fix**: expo token, blur only at rest (A9) |
| 16 | Gallery swipe and photo arrows | `gallery.tsx` | swipe, arrow, thumbnail | browser smooth scroll (`auto` under reduced ✓) | scroll | O | keep |
| 17 | Photo arrows appearing on hover | `gallery.tsx` | hover (mouse) | 160 · default ease | opacity | O | fix (token easing) |
| 18 | Thumbnail ring | `gallery.tsx` | hover / current | default ease | **box-shadow** | F | fix: no transition (state) |
| 19 | Product card picture lift + zoom, second photo cross-fade | `product-card.tsx` | hover (mouse) | **640** · expo | translate, scale, opacity | F | **fix**: 320 (A6) |
| 20 | Category tile zoom | `empty-state.tsx`, `pages/home.tsx` | hover | **640** · expo | scale | F | fix: 320 |
| 21 | Family tile accent wipe + arrow nudge | `pages/home.tsx` | hover | 320 · expo | scale (::before), translate | F | keep |
| 22 | Header menus (`rise` 16 px) + chevron turn | `nav-menus.tsx` | open | 160 · expo / 160 · default ease | transform, opacity / rotate | O | fix (chevron easing) |
| 23 | Colour / border hovers (links, tabs, rows, buttons, chips) | ~30 places | hover, selected | 150 default **or** 160 expo **or** 150 expo | colour, border, background | F | **fix**: one theme default (A3) |
| 24 | `btn-primary` / `btn-ghost` / admin `Button` press | `app.css`, `admin/ui.tsx` | `:active` | 160 / 150 · expo | transform 1 px | F | keep (admin 150 → 160) |
| 25 | Listing results dim while loading (search, filters) | `pages/listing.tsx` | fetch | 150 default, **no delay** | opacity → 0.5 | F | **fix**: delay like the admin (A11) |
| 26 | Admin page dim while loading | `pages/admin/layout.tsx` | route change | 150 default, 200 delay | opacity → 0.6 | F | keep (the model for #25) |
| 27 | Admin rail fold | `pages/admin/layout.tsx` | toggle, Ctrl/⌘ + B | **200** · expo | **grid-template-columns** | C | **remove**: instant (A12) |
| 28 | Admin sheets, confirm dialog, « ? » panel, size sheet (D-083) | `admin/ui.tsx`, `shortcuts.tsx` | open / close | none | — | — | keep (staff speed) |
| 29 | Admin toasts | `admin/ui.tsx` | save, copy, error | none; 3.5 s / 7 s | — | F | keep (add only if the owner wants it, see proposals) |
| 30 | New-order banner + badge | `admin/layout.tsx` | poll | none (+ optional sound) | — | F | keep |
| 31 | Export menu chevron, switch knob, tabs, dropzone | `admin/*` | open, toggle, drag-over | 150 · expo | rotate, translate, colour | F | keep (150 → 160) |
| 32 | Dashboard row arrow nudge | `pages/admin/dashboard.tsx` | hover | default ease | translate | F | fix (token) |
| 33 | POS: scanned / added item | `pages/admin/pos.tsx` | Enter, scan | none; status text only | — | — | **add** (proposal 3) |
| 34 | Spinner (admin `Button`, dropzone) | `admin/ui.tsx` | busy | Tailwind `spin` 1 s, infinite | rotate | F | keep (stops under reduced ✓) |
| 35 | Tracking map skeleton | `pages/track.tsx` | lookup | Tailwind `pulse` 2 s, infinite, `motion-safe` | opacity | F | keep |
| 36 | Cart / wishlist / checkout skeletons | `ui/skeleton.tsx` | reading local storage | none (static boxes) | — | F | keep |
| 37 | Order placed (confirmation page) | `pages/confirmation.tsx` | arrival | none | — | — | **add** (proposal 2) |
| 38 | Product editor scroll to top after save | `product-edit.tsx` | save with errors | smooth, `auto` under reduced ✓ | scroll | O | keep |

## Findings

Severity: **High**: wrong result or blocks people. **Medium**: slows people down, breaks the system, or costs budget. **Low**: inconsistency only.

| # | Issue | Evidence | Severity | Fix |
|---|---|---|---|---|
| A1 | A double tap during the fly-to-cart adds the item twice. | Product page, 360 FR and AR, and 1280: two taps 90 ms apart took the cart from 1 to **3**. With reduced motion the same two taps gave 2, because the drawer opens at once and covers the button. The 600 ms flight is a window for the second tap. | High | Ignore a second add of the same variant while its flight runs: a flag in `useAddToCart`, with the button `aria-disabled` for that time. Nothing else depends on the animation. |
| A2 | Every storefront route loads the WAAPI presets and `motion/mini` for page-enter alone. | The shared chunk `motion-*.js` (6.1 KB gzip, together with the cart provider) is imported by `locale-boundary` and 15 route chunks. The motion part is about 4 KB gzip by a rough split of the chunk, against the "about 2 KB" in D-047 (to be measured exactly in step 2). The Arabic listing has 0.1 KB of budget left. | Medium | Page enter becomes a CSS class (`page-in` keyframes, 320 ms expo, no fill), replayed by re-keying. `motion.ts` is then imported only where `flyTo` / `pulse` run (product, home hero). That also removes the inline-style cleanup that caused the D-074 white boxes. |
| A3 | Easing and duration vary across about 30 hover and state transitions. | Running transitions show 150 ms `cubic-bezier(0.4, 0, 0.2, 1)` (Tailwind's defaults) on tabs, rows, links, chips, the logo dim and the buy bar. Next to them sit 160 ms and 150 ms expo, and admin uses `duration-150`. | Low | Set `--default-transition-duration: 160ms` and `--default-transition-timing-function: var(--ease-expo)` in `@theme`: one change covers every bare `transition*`. `duration-150` becomes `duration-160`. DESIGN.md §6 should then allow colour, border and background on state changes, which it does not say today. |
| A4 | The families reveal is a staggered fade-up of seven tiles: decorative, and it hides content until it plays. | After hydration, `revealOnScroll` sets the tiles to opacity 0 when they are below the fold. They then rise over 640 ms in 60 ms steps (≈1 s in all), with 8 layouts and 26 paints in the window. This is the "staggered cards" pattern that the slop rules and the taste skill both reject. The hero, the marquee and the décants settle already give the page its movement. | Medium | Remove the reveal, `revealOnScroll` and `data-reveal`. The tiles' hover wipe (#21) stays. |
| A5 | The drawer, the real confirmation, comes about 1 s after the tap on a throttled phone. | Tap → open drawer took 1010–1033 ms at 4× and 973–979 ms on desktop: the 600 ms flight is awaited, and only then does the drawer open. | Medium | Start the drawer as the ghost lands, at about 70 % of the flight, and shorten the flight to 480 ms (a new `DURATION.travel` token). The cart icon still pulses. Reduced motion is unchanged (opens at once). |
| A6 | Hover answers on cards and tiles use the reveal duration. | The product card lift, the second-photo cross-fade and the category tile zoom run 640 ms: a mouse that passes over a card leaves it moving for more than half a second. | Low | 320 ms (UI token). |
| A7 | `will-change: transform` stays on the marquee track at all times. | `will-change` sweep on the home page: the only hit is the track, and it stays while paused, hovered, off screen or under reduced motion. | Low | Set it only while the loop or a drag runs; clear it when the strip comes to rest. |
| A8 | The same pattern, a modal panel, moves differently in each place. | The cart drawer slides in over 320 ms but closes at once, with no backdrop fade. The full-screen filter sheet and the photo zoom have no motion at all. Admin sheets have none either, which is correct for staff. | Low | One storefront sheet motion in CSS: `@starting-style` + `allow-discrete` on `[open]`, 320 ms in and 160 ms out, and a backdrop fade. It is instant where unsupported and under reduced motion. It applies to the cart drawer, the filter sheet (from the bottom) and the photo zoom (fade only). No JS. |
| A9 | The buy bar slides on Tailwind's default ease with a live blur under it. | `transition: translate 0.32s cubic-bezier(0.4, 0, 0.2, 1)` with `backdrop-filter: blur(8px)`: about 9 paints per slide at 4×. No dropped frame was measured, but a weak GPU pays for the blur on every frame of the move. | Low | Expo token. Keep the blur, but measure on a real phone; drop it if that shows jank (the ground is already 95 % opaque). |
| A10 | Page enter overlaps the new page's first render. | At 360 / 4×: 2–3 frames over 34 ms (worst 50–67 ms) and a 51 ms long task inside the 320 ms window, so most of the visible movement is its tail. It never runs on the first load (no WAAPI call before the first navigation), and an interrupted navigation leaves `<main>` with no inline style and no running animation. | Low | Covered by A2. As a CSS animation it runs off the main thread once started. Keep 320 ms and the 0.35 start opacity, so content is never invisible. |
| A11 | Listing results dim at once on every search or filter change. | `transition-opacity` 150 ms with no delay: a fast answer still blinks the grid. The admin delays the same dim by 200 ms. | Low | Delay 200 ms, as in the admin, as a shared `busy` utility. |
| A12 | The admin rail fold animates layout. | `grid-template-columns` over 200 ms gave 13–14 layouts and about 30 paints per fold at both 1× and 4×. This is not transform or opacity, and it is over the 160 ms limit for staff. | Medium | Make it instant: remove the transition. Staff use Ctrl/⌘ + B, and nothing else in the admin glides. |
| A13 | The hero's rise is off-token, and its stagger is lost. | `rise` 900 ms and `hero-in` 1600 ms. Computed `animation-delay` is **0 s** on both the title and the button: the `animate-[…]` shorthand overrides `[animation-delay:…]`, so DESIGN.md's "title and button rise in turn" never happens. The button starts at opacity 0. LCP stays the picture at 336–404 ms (it starts at 0.4). | Medium | `hero-in` and `rise` at 640 ms (reveal token), with one 120 ms step for the button, through an `animation-delay` the shorthand cannot override (a utility with the delay inside it). |
| A14 | Missing feedback: a POS add shows only a change in the status text. | POS walk, FR and AR: the line appears in the cart with no change near it. The confirmation is the status line « Ajouté : … » above the cart. At the counter, eyes are on the scanner and the cart. | Medium | Proposal 3. |
| A15 | Missing feedback: placing an order has no moment. | `pages/confirmation.tsx` renders the title and text statically. It is the page that tells a COD shopper that it worked. | Low | Proposal 2. |
| A16 | No test holds the reduced-motion rule for the presets. | No test file touches `motion.ts`. The rule (WAAPI ignores the CSS override, D-047) is enforced only by hand. | Low | Proposal 4. |
| A17 | The thumbnail ring transitions `box-shadow`. | `transition-shadow` on the gallery thumbnails: paint on a small box, but outside the transform and opacity rule. | Low | No transition (a state change). |

**Checks that passed (no finding):**

- **Reduced motion.** Every WAAPI preset returns early. Gallery and editor scrolling fall back to `auto`. `motion-safe:` guards the hero and the skeleton. The global override catches every CSS transition and animation. With reduced motion the marquee stands still but can still be dragged, and its pause button is hidden, which is correct because nothing moves. Fly-to-cart opens the drawer at once. Nothing on the storefront flashes; the only infinite loops are the spinner and the skeleton pulse, which run only while loading and stop under reduced motion.
- **WCAG 2.2.2.** The marquee, the only thing that moves for more than 5 s, has a visible pause / play button. It also stops on hover, on keyboard focus and when off screen.
- **Off screen and hidden tabs.** The marquee's rAF loop stops off screen: 0 style recalcs and an unchanged offset over 1.5 s. It also stops in a hidden tab, because the browser does not run rAF there.
- **RTL.**
  - The marquee drifts +102 px in AR against −102 px in FR.
  - The drawer uses `drawer-in-rtl`.
  - The fly-to-cart uses physical viewport coordinates, so its arc follows the header's mirrored cart.
  - Arrows with `flip-rtl` compute to `matrix(-1, …)` in AR.
  - The gallery swipe mirrors through native RTL scroll, and the photo arrows through `flip-rtl` plus logical insets.
  - Chevrons that turn 180° are symmetric.
  - The admin rail toggle's double chevron is mirrored (D-053).
  - Spinners are not mirrored.
- **Interruptions.**
  - Closing the drawer 100 ms into its opening left no open dialog, no running animation and no ghost image, and focus went back to the cart button.
  - Navigating back and forward during page enter left `<main>` with an empty `style` and nothing running.
  - Admin sheets closed with Escape gave focus back to « Modifier ».
- **Layout shift and hydration.** CLS 0 on every first load. The hero entrance is CSS and runs before JS, so it doesn't flash. The families reveal hides tiles only after hydration and only below the fold, so it doesn't flash either; it is removed in A4 anyway.

## Cost (before)

- **JS.**
  - The motion presets and `motion/mini` sit in the shared chunk `motion-*.js`: 14.7 KB raw, 6.1 KB gzip with the cart provider, about 4 KB of it motion.
  - The chunk is imported by `locale-boundary` and so by every storefront route: cart, checkout, CMS pages, confirmation, home, listing, product, search, track and wishlist.
  - Only the home page (reveal, tab panel), the product page and the hero (fly-to-cart) use more than page enter.
  - The admin imports none of it; its motion is CSS only.
- **CSS.** Six keyframes in `root-*.css` (`drawer-in`, `drawer-in-rtl`, `hero-in`, `rise`, `settle`, plus Tailwind's `spin` and `pulse`): well under 0.5 KB.
- **Per-route gzip totals** were last measured in D-090: home 168.1 AR, listings 169.5 / 169.9, product 169.3 / 169.7. They will be measured again in step 4.

## Proposed additions (step 3, at most five)

Each comes with its reduced-motion behaviour. None is built yet.

1. **Fly-to-cart that cannot double add and opens the drawer sooner** (A1, A5). The flight is 480 ms. The drawer starts at 70 % of it, and the button ignores a second tap until then. Purpose: feedback, without the wait. *Reduced:* the drawer opens at once, as today.
2. **An "order placed" moment** (A15). On `/commande/confirmation` only, the check mark draws (`stroke-dashoffset` is not transform or opacity, so a scale 0.9 → 1 plus opacity instead), then the title rises once, in 320 ms. CSS only, first paint, no JS. Purpose: tell a cash-on-delivery shopper that it worked, before they read. *Reduced:* static check and title.
3. **POS: a scanned-item highlight** (A14). The added or updated cart line gets an accent-tint overlay that fades out over 160 ms (an opacity animation on a `::after`). If the line is already in the cart, its quantity number gives one 160 ms scale tick. Purpose: the counter sees which line changed without reading the status line. *Reduced:* the tint holds for 600 ms with no fade, so the cue stays visible.
4. **A test that every preset does nothing under reduced motion** (A16). It goes in `motion.test.ts`: stub `matchMedia` to reduce, call `pageEnter` (or its CSS successor), `pulse`, `flyTo` and `revealOnScroll` (if kept), and assert that `Element.prototype.animate` is never called, no ghost is appended and `flyTo` resolves at once. Purpose: holds the D-047 rule in `pnpm check`. *Reduced:* it is the test.
5. **View Transitions from listing to product.** **Not recommended now.** A cross-document or React Router `viewTransition` morph of the card picture into the gallery would need `view-transition-name` on every card picture (one per page), plus Safari 18+ for the same-document API and Chrome only for cross-document. The listings have 0.1 KB of JS budget left. It would also replace the page-enter fade on that one path, adding a second way to arrive on a page. If the owner wants it later: CSS `@view-transition { navigation: auto }` only, no JS, and instant where unsupported or under reduced motion.

The marquee pause control the brief lists already exists (#9), so it is not proposed again.

## Order for step 2 (after approval)

1. **Remove:**
   - the families reveal and `revealOnScroll` (A4);
   - the rail transition (A12);
   - the thumbnail `box-shadow` transition (A17).
2. **Fix:**
   - the double add and the drawer timing (A1, A5);
   - page enter in CSS, with `motion.ts` off the routes that don't fly (A2, A10);
   - the hero tokens and stagger (A13);
   - one theme default for transitions (A3);
   - the 640 ms hovers at 320 ms (A6);
   - the marquee `will-change` (A7);
   - one sheet motion (A8);
   - the buy bar easing (A9);
   - the listing dim delay (A11).
3. **Add:** the proposals you pick.
4. **Docs:**
   - DESIGN.md §6: the allowed list, colour on state changes, `DURATION.travel`;
   - D-091 in DECISIONS;
   - an owner item to fix the AGENTS.md Stack line (done 2026-12-13).

## Step 2 and step 3: what was done (2026-12-13)

The owner approved every verdict and proposals 1–4. Decision D-091. Removals first, then fixes, then additions; the full list of allowed animations is now in DESIGN.md §6.

| Finding | Done |
|---|---|
| A1, A5 | One flight at a time (module flag in `features/cart/fly.ts`). The flight is 480 ms (`DURATION.travel`); the drawer opens at 70 % of it through `flyTo`'s `onArrive`, which runs once even if the animation is cancelled. |
| A2, A10 | `page-in` CSS keyframes, replayed by `replay()` (`components/motion/replay.ts`, no library), on `<main>` and on the home tab panel. `motion.ts` is imported only by the cart flight. |
| A3 | `@theme`: `--default-transition-duration: 160ms`, `--default-transition-timing-function: var(--ease-expo)`, plus `--duration-state` / `-ui` / `-reveal`. Admin `duration-150` → `duration-160`. |
| A4 | Families reveal removed, with `revealOnScroll` and `data-reveal`. |
| A6 | Product card and category tile hovers 640 → 320 ms. |
| A7 | The marquee sets `will-change` only while it moves, and drops it off screen. |
| A8 | `sheet` utility: `@starting-style` plus `allow-discrete`, 320 ms in and 160 ms out, backdrop fade. Used by the cart drawer, the filter sheet (`sheet-rise`) and the photo zoom (`sheet-fade`). The `drawer-in` keyframes are removed. |
| A9 | The buy bar takes the expo token through the theme default. The blur is kept, pending a real phone (owner item). |
| A11 | `busy` utility (`aria-busy`, 60 % after 200 ms), on the listing results and the admin page. |
| A12 | Rail transition removed: it folds at once. |
| A13 | `hero-settle` / `hero-rise` at 640 ms; the button follows the title by 120 ms through `--rise-delay`. |
| A14 | Proposal 3: `pos-hit` tint on the added line, and `pos-tick` on a raised quantity. |
| A15 | Proposal 2: the done mark beside « Merci, commande reçue », `check-in`, 320 ms. |
| A16 | Proposal 4: `components/motion/motion.test.tsx` (7 tests). |
| A17 | Thumbnail `box-shadow` transition removed. |

Proposal 5 (View Transitions) is not built.

## Step 4: verification (after)

Same method, same build flags, same throttling.

| Scenario | Before | After |
|---|---|---|
| Home, 360 / 4×: LCP · CLS | 336–404 ms (picture) · 0 | 332–412 ms (picture) · 0 |
| Home: `will-change` at rest | marquee track, always | none |
| Marquee drifting / off screen | 0 layout, 0 paint / stopped | same; layer dropped off screen and when paused |
| Families scroll-in, 360 FR / AR | 8 layouts, 26 paints, 7 tiles hidden then raised | 1 layout, 8–11 paints, nothing hidden |
| Families scroll-in, 1280 | worst frame 33.2 ms, 9 layouts | worst 16.8 ms, 3 layouts |
| Client navigation (page enter), 360 FR / AR | 2–3 frames over 34 ms | 1 frame over 34 ms; CSS `page-in` on `<main>` for about 320 ms, class and inline style gone afterwards |
| Product: tap → drawer, 360 FR / AR | 1010 / 1033 ms | 534 / 515 ms |
| Product: tap → drawer, 1280 | 979 ms | 494 ms |
| Product: two taps 90 ms apart | +2 bottles | +1 bottle |
| Product: add to cart window, 360 FR / AR | worst 33–50 ms | worst 33–50 ms, 0 long tasks |
| Cart drawer close | instant | 160 ms out (transform, opacity, backdrop); focus back on « Ajouter au panier » |
| Filter sheet (AR, 360) | instant | 320 ms in, 160 ms out |
| Listing search dim | at once, 150 ms default ease | after 200 ms, `aria-busy="true"` |
| Admin rail fold (1280 1× / 1024 4×) | 14 / 13 layouts, 33 / 30 paints | 3 / 3 layouts, 2 / 2 paints, no transition |
| POS keyboard add (1024 4×, FR / AR) | status text only | `pos-hit` 400 ms on the line; on a second add also `tick` 160 ms on the quantity; no frame over 17 ms |
| Order placed (360 FR / AR, 1280) | static | done mark `check-in` 320 ms, aligned on the title's first line, mirrored in Arabic |
| Hero | `rise` 900 ms (delays 0), `hero-in` 1600 ms | `rise` 640 ms (delays 0 / 120 ms), `hero-in` 640 ms |

**Reduced motion (after), FR and AR:**
- No running animation on the home page, during navigation or in the drawer.
- The marquee stands still and can still be dragged; its layer is off.
- Tap → drawer at once (247 ms, which is Playwright's own overhead); two taps add one bottle, because the drawer covers the button.
- The sheets open and close at once.
- The POS tint holds 600 ms, with `steps(1)` and no fade; the quantity doesn't tick.
- The confirmation mark is static at full opacity.

**Interruptions (after):**
- Closing the drawer during its entry reverses it cleanly, with no ghost left and focus restored.
- Back and forward during page enter leave no class, style or animation on `<main>`.
- The flight's `onArrive` runs once even if the animation is cancelled (unit test).

**JS gzip per storefront route** (level 6, KB = 1000; entry plus the route chain's modules and imports; baseline = HEAD built from the same tree):

| Route | FR before → after | AR before → after |
|---|---|---|
| Home | 167.7 → 163.7 | 168.1 → 164.1 |
| Listings (all, brand, category, décants, gender, search) | 169.5 → 165.6 | 169.9 → 166.0 |
| Product | 169.3 → 169.2 | 169.7 → 169.6 |
| Checkout | 166.6 → 162.7 | 167.0 → 163.1 |
| Cart | 162.0 → 158.1 | 162.5 → 158.5 |
| Confirmation | 165.0 → 161.2 | 165.4 → 161.6 |
| Track | 166.3 → 162.4 | 166.7 → 162.8 |
| Brands | 160.9 → 157.0 | 161.3 → 157.4 |
| CMS pages | 165.0 → 161.1 | 165.4 → 161.5 |
| Wishlist | 163.1 → 159.2 | 163.5 → 159.6 |
| Not found | 162.0 → 158.1 | 162.4 → 158.5 |

The product page keeps `motion/mini`, about 3.8 KB, because it flies the picture. Every other route lost the motion chunk.

**Impeccable.** The detector on `/`, `/ar`, `/parfums` and a product page in FR and AR finds only `cream-palette` (the approved `creme` ground, D-051), as before. `--changed` on the 22 changed files: no finding.

**`pnpm check`:** green. Client 32 files / 193 tests, server 24 files / 397 tests, `pnpm audit --prod` clean.

**Not exercised (owner items):**
- a real Android phone (GPU cost of the buy bar's blur, the drawer and the marquee);
- Safari / iOS: `@starting-style` entry from Safari 17.5, while the exit fade needs `overlay`, which is Chromium only today, so Safari closes at once;
- the counter device;
- a really hidden tab;
- INP from real taps.
