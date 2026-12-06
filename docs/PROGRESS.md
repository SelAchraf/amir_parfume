# Progress log

## 2026-12-02 — Phase 0: Questionnaire
- Ran the questionnaire (§12) and saved the answers in `PROJECT.md` and `DECISIONS.md` (D-001 to D-017).
- Read the store's Instagram: name « امير للعطور », TikTok @amir_parfume, bio mentions oud, dupes and bakhoor. The Google Maps listing could not be read automatically.
- Bakhoor confirmed as a sold category (D-004 updated).
- Store info received: Mohammadia 16131, 0540567653, opening hours from Google Maps. WhatsApp +213540567653, confirmed by the owner. No open items left; Phase 0 is closed.
- `pnpm check`: not applicable yet (no code).

## 2026-12-02 — Phase 1: Plan
- Wrote PRODUCT.md, AGENTS.md, CLAUDE.md, README.md, IMAGE_PLAN.md; docs ARCHITECTURE (system diagram, request lifecycle, modules, ERD, auth, images, caching), DESIGN, SECURITY, SEO, DEPLOYMENT and TEST_DEPLOYMENT skeletons; D-018…D-022.
- Logo redrawn from scratch: crown-stopper flacon line art + Bodoni wordmark + Amiri tagline. Text converted to outlines with Inkscape. Exports: lockup and horizontal (dark/light), icon, favicon SVG + 32/180/192/512 PNG, OG 1200×630. Generator: `docs/design/logo/build.sh`.
- Mockups: `docs/design/mockups/a-champagne-vitrine.html` and `b-safran-etagere.html` (shared `base.css` / `mockup.js`, FR + AR, `#ar` opens Arabic). Demo data is labelled; flacons are placeholders.
- **Impeccable audit (mockups):**
  - Design hook: 2 low-contrast findings in A (placeholder and concentration tags at `#6E6E74`) → fixed by switching to `--fumee` (7.0:1). `--fumee-fonce` is now non-text only. B: no findings.
  - Visual review at 1440 px and 360 px, LTR and RTL. Fixed: section h2s rendering at the browser default size; Bodoni hairlines vanishing at mid sizes (optical size tuned); stray floor line cutting the hero flacon; B quick-buy sizes not rendering (script name clash); cart icon pushed off-screen at 360 px (wishlist hidden below 420 px); prices and sizes scrambled in RTL (numbers isolated as LTR runs).
  - Contrast verified: ivoire 17.6:1, fumée 7.0:1, champagne 8.7:1, safran 6.7:1, noir on safran 6.7:1.
  - Left as is: the brand marquee and the "Promotions" tab are kept even though promotions are deferred (D-008). The tab shows variants that have a compare-at price, which exists at launch.
- `pnpm check`: not applicable yet (no code until Phase 2).
- **Impeccable detector pass 2 (26 findings):**
  - Fixed: 10 px labels raised to 11 px ("Visuel provisoire", "EAU DE PARFUM", mockup label); wide tracking on those labels reduced to 0.02em; tight 1.0 line height on them raised to 1.3; the italic word in the A hero is now roman (accent colour kept).
  - Ignored per file, recorded in `.impeccable/config.json` with reasons: `marquee` (the brief §8 asks for a brand marquee; it pauses on hover and stops under reduced motion) and `cramped-padding` (false positive: the inset is on the child `.wrap` / `li` / `a`, 10–128 px, not on the bordered section; checked in screenshots).
  - Remaining: 0 unsuppressed findings.

## 2026-12-02 — Phase 1 approved; Phase 2: Scaffold & data
- Owner decisions: accent **champagne** + homepage **A « Vitrine »** (D-002), logo approved (D-001), **SSR** confirmed (D-019).
- **Monorepo:** pnpm 12 workspaces (`client`, `server`). Node 24.23 is provided by pnpm `devEngines` because the system Node 20 is too old (D-024). Prettier, EditorConfig, Renovate, `docker-compose.yml` dev DB on :5433 (D-025).
- **Server:** Express 5 + Zod 4 env validation, helmet (CSP `default-src 'none'`, HSTS, nosniff, Permissions-Policy), CORS allow-list, 100 kb body limit, generic JSON errors with request id, pino with PII redaction, `/api/v1/health`, hourly expired-session sweep. Libraries: money (integer DA), Algerian mobile normalizer, slugify, argon2id hashing.
- **Prisma 7.10:** full schema (catalog, variants + multi-barcodes, notes pyramid, generic attributes, wilayas/communes, orders + call attempts + status history, stock movements, users/sessions/audit, pages, settings, slug redirects). Migration `20261202094604_init` applied.
- **Seeds** (idempotent; a second run gives identical counts): 7 settings keys with real store info, 69 wilayas (loi 26-06 / décret 26-206) with placeholder fees by zone (D-023), 1,541 communes (MIT dataset, cross-checked with a second source; see `seeds/NOTICE.md`), 7 categories (incl. Bakhoor), 13 brands, 5 attributes, 36 notes, 6 CMS pages (FR/AR, marked for review), super-admin from env, 22 demo products / 27 variants covering every gender and concentration (bakhoor in grams, brume, huile, coffret, décants), valid EAN-13 demo barcodes. Policy in D-026.
- `user:recover` CLI tested. `pnpm docs:catalog` generated `docs/catalog/{categories,brands,attributes}.md`.
- **Client:** React Router 8 framework mode with SSR (`appDirectory: src`), FR at `/` and AR at `/ar`, with `<html lang dir>` set on the server (verified with curl: `fr-DZ ltr` / `ar-DZ rtl`), hreflang + canonical + OG via `lib/seo.ts`, per-request i18next instances, Tailwind 4 tokens from DESIGN.md, fonts subset to WOFF2 (≈1.4 MB TTF → ≈340 KB, `unicode-range` split), logo set / favicons / OG in `public/`, labelled placeholder images `public/perfumes/b1–b5.png`. Holding page + 404 (returns HTTP 404).
- **Checks:** `pnpm check` green: ESLint, `tsc` (both packages), **49 tests** (server 36, client 13), `pnpm audit --prod` with no known vulnerabilities. The server production build boots and answers `/api/v1/health` with `{"status":"ok","db":"up"}` and the hardening headers.
- **Performance:** storefront JS 134 KB gzip total (budget 170 KB); CSS 3.4 KB gzip.
- **Impeccable / visual check (holding page):** screenshots at 360 px FR + AR and 1440 px; RTL mirrors correctly; phone number isolated as an LTR run. This is a temporary page, so the full audit is due with the Phase 4 storefront.
- **Open:** the owner should review the placeholder delivery fees (D-023). Amiri subsets are still about 113 KB each and are only loaded on Arabic pages; trim them further in Phase 8.

## 2026-12-02 — Phase 2 approved
- The owner approved the delivery fees by zone (D-023), the CMS page drafts and the demo product list.
- Seeds updated: the "brouillon à relire" banners were removed from `pages.json` and `needsReview` is now false; `delivery.ratesNeedReview` is false. The dev DB was updated to match, since the seed never overwrites existing pages or settings (D-026). Server tests still pass (36).

## 2026-12-02 — Phase 3: Auth, roles, admin, catalog CRUD
- **Server:** auth module (login with lockout and rate limit, logout, logout-all, `/me` with permission list, password change), session middleware (HMAC-hashed tokens, sliding idle + absolute expiry), CSRF double submit + Origin allow-list, `requirePermission` guards carrying a marker so tests can find unguarded routes, audit helper with before → after diffs. Users module with rank rules (admin cannot touch super-admin, nobody edits their own role, last active super-admin protected). Catalog module: categories, brands, attributes/values, notes, products (variant diffing that keeps ids and deactivates sold variants instead of deleting them, catalogue-wide barcode uniqueness with a readable 409, auto SKU, SINGLE-attribute rule, slug redirects, price changes called out in the audit log), bulk actions, soft delete, image upload/reorder/alt/delete. Prisma errors mapped to 409/404. Decisions D-027 to D-031.
- **Tests:** server **88** (integration against a real Postgres `amir_test`): login cookies (httpOnly, SameSite=Strict), only the token hash stored, generic errors, lockout, disabled account, session rotation, foreign-origin refusal, CSRF required, idle expiry, password change signs other devices out, **every admin route guarded**, role matrix (18 cases), user rank rules, catalog flows (bakhoor in grams, compare-at validation, duplicate barcodes in a payload and across products, SINGLE attributes, update semantics, stock not editable through the product form, search by barcode, bulk, soft delete, image upload plus fake image rejected by magic bytes). The image test caught a real bug, now fixed: the dev upload fallback was passing the file buffer into the DB insert. Client **13**.
- **Admin UI:** login, shell, dashboard, products list, product editor, categories, brands, attributes, notes, users, account. Walked through end to end in headless Chrome (login with wrong then right password, list, open product, change price, save, taxonomy sheets, users, dashboard, 390 px width): no console errors apart from expected 401s and the Vite dev optimiser's first-run 504.
- **Impeccable audit (admin):**
  - Source scan: 1 finding, a `side-tab` (2 px accent border on the active nav item), replaced by a graphite fill and bold text. Re-scan: 0.
  - Live scan of `/admin/connexion`: 1 `straggler` in the help text, fixed with `text-pretty`. Re-scan: clean. Authenticated pages can't be scanned by the detector (it has no session), so they were reviewed visually instead.
  - Visual review fixes: raw audit action codes translated; dates in 24 h (`fr-FR`, Africa/Algiers); status badges no longer wrap; the login logo box removed (the horizontal logo SVG is now transparent); the sidebar collapses behind "Menu" below `lg`.
- **Performance:** the storefront home loads 11 chunks with **no admin code**, 138 KB JS gzip in total (budget 170 KB).
- `pnpm check`: green (lint, typecheck, 101 tests, `pnpm audit --prod` with no known vulnerabilities).

## 2026-12-02 — Login by username (owner request)
- Admin login changed from email to **identifiant + mot de passe**. Accounts now carry a full name, an optional phone (validated Algerian mobile, stored E.164) and an optional email (D-032). Migration `20261202120000_user_username_login` hand-written, applied, with no drift (`prisma migrate diff`). The existing owner account became `owner`.
- Seed, env (`SUPERADMIN_USERNAME`), recovery CLI (`--username`), login form, staff list (identifiant + contact columns, "Modifier" sheet), and new **Mes informations** self-service on "Mon compte" (`GET/PATCH /auth/profile`; username and role excluded).
- Tests: server **94** (new: case-insensitive username login, an email is refused as a login, create with contact details + phone normalization, taken username/email → 409, invalid username/landline → 400, renaming signs out, self-service profile cannot change role or username and needs CSRF). Client 13.
- Browser walkthrough (headless Chrome): login as "Owner"; create vendeur "Karim.B" with phone and email; landline refused with a readable message; log in as `karim.b`; vendeur edits own name and phone and the sidebar updates. No page errors. The test vendeur was deleted afterwards.

## 2026-12-02 — Phase 4: Storefront
- **API** (`modules/store`): public settings, nav, home, listing (in-memory index, disjunctive facets, folded FR/AR search, sorting by "from" price), product detail (301 moved / 404 / 410 gone), categories, brands, CMS pages, delivery rates + communes, quote, order, tracking. Rate limits: browse 300/min, orders 5/h/IP, tracking 10/15 min. Cache cleared on any successful admin write. Migration `20261202130000_order_counter` (no drift). D-033 to D-037.
- **Tests:** server **108** (+14 storefront: listing/facets/search/sort, detail statuses, public-settings scope, cache invalidation; quote from DB prices; order placement; bot, validation, blacklist and delivery-availability refusals; **last-unit race → exactly one 201 and one 409**; duplicate flag + per-phone cap; foreign-origin refusal; tracking needs number + phone and never echoes the phone). Client **16** (+3 fetch client).
- **Storefront UI** (FR + AR/RTL): shell (announcement, sticky header with language switch / search / favourites / cart, footer with hours, cart drawer), home « Vitrine » (pointer spotlight + scroll drift), listings with URL-synced filters and a mobile sheet, product page, cart, one-page COD checkout, confirmation, tracking, favourites, brands, CMS (server-side sanitize-html; map on Contact; FAQPage JSON-LD), 404/410.
- **Browser walkthrough** (headless Chrome, 1440 px FR + 360 px AR/FR): home → filter → product → size → add to cart → drawer → checkout (wilaya, commune, home delivery) → order placed → confirmation → tracking; Arabic home, filter sheet, product, sticky bar. **0 console errors.** The test orders were removed from the dev DB afterwards (reservations released).
  - Bugs found and fixed: filter checkboxes reverting until data loaded (now optimistic); **cart drawer closing itself right after "Ajouter au panier"** (unstable callback re-triggering the close-on-navigation effect); hero headline placed in an implicit grid column (cut off); placeholder images with a baked-in stage (now transparent cut-outs, no text); grey filler cell in the category mosaic; Latin names with digits reversed in RTL ("9 PM", now `dir="auto"`); squeezed pyramid on phones; 10 ml décant shown as the default size (now the full bottle, D-035).
- **Impeccable audit (live pages):**
  - Fixed: kicker above heading (« Inspiré de » cards, brand eyebrow above the product h1, now on the meta line); heading rhythm in category tiles; skipped heading level on listings (sr-only h2); orphan words (global `text-wrap: pretty`); FAQ measure 93 → under 80 characters.
  - Re-scan: `/parfums`, `/parfum/…`, `/commande`, `/suivi`, `/page/faq` and `/ar/parfum/…` are clean.
  - Left standing on `/` and `/ar`: `marquee` (requested in brief §8; stops under reduced motion) and `oversized-h1` (the approved « Vitrine » hero, D-002).
- **SSR / SEO checks (curl):** 20 routes with expected statuses (unknown gender/category/product → 404). `<html lang="ar-DZ" dir="rtl">` on Arabic pages. Titles use the full bottle. Canonical, hreflang and JSON-LD are present. Renamed product → **301** in FR and AR.
- **Performance:** shop pages 153–157 KB JS gzip (budget 170) after replacing axios with `fetch` in the storefront (−20.7 KB). No admin code and no sanitize-html in shop bundles.
- `pnpm check`: green (lint, typecheck, 124 tests, `pnpm audit --prod` with no known vulnerabilities).

## 2026-12-02 — Phase 5: Orders admin, stock, delivery fees, settings, CMS
- **API** (all under `/api/v1/admin`, each route guarded, writes audited):
  - `orders`: list + status counts, `pulse`, call `queue`, detail, `status`, `calls`, details/fee edit, line edit, `export.csv`.
  - `blacklist`.
  - `stock`: list, movements, adjust, threshold, CSV `import`.
  - `delivery`: list, per-wilaya edit, bulk.
  - `settings/:key`.
  - `pages`: CRUD with server-side sanitize-html.
  - Every stock change goes through `lib/stock.ts` (guarded UPDATE + movement, D-038). The hourly job also cancels stale unconfirmed orders (D-039). The `DeliveryProvider` interface has a manual implementation (D-007). No migration: the Phase 2 schema already had every table.
- **Decisions:** D-038 to D-042.
- **Tests:** server **187** (+79):
  - Orders: confirmation by phone → prepare → ship (reservation becomes a sale) → deliver → return (restock); cancel needs a reason and releases stock; impossible moves are 409; a vendeur is refused past Confirmée; a callback that is due goes first in the queue; a wrong number cancels; auto-cancel after N days; edited lines keep their price, reservations follow and over-stock is refused; wilaya/mode change recomputes the fee; the audit log holds no phone; CSV export is admin-only, neutralises formulas and is audited; blacklist blocks checkout.
  - Stock: list, low filter and search; reception, breakage and count; never below reserved; movement history.
  - CSV import: preview → commit with new brands, barcodes and stock movements; existing products skipped; errors per line; binary file refused.
  - Delivery, settings and pages: bulk ±; cache cleared for the shop; per-key validation that keeps `numberPrefix`; CMS sanitize, 301 on rename, protected system pages.
  - Permission matrix: +60 role cases.
  - Client: **16**.
- **Admin UI:** À confirmer (phone-first cards: tap-to-call, WhatsApp, one tap per outcome, callback slots), Commandes (list + detail + print), Stock (+ adjust / history sheets, import page), Frais de livraison, Informations, Pages (rich-text editor FR + AR/RTL), Numéros bloqués. The dashboard shows the count of orders to confirm. New-order banner, chime, badge and `(n)` in the tab title.
- **Browser walkthrough** (headless Chrome, with throwaway `qa-admin` and `qa-vendeur` accounts):
  - Vendeur at 360 px: queue → callback tomorrow 10:00 → confirm.
  - Admin at 1440 px: list → detail → add a line → prepare → ship with tracking → invoice and delivery note → customer sheet → stock reception (+ history) → import dry run with an error line → delivery inline and bulk selection → settings → page editor → blacklist → a new order placed while the admin was open raised the banner and set the tab title to « (2) ».
  - Only console errors: Vite's first-load dependency re-optimisation and the login page's expected 401 session probe.
  - Afterwards the dev DB was restored (orders, movements, reservations and stock reverted; QA accounts and scripts deleted).
  - Bugs found and fixed:
    - Bodoni's hairline hyphen vanished in order numbers (now Manrope tabular).
    - The phone number wrapped inside the call button at 360 px.
    - The Expédition panel kept stale empty fields after shipping (panels now reset when the data changes).
    - Call buttons were still offered on shipped orders.
    - `w-*` classes lost to the kit's `w-full` (fee and threshold inputs stretched; also fixed the role select on Utilisateurs).
    - Raw `+213…` numbers in the order list.
    - The item table was cramped at 360 px.
    - A legal-ids label was duplicated (sr-only legend + paragraph).
- **Impeccable audit:** the hook ran on every new file with no findings. A full detector run on the rendered, authenticated pages (10 admin screens + print):
  - Fixed: placeholder contrast 3.3:1 → 6.3:1 (kit-wide).
  - Left standing:
    - `cramped-padding` on Panel and table wrappers: false positives, because the children carry their own padding (same kit as Phase 3).
    - `marquee`: storefront CSS in the shared stylesheet (accepted in Phase 4).
    - `em-dash` advisory: empty-cell markers in data tables.
    - 3.9:1 on the disabled « Vente boutique · Phase 6 » sidebar item.
- **Not done / notes:**
  - Users needed no new work (Phase 3).
  - Native date/time inputs and the file picker follow the browser's language.
  - Print uses A4 only; thermal receipts come with the POS (Phase 6).
- `pnpm check`: green (lint, typecheck, 203 tests, `pnpm audit --prod`: no known vulnerabilities).

## 2026-12-02 — Phase 6: POS « Vente boutique »
- **API** `modules/pos`:
  - Routes: `lookup` (barcode → SKU), `search`, `sales` (POST sale, GET day list), `sales/:id/receipt`. All need `pos:use`.
  - `lib/stock.sellDirect` takes units from stock but only from unreserved units, and writes a `VENTE_BOUTIQUE` movement.
  - Sales use the shared order counter (`AP-YYYY-NNNNNN`).
  - Anonymous sales (empty phone) are handled in the order page, CSV export and phone formatting.
  - Web duplicate detection now ignores counter sales.
  - D-043.
- **Tests:** server **210** (+23):
  - lookup by barcode/SKU/404, and a draft can be sold; accent-insensitive search;
  - sale at catalogue prices (a sent price is ignored), stock and movements, change;
  - short cash, unknown item and reserved units are refused, and leave nothing behind;
  - **two tills racing for the last unit → one 201, one 409**;
  - optional phone is validated; an admin return restocks and a vendeur is refused;
  - a vendeur sees only their own sales and receipts; the receipt width follows the setting; web orders have no ticket;
  - +15 role-matrix cases; anonymous phone formatting.
- **POS UI:** `/admin/caisse` (scan field, cart, cash panel, done screen with change to give back, « Ventes du jour » sheet); receipt component (58/80 mm, A4 option, in-page print); reprint page `/admin/caisse/ticket/:id`. The order page adapts for counter sales (reprint ticket, no delivery note or delivery line, cash received and change, « Sans téléphone »). The sidebar's « Vente boutique » link is live.
- **Browser walkthrough** (headless Chrome, throwaway `qa-admin` / `qa-vendeur`; the dev DB was restored afterwards):
  - Vendeur at 360 px: the scanner typed with focus on the page title still landed in the scan field; the same barcode twice gave qty 2; an unknown code showed a message; a typed name gave a result list; round-cash button → F9 → change to give back; print emulation showed only the ticket; day list.
  - Admin at 1440 px: SKU scan; the stock cap stopped at the last Creed Aventus; short cash blocked the button with "Il manque …"; optional phone → Ctrl+Entrée; whole-shop day list; ticket reprint page; counter-sale order page.
  - No page errors. The only console messages were the expected 404s for codes that don't exist.
  - Bugs found and fixed:
    - The reprint page's « Format A4 » label and « Fermer » button were invisible (light shop text colour outside the admin wrapper).
    - The counter-sale order page showed a « Livraison 0 DA » line and « À encaisser » for money already taken.
    - The day total overflowed its box at 360 px.
- **Impeccable:** the hook ran on every new file with no findings. A detector run on the rendered till and ticket found only the known false positives (padded-children wrappers, storefront marquee CSS).
- `pnpm check`: green (lint, typecheck, 226 tests, `pnpm audit --prod`: no known vulnerabilities).

## 2026-12-02 — Phase 7: Dashboard, activity log, SEO completion
- **API:**
  - `modules/dashboard`: `GET /admin/dashboard/stats` (`dashboard:read` or `dashboard:read_own`). Definitions are in D-044: takings are counted on delivered articles without delivery fees; the web funnel follows orders received in the period; the pipeline includes the fee; periods are Algiers days. A vendeur gets only their own counter sales, and the site, wilaya, pipeline and seller blocks come back `null`.
  - `/admin/audit` gained `action` (exact code, `family.` or `prefix*`), `from` and `to`, and now returns the username too.
  - Public `GET /store/sitemap` (cached, cleared on admin writes).
  - `lib/days.ts` (Algiers calendar days) is now shared with the POS day list.
  - No migration.
- **Web:** `/sitemap.xml` and `/robots.txt` resource routes (D-045), with the XML built in `lib/sitemap.ts`.
- **Admin UI:**
  - Dashboard: "right now" strip (to confirm, confirmed but not delivered, low stock, drafts); period picker in the URL; takings with a comparison to the previous period; stacked site / boutique chart with a hover tooltip and a « Voir les chiffres » table; best sellers; web orders by status with links into the filtered orders list; wilayas; sellers; low stock.
  - Activity log page, plus a link to it from Utilisateurs. Action labels now live in `labels.ts`, shared with Utilisateurs.
  - The vendeur dashboard shows only their own sales.
- **Chart colours:** site `#3a3a3f`, boutique `#b08d4a`. The dataviz validator passes on separation (ΔE 30.8 worst case under colour-blindness simulation) and 3:1 contrast on white. Its chroma and lightness-band checks fail on purpose, because the design system is monochrome plus one champagne accent (DESIGN.md §2). A table view covers both.
- **Tests:**
  - Server **222** (+12): takings by source without fees and with returns excluded, previous period, Algiers day bucketing (23:30 UTC goes to the next day), monthly buckets, best sellers, funnel rates, wilayas, pipeline, sellers; a vendeur's scope cannot be widened; bad periods → 400; audit filters by family, prefix, person, day and entity; sitemap contents and lastmod propagation; +6 role-matrix cases.
  - Client **23** (+7): presets (year boundary, February), range labels, sitemap XML (alternates, escaping), robots (both languages, staging).
- **Checks on the running app:**
  - `sitemap.xml` is well-formed: 106 URLs (53 pages × 2 languages), every one answering **200**.
  - A first unpaced pass hit the API's 300/min browse limit. That exposed a launch issue that predates this phase: SSR calls all come from the web server's address, so every shopper shares that one limit. It is logged for Phase 9 in TASKS rather than changed here.
- **Browser walkthrough** (headless Chrome; throwaway `qa-admin` / `qa-vendeur` with 80 tagged demo orders over 32 days):
  - Admin at 1440 px: 30 days, tooltip, 12 months (monthly bars), today, custom dates; activity log with detail open, filtered by area.
  - Admin at 360 px.
  - Vendeur at 1440 and 360 px: no wilaya, site or seller blocks, and no activity-log link.
  - No page errors. The only console messages were the login page's expected 401 session probe.
  - Afterwards all QA orders, audit rows, sessions and accounts were deleted (checked: 0 left).
  - Fixed during the walkthrough:
    - The page was 318 px too wide at 360 px: the wilaya table stretched the implicit grid column. The grids now use `minmax(0,1fr)` tracks.
    - Product names were squeezed in Meilleures ventes on phones (fixed column widths).
    - Chart date labels collided on phones.
    - A two-item list (wilayas 16, 9) displayed as « 16 → 9 ».
    - Raw diff keys and amounts in the log.
    - Deleted accounts showed as « Système ».
    - A pointless « Ouvrir » link on logins.
    - The vendeur's third card repeated the sales count.
- **Impeccable:** the hook ran on every new and changed UI file with no findings. Authenticated pages can't be scanned by the live detector (no session), so they were reviewed in screenshots at 1440 and 360 px. Checked: no eyebrows, no hero-metric scaffold beyond the dense KPI strip the admin already uses, tabular numbers, text in ink tokens only, legend plus table so colour is never the only cue.
- **Not done / notes:**
  - Native date inputs follow the browser's language (« mm/dd/yyyy » in an English browser), as in Phase 5.
  - Search Console needs the production domain (Phase 9).
  - Fixed a doc mismatch: the web app reads `VITE_PUBLIC_SITE_URL` at build time, not `PUBLIC_SITE_URL` (TEST_DEPLOYMENT.md).
- `pnpm check`: green (lint, typecheck, 245 tests, `pnpm audit --prod`: no known vulnerabilities).

## 2026-12-02 — Phase 8: Motion, performance, security pass
- **Dictionaries (D-046):** two locale boundary routes (`app/locale-fr.tsx`, `app/locale-ar.tsx`), each importing one JSON; `meta` functions read `handle.dict` through `translator(matches)`. Verified in the network panel: each page fetches only its own language. New test: identical FR/AR keys, no empty value.
- **Motion (D-047):** `components/motion/motion.ts` on `motion/mini` (`motion@14.14.0`, pinned). Page enter on client navigation (opacity 0.35 → 1, 8 px rise, 320 ms). Fly-to-cart (`features/cart/fly.ts`): product picture → header cart icon, 600 ms `EASE_TRAVEL` arc, icon pulse, then the drawer opens; it starts from the button when the picture is mostly off screen. Checked with frame captures at 390 px; under reduced motion no ghost and the drawer opens at once. **Lenis not adopted.**
- **Security headers (D-048):** `entry.server.tsx` (revealed from React Router) adds CSP with a per-request nonce (`<Scripts>`/`<ScrollRestoration>` get it through `useNonce()`), nosniff, Referrer-Policy, Permissions-Policy, COOP, X-Frame-Options, and HSTS + `upgrade-insecure-requests` on https. Production only. Browser pass on the production build (storefront FR + AR, client navigation, cart, checkout, 10 admin pages): **0 CSP violations, 0 page errors**.
- **2FA (D-049):** `server/src/lib/totp.ts` (RFC 6238 over node:crypto; RFC 4226 + 6238 vectors pass), key sealed with AES-256-GCM; migration `20261202180445_user_totp` (`totpEnabledAt`, `totpLastStep`). Routes `POST /auth/totp/{setup,enable,disable}` (session + login limiter) and `POST /admin/users/:id/reset-2fa` (`users:write`, role matrix + ADMIN-vs-SUPER_ADMIN cases). Login returns `TOTP_REQUIRED` / `TOTP_INVALID`; wrong codes count toward the lockout; replay refused with a conditional update. Client: code step on the login page, « Validation en deux étapes » panel in « Mon compte » (QR drawn as one SVG path by `qrcode-generator`, admin chunk only, plus the typed key), « 2 étapes » badge and « Retirer la 2FA » in Utilisateurs, three new journal labels. End-to-end in a browser (vendeur enrols at 360 px, wrong code refused, signs in with a code, admin removes it, journal shows both): passed, no console errors.
- **Fonts:** `subset-fonts.sh` keeps Amiri to Arabic + the shaping features it needs: 112 → 79 KB per weight. Screenshots of 4 Arabic pages before/after: 0 px difference.
- **Security checklist:** every open item in SECURITY.md §2 checked against the code and ticked; first review-log row written. DEPLOYMENT: nginx must not add its own CSP/HSTS/X-Frame-Options; rotating `SESSION_SECRET` also disables 2FA.
- **Bundle:** storefront initial JS 151.6–158.6 KB gzip per page (8 pages, FR + AR, production build); no admin chunk on storefront pages.
- **Impeccable:** the design hook ran on every new or changed UI file (`login.tsx`, `two-factor.tsx`, `account.tsx`, `users.tsx`, the motion and cart files): no findings. Visual check of the 2FA screens at 360 px: fixed a duplicated « Mot de passe actuel » label (now « Confirmez avec votre mot de passe »). The fly-to-cart and page enter stay transform/opacity only and respect reduced motion.
- `pnpm check`: green (client 30 tests, server 234 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities).
- QA users and test orders removed from the dev database; local production build deleted.


## 2026-12-02 — Phase 9: Deploy readiness
- **Task breakdown:** the brief's §13 is not in the repo, so Phase 9 was split into the tasks the docs already promised (TASKS.md): shared SSR IP, OWASP pass, `deploy/` scripts, DEPLOYMENT and TEST_DEPLOYMENT. Staging and the VPS themselves wait for the owner's accounts and domain.
- **SSR visitor IP (D-050):** `client/src/lib/visitor.server.ts` (root `middleware` + `AsyncLocalStorage`) reads `X-Real-IP`; `services/api.ts` sends `X-Visitor-IP` + `X-Internal-Key` on server-side calls only (hook set in `entry.server.tsx`); `server/src/lib/client-ip.ts` trusts it only with the matching `INTERNAL_API_KEY`, and the store limiters and the checkout's per-IP rule use it. New env: `INTERNAL_API_KEY`, `TRUST_PROXY`, `HOST`. Nothing server-only reaches the browser bundle (checked in `build/client`). Live check on the production build: each SSR request carried its own visitor; 300 × 200 then 429 for one visitor, 200 for the next, a forged header without the key ignored. Tests: client +3 (including two concurrent requests keeping their own visitor), server +4.
- **Staging noindex:** the same middleware adds `X-Robots-Tag: noindex, nofollow` to every web response when `SITE_NOINDEX=1` (pages, `.data` requests, robots.txt).
- **OWASP Top 10:2025 pass** (SECURITY.md §4, review-log row). Fixed: order tracking `GET ?phone=` → `POST` (test updated; the GET route now 404s); failed sign-ins logged as `auth.login_failed` (reason, account id, IP; never the typed username); api bound to `HOST`; pnpm `minimumReleaseAge: 1440` and Renovate `minimumReleaseAge: 3 days`.
- **`deploy/`:** `provision.sh` (packages, NodeSource Node 24, UFW, SSH keys only, fail2ban, unattended-upgrades, Postgres role, layout, units, a sudo rule limited to restarting the two services), `release.sh` (lock, `git archive`, frozen install, build, `migrate deploy`, atomic switch, health check, **automatic rollback**, keep 5), `rollback.sh`, `backup.sh` (`pg_dump -Fc | age`, 14 daily + 8 weekly, rclone off-server), `restore.sh` (scratch DB + counts, refuses the live name), nginx site + TLS snippet, hardened systemd units + backup timer, fail2ban filter.
- **Rehearsals:** shellcheck clean (Docker); `nginx -t` pass; `systemd-analyze verify` pass. Release rehearsal against a copy of the layout on the dev Postgres: first release (4 migrations) → seed from `current/` → second release → a deliberately broken release was detected and the previous one put back automatically → `rollback.sh` went back one more. The real nginx site (in the nginx image) in front of the production build: CSP with nonce, HSTS and X-Frame-Options came through; 305 outside requests with forged visitor headers and the real key fell into one bucket (headers stripped); login throttled to 429; the access log kept `/api/v1/store/products` without its `?q=` phone; fail2ban pattern matched all 20 sign-in failures. Backup → restore in `postgres:18` with `age`: ciphertext on disk, 4 migrations / 1 user / 22 products restored, retention pruned the oldest. Bugs the rehearsals found and fixed: the release lock leaked to restarted processes, duplicate `Cache-Control` on `/assets`, BusyBox-incompatible pruning, OCSP stapling (Let's Encrypt ended OCSP), certbot webroot step with nothing on port 80.
- **Impeccable:** no UI file changed in this phase (the tracking page keeps the same form; only the service call changed), so no audit to run.
- `pnpm check`: green (client 33 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities).
- Rehearsal databases (`amir_release`, `amir_restore_test`), processes and the local production build removed. The dev database is untouched.

## 2026-12-02 — Storefront redesign: « Atelier Rosé » light palette (D-051)
- **Palette:** the dark « Boutique noir » storefront is replaced by a light, powdery palette that does not reuse the logo colours. Tokens in `client/src/styles/app.css`: `creme #F8F2EE` ground, `nacre #FFFBF8` surfaces, `poudre #EFE3DD` fills and bands, `ligne #E2D3CC` hairlines, new `ligne-forte #8F7A82` for borders that must be seen (inputs, chips, ghost buttons: ≥ 3:1, WCAG 1.4.11), ink `prune #2E2026` (the brief's `--encre`; `encre` is the admin ink), `brume #6E5C62`, accent `#8C3A50` with a **deeper** hover `#742B40`, `sauge #56695A` (darkened from the brief's `#7D8F7A`, which was 3.1:1 as text), `danger #B3261E`. The brief's other values were kept as given. No alternative palette was proposed: the brief's direction suits the shop and passed contrast after these two changes.
- **Applied:** every storefront file moved to the new tokens (no `noir`, `charbon`, `graphite`, `ivoire` or `fumee` left outside the admin; the only hex outside `app.css` is the `theme-color` meta). Light product stage (nacre → poudre radial with a faint floor tone); hero window light drawn from tokens (pointer-follow kept); the hero product panel is a solid nacre card (the glass blur is gone); header in blurred cream; light-ground logo; dialog backdrops in 45 % prune; Contact map no longer inverted to dark; `::selection`, focus ring, scrollbars and `theme-color` follow the palette. Admin untouched: its sidebar and login keep the old dark tokens (plus `champagne` and `ligne-noir`), checked on the login page.
- **design-taste-frontend pass** (its rules applied inside the project's DESIGN.md; its static-site gate and dealing scripts do not apply to this React app):
  - One button pair (`btn-primary`, `btn-ghost`) replaces 24 copy-pasted class strings with uneven hover states (25 uses, with the new favourites button). Buttons step on hover and press 1 px on click. One `field` utility for every text input and select.
  - Home: the lead product card now fills its 2×2 cell (before, the stage was one row tall with an empty block under it); the category mosaic's last tile stretches over the empty end of the final row (before, two blank cells); the families index sits on a powder band; shop tabs no longer cut « Promotions » at 360 px, with a 2 px accent underline.
  - Selected size chips and delivery options use the accent (DESIGN.md: the accent marks the selected state) with a 1 px inner ring; unselected chips and qty steppers got visible borders.
  - Empty cart and empty favourites share one layout, and favourites now offers « Découvrir les parfums ».
- **Checks:**
  - Screenshots of 10 pages × FR/AR × 1440/360 before and after (plus cart and checkout with an item; mobile menu, RTL cart drawer and filter sheet open). No horizontal overflow, no page errors. Before/after for home and product: `docs/design/atelier-rose/`.
  - Live contrast audit of every visible text element on 11 pages × FR/AR × 1440/360: **no pair below AA**.
  - Storefront initial JS on the production build: **151.3–158.6 KB gzip** per page (budget 170, unchanged from Phase 8).
- **Impeccable audit** (detector on 8 rendered pages at 1440 and on home at 360, plus the source):
  - `marquee`: the brand strip looped forever and paused on mouse hover only (WCAG 2.2.2; it predates this change). **Fixed:** a pause/play button (`aria-pressed`, FR + AR labels, hidden under reduced motion, where the loop does not run).
  - `cream-palette` on every page: the owner's brief asks for exactly this ground. Kept.
  - `oversized-h1` on the home hero: the approved « Vitrine » headline; at 1440 the headline, product panel and flacon all fit on the first screen. Kept.
  - Score: accessibility 4, performance 4, theming 4, responsive 4, integrity 3 (the two kept findings) = 19/20.
- `pnpm check`: green (client 33 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities).

## 2026-12-03 — Admin and POS redesign: « Atelier Rosé » (D-052)
- **Palette:** the admin moves to the storefront family, calmer. Admin tokens in `client/src/styles/app.css` now point at the storefront values where they match (`papier` = `creme`, `encre` = `prune`, `encre-2` = `brume`, `alerte` = `danger`, panels on `nacre`, control borders `trait-fort` = `ligne-forte`); `trait #E8DCD6` hairlines; new `accent-fond`, `succes-fond`, `avis`/`avis-fond`, `info`/`info-fond`, `cuivre`. The dark tokens (`noir`, `charbon`, `graphite`, `ivoire`, `fumee`, `champagne`, `ligne-noir`), `blanc` and `or-fonce` are removed; nothing references them. Three changes from the brief's starting values, each for contrast or consistency (D-052): control borders `#8F7A82` instead of `#CDBCB4` (1.8:1, below 3:1), accent hover deepens to `#742B40` like the storefront, panels `#FFFBF8` instead of white. Sidebar: light (`poudre`); the plum alternative was considered and not built.
- **Applied:** sidebar (light-ground logo, active item = nacre fill + rose bold text, « Menu » collapse below `lg` kept), login and the 2FA step (cream ground, nacre form), the shared kit (`ui.tsx`: buttons, inputs, badges, toasts, sheet), and every admin page. Ink-filled link buttons now use `buttonClass()`; bulk-action bars (products, delivery) are a rose tint with real outlined controls instead of a black bar; selected chips, rows, radio cards and tabs use the accent; status badges: confirmed/prepared = info blue, new = amber, delivered = green, returned = red, cancelled = neutral. Chart: site = accent, boutique = copper, legend and figures table kept; the tooltip is a nacre card; axis labels now centre correctly under RTL. Product thumbnails sit on `poudre`, not noir. The QR code stays black on white; print views unchanged.
- **design-taste-frontend pass** (its rules applied inside DESIGN.md §9; its landing-page pipeline, dealing scripts and gate do not apply to an operate-mode React admin): one button hierarchy with hover step and 1 px press, one field style with a 2 px accent focus, tabular figures on every admin table, product variants separated by hairlines instead of boxes inside the panel, users table no longer overflows (identifier and date on one line, actions wrap), POS with larger targets (40 px steppers and cash suggestions, 48 px result rows, 56 px scan field and « Encaisser »), sidebar column fills its full height.
- **Checks:**
  - QA accounts for each role (owner, admin with 2FA on, vendeur) signed in through the real form; 5 orders through the storefront checkout and 2 POS sales for realistic pages. 156 screenshots before and 156 after: every admin page at 1440 and 360, LTR and forced RTL (the admin is French-only, D-019), each role's allowed pages, a forbidden page, login, the 2FA step, the QR enrolment, open menu, side sheet, toast, bulk bar. Before/after for dashboard, orders (also RTL), product edit, POS (1440 and 360) and login: `docs/design/admin-rose/`.
  - Live contrast audit of every visible text element on all of them: **no pair below AA**, no horizontal overflow, no page errors. (The single « failure » in the before-set, the product save bar, was an audit artefact: an `oklab` translucent background parsed as RGB; fixed in the audit.)
  - Print views printed to PDF (order, delivery note, thermal ticket): black on white, unchanged.
  - Storefront initial JS on the production build: **156.4–158.6 KB gzip** per page (budget 170); no admin chunk on any storefront route.
  - All QA users, sessions, audit entries, orders, sales, stock movements and order counters removed; variant stock restored and checked identical to the snapshot.
- **Impeccable audit** (detector on the source and on 11 live pages at 1440 and 360 through CDP):
  - `nested-cards` on product edit: variant boxes inside the « Contenances » panel. **Fixed** (hairline-separated groups). The photo tile stays boxed: it is a draggable object and needs an edge.
  - `line-length` on the delivery footnote. **Fixed** (`max-w-[56ch]`).
  - `cream-palette` on every page: the owner's chosen ground, shared with the storefront (D-051). Kept.
  - Score: accessibility 4, performance 4, theming 4, responsive 4, integrity 3 (the kept findings) = 19/20.
- `pnpm check`: green (client 33 tests, server 238 tests including the permissions / role matrix, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities).
- Not committed (AGENTS.md rule 11): the owner reviews and commits.

## 2026-12-03 — Admin sidebar: icons and a collapsible icon rail (D-053)
- **Icons:** new `client/src/components/admin/icons.tsx` (`AdminIcon`, `AdminIconName`), authored in the storefront format (24 px grid, 1.5 stroke, round caps and joins, `aria-hidden`, `currentColor`) but not shared with it. One icon per nav item (grid, phone + check, clipboard, barcode, flacon, tree, seal, sliders, leaf, boxes, truck, document, shop, phone + slash, users, clock), plus double chevrons, logout and sound on/off. `Item` now has `icon`.
- **Expanded (`lg`+):** icon, 12 px gap, label; count badge at the row end; D-052 active style unchanged (nacre fill, accent text, bold, 1 px `trait` ring, no side bar); rows ≥ 40 px; group labels kept. Footer: initials avatar + name + identifier · role (link to « Mon compte »), then logout and sound as icon + text buttons.
- **Rail (`lg`+):** a bordered 36 px toggle beside the logo (`aria-label` « Réduire le menu » / « Déplier le menu », `aria-expanded`, `aria-controls="admin-nav"`, `aria-keyshortcuts`). The grid column animates 236 → 72 px over 200 ms (`motion-safe`, plus the global reduced-motion rule). Labels and group names become `sr-only`; hairlines separate the groups; the wordmark becomes `logo-icon.svg`; the count sits on the icon's top-end corner with the same `aria-label`; footer = avatar, logout, sound as icon buttons. State in `localStorage` `admin.sidebar.collapsed`, read in a lazy `useState` initialiser (the admin is client-only). Ctrl/⌘ + B toggles, ignored while typing in an input, textarea, select or editable area.
- **Tooltips:** one shared fixed-position nacre card (the nav scrolls, so an absolute tooltip would be clipped), positioned with `inset-inline-start` on the inline-end side, shown on mouse hover and on `:focus-visible`, hidden on leave, blur, nav scroll and Échap; `aria-hidden` because it repeats the accessible name. The toggle shows its tooltip in both states.
- **Below `lg`:** unchanged « Menu / Fermer » disclosure, now with icons; the rail toggle is hidden and a stored rail state has no effect.
- **Strings:** inline French literals, as everywhere else in the admin (French-only, D-019). The sound button no longer pairs a changing label with `aria-pressed`.
- **Checks** (headless Chrome over CDP, dev server):
  - The sandbox refused creating a QA account on the dev database. Instead, the browser's own `/auth/me`, `/auth/profile` and `/admin/orders/pulse` responses were stubbed in DevTools (super-admin, 3 orders to confirm); nothing was written to the database.
  - Page used: `/admin/compte`.
  - At 1280: expanded, then the toggle by keyboard (Enter) → `72px` column, label « Déplier le menu », `aria-expanded=false`; reload kept the rail; Ctrl + B toggled it back.
  - Tab order: skip link → toggle → items. The focus ring is visible on the icon square, and the tooltip shows on focus and on hover.
  - Forced `dir="rtl"` (the admin has no `/ar/admin`): the rail stays on the start side; chevrons and logout are mirrored; the tooltip and the badge go to the left.
  - At 768 and 360: the menu disclosure opens and closes with icons and labels, there is no horizontal overflow, and the toggle is not displayed.
  - No page errors.
  - Contrast: idle icon `encre-2` on `poudre` 5.0:1, active icon `accent` on `nacre` 7.2:1 (≥ 3:1, WCAG 1.4.11).
- **Impeccable audit:** the detector found nothing on the two source files. Its element rules need a signed-in live page, which the CDP pass above covered. Fixed during review: the rail badge used `text-[10px]`; it now uses the `text-micro` token. Known limit: the tooltip is `pointer-events: none`, so it cannot itself be hovered (WCAG 1.4.13 « hoverable »). It only repeats the visible-on-focus accessible name, sits 10 px from its icon and is dismissible with Échap.
- `pnpm check`: green (client 33 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities).
- Not committed (AGENTS.md rule 11).

## 2026-12-03 — Admin sidebar follow-up: no group headings, sound switch moved, one scroll area (D-053)
- **Group headings removed** (« Activité », « Catalogue », « Boutique ») in both states, including the `sr-only` copies in the rail. Item order and permission filtering unchanged. Empty groups are dropped before rendering, and a `trait` hairline (`<hr>`, `my-2`) sits only between two visible groups, never at the top or bottom.
- **Sound control moved:**
  - The sidebar footer is now avatar + « Se déconnecter » only.
  - « Mon compte » gets an « Alertes » panel (only with `orders:read`) holding a « Son des nouvelles commandes » switch, with the hint « Deux notes douces quand une commande arrive sur le site ».
  - The switch reads and toggles the layout's `useOrderAlerts` state through the existing outlet context, so there is one poller and one preference. The `amir-admin:mute` storage key is unchanged.
  - New `Switch` in `components/admin/ui.tsx`: `role="switch"`, `aria-checked`, labelled and described by its text; accent track when on, thumb mirrored in RTL.
  - The unused `sound` / `sound-off` icons were removed.
- **One scroll area:**
  - **Cause:** the aside had `lg:overflow-x-hidden`, which computes `overflow-y` to `auto`, so the aside scrolled as well as the nav. The nav also lacked `min-h-0`, so it never shrank.
  - **Now:** the column is `lg:sticky lg:top-0 lg:h-svh lg:self-start`; the aside is `lg:h-full lg:overflow-hidden`; header and footer are `shrink-0`; only the nav scrolls (`lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain`).
  - **Scrollbar:** thin, with `scrollbar-gutter: stable both-edges` so rail icons stay centred. The thumb is `trait-fort` on `poudre`, not the requested `trait`: `trait` on `poudre` is about 1.1:1, so the thumb would be invisible.
  - **Below `lg`:** these classes do not apply; the open menu is in the page flow and scrolls with the document.
- **Checks** (headless Chrome over CDP with real scrollbars; auth stubbed in the browser as in the previous entry, no database writes):
  - **Scroll containers** counted at 1280×800 and 1280×600, expanded and rail, LTR and forced RTL: exactly one in the sidebar in every case (`#admin-nav`), and the document still scrolls the page.
  - **Rail:** icons are 0 px from the nav centre in both directions. The gutter is 10 px per edge.
  - **Keyboard:** at 1280×600 in the rail, Tab reaches all 16 items and each focused item is inside the nav's visible box (scrolled into view).
  - **Switch:** Space toggles it (`aria-checked` true → false, storage `1`).
  - **768 and 360 px:** the menu opens with no scroll container inside it and no horizontal overflow. No page errors.
- **Impeccable:** the detector found nothing on the changed files (`layout.tsx`, `account.tsx`, `ui.tsx`, `icons.tsx`). Screenshots reviewed: no eyebrow or group labels, hairlines only, switch states readable without colour (thumb position).
- `pnpm check`: green (client 33 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-03 — Admin UI pass, Phase 1: select chevrons, Save only when something changed
- **Plan agreed with the owner:** five phases (global fixes → admin FR/AR switcher in 2a/2b → dashboard → « À confirmer » → catalogue pages). Owner choices: the call queue stays as a page and loses its sidebar item (badge, sound and title count move to « Commandes »); printed tickets, invoices and delivery notes stay as they are in both admin languages (the two Arabic lines on the ticket are the only Arabic in FR mode); Phase 2 is split in two; server error messages stay French for now. Recorded in DECISIONS when each phase lands.
- **Select:** `Select` in `components/admin/ui.tsx` is `appearance-none` with an authored chevron in the same grid cell (`justify-self-end me-3`), so it sits 12 px from the inline-end border and mirrors in RTL (measured 12 px in both directions on every products filter). Width and margin classes go on the wrapper, height and text on the control. New `size="sm"` (32 px). The raw `<select>`s in the delivery bulk bar (3) and the products bulk bar moved to `Select size="sm"`; the users role picker too. No raw `<select>` is left in `pages/admin/**`.
- **Save enabled only on change:** new `useDirty(initial, current)` (`components/admin/use-dirty.ts`, 6 unit tests): deep compare where `null`, `""` and a missing key are equal; the baseline follows `initial` when another record is opened, and `commit()` makes the saved values the baseline. New `Button` prop `pristine`: `aria-disabled` with the disabled look, stays focusable, cancels the click and the implicit submit from Enter. Wired into categories, brands, attributes (attribute and value sheets), notes (inline edit), settings (each of the six panels, re-armed after save), delivery (bulk save), stock (adjust sheet), order detail (articles, customer and delivery, tracking), users (create, edit), account (my details), product edit and page edit (both replace their `JSON.stringify` check; « Créer le produit » is now also off until something is typed). Images and logos upload at once, so they move the baseline instead of making the form dirty. Validation-based `disabled` (e.g. no commune chosen) is kept alongside. Forms that save as you go (role select, inline image alt text) and action forms (blacklist, 2FA, password, dashboard period) are unchanged.
- **Also fixed:** `Input` with its own height (`h-8`, `h-9`) no longer competes with the default `h-10` class; the delivery bulk number field is now 32 px like the selects beside it, and the delivery delay fields, hours and note edit fields get the height their code asked for. The products filter grid gives the search slightly less room so « Modifiés récemment » fits at 1440.
- **Checks** (headless Chrome over CDP, the admin API stubbed in the browser for a super-admin; nothing written to the database): products filters at 1440 LTR/RTL and 360 LTR/RTL; settings before and after typing (all six Save buttons `aria-disabled`, focusable, `poudre` fill; only the edited panel turns on); category sheet at 360 (Save off on open); delivery bulk bar at 360 and 1440 RTL (controls 32 px, wraps cleanly). No horizontal overflow, no page errors. RTL here is forced on French content, so numbers with units still read reversed; Phase 2 isolates them.
- **Impeccable audit:** the source scan of the 15 changed files found nothing; the live scan (detector over CDP on products, settings and delivery at 360) found only `cream-palette`, the owner's ground (D-051, kept as in D-052). The muted Save state is `encre-2` on `poudre` (5.0:1). Scores unchanged from D-052 (19/20).
- **design-taste-frontend:** its page pipeline (photo search, deal scripts, gate) is for marketing sites and was not run on the admin; its rules applied here: one control style, a visible state for every control, nothing cut at 360.
- `pnpm check`: green (client 39 tests including the 6 new `useDirty` tests, server 238 tests including the permissions / role matrix, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).


## 2026-12-03 — Admin UI pass, Phase 2a: admin in French or Arabic (shell, dashboard, catalogue)
- **Switch (D-054):** a language button in the sidebar footer above « Se déconnecter » (translate icon; « العربية » in French, « Français » in Arabic; icon with tooltip in the rail). The choice lives in `localStorage` (`admin.lang`); switching loads the other dictionary, revalidates, and flips `dir`/`lang` on the shell and `<html>` (restored when leaving the admin). Page titles follow (« المنتجات — Amir Parfume »).
- **i18n:** `components/admin/i18n/` holds a separate i18next instance (namespace `admin`, not react-i18next's global, so the storefront's D-046 instances are untouched), `fr.json` / `ar.json` as two lazy chunks (4.8 / 5.2 KB gzip, one downloaded), `useAdminI18n()` (`t`, `locale`, `pick(fr, ar)` with French fallback, `fmt` for money, sizes, numbers, percentages, dates) and `useLabels()` for enums. A test keeps both files on the same keys, placeholders and tags, with no empty value.
- **Translated:** sidebar and menu, fresh-order banner, error page, dashboard (KPIs, periods, chart, tables, low stock), sales chart, products list and bulk actions, product sheet (with images and barcode field), categories, brands, attributes, notes. Lists show Arabic names in Arabic mode and drop the Arabic column in French mode (categories); edit forms keep both fields, the French one `dir="ltr"`. `periods.ts` labels and ranges take the locale (tests in FR and AR).
- **Api:** products list and dashboard wilayas return `nameAr`; a deleted seller is `null` instead of a French string (dashboard tests updated).
- **Formats:** `<Num>` (isolated LTR run, tabular figures) around money, sizes, percentages, slugs; « دج », « مل », « غ » in Arabic; dates through `Intl` `ar-DZ`.
- **Fixed while checking:** the hydrate fallback read `localStorage` during render and mismatched the French server HTML in Arabic; it now uses `useStoredAdminLocale()` (`useSyncExternalStore`, French on the server snapshot). Arabic pipeline hint reworded so the count does not run into a comma.
- **Checks** (headless Chrome over CDP, admin API stubbed in the browser; nothing written): dashboard, products, product sheet, categories, brands, attributes, notes in FR and AR at 1440 and 360, the AR rail, the switch click, and login in AR at 360. Every AR page `dir=rtl lang=ar-DZ`, no horizontal overflow, no page errors after the fix; figures read in order (« 284 600 دج », « +18 % »). Phase 2b pages (orders, POS, stock, settings, users…) still show French in Arabic mode.
- **Impeccable audit:** the source scan of the 13 changed files found nothing; the live scan (dashboard AR, attributes FR, notes AR) found only `cream-palette`, the owner's ground (D-051/D-052, kept). The language button reuses the logout row's style (no new colour).
- **design-taste-frontend:** its page pipeline is for marketing sites and was not run on the admin; its rules applied: one footer row style, no new colour, nothing cut at 360.
- **Bundle:** storefront initial JS 154.9 KB gzip (< 170), no admin or admin-dictionary chunk in it.
- `pnpm check`: green (client 43 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-03 — Admin UI pass, Phase 2b: the rest of the admin in Arabic
- **Translated (D-054):** orders list, « À confirmer » queue and call form, order detail (status actions, items editor, delivery form, timeline, WhatsApp text in the admin language), POS (cart, payment, customer, « Ventes du jour »), stock (levels, history, adjust, CSV import), delivery fees, blocked numbers, CMS pages and the page editor (rich-text toolbar), shop settings (weekday names, hours), users (roles, temporary password), activity log, account, two-factor, login. `labels.ts` keeps only `STATUS_TONE` and the French print wording (order sheet, delivery note).
- **New labels:** `useLabels()` adds status actions, call outcomes, delivery modes, stock reasons, order sources and audit actions (`audit.actions.*`, bulk product actions grouped); `fmt.time`; `ago()` for « منذ 7 سا ».
- **Api:** order list and queue return the wilaya and commune `nameAr`; stock levels and stock history return the product `nameAr` (types updated).
- **Kept as is, by choice:** order lines (name and size snapshotted at order time), POS variant labels, customer-typed text, api error messages. The POS receipt stays French (`dir="ltr" lang="fr"`), like the printed documents. CSV column names of the stock import stay French (the file format).
- **Login:** a language button under the form (same `admin.lang`); the page loads the dictionary before sign-in.
- **Fixed while checking:** at 360 px stock and users scrolled sideways because the visually hidden « Actions » header escaped its table wrapper (wrapper now `relative`); the opening-hours rows in settings were too wide (two-column grid on phones). This was true in French too. The activity diff showed raw codes (`NOUVELLE → CONFIRMEE`); status and role values now read as labels (« جديدة ← مؤكدة »). The timeline arrow follows the reading direction.
- **Checks** (headless Chrome over CDP, api stubbed in the browser; nothing written): every Phase 2b page in AR at 1440 and 360 and in FR at 1440, plus the POS sales panel, stock history, activity details and login signed out. Every AR page `dir=rtl lang=ar-DZ`, no horizontal overflow, no page errors. Switching on the login page stores `ar` and flips to RTL.
- **Impeccable audit:** the source scan of the 46 changed files found nothing; the live scan (order AR, POS AR, settings FR, stock AR 360) found only `cream-palette`, the owner's ground (D-051/D-052, kept). No new colour or component.
- **design-taste-frontend:** not run as a pipeline (marketing-site tooling); its rules applied: nothing cut or scrolling sideways at 360, one button language, figures in isolated LTR runs.
- **Bundle:** storefront initial JS 154.7–159.0 KB gzip (< 170), no admin or admin-dictionary chunk. Admin dictionaries now 13.3 KB (fr) / 14.0 KB (ar) gzip, one loaded.
- `pnpm check`: green (client 43 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-03 — Admin UI pass, Phase 3: dashboard links and dates
- **KPI cards** are now whole-card links (hover tint, a chevron that moves a step toward the reading end, mirrored in Arabic, focus ring inside the card), each to its list already filtered:
  - « Commandes à confirmer » → `/admin/commandes?status=NOUVELLE`;
  - « Confirmé, pas encore livré » → `/admin/commandes?status=CONFIRMEE,PREPAREE,EXPEDIEE&source=WEB` (the same set the dashboard sums);
  - « Contenances en stock bas » → `/admin/stock?filter=low`;
  - « Brouillons à terminer » → `/admin/produits?status=DRAFT`.
  Cards sit in one row on desktop, 2 × 2 on tablets and stacked on phones (1 px dividers in every layout).
- **Orders filter:** `status` now accepts several statuses separated by commas (Zod: each must be a known status; duplicates dropped; the CSV export takes the same filter). The orders page shows such a filter as one selected tab right after « Tous » (« Confirmées, pas encore livrées » for that set, otherwise the status names). Server test added.
- **Custom dates:** with « Dates… » on, « Du », « Au » and « Afficher » sit in the same row as the period buttons. Every control is 40 px tall (measured), and the labels are inline prefixes inside the fields. At 360 px the two dates share a row and « Afficher » goes full width below. `?du=…&au=…` is unchanged.
- **Low stock:** « Voir tous les stocks bas » at the bottom of the card whenever something is low (count shown past 12 rows) → `/admin/stock?filter=low`.
- **Checks** (headless Chrome, api stubbed): dashboard FR/AR at 1440 and 360 with the dates open; filtered orders FR 1440 and AR 360. No overflow, no page errors; the four card hrefs and the 40 px heights read from the page.
- **Impeccable audit:** the source scan of the 4 changed UI files found nothing; the live scan (dashboard FR with dates, dashboard AR 360, filtered orders AR) found only `cream-palette` (D-051/D-052, kept). The chevron icon was added to the admin icon set; no new colour.
- **design-taste-frontend:** pipeline not run (marketing tooling); its rules applied: one control height in the row, a hover that moves 2 px, nothing cut at 360.
- `pnpm check`: green (client 43 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-03 — Admin UI pass, Phase 4: one orders entry in the sidebar (D-055)
- **Checked first:** the « À confirmer » page is the D-009 call workflow (call and WhatsApp buttons, number history, call outcomes that move the status, call-back order), not a filtered list, so it stays at `/admin/commandes/a-confirmer`, as agreed. Only its sidebar item is removed.
- **Sidebar:** « Commandes » now carries the count badge (expanded: at the end of the row; rail: on the icon's top-end corner; accessible name « Commandes, 3 à confirmer »). It is no longer matched exactly, so it stays highlighted on the list, the call queue and an order's page. The `confirm` icon and the `shell.nav.queue` strings are removed (both unused now).
- **Unchanged, verified:** the `(n)` count in the tab title (« (3) À confirmer — Amir Parfume »), the chime and its mute switch in « Mon compte », the new-order banner with its link to the call queue, the « File d’appels » button on the orders page. They all come from `useOrderAlerts` in the layout.
- **Checks** (headless Chrome, api stubbed): sidebar FR expanded on the queue page, FR rail on an order, AR expanded, AR rail, AR phone menu at 360. « Commandes » active on the queue and order pages, badge shown in every state, no overflow, no page errors.
- **Impeccable audit:** source scan of `layout.tsx` and `icons.tsx`: nothing. No visual change beyond the moved badge and one fewer row.
- **design-taste-frontend:** pipeline not run (marketing tooling); one entry per task in the navigation.
- `pnpm check`: green (client 43 tests, server 238 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-03 — Admin UI pass, Phase 5: catalogue tables and note images (D-056)
- **One row model** for categories, brands, attributes and notes (`components/admin/catalog-table.tsx`): the whole row opens the edit sheet through a real button stretched over the row (one tab stop, Enter opens it, inset 2 px focus ring around the row); « Modifier » / « Supprimer » and chips sit above it and keep their own action. « Supprimer » is refused with the reason (toast and tooltip) while products use the item, so the server's 409 is no longer the first explanation. Categories and brands gained the same actions column for one table language.
- **Categories:** rows clickable; image thumbnail through `lib/image.ts` (40 px, 2× source), initial when there is none.
- **Brands:** logo thumbnail at the start of each row (contained on a bordered tile), the brand's initial when there is no logo; the sheet's logo preview also goes through `lib/image.ts`.
- **Attributes:** cards replaced by a full-width table ATTRIBUT | VALEURS | TYPE | PRODUITS | actions. VALEURS shows two chips and a dashed « … +n » chip that opens a row with every value (product counts, click to edit, « Ajouter une valeur »). TYPE reads « Choix unique » / « Choix multiple ». PRODUITS is the number of distinct products (new `productCount` in the api, one `COUNT(DISTINCT)` query).
- **Notes:** full width, table image | Note | Produits | actions, rows open a sheet with both names and the picture (add, replace, remove). A new note stays open after saving so its picture can be added at once. Search kept.
- **Server (D-056):** migration `20261203151930_note_image` (`imagePublicId`, `imageUrl`, nullable). `POST /admin/catalog/notes/:id/image` and `DELETE …/image` (`catalog:write`, the shared upload middleware: 5 MB, image types, magic-byte check; audit `note.image` / `note.image_delete`; old file deleted on replace and when the note is deleted). The shop never returns it (test on the public product). Tests: note image upload, replace, fake file, unknown note, removal; distinct product count per attribute; 9 role-matrix cases (upload, remove, list attributes × 3 roles).
- **Fixed while checking:** on phones the admin header stretched to fill the screen on short pages (grid rows shared the spare height); the phone grid now has `auto` / `1fr` rows. Brands and categories scrolled sideways at 360 px (hidden « Actions » header outside a `relative` wrapper, as in Phase 2b). Slugs no longer wrap mid-path.
- **Checks** (headless Chrome, api stubbed, real key presses over CDP): attributes (values open), notes, brands, categories and the sidebar in FR and AR at 1440 and 360. No horizontal page overflow, no page errors. A point on a row away from the name opens the sheet; a value chip opens the value, not the attribute; « Supprimer » on an attribute in use opens nothing and explains; Tab reaches a row (`:focus-visible`, 2 px solid ring) and Enter opens « Modifier « Orientaux » ».
- **Impeccable audit:** source scan of the 6 changed UI files: nothing. Live scan (attributes FR, notes AR 360, brands FR): only `cream-palette` (D-051/D-052, kept). No new colour; the dashed chip is the only new shape, in `trait-fort`.
- **design-taste-frontend:** pipeline not run (marketing tooling); applied: one table language across the four pages, real thumbnails with explicit size, no empty grounds (initial placeholder), nothing cut at 360.
- **Bundle:** storefront initial JS 154.7–159.0 KB gzip (< 170), no admin chunk.
- `pnpm check`: green (client 43 tests, server 249 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).


## 2026-12-04 — Admin UI pass, Phase 6: modals, call workflow on the order page, till discount, product sections (D-057, D-058)
- **Modals** (`components/admin/use-modal-layer.ts`, `ui.tsx`): every sheet and dialog is a native modal `<dialog>` on one layer stack. Escape and a click on the backdrop (pointerdown *and* pointerup outside the panel, so a text selection dragged out does not close it) close the top layer only; focus goes back to the element that opened it. `Sheet` takes `dirty` and `busy`: unsaved input asks « Abandonner les modifications ? » (« Abandonner » / « Continuer la saisie »), a pending save refuses to close and greys « Fermer ». Footer « Annuler » buttons go through the same check (`SheetCancel`). A `ConfirmProvider` replaces every `window.confirm` (deletes in categories, brands, attributes, notes, images, products, pages; users' password reset and 2FA removal) and the leave-page guards of product, page and delivery editors, with one centred `alertdialog` (Annuler first, so it has the focus; red confirm for deletions). Sheets moved to `dirty`/`busy`: categories, brands, attributes (attribute and value), notes, users (create and details), stock adjustment, the order's customer sheet.
- **Call queue removed (D-057):** route `commandes/a-confirmer`, `order-queue.tsx`, the « File d’appels » button, `GET /admin/orders/queue` + `orders.queue()`, its tests and role-matrix case, the `queue` translations, `shell.openQueue`, `orders.queue`, `common.leaveUnsaved`. The banner and the dashboard card open `/admin/commandes?status=NOUVELLE`. Badge, tab-title count and chime unchanged.
  - **Moved to the order page:** the large « Appeler 0661 … » button (48 px), the WhatsApp button, the « À rappeler » badge (header and call panel; red when due, amber before) and the number's history line (first order / other orders · delivered · returned · cancelled). The api's order detail returns `phoneHistory` and `nextCallAt`; list rows return `nextCallAt` and show the same badge.
  - **Already there:** the call outcomes (`call-form.tsx`, incl. the « À rappeler » slot picker), the plain `tel:`/WhatsApp links in the customer block, call attempts in the timeline, other orders on the same number, the customer note.
  - The old URL `/admin/commandes/a-confirmer` now reaches the order route and shows the admin error page (no such order). The list is sorted by date; « callbacks due first » (D-009) is no longer a view of its own; say if you want a sort on the list.
- **Till discount (D-058):** « Remise » field with a DA / % switch under the subtotal; subtotal → remise → total update live, inline errors (whole number, not negative, 100 % at most, not above the subtotal with the amount shown) disable « Encaisser ». Cash received and change use the discounted total. Figures are LTR runs (`Num`, U+2066/2069 inside the error sentence). Server: Zod `discount {type, value}`, recomputed from the catalogue, % rounded down, amount above the subtotal refused (400), `discountDa` stored, total = subtotal − discount, client totals never read, audit carries subtotal / total / discount. New permission `pos:discount` (all three roles, no cap; proposal in D-058). Shown on the ticket, the done screen, « Ventes du jour », the order page and the CSV (« Remise (DA) »). Dashboard takings, series, sources, sellers, funnel and previous period are net of discount; best sellers stay gross.
  - Tests (`pos.test.ts`, « till discount »): amount (sale, audit, receipt, day list, order, CSV); percent (4 999 × 15 % → 749, 100 %, 0); refused: above subtotal, negative, 2.5, 101 %, unknown type, with stock unchanged; forged totals ignored and short cash refused on the real total; dashboard takings net; VENDEUR without `pos:discount` → 403. Role matrix: « POS sale with a discount » for the three roles.
- **Product edit sections:** one form, one « Enregistrer », five tabs (Informations, Contenances, Pyramide, Attributs, Photos) styled like the orders status bar (`SectionTabs`, shared `tabBarClass`/`tabClass`), synced with `?section=` (replace, no loader rerun when only the section changes). The dirty state covers every tab. A failed save marks each tab with its error count and opens the first one. A small check marks filled sections (both names and descriptions; every size priced; any note; any attribute; any photo); no percentage. WAI-ARIA tablist: arrows (mirrored in RTL), Home/End, roving focus. At 360 the bar scrolls sideways with snap and keeps the active tab centred; in RTL it starts at the right. The orders status bar uses the same keep-in-view hook.
- **Products list:** « Prix » and « Stock dispo » headers and cells end-aligned with `tabular-nums`; every figure is its own LTR run (price ranges were scrambled in Arabic when the range was one run), sizes no longer wrap.
- **Checks** (headless Chrome, api stubbed, real key and pointer events over CDP; FR and AR at 1440 and 360; no horizontal overflow, no page errors):
  - Modals: Escape and backdrop close a clean sheet, focus back on the row; a drag from the panel to the backdrop keeps it open; dirty → discard prompt (Escape or backdrop on the prompt closes only the prompt; « Abandonner » closes both); no close during a 2.5 s save; delete confirm over a sheet: the first Escape closes only the confirm. At 360 the sheet is full width, so there is no backdrop to click.
  - Order page and list: call button 48 px, WhatsApp, callback badges, history line, the counter sale's discount line; no link to `a-confirmer` left. Phone digits measured in visual order in RTL.
  - Till: 500 DA → 6 400; 7 000 DA → error, button disabled; 15 % of 6 900 → −1 035, total 5 865; 101 % → error; the POST body holds only items and `{type: "PERCENT", value: 15}`. RTL runs measured character by character (`−1 035 دج`, `(15 %)`).
  - Product sections: URL sync and reload, keys, keep-in-view, input kept across tabs, failed save jumps to « Contenances » with a « 2 » badge, leave guard dialog, tab height 44 px.
  - Products list: header and cell end edges equal within 0.1 px in FR (ltr) and AR (rtl) at 1440 and 360.
- **Impeccable audit:** source scan of the 19 changed UI files: no physical left/right, no raw colour, no gradient text or emoji, no eyebrow, no hard-coded copy (the ticket's « Sous-total » / « Remise » follow its French-only print rule, D-054). No new colour or shape: the confirm dialog reuses the sheet surface, the tab bar the orders status bar.
- **design-taste-frontend:** pipeline not run (marketing-page tooling, not an admin app); its rules applied: one tab language for status and sections, figures on their own runs, nothing cut at 360, no new motion beyond the existing 150 ms colour transitions.
- **Bundle:** storefront initial JS 153.0–162.2 KB gzip including the route manifest (< 170), no admin chunk. No storefront code changed in this phase.
- `pnpm check`: green (client 43 tests, server 255 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).
- **Dev server note:** an earlier verification run of mine started a second `react-router dev` that stopped on the busy port but had already cleared Vite's dependency cache (`client/node_modules/.vite/deps`). The running `pnpm dev` then answered 504 for `react-dom` on pages loaded for the first time (the till). Restart `pnpm dev` before reviewing; nothing in the repo is affected.


## 2026-12-06 — Admin: one image dropzone for every upload
- **`components/admin/image-dropzone.tsx`** (admin only, never imported by storefront routes): `ImageDropzone` is a full-width dashed box (`border-trait-fort`, `rounded-xs`, `px-6 py-10`, centred) and is itself a `<button type="button">`, so Tab, Enter and Space reach the file picker. It has a new `image-plus` line icon (admin set, 1.5 stroke, not mirrored), a bold title (`images.dropOne` / `images.dropMany`), and one muted rules line (`images.rules`, with « 5 Mo » as an LTR `num` run joined by a no-break space) plus an optional `hint`. `aria-labelledby` points to the title and `aria-describedby` to the rules. Props: `multiple`, `accept` (default JPEG/PNG/WebP/AVIF), `onFiles`, `busy`, `disabled`, `hint`, `title`, plus `rules` and `icon` for non-image uses. Drag over: `border-accent bg-accent-fond`, solid border. A depth counter stops the child-element dragleave flicker. Drags without files (photo reordering) are ignored, and dropped files outside `accept` are filtered out (`matchesAccept`, unit-tested). Busy: a spinner replaces the icon, `aria-busy`, clicks and drops ignored. Disabled: `poudre` ground, muted, not interactive. Colour transitions are 150 ms, off under `prefers-reduced-motion`. `ImageDropTarget` wraps a preview so a dropped file replaces the image, and hands « Remplacer » the same picker.
- **Applied:** product photos (`image-manager.tsx`: the start-aligned zone and its « Choisir » button are gone; upload and reorder logic unchanged; hint « Jusqu’à 12 images. La première image est celle affichée dans le catalogue. »). Note image, brand logo and category image: the dropzone (one file) when no image is set; otherwise the preview with « Remplacer » (and « Retirer » on notes, the only one with a remove endpoint), a « drop another image here » line, and drop-to-replace on the preview area. The « save the note first » message is kept; brands and categories still show the image block only once saved, as before. Each page now shows a busy state while uploading. The stock import CSV picker uses the same component (`accept=".csv,text/csv"`, the `document` icon, « Fichier CSV, 1 Mo maximum. »); once a file is chosen its name becomes the title. There are no other `type="file"` inputs in the client.
- **Locales (FR + AR):** added `images.dropOne`, `images.dropMany`, `images.hint`, `images.dropToReplace`, `import.drop`, `import.fileRules`, `import.dropAgain`. `images.rules` and `notes.imageHint` were reworded (the hint no longer repeats the rules). Removed the now-unused `images.drop`, `images.choose`, `notes.addImage`, `brands.addLogo`, `categories.addImage` and `import.file`.
- **Fixed while checking:** product photo cards let 800 px images push past their grid column (the card's inner grid had an `auto` track); the cards now use `grid-cols-1`. Still open, pre-existing: at 1280 with four columns, « Supprimer » on a photo card runs past the card edge.
- **Checks** (headless Chrome, api stubbed): product photos (with images, empty, drag-over), notes (empty and with image), brands, categories and stock import, in FR at 1280 and AR at 360 (plus FR 360 and AR 1280 for product, notes and import). Nothing is cut off, RTL order is right, and Arabic keeps « 5 ميغابايت » together. Contrast of the rules text (`brume`): 6.05:1 on `nacre`, 5.19:1 on the drag-over `accent-fond`, 4.96:1 on the disabled `poudre`.
- **Impeccable audit:** the detector's source scan of the 6 changed UI files found nothing; no physical left/right, no new colour, no emoji, no eyebrow. The zone reuses the dashed `trait-fort` shape from the old photo zone. Noted, not changed: the photo cards' ← → move buttons are Unicode arrows, not icons from the admin set.
- **Follow-up (owner screenshot: raw `images.dropOne` and the old « 12 images max » rules on a brand):** a tab left open during the change kept the old dictionary. Vite hot-swapped the new component, but the admin i18n instance caches the JSON. A reload fixes it. In dev, an edit to `fr.json` / `ar.json` (or `i18n/index.tsx`) now reloads the page (`vite:beforeUpdate`); checked by editing `images.dropOne` under an open brand sheet. The brand zone itself takes one file only.
- `pnpm check`: green (client 45 tests, server 255 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).


## 2026-12-06 — Admin: product list row actions
- **Products list:** the « Modifié » column is gone. Its place holds an actions column (header hidden, `common.actions`) with « Modifier » and « Supprimer », the shared `RowActions` of categories, brands, attributes and notes. It is only shown with `catalog:write`. « Modifier » opens the product page; « Supprimer » asks the same question as the product page (« Supprimer « … » ? Il disparaîtra de la boutique… »), then `DELETE /admin/catalog/products/:id` (already guarded and audited), a toast, and the list reloads. The « Modifiés récemment » sort is kept. `products.modified` removed from FR and AR.
- **Fixed while checking:** the hidden header text (`sr-only`, absolutely positioned) escaped the table's scroll box and made the Arabic page 799 px wide at 360. The wrapper is now `relative`, as on the catalogue tables (Phase 5).
- **Checks** (headless Chrome, api stubbed): FR 1280 (column headers, actions, delete confirm) and AR 360 (no page overflow, the table scrolls inside its frame, actions at the row end).
- `pnpm check`: green (client 45 tests, server 255 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).
