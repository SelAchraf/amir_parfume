Prompt 12/13 — tests

Task: test-suite audit and improvement pass. Judge the quality of the existing tests, cover the riskiest untested behaviour, and add end-to-end tests for the critical flows. Done when the shop's most important behaviour is protected by fast, reliable tests.

Before starting
- Read AGENTS.md, then the latest entry of docs/PROGRESS.md, then docs/TASKS.md, then the docs this task touches (listed below). Don't scan the whole tree.
- The docs win. If anything in this prompt conflicts with AGENTS.md, docs/PROGRESS.md or docs/DECISIONS.md, follow the docs and tell me what you corrected.
- Database: the local PostgreSQL on localhost:5432 (D-081; Docker is gone, there is no `pnpm db:up`). Tests use amir_parfume_test. Check that PostgreSQL is running before `pnpm check`.
- Demo data: `SEED_DEMO=true SEED_DEMO_PASSWORD=... pnpm --filter server db:seed` (demo.* staff accounts, 40 demo orders).
- Earlier passes: the slop audits (D-076 to D-079, docs/design/slop-audit-2026-12/) and every docs/audits/*.md written by the passes run before this one. Reference their findings, don't redo them.
- Features that exist now and must be covered: décants and « Flacon ouvert » with stock in ml (D-082, D-084, D-085); /decants and its home section (D-086); the sizes table and size sheet in the product editor (D-083); the order summary PDF built in the browser with pdf-lib + fontkit + bidi-js, lazy-loaded (D-080); search inside each listing through SearchForm / SearchField, no search in the header (D-087); route error boundaries (app/page-boundary.tsx, pages/admin/page-boundary.tsx).
- The POS has no cash-received or change field (D-063). Motion uses motion/mini and CSS, not LazyMotion (D-047, D-074), even though AGENTS.md rule 7 still says "LazyMotion + m".

Docs for this task: docs/ARCHITECTURE.md, docs/SECURITY.md, D-031, D-081, and every earlier audit (they list test gaps; docs/audits/server-2026-12.md especially).

Current setup (verify it)
- Server: Vitest with a real PostgreSQL (amir_parfume_test on localhost:5432), files run one at a time, global setup and fixtures in server/src/test/.
- Client: Vitest with jsdom; mostly lib/ and admin components, few pages.
- No end-to-end tests, no coverage report, no CI workflow.

Step 1 — Audit (no edits yet)
1. Inventory: every test file, what it covers, how long it takes. The total run time per package; the 10 slowest files.
2. Quality: flag tests that
   - assert nothing meaningful
   - mock away what they test, or mock Prisma instead of using the real database (D-031)
   - depend on order, time, the time zone, randomness or leftover data (run each suite 3 times, and with --sequence.shuffle; list the flaky ones)
   - duplicate each other, or test implementation details
   - have names that don't say what they check
3. A risk matrix: mark each behaviour tested / partly / not tested, with the file that covers it.
   - Money: subtotal, delivery fee per wilaya and mode, totals recomputed on the server, client prices ignored
   - Orders: creation (honeypot, fill time, rate limits, duplicates, blacklist, phone normalisation), allowed and refused status transitions, reservation, auto-release, cancel, return, tracking (number + phone, unitPriceDa)
   - Stock in bottles: orders, POS, import, adjustments, never negative, two orders for the last bottle
   - Décants and opened bottles in ml (D-082, D-084, D-085):
     - available = floor((openMl − reservedMl) / size)
     - reserve, confirm, ship, cancel and return in ml
     - opening a bottle (OUVERTURE_FLACON)
     - the CHECK constraints
     - two orders for the last ml
     - POS décant sales
   - POS: scan, sale, ticket, vendeur scoping (D-043, D-044)
   - Auth: login, lockout, rate limits, sessions, revocation, TOTP, the recovery CLI
   - Authorization: every admin route × every role
   - Catalogue: slugs, 301, 410, uploads, import, exports (formula neutralisation)
   - Storefront: loaders, meta/SEO, sitemap, i18n parity (including the PDF dictionaries), the cart, checkout validation, favourites, the listing search q (D-087)
   - The PDF: making a summary from a tracking response, in FR and AR, without a browser if possible
   - Admin UI: useDirty / pristine, catalog-table, server errors shown in forms, the sizes table and size sheet
4. Tooling gaps (coverage, E2E, CI): what each would take, and what it costs in run time and dependencies.

Write docs/audits/tests-2026-12.md: the inventory, the quality findings (file · test · problem · fix), the risk matrix, and a ranked list of tests to add (behaviour · level · why · effort).

STOP after step 1. Show me the audit, then wait for my go-ahead. Name the dev dependencies you'd add (e.g. @vitest/coverage-v8, @playwright/test, @testing-library/user-event); add none until I approve.

Step 2 — Fix and fill (after I approve)
- Fix or rewrite weak and flaky tests. Never delete a test that catches real behaviour. Never skip a test, quarantine it, or loosen an assertion to get green. If a test reveals a bug: stop, report it with a failing test, and fix it only if it's small and I approve.
- Test at the lowest level that proves the behaviour: unit; integration on the real test database with the existing fixtures; components through Testing Library by role and name, in FR and AR where it matters.
- E2E, if approved: Playwright against the production build and a separate E2E database reset on each run. Use the pre-installed Chromium (/opt/pw-browsers/chromium if the project pins its own version), with --trace off. Role and label selectors only, no fixed waits, every test independent. Only these flows:
  1. FR: listing → product → add a bottle and a décant to the cart → checkout → confirmation (the PDF button works) → tracking
  2. the same in AR (/ar), checking dir="rtl"
  3. admin: login → the new order appears → confirm it → stock and ml change
  4. POS as a vendeur: scan two products → sale → ticket
  5. a vendeur is refused an admin-only page
- Make tests deterministic: a fixed clock where time matters, the Africa/Algiers time zone, no third-party network (stub Cloudinary and the like).
- If E2E is slow, give it its own script (pnpm e2e) instead of putting it in `pnpm check`, and tell me.

Step 3 — Improvements (propose at most five)
Ideas worth checking:
- a GitHub Actions workflow (PostgreSQL service, `pnpm check`, the E2E suite); I'll review and commit it
- a coverage floor only on server/src/modules and client/src/lib
- test-data builders
- a bundle-size check and an axe check, if the performance and accessibility passes didn't add them
- a test-writing guide in docs/

Step 4 — Verify
- `pnpm check` green 3 times in a row, and E2E 3 times in a row if it was added.
- Report test counts and run times before → after, and update the risk matrix.
- Update AGENTS.md (the Commands table) and ARCHITECTURE.md if you added scripts or folders.
- TASKS owner items: review and commit the CI workflow; add any secrets it needs.

Always
- Out of bounds: deferred features (promotions, online payment, carrier API, tracking pixels), customer accounts, reviews or ratings, invented stats, fake urgency.
- Project rules stay: money in integer DA recomputed on the server; requirePermission() + audit() on every admin route; Zod on all input; no PII in logs; FR + AR for every string; logical CSS properties; DESIGN.md tokens; storefront initial JS < 170 KB gzip; a schema change only as a new migration, never editing an applied one; no new runtime dependency without asking me.
- Finish: `pnpm check` green (with the local PostgreSQL running), a dated entry in docs/PROGRESS.md (before → after, what was not exercised), new decisions in docs/DECISIONS.md, owner items in docs/TASKS.md.
- Never commit or push. Leave everything in the working tree for my review.
