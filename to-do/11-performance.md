Prompt 11/13 — performance

Task: performance audit and fix pass across the storefront, admin, POS and server, measured the way customers use the site: a mid-range phone on a slow 4G connection. Every change must be proven with a before → after number.

Before starting
- Read AGENTS.md, then the latest entry of docs/PROGRESS.md, then docs/TASKS.md, then the docs this task touches (listed below). Don't scan the whole tree.
- The docs win. If anything in this prompt conflicts with AGENTS.md, docs/PROGRESS.md or docs/DECISIONS.md, follow the docs and tell me what you corrected.
- Database: the local PostgreSQL on localhost:5432 (D-081; Docker is gone, there is no `pnpm db:up`). Tests use amir_parfume_test. Check that PostgreSQL is running before `pnpm check`.
- Demo data: `SEED_DEMO=true SEED_DEMO_PASSWORD=... pnpm --filter server db:seed` (demo.* staff accounts, 40 demo orders).
- Earlier passes: the slop audits (D-076 to D-079, docs/design/slop-audit-2026-12/) and every docs/audits/*.md written by the passes run before this one. Reference their findings, don't redo them.
- Features that exist now and must be covered: décants and « Flacon ouvert » with stock in ml (D-082, D-084, D-085); /decants and its home section (D-086); the sizes table and size sheet in the product editor (D-083); the order summary PDF built in the browser with pdf-lib + fontkit + bidi-js, lazy-loaded (D-080); search inside each listing through SearchForm / SearchField, no search in the header (D-087); route error boundaries (app/page-boundary.tsx, pages/admin/page-boundary.tsx).
- The POS has no cash-received or change field (D-063). Motion uses motion/mini and CSS, not LazyMotion (D-047, D-074), even though AGENTS.md rule 7 still says "LazyMotion + m".

Docs for this task: docs/ARCHITECTURE.md, docs/DEPLOYMENT.md, docs/DESIGN.md (fonts, motion), D-019, D-047, D-074, D-080 (the PDF chunk, about 516 KB gzip, loaded with import() only), and every earlier audit (the server audit's N+1 findings in particular).

Budgets (tell me if one looks wrong; don't change it silently)
- Storefront initial JS < 170 KB gzip per route (1 KB = 1000 bytes)
- Mobile (Moto G Power class, 4G): LCP < 2.5 s, CLS < 0.1, INP < 200 ms, TTFB < 600 ms on SSR pages
- No admin code, and no PDF code (pdf-lib, fontkit, bidi-js, the PDF fonts), in any storefront page's initial JS

Step 1 — Measure (no edits yet)
Production build with demo data. Chromium from /opt/pw-browsers/chromium (--headless --no-sandbox). Take the median of 3 runs.
1. Bundles for home, listing, /decants, product, cart, checkout, confirmation, tracking and a CMS page, FR + AR:
   - initial JS and CSS gzip, and the biggest modules
   - the PDF chunk and its fonts load only when the customer asks for the PDF (or on the automatic download after checkout), never in initial JS
   - sanitize-html, qrcode-generator, axios (is it needed on the storefront?), xlsx/csv code, admin icons and the admin i18n stay out
   - the live search code (SearchField) only on pages that need it (D-087)
   - duplicate dependencies; unused i18n keys shipped
2. Loading (Lighthouse mobile on home, a listing, /decants, product, cart, checkout, FR + AR):
   - LCP and its element, CLS and what shifts, TBT/INP, TTFB
   - render-blocking CSS; fonts (preload, font-display, subset sizes, the Arabic font swap shift)
   - the hero and décants section images (srcset, sizes, fetchpriority, preload, never lazy on the LCP element)
   - lazy loading below the fold; Cloudinary f_auto/q_auto; image size vs the rendered size
3. Interaction (INP):
   - the menus, filters and sort, typing in the listing search, add to cart, the quantity stepper, the size sheet, the wilaya/commune selects, the brand strip drag, the photo arrows
   - long tasks over 50 ms; re-renders (React Profiler)
4. SSR and server:
   - TTFB per page type
   - loaders: sequential calls that could run in parallel, overfetching, settings/store/categories fetched again on every request
   - Cache-Control and ETag on the API and on static assets (hashed files immutable for a year)
   - compression (gzip/brotli); keep-alive; how lib/cache.ts is used
5. Database: Prisma query logging while you load the main pages and admin screens. N+1 queries, slow queries over 50 ms (with EXPLAIN ANALYZE), missing indexes, include vs select, unbounded lists. Include the décant availability queries (D-082).
6. Admin and POS:
   - lazy chunks and their sizes
   - lists with 1000+ rows (generate them with a dev-only script, never in the seeds)
   - POS: the delay from scan to a new line, over a burst of 10 scans
   - memory over 30 minutes (polling, the sound)
   - print view load time
7. Repeat visits: what comes from cache, and what is fetched again for no reason.

Write docs/audits/performance-2026-12.md: a metrics table per page (the median vs the budget), then findings: area · issue · evidence · expected gain · effort · risk.

STOP after step 1. Show me the numbers and findings, then wait for my go-ahead.

Step 2 — Fix (after I approve)
- Biggest measured gains first. One change at a time, re-measured each time. If a change doesn't move the number, revert it and say so.
- No new dependency unless it replaces a heavier one (say how many KB it saves).
- Same SSR HTML, JSON-LD and meta. Don't hide content behind client-side loading to raise a score.
- Indexes only as new migrations. Check the Arabic pages after any change to fonts, CSS or i18n.

Step 3 — Improvements (propose at most five)
Ideas worth checking:
- an automated bundle-size check in `pnpm check` that fails above 170 KB and fails if the PDF chunk enters initial JS
- HTTP caching for the public catalogue API, cleared on admin writes
- prefetching product pages
- preconnecting to Cloudinary
- a lighter replacement for axios on the storefront

Step 4 — Verify
- Before → after tables (median of 3) per page, FR + AR.
- No visual change at 360 and 1280 px.
- TASKS owner items: test on a real phone on a real 4G network; CDN and hosting settings in production.

Always
- Out of bounds: deferred features (promotions, online payment, carrier API, tracking pixels), customer accounts, reviews or ratings, invented stats, fake urgency.
- Project rules stay: money in integer DA recomputed on the server; requirePermission() + audit() on every admin route; Zod on all input; no PII in logs; FR + AR for every string; logical CSS properties; DESIGN.md tokens; storefront initial JS < 170 KB gzip; a schema change only as a new migration, never editing an applied one; no new runtime dependency without asking me.
- Finish: `pnpm check` green (with the local PostgreSQL running), a dated entry in docs/PROGRESS.md (before → after, what was not exercised), new decisions in docs/DECISIONS.md, owner items in docs/TASKS.md.
- Never commit or push. Leave everything in the working tree for my review.
