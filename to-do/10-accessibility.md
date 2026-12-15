Prompt 10/13 — accessibility

Task: accessibility audit and fix pass against WCAG 2.2 AA across the storefront, admin, POS, print views and the order PDF, in French and Arabic (RTL).

Before starting
- Read AGENTS.md, then the latest entry of docs/PROGRESS.md, then docs/TASKS.md, then the docs this task touches (listed below). Don't scan the whole tree.
- The docs win. If anything in this prompt conflicts with AGENTS.md, docs/PROGRESS.md or docs/DECISIONS.md, follow the docs and tell me what you corrected.
- Database: the local PostgreSQL on localhost:5432 (D-081; Docker is gone, there is no `pnpm db:up`). Tests use amir_parfume_test. Check that PostgreSQL is running before `pnpm check`.
- Demo data: `SEED_DEMO=true SEED_DEMO_PASSWORD=... pnpm --filter server db:seed` (demo.* staff accounts, 40 demo orders).
- Earlier passes: the slop audits (D-076 to D-079, docs/design/slop-audit-2026-12/) and every docs/audits/*.md written by the passes run before this one. Reference their findings, don't redo them.
- Features that exist now and must be covered: décants and « Flacon ouvert » with stock in ml (D-082, D-084, D-085); /decants and its home section (D-086); the sizes table and size sheet in the product editor (D-083); the order summary PDF built in the browser with pdf-lib + fontkit + bidi-js, lazy-loaded (D-080); search inside each listing through SearchForm / SearchField, no search in the header (D-087); route error boundaries (app/page-boundary.tsx, pages/admin/page-boundary.tsx).
- The POS has no cash-received or change field (D-063). Motion uses motion/mini and CSS, not LazyMotion (D-047, D-074), even though AGENTS.md rule 7 still says "LazyMotion + m".

Docs for this task: PRODUCT.md (Accessibility & Inclusion), docs/DESIGN.md (tokens, contrast table, focus, motion, §9), D-054, and the earlier audits (UX, mobile, animations, forms, i18n): reference their findings, don't repeat them.

Scope
- Storefront, FR + AR: every page, including /decants, the listing search (D-087), the sizes table and size sheet, the confirmation page with the PDF button, and tracking
- Shared pieces: the header menus, filters, brand strip, gallery and its arrows, selects, dialogs and sheets, toasts
- Admin, FR + AR: login, the sidebar and rail, dashboard, orders, products and the product form (with sizes and décants), the catalogue tables, stock (opened bottles), settings, users, my account, the « ? » shortcuts panel
- POS
- Print views and the PDF: readable, with a sensible reading order

Step 1 — Audit (no edits yet)
Install axe-core and @axe-core/playwright in a scratch folder outside the repo, not as project dependencies. Use the production build with demo data.
1. Run axe with the wcag2a, wcag2aa, wcag21aa and wcag22aa rules on every page, FR + AR, at 360 and 1280 px, in each open state: menus, filters, the size sheet, dialogs, and forms showing errors.
2. Keyboard:
   - everything reachable and usable; no traps; focus never hidden behind sticky bars (2.4.11)
   - a logical order that's also mirrored in RTL; a skip link
   - dialogs and sheets trap focus, close on Escape and return focus
   - header lists and selects follow the expected arrow-key patterns
   - the brand strip and gallery have a single-pointer alternative to dragging (2.5.7)
3. Semantics (accessibility tree):
   - landmarks; one H1 with a logical heading order
   - names on icon buttons (cart, favourite, menu, language, quantity, photo arrows, clearing the search)
   - alt text; links that make sense on their own
   - live regions: add to cart, the cart count, search and filter result counts, errors, toasts
   - aria-current, aria-expanded, aria-pressed, aria-selected
   - real table markup in the sizes table, admin tables and the fee table
4. Forms: visible labels; the red star explained in text; errors tied to fields; focus moves to the first error; autocomplete; inputmode; no time limits; pristine buttons (aria-disabled) explained.
5. Language and RTL: lang and dir on <html>; lang on mixed-language runs; <Num> read correctly; correct mirroring; focus order follows the visual order in RTL.
6. Visual:
   - contrast of text, icons, input borders, focus rings and disabled states on their real background, including the hero title (noted at 3.5:1 earlier)
   - reflow at 320 CSS px and 200 % text; text-spacing override (1.4.12)
   - no information shown by colour alone (stock, décant availability, order status, required fields)
   - targets ≥ 24 px (2.5.8), and the project's own 44 / 40 px
7. Motion and time: reduced motion respected everywhere; a pause control for anything moving longer than 5 s (2.2.2); admin polling and the sound don't steal focus; a warning before a session expires.
8. The PDF: does it have a title and selectable text? (No tagged PDF is expected: note it, don't fix it.) Print contrast.

Write docs/audits/accessibility-2026-12.md: page · WCAG criterion · issue · evidence (selector, screenshot or axe rule) · severity (blocker / serious / moderate / minor) · fix · FR/AR/both.

STOP after step 1. Show me the table, then wait for my go-ahead.

Step 2 — Fix (after I approve)
- Blockers and serious issues first.
- Use native HTML before ARIA.
- Contrast fixes go in DESIGN.md tokens. Ask me before changing a colour I chose (the cream palette, D-051).
- New labels and messages in FR + AR.
- Add cheap tests: roles and names in component tests, plus an axe check of the main pages if it needs no runtime dependency (ask before adding a dev dependency).

Step 3 — Improvements (propose at most five)
Ideas worth checking: axe in `pnpm check`; an accessibility statement page under « Aide »; a "pause animations" control; a checkout error summary; making the admin shortcuts easier to find.

Step 4 — Verify
- Re-run axe and the manual checks; report the issue count by severity, before → after.
- Update DESIGN.md if tokens, focus or motion rules changed.
- TASKS owner items: TalkBack on Android in FR and AR; NVDA on the admin PC; a phone with large text; a real keyboard on the POS.

Always
- Out of bounds: deferred features (promotions, online payment, carrier API, tracking pixels), customer accounts, reviews or ratings, invented stats, fake urgency.
- Project rules stay: money in integer DA recomputed on the server; requirePermission() + audit() on every admin route; Zod on all input; no PII in logs; FR + AR for every string; logical CSS properties; DESIGN.md tokens; storefront initial JS < 170 KB gzip; a schema change only as a new migration, never editing an applied one; no new runtime dependency without asking me.
- Finish: `pnpm check` green (with the local PostgreSQL running), a dated entry in docs/PROGRESS.md (before → after, what was not exercised), new decisions in docs/DECISIONS.md, owner items in docs/TASKS.md.
- Never commit or push. Leave everything in the working tree for my review.
