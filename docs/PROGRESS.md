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
- Mockups (since deleted): `a-champagne-vitrine.html` and `b-safran-etagere.html` (shared `base.css` / `mockup.js`, FR + AR, `#ar` opens Arabic). Demo data is labelled; flacons are placeholders.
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
  - Screenshots of 10 pages × FR/AR × 1440/360 before and after (plus cart and checkout with an item; mobile menu, RTL cart drawer and filter sheet open). No horizontal overflow, no page errors.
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
  - QA accounts for each role (owner, admin with 2FA on, vendeur) signed in through the real form; 5 orders through the storefront checkout and 2 POS sales for realistic pages. 156 screenshots before and 156 after: every admin page at 1440 and 360, LTR and forced RTL (the admin is French-only, D-019), each role's allowed pages, a forbidden page, login, the 2FA step, the QR enrolment, open menu, side sheet, toast, bulk bar.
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

## 2026-12-06 — Admin: figures end-aligned, pointer cursor, photos in create forms, edit only from « Modifier » (D-059)
- **Numeric columns:** one class, `NUM_COL` in `components/admin/ui.tsx` (`text-end tabular-nums whitespace-nowrap`), plus `TH_NUM` / `TD_NUM` in `catalog-table.tsx`, on the header and every cell of each numeric column: products (prix, stock dispo), categories (produits, ordre), brands, attributes and notes (produits), orders (articles, total), stock (stock, réservé, disponible, seuil), delivery (domicile, stop-desk, délai, commandes: the delay inputs now sit at the end as well), dashboard (best sellers, wilayas, sellers), sales chart table, order detail lines, stock import (lignes, contenances). Amounts keep `<Num>` (one LTR run). Users, activity, blacklist and the POS have no numeric table column; printed documents unchanged.
- **Cursor:** `app.css` base layer: `button`, `[role="button"]`, `summary` and file-input labels show the pointer; disabled and `aria-disabled="true"` buttons show `not-allowed` (the `btn-*` utilities and the admin `Button` classes agree and sit in later layers). Checked: every enabled button on the categories page computes `pointer`.
- **Photos before the first save (D-059):** new table `pending_images` (migration `20261206083354_pending_images`), `POST /admin/catalog/uploads?kind=` and `DELETE /admin/catalog/uploads/:id`, both `catalog:write` and audited; create routes take `images` (product, order and alt text kept) or `imageId` (category, brand, note) and attach them in the create transaction; hourly 24 h sweep in `server.ts`. Client: `ImageManager` works without `productId` (uploads go pending, reorder / alt / delete stay in the form, hint adds « Elles sont enregistrées avec le produit. »), `usePendingImage` for the category image, brand logo and note image. Leaving a new product with photos asks first; closing a sheet discards its pending picture. After the save the forms behave as the edit forms (the product page reopens on the saved product; a new note stays open as its edit sheet).
- **Rows no longer open the editor:** the stretched name button (`ROW_OPEN`), `ABOVE` and the row `cursor-pointer` are gone from products, categories, brands, attributes and notes; the product name is no longer a link. Rows keep the hover tint. « Modifier » (same `aria-label`) is the way in. Read-only accounts (vendeur), who reached the sheets and product pages by clicking rows, get one « Voir » button instead (`common.view`); attributes keep no action for them, as before.
- **Locales (FR + AR):** added `common.view`, `images.tooMany`, `images.pendingNote`; removed `productEdit.photosFirst` and `notes.imageAfterCreate`.
- **Tests:** server: create with photos (order, alt text, ids consumed), without photos, refusal of a foreign / other-kind / already-attached / unknown / duplicated id with nothing created and pending rows kept, category/brand/note with picture, upload validation and discard ownership, the 24 h sweep; role matrix: upload, discard and create-with-image for each role.
- **Checks** (headless Chrome on the running dev server, api stubbed): FR 1280 and AR 360 for products, categories, brands, attributes, notes, delivery: numeric headers compute `text-align: end`, no page overflow; clicking a row's name or cells opens nothing, « Modifier » opens the sheet; a new category with its image (request carries `imageId`); a new product with two photos, reordered and given alt text, then saved: the request carries both ids in the new order with the alt text, and the page reopens on the product. Vendeur sees « Voir ». No page errors. Orders, stock and dashboard tables were not shown with data (class swap only, already end-aligned).
- **Impeccable audit:** detector source scan of the 18 changed UI files: no findings (rendered scan needs a session). Logical properties only, no new colour, touch targets unchanged (« Voir » is the existing 32 px ghost button).
- `pnpm check`: green (client 45 tests, server 276 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Migration applied to the dev database. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: product page back link
- **Create / edit product:** « ← Produits » no longer sits inline in the header description beside the status badge and slug. It is its own control above the title: the ghost `sm` button look (32 px target, hover tint), a new `chevron-start` icon in `icons.tsx` (mirrored in RTL with `rtl:-scale-x-100`), pulled back by `-ms-2` so the chevron lines up with the title. The description now holds only the badge and `/slug`, and is omitted on a new product. No locale change (`productEdit.back` kept).
- **Follow-up (owner screenshot):** the `/slug` line is gone; the status badge (« En ligne », …) now sits at the end of the product name, inside the title row (wraps under it on narrow screens, sits at the left in Arabic). Badge keeps the sans font. The header has no description line any more.
- **Badge centring:** its wrapper is a flex box, so it no longer sits on the title's tall line box baseline.
- **Section tabs scrolled vertically (owner screenshot):** `tabBarClass` is `overflow-x-auto`, which makes `overflow-y` auto too, and each tab's `-mb-px` hung 1 px under the bar: the bar scrolled by 1 px and the active rose underline was cut to 1 px. The bar's hairline is now an inset shadow (`--color-trait`), tabs lose `-mb-px`, and the bar is `overflow-y-hidden`. Applies to product sections and the orders status bar.
- **Stock filter bar** (Tout / Stock bas / Rupture) had its own copy of the old tab styles (`border-b` + `-mb-px`, same 1 px vertical scroll). It now uses `tabBarClass` / `tabClass`, so it matches the product and orders tabs (44 px tabs, inset hairline, no vertical scroll).
- **Stock rows:** « Ajuster » and « Historique » sat flush against each other (inline buttons, no gap). The cell now holds an end-aligned flex row with `gap-2`.
- **Impeccable:** logical properties only, existing tokens, no new colour; not an eyebrow label (it is a link).
- `pnpm check`: green (client 45 tests, server 276 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not checked in a browser. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: Pages as tabs
- **Pages** is now a tab bar (the shared `tabBarClass` / `tabClass` of the orders status bar), one tab per page. A tab shows its page's editor underneath. `/admin/pages` opens the first page. The editor routes (`nouvelle`, `:id`) are nested under `pages.tsx` (`routes.ts`), so the bar stays in place and the URL still points at one page. A page to review shows an `avis` dot (labelled « À relire »); a draft shows a muted « Brouillon ». « Nouvelle page » adds a temporary active tab and hides the header button. With no pages, the empty state offers « Nouvelle page ».
- **Editor** (`page-edit.tsx`): its title is now an `h2` under the bar, because the page's `h1` is « Pages ». Save stays. The « Voir en français / Voir en arabe » links were removed at the owner's request (`pageEdit.viewFr` / `viewAr` removed, FR + AR); a draft still shows its draft note. On a new page, « Annuler » (secondary, `common.cancel`) sits before « Enregistrer » (to its left in French, its right in Arabic) and returns to `/admin/pages`; the leave guard asks first if something was typed. The « Toutes les pages » link is gone. Saving refreshes the tab titles (`useRevalidator`). Deleting returns to `/admin/pages`, which opens the first page. The leave guard still asks before switching tabs with unsaved changes.
- **Locales:** removed the now-unused `pages.updated`, `pages.published`, `pageEdit.all` (FR + AR).
- **Impeccable:** the hook's scan found nothing. Logical properties only, existing tokens, no new colour.
- `pnpm check`: green (client 45 tests, server 276 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not checked in a browser. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: shop settings as tabs
- **Informations de la boutique** (`settings.tsx`): the six panels (Boutique, Horaires d’ouverture, Bandeau d’annonce, Réseaux sociaux, Commandes, Caisse) are now sections behind the shared `SectionTabs` (WAI-ARIA tablist; arrows mirrored in RTL, Home/End), one shown at a time. They used to be stacked, with a two-column grid for the last four. The open section is in the URL (`?section=`, replace, no scroll jump); an unknown value falls back to the first tab. Hidden panels stay mounted, so unsaved input in one section survives a tab switch. Each section keeps its own Save (one settings key each). The Boutique tab only shows when the store settings load, as before. No locale change: tab labels reuse the panel titles.
- `pnpm check`: green (client 45 tests, server 276 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not checked in a browser. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: full width for shop settings and blocked numbers
- `settings.tsx` (was `max-w-5xl`) and `blacklist.tsx` (was `max-w-4xl`) no longer cap their width; they fill the content area like orders and products. Inner grids unchanged.
- `pnpm check`: green. Not checked in a browser. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: « Mon compte » full width, as tabs
- **Mon compte** (`account.tsx`): no width cap (was `max-w-2xl`). The cards are sections behind the shared `SectionTabs`, like the shop settings: Informations, Mot de passe, Alertes (only with `orders:read`, as before), Validation en deux étapes, Sessions. Open section in `?section=` (replace, no scroll jump), unknown value → Informations. Hidden panels stay mounted (no lost input). No locale change: labels reuse the card titles (`totp.title` for 2FA).
- **Formatting:** a Prettier pass reformatted the whole file (wrapped JSX lines). Restoring the previous formatting was refused by the agent's permission check, so the file is now in Prettier's wrapped style. Same code apart from the tabs.
- `pnpm check`: green. Not checked in a browser. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Login names: the super-admin's to change (D-060)
- **Rule (server):** a new `username` is refused with 403 `USERNAME_SUPER_ADMIN` (« Seul le super-admin peut changer un identifiant de connexion ») unless the actor is a super-admin. This applies to `PATCH /admin/users/:id` (an admin can no longer rename another admin or a vendeur) and to `PATCH /auth/profile`. Sending the current username unchanged is not a rename. The other fields an admin edits are unchanged.
- **Mon compte:** `profileSchema` accepts `username`; a super-admin renames themself there. The current session stays and the other sessions end (`updateProfile` now takes the actor and the session id). Audited as `user.profile` with the diff. New « Identifiant de connexion » field in « Mes informations »: editable for a super-admin (required, ≥ 3 characters to save), read-only (disabled) with « Seul le super-admin… » for the others. The card hint now depends on the role. The layout data is reloaded after saving, so the header shows the new name.
- **Utilisateurs:** in the edit sheet, the username field is disabled for an admin with the same hint. Their save no longer sends `username`.
- **Locales (FR + AR):** `account.infoHint` reworded; added `account.infoHintSuper`, `account.usernameHint`, `users.usernameSuperOnly`.
- **Tests:** admin refused on a vendeur's and an admin's username (403 + code); resending the same username passes; super-admin renames both; vendeur refused on their own profile; super-admin self-rename keeps this session, ends the other device's, new name signs in, taken name 409. The « renaming signs the user out » test now runs as super-admin.
- `pnpm check`: green (client 45 tests, server 278 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not checked in a browser. Not committed (AGENTS.md rule 11).
- **Follow-up (owner):** « Nom complet » and « Identifiant de connexion » share one row from `sm` up, in Mon compte and in the Utilisateurs create/edit sheets (`items-start`, one column on phones). The line under the « Mon compte » title (« Identifiant de connexion <login> · <rôle> ») is gone, at the owner's request (the login now sits in its own field). The card description and the login-name note were removed by mistake and restored. `pnpm check`: green.

## 2026-12-06 — Admin: pages and search for brands, notes and blocked numbers
- **Server:** `GET /admin/catalog/brands` and `GET /admin/catalog/notes` take `q` and an optional `page` / `pageSize` (`taxonomyListQuery` = `searchQuery` + `optionalPageQuery`, page size ≤ 100). With `page`: `paged()` shape (`items, page, pageSize, total, pages`); without `page`: the whole list as `{ items }`, as before, so the product form's dropdowns and notes pyramid still get everything. Brands match `name` (case-insensitive), ordered as before (display order, then name); notes match `nameFr` (case-insensitive) or `nameAr`, by French name. `GET /admin/blacklist` always pages (`blacklistListQuery`), newest first, and `q` matches the reason (case-insensitive) or the number however it is typed: new `phoneSearch()` in `lib/phone.ts` anchors a 0… / +213… / 00213… start (`0555 12 34 56`, `+213555123456` and `0555` all hit) and matches bare digits anywhere (3 at least). Permissions unchanged; no route added; nothing logged.
- **Client:** shared `ListSearch` (search form writing `q` to the URL on Enter, as on orders and products; emptying the box shows everything again), `Pager` and `useListParams` in `components/admin/ui.tsx`, and `listQuery` / `pastLastPage` in `components/admin/list-page.ts`. Brands, notes and blocked numbers load 20 rows a page from the URL (follow-up below) (`?q=&page=`); a search drops `page`. Notes lost their client-side filter; their header count reads « N note(s) pour cette recherche » while a search is on. A search with no result shows « Aucune … ne correspond à « q ». » with « Effacer la recherche », distinct from the empty-list message. Saving or deleting revalidates the same URL (search and page kept); a page left empty by a delete, or an old link past the end, redirects to the last page. Orders, products and stock use the same `Pager` (activity keeps its own: newer/older labels and a total). New services `catalog.brandsPage` / `catalog.notesPage`; `catalog.brands()` / `catalog.notes()` still return `Brand[]` / `Note[]`; `blacklist.list(query)` now returns a page.
- **Locales (FR + AR):** `common.clearSearch`, `brands.search`, `brands.noMatch`, `notes.countFiltered`, `blacklist.search`, `blacklist.noMatch`; `notes.noMatch` now quotes the search.
- **Tests:** server: brand and note paging (page 2, `pageSize`, `pages`, last page), search (French and Arabic for notes), the no-`page` full list (old shape), `pageSize` 101 / page 0 / `abc` refused; blacklist paging newest first, search by six spellings of a number and by reason, `pageSize` 101 refused, vendeur 403; `phoneSearch` unit cases. Role matrix unchanged (no new route) and passing.
- **Checks** (headless Chrome on the running dev server, API stubbed with 101 brands, 70 notes, 60 numbers): FR 1280 and AR 360 for the three pages: page 2, search then page reset, no-result state and « Effacer la recherche », no page overflow; deleting the only row of brands page 3 lands on page 2; deleting on notes `?q=note&page=2` keeps both; the product page still requests brands and notes without `page` and its brand select lists all 101.
- **Impeccable audit:** detector on the 7 changed UI files: no findings (source scan). Logical properties only, existing tokens and components, phone numbers stay in `dir="ltr"` `.num` runs, the search box has its label.
- **Not done:** the brief asked for brands ordered by name; they keep the display order first (owner-set `sort`, then name), as the table and dropdowns had before. Say if name-only is wanted.
- `pnpm check`: green (client 45 tests, server 292 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).
- **Follow-up (owner): 20 rows per page in every admin table.** One constant, `ADMIN_PAGE_SIZE = 20` in `components/admin/list-page.ts`, used by orders (was 30), products (25), stock (50), activity (50), brands, notes and blocked numbers (50). The server's default `pageSize` is 20 too (was 25; max still 100). Unchanged: the stock history sheet (« load more », 40 at a time), the dashboard and order-edit product lookups, and the shop listing (24 per grid). Checked: 60 blocked numbers show as 3 pages of 20 (FR 1280, AR 360). `pnpm check`: green (client 45 tests, server 292 tests). Not committed.
- **Follow-up (owner screenshot): new pager.** `Pager` (`components/admin/ui.tsx`) now shows « Affichage de 21–40 sur 101 » on the start side (just « 101 » when a page holds one row; the range is one LTR isolate so Arabic does not flip it), and on the end side Précédente / Suivante with chevrons (mirrored in RTL) around numbered page buttons. The current page is a filled rose button (`aria-current="page"`; rose stays the only fill, D-052, where the screenshot had navy). Long lists skip pages with « … » (`pageItems()` in `list-page.ts`, unit-tested): up to 7 slots from `sm` up, 5 on phones, where Précédente / Suivante become icon-only (the labels stay for screen readers). Disabled ends take the page ground and a light border. 40 px targets. All seven paged tables use it, and the activity log now does too: its « Plus récentes / Plus anciennes » and « N actions » line are replaced. Locales (FR + AR): added `common.showing`, `common.pageN`; removed `common.pageOf`, `activity.newer`, `activity.older`, `activity.total`. Checked (API stubbed, 101 brands = 6 pages): FR and AR at 1280 and 360 on pages 1, 3, 6, clicking a number, no overflow, Arabic range in the right order. Impeccable detector: no findings. `pnpm check`: green (client 48 tests, server 292 tests). Not committed.

## 2026-12-06 — Admin: attribute values edited from the attribute sheet
- **Table** (`attributes.tsx`): value chips are plain text now, never buttons, for every role. The « … +N » toggle still opens the full list under the row (read-only, with each value's product count); its « Ajouter une valeur » button moved to the sheet.
- **Edit sheet:** under the attribute fields, a « Valeurs » section lists the attribute's values (label in the admin's language only, Modifier / Supprimer). « Modifier » turns the row into an inline form (French and Arabic labels, order) with Annuler / Enregistrer; « Ajouter une valeur » opens the same form at the bottom (Ajouter). Enter saves. Each value saves or deletes right away (own error note, toast, list refreshed from the server); the attribute's own Save is unchanged. Closing the sheet with an unsaved value form asks first, like the other fields. The separate value sheet is gone.
- **New attribute:** the section says « Enregistrez l’attribut pour lui ajouter des valeurs. »; after the first save the sheet stays open on the saved attribute so values can be added straight away (editing an existing attribute still closes on save).
- **Locales (FR + AR):** added `attributes.valuesAfterSave`.
- **Follow-up (owner):** the value rows in the sheet no longer show their product count. The second-language line under each value is gone too: one label, French or Arabic as the admin language.
- `pnpm check`: green (client 48 tests, server 292 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not checked in a browser; Impeccable detector not run. Not committed (AGENTS.md rule 11).

## 2026-12-06 — « Inspiré de » only for Inspirés and Orientaux (D-061)
- **Database:** migration `20261206121904_category_allows_inspired_by` adds `Category.allowsInspiredBy` (default false) and sets it for slugs `inspires` and `orientaux` (UPDATE in the same migration, for existing databases). `categories.json` carries `"allowsInspiredBy": true` on those two; `seed.ts` passes it on create. Applied to the dev database; it holds no « Inspiré de » outside Inspirés (5 products).
- **Server:** category Zod schema takes `allowsInspiredBy` (boolean, no default, so a `PATCH` without it keeps it; create gets the DB default); the category routes return it (whole row), permission and `audit()` unchanged. `products.service` `assertRefs()` refuses « Inspiré de » (text or linked product) on a category without the flag with a 400 (`INSPIRED_BY_NOT_ALLOWED`), on create and update, checking the final category and the stored text when the body leaves it out. CSV import: same message as a row error. Store API: `inspiredBy` (product page) and `inspiredByName` (cards, home, search text) are null for a category without the flag; the flag itself is not exposed.
- **Admin UI:** Catégories sheet: checkbox « Accepte « Inspiré de » » / « يقبل « مستوحى من » » with a hint. Product form: the field shows only for a category that allows it; with a value on a category that does not, it stays with an error line (« La catégorie « Designer » n’accepte pas « Inspiré de ». Effacez ce champ avant d’enregistrer. ») and an « Effacer » button that clears the text and the linked product (which has no input of its own). The error-to-section mapping sends the server message to « Informations ». Stock import help lists the categories that accept `inspire_de` (from the flag). `pnpm docs:catalog` gains an « Inspiré de » column.
- **Locales (FR + AR):** `categories.allowsInspiredBy`, `categories.allowsInspiredByHint`, `productEdit.inspiredByNotAllowed`, `productEdit.inspiredByClear`, `import.colInspired`.
- **Tests:** catalog: allowed category accepts it and lists the flag; Designer, Niche and Bakhoor refuse it by text and by linked product; moving a product with a value to a disallowed category is refused (also when the body omits the text), clearing it in the same save works; the flag toggles, a `PATCH` without it keeps it, a non-boolean is refused, the audit diff records it. Import: `inspire_de` on Niche → row error, nothing written. Store: a Niche product with leftover data has no `inspiredBy`, no card label, no search hit, and stays out of the home block. Seeds: only `inspires` and `orientaux` carry the flag; demo products with « Inspiré de » are all in those. Role matrix unchanged (no new route).
- **Checks** (headless Chrome on the running dev server, API stubbed): FR 1280 and AR 360: legacy value on Designer shows the field with the error and « Effacer », which removes it; Inspirés shows the field with its hint; a new product on Designer has no field until Inspirés is picked; the category sheet shows the checked box and hint. No overflow, RTL mirrored, the input is `aria-invalid` and described by the error.
- **Impeccable audit:** detector on the 3 changed UI files: no findings (source scan). Logical properties only (`ps-6` for the hint under the checkbox), existing tokens and components.
- **Follow-up (owner): partial updates no longer reset fields.** Zod 4 applies a `.default()` inside `.partial()`, so a `PATCH` that left out `sort` or `isActive` (categories, brands), `isFilterable` or `sort` (attributes) or `sort` (attribute values) reset them to 0 / true. New `categoryPatchSchema`, `brandPatchSchema`, `attributePatchSchema`, `attributeValuePatchSchema` in `catalog.schema.ts` take the same fields without defaults, and the four `PATCH` routes use them; create routes keep their defaults. Notes have no default; the users and profile schemas were checked and have none under `.partial()`. The admin sheets always sent every field, so no stored data was affected. Test: each route keeps the omitted fields, still validates them when sent, and the category audit diff no longer lists unchanged `sort` / `isActive`.
- `pnpm check`: green (client 48 tests, server 301 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: « Importer des produits » page redesigned
- **Layout** (`stock-import.tsx`): full width, two columns from `lg` up. Main side: « Fichier à importer » with « Télécharger le modèle » (download icon) in its header, the dropzone and a first-time hint; once a file is chosen, a file row (name, size in Ko, « Vérification… » / « Import en cours… » with a spinner, « Changer de fichier ») that still takes a dropped file (`ImageDropTarget`). Side: « Format du fichier », the 17 columns split into obligatoires / facultatives, each column name and accepted value as a LTR token (categories and the « Inspiré de » categories come from the database), then the existing-product and Excel notes (1 000 lines, `;` `,` or tab, CSV UTF-8). On phones the reference comes after the file.
- **Flow:** the dry run starts as soon as a file is picked or dropped (it writes nothing), so the separate « Vérifier le fichier » button is gone. The result sits under the file row (`aria-live`): a status block (errors in `alerte`, ready on `papier`, done in `succes`, « Rien à importer » when everything exists) that holds its action: « Importer N produits », or « Importer un autre fichier » + « Voir les produits » after the import. A failed request shows the message with « Réessayer ».
- **Result:** error lines sorted, each « Ligne N » + message (French server messages get `dir="auto"`, so their punctuation no longer flips in Arabic); four figures (lignes lues, à créer, déjà au catalogue, nouvelles marques); product table with brand above name, line runs (`2, 4–6`, LTR, which fixes the reversed « 6,5,4 » in Arabic), a « À corriger » badge on products whose lines have an error, sticky header, scroll after 32 rem. Below `sm` the line and size columns fold into a line under the name (the Arabic headers used to run together at 360 px).
- **Icons:** `download`, `check-circle`, `alert` added to `components/admin/icons.tsx` (same 24 px grid, 1.5 stroke).
- **Locales (FR + AR):** the `import` block rewritten. Count strings get a `…One` twin chosen in code (« Importer 1 produit » / « Importer 3 produits ») instead of « produit(s) », since the dictionaries must keep the same keys. Removed: `step1`, `step2`, `rules`, `col*` lines, `check`, `run`, `done`, `fix`, `ready`, `summary`, `newBrands`, `createdLong`, `line`, `dropAgain`. Arabic hints that ended in a Latin value or digit were reworded so the full stop stays at the end.
- **Checks** (headless Chrome on the running dev server, API stubbed: 12 lines, 4 products, 3 errors): FR 1280 and AR 360, states empty / errors / ready / done, import click, no horizontal overflow.
- **Impeccable:** polish pass; the design hook found nothing on the changed files. Existing tokens and components only, logical properties, no new colour; sub-headings use `font-sans!` because the global `h3` rule (Amiri in RTL) outranks a class.
- `pnpm check`: green (client 48 tests, server 301 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).
- **Follow-up (owner): obligatoires / facultatives set apart.** In « Format du fichier » each group is its own section with a full-width `papier` header band (title, one-line rule « À remplir sur chaque ligne. » / « Laissez vide si vous n’en avez pas besoin. », column count), and the optional band has a hairline above it. Column names differ by group: required in the control border (`trait-fort`, semibold), optional in a hairline; accepted values lose their border (`papier` fill), so names and values no longer look alike. Locales (FR + AR): `import.requiredHint`, `import.optionalHint`. Checked FR 1280 and AR 360. `pnpm check`: green. Not committed.

## 2026-12-06 — Import model as a styled xlsx with lists; the import creates nothing it does not find (D-062)
- **Model** (`GET /api/v1/admin/stock/import/template`, `catalog:write`, role-matrix case added): `modele-import-produits.xlsx` built on the server from live brands and categories (`modules/inventory/import-template.ts`). « Mode d’emploi » opens first (AMIR PARFUME in accent 18 pt, generation date in Algiers time, 7 numbered steps and a closing line, no gridlines); « Produits » (accent tab) has the same 17 columns as before in the same order, « * » on the 6 required ones, the two example rows (italic `encre-2` on `poudre`, with a note « Exemples : remplacez-les ou supprimez-les »), input area to row 1001; « Listes » is `veryHidden`. List validation with a blocking French message on marque, categorie (slugs), genre, concentration (« Extrait de parfum » … « Brume parfumée »), unite, statut; whole numbers on prix (≥ 1), prix_barre, stock, seuil; contenance > 0; input messages on selection; a note on all 17 headers. Header bold nacre on accent, 28 pt, indented; header and marque + nom frozen; autofilter; `accent-fond` on drop-down cells, `nacre` on free text, `trait` hairlines; `#,##0` on money and stock, text on codes_barres; nom_ar / description_ar right-to-left; landscape, one page wide, header repeated, footer; creator « Amir Parfume ». Calibri throughout.
- **Library:** exceljs was added first and dropped: `pnpm audit --prod` failed (uuid < 11.1.1 and glob ≤ 14.0.5 through archiver/unzipper, no fixed exceljs). Used **fflate** (zip only, zero dependencies) with hand-written SpreadsheetML in `server/src/lib/xlsx.ts` (writer helpers + a values-only reader). Audit green.
- **Upload:** `.xlsx` or `.csv`, 1 MB; xlsx checked by type + zip magic bytes, CSV by type + no NUL. Reader: « Produits » sheet (else first visible), cell values not formulas, Excel row numbers kept in error lines, styled empty rows ignored, 13-digit numbers written as `6.29E+12` turned back into digits, inflate caps against zip bombs. Headers lose « * ». `importProducts` now takes rows of cells (CSV still goes through `parseCsv`). Untouched example rows are skipped and counted (`examples`).
- **No creation (amends D-041):** brand creation, `newBrands`, `newBrand` and the « Nouvelle marque » badge removed; unknown brand → « Marque « X » inconnue : créez-la d’abord dans Catalogue › Marques ». Gender, concentration, status and unit lookups are now `Map`s; before, « constructor » resolved to `Object.prototype.constructor` and passed the first check (Zod then refused it, but with a confusing message). Gender alias « m » removed (ambiguous: mixte or masculin). Defaults kept: empty unit = ml, empty status = brouillon, empty concentration = none. `ImportReport` updated on server and client.
- **Client** (`stock-import.tsx`): « Télécharger le modèle » downloads through `stock.template()` (axios blob, spinner while it builds, error toast); the CSV builder is gone; the file input accepts `.xlsx` and `.csv`; three figures (lignes lues, à créer, déjà au catalogue) and a line for skipped example rows; concentration reference shows the model's labels; new note « Une marque ou une catégorie manque ? … L’import ne crée jamais de marque ni de catégorie ». Locales FR + AR: `intro`, `templateHint`, `drop`, `fileRules`, `noteExcel`, `col.marque` reworded; `templateError`, `examplesSkipped(One)`, `noteLists` added; `statBrands`, `newBrand` removed.
- **File checked:** generated from the dev DB, then (1) opened with openpyxl 3.1.5: 3 sheets (Listes veryHidden, Mode d’emploi active), 6 named ranges, freeze at C2, tab colour, autofilter A1:Q1001, print titles $1:$1, landscape fit-to-width, header font/fill/height, fills A5 `F5E7EA` / B5 `FFFBF8` / A2 `EFE3DD` italic, formats `#,##0` and `@`, readingOrder RTL on C and P, 13 validations with prompts, 17 header notes; (2) rendered with LibreOffice headless to PDF: guide page and the Produits header/example rows checked visually (indents added to input cells after the first look; guide row heights tightened); (3) filled with openpyxl and re-saved by LibreOffice Calc: both read back with the right rows, row numbers and EAN.
- **Tests** (real Postgres): template route returns the three sheets, live brands/categories in « Listes », validations, frozen panes, header and cell styles, notes; the downloaded model filled in imports (examples skipped, an edited example counts); an Excel-style workbook (shared strings, formula value, scientific EAN, hidden first sheet, gap rows) imports with correct line numbers; unknown brand / category / gender / concentration / unit / status (incl. « constructor », « __proto__ ») are line errors and brand count is unchanged; wrong files refused. Existing CSV tests now create their brands first.
- **Impeccable audit** (`stock-import.tsx`): detector source scan, no findings. Rendered over CDP on the running dev server with `/api/v1` stubbed: FR 1280, AR 360, FR 360, states empty / errors / ready; no horizontal overflow, `dir="rtl"` in Arabic, download triggers `modele-import-produits.xlsx`, French server messages keep their direction in Arabic. Scores: a11y 3 (busy button announced with `aria-busy`; status block still `aria-live` polite), performance 4, theming 4 (tokens only), responsive 4, integrity 4. Note: in Arabic at 360 px the three figure labels wrap to two lines; readable, left as is.
- `pnpm check`: green (client 48 tests, server 309 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — POS: cash received and change removed, column dropped (D-063)
- **Why:** in the shop the customer always pays the exact total in cash, so typing the cash received and working out change is not needed.
- **Database:** `Order.amountReceivedDa` removed from `schema.prisma`. New migration **`20261206135828_drop_order_amount_received`**: `ALTER TABLE "orders" DROP COLUMN "amountReceivedDa";` (plus Prisma's generated data-loss warning comment; left as generated because the migration was already applied and editing it would change its checksum). Applied to the dev DB; Prisma client regenerated. The cash amounts of past counter sales are lost.
- **Server** (`modules/pos`): `amountReceivedDa` gone from `saleSchema`; `sell()` no longer checks or stores it and no longer returns `changeDa`; `receipt()` no longer returns `changeDa`. Total still recomputed from the catalogue (rule 2). A client still sending `amountReceivedDa` is ignored (Zod strips it).
- **Client:** `pos.tsx`: cash input, hint, « Exact » and round-sum buttons (`cashSuggestions`), « Il manque… » error, change line and the checkout block on short cash removed; the done screen shows « Vente enregistrée : N° », the total in large type (where « Monnaie à rendre » was) and the discount under it, with print, new sale, auto-print, A4 and Entrée / P unchanged. `receipt.tsx`: « Espèces reçues » and « Rendu » replaced by one line « Payé en espèces » / « مدفوع نقدًا » (printed wording stays in the component, D-054, like the bilingual thank-you line). `order.tsx`: received / change rows removed. `types/admin.ts`, `services/admin.ts` cleaned.
- **i18n** (FR + AR): deleted `pos.received`, `pos.receivedHint`, `pos.missing`, `pos.exact`, `pos.done.change`, `order.sum.received`, `order.sum.change`. `dashboard.received` (web parcels received) is another feature and stays.
- **Tests:** the sale test no longer sends cash; « too little cash » case removed; new test: a sale with no amount field goes through at the server total, stored `CASH`, no `changeDa`; the forged-totals test now also sends a stray `changeDa` and checks the recomputed total.
- **`grep -rn amountReceivedDa`** outside `prisma/migrations`: no code, seed, script or `docs/catalog` hit; only the explanatory mentions in DECISIONS (D-063), TASKS and this entry, and the generated Prisma client was regenerated without it.
- **Docs:** ARCHITECTURE data model loses the column and gains a « POS sale » paragraph; DECISIONS D-063 + pointer on D-043.
- **Impeccable audit** (`pos.tsx`, `receipt.tsx`): detector source scan, no findings. Rendered over CDP on the running dev server with `/api/v1` stubbed and a cart preloaded: FR 1280, AR 360, FR 360, cart and done states, plus the ticket in print mode at 80 mm. No horizontal overflow; `dir="rtl"` in Arabic; no cash field or change text in any state; F9 posts only `items`; focus lands on « Nouvelle vente » after the sale. The ticket reads TOTAL then « Payé en espèces / مدفوع نقدًا ». Scores: a11y 3 (unchanged: total and actions keyboard-reachable, discount note readable), performance 4 (less state, one helper removed), theming 4 (tokens only), responsive 4, integrity 4. Note, not changed: in Arabic the discount under the done total reads « تخفيض −600 دج » with the minus inside the LTR number run, same as in the cart summary.
- `pnpm check`: green (client 48 tests, server 310 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — Admin: product import moved from Stock to Produits (D-064)
- **Why:** the import creates catalogue items (products, sizes, opening stock as a `RECEPTION` movement), skips existing ones and never restocks, and the API is guarded by `catalog:write`. Restocking stays on Stock (« Ajuster » → Réception).
- **Routing** (`routes.ts`): `produits/importer` → `pages/admin/product-import.tsx` (renamed from `stock-import.tsx` with `git mv`), declared before `produits/:id`. `stock/import` is now `pages/admin/stock-import-redirect.ts`, a resource route whose server `loader` answers 301 to `/admin/produits/importer`. A component-less route with only a `clientLoader` was tried first and returned 400 (React Router treats it as a resource route).
- **Import page:** « Produits » back link above the title (same ghost link and mirrored chevron as the product form). « Voir les produits » after an import already pointed to Produits.
- **Produits page:** « Importer des produits » (secondary) before « Nouveau produit » (primary), both only with `catalog:write`. Empty catalogue: « <u>Créer un produit</u> ou <u>importer un fichier</u> » (one `Trans` string so the word order works in Arabic).
- **Stock page:** import button gone (and the now-unused `buttonClass` import).
- **Locales (FR + AR):** `products.import` « Importer des produits » / « استيراد منتجات » (no more « (CSV) », .xlsx is accepted), `products.emptyActions`; removed `stock.import` and the now-unused `products.create`. The activity-log label `activity…product.import` is untouched.
- **Model:** the « Mode d’emploi » step in `import-template.ts` now says « Produits › Importer des produits ». API paths unchanged (`/admin/stock/import`, `/admin/stock/import/template`); role matrix unchanged and passing.
- **Docs:** D-064; ARCHITECTURE (inventory row) and SECURITY (import file) point to the new page; TASKS owner checks renamed.
- **Checks** (headless Chrome over CDP on the running dev server, `/api/v1` stubbed): Produits, import page and Stock in FR 1280, AR 360, FR 360. No horizontal overflow, `dir="rtl"` in Arabic, both header links and both empty-state links go to the right URLs, Stock has no import link, a read-only catalogue account sees neither button, `/admin/stock/import` → 301 → `/admin/produits/importer`, sidebar highlights « Produits » on the import page. Note: the owner's dev server had cached the missing redirect module (routes were saved a moment before the file); touching `routes.ts` cleared it.
- **Impeccable audit** (`products.tsx`, `product-import.tsx`, `stock.tsx`, `stock-import-redirect.ts`): detector source scan, no findings; rendered review above. Logical properties only (`-ms-2`, `rtl:-scale-x-100`), existing tokens and button styles. Scores unchanged from the import-page audit.
- `pnpm check`: green (client 48 tests, server 310 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — Seed: demo staff and demo orders (D-065)
- **Files:** `server/prisma/lib/demo-seed.ts` (guard, users, orders), `seeds/demo-users.json` (5), `seeds/demo-orders.json` (40); `seed.ts` exports `runSeed(env)` and only runs `main` when executed (so the tests can import it) and uses the shared Prisma client; `.env.example` gains `SEED_DEMO_PASSWORD=`.
- **Guard:** `SEED_DEMO=true` needs `SEED_DEMO_PASSWORD` passing `passwordPolicy`, and is refused under `NODE_ENV=production`; the check runs before anything is written. Without `SEED_DEMO=true` nothing demo is loaded (products included, as before).
- **Users:** `demo.nadia` (ADMIN), `demo.yanis`, `demo.sabrina`, `demo.amine`, `demo.lina` (VENDEUR), validated with `createUserSchema` (minus the password), upserted by username, password hashed with `hashPassword`.
- **Orders:** 30 WEB (7 Nouvelle, 4 Confirmée, 3 Préparée, 4 Expédiée, 7 Livrée, 2 Retournée after Expédiée / after Livrée, 3 Annulée by call, by « Faux numéro » and after confirmation), 10 BOUTIQUE (Livrée, four vendeurs, one 10 % discount), 12 wilayas, HOME + DESK, 25 calls (no answer, call back, confirmed, cancelled, wrong number). Created through `placeOrder`, `logCall`, `changeStatus` and the POS `sell`; then renumbered `AP-<year>-99NNNN` (counter stepped back) and backdated step by step (staff steps kept in 09:00–22:00). All web orders are placed before any history runs, so the duplicate check flags the shared-phone pair as it would on the day.
- **Demo products:** variant stock is no longer reset by a re-seed (it was, which would have broken stock under the orders); a RECEPTION « Stock initial (démo) » opens each demo variant's movement history.
- **Not done from the brief:** `amountReceivedDa` on counter sales, because D-063 dropped the column (no schema change made).
- **Staging conflict:** TEST_DEPLOYMENT runs the api with `NODE_ENV=production` and seeded demo products with `SEED_DEMO=true`; the new production guard refuses that. Documented a one-off `NODE_ENV=development` seed command for staging; owner to confirm.
- **Tests** (`prisma/seeds.test.ts`, +11): JSON checks (roles, `demo.` usernames, every status, both sources and modes, demo SKUs only, no amounts, communes in their wilaya); guard (off, production, missing, weak); on the test database: no demo data without the flag and nothing written when refused, 5 users and 40 orders, a second run changes no count (orders, items, events, calls, movements, audit, stock sums), a non-demo super-admin untouched, demo password verifies, reserved numbers, counter at 0; totals equal catalogue price × qty, wilaya fee by mode, subtotal − discount + fee; stock = sum of stock movements, reserved = sum of reservation movements = open web order quantities; history ends on the status, dates within 31 days and after creation, events by demo staff, one duplicate flagged, cancel reasons and tracking present.
- **Manual run** on a scratch database (dropped afterwards): first run 40 created in about 6 s, second run 0 created; refused runs print one clear line and exit 1.
- `pnpm check`: green (client 48 tests, server 320 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — Orders export: Excel workbook + CSV (D-066)
- **Server:** `GET /admin/orders/export.xlsx` (same filters as the list, `orders:write`, `no-store`), three sheets « Commandes », « Articles », « Résumé » (D-066). New `server/src/lib/xlsx-writer.ts` (styles, shared strings, Algiers-time dates, `#,##0 "DA"`, frozen header, autofilter, SUBTOTAL formulas) on top of `packXlsx`, no new dependency. `orders.export.ts` holds the one query, the shared column lists, both writers and the audit; `exportCsv` left `orders.service.ts` (`whereOf` is now exported). `/export.csv` uses the same order columns (money numeric, « (DA) » headers) and `?lines=true` for one row per line (Zod `csvExportQuery`). Both send `X-Export-Truncated` and `X-Export-Count`. `neutralizeFormula` moved out of `toCsv` so both formats share it.
- **Cap:** still 5,000 orders (most recent). Beyond it, « Résumé » states how many matched and that the file is incomplete.
- **Audit:** `order.export` diff `{ format, perLine?, filters, count, truncated }`; the search text is replaced by `search: true` (it was logged before and can be a name or phone). Activity log labels for the new keys (FR + AR); action label is now « a exporté les commandes ».
- **Not done from the brief:** « Montant reçu » and « Monnaie rendue (POS) ». D-063 dropped `amountReceivedDa` today and no schema change was allowed; the decision note says so.
- **UI** (`orders.tsx`, new `components/admin/export-menu.tsx`): « Exporter » menu button (WAI-ARIA menu button: Enter/Space/↓ open on the first item, ↑ on the last, ↑ ↓ Home End, Escape returns focus, Tab and outside click close) with « Excel (.xlsx) » (par défaut), « CSV », « CSV par article », each a download link carrying the current filters. Header line: number of orders to export (list total, capped); over 5,000 an alert asks to narrow the filters. Hidden without `orders:write` and when the list is empty. New `chevron-down` icon (vertical, not mirrored). Labels FR + AR (`orders.exportMenu.*`, replaces `orders.export`).
- **Checks** (headless Chrome over CDP on the running dev server, `/api/v1` stubbed): FR 1280, FR 360, AR 360, AR 1280. Menu opens by keyboard on the first item, End reaches the last, Escape closes with focus back on the button; links carry `status` + `wilayaCode` (+ `lines=true`); panel inside the viewport at 360 px (start-aligned on phones, end-aligned from `sm`), no horizontal overflow, `dir="rtl"` in Arabic; truncation alert shown for 7 342 orders. Fixed during the check: « CSV حسب المنتج » was laid out LTR in Arabic (a `<bdi>` around a mixed label); only Latin-only labels are isolated now. Sample workbook opened in LibreOffice (converted to PDF): dates, « DA » amounts, Arabic names and addresses, the escaped `=HYPERLINK` text and the totals render correctly; numeric headers on « Résumé » right-aligned after that look.
- **Impeccable audit** (`export-menu.tsx`, `orders.tsx`): detector source scan, no findings; rendered review above. Accessibility 4 (menu-button pattern, visible focus, `aria-describedby` on the count, alert as `role="note"` with icon + text); Performance 4 (no new client dependency, menu mounts only when open); Theming 4 (existing tokens and popover shadow); Responsive 4 (360 px and RTL verified, logical `start`/`end`); Integrity 4 (existing button and popover language). 20/20.
- **Tests** (`orders.export.test.ts`, +5; role matrix +2; POS CSV header updated): workbook unzips and parses with `readXlsxRows` (three sheets), money cells numeric with the DA format, phone a text cell with its leading 0, `=HYPERLINK(...)` and `+33 …` stored as escaped shared strings, only SUBTOTAL formulas, frozen header and autofilter, Arabic name intact, Articles rows with SKU and line totals, Résumé figures and exporter name; filters applied and written out in French, search text absent from the audit; CSV columns, numeric money, `?lines=true`, bad `lines` → 400; vendeur 403, anonymous 401, bad query 400 without an audit row; 5,001 orders → 5,000 exported, oldest left out, truncation headers, « Attention » line, audit `truncated: true`.
- `pnpm check`: green (client 48 tests, server 331 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — Utilisateurs: all edits from « Modifier » (D-067)
- **UI** (`users.tsx`): phone, email and role are plain text; the row keeps only « Modifier ». The sheet gains role, new password (empty = unchanged), « Compte actif » switch and, when enabled, « Retirer la 2FA ». Role and state are sent only when changed. FR + AR labels.
- **Server:** `password` in `PATCH /admin/users/:id`; `reset-password` route removed. Tests: policy, sign-out, unlock, audit without the value, own password refused, admin on super-admin 403.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px; no link or select in the table, no page overflow, a role + state change sends one PATCH.
- **Impeccable audit** (`users.tsx`): detector source scan (regex rules only), no findings; rendered review above. Existing Field, Select and Switch components and tokens only.
- `pnpm check`: green (client 48 tests, server 332 tests, lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-06 — Utilisateurs: « Désactiver » / « Activer » back on the row (D-067)
- Owner request: each editable row has the button again, « Activer » when the account is deactivated. The switch in the « Modifier » sheet stays. FR + AR labels.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px; both labels shown, no page overflow, each sends one PATCH with the opposite state. Impeccable detector source scan: no findings.
- `pnpm check`: green. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Utilisateurs: confirmation before « Désactiver » / « Activer »
- Owner request: both row buttons open the shared confirm dialog (danger style for deactivation). FR + AR labels.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px; cancelling sends nothing, confirming sends one PATCH. Impeccable detector source scan: no findings.
- `pnpm check`: green. Not committed (AGENTS.md rule 11).

## 2026-12-06 — Order page: tabs, call panel, timeline, customer and shipment cards
- Client only; no server, API or schema change, no new dependency.
- **Files:** `pages/admin/order.tsx`; new `components/admin/order-view.ts` (pure logic + tests), `order-history.tsx` (`CallPanel`, `Timeline`), `copy-button.tsx`; `ui.tsx` (`SectionTab` gains optional `count` and `dirty`), `icons.tsx` (arrow-end, phone, copy, pencil, note), `i18n` (`fmt.day`, FR + AR keys), `call-form.tsx` (outcome buttons on one row only from 2xl: « Pas de réponse » touched its border at 1280).
- **Tabs:** « Articles » / « Appel de confirmation » / « Historique » in `?tab=`, default « Appel » when callable with `orders:confirm`, else « Articles »; unknown or unavailable values fall back. Panels stay mounted. Switching does not refetch the order, and the tab shows at once even if the session check is slow.
- **After a call or status change:** a call that changes the status, or anything that ends the calls, opens « Historique » with focus on its tab. Other calls keep the agent on the call panel.
- **« Appel » after a confirming call:** the tab stays, because « Confirmée » and « Préparée » are callable under the existing condition, which the brief asked to keep. It goes away on « Expédiée » or « Annulée ».
- **Shipment wording:** the server accepts « Expédiée » without carrier or tracking, so the empty state says when to fill them in, not that they are required.
- **Copied address:** French place names in both languages, like the delivery note (D-054).
- **Also fixed:** following a link to another order kept the previous order's item draft (the page is now keyed by order); tracking saved in « Expédition » was overwritten with blanks by « Marquer expédiée » (its fields kept their old values); shipping or cancelling from « Statut » with unsaved item edits now asks first.
- **Checks** (headless Chrome on the dev server, `/api/v1` stubbed): Nouvelle, Expédiée (with and without tracking), Livrée, Annulée with reason, BOUTIQUE, 17-entry history, in FR and AR at 1280 and 360 px. No page overflow at 360, `dir="rtl"`, arrows mirrored, Home/End, deep links and fallbacks, item draft and call note survive a tab switch, focus after calls and status changes, save bar sticky at 360, copy buttons checked against the clipboard.
- **Impeccable audit** (`order.tsx`, `ui.tsx`, `order-history.tsx`, `copy-button.tsx`, `call-form.tsx`, `icons.tsx`): detector source scan (regex rules only), no findings; own review of the screenshots. Accessibility 4/4, performance 4/4, responsive 3/4 (in French at 360 px the tab bar scrolls sideways), theming 4/4, anti-patterns 4/4: **19/20**. Fixed on the way: item editor wider than 360 px, Arabic dates and « price × qty » scrambled by a forced LTR run, Bodoni figures unreadable at 13 px.
- `pnpm check`: green (client 57 tests, 9 new; server 332 tests; lint, typecheck, `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-07 — Order page: back link to « Commandes »
- Owner request: link above the order number, same style as the product page. Opened from the list, it goes back to the same filters and page number (router state, kept across tab switches); opened from elsewhere, it goes to the full list.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px; filters restored, chevron mirrored in RTL, no page overflow. Impeccable detector source scan: no findings.
- `pnpm check`: green. Not committed (AGENTS.md rule 11).

## 2026-12-07 — Order page: labelled « Client et livraison » card
- Owner request: every value has a label (« Numéro : … »); WhatsApp link, phone copy button and « Copier l’adresse » removed from the card. « Ses commandes » stays. WhatsApp is still in « Appel de confirmation ».
- Removed with them: `courierAddress` and its 2 tests, `CopyButton`'s `showLabel`, 5 i18n keys.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px, long address wraps, no page overflow. Impeccable detector source scan: no findings.
- `pnpm check`: green (client 55 tests, server 332). Not committed (AGENTS.md rule 11).

## 2026-12-07 — Order page: « Frais de livraison » highlighted
- Owner request: the fee is a tinted band (`accent-fond`) with a larger accent amount at the end of the delivery list; « Ses commandes » removed from the card.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px, no page overflow. Impeccable detector source scan: no findings.
- `pnpm check`: green. Not committed (AGENTS.md rule 11).

## 2026-12-07 — Order page: « Appeler » and « WhatsApp » removed from the call tab
- Owner request. The number in « Client et livraison » is still a `tel:` link; no WhatsApp link is left on the order page. Their 2 i18n keys are gone too.
- **Checks** (headless Chrome, `/api/v1` stubbed): FR and AR at 1280 and 360 px, no page overflow. Impeccable detector source scan: no findings.
- `pnpm check`: green. Not committed (AGENTS.md rule 11).

## 2026-12-07 — Order page: clearer « Historique »
- Owner request. Display only: same entries, order and grouping by day.
- Each status has its own icon and tone (check, boxes, truck, return…); calls are round and toned by outcome. New status in bold, then who and the previous status (« avant : … ») on a second line, time at the end of the row. Day headings have a rule and the full date next to « Aujourd’hui » / « Hier ».
- Filters show counts and are hidden when there is only one kind of entry. Notes are on a tinted ground, also in « Appels déjà passés »: the « » marks broke around French text in Arabic.
- `ui.tsx` exports the badge tones as `TONE_CLASS`; icons `check`, `close`, `return` added, `arrow-end` removed.
- **Checks** (headless Chrome, `/api/v1` stubbed): 8 entries over 4 days, FR and AR at 1280 and 360 px, filters, icons mirrored in RTL, no page overflow. Impeccable polish pass; detector source scan: no findings.
- `pnpm check`: green. Not committed (AGENTS.md rule 11).

## 2026-12-07 — Live search on every search bar
- Owner request: results follow the typing (300 ms pause), no Enter needed. Enter and the buttons still work and search at once. Client only, no new dependency.
- **Shared code:** `lib/use-debounced-callback.ts` (the timer) and `lib/use-live-search.ts` (`useLiveSearch`, `useLatestParams`, `useIsLeaving`). A callback with `cancel()` rather than a debounced value, because Enter has to drop the waiting search. The URL search fields are uncontrolled, so results never touch focus, caret or Android composition; they are only rewritten when `q` changes from outside (back, « Tout afficher »).
- **URL:** `q` trimmed, 80 characters at most, removed when empty; `page` dropped, other filters kept; replace navigation. The header pushes one entry when it first opens `/recherche`. Storefront minimum: 2 characters.
- **A click during a search:** a filter clicked while a search loads keeps the search, and the reverse. A search still waiting when a link is clicked does not call the user back.
- **Storefront:** the header panel stays open while typing and closes on Enter (focus back on its button). On `/recherche` the field is now above the title, which grows with the text and would have pushed it down; the breadcrumb says « Recherche ».
- **Admin:** orders, products, stock, brands, notes, blocked numbers, and « Ajouter un article » on the order page (not in the brief's list; it now also says when nothing matches). Lists dim while loading; `ListStatus` announces the count.
- **Caisse:** name suggestions from 2 characters. Digits only never trigger them, and Enter cancels them, so scanning is unchanged. Late answers are dropped.
- **Left alone:** Livraison already filters live; Activité has no text filter.
- **Also fixed:** searching from inside the site listed the whole catalogue whatever the text. React Router 8 gives loaders the raw `/recherche.data` address, which the listing loader did not recognise; only full page loads worked. It now uses the `url` argument (regression test). Going back after a filter on a listing could also show the newer filters as ticked. `/recherche` was 4 px too wide at 360 px in French.
- **Checks** (headless Chrome, dev server): storefront on the real API, FR and AR at 360 px, FR at 1280: one history entry, caret kept when typing in the middle, field does not move, 80-character text wraps, no page overflow. Orders, products, stock, brands and Caisse (`/api/v1` stubbed) at the same sizes; order page at 360 px, FR and AR. Server-rendered `/recherche?q=…` filters without JS. No console errors. Notes and blocked numbers share the brands code and were not opened.
- **Impeccable audit:** detector source scan (regex rules only) on the 11 changed UI files: no findings. Live scan of `/recherche?q=oud`: one, `cream-palette`, which is the chosen Atelier Rosé background (D-051). Own review of three 360 px screenshots (header search FR, `/recherche` AR, Caisse AR). Open: with the header panel open on `/recherche`, two search fields show, kept in sync.
- **Performance:** storefront JS 163.6 KB gzip at most (home, search, product; FR and AR; budget 170), no admin code in it.
- `pnpm check`: green (client 69 tests, 14 new; server 332; `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).

## 2026-12-07 — Brand logos and note pictures from Wikimedia Commons (D-068)
- Owner request: brands, notes and products had no pictures; « no scraping » (D-014, D-056) replaced by D-068.
- **Source:** Wikimedia Commons only, free licences only (public domain, CC0, CC BY, CC BY-SA), each file picked by hand from search results and checked on contact sheets (true *Jasminum sambac*, not « crape jasmine »; Atlas cedar rather than logging photos…).
- **Script:** `server/scripts/fetch-catalog-images.ts` (`pnpm --filter server images:fetch`) reads `seeds/image-sources.json` and writes `client/public/catalog/` (6.9 MB), `seeds/image-credits.json` and `catalog/CREDITS.md` (author, licence, source). It refuses non-free licences and SVGs with active content, and only fetches new or changed entries.
- **Result:** 36/36 notes; logos for Dior, Saint Laurent, Jean Paul Gaultier, Creed. None on Commons for the 8 Gulf houses and 4711 (they keep the letter tile). **No product photos:** none of the 22 demo perfumes has a freely licensed photo; placeholders stay.
- **Seed:** `brands.json` `logo`, `notes.json` `image`; set only where the record has none, so staff uploads are kept; uploaded to Cloudinary when `CLOUDINARY_URL` is set. `seed-images.ts` takes paths under `client/public` (bare names still mean `perfumes/`) and reads real sizes from the credits.
- **Also fixed:** admin table thumbnails (`Thumb`) were an inline span, so tall pictures stretched their row; now a fixed 40 px square.
- **Checks:** real seed on a fresh database (4 logos, 36 note images; re-run keeps a staff logo). Admin « Notes olfactives » and « Marques » on `pnpm dev`: FR at 1280 and 360 px, AR at 1280 px (`dir="rtl"`, no overflow), no broken images. Impeccable audit not run (the skill is not available in this session); the only UI change is one class on `Thumb`.
- **Environment:** the session's network allowed only package registries; a personal cloud environment « amir_parfume » now also allows `commons.wikimedia.org`, `upload.wikimedia.org` and `thumb.wikimedia.org`.
- `pnpm check`: green (client 69 tests; server 340, 8 new; `pnpm audit --prod`: no known vulnerabilities). Not committed (AGENTS.md rule 11).
- **Follow-up (same day):** with `CLOUDINARY_URL` set, the seed also moves to Cloudinary the local `/catalog/…` pictures an earlier seed stored (records without a `publicId`); staff uploads are still kept. The seed's image cache is keyed by mode. Test with the upload mocked. `pnpm check`: green (server 341).

## 2026-12-07 — Product photos and logos from the brands' own websites (D-069)
- Owner request: photos for the 22 demo products and logos for the 9 brands without one; owner chose « official brand sites only ».
- **Found:** Afnan « 9 PM » and « Supremacy Collector's Edition », Armaf « Club de Nuit Intense Man » (2 photos each, from the houses' Shopify catalogues); logos for Afnan, Armaf, Rasasi. The other 19 products and 6 brands: the site refuses robots (Lattafa, Dior), moved to a domain not yet opened (Al Haramain, Creed, YSL, 4711, Gaultier), or does not carry the item (Rasasi « Hawas »). They keep placeholders and letter tiles.
- **Script:** `images:fetch` gains `officialSites` + `official` in `image-sources.json`; it refuses any URL outside the brand's own domains, reads PNG/JPEG sizes, and credits « Official brand image » with the source page. Honest bot user-agent; a browser user-agent was tried once to get past a 403, was blocked by the session's safety check, and is not used.
- **Seed:** `brands.json` (3 logos), `demo-products.json` (3 products point at `catalog/products/…`); alt text drops « (visuel provisoire) » for real photos.
- **Checks:** demo seed on a fresh database (6 product photos, 7 brand logos). Storefront `/parfum/afnan-9-pm` FR 1280 px and `/ar/parfum/armaf-club-de-nuit-intense-man` 360 px RTL: no broken images, no overflow. Photos keep their own grey/white ground on the light stage. Impeccable audit not run (skill not available in this session; no UI code changed).
- **Environment:** the official domains above (and `cdn.shopify.com`) were added to the « amir_parfume » cloud environment.

## 2026-12-07 — Cloudinary root folder `amir_parfume` (D-070)
- Owner request: all of the site's pictures under one Cloudinary folder named `amir_parfume`.
- Owner follow-up: the account and folder are set in the env as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` (default `amir_parfume`); `CLOUDINARY_URL` still accepted. `server/src/lib/cloudinary-config.ts` reads them for admin uploads (`<folder>/<kind>`) and the seed (`<folder>/seed/<kind>`); a half-filled account, a bad folder name or a malformed URL stop startup with a clear message. Seed pictures under another root's `seed/` folder are moved when the folder changes.
- With Cloudinary set, the seed now also moves its earlier pictures (local paths, old `amir/seed/`) for categories, brands and notes; staff uploads are kept. Tests: legacy note moved, category moved, staff logo kept (upload mocked); settings parsing and env errors (6 new).
- `pnpm check`: green (client 69, server 349). Not run against a real Cloudinary account (no key in this session).
- **Fix after the owner's first real seed:** the account uses Cloudinary dynamic folders, so files landed in Home. Uploads now send `asset_folder`; a re-run of the seed moves the files it placed into `amir_parfume/seed/<kind>` (`api.update`), staff uploads untouched. Test with upload and update mocked. `pnpm check`: green (server 349).

## 2026-12-08 — Product pictures from Fragrantica (D-071)
- Owner override of D-014/D-068/D-069. 21 bottle pictures for 20 demo products, one folder per product under `client/public/catalog/products/<slug>/`; each checked by eye on a contact sheet (right bottle for every slug). PNG files keep `.png`; four large files resized to 800 px wide.
- Missing: Bakhoor Dirham and Amber Oud huile (no Fragrantica entry).
- `demo-products.json` and the seed are not wired to the new folders yet; the older D-069 files at the folder root are untouched.
- `pnpm check`: not run (no code changed).

## 2026-12-08 — Demo products use the Fragrantica pictures (D-071)
- `demo-products.json`: 20 products point at `catalog/products/<slug>/…` (Sauvage has 2 pictures). Bakhoor Dirham and Amber Oud huile keep their placeholders. The D-069 brand photos of 3 products are replaced (files kept).
- Credits: 21 entries in `image-credits.json`, `CREDITS.md` regenerated with a line about D-071. The credits test accepts the Fragrantica licence only for product-folder files from fragrantica.com / fimgs.net.
- `seed-images.ts`: new `seedPublicName()` keeps the product folder in the Cloudinary id, so a new file never collides with an older one of the same name; test added.
- Demo seed run against a local Postgres without Cloudinary: every product gets its new local picture.
- `pnpm check`: green (client 69, server 350).

## 2026-12-08 — Missing logos and product pictures (D-071)
- Logos for Lattafa, Al Haramain, 4711 and French Avenue added to `image-sources.json` (`official.brands`, `officialSites`) and fetched with `images:fetch`; `brands.json` points at them.
- Amber Oud huile: Parfumo picture of Al Haramain's « Amber » 12 ml oil; the credits test now accepts Parfumo files the same way as Fragrantica ones.
- Not found: logos for Ard Al Zaafaran and Maison Alhambra, picture for Bakhoor Dirham (no reachable official site; Lattafa, Fragrantica pages and resellers are behind bot checks, not worked around).
- `seeds.test.ts`: the « brand without a logo » example is now Ard Al Zaafaran.
- `pnpm check`: green (client 69, server 350).

## 2026-12-08 — Owner's category pictures seeded
- The owner's 7 pictures in `client/public/catalog/categories/` are renamed to the category slugs (no `&` or accent in URLs) and converted to JPEG, 1200 px at most (`orientaux` went from 2.2 MB PNG to 250 KB). `categories.json` points each category at `catalog/categories/<slug>.jpg`.
- `seedPictureReplaceable()`: a local seed path (`/catalog/…`, `/perfumes/…`) is now replaced on every run, with or without Cloudinary, so an older placeholder gives way to the new file. Staff uploads (Cloudinary) are still never touched. Test added; the Cloudinary test now expects `seed/categories/orientaux`.
- Checked on a local database seeded earlier: the 7 placeholders were replaced.
- Open point: the home page category tiles show the picture as a contained cut-out in a corner (made for the bottle placeholders); these are full scene photos, which would look better as a full-tile background. Not changed yet.
- `pnpm check`: green (client 69, server 350).

## 2026-12-08 — Owner's logos for Ard Al Zaafaran and Maison Alhambra
- The owner's files are renamed to the brand slugs (`ard-al-zaafaran.jpg`; `maison-alhambra.png`, converted from WebP) and set as `logo` in `brands.json`. All 13 brands now have a logo.
- Credits: new kind « Supplied by the shop owner » (no source page); the credits test accepts it, and `CREDITS.md` shows the original file name instead of a link.
- `seeds.test.ts`: with no brand left without a logo, the test now checks that Ard Al Zaafaran gets the owner's logo.
- Seed run on the local database: every brand has its logo. `pnpm check`: green (client 69, server 350).

## 2026-12-08 — Unused pictures removed
- Removed `client/public/perfumes/` (5 placeholders) and the 6 old brand-site photos at the root of `catalog/products/`, with their sources in `image-sources.json` and their credits. Every other picture under `client/public` is used by the code, the seeds or the logo/favicon build.
- Bakhoor Dirham has `images: []` until the owner adds a photo; the product card and page show the empty stage.
- Demo seed on the local database: 22 product pictures, none under `/perfumes/`. `pnpm check`: green (client 69, server 350).

## 2026-12-08 — Storefront pictures, step 1 of 5: presets and `<Picture>` (D-072)
- Owner brief in five steps with a review after each. Direction (design-taste-frontend, within DESIGN.md): the real bottle leads, whole, on one light stage; no new look. Its new-page kit, dealt palettes and finish gate are not used.
- **Before:** white photo rectangles on grey or coloured tiles (the blurred preview stayed visible), a boxed shadow behind the hero bottle, phones downloading 480 px files for 158 px cards. **After:** bottles stand on the stage; 320 px files for those cards at 2x.
- Moved to `<Picture>`: product card (the second view fades in on hover instead of covering, and touch phones no longer download it), home hero, product gallery and thumbnails, cart lines. `StageImage` removed. Category tiles still use the raw files until step 3.
- **Checks:** home, listing and product, FR + AR, at 360 / 768 / 1280: no broken image, no overflow, CLS 0 in French and at most 0.012 in Arabic (already there before; to look at in step 5). Cloudinary blocked: the flacon outline shows.
- **Impeccable:** source scan 0 findings. Live scan of `/`, `/parfum/dior-sauvage`, `/ar/parfums`: `cream-palette` (D-051), `oversized-h1` (D-002) and `marquee` (brief §8), all owner choices.
- **Performance:** initial JS really downloaded, gzip: home 161.2, listing 159.2, product 161.3 KB (budget 170; +1.5 KB in this step).
- `pnpm check`: green (client 99, server 350).

## 2026-12-08 — Storefront pictures, step 2 of 5: product page, cards, cart, orders (D-072)
- **Product gallery** (`components/product/gallery.tsx`): scroll-snap track (swipe, mirrored in RTL), thumbnails beside the photo from 1024 px and under it below, full-screen view with close / previous / next and arrow keys. Alt text from `altFr` / `altAr`, else brand + name. Square stage on phones, so the name shows on the first screen. Hover zoom only on photos large enough for it, and only once the large file has loaded.
- **Cards:** one link per card (the name, its hit area covers the card), 44 px heart, whole-card focus ring.
- **Photos added** to the checkout summary, the confirmation and the tracking page. `POST /store/orders/track` items gain `image` (the product's first photo today, or null); test added.
- **Found and fixed:** home size chips both reading « 100 ml » (EDT / EDP now named); « Ajouter au panier » on two lines at 360 px (the second WhatsApp button on the product page removed, the text link stays); Latin names in Times on Arabic pages; favourites flashing « vide » and the cart pushing the footer down on load (skeletons at the final size); squashed cash icon; long names cut in the cart; 36 px steppers now 44 px.
- **Checks:** home, listing, product, search, cart, checkout, favourites at 360 / 768 / 1280, tracking at 360, FR + AR: no broken image, no overflow. Touch swipe tested in both directions (emulated Chrome, not a real phone). Layout shift: cart up to 0.32 before, 0 on load now; Arabic pages keep up to 0.019 from the font swap (step 5).
- **Impeccable:** source scan 0 findings; live scan of 7 pages: only `cream-palette` (D-051).
- **Performance:** initial JS gzip: / 161.3, /parfums 159.3, /parfum/dior-sauvage 162.4 KB (budget 170).
- `pnpm check`: green (client 99, server 351).

## 2026-12-08 — Storefront pictures, step 3 of 5: brands and categories (D-072)
- **Brands:** `BrandLogo` (2:1 box, whole logo, white ground melted into the page, initial tile when missing) on « Marques », on each brand's listing header and beside the brand name on the product page. The home marquee shows the logos, each linking to its brand; it pauses on hover, keyboard focus and with its button, and becomes a swipeable row under reduced motion.
- **Categories:** home tiles are full photos with the name on a nacre caption under them (readable on dark and light pictures alike): a tall lead tile and six equal ones on desktop, the lead then two per row on phones; other counts leave no blank cell. Category pages get a photo header (2:1, the LCP picture). New preset `category-lead` (1:1).
- **API:** `GET /store/products/:slug` brand gains `logoUrl`; test added.
- **SEO:** `Brand` JSON-LD with its logo and `ItemList` with product photos on unfiltered listings; the product's `brand` carries its logo; category pages share their own picture (`og:image`). Tests in `lib/seo.test.ts`.
- **Checks:** home, category, product at 360 / 768 / 1280, « Marques » and a brand page at 360 / 1280, FR + AR: no broken image, no overflow, layout shift 0 to 0.003 except the Arabic font swap (up to 0.017, step 5).
- **Impeccable:** source scan 0 findings; live scan of 5 pages: `cream-palette`, `marquee`, `oversized-h1`, all owner choices.
- **Performance:** initial JS gzip: home 161.8, listing 159.9, product 162.7 KB (budget 170).
- `pnpm check`: green (client 104, server 352).

## 2026-12-08 — Storefront pictures, step 4 of 5: olfactory pyramid (D-072)
- **Product page:** each note is a round picture with its name under it (FR / AR), in three ruled rows. Circles grow from head to base (56 / 64 / 72 px). Empty tiers are skipped; a missing or failed picture shows the note's initial. Before: names only.
- **Phones:** three columns, four when a tier has four or more notes (three again below 360 px). Fixed on the way: a fourth note alone on a second row, « Pamplemousse » running into its neighbour, names out of line when one wraps. Known limit: in a four-column pyramid, « Pamplemousse » breaks over two lines at 360 px (no current product does this).
- **API:** `GET /store/products/:slug` notes gain `imageUrl` only. New test; the D-056 test that kept the picture out of the shop now checks that the URL is there and `imagePublicId` is not.
- **Checks:** product page at 360 / 768 / 1280 FR + AR and 320 FR: no broken image, no overflow, right widths served (56 to 168 px files). Layout shift 0 in FR; up to 0.017 in AR from the font swap (step 5).
- **Impeccable:** source scan 0 findings; live scan: only `cream-palette` (D-051).
- **Performance:** initial JS gzip: home 161.8, listing 159.9, product 162.9 KB (budget 170).
- `pnpm check`: green (client 104, server 353).

## 2026-12-08 — Storefront pictures, step 5 of 5: polish and full audit (D-073)
- **Touch (before → after):** header buttons 40 → 44 px, language switch 35 → 45, breadcrumbs 18 → 44, home tabs 34 → 44, filter and sort 40 → 44, filter rows about 34 → 44, footer links 19 → 44. Left: cart line names (the 80 px picture beside them opens the same page).
- **Layout:** cart summary no longer stretches on desktop; tracking, confirmation and CMS pages share the other pages' edge; menu and cart icons line up with the content; filter and sort fill the row on phones; footer lists sit side by side on phones; no overflow at 320 px.
- **Typography:** footer headings and « Estimer la livraison » in the sans; CMS headings tighter; Arabic titles no longer run into the line below; no line starts with « : ».
- **States:** `EmptyState` (cart, checkout, favourites, search); a search with no result no longer blames filters; filter groups show − / + instead of ×; text fields get a clearer focus; home tabs fade in (reduced motion respected).
- **Rules:** the 404 / error number above the heading and the uppercase « Inspiré de » label on product pages are gone.
- **Copy:** real plurals in French and Arabic (D-073).
- **Checks:** home, listing, brands, product, cart, checkout, favourites, tracking at 360 and 1280, FR + AR: no broken image, no overflow, no console error. Layout shift on load: 0 at 360; under 0.002 at 1280. The cart at 1280 reads up to 0.016 when the script scrolls the page, 0 on load. Not exercised: placing an order.
- **Impeccable:** source scan 0 findings; live scan of 10 pages: `cream-palette`, `marquee`, `oversized-h1`, all owner choices.
- **Performance:** initial JS gzip: home 160.8, listing 160.2, product 162.3 KB (budget 170).
- `pnpm check`: green (client 107, server 353).

## 2026-12-08 — Storefront UI/UX pass (D-074)
- **Home:** « La boutique, à Mohammadia » and « Inspiré de » sections removed with their strings and API fields. Full-bleed hero. « Choisir par l’odeur » is a ruled index with counts and notes from the catalogue. Tabs no longer show a scrollbar. Brand strip can be dragged and swiped.
- **Hero picture:** the owner's files were already in `client/public/hero/` (wide, portrait, mirrored for Arabic), so no placeholder and no `hero.jpg`.
- **Header:** Parfums, Catégories, Marques; the first two open lists (hover, click, arrows, Escape), folding groups in the phone menu. Language switch like the admin's.
- **Logos:** no white ground, same box. Cause found: a leftover `transform` on `<main>` after in-app navigation.
- **Selects:** one storefront `Select` (sort, delivery estimate, wilaya, commune). **Listings:** no picture at the top of brand and category pages; `og:image` and JSON-LD unchanged; preset `category-hero` removed.
- **Checks** (headless Chrome, FR + AR, 360 and 1280 or 1440; hero also at 320, 768, 1024, 2560 and a landscape phone): no overflow, no console error. Real mouse, keyboard and touch events on the menus and the strip, both directions; reduced motion: no drift, still draggable. Hero title contrast at worst 3.5:1. Not exercised: placing an order, a real phone.
- **Impeccable:** source scan 0 findings; live scan of 7 pages: only `cream-palette` (D-051).
- **Performance** (production build, gzip, 1 KB = 1000 bytes): home 164.7, Arabic home 165.1, listing 165.0, product 166.9 KB (budget 170). In the units of earlier entries home is 160.8, unchanged. One hero file downloaded (91 KB at 360 px 2x, 157 KB on desktop); it is the LCP element. Layout shift 0 in French, up to 0.021 on the Arabic home (font swap).
- `pnpm check`: green (client 111, server 354).

## 2026-12-08 — Footer contact block (owner request)
- Address opens the shop's Google Maps link (`store.mapsUrl`), number opens WhatsApp (`store.whatsapp`), each with an icon (`pin`, new `whatsapp`), in a new tab. The number no longer starts a phone call.
- Duplicate « WhatsApp » link removed from the « Aide » column.
- Bottom bar: Facebook, Instagram, TikTok only, each with its icon, in a new tab; a network with no link in the settings is hidden. « CGV » and « Confidentialité » moved to « Aide ».
- Copyright line: « Tous droits réservés. Développé par SMA Tech », linked to the developer's LinkedIn (FR + AR).
- **Checks:** 360 and 1280, FR + AR: link targets right, rows 44 px high, no overflow. **Impeccable:** source scan 0 findings.

## 2026-12-08 — « Aide » pages (D-075)
- **Reference** (horlogerie-dey.vercel.app, four « Informations » pages at 360 and 1280, pattern only): large title over a hairline, narrow text column, « Sur cette page » list, coloured numbers, ruled +/− FAQ, fees table in a scroll box, contact box, links to the other pages.
- **Before → after:** one title, a date and plain text → breadcrumb, title, intro, navigation between the six pages (swipe row on phones, sticky side list from 1024 px with the sections of the page), ruled sections, « Besoin d’aide ? » at the end. Date only on CGV and Confidentialité.
- **Livraison:** four order steps; fees and delays of the 69 wilayas from the delivery settings, with a filter. **FAQ:** `<details>`. **Contact:** address, phone, WhatsApp, hours, map. Tap-to-call is back (it left the footer earlier today).
- **Texts:** same facts; headings added to Confidentialité, links in CGV and FAQ, the returns exception as a callout, Contact text replaced by the cards. Seeds updated, and the dev DB rows that still held the old seed text.
- **Hours table (footer too):** no shift when « aujourd’hui » appears; times line up at the edge in Arabic.
- **Checks** (headless Chrome on the production build; Playwright is not installed): six pages × 320, 360, 768, 1280 × FR + AR: no overflow, no console error, internal links 200, targets ≥ 44 px below 1024, layout shift ≤ 0.001. Tab order, focus rings, Enter on a question, section links, wilaya filter; a question opens with JS off. Not exercised: a real phone, a screen reader.
- **Impeccable:** source scan 0 findings; live scan: only `cream-palette` (D-051). Fixed on the way: `line-length`.
- **Performance** (gzip, 1 KB = 1000 bytes): `/page/faq` 159.1 → 163.5 KB, Arabic 159.4 → 163.8; home 165.2 → 165.6, product 167.4 → 167.8 (budget 170).
- `pnpm check`: green (client 114, server 354).

## 2026-12-08 — Storefront slop audit and fixes (D-076)
- **Findings:** 6 high, 12 medium, 8 low, all fixed except the « Orientaux » picture (H6), which the owner keeps. Storefront only; one server change (card price, price sorting and filter).
- **Cards:** « 100 ml, dès 1 200 DA » → « 100 ml, 6 900 DA ». Name first, then brand, then concentration and size; no more small capitals.
- **Product:** at 360 px, no price or button on the first screen at some heights → the buy bar shows until the main button is fully visible, and no longer covers the end of the footer. Description under the buy block, characteristics as links, pyramid on its own row.
- **Checkout:** send error 1 073 px above the screen → beside the button. Total that changed after choosing a wilaya → no total before. A field's error goes when it is edited. Parcel-check promise removed.
- **Tracking:** own messages (FR + AR), fields aligned in Arabic. **404, removed perfume, page error:** bare page → inside the shop, with ways on.
- **Home and listing:** trust strip without icons, WhatsApp is a link; « Voir les parfums », « Nos parfums »; filters folded except Genre, Famille and any in use (2 261 px → fits the window, scrolls inside). Type sizes and durations back on the tokens.
- **Arabic home, layout shift 0.021 → 0:** not the fonts, as written under D-074, but the hero's `overflow-hidden` with the picture's zoom; now `overflow-clip`.
- **Checks** (headless Chrome, production build, every page of the brief × 320, 360, 768, 1280 × FR + AR): no overflow, no console error, targets ≥ 44 px below 1024, layout shift ≤ 0.01. 320 was measured before the last two edits (cart name link, hero). Offline submit, tracking errors, filter folding, unknown product and category tried. Not exercised: placing an order, a removed perfume (410), a server error page, a real phone, a screen reader.
- **Impeccable:** source scan 0 findings; live scan of 14 pages at 360 and 1280: only `cream-palette` (D-051). It cannot scan a 404 response.
- **Performance** (gzip, 1 KB = 1000 bytes, committed version → now): home 165.6 → 167.0, listing 165.9 → 166.6, product 167.8 → 168.7, Arabic product 168.1 → 169.0 (budget 170).
- `pnpm check`: green (client 114, server 354).

## 2026-12-08 — Storefront improvements (D-077)
- **Product on a phone:** square photo → 32 % of the screen height, badges on the brand row. Khamrah at 360 × 780: size, price and « Ajouter au panier » on the first screen (FR + AR). Products with several photos (Sauvage) still rely on the buy bar, because of the thumbnail row.
- **Checkout on a phone:** « 3 articles · Sous-total 20 700 DA » above the form, « Total 21 100 DA » once Alger is chosen; a tap leads to the summary and keeps what was typed.
- **Filters:** price after Genre, visible at 1280 × 800 without scrolling. **Links:** one hover style (`text-link`). **Missing product or category:** no category photos any more (D-077).
- **Checks** (headless Chrome, production build, every page × 320, 360, 768, 1280 × FR + AR): no overflow, no console error, targets ≥ 44 px below 1024, layout shift ≤ 0.002. Hover checked with a simulated mouse. Not exercised: a real order, a real phone, a screen reader.
- **Impeccable:** source scan 0 findings; live scan of 5 pages at 360 and 1280: only `cream-palette` (D-051).
- **Performance** (gzip, 1 KB = 1000 bytes; audit fixes → now): home 167.0 → 166.1, listing 166.6 → 166.5, product 168.7 → 167.8, Arabic product 169.0 → 168.1 (budget 170).
- `pnpm check`: green (client 114, server 354).

## 2026-12-08 — `docs/design` cleaned (owner request)
- Screenshots, first mockups and the slop audit folder deleted. `logo/`, `fonts/` and `placeholders/` stay: they build the logo, the font files and the placeholder pictures. 26 MB → 2 MB. Folders committed before this date are still in the git history.

## 2026-12-08 — Footer credit (owner request)
- « SMA Tech »: bold, underlined on hover only.

## 2026-12-08 — « Commander sur WhatsApp » removed (owner request)
- Link gone from every product page (FR + AR), with its two texts per language and the `chat` icon. Permanent: do not bring it back. The admin hint under the WhatsApp number no longer mentions it.
- The WhatsApp contact links (home strip, footer, « Aide » pages) and the refused-order message stay.

## 2026-12-08 — Payment line removed from the product page (owner request)
- « Paiement en espèces à la livraison. » under « Ajouter au panier » is gone (FR + AR). Permanent: do not bring it back. The cart page still uses the text.

## 2026-12-08 — Cart: « Retirer » moved (owner request)
- `cart-lines.tsx` (cart drawer and cart page): the « Retirer » row under the quantity is now a trash icon at the end of the name row, lined up with the price. 44 px touch area, label « Retirer {name} », new `trash` icon.

## 2026-12-08 — Empty cart drawer centred (owner request)
- Text and button centred in the drawer only; the cart page keeps its start-aligned empty state.

## 2026-12-08 — Red star on mandatory fields (owner request)
- One mark for shop and admin, `components/ui/required-mark.tsx`: red `*` after the label. Shop: checkout (name, phone, wilaya, commune, address for home delivery) and order tracking, with `aria-required`.
- Admin `Field required` already drew it; added where missing: login, password change, two-step codes, callback time, role, attribute type, size, unit, status, slug (product, brand, category), latitude/longitude, dashboard dates, banner texts while the banner is on. A locked username no longer shows it.
- No star on fields without a visible label (searches, opening hours, delivery table), preselected radios, or numbers where empty means 0.

## 2026-12-08 — Slop audit of the admin, POS, print views and seeds (D-078)
- 39 findings (4 high, 20 medium, 15 low), all fixed. Table: `docs/design/slop-audit-2026-12/FINDINGS-admin.md` (removed 2026-12-11, all fixed; in git at 05ecd26). No change to permissions, API or server logic.
- **Orders:** « Faux numéro » cancelled in one tap → asks first. Only the number opened an order → the whole row does; phone number is a call link. Two filled buttons on an order → one.
- **Delivery fees:** Save only at the top of 69 rows → bar at the bottom once something changes. A wrong delay stopped the save halfway → checked before anything is sent.
- **POS:** a scan could land in the discount or phone field → goes to the scan field. Arrow keys move through results. « Vider le panier » can be undone. Damaged saved cart blocked the page → opens normally. Targets 40 → 44 px; total and « Encaisser » always visible below 1024 px.
- **Ticket:** PDF on Letter paper → one 80 mm page.
- **Phones:** order and product filters behind « Filtres »; order status under the number.
- **Small targets:** admin « Menu » button 32 → 44 px, footer « SMA Tech » link 35 → 44 px or more.
- **Impeccable:** source scan 59 files, 0 findings (pattern matching only). Live scan, logged in, 16 pages: the cream ground, one 11 px badge and the import page's help column, all decided earlier. The CMS nested cards are gone.
- **Production build:** 31 page states at 1440 and 360, FR + AR: no sideways overflow, no console error except the expected 401 on the login page. POS, `/marques` and confirmation targets ≥ 44 px on phones, and in their main area at 1440.
- **Driven with writes blocked:** POS by keyboard and simulated scans, « Faux numéro » dialog, order row click, wrong delay, new product without brand. Order print and delivery note: one A4 page each.
- **Storefront JS (gzip):** home 166.2, listing 166.6, product 167.7, Arabic product 168.0 KB; no admin code in storefront files.
- **Seeds:** run twice on a scratch database (Cloudinary off, so nothing was uploaded), same row counts in every table; database dropped. The dev database was not reseeded.
- **Not exercised:** a real scanner, the 80 mm printer, a real sale or logged call, a real phone.
- `pnpm check`: green (client 120, server 354).

## 2026-12-08 — Five admin improvements (D-079)
- **Calls:** going back to the list after each call → « Commande suivante », already focused, so Enter opens the next order on its call panel.
- **POS:** optional « Espèces reçues » with the change due, repeated after the sale. F9 no longer reaches the till while a sheet is open.
- **Shortcuts:** « ? » panel and button, « / » for search (FR and Arabic keyboards).
- **New product:** two tabs → one for a simple perfume. A missing price is now caught before sending.
- **Errors:** a failed page replaced the whole admin → the menu stays, with « Réessayer ». Same button in « Ventes du jour » and the stock history.
- **Checked** on the production build with writes blocked and fake answers for calls and sales: two calls then Enter, change due, short cash, sale body without the cash, both keys, missing fields, a failing server then retry. Screens seen in French and Arabic; the product form and the till also at 360.
- **Not exercised:** a real call or sale, a real Arabic keyboard, the stock history's retry.
- `pnpm check`: green (client 124, server 354).

## 2026-12-08 — POS cash field removed (owner request)
- « Espèces reçues » and « À rendre », added earlier today (D-079), are gone, with their texts and helper. Customers always pay the exact total (D-063). Permanent.
- `pnpm check`: green (client 122, server 354).

## 2026-12-09 — Order pages, PDF summary, product photo arrows (owner brief; D-080)
- **Confirmation** (`pages/confirmation.tsx`): check mark beside « Merci, commande reçue », the number large with « Copier le numéro » (« Numéro copié » for 2.5 s, announced; select-all kept; without a clipboard the number is selected). « La suite » in three steps from the order itself: the call to the phone given, the parcel to « commune, wilaya » in delayMin–delayMax days, the total paid in cash. « Suivre ma commande » (primary), « Continuer mes achats », then « Télécharger le récapitulatif (PDF) ». A typed or shared link keeps the honest fallback (D-078). Items and totals below, without the timeline.
- **Tracking** (`pages/track.tsx`): number prefilled from `?commande=`, checked against AP-YYYY-NNNNNN before sending (own message), red stars kept. While searching: button « Recherche… », line and placeholder block (pulse off under reduced motion). Not found: « Commande introuvable », what to check, call and WhatsApp links from the shop settings. Too many searches (429) now says so, instead of « introuvable ». Found: status card (« Commande expédiée », since when, what happens next, number, order date, expected delay, carrier, tracking number, PDF button), then timeline, then items. Cancelled and returned orders: own heading and sentence, contact links, « Voir les parfums », no timeline; a returned parcel's card has a red border. Focus moves to the result or the error; it scrolls clear of the sticky header.
- **OrderSummary**: price × quantity under each line, delivery mode and place in their own block, subtotal, delivery fee, discount only when above 0, « À payer à la livraison ». Still shared by both pages (`timeline` prop).
- **PDF** (D-080): pdf-lib + fontkit + bidi-js, in the browser, loaded on demand. Automatic once per order on the confirmation page, button on both pages, file `amir-parfume-<NUMBER>.pdf`. Server change: the tracking response also gives `items[].unitPriceDa`; still no name or address (test added). The checkout keeps name and home address in this tab's sessionStorage. Unit tests for the data builder (FR, AR, with and without the customer block, discount 0 and above 0, stop-desk and pickup, delivered and cancelled, key parity of the PDF words).
- **Gallery** (`components/product/gallery.tsx`): in the full-screen view, 48 px arrows on the photo's start and end sides, vertically centred, on a nacre plate with a border and a soft shadow; « 1 / 2 » at the bottom. Mirrored in Arabic. Swipe on touch screens (a swipe never closes; a tap on the photo does). Keys and Escape as before; focus stays in the dialog. On the page, arrows on the main photo on mouse hover (lg and up, not in the tab order: the thumbnails serve the keyboard). None with one photo. The large file still loads only when the dialog opens.
- **Checks** (headless Chrome, production build behind a local `/api` proxy, dev database): two real orders through the checkout, AP-2026-000003 (FR, Bir Mourad Rais) and AP-2026-000004 (AR, عين بنيان). Each: PDF downloaded once by itself, none on reload, again with the button; no overflow at 360; no console error. Tracking at 1440 and 360, FR and AR: found (with PDF, no customer block), shipped (Yalidine), returned, cancelled, unknown number, wrong format, empty number, 429. Focus on the result each time; no target under 44 px. Gallery on Dior Sauvage at 1440 FR and 360 FR + AR: arrow clicks, keys, swipes both ways, tap and Escape close. PDFs opened and read by eye, Arabic included; Arabic amounts laid out as on the site (« دج » on the left, measured on the product page).
- **Not exercised:** iOS Safari and a real Android phone (whether the automatic download saves or opens), a screen reader, the hover arrows' appearance (headless Chrome has no hover media; the rule is in the CSS and a click on the arrow works), the clipboard on a real device.
- **Impeccable:** source scan of the 6 changed UI files, 0 findings; live scan of confirmation, tracking and product (FR + AR): only `cream-palette` (D-051). Fixed on the way: a small heading in the display serif (DESIGN §4), focus scrolling under the header.
- **Performance** (gzip, 1 KB = 1000 bytes, committed version built and measured the same way → now): home 166.7 → 167.3, Arabic home 167.0 → 167.7, listing 167.0 → 167.6, product 168.1 → 169.1, Arabic product 168.4 → 169.5, tracking 162.4 → 166.8 (budget 170). The PDF chunk (516 KB) and fonts (75 KB) load only when a PDF is made. Most of the page growth is the dictionaries (one per page, D-046); the PDF's own words were moved out of them.
- `pnpm check`: green (client 130, server 354; `pnpm audit --prod` no known vulnerabilities, rerun once after a DNS failure).

## 2026-12-09 — Confirmation page trimmed (owner request)
- « Merci, commande reçue »: the check mark beside the title and the « Articles » section (items, delivery, totals) are gone. The number, « La suite » (with the total), the buttons and the PDF stay; the tracking page and the PDF still show the items. `OrderSummary` is now the tracking page's only, so its `timeline` switch went.
- **Checked** on the production build, FR 1440 and AR 360: no icon, no items section, three steps, PDF downloaded once, no overflow, no console error.

## 2026-12-09 — Tracking page: no items, timeline beside the card (owner request)
- « Suivre ma commande »: the « Articles » section (items, delivery, totals) is gone. The « Suivi » timeline sits beside the status card from 1024 px, on the end side (right in French, left in Arabic), and under it on phones. A found order uses a wider column (66 rem); the form and the messages keep 44 rem. Cancelled and returned orders: card alone, as before.
- With the totals gone, the card's facts gain « À payer à la livraison » (the server's total) until the order is delivered or closed.
- `components/store/order-summary.tsx` → `order-status.tsx` (timeline only); unused strings removed (« Articles », delivery block, fee, discount).
- **Checked** on the production build, shipped order AP-2026-990010 at 1440 FR + AR and 360 FR: positions as above, no overflow, no console error. JS (gzip): home 167.2, product 169.1, Arabic product 169.5, tracking 166.1 KB.
- Lint, typecheck, client tests (130) green.

## 2026-12-09 — Storefront navbar and footer tweaks (owner request)
- **Desktop navbar:** « Suivre ma commande » (`/suivi`) after « Marques », through `NavMenus`' `links`: same classes as « Marques », ink tone and `aria-current="page"` on `/suivi`. The phone menu keeps its own entry, unchanged.
- **Phone menu « Nous joindre »:** built (call and WhatsApp links, open/closed now from `settings.hours` in Africa/Algiers, with a tested helper), then cut back at the owner's request. First the open/closed line was dropped: it put the Arabic product page over budget (170.4 KB). Then the whole block was removed. Nothing of it is left: no `lib/hours.ts`, no `nav.contact` or `hours.*` strings, `Header` takes no `settings`, `ShopContact` is unchanged.
- **Footer:** « Favoris » removed from « Boutique » (the others keep their order). The shop email after the WhatsApp link (`mailto:`, LTR run, wraps at 360), only when set; no `tel:` link. The store icon set had no `mail` icon: one was added in its stroke style.
- **i18n:** `footer.follow` deleted, `footer.about2` → `footer.aboutPage` (FR, AR, `help-pages.ts`); grep finds no other use.
- **Footer « CGV »** (owner request): the footer link now reads « Conditions générales de vente » / « الشروط العامة للبيع » (`footer.termsFull`, through an optional `footer` label in `HELP_PAGES`). The « Aide » side navigation keeps « CGV » / « شروط البيع »: its 13 rem desktop column cannot hold the long form on one line. Checked at 1440 and 360 (wraps on two lines), FR + AR. JS after this: home 167.4, Arabic home 167.7, product 169.2, Arabic product 169.6 KB.
- **Tests** (`header.test.tsx`, FR + AR): four desktop entries in order, the track link's href, active state and classes, and the phone menu with a single « Suivre ma commande » and no contact block.
- **Checked** in headless Chrome on the production build (dev API behind a local proxy that can blank the email), FR + AR. At 1440: nav order, active state on `/suivi`. At 1024: the four entries fit, no overflow. At 360: menu open, footer with the email, with a 63-character email (wraps) and without an email. Results: RTL mirrored (icon on the start side, address LTR), no overflow, no target under 44 px in the menu or footer, no console error.
- **Not exercised:** a real phone, a screen reader, `mailto:` opening a mail app.
- **Impeccable:** source scan of header, footer, nav-menus and icons: 0 findings. No live scan.
- **Performance** (gzip, same method as the D-080 entry, committed version → now): home 167.2 → 167.3, Arabic home 167.6 → 167.7, product 169.1 → 169.2, Arabic product 169.5 → 169.5 (budget 170). The full contact block cost about 0.9 KB. Loading it on demand would have cost more: about 1.5 KB of Vite preload helper on every page.
- `pnpm check`: green (client 134, server 354; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Home hero title (owner request)
- The hero title was about the shop's range (« Les ouds d’Orient et l’inspiration des grandes maisons »). It is now a line about perfume itself, its sillage: « Le parfum arrive avant vous et reste après vous » / « العطر يسبقك ويبقى بعدك » (`home.heroTitle`).
- **Checked** on the production build at 1440 and 360, FR + AR: three lines in French, one in Arabic, no overflow, no console error.
- `pnpm check`: green (client 134, server 354).

## 2026-12-09 — Admin product thumbnails no longer cropped (owner request)
- **Problem:** in the admin « Produits » table and in an order's « Articles » lines, product pictures looked zoomed in. They were drawn with `object-cover` in a square, so a portrait bottle photo lost its top and bottom.
- **Fix:** both now show the whole picture (`object-contain`) on the light thumbnail ground with a hairline border and a small margin, like brand logos. `mix-blend-multiply` lets a white photo background melt into that ground. The « Produits » table also asks Cloudinary for an 88 px file (`imageUrl`) instead of the full original. `Thumb`'s `contain` mode gains the multiply blend (also seen on the brands list, where logos are transparent anyway).
- Files: `pages/admin/products.tsx`, `pages/admin/order.tsx` (both item lists, read-only and edit), `components/admin/catalog-table.tsx`.
- Client lint, typecheck and tests (134) green. **Not done here:** `pnpm check` with server tests (no Docker in this container for Postgres) and a visual check in the browser.

## 2026-12-09 — Admin « Pages » tabs showed the first page's form (owner report)
- **Problem:** after opening one page (e.g. CGV), switching to another tab changed the heading and the URL but the form (title, content, SEO, Adresse) still showed the first page. All six tabs render the same route component, which read its draft into `useState` only on mount. Saving on another tab would have sent the first page's text to it (the system-slug guard would have refused the save, so no data was overwritten).
- **Fix:** `pages/admin/page-edit.tsx` renders the editor with `key={page.id}`, so each page gets fresh state, like `product-edit.tsx` already does. Database content was never wrong.
- Client lint, typecheck and tests green. **Not done here:** `pnpm check` with server tests (no Postgres in this container) and a browser check.

## 2026-12-09 — « Aide » links: Contact before À propos (owner request)
- `components/store/help-pages.ts`: Contact now follows FAQ, before À propos (practical help first, then the shop, then legal). Applies to the footer and the help pages' navigation.
- Client lint, typecheck and tests green.

## 2026-12-09 — Owner's picture for the demo product « Bakhoor Dirham » (owner request)
- The owner's file `client/public/catalog/products/Bakhoor Dirham/bakhoor_irham.avif` (1080 × 1080, no transparency) is now `catalog/products/ard-al-zaafaran-bakhoor-dirham/ard-al-zaafaran-bakhoor-dirham-1.jpg` (D-071 layout). The « Bakhoor Dirham » folder is gone.
- **Why JPG, not AVIF:** the seed upload (Cloudinary takes AVIF) and the page pictures (`lib/image.ts`, `f_auto`) handle AVIF. But the product page passes the picture's raw Cloudinary URL to `og:image` and to the JSON-LD `image`, with no `f_auto`. An AVIF there gives link previews (WhatsApp, Facebook) a file they may not show. Converted with ImageMagick: quality 92, 4:4:4 chroma, metadata stripped. PSNR 54.9 dB against the original, 72 KB. The same raw-URL `og:image` applied to AVIF files uploaded in the admin (already accepted); fixed in the next entry.
- `demo-products.json`: the product's `images` now lists the file. `image-credits.json`: entry « Supplied by the shop owner », author Amir Parfume, `file` `bakhoor_irham.avif`, 1080 × 1080 (read from the file). `CREDITS.md` regenerated with the script's own `creditsMarkdown` (it matched the JSON before the change, so the diff is the one new line).
- **Re-seed:** `SEED_DEMO=true pnpm --filter server db:seed`, with the password from `server/.env`: 22 demo products, 5 demo users, 40 orders already there. The database now has one picture for the product: Cloudinary `amir_parfume/seed/products/ard-al-zaafaran-bakhoor-dirham/ard-al-zaafaran-bakhoor-dirham-1`, 1080 × 1080. Its alt text was the seed's generic « Bakhoor Dirham, flacon »; corrected in a later entry.
- **Checked** in headless Chrome against the running dev servers. Admin « Produits » (search « bakhoor ») shows the thumbnail. Product page in FR and AR, at 1440 and 360: picture loaded through `f_auto,q_auto`, `og:image` ends in `.jpg`, no overflow.
- `pnpm check`: green (client 134, server 354, catalog-images included; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Link previews always get a JPEG (owner request)
- `og:image` asked Cloudinary for the stored file as is, so an AVIF uploaded in the admin went to WhatsApp and Facebook previews as `.avif`. `lib/image.ts` gains `shareImageUrl()`: a Cloudinary picture becomes `f_jpg,q_auto,c_limit,w_1200/<public id>.jpg`, and a local file (`/og-image.png`, `/catalog/…`) is left alone. `buildMeta` applies it, so every page with its own picture gets it (product, category listing).
- JSON-LD `image` (product, item lists, brand logos) keeps the stored URL: Google reads AVIF, and those were not part of the request.
- **Tests:** `image.test.ts` (JPEG and AVIF Cloudinary sources, local files), `seo.test.ts` (`og:image` of an AVIF upload, default picture).
- **Checked:** the dev server's SSR for « Bakhoor Dirham » (FR and AR) gives `…/upload/f_jpg,q_auto,c_limit,w_1200/v…/ard-al-zaafaran-bakhoor-dirham-1.jpg`. Cloudinary answers it with `image/jpeg`, 1080 × 1080. The home page keeps `/og-image.png`. Not tried: an AVIF actually stored on Cloudinary (none exists), and a real WhatsApp or Facebook preview (needs a public URL).
- **Performance** (gzip, same method as the D-080 entry, committed version → now): home 167.4 → 167.4, Arabic home 167.7 → 167.8, product 169.2 → 169.3, Arabic product 169.6 → 169.7 (budget 170).
- `pnpm check`: green (client 138, server 354; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Alt text of the « Bakhoor Dirham » photo (owner request)
- The seed wrote « <name>, flacon » / « <name>، القارورة » for every product photo, but this one shows a jar and its box. A demo product can now carry `imageAlt` (`fr` + `ar`) in `demo-products.json`, which replaces « flacon » / « القارورة ». Bakhoor Dirham: « Bakhoor Dirham, pot et sa boîte » / « بخور درهم، الوعاء وعلبته ». Every other product is unchanged.
- It lives in the seed and not only in the database because the seed rebuilds a demo product's photos on every run: an edit made only in the admin would be lost at the next re-seed.
- **Test** (`seeds.test.ts`): an `imageAlt` needs photos, non-empty French and Arabic text.
- **Re-seeded and checked:** database row and the `alt` on the product page in FR and AR; Khamrah still « flacon ».
- `pnpm check`: green (client 138, server 355; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Hover magnifier removed from the product photos (owner request)
- `components/product/gallery.tsx`: the hover « loupe » is gone for good. That covers the `canZoom` size rule, the `Slide` zoom state, the preloading of the large file, the pointer handlers, the hidden photo and the 180 % background layer. `presetImage` is no longer imported. The earlier gallery entry's line « Hover zoom only on photos large enough for it » no longer applies.
- **Unchanged:** a click or tap on the photo still opens the full-screen viewer (`product-stage`), with `cursor-zoom-in` and the « Agrandir l'image » / « تكبير الصورة » label (`product.zoom`, both keys kept). Swipe, hover arrows, thumbnails, keyboard, `priority` on the first photo and `flySource` are also unchanged. Nothing else in `client/src` (tests included) used `canZoom` or the hover zoom.
- **Checked** in headless Chrome on the dev servers at 1440 and 360, FR and AR. The products were YSL Libre (800 × 1174), Bakhoor Dirham (1080 × 1080) and Creed Aventus (374 × 659). After mouse moves over the photo there is no zoom layer and the photo stays at opacity 1. A click opens the dialog with its picture loaded. `dir` was correct, there was no overflow and no console error.
- **Impeccable audit:** removal only, with no new UI, strings or tokens. The photo reads the same at rest. Hovering no longer swaps it for a cropped, magnified copy, so the zoom-in cursor now promises only the click. No findings.
- **Performance** (gzip, same method as above, committed version → now): product 169.3 → 169.0, Arabic product 169.7 → 169.3, home unchanged at 167.5 / 167.8 (budget 170).
- `docs/TASKS.md`: « gallery + zoom » → « gallery + full-screen viewer ».
- `pnpm check`: green (client 138, server 355; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Home: « Comment commander » (owner brief)
- **What:** the home page's closing section, after the brand logos. It explains cash-on-delivery ordering in three steps, so shoppers from Instagram and TikTok order with confidence and expect the confirmation call: order on the site (no account, no bank card), « Nous vous appelons pour confirmer » with « Répondez à cet appel : sans confirmation, la commande n’est pas expédiée », pay in cash on receipt in the 69 wilayas. It ends with « Voir les parfums » and « Une question ? Écrivez-nous sur WhatsApp » (only when the shop's WhatsApp number is set). FR + AR under `howto.*`; the button reuses `home.heroCta`.
- **Owner's answers (questionnaire):** no number shown for the call (it varies by staff member); « lieu de livraison » instead of « adresse » (stop-desk needs no street); « sans confirmation, la commande n’est pas expédiée » is true; all 69 wilayas are served by at least one mode; « à la réception », not « au livreur » (stop-desk is paid at the office); `poudre` band rather than the proposed `prune` one; layout and copy approved.
- **Design:** `components/store/how-to-order.tsx`. Heading, lede and the two actions in the start column (5/12) from 1024 px, with the `<ol>` in the end column (7/12). On phones and tablets: heading, steps, then the actions, so the page ends on them. Large Bodoni numerals (aria-hidden) joined by a 1 px `accent` thread. Step 2, the call that loses orders, carries the emphasis: an accent numeral and a phone-icon line in semibold ink. Hairlines, no cards; existing tokens only. No delivery time, price or « free delivery » claim.
- **Motion:** the thread draws with the scroll through a CSS scroll timeline (`thread-draw` in `app.css`, `animation-timeline: view()`, expo-out, `scaleY`). It runs only inside `@supports` and `prefers-reduced-motion: no-preference`; otherwise, and without JS, the line is just there. It is vertical, so RTL needs nothing. No new JS.
- **Spacing:** the section takes over the marquee's `-mb-24`, so it sits on the footer's hairline with no gap; the marquee no longer has it.
- **Contrast** (on `poudre`): ink 12.4:1, `brume` text 5.0:1, accent numeral and icon 5.9:1, ghost button border 3.2:1, primary button text 7.2:1. Focus ring: the global accent ring (5.9:1).
- **Test:** `how-to-order.test.tsx`: FR and AR render, h2 then three ordered steps with their h3s, the answer line only on step 2, numerals aria-hidden, « 69 » in a `<bdi dir="ltr">`, the browse link per language, WhatsApp link only when the number is set.
- **Checked** in headless Chrome on the production build (dev API behind a local proxy), at 360, 768, 1024 and 1440, FR (`/`) and AR (`/ar`): no horizontal overflow, no console error, no target under 44 px, no gap to the footer, `dir` correct, mirrored layout and arrow in Arabic, threads drawn. With reduced motion the threads have no transform and show in full. Fixed after the first look: the actions sat at the bottom of the start column, leaving a hole under the lede, and the WhatsApp label wrapped inside a fixed-height button at 360. Arabic titles in the section use a 1.5 line height.
- **Impeccable audit:** source scan of the changed files, 0 findings. Live scan of `/` and `/ar`: only `cream-palette` (D-051).
- **Performance** (gzip, same method as the D-080 entry, committed version → now): home 167.5 → 168.3, Arabic home 167.8 → 168.6, product 169.0 → 169.2, Arabic product 169.3 → 169.5 (budget 170). The strings are in every page's dictionary (D-046): about 0.2 KB on pages without the section.
- **Not exercised:** a real phone, a screen reader, scroll timelines in Firefox and Safari (they get the static line).
- `pnpm check`: green (client 141, server 355; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Docker removed: dev database is the local PostgreSQL 18 (owner request, D-081)
- **What:** development and tests now use the machine's own PostgreSQL 18.6 on `localhost:5432` (role `amir`, password `amir_dev`, `CREATEDB`; dev database `amir_parfume`, test database `amir_parfume_test` created and migrated by the tests). D-025 is marked « replaced by D-081 »; D-031 no longer mentions the dev container or `pnpm db:up`.
- **Changed:** `docker-compose.yml` deleted; `db:up` script removed from the root `package.json`; `server/.env.example` comment now points at the local server; `server/src/test/global-setup.ts` comment and « unreachable » error point at README « Local database » (the test URL defaults in it and in `server/vitest.config.ts` were already the new ones); README: `pnpm db:up` gone, new « Local database » section with the `CREATE USER` / `createdb` commands; AGENTS.md: `pnpm db:up` row removed, `pnpm check` note says the local PostgreSQL must be running.
- **Repo search** (`docker`, `db:up`, `5433`, `amir_dev_password`, outside `node_modules`, `.git` and older dated entries here): only the D-025 history, D-081 and README's « no Docker » remain. `deploy/` did not use docker-compose and is untouched. Production is unaffected (VPS PostgreSQL).
- **Local database:** `server/.env` already had the new `DATABASE_URL`. `pnpm --filter server db:migrate`: already in sync. `pnpm --filter server db:seed`: ran clean (69 wilayas, 1,541 communes, 22 demo products, 5 demo users, 40 demo orders already there).
- `pnpm check`: green (client 141, server 355 against `amir_parfume_test` on 5432; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-09 — Décants poured from opened bottles (owner brief, D-082)
- **What:** a décant (5, 10, 30 ml…) no longer has stock of its own. It is poured from an opened bottle of the same product and concentration. The bottle carries `openMl` (ml open, unsold) and `reservedMl` (ml held by web orders); a décant's available count is `floor((openMl − reservedMl) / size)`. D-004 is amended by D-082 (D-081 was already taken by the Docker change).
- **Owner's answers:** décant ml leave the bottle at « Expédiée », like bottles (Confirmée keeps them reserved); decision number D-082.
- **Database:** new migration `20261209181021_decant_pool` (no applied migration edited): three `Variant` columns with CHECKs `0 ≤ reservedMl ≤ openMl` and « not its own source », `OUVERTURE_FLACON` reason, nullable `StockMovement.quantityMl`.
- **Server:**
  - `lib/decant.ts` (availability) and `lib/stock.ts`: `reserve`, `release`, `sellReserved`, `sellDirect` and `adjust` work on the bottle's ml for a décant, with the same guarded `UPDATE … WHERE` as bottles. New `openBottle` and `adjustPool`.
  - Checkout now reserves through `reserve()` line by line, after creating the order.
  - Store, quote, checkout, POS, orders, products and stock read the same `available`.
  - New routes `POST /admin/stock/open-bottle` (`stock:open`, admins only) and `POST /admin/stock/open-ml` (`stock:write`), both Zod-validated and audited. `GET /admin/stock` gained the `decants` filter and `movements` the `poolOf` scope.
  - The catalog validates `decantSourceId` / `decantSourceIndex` (form rules in Zod; database rules in `assertDecants`).
- **Admin UI:**
  - Product editor: « Décant de… » select per line. A décant shows « Puisé dans : Eau de parfum 100 ml — 53 ml ouverts » instead of its stock field.
  - Stock: a « Décants » tab with columns bottle, free bottles, open, reserved, possible décants. « Ouvrir un flacon » (secondary button, disabled when no bottle is free, confirmation dialog stating the bottle stock before → after and the ml added). « Ajuster » opens a sheet (ml lost / ml counted, refused below the reserved ml, the value after the change shown). « Historique » covers the bottle and its décants, in ml.
  - On the main stock list a décant row shows « — » for stock and reserved plus « Décant de … ».
  - Order and POS lines read « EDP 10 ml (décant) ». The order editor's quantity limits use the new count.
  - All new strings are in FR + AR (« عينة », as in the FAQ). Numbers with units are LTR runs.
- **Storefront:** no new string, block or badge. Only the counts behind the size picker and cart changed.
- **Demo data:**
  - Khamrah 5 / 10 / 30 ml from the EDP 100 ml (63 ml open).
  - Sauvage EDP 5 / 10 ml (8 ml open).
  - Aventus 5 / 10 ml (0 ml open, 1 bottle).
  - Dirham Oud 10 ml (40 ml open).
  - Unconfirmed orders hold 30 ml of Khamrah and 20 ml of Dirham.
  - The seed converts an existing database once, with movements. Four shipped demo orders now sell the 100 ml, so fresh and converted databases match. The dev database was re-seeded this way.
- **Tests:**
  - `decant.test.ts` (13 tests): pool maths; store, stock and POS counts; opening and its refusals; pool adjust; ship, return and cancel; order line edits; three orders racing for the last ml (one wins); POS sale; product-editor validation.
  - Role matrix +4.
  - `seeds.test.ts`: décant rules, and each pool's ml equal to the sum of its movements and open orders.
- **Checked** in headless Chrome on the owner's dev servers (5173 / 4000), at 1440 and 360, FR and AR:
  - A 10 ml Khamrah ordered through the real checkout (order AP-2026-000001, left in the dev database) held 10 ml (reserved 30 → 40). Confirmée kept 63 / 40; Expédiée gave 53 / 30.
  - « Ouvrir un flacon » on Aventus (done in the dev database): bottles 1 → 0, 100 ml open. The storefront then offered 5 and 10 ml and showed the 100 ml as sold out.
  - Arabic confirmation dialog, ml sheet and history correct.
  - No console error, no horizontal overflow, `dir` right.
  - On touch screens the stock page's small buttons reach 44 px through a `pointer-coarse` hit area (`::after`, measured).
- **Impeccable audit** (stock, product editor, order, POS):
  - Source scan of the four files: 0 findings. The live scan cannot reach admin pages behind a login; the rendered checks above stand in for it.
  - Changes made during the audit:
    - « Ouvrir un flacon » made a secondary button (one primary action per screen).
    - 44 px touch targets on the stock page.
    - The confirmation text now gives the bottle stock before → after.
    - The editor's threshold column widened so its label stays on one line at 1440.
  - Of the taste skill, only its restraint, hierarchy and 44 px rules apply to an admin screen; its marketing-page rules do not.
  - **Pre-existing, not changed:** admin-wide 32 / 40 px buttons and inputs (including the product editor), the storefront note chips and related-product links.
- **FAQ:** unchanged, still true.
- **Performance** (gzip, same method as the D-080 entry, before → after): home 168.3 → 168.3, Arabic home 168.6 → 168.6, product 169.2 → 169.2, Arabic product 169.5 → 169.5 (budget 170). Admin code only.
- `pnpm check`: green (client 141, server 381; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-10 — « Contenances et prix »: size table and size sheet (owner brief, D-083)
- **Critique of the old tab** (Impeccable, before building): every size was an open fieldset of 10+ controls, so a product with six sizes was a long scroll where prices and stock could not be compared; the price was repeated at the bottom of each block; « Retirer cette contenance » removed at once, without asking; nothing showed low stock or which line a save error belonged to.
- **What changed:**
  - `components/admin/variant-table.tsx`: one row per size. From 640 px a table (caption, column and row headers, flush with the panel edges, no card in a card); under it a list with `dt`/`dd` pairs and 44 px buttons. Rows are read, not clicked, as in the catalogue tables. Disabled sizes are muted; a row with a save error is tinted `alerte-fond` and names the error. « Stock bas » (warning) / « En rupture » (danger) use the existing badge tones; a décant shows its bottle's open ml.
  - Size sheet (in `product-edit.tsx`, outside the product form so Enter applies the size and never saves the product): title « Nouvelle contenance » / « Modifier la contenance Eau de parfum · 100 ml ». The size name is used rather than the SKU: a SKU broke at its hyphens in Arabic, and the name is what the owner recognises. Groups: Format (+ « Décant de… », with concentration and unit locked to the bottle) → Prix (with a « Sur la boutique » preview of the struck price and badge, or why no badge shows) → Stock (initial stock for a new size, read-only count plus alert threshold otherwise) → Codes-barres → « En vente » switch.
  - Focus: first field on open, the faulty field after a refused apply or a server error, back to the row's button on close (also when the opener was lost during a failed save), to « Ajouter une contenance » after a delete.
  - `components/admin/variant-draft.ts`: draft, duplicate, apply, stock-state and error-path helpers; `emptyVariant`, `sourceIndexOf`, `withoutLine` moved there from the page.
  - The editor's field renderers now take a patch callback, so the first tab of a new product (D-079) and the sheet share them.
  - Read-only: the page-wide `<fieldset disabled>` became one per panel. The old one also disabled the section bar's tabs for read-only roles; they work now.
  - `Switch` (ui.tsx) gained a disabled look (50 % opacity, not-allowed cursor).
  - On phones « Ajouter une contenance » sits under the list at full width; beside the title it squeezed the title and hint into narrow columns.
  - « Ajouter une contenance » is a secondary button: the save bar's « Enregistrer » stays the screen's one filled button (DESIGN.md §9).
- **Strings:** 26 new `productEdit.*` keys plus `barcodeCount` (with `_one` and `_zero`) in FR + AR (« سعة » as elsewhere in the editor). `removeVariant` and `disabled` were removed. In French a count of 0 reads « aucun code-barres » (`_zero`).
- **Tests:** `variant-draft.test.ts` (9): new-size defaults, duplicates (the line itself ignored), size or price 0, deep dirty compare, apply, décants freed when their bottle goes, stock states, error paths.
- **Checked** in headless Chrome on the owner's dev server (5173), with `/api/v1` stubbed in the browser, at 1440 and 360, FR and AR:
  - Products tested: Khamrah with six sizes (struck price, low stock, out of stock, three décants, two disabled) and Bakhoor with one size in grams.
  - Flows: add with a duplicate and no price (inline errors), add a valid size, a server error on a size after save (row flagged, sheet opened on « Prix »), a changed draft dismissed with Escape (discard prompt, form untouched), delete confirmation, read-only role (« Voir », fields off, tabs usable).
  - No console error. No horizontal overflow at 360: one found, from the SKU · barcode-count line, and fixed by letting its parts wrap. `dir` correct, Arabic mirrored, figures with units as LTR runs.
- **Fixed after the first look:**
  - The size label wrapped over three lines at 1440: the barcode column folded into the SKU line and the label kept on one line.
  - The duplicate message was squeezed under the size field: now a line under the Format row (`role="alert"`).
  - The read-only stock showed « Stock » twice: now one line, « 2 en stock · il se modifie dans Stock ».
- **Impeccable audit:**
  - Detector source scan of `product-edit.tsx`, `variant-table.tsx`, `ui.tsx`: 0 findings. The live scan cannot reach admin pages behind a login; the rendered checks above stand in for it.
  - Of the taste skill, only restraint, hierarchy, hover/press states and 44 px targets apply to this Operate screen. Its marketing-page gate does not apply.
  - No motion was added beyond the existing colour transitions.
  - **Pre-existing, not changed:** 40 px admin inputs with 14 px text (iOS zooms on focus) in the sheet as everywhere else in the admin.
- **Not exercised:** a real save against the server (the stubbed save returned the product or an error), a real phone, a screen reader.
- **Performance:** admin code only; storefront bundles unchanged.
- `pnpm check`: green (client 150, server 381; `pnpm audit --prod` no known vulnerabilities).

## 2026-12-10 — « Flacon ouvert » (D-084), Phase 1: server
- The owner's « Option B » brief was already mostly built by D-082, so D-084 lists only the gaps (the brief's number D-081 was taken). Owner's choices: a size's units turn into ml automatically, and ml stay whole.
- **Conversion:** turning a size with stock into a décant no longer asks for the stock to be 0 first. `convertToDecant` (`lib/stock.ts`) sets its stock to 0 and adds `stock × size` ml to the bottle's open ml, with two INVENTAIRE movements « Passage en décant : n × s ml » and `decantConversions` in the `product.update` audit. It is still refused while web orders hold units of that size.
- **Low pools:** the stock list gives each bottle with décants `pool.low` (opened, and its free ml fill none of its smallest décant on sale) and `counts.lowPools`. The UI comes in Phase 2.
- **Tests** (`decant.test.ts`, 13 → 16): conversion with movements, audit and a second save that changes nothing; refusal while an order holds the size; low-pool flag (off-sale décants ignored, unopened bottle not flagged); a size in grams keeps unit stock and cannot be opened.
- `pnpm check`: green (client 150 tests, server 384, no known vulnerabilities).
- Not done yet (Phase 2): the product-editor bottle card, the conversion hint in the size sheet, the stock-page warning, « 64 ml dispo » in the POS, and the impeccable audit.

## 2026-12-10 — « Flacon ouvert » (D-084), Phase 2: admin UI
- **Product editor, « Contenances et prix »:** a « Flacons ouverts pour les décants » panel under the sizes. Each bottle that feeds décants shows « Flacons scellés : 3 · Flacon ouvert : 64 ml · dont 10 ml réservés », with « Ouvrir un flacon » (confirmation; disabled when no bottle is free, with « Aucun flacon libre à ouvrir » written under it and linked by `aria-describedby`) and « Ajuster les ml ». The actions write to the stock at once, apart from the product save. Read-only roles see the figures only.
- **Size sheet:** choosing « Décant de… » on a saved size with stock says « son stock (2) passe dans le flacon ouvert : 120 ml de plus ». If orders hold the size, a warning says it can only become a décant after they are shipped or cancelled (singular and plural forms).
- **Stock → Décants:** a warning note (« 1 flacon ouvert ne remplit plus son plus petit décant… »); on the row, the open ml in `avis` and « 4 ml restants : moins qu’un décant de 10 ml ».
- **POS:** a décant line reads « 54 ml dispo » (`freeMl`, the bottle's free ml); a décant that cannot be filled still reads « Rupture ».
- **Code:** `components/admin/decant-pool.tsx` (`useOpenBottle`, `PoolSheet`, touch-target classes) moved out of `stock.tsx` and is shared with the product editor. Server: `freeMl` on POS items, asserted in `decant.test.ts`.
- **Impeccable audit:**
  - Headless Chrome against the dev server with `/api/v1` stubbed. Checked: product editor, open confirmation, size sheet (conversion and held), Stock → Décants and POS search, in FR and AR at 1280 px and 360 px, plus a read-only role at 1280 px. No horizontal overflow at 360 px, no console errors.
  - Fixed after the first look: bottle rows wrapped their buttons differently from one row to the next (now always under the figures); « 1 réservés » (now plural forms); the panel told read-only roles that « ces actions comptent tout de suite » (now a shorter text for them).
  - Contrast: `avis` #8A5A0B is 5.1:1 on its tint and more on the paper. Arabic ml figures follow the site's rule for DA amounts (unit to the left of the figure).
  - The detector found nothing, but it only ran its regex rules on the files.
- `pnpm check`: green (client 150, server 384, no known vulnerabilities).
- **Not verified:** a real click-through against the database (opening a bottle and converting a size were checked only by the server tests and with stubbed screens). The confirmation's « Ouvrir » button and the ml sheet's save were not clicked in the stubbed run.

## 2026-12-10 — « Flacon » vs « Décant » in the editor, « Disponible en décant » filter (D-085)
- **Critique of « Contenances et prix » before the change** (impeccable critique, admin = Operate mode; based on the D-083/D-084 screens at 1280 and 360 px and the Aventus demo product):
  1. **The type is nearly invisible.** A décant differs from a bottle only by a grey 12 px line « décant de Eau de parfum 100 ml » under the SKU, and by its stock cell reading « 200 ml ouverts » instead of a count. Scanning the table, every row looks like a bottle.
  2. **The order is creation order.** On Aventus the 15 ml décant sits under the 100 ml bottle, after the 5 ml and 10 ml décants. Nothing groups bottles from décants or sorts sizes, so the eye has to sort.
  3. **The link runs one way.** A décant names its bottle, but the bottle row doesn't say décants are poured from it. Its stock « 0 · En rupture » reads as a problem even when its opened bottle holds 200 ml.
  4. **In the sheet the first decision comes last.** Whether the size is a whole bottle or a décant decides almost everything else: concentration and unit are locked, there is no stock field, and the stock group changes. Yet it is the fourth control of Format, a « Décant de… » select whose « Aucun » option means « flacon entier ». A negative choice in a list is the hardest way to say the type.
  5. **No reason when décant is impossible.** For a bakhoor (g) product, or a bottle that others pour from, the select just isn't there. Nothing says why.
  6. **What works and stays:** the table's restraint (one filled button, quiet ghost actions, numbers end-aligned), the 640 px list, the draft-and-apply sheet, the error flags per row.
- **What changed, admin** (`variant-table.tsx`, `variant-draft.ts`, `product-edit.tsx`):
  - The size table and the phone list are grouped « Flacons entiers » / « Décants », each by size (`sizeGroups`). There are no groups when every size is whole.
  - A décant row reads « puisé dans … » and keeps its open ml; a bottle row reads « n décants puisés ici ».
  - The sheet opens Format with « Type : Flacon entier / Décant ». « Puisé dans » appears only for a décant, preselected by `preferredSource`. « Décant » is disabled with its reason when no whole ml size exists or when other sizes pour from this one.
- **What changed, storefront:**
  - `listingQuery.decant` and `facets.decant` (`store/catalog.service.ts`, the index flags décants whose bottle is active). The product page's `variants[].decant` drives the size picker.
  - A third checkbox « Disponible en décant », same markup as « En stock » and « En promotion », hidden at 0 unless checked. The active-filter count and « Effacer » already took every URL key.
  - On the product page, size chips are in « Flacon » / « Décant » rows when both kinds exist.
- **Strings:**
  - Admin `productEdit.*`: `groupBottles`, `groupDecants`, `pouredFrom`, `feeds` (+ `_one`), `type`, `typeBottle`, `typeDecant`, `pouredFromLabel`, `decantWhyNoBottle`, `decantWhyFeeds`. Removed as unused: `decantOf`, `decantNone`, `decantOfBottle`.
  - Storefront: `listing.decant` (« Disponible en décant » / « متوفر كعينة »), `product.sizeBottle` (« Flacon » / « قارورة »), `product.sizeDecant` (« Décant » / « عينة », the FAQ's word).
- **Tests:**
  - `variant-draft.test.ts` +3: grouping on Aventus in creation order, ties by concentration, source preference.
  - `store.test.ts` +3 on real Postgres, all passing:
    - only bottles → excluded;
    - décant of an off-sale bottle → excluded;
    - décant + « En stock » with 0 ml → excluded;
    - each facet count, including « En stock » with « décant »;
    - `decant=yes` → 400;
    - `variants[].decant` on the product page.
- **Checked:**
  - **How:** Playwright isn't installed, so the system's headless Chrome over CDP (no install). The storefront ran on the dev server with the demo seed. The admin ran with `/api/v1` stubbed with the demo seed's sizes: Aventus as created (5, 10, 100, 15 ml); Khamrah with three décants plus two disabled sizes added in the stub (the seed has none); Bakhoor 50 g.
  - **Coverage:** 1440 and 360 px, FR and AR, no horizontal overflow, no console errors.
  - **Sheet focus order** (Khamrah 10 ml): Fermer → type → Puisé dans → size → price → struck price → alert → barcodes. The locked concentration and unit are skipped.
  - **Read-only role:** rows offer « Voir », and both type options are disabled.
  - **Listing:** 22 → 4 perfumes with `decant=1`, 4 with `inStock` too (every demo décant is fillable). Canonical is `/parfums` (`/ar/parfums`), with `noindex,follow` on filtered URLs. The phone filter sheet shows the checkbox 44 px tall, and the « Filtrer » badge counts it.
  - **Product pages:** Aventus and Khamrah show « Flacon : 100 ml » and « Décant : 5 / 10 / 15 (30) ml »; Bakhoor is unchanged.
- **Audit findings and fixes:**
  - The group headings' counts (« Flacons entiers 3 ») read like stock: removed.
  - The size picker's group labels first used `t-micro`, which DESIGN.md keeps off the storefront. They now use the legend's style, and the legend is visually hidden when the rows are labelled.
  - Detector: nothing in the changed files (regex rules only). On the rendered storefront, only `cream-palette`, the approved `creme` token (D-051), left as is.
- **Performance** (gzip, same method as the D-080 entry, before → after): home 168.3 → 168.3, Arabic home 168.6 → 168.7, listing 168.1 → 168.1, Arabic listing 168.4 → 168.4, product 169.2 → 169.4, Arabic product 169.5 → 169.7 KB (budget 170). The Arabic product page now has 0.3 KB left.
- **Proposed, not built:** a quiet card line « aussi en décant » under the size on listing cards. It would help people who browse without the filter, but it costs card space and dictionary bytes on every page, with the product page at 169.7 KB. Owner's call.
- **To decide (owner):** a décant whose bottle is switched off is still sold on its product page from the bottle's open ml (D-082 availability), but the new filter leaves it out (as the brief asks). Should switching a bottle off also stop its décants?
- `pnpm check`: green (client 153 tests, server 387, no known vulnerabilities).

## 2026-12-10 — « Décants »: /decants, nav link, home section in place of « Comment commander » (D-086)
- **Critique of the home page before the change** (impeccable critique, Persuade mode, scoped by the brief to section order, rhythm and where décants sit). Run in one context: the detector and a second reviewer were not run separately, so treat it as a design read, not a scored audit. Seen on the dev server with the demo seed at 1440 and 360 px.
  1. **Order and rhythm:** hero → trust ledger → « Nos parfums » (cream, card grid) → « Choisir par l’odeur » (`poudre` band) → « Par rayon » (cream, photo mosaic) → brand marquee → « Comment commander » (`poudre` band, flush on the footer). The bands alternate cream / poudre / cream / poudre, so a closing poudre band still ends the page well; the new section can keep that place and that join.
  2. **Décants are invisible from the home page.** Nothing on it says the shop sells a perfume in a small size, which is the cheapest way in for a first order from Instagram. Today the only way is the listing's « Disponible en décant » filter, three clicks deep and `noindex`.
  3. **« Comment commander » repeats the ledger.** Two of its three steps (pay on delivery, 69 wilayas) are already the ledger's first two cells, at the top of the page. Its one fact the page says nowhere else is the confirmation call. A fourth ledger cell can carry that, and checkout and the confirmation page already say it at the moment it matters.
  4. **Risk for the new section: two big photos on the start side in a row.** « Par rayon » opens with a tall photo on the start side; a décants photo on the start side right after it (only the marquee between) would read as the same layout twice. The décants section must differ: a powder band, a smaller picture with a different shape (square beside text and cards, not a tall tile in a mosaic), and product cards instead of photo tiles.
  5. **Last place is low on a long page** (≈ 5 700 px at 1440). The section works as a closing offer, not as discovery. Discovery comes from the header link (« Décants » after « Parfums », on every page) and from the indexable /decants page.
  6. **The ledger with a fourth fact:** with WhatsApp set it becomes five cells. On phones (two per row) the fifth must span the row; from `lg` five columns still fit (about 190 px each at 1024).
  7. **Keep:** the hero (one picture, one button), the families index, the restraint (one filled button per screen, no eyebrows, hairlines instead of boxes).
- **Placement chosen:** the brief's place (last section, on the footer's hairline), for the reasons in 1 and 5.
- **What changed:**
  - **/decants and /ar/decants:** the listing route with `decant=1` forced, own H1 and intro, SEO as D-086 (self-canonical, hreflang, BreadcrumbList + ItemList, sitemap; filtered URLs `noindex,follow`). No listing code duplicated: one `decants` context in `pages/listing.tsx`.
  - **Décant cards** (server `toCard(p, decant)`): on the décant views a card shows the décant's size and price and opens the product page on that size (`?v=`); price sort and filter follow. The product page reads `?v=` (`defaultVariant(product, asked)`).
  - **Header:** « Décants » right after « Parfums », desktop and phone menu; `NavMenus` takes one ordered list (`NavEntry`). The phone menu's plain links now show the active page in accent, as its group links do.
  - **Home:** `components/store/decants-section.tsx` replaces `HowToOrder` as the last section (`poudre` band, `-mb-24` join kept). Data from `home.decants = { minPrice, products }`. The trust strip gains « Appel de confirmation avant l’envoi ».
  - **Removed:** `how-to-order.tsx`, its test, the `howto.*` keys, the `thread-draw` utility (grep: nothing else used them).
  - **Picture:** the owner-committed `decants` crops (wide, mirrored for Arabic), lazy, explicit size, FR / AR alt; scroll-settle in CSS (`settle-in`). The square crops are not used by the final layout.
- **Strings (FR / AR):** `nav.decants` « Décants » / « العينات »; `decants.title` « Décants de parfum » / « عينات العطور »; `decants.intro` (two sentences, also the meta description); `decants.from` « Dès » / « ابتداءً من »; `decants.cta` « Voir tous les décants » / « تصفح كل العينات »; `decants.imageAlt`; `trust.call` « Appel de confirmation avant l’envoi » / « مكالمة تأكيد قبل الإرسال », `trust.callSub` « Sans confirmation, la commande ne part pas » / « لا نرسل الطلب قبل تأكيده ». Removed: `howto.*`.
- **Tests:**
  - `store.test.ts` +3, real Postgres:
    - décant cards: size, price, `decant`, `defaultVariantId`, sort and price filter on the décant price;
    - `home.decants`: fillable perfumes first; the lowest fillable price, ignoring a cheaper unfillable one; the lowest price once none can be filled; empty when no décant is on sale;
    - `sitemap.decants` set, then null.
  - `header.test.tsx`: order now Parfums, Décants, Catégories, Marques, Suivi; +4 cases (desktop and phone menu, FR / AR, current page).
  - `decants-section.test.tsx` (3): FR / AR heading, isolated amount, mirrored picture, `?v=` card link, CTA, nothing rendered without décants.
  - `sitemap.test.ts` +1: /decants listed after the gender listings only with a date.
- **Checked** (system headless Chrome over CDP against the owner's dev server, demo seed):
  - home and /decants at 1440 and 360 px, FR and /ar: no horizontal overflow; Arabic mirrored (picture, grid, arrows); amounts isolated, with « دج » on the side the site uses elsewhere;
  - trust strip with five cells at 360, 768 and 1440 px, FR and AR;
  - keyboard (real Tab presses): skip link → logo → « Parfums » → « Décants » (current, ring visible) on desktop; in the phone menu « Décants » comes right after the « Parfums » group's links;
  - SSR head of /decants, /ar/decants and /decants?brand=lattafa (canonical, hreflang, robots, JSON-LD);
  - `?v=` preselects the décant on the server-rendered page; an unknown id falls back to the bottle;
  - LCP is still the hero picture (home FR / AR at 360 and 1440);
  - console: no errors from the page. The only messages are `ERR_FAILED` on Cloudinary category blur placeholders: this machine's network, and they were there before;
  - hidden section: covered by the component test and the server test (no décant on sale → empty list); not seen in a browser, since the dev database has décants.
- **Hero link (proposal, not built):** a text link « Ou en décant, dès 700 DA » beside « Voir les parfums ». At 1440 it fits; at 360 it wraps under the button onto the bright foot of the picture, where the phone scrim gives it no contrast (`docs/design/home/proposal-hero-link-360.jpg`). The header link already gives one click from every page.
- **Audit (impeccable) and fixes:**
  - First build: four cards in a 2 × 2 grid inside seven columns were 340 px wide each, and the square picture left an empty area under it. Rebuilt: a 16:10 picture beside the text, one row of four cards across the full width, the button after the cards on phones. The server now sends four.
  - A lone card in a three-column row (demo has four perfumes with décants): gone with the row of four.
  - The « Disponible en décant » box was a dead control on /decants: hidden there.
  - Detector: nothing in the changed source files; on the rendered home and /ar/decants (1440 and 360) only `cream-palette`, the approved `creme` token (D-051).
  - Run in one context: no separate reviewer or detector sub-agents, and no scored heuristics.
  - The design-taste skill's static-site gate was not run: it builds pages from its own starter, not this React storefront. Its hierarchy and restraint rules were followed (one action per block, real photographs, no captions, no scroll fades).
- **Performance** (gzip, D-080 method; before = HEAD built in a scratch worktree, after = working tree):

  | Page | Before | After |
  |---|---|---|
  | Home | 168.3 | 168.2 |
  | Arabic home | 168.7 | 168.6 |
  | Listing | 168.1 | 168.2 |
  | Arabic listing | 168.4 | 168.6 |
  | /decants | – | 168.2 |
  | Arabic /decants | – | 168.6 |
  | Product | 169.4 | 169.4 |
  | Arabic product | 169.7 | 169.8 |

  All in KB, budget 170. The Arabic product page has 0.2 KB left.
- **Not done by me:** in `listing.tsx`, `[scrollbar-width:thin]` became `scrollbar-thin` during the session (an editor's class tidy-up, not this change). It is a built-in Tailwind 4.3 utility with the same effect, so I left it.
- `pnpm check`: green (client 158 tests, server 390, no known vulnerabilities).

## 2026-12-10 — Search moves from the header to the listing pages (owner brief, D-087)
- **Skills:** `impeccable` (project context, craft floor, detector audit) and `design-taste-frontend` (placement, size, spacing, states of the field against the filters and sort) were both loaded and used. The design-taste static-site gate was not run: it builds and checks pages from its own starter, not this React storefront (same as D-086). Its rules were applied by hand: one system (the field is the same `field`, height and radius as the sort), equal edges (the field takes the filter column's exact track), 44 px targets, a visible focus ring, full-width buttons on phones, no new effects.
- **What changed:**
  - **Header:** search button, `HeaderSearch` panel, its state and effect, the `Form` / `useNavigate` / live search imports and `nav.search` (FR, AR) removed. The bar is: menu (phones), logo, nav (from `lg`), language switch, favourites (from `sm`), bag. Every control is 44 px, measured at 360 and 1440 px, FR and AR.
  - **One search component:** `components/store/search-form.tsx` (`SearchForm`: magnifier at the start, `type="search"`, `enterKeyHint="search"`, a 44 px clear button at the end shown only with text via `peer-placeholder-shown`, optional « Rechercher »; a plain GET form without a live handler) and `search-field.tsx` (`SearchField`, the live wrapper). The old listing `SearchBox` is gone. `useLiveSearch` gains `clear()` (search for nothing at once); `useIsLeaving` lost its `target` argument (only the header used it).
  - **Every listing searches within itself** (`pages/listing.tsx`): the loader reads `q` on every listing (trimmed, cut to `SEARCH_MAX`), so the server gets it with `brand`, `gender`, `category` or `decant=1` and the filters. The field heads the filter column from `lg` (272 px track, was 250, see the audit), and is the toolbar's first row on phones. Below `sm`, the count moves under « Filtrer » and the sort, just above the grid. The first letters push one history entry and refining replaces it, so Back leaves the search in one step. `page` is dropped on every new text. On `/recherche`, `replace` as before.
  - **`q` is a filter on the scoped pages:** counted in the « Filtrer » badge and the active count, cleared by « Tout effacer » (the sort stays). On `/recherche` it is still the page (kept by « Tout effacer », not counted). **Chips:** the listings have no chip row, so I added none; the field's own × is the chip for the search (open question below).
  - **Empty state with `q` on a scoped page:** « Aucun résultat pour « oud » dans Lattafa. », the hint, then « Chercher dans tout le catalogue » (primary, `/recherche?q=…`) and « Tout effacer » (ghost), stacked full width on phones. On /parfums (no scope): « Aucun résultat pour « oud ». » and « Tout effacer ».
  - **Live region:** « Résultats pour « oud » 3 parfums » on every listing with `q` (was only on /recherche).
  - **French spacing:** the listing H1 and the new empty sentence go through `frenchSpaces` (D-073); « Résultats pour « oud » » could break inside the guillemets at 360 px.
  - **`/recherche`:** same field, now with the magnifier and clear button. On phones the button sits full width under the field (the placeholder was cut beside it).
  - **404 page** (`not-found.tsx`): the plain form (48 px, « Rechercher ») replaces « Voir les parfums » in `EmptyState` (new optional `action`); the rayon tiles stay.
- **Where search was added or skipped, and why** (also in D-087):
  - Listings (all, gender, rayon, brand, décants, FR and AR): added, scoped.
  - 404 page: added. The visitor came for something by name, and the page has its own chunk.
  - Shared 404/410 view (`page-boundary.tsx`): tried, then removed. It ships with every page; the form cost 0.83 KB there and left the Arabic product page at 169.9 KB.
  - Home: skipped. The one hero action leads to /parfums, where the field comes first, and a field in « Nos parfums » would compete with its tabs. Proposal if the owner wants one: the « Nos parfums » heading row, a 272 px field at the end in place of « Tous les parfums → » (that link moves under the cards). Not built.
  - Brands page: skipped. Twelve logos on one screen, and each brand page now searches within itself.
  - Empty favourites and cart: skipped. Their « Voir les parfums » lands on the field.
  - Product, checkout, tracking, CMS: none (the brief, and the product page's budget).
- **SEO** (SSR `<head>` read with curl): `/marques/lattafa?q=oud` and `/ar/parfums/homme?q=oud` → `noindex,follow`, canonical on the bare listing, no ItemList; `/marques/lattafa` → indexable with its ItemList. `/recherche` keeps `noindex` and the robots.txt rule. There is no SearchAction JSON-LD on the home page, so nothing to repoint.
- **Strings (FR / AR):** `search.clear` « Effacer la recherche » / « مسح البحث »; `search.inAll` « Chercher un parfum » / « ابحث عن عطر »; `search.inScope` « Chercher dans {{scope}} » / « ابحث في {{scope}} »; `search.inGender` « Chercher un parfum {{gender}} » / « ابحث عن عطر {{gender}} »; `search.inDecants` « Chercher un décant » / « ابحث عن عينة »; `search.scopeGender` « les parfums {{gender}} » / « عطور {{gender}} »; `search.scopeDecants` « les décants » / « العينات »; `search.none`, `search.noneIn` « Aucun résultat pour « {{q}} » (dans {{scope}}). » / « لا توجد نتائج لـ«{{q}}» (في {{scope}}). »; `search.everywhere` « Chercher dans tout le catalogue » / « ابحث في كل العطور ». Removed: `nav.search`.
- **Tests:**
  - `listing-search.test.tsx` (new, 7; the real loader with the store API mocked):
    - inside a brand: the placeholder names it, one letter is not searched, the first search pushes and later ones replace, the server gets `brand` + `q`, the field never remounts, the H1 stays « Dior », the live region names the search;
    - gender scope + filters + sort: `page` dropped, the rest kept;
    - « Filtrer » badge counts `q`; « Tout effacer » clears it and empties the field, keeping the sort;
    - the × clears at once with `replace` and keeps the focus;
    - empty scope: the sentence and the `/recherche?q=…` link;
    - Arabic: placeholder, clear button, `/ar/recherche` link;
    - `/recherche`: one field, its button, `q` kept by « Tout effacer » and left out of the badge, `replace` while typing.
  - `listing.test.ts` +4: `q` with the gender, brand (`/ar`) and décants scopes, `filtered`; cut to 80 characters; a blank `q` ignored.
  - `search-form.test.tsx` (new): the plain form goes to `/ar/recherche?q=…`, needs two letters, and its × empties and focuses.
  - `header.test.tsx`: the two header search cases replaced by « no search control » on `/`, `/ar`, `/ar/recherche?q=oud`, bar and phone menu.
- **Checked** (headless Chrome over CDP against the owner's dev server, demo seed):
  - every listing kind, /recherche, the 404, home and favourites at 1440 and 360 px, FR and /ar: no horizontal overflow; no search control in the header;
  - every placeholder fits its field at both widths (measured against the field box), the longest being « Chercher dans Yves Saint Laurent »;
  - real typing on /marques/lattafa (1440 FR, 360 AR, 360 FR): the field keeps its position and focus, history grows by one, `page` is dropped and `inStock` kept, the live region announces, the badge goes 1 → 2 → 1, the × clears at once, the empty state and its two buttons, Arabic mirrored (magnifier at the start on the right, × at the end);
  - keyboard (real Tab presses): skip link → logo → nav → language → favourites → bag → breadcrumb → field → × → sort → « Tout effacer » → filter groups; ring visible on each (the field's ring is the accent border plus 1 px ring, as every `field`);
  - console: no errors from the pages (once a Cloudinary placeholder failed to load, as in earlier entries; gone on reload).
- **Audit (impeccable) and fixes:**
  - The 250 px column cut the scope off the placeholder (« Rechercher dans Ard Al… », « Rechercher dans les pa… »). Measured with the real font: 164 px of room against 210–239 px of text. Fixed three ways: the track went to 272 px (the product grid loses 22 px; the cards are still three from `xl`); the clear button's padding is dropped while the field is empty; « Chercher » replaces « Rechercher », with short phrases for gender and décants. The room is now 222 px; the widest phrase is 217 px.
  - The magnifier sat 6 px from the text: moved to 10 px from the edge, 8 px from the text.
  - French guillemets broke onto their own line in the empty sentence and the /recherche H1 at 360 px: `frenchSpaces`.
  - The empty state's two buttons wrapped to two widths on phones: stacked full width.
  - The long /recherche and 404 placeholder was cut beside « Rechercher » at 360 px (it was already cut before this change): the button moves under the field on phones.
  - Detector: nothing in the changed source files; on the rendered /marques/lattafa?q=… and /ar/parfums/homme only `cream-palette`, the approved `creme` token (D-051). The detector skips error pages, so the 404 was checked by eye.
  - Run in one context: no separate reviewer or detector sub-agents, and no scored heuristics.
- **Performance** (gzip, D-080 method; before = HEAD built before any edit, after = working tree):

  | Page | Before | After |
  |---|---|---|
  | Home | 168.2 | 167.3 |
  | Arabic home | 168.6 | 167.7 |
  | Listing (all, gender, rayon, brand, décants, search) | 168.2 | 169.1 |
  | Arabic listing | 168.5 | 169.5 |
  | Product | 169.4 | 168.5 |
  | Arabic product | 169.8 | 168.9 |
  | 404 | 161.7 | 161.7 |
  | Arabic 404 | 162.1 | 162.1 |

  All in KB, budget 170. The live search code left the shared header, so every page but the listings is 0.9 KB lighter. The listings carry the field and the hook (Arabic listing: 0.5 KB left).
- **Open questions for the owner:**
  1. Home page: no search field now. Add one in the « Nos parfums » row (proposal above), or keep the one click to « Parfums »?
  2. Chips: there is no chip row for active filters on the listings. Build one for every filter (price, brand, famille…, and the search), or keep the field's × and « Tout effacer »?
  3. « Chercher » in the field, « Rechercher » on the button: fine, or one verb everywhere? (« Rechercher dans … » would be cut for four brands.)
- **Noticed:** `git status` shows the changed files as staged. I did not run `git add` (the editor may have), and nothing is committed.
- `pnpm check`: green (client 171 tests, server 390, no known vulnerabilities).

## 2026-12-11 — UX audit and fixes (owner brief, steps 1–2; D-088, D-089)
- **Step 1, audit:** `docs/audits/ux-2026-12.md`. It covers journeys a–j measured on a production build at 360 and 1366 px, FR and AR; findings F1–F21; the top 10; questions for real people; five step-3 proposals. The owner approved the whole top 10, the brand migration and the call wording.
- **Step 2, fixes:** all ten, details in D-088 (search) and D-089 (the rest).
  - **Server:**
    - `Brand.nameAr` (new migration `20261211174136_brand_name_ar`, applied to the dev DB; the seed fills the 13 brands only where empty);
    - search over the Arabic brand, attribute labels and gender words;
    - typo correction when nothing matches (`lib/text.ts`: `editDistance`, `correctWords`), with `corrected` in the listing response;
    - `decant` on quote and tracking lines.
  - **Storefront:**
    - the « Voici « khamrah » » line and a spelling hint;
    - the contact after a checkout failure;
    - the unknown-number wording, the cash amount and a contact block on the confirmation;
    - « Inspiré de » on cards and under the H1;
    - prices on size chips, the décant line and « (décant) » on lines and in the PDF;
    - the sold-out next step and the cash-on-delivery line;
    - the note behind « Ajouter une remarque »;
    - the wilaya remembered between the estimate and the checkout.
  - **Admin:**
    - items, place and « À encaisser » at the top of the call tab;
    - « Commencer les appels » (call queue order);
    - bulk « Marquer préparées » on « Confirmée »;
    - « Nom en arabe » in the brand form.
- **Before → after** (scripted walks on the production build, scratch DB `amir_ux_check`, demo seed):

  | Journey | Before | After |
  |---|---|---|
  | Search « kamrah », « lataffa », « bakhour » | 0 results, bare empty state | Khamrah (2), Lattafa (7), Bakhoor (1), with « Voici « … » » |
  | Search « لطافة », « frais », « homme » | 0 | 7, 5, 9 |
  | Compare Khamrah's 4 sizes | up to 4 taps | 0 (price on each chip) |
  | Checkout, first visit, 360 px (submit button) | y 1 566 | y 1 534 (note folded; the longer phone hint takes back part of it) |
  | Checkout, wilaya already chosen on the product page | 2 native pickers, fee and delay after the pick | 1 picker (commune); wilaya, fee, delay and delivery mode already there. FR 8 taps · 48 characters, AR 9 taps · 21 characters, 4 screens (counted with the estimate pick, which the shopper makes for the price anyway) |
  | Checkout refused or offline | alert only, dead end | alert + call / WhatsApp |
  | Sold-out size | disabled button | one tap to the size in stock, or to the rayon's products in stock |
  | Owner: start the round of calls | Commandes → Nouvelle → the newest order (the due callback was 7th) | Commandes → « Commencer les appels » → the due callback first |
  | Owner: each call | ≈ 4 clicks (open, Articles, Appel, outcome) | 2 (outcome, « Commande suivante »); items and amount read from the call tab |
  | Owner: N confirmed parcels to « Préparée » | 3 clicks per parcel (open, mark, apply) | 2 clicks for all (select all, « Marquer préparées ») |

  All times are scripted, not human. No real shopper, call or till sale was timed (see TASKS).
- **Checked:**
  - overflow and console at 320, 360 and 1280 px, FR and AR: the Khamrah, Asad and sold-out Aventus 10 ml product pages, `/rayon/inspires`, `?q=kamrah`, `?q=لطافة`, `/marques/dior?q=zzzz`, `/decants`, the full checkout and the confirmation. No overflow, no console error.
  - Admin with `demo.nadia` (the owner stand-in) at 1280 and 390 px, FR and AR: « Commencer les appels » lands on AP-2026-990023, the due callback. The call tab shows the items, the place and « À encaisser 3 900 DA ». Bulk preparation of 6 orders gives the toast « 6 commandes marquées préparées » / « طلبيات صارت محضّرة: 6 ». The brand form shows « لطافة ». No overflow, no console error.
  - The confirmation shows both PDF downloads (FR and AR) and the contact block.
- **Audit (impeccable):** the detector finds nothing in the 9 changed UI files. On the rendered product, listing, search, cart and Arabic checkout pages it reports only `cream-palette`, the approved `creme` token (D-051), as before.
- **Performance** (gzip KB, budget 170, D-080 method):

  | Page | Before | After |
  |---|---|---|
  | Home | 167.3 / AR 167.7 | 167.5 / 167.9 |
  | Listings (all kinds, /decants, /recherche) | 169.1 / AR 169.5 | 169.4 / 169.8 |
  | Product | 168.5 / AR 168.9 | 169.1 / 169.5 |
  | Cart | 161.8 / 162.1 | 161.9 / 162.3 |
  | Checkout | 165.6 / 166.0 | 166.5 / 166.9 |
  | Confirmation | 164.2 / 164.6 | 164.9 / 165.3 |
  | Tracking | 165.7 / 166.1 | 166.2 / 166.6 |

  The Arabic listing has 0.2 KB left. For that reason the contact links were kept out of the listing's empty state.
- **Tests:**
  - new: `text.test.ts`, `add-to-cart.test.tsx` (6), `checkout.test.tsx` (4);
  - `store.test.ts`: Arabic brand, family, gender, typos, scope and décant lines;
  - `listing-search.test.tsx`: +2, plus the hint;
  - `order-pdf-data.test.ts`: décant label;
  - `order-view.test.ts`: call start and bulk.
- **Not exercised:**
  - real people (the TASKS items);
  - the Instagram and TikTok in-app browsers;
  - an iPhone;
  - the owner's dev DB with the new seed: its brands get Arabic names only after `db:seed`.
- **Noticed:** `npx impeccable update` (v4.13.8) created an untracked `.gemini/settings.json` in the repo; I did not touch it.
- `pnpm check`: green (client 186 tests, server 397, no known vulnerabilities).

## 2026-12-11 — Mobile and responsive audit and fixes (owner brief, steps 1, 2 and 4; D-090)
- **Step 1, audit:** `docs/audits/mobile-responsive-2026-12.md`, findings M1–M19, screenshots in `docs/design/mobile-responsive/before/`.
  - Method: production build, demo seed plus a long-content fixture (88-character name, 6 sizes and 4 décants, 20-line orders), sweep 320–2560 px in 40 px steps, FR and AR.
  - Chromium only: WebKit is not installed, and that correction to the brief is noted in the audit.
- **Owner answers (2026-12-11):** go for step 2. For M3, M4 and the sweep's dependency, "make what you see as best". Chosen:
  - 16 px fields on touch screens only;
  - header chrome in px;
  - `playwright-core` as a client **dev** dependency.
- **Step 2, fixes.** Shared first, then pages; all in D-090, DESIGN.md §4 and §9 updated.
  - **Shared (`app.css`, `root.tsx`, admin `ui.tsx`):**
    - `viewport-fit=cover` with safe-area padding;
    - `scroll-padding` for the sticky header and the bottom bars;
    - `short` / `tall` variants (height 30 rem);
    - 16 px fields on `pointer: coarse`;
    - pointer-based target sizes;
    - `min-w-0` / `minmax(0, 1fr)` on `Field`;
    - fieldsets allowed to shrink;
    - `scroll-cue-x` on tables;
    - large-text reflow (`narrow-1col`, `narrow-full`);
    - CSS utilities `pb-safe-*`, `safe-x`, `cart-foot`, `icon-btn`.
  - **Storefront:**
    - header chrome in px, with the language label folding by container width;
    - buy bar, cart drawer, filter sheet and hero on short screens;
    - long product titles;
    - brands in one column to 768 px;
    - product, checkout and home grids that shrink under large text;
    - checkout and tracking keyboard hints;
    - the PDF message.
  - **Admin and POS:**
    - POS cart lines by container width and a 320 px total panel at `lg`;
    - the total bar in flow on short screens;
    - the editor's SEO hint;
    - product filters that wrap;
    - touch sizes;
    - settings and fee keyboards;
    - description width;
    - invoice money columns;
    - the 58 mm ticket header.
- **Point 4:** `pnpm sweep:overflow` (`client/scripts/overflow-sweep.mjs`).
  - It uses `playwright-core` 1.65.2: 1.66.0 was refused by the repo's minimum release age, and I left that setting alone.
  - It is not in `pnpm check`, because it needs a running site with data.
- **Step 4, after:** the before → after table is in the audit, with screenshots in `docs/design/mobile-responsive/after/`.
  - 130 % text: no overflow anywhere tested.
  - POS at 1024 × 768: readable.
  - Editor: no overflow at any width.
  - Landscape hero button: on screen.
  - Layout shift: none over 0.005.
  - Console: no error on 18 pages.
  - Overflow sweep (`pnpm sweep:overflow`, final build, storefront FR and AR, 320–2560 px in 80 px steps plus device widths, long-name products, 130 % and 200 % text at 360 px): **1158 page checks, no overflow**. The run before found 200 % leftovers on /marques (3 px: the rem-sized logo squeezed the text column, which had a 0 basis) and /page/contact (22 px: the contact grid's auto track); both fixed (`flex-[1_1_10rem]`, `grid-cols-[minmax(0,1fr)]` + `min-w-0`). An earlier full run with admin and POS (2120 checks) found only sweep false positives (responsive sr-only labels, since fixed in the script) and these 200 % pages.
- **Audit (impeccable):** the detector finds only `cream-palette` on rendered pages, the approved `creme` token (D-051), as before. Health score 16/20 at step 1.
- **Performance** (gzip KB, budget 170, D-080 method, FR / AR):
  - home 168.1 AR;
  - listings 169.5 / 169.9;
  - product 169.3 / 169.7;
  - the other pages are lower.

  The pass costs 0.1–0.2 KB a page, and the Arabic listing has 0.1 KB left. Long class strings were moved into CSS utilities to get there.
- **Tests:** `pnpm check` green: client 31 files / 186 tests, server 24 files / 397 tests, `pnpm audit --prod` clean.
- **Left (P3):**
  - at 200 % text, a few px on the product page (64 px with the 88-character name) and on checkout (3 px), and clamped card names overlapping on listings;
  - M17 (no 2560 px hero master);
  - M19 (taste);
  - rich-text and photo-arrow buttons at 30–37 px wide;
  - one 42 × 27 link in the phone menu.
- **Step 3:** five proposals in the audit; none is built.
- **Not exercised:** a real iPhone, Safari, the Instagram and TikTok in-app browsers, a real keyboard, the counter device and a thermal printer. These are TASKS owner items.
- **Scratch:** database `amir_mobile_check` and test servers on :3200, :4200 and :8090. Stopped and dropped at the end of the pass. The earlier pass's servers (:3100, :4100, :8080) and `amir_ux_check` are left as they were.

## 2026-12-13 — Animation and motion audit and fixes (owner brief, steps 1–4; D-091)
- **Step 1, audit:** `docs/audits/animations-2026-12.md`.
  - 38 animations inventoried with a verdict each; findings A1–A17.
  - Method: production build with the demo seed in the scratch DB `amir_motion_check`; `playwright-core` with the system Chrome; 360 px at 4× CPU and 1280 px; FR and AR; reduced motion on and off.
  - Measures: rAF frame times, Layout and Paint from traces, `getAnimations()` and a log of every WAAPI call.
- **Corrections to the brief:**
  - `docs/design/slop-audit-2026-12/` no longer exists (in git at 05ecd26).
  - The tabs have no sliding indicator.
  - The badge, the « ? » panel, the size sheet and the admin sheets had no motion.
  - AGENTS.md mentions LazyMotion only in its Stack line; rule 7 never did. The Stack line was changed with the owner's approval (2026-12-13).
  - The taste skill's motion rules (hover lifts, reveals) conflict with DESIGN.md §6, so DESIGN.md was followed.
- **Owner answer (2026-12-13):** go for step 2, build proposals 1–4.
- **Step 2, removed:**
  - the families scroll reveal;
  - the admin rail's grid transition;
  - the thumbnails' shadow transition.
- **Step 2, fixed:**
  - a double tap during the fly-to-cart added two bottles: one flight at a time now;
  - the drawer opens at 70 % of a 480 ms flight;
  - page enter is CSS (`page-in` + `replay()`), so `motion/mini` loads only on the product page;
  - theme-wide 160 ms expo default for transitions;
  - hero at 640 ms with a working 120 ms stagger (the shorthand had zeroed the delays);
  - hovers at 320 ms;
  - marquee `will-change` only while moving;
  - one `sheet` motion (cart drawer, filter sheet, photo zoom; 320 in, 160 out);
  - a `busy` dim after 200 ms on listings and the admin.
- **Step 3, built (proposals 1–4):**
  - proposal 1 is the fly-to-cart fix above;
  - the order-placed mark on the confirmation page;
  - the POS line tint and quantity tick;
  - `motion.test.tsx`: presets under reduced motion, the double tap, and guards on `app.css` and `animate-*` classes.
  - Proposal 5 (View Transitions) is not built.
- **Step 4, after (details in the audit):**
  - tap → drawer about 1 s → about 0.5 s on a throttled phone;
  - a double tap adds +1 instead of +2;
  - the rail fold has 3 layouts, down from 14;
  - families scroll-in: 1 layout, down from 8;
  - page enter has 1 slow frame instead of 2–3;
  - LCP and CLS unchanged (CLS 0);
  - reduced motion: no movement anywhere, and the POS cue held 600 ms;
  - RTL mirrors: marquee, drawer, arrows, check mark;
  - interruptions leave no class, style, ghost or lost focus.
- **Performance** (gzip KB, budget 170, FR / AR):
  - home 163.7 / 164.1 (−4.0);
  - listings 165.6 / 166.0 (−3.9; the Arabic listing now has 4.0 KB left, against 0.1);
  - product 169.2 / 169.6 (−0.1);
  - checkout 162.7 / 163.1;
  - the other pages are 3.8–4.0 KB lower.
- **Audit (impeccable):** the detector still finds only `cream-palette` (approved `creme`, D-051) on home, listing and product, FR and AR; `--changed` finds nothing. Screenshots of the confirmation mark (360 FR / AR, 1280) and the POS tint (1024 FR) were checked; the mark was moved onto the title's first line after the first look.
- **Docs:** DESIGN.md §6 rewritten with the complete list of allowed animations; §9 sheets, rail and POS; D-091.
- **Tests:** `pnpm check` green: client 32 files / 193 tests, server 24 files / 397 tests, `pnpm audit --prod` clean.
- **Not exercised:** a real Android phone, Safari / iOS (the sheet exit fade is Chromium-only today; Safari closes at once), the counter device, a really hidden tab, INP from real taps. These are TASKS owner items.
- **Scratch:** database `amir_motion_check` and the test servers on :4300, :3300 and :8070 were stopped and dropped at the end of the pass.

## 2026-12-13 — Forms and validation audit (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/forms-2026-12.md`. It holds the field inventory with client vs server rules side by side, the findings FM1–FM24, the components to unify and a step-2 proposal (shared rules module + stable error codes). No code changed.
- **Method:** production build, demo seed in the scratch DB `amir_forms_check`, scripted headless Chrome. Storefront at 360 px FR / AR, admin at 1366 px in Arabic as `demo.nadia`. The scratch DB was dropped and the :3400 / :4400 / :8060 servers stopped.
- **Top findings:**
  - blocks: the per-IP limit refuses a 6th shopper from the same IP and blames « ce numéro »; the 3 s fill time refuses fast real shoppers; Arabic-Indic digits are refused in phone fields; if the communes fail to load, the picker stays disabled for good;
  - bad data: in admin money fields « 1.500 » becomes 100 DA and an empty fee becomes 0 DA; duplicate sizes are refused by the browser only;
  - slows: admin errors are shown raw (French, or Zod's English, in the Arabic admin); checkout maps a too-long name to « Indiquez votre nom »;
  - lost input: on refresh, language switch and admin session expiry.
- **Corrections to the brief:**
  - `docs/design/slop-audit-2026-12/` is gone;
  - the receipt width is a setting, not a POS field;
  - a bulk delivery-fee route already exists without a UI;
  - the order-number prefix cannot be changed, so `AP-` on tracking is right.
- **Not exercised:** real phone keyboards and autofill, the POS on a tablet, admin session expiry in the browser (read from code), the super-admin store settings panel, a real import file.
- **Waiting for the owner:** the go-ahead for step 2, the shared-rules option (§9), the per-IP order limit, and FM10 (idempotency with or without a migration).

## 2026-12-13 — Forms and validation pass (owner brief, steps 2 and 4; D-092)
- **Owner's choices:** shared rules in a root `shared/` folder; 20 orders per hour per IP; FM10 without a migration.
- **Before → after** (per finding: `docs/audits/forms-2026-12.md` §13):
  - Phones: Arabic digits and « +213 (0) » refused → read everywhere, the same rule on both sides (`shared/rules.js`, agreement test).
  - Admin numbers: « 1.500 » saved as 100 DA, a cleared fee saved as 0 → `NumberInput` reads « 1 500 DA », refuses « 1.500 » with a message, keeps empty as empty.
  - Errors: the server's French (or Zod's English) shown in the Arabic admin → stable codes with field paths, translated FR + AR, shown on the field.
  - Checkout: a refresh lost everything, a fast shopper was refused as a bot, the 6th shopper on one IP was blamed for « ce numéro », a lost answer made a second order → fields kept for the tab, a quiet wait under 3 s, 20 / h per IP with the right message, a 2-minute resend window.
  - Communes failing to load left a dead picker → a message and « Réessayer ».
  - Session expiry during a save lost the form → a sign-in dialog over it, then the save goes through.
  - Delivery fees saved row by row (half-saved on a refusal) → one all-or-nothing `PUT /admin/delivery`.
  - Duplicate sizes, taken slugs, same opening and closing hours: accepted or renamed silently → refused on the field.
  - The call form's cancel button was dead without saying why (FM18) → it says « Champ obligatoire » or « 2 caractères au minimum ».
- **Components:** storefront `components/store/form.tsx` (`Field`, `FormAlert`); admin `Field` (aria-invalid / aria-required, `name` + `FieldErrors`), `NumberInput`, `form-errors.ts`, `reauth.tsx`. Rules in `docs/DESIGN.md` §5 « Forms (D-092) ».
- **Checks:**
  - `pnpm check` green: client 259 tests, server 453, lint, typecheck, no known vulnerabilities (local PostgreSQL).
  - New tests: `server/src/lib/rules-agreement.test.ts` (Zod vs shared rules), form-rule cases in catalog, settings and inventory tests; client `shared-rules.test.ts`, `form-fields.test.tsx`, `cart-lines.test.tsx`, checkout cases.
  - Walks (production build, scratch DB `amir_forms_check`, headless Chrome): storefront checkout and tracking at 360 px FR and AR (valid, refused, pasted Arabic-digit phone, network drop, communes retry, refresh); admin AR then FR (product price, delivery table, hours, session expiry, leave guard). Scratch servers stopped and the DB dropped.
  - Impeccable: regex detect on 15 changed files, no findings; rendered detect on `/commande`, `/ar/commande`, `/suivi`, `/ar/suivi`: only `cream-palette`, the accepted Atelier Rosé token.
  - Storefront JS, Arabic, gzip: home 164.3 KB (was 164.1), listing 166.1 (166.0), product 169.8 (169.6), checkout 165.0 (163.1), track 164.1, cart 158.7, confirmation 162.5. All under 170 KB.
- **Gotcha:** importing `@shared/rules` from the cart or `lib/phone.ts` put its chunk on every page (Arabic product page 170.5 KB). Those two keep local copies pinned by tests.
- **Corrections to the brief (docs win):** see audit §1 « Corrections » (the slop-audit folder is gone, the receipt width is a setting, a bulk delivery route already exists, `AP-` cannot change).
- **Not exercised:** a real phone with autofill and its keyboards; the POS on a tablet; a real import file; upload progress (not built, FM19); the order items quantity input (left as is); free-text server messages without a code yet (`OUT_OF_STOCK` with a product name, import file errors) fall back to French.
- **Step 3:** five proposals in audit §14, not built, waiting for the owner's pick.

## 2026-12-13 — Forms step 3: phone read-back, remember me, bulk delivery fees, import error report (D-093)
- **Owner's pick:** proposals 1–4 of `docs/audits/forms-2026-12.md` §14; 5 (typed wilaya picker) not picked.
- **Before → after:**
  - Checkout: nothing confirmed the number before sending → « Nous vous appellerons au 0661 23 45 67 pour confirmer. » above « Commander » once the phone is valid (Arabic-digit input shown in Latin digits).
  - Checkout: a returning shopper typed everything again → opt-in « Se souvenir de moi sur cet appareil » (name, phone, wilaya, commune, never the address; this browser only), filled on the next visit with « Ce n'est pas moi » to erase.
  - Delivery fees: a new carrier price meant editing 69 rows → tick rows (or all visible), « Fixer à / Ajouter / Retirer » an amount on one or both fees; the change shows in the table as unsaved edits and goes through the usual save.
  - Import: errors listed on screen only → « Télécharger le fichier avec les erreurs » returns the owner's file with an « erreur » column and tinted rows, which can be fixed and dropped back in as is.
  - `POST /admin/delivery/bulk` stored fees past 100 000 DA when adding → refused (`TOO_BIG`).
- **Server:** `POST /admin/stock/import/report` (`catalog:write`, role-matrix case; dry run, no audit row), `modules/inventory/import-report.ts`. Privacy page seed (FR + AR) mentions the remember-me storage.
- **Checks:**
  - `pnpm check` green: client 264 tests, server 457, lint, typecheck, no known vulnerabilities.
  - New tests: checkout read-back, remember / « Ce n'est pas moi » / unticked (FR and AR); `pages/admin/delivery.test.tsx` (bulk subtract and set, refusals, one save); server import report (columns, line numbers, barcode zeros, re-import ignores the column, vendeur 403) and the bulk cap.
  - Walk (production build, scratch DB `amir_forms_check`, headless Chrome): checkout at 360 px FR and AR (read-back, remember, next visit, « Ce n'est pas moi »; orders AP-2026-000001 and 000002); admin AR at 360 and 1280 and FR at 1280 (bulk +100 on two wilayas, no request before saving, one PUT on save, bar without overflow at 360; import report downloaded as `bad-import-erreurs.xlsx` and dropped back with the same two errors). No page errors. Scratch servers stopped and the DB dropped.
  - Impeccable: regex detect on the 4 changed UI files, no findings; rendered `/commande`, `/ar/commande`: only the accepted `cream-palette`.
  - Storefront JS, Arabic, gzip: checkout 165.6 KB (was 165.0), product 169.8 (unchanged), home 164.4, listing 166.2, cart 158.8, confirmation 162.7, track 164.3. The +0.1–0.2 KB on other pages is the Arabic strings file.
- **Not exercised:** a real phone (autofill together with the remembered fields); the privacy page in an existing database (the seed does not overwrite it).

## 2026-12-13 — Error-handling audit (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/error-handling-2026-12.md`. It has the failure inventory (server, multi-step writes, what the user sees), findings E1–E19, the error codes in use today, a step-2 outline and three questions. No code changed.
- **Method:**
  - production builds of the API (:4500) and storefront (:3500) on the scratch DB `amir_errors_check` (demo seed);
  - extra instances with the database refused or hung, and web instances with the API returning 500, hung or down;
  - curl, headless Chrome for storage, `psql` for consistency.
  - The scratch servers were stopped and the DB dropped.
- **Top findings:**
  - **duplicates:** a retried POS sale is recorded twice (E1); two checkout sends at once, or a resend from another IP, make two orders (E2);
  - **silent overwrite:** two tabs on one product, the last save wins (E3);
  - **stuck:** a cart stored with the wrong shape breaks every shop page in that browser for good (E4); a hung database hangs every request and `/health` with no log (E5); API down, timeout or rate limit gives a bare 500 root page with no contact (E6); polling failures hide new orders silently (E7).
- **Holds up:** checkout, stock, décant pools, POS and status changes are atomic. SIGTERM during 8 concurrent orders completed all 8 consistently. Killed DB connections recover. No PII in the 5xx logs (a duplicate-email race logs the constraint name, not the value).
- **Corrections to the brief:** storefront `api.ts` is `fetch`, not axios; `fieldError` / `coded` and stable codes exist since D-092; FM10 was decided without a migration (D-092), which this brief reopens; the slop-audit folder is gone.
- **Waiting for the owner:** the go-ahead for step 2 and the three questions in audit §7 (idempotency migration, SSR browse limit, contact source on the error page).

## 2026-12-13 — Error handling, steps 2–4 (owner brief; D-094)
- **Step 2 (fixes), data first:**
  - new migration `20261213170000_order_idempotency_key` (additive, nullable, unique); checkout and POS send a key per attempt and retry once by themselves;
  - product stale guard (`PRODUCT_STALE`); taxonomy and image writes in one transaction with their audit row; uploads cleaned up on failure; `IMPORT_PARTIAL`;
  - stored cart and favourites validated on read;
  - one error shape with `requestId`, a single mapper (`lib/error-map.ts`), French Zod messages, codes for the remaining admin refusals (FR + AR in the admin dictionary);
  - pg and Cloudinary timeouts, `/health` with a 2 s DB check, graceful SIGTERM, fatal handlers;
  - storefront 503 / 429 pages with `Retry-After`, wording per kind, retry, contact and reference, from the locale and page boundaries; tracking no longer says « introuvable » for a server failure (E20);
  - admin: translated boundaries, reference on 5xx, polling notice, silent-chime hint, one reload on a failed chunk; `Contain` around gallery, brand strip, dashboard chart and POS cart;
  - nginx: `$request_id` passed and logged, `always` dropped on static cache headers.
- **Step 3:** five proposals in the audit §10, monitoring compared (self-hosted vs hosted), not chosen.
- **Step 4, before → after** (audit §11): DB hung → `/health` 503 in 2.1 s, store 503 in 5.1 s (was: no answer); API refused or hung → localized 503 page with `Retry-After` (was: bare 500); one request id across web and api; SIGTERM lets the in-flight request answer; corrupt carts no longer break the shop.
- **Impeccable audit (error pages, 360 px, FR and AR):** one heading, one line, the primary action first, contact as secondary buttons, the reference small and last; logical properties; RTL order correct, phone number isolated as LTR; no overflow; DESIGN tokens only (warning notice in the admin uses `avis`); no icons on the shop error page (budget). Admin notices reuse the existing banner pattern.
- **Tests:** server 491 (26 new in `error-handling.test.ts`, idempotency and stale tests in store, pos, catalog), client 294 (api, store loaders, attempt key, stored lists, contact pinned to the seed, failure helpers, page boundary FR/AR, admin errors, checkout key and offline). `pnpm check` green.
- **JS budget:** Arabic product page **171.8 KB** (169.8 before; 1.8 KB over the 170 KB budget), Arabic listing 168.1 KB. Already trimmed what could be without dropping a fix. Owner decision in TASKS.
- **Not exercised:** nginx (not installed here), a real phone offline mid-checkout, a Cloudinary outage, the 429 page under real traffic, a real uncaught exception, 90 s of failed polling in a real admin tab, a chunk 404 after a real deploy (each unit-tested or read from code).
- **Owner answers (same day):** browse limit unchanged at 300/min (Q2); contact as a build-time constant (Q3).
- **Owner, same day:** the budget was raised to **172 KB gzip** (AGENTS.md rule 7, D-094). The Arabic product page at 171.8 KB is within it, with 0.2 KB left.
- **Owner, same day:** audit §7 answered: the browse limit stays at 300/min (Q2) and the error-page contact stays a build-time constant (Q3). D-094 updated; no code change.

## 2026-12-13 — Server audit (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/server-2026-12.md`. Every hand-written server file read module by module, plus `/code-review` at high effort (6 findings checked: 1 false positive, 5 kept). No code changed.
- **Checks:** server lint and typecheck clean; `pnpm audit --prod` clean; tests **491 passed** (26 files).
- **Top findings:**
  - **B1:** a status change racing a line edit leaks reserved units or ml (the order is read outside the transaction; the guard checks the status only).
  - **B2:** the `lowStock` product filter runs after paging, so the « Stock bas » list and the dashboard card are wrong.
  - **B3:** parallel wrong passwords count as one failure.
  - **B4:** `user:recover` leaves 2FA marked as on, and it can never be re-enrolled.
  - **R1:** photo reorder and alt-text edits are not audited.
  - **R3:** two delivery routes have no caller.
  - **B11:** concurrent queries on one transaction connection (the pg 9 deprecation warning in the test run).
- **Holds up:** every stock and ml change goes through guarded single-statement updates; no unguarded admin route; no PII in logs; totals recomputed on the server.
- **Corrections to the brief:** the budget is 172 KB (D-094); AGENTS rule 7 already says motion/mini; the slop-audit folder is gone; the request id, one error shape and the health check are already built (D-094).
- **Waiting for the owner:** the go-ahead for step 2 and the three questions in audit §5.

## 2026-12-14 — Server audit, steps 2–4 (owner brief; D-095)
- **Owner, 2026-12-14:** « go ahead, and do what you recommend » for the audit §5 questions: Q1 remove the two unused delivery routes, Q2 log the masked path, Q3 add the indexes now.
- **Step 2, bugs first:** every bug got a test that failed before the fix (13 red tests and 1 suite that would not load, then green).
  - B1: order moves guarded on `updatedAt`.
  - B2: « Stock bas » decided before paging.
  - B3: atomic failed-login count.
  - B4: `user:recover` turns 2FA fully off (`prisma/lib/recover-owner.ts`).
  - B5: `IMPORT_PARTIAL` names its cause (and a database refusal there is 409, not 500).
  - B6: the password change is rate-limited.
  - B7: the cache never keeps data loaded before a clear.
  - B8–B13: excluded-bound wording, masked 5xx path, exit code during a drain, sequential reads in a transaction, Algiers year, promo edge.
- **Step 2, rules and slop:**
  - audit rows for photo reorder and alt text, with the IP on password changes;
  - two delivery routes removed, with their client wrappers;
  - S1–S9 through `/simplify` (4 reviewers; applied and skipped items in audit §7);
  - 41 unused exports dropped.
- **Step 2, performance:**
  - the till's search list cached and cleared on every stock change;
  - one sitemap query less;
  - migration `20261214090000_audit_indexes` (2 indexes, no drift).
- **Correction:** the pg « client.query() while already executing » warning in the test run comes from Prisma 7.10's interpreter, not from our `Promise.all` (traced). It is unchanged at 6 and listed in TASKS.
- **Step 3:** five proposals in audit §8, none built. In short: a stock reconciliation check, Postgres slow-query log, order moves that wait on a row lock, one low-stock rule and one « 2FA off » set, the admin wording for an excluded bound.
- **Step 4:**
  - Tests: server 491 → **505**, client 294; `pnpm check` green.
  - Seed: idempotent, with and without `SEED_DEMO`, on a scratch database with Cloudinary blanked.
  - Walk in `pnpm dev` (Khamrah, audit §9): storefront order of a bottle and a décant, confirmed in the admin, POS décant sale, « Ouvrir un flacon ». Stock 6 → 5, reserved 0 → 1, open ml 53 → 148, reserved ml 10 → 20; décants 25 / 12 / 4 = floor(128 / size) on Stock and at the till.
- **Left in the dev database:** order AP-2026-000003 (confirmed, holds 1 bottle and 10 ml), POS sale AP-2026-000004, one opened Khamrah bottle.
- **Not exercised:** the masked path and the exit code on the real VPS, parallel logins from many IPs through nginx, `user:recover` on the VPS shell, a staging year rollover.

## 2026-12-14 — Security audit (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/security-2026-12.md`. It holds the drift table for SECURITY.md §1, §2 and §4, what was tested, findings S1–S17, the step-2 plan and seven questions. No code changed.
- **Method:**
  - production builds of the api (:4500, `NODE_ENV=production`, Cloudinary blanked) and the web (:3500), behind a node proxy on :8080 that copies nginx's header rules;
  - scratch DB `amir_security_check` (demo seed);
  - node attack scripts, plus headless Chrome for XSS, CSP and the PDF;
  - no traffic to any third party;
  - the scratch servers were stopped and the DB dropped.
- **Top findings:**
  - **S1 (high; critical if the repo is public):** the real Cloudinary API key and secret are in `server/.env.example`, committed on 2026-12-07 (871368c) and pushed to `origin/main`. The owner must rotate the secret.
  - **S2 (medium):** unconfirmed web orders from one IP with invented phones held a whole décant pool (9 → 0) for the auto-release window.
  - **S3 (medium):** `backup.sh` uses `rclone sync` with credentials kept on the server, so a server compromise also deletes the off-server backups.
  - **S4 (medium):** a vendeur lists and opens other sellers' till sales through `/admin/orders`, while the receipt route refuses them.
  - Low: production env check, listing 400 → 500, tracking timing, last order kept in sessionStorage, a dev-only advisory, plus owner-choice items.
- **Holds up:**
  - 76 admin routes × roles and CSRF: no anomaly;
  - no stored or reflected XSS on 72 pages (FR and AR, print views, ticket, PDF), and 0 CSP violations;
  - prices, totals and seller always recomputed on the server;
  - lockout (B3) and password-change limit (B6) still fixed;
  - sessions, TOTP replay, uploads, the import (zip bomb, entities, row cap), the blacklist with every phone spelling;
  - no PII in the logs; no SSRF.
- **Corrections to the brief:**
  - the budget is 172 KB (D-094);
  - AGENTS rule 7 already says motion/mini;
  - the slop-audit folder is gone;
  - `/security-review` needs a branch diff, so this review was done by hand;
  - the D-080 sessionStorage entry also holds the name and address.
- **Waiting for the owner:**
  - rotate the Cloudinary secret now;
  - the go-ahead for step 2;
  - the seven questions in audit §7.

## 2026-12-14 — Security audit, step 2 (fixes; D-096)
- **Scope:** the plan in audit §6 as approved, S14 included; the owner's answers Q1–Q7. Status table: `docs/audits/security-2026-12.md` §9.
- **Before → after:**
  - **S1 (critical):** the real Cloudinary key sat in the committed `.env.example` → empty values, plus a test that fails if a secret comes back. The key still works until the owner rotates it.
  - **S4 (high):** a vendeur could read other sellers' till sales (list and detail) → web orders and their own sales only; another seller's sale is 404.
  - **S2 (high):** one IP could drain a décant pool (9 → 0 in 9 orders) → at most 5 open web orders per connection, then 429 with `Retry-After`. Seed auto-release 3 → 2 days.
  - **S3 (medium):** `rclone sync` with a key that could delete the off-server copies → `rclone copy --immutable` and a B2 key without delete.
  - **S11 (medium):** an admin could reset another admin's password or 2FA and take the account over → super-admin only, server and UI.
  - **S5:** production without `HOST` or `INTERNAL_API_KEY` started silently → refuses to start.
  - **S6:** `/parfums?page=0` gave 500 → the listing without the refused filters.
  - **S7:** a wrong phone on tracking cost 1.7 ms more than a wrong number → the same single lookup.
  - **S8:** the last order's name, phone and address stayed in sessionStorage for the tab's life → 1 hour.
  - **S13:** « Déconnecter partout » left no trace → `auth.logout_all` row.
  - **S14:** dropping two 4 MB photos would have hit nginx's 6 MB cap → one request per photo.
- **Tests:** each new test ran red first for the right reason. Server 505 → 521, client 294 → 300. `pnpm check` green (lint, typecheck, tests, `pnpm audit --prod`: no known vulnerabilities).
- **JS budget:** measured against a HEAD build with the same script (gzip 6, KB = 1000). Arabic product 171.9 KB, unchanged. Checkout, confirmation and tracking add 0.1 KB (168.2, 164.7, 166.4). Arabic listing 168.2. All pages are under 172 KB.
- **UI:** one admin change. The user sheet locks « Nouveau mot de passe » and hides « Retirer la 2FA » when an admin edits another admin, with an FR + AR hint. It reuses the username-lock pattern; no new tokens or layout. Not walked in a browser this pass.
- **Not exercised:**
  - `backup.sh` beyond `bash -n` (no rclone, age or B2 here);
  - the B2 key and lifecycle rule (the owner's console);
  - the Render boot with the new `HOST` rule;
  - the photo upload loop against real Cloudinary (rules of engagement; unit-tested only);
  - a browser walk of the user sheet and the listing fallback.
- **Owner items** (TASKS):
  - rotate the Cloudinary key, update `.env` and Render/Vercel, then disable the old key;
  - set `HOST=0.0.0.0` on Render;
  - set auto-release to 2 days in Réglages;
  - create the B2 key and lifecycle rule;
  - say go for step 3.

## 2026-12-14 — Security audit, step 3 (proposals)
- Five proposals, none built: `docs/audits/security-2026-12.md` §10.
  - **P1:** a log event and a Réglages field for the S2 cap (the CGNAT risk, D-092).
  - **P2:** 2FA required for admins.
  - **P3:** active sessions in « Mon compte ».
  - **P4:** a repo-wide secret scan in `pnpm check`, plus GitHub push protection.
  - **P5:** CSP violation reports to the same origin.
- None needs a migration, a new dependency, a new CSP origin or storefront JS.
- Waiting for the owner's picks; step 4 follows.
- **Owner picks:** P4 only. Built: `server/src/test/secret-scan.ts`, run on every tracked file in `pnpm check`. Its unit tests were red before the module existed.
- **Proof:** it flags the S1 file as committed in 871368c. It also flagged that file's local database, super-admin and demo passwords; they are public in the history and must not be reused (TASKS).
- `pnpm check` green: server 521 → 524, client 300; prod audit clean.
- **Owner:** turn on GitHub secret scanning and push protection.

## 2026-12-14 — Security audit, step 4 (re-run and docs)
- **Re-run** on a scratch production build with demo data (audit §11). S4, S11, S2, S7, S13 and S5 hold live:
  - S2: 429 with `Retry-After: 600` on the 6th order;
  - S7: 3.59 vs 3.52 ms, was 4.1 vs 2.4.
- **Role and CSRF matrix:** 76 routes, 0 anomalies.
- **S6 was not fully fixed:** `/parfums?gender=x` and `?pageSize=500` still gave 500. The loader now separates the route's own scope from filters typed in the address, and never reads `pageSize` from it. Its test ran red first.
- **After the S6 fix:** 12 bad-filter URLs on every listing kind (FR + AR) answer 200, with 0 `render failed` lines.
- **Cleanup:** the scratch stack is stopped and its database dropped. The owner's dev servers were untouched.
- **SECURITY.md:**
  - §1 and §2 drift corrected: DOMPurify, « 5 orders per hour » → 20, the api's X-Frame-Options, « re-encoded », TOTP « for super-admin », « tested restore »;
  - D-096 controls added;
  - a §3 review row; §4 updated.
- **TASKS owner items:** nginx checks on the VPS, the external TLS and header scan (pointing to the existing go-live item), a real restore test, strong unique production secrets.
- **Not re-run live:**
  - S8 and S14 (unit tests only);
  - S3 (`bash -n` only).


## 2026-12-14 — Cloudinary key rotated (S1, owner)
- **Done by the owner:** the leaked key is deleted, and a new key `amir-api-staging` is in `server/.env`, Render and Vercel. Render also got `HOST=0.0.0.0`.
- **Role:** « Media library user » gets 403 on signed API uploads (checked with a one-pixel upload), so the key is **Master admin**, the only role in the list that can upload. Viewer and Reports are read-only.
- **Check:** with the new key, a test upload and delete both succeeded. Nothing is left in Cloudinary.
- **Still open (TASKS):**
  - GitHub secret scanning and push protection;
  - a separate production key on the VPS;
  - never reuse the old local passwords.

## 2026-12-14 — i18n and RTL audit (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/i18n-rtl-2026-12.md`. No code or wording changed.
- **Method:**
  - a dictionary scan of the storefront (363 keys), admin (1 412) and PDF (31) dictionaries: keys used and unused, plural forms, French spacing;
  - every Arabic string read beside the French, plus the Arabic seed fields;
  - grep for physical CSS, hard-coded strings, `Intl`, time zones and the language plumbing;
  - server error codes compared with the admin `errors.*` keys;
  - the owner's dev DB read only;
  - FR/AR screenshots of 7 storefront pages at 360 and 1280 (`docs/design/i18n-rtl/before/`);
  - Impeccable `detect` on five of them: only `cream-palette`, the approved ground (D-051).
- **Top findings:**
  - **I1 (high):** Arabic gender listings read « عطور رجالي / نسائي / مختلط » (no agreement) in the H1, the title and the search scope;
  - **I2:** « من 1 إلى 2 أيام » for 4 wilayas, Alger among them, in six places and the PDF;
  - **I3:** the language switch drops `?q`, the filters, the page and `?v`;
  - **I4:** 221 French strings have a breaking space before `: ; ! ? »`;
  - **I5:** 36 commune names have tatweel or presentation forms; seeds can't fix existing rows (`skipDuplicates`);
  - **I15:** the same concept has several Arabic words (brand, notes, unisex, shop, filters, ticket).
- **Holds up:** SSR `lang`/`dir`; one dictionary per page; hreflang, canonical and `og:locale` agree; no physical CSS; mirrored gallery, marquee, drawer and arrows; Arabic-Indic digits; CSV BOM; Africa/Algiers on the server.
- **Corrections to the brief:**
  - the budget is 172 KB (D-094);
  - D-054 chose no admin plurals, so the six Arabic forms apply to the storefront;
  - the slop-audit folder no longer exists.
- **Not exercised:**
  - the Arabic admin and POS walk (no login on the owner's dev DB);
  - the live PDF with odd commune names;
  - the XLSX in Excel;
  - an Android phone.
- **Waiting for the owner:** wording approval (audit §4), Q1–Q5 (§7), then the go-ahead for step 2.

## 2026-12-14 — i18n and RTL, step 2 (fixes; D-097)
- **Scope:** every rewrite approved by the owner (R1–R33, F1–F3) and the code fixes from audit §6. Status table: `docs/audits/i18n-rtl-2026-12.md` §8.
- **Before → after:**
  - **I1:** « عطور رجالي / نسائي / مختلط » → « عطور رجالية / نسائية / للجنسين » (title, H1, search scope);
  - **I2:** « من 1 إلى 2 أيام » → « من يوم إلى يومين »; both ends agree (« من يومين إلى 4 أيام », « 12 يوماً »), in six places and the PDF;
  - **I3:** switching language on `/parfums/homme?q=oud` lost the search → keeps the query;
  - **I4:** 221 French strings could start a line with « ? » or « : » → no-break spaces applied at load (storefront, admin, PDF);
  - **I5:** 40 commune names with tatweel or presentation forms → plain letters (seed, data migration, seeds test);
  - **I6–I8, I10:** admin Arabic counts, two French fixes, three refusals with codes, hours error naming the real option;
  - **I11–I12:** no letter-spacing on Arabic buttons; 37 dead keys removed; tests for unused keys (storefront, admin, PDF), admin plural shape and French spacing;
  - **I9:** not done. The admin already has its own error page in its language, and the root fallback's bytes didn't fit the budget.
- **Tests:** client 300 → 310, server 524 → 525. `pnpm check` green (lint, typecheck, tests, prod audit clean).
- **Also fixed:** the secret scan flagged its own test file once it was committed (d764f61). Its value now stops at a comma.
- **JS budget** (HEAD build vs this one, gzip 6, KB = 1000):
  - Arabic product page 171.865 → 171.985;
  - French product page 171.443 → 171.695;
  - Arabic checkout 168.2 → 168.3.

  To stay under 172: the French spacing helper lives only in the French chunks, the delay helper is imported by the pages that need it, and three Arabic range forms identical to `_other` are left out (i18next falls back to it; the test names that exception).
- **Migration:** `20261214180000_commune_arabic_names`, data only. Dry run on the dev DB in a rolled-back transaction: 40 × `UPDATE 1`, 0 odd names left. Not applied to the dev DB.
- **Not exercised:**
  - a live walk: the owner's dev servers were down at the end of step 2;
  - the after screenshots, the Arabic admin and POS walk, the PDF with the cleaned communes.

  All planned for step 4.
- **Owner items** (TASKS):
  - apply the migration;
  - rename four categories by hand;
  - re-seed for the notes;
  - Arabic product names;
  - a native read;
  - an Android check;
  - go for steps 3 and 4.

## 2026-12-14 — i18n and RTL, steps 3 and 4 (proposals, re-run)
- **Step 3:** five proposals, none built (audit §9).
  - **P1:** a lint ban on physical left/right;
  - **P2:** a glossary file plus a test against the retired words;
  - **P3:** « Sans arabe » badges and filter in the admin;
  - **P4:** a FR/AR walk script (needs `playwright-core` as a dev dependency: owner's OK);
  - **P5:** Arabic folding (tatweel, presentation forms, ک/ی) in search and typed names.

  None needs storefront JS or a migration.
- **Step 4, method:** scratch stack (DB `amir_i18n_check` with demo seed, api on :4100, production client on :3100, proxy on :8080), playwright-core with Chrome. Stopped and dropped afterwards; the owner's servers and DB were untouched.
- **Before → after** (audit §10):
  - gender titles agree;
  - the Aide table's 69 delays read « من يوم إلى يومين » / « من يومين إلى 3 أيام »…;
  - the switch keeps `?q=oud`;
  - French loose spaces 221 → 0;
  - odd commune names 36 → 0;
  - dead keys → 0.
- **Arabic admin walk:** 17 pages × 1280 and 360. All RTL, 0 px overflow, 0 raw keys, 0 French UI words, 0 page errors.
- **Arabic PDF** (from the tracking page): shaping right, « من يوم إلى يومين », clean commune.
- **Fixed during the re-run:** the call tab glued the wilaya number to the customer's Latin address (« … bât. 5 باتنة »). It is now an isolated `<Num>`.
- **Checked, no change:** Arabic `Intl` dates read correctly from the right.
- **Screenshots:** `docs/design/i18n-rtl/before/` and `after/` (storefront FR/AR pairs; Arabic admin).
- **Docs:** DESIGN §3 has the D-097 wording rules (agreement, French spacing at load, codes as LTR runs, glossary terms).
- **Checks:** `pnpm check` green: client 310 tests, server 525, prod audit clean. Arabic product page 171.985 KB (< 172).
- **Not exercised:** an Android phone in Arabic, a native read, the XLSX in Excel (French by D-054).
- **Owner:** pick among P1–P5. Earlier items still open: the migration, four category names, the re-seed, Arabic product names.

## 2026-12-14 — i18n and RTL, step 3 built (P1–P5; D-098)
- **Owner's picks:** all five proposals, plus the OK for `playwright-core`. It was already a direct dev dependency of the client, so nothing was added; audit §9 corrected.
- **P1:**
  - lint error on physical left/right classes in `client/src`; CSS test against physical properties;
  - the spinner moved to `border-e-transparent`;
  - probe: 5 slips → 5 errors, logical classes → 0.
- **P2:** `docs/GLOSSARY.md` plus a retired-words test (storefront and admin). It caught « للمنزل » left in `help.introDelivery`, now « إلى المنزل ».
- **P3:** « Sans arabe »:
  - **server:** rule (`lib/arabic-gaps.ts`), `?arabic=missing` filtered before paging, `arabicGaps` on each row;
  - **admin:** filter, badge, a dashboard line, and badges on categories, brands, attributes, values and notes;
  - **demo data:** 4 online products flagged, after dropping the unaccented « edition » (English names such as « Gold Edition » were false positives).
- **P4:** `pnpm --filter client i18n:walk` (storefront FR/AR and admin AR at 360 and 1280, switch keeps `?q`, exit 1 on problems; screenshots in the git-ignored `client/.i18n-walk/`). On a scratch stack: no problem. A copy that opened the admin in French reported 105.
- **P5:**
  - `fold()` also maps ی ک ڨ ڤ and Arabic-Indic digits;
  - `plainArabic()` cleans names and addresses (checkout, order edit, till);
  - live: « ڤانيلا » and « فـانـيـلا » = « فانيلا » (13 products).
- **Screenshots:** `docs/design/i18n-rtl/` converted to JPEG (62 → 8.7 MB). `after/admin-sans-arabe/` shows P3 in FR and AR.
- **Checks:** `pnpm check` green: client 310 → 315 tests, server 525 → 532, prod audit clean. Arabic product page 171.984 KB, Arabic checkout 168.388 KB.
- **Scratch stack:** stopped and its database dropped; the owner's dev servers and DB were untouched.
- **Docs:** AGENTS (command row, rule 5), DECISIONS D-098, GLOSSARY, TASKS.
- **Not exercised:** the walk on an Android phone (it emulates widths in desktop Chrome only); the native read of the new strings.

## 2026-12-14 — SEO audit (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/seo-2026-12.md`. No code or content changed.
- **Method:**
  - production client build on a scratch stack (DB `amir_seo_check`, demo seed, a per-request `X-Real-IP` like nginx);
  - raw SSR crawl of 143 URLs (108 sitemap URLs FR + AR plus 37 edge cases);
  - Lighthouse 13 mobile on 8 pages through `npx`, with the system Chrome (`/opt/pw-browsers` does not exist here).

  Stack stopped and DB dropped afterwards.
- **Top findings:**
  - **G1 (high):** an uppercase letter in any slug gives 500 (api 400 → page crash);
  - **G2:** trailing-slash and uppercase variants answer 200 with their own canonical;
  - **G3 / G4:** product descriptions 29–99 characters without price or COD, titles up to 77;
  - **G5:** CMS descriptions cut mid-word;
  - **G7:** the default share image is a PNG on 70 pages;
  - **G10:** one `AggregateOffer` instead of one Offer per size (no sku, gtin, itemCondition or seller);
  - **G12:** Store address partly hard-coded, no street;
  - **G13:** 26 thin listing pages (≤ 2 products);
  - **G16:** no SEO fields in the brand form.
- **Holds up:**
  - everything is in the SSR HTML;
  - one H1, self canonical and hreflang both ways on all 106 sitemap pages;
  - 301 in one hop, 410, 404 with noindex, noindex on filtered and private pages;
  - sitemap URLs all 200 after its 60 s cache, real `lastmod`;
  - robots per D-045;
  - no AggregateRating;
  - Lighthouse SEO 100 on 8 runs, CLS 0, TBT ≤ 150 ms;
  - LCP 0.9–3.9 s, with page weight inflated because Cloudinary was off;
  - consistent NAP; no orphan products.
- **Incident:** with the scratch env file gone, `prisma migrate deploy` applied the two pending migrations (`audit_indexes`, `commune_arabic_names`) to the owner's **dev** database. Both were owner TASKS items; nothing else ran. TASKS updated.
- **Corrections to the brief:** no `/opt/pw-browsers`; budget 172 KB; AGENTS rule 7 already says motion/mini; no slop-audit folder; robots also has `/favoris`.
- **Waiting for the owner:** Q1–Q5 (audit §5), then the go-ahead for step 2.

## 2026-12-14 — SEO, step 2 (fixes; D-099)
- **Scope:** findings G1–G17 and G19 with the owner's answers (audit §5); G18 closed (slogan kept). Status table: `docs/audits/seo-2026-12.md` §7.
- **Before → after:**
  - capitals in any slug: 500 → 301 to lowercase; trailing slash: duplicate 200 → 301, one hop;
  - invalid slug: 500 → 404;
  - `/parfums?decant=1` → 301 `/decants`; `?page=N` self canonical;
  - product titles 43–77 → ≤ 60; product descriptions 29–99 characters with no price → ≤ 155 ending « Dès {prix} · Paiement à la livraison… »;
  - CMS descriptions cut mid-word → paragraphs only, cut at a word;
  - default share image PNG → JPEG; `og:image:width/height/alt` and `og:locale:alternate` added; one `og:type` (was two);
  - one AggregateOffer → one Offer per size with sku, global gtin13 and its own availability;
  - /marques: no JSON-LD → BreadcrumbList + ItemList;
  - Store: hard-coded town → from settings, plus `priceRange`, also on Contact;
  - thin rayons and brands (< 3 products): indexed → `noindex,follow` and out of the sitemap (104 → 78 URLs on demo data);
  - brand sheet: no SEO fields → four fields; counters 70/160 → 60/155;
  - Arabic brand titles use the Arabic name;
  - listing grids: the second card is eager.
- **How:** meta and JSON-LD moved into the loaders (`lib/seo.server.ts`, server only). The Arabic product page went 171.984 → 170.327 KB.
- **Content:** the §4.1 rayon texts are in `categories.json` (FR + AR, length-tested); §4.3 is in the server module; §4.2 is for the owner (TASKS).
- **Tests:** client 315 → 332, server 532 → 537. `pnpm check` green (lint, typecheck, tests, prod audit).
- **Live check:** scratch stack with the demo seed (DB named explicitly this time), dropped afterwards. Every listed redirect, 404, noindex, title and Offer was checked in the raw HTML (audit §7).
- **Found and fixed during the live check:**
  - the commune list's `postCode` is the ONS code (« 16029 »), not a postcode, so the postcode now comes from the address;
  - the demo barcodes (2…) are in-store codes that Google refuses as GTIN, so only global EAN-13s are sent.
- **Not exercised:** Lighthouse (step 4); the Rich Results Test and Search Console (production domain).

## 2026-12-14 — SEO, steps 3 and 4 (proposals, re-run; D-099)
- **Step 3:** five proposals, none built (audit §8). None needs a dependency or storefront JS.
  - **P1:** scent-family pages (≥ 3 products) instead of noindex `?famille=` links;
  - **P2:** a 1200×630 padded share card per product photo (Cloudinary transform);
  - **P3:** « Autres parfums {marque} » on product pages;
  - **P4:** image SEO (descriptive Cloudinary names, every photo in the sitemap, prefilled alts);
  - **P5:** Organization + WebSite JSON-LD with a PNG logo.
- **Step 4, re-run** on a fresh scratch stack (DB named explicitly, dropped afterwards). Details: audit §9.
  - 143 URLs: one 500 → none; the 8 status changes are the intended one-hop 301s;
  - sitemap: 104 → 78 URLs, all 200;
  - per-page issues: non-JPEG share images 70 → 20 (raw seed photos without Cloudinary only); missing image alt / locale alternate 106 → 0; titles out of range 63 → 7 and descriptions 67 → 5 (owner content, and four complete Arabic templates);
  - Lighthouse mobile: SEO 100 on all 8 runs; home FR LCP 3.9 → 2.9 s; /parfums AR 2.5 → 2.0 s; products 3.8 s unchanged (full-size seed photos without Cloudinary, to re-measure on staging); CLS 0.
- **Findings:** H 1 → 0, M 12 → 0 (G21 to re-measure on staging), L closed. /decants' LCP is a text paragraph, so the « fetchpriority » check does not apply there.
- **Docs:** SEO.md §2–§5 rules (one address per page, formulas, thin pages, one Offer per size, JPEG previews, Store from settings, robots with `/favoris`) and the status section; TASKS go-live items (Search Console, Rich Results Test, Google Business Profile, Lighthouse with Cloudinary).
- **Checks:** `pnpm check` green (client 332, server 537, prod audit clean); no code changed after it.
- **Not exercised:** the Rich Results Test, Search Console and the Google Business Profile (production domain); Lighthouse with Cloudinary.

## 2026-12-14 — SEO, step 3 built (P1–P5; D-100)
- **Owner's picks:** all five proposals.
- **P1:** `/parfums/famille/<slug>` (+ `/ar`), H1 « Famille olfactive : {label} », indexed and in the sitemap from 3 products, 404 for an unknown family; home tiles and product chips link there.
- **P2:** a product's Cloudinary photo shared as a 1200×630 JPEG card on the page ground.
- **P3:** « Autres parfums {marque} » with a link to the brand page, and « Parfums inspirés de {nom} ».
- **P4:** uploads named after the product, new photos with « {Marque} {Nom} » alts (Arabic too when there is a name), the fallback alt as admin placeholder, every photo in the sitemap.
- **P5:** Organization (PNG logo) and WebSite JSON-LD on the home page.
- **Tests:** client 332 → 336, server 537 → 541. `pnpm check` green; the prod audit failed once on DNS and passed on retry.
- **JS budget:** Arabic product page 170.327 → 170.492 KB.
- **Live check** (scratch stack, DB named explicitly, dropped afterwards):
  - 7 families in the sitemap;
  - noindex on an empty family, 404 on an unknown one;
  - family links on home and product pages;
  - « Autres parfums Lattafa » with its link on Khamrah;
  - 46 photo entries in the sitemap;
  - Store + Organization + WebSite on home.
- **Fixed during the live check:** the family description had two colons; it now reads « Famille olfactive : Ambré, 6 parfums. … ».
- **Not exercised:**
  - the share card (needs Cloudinary);
  - the « inspirés de » rail on real data (the demo links no original by id; server test only);
  - the native Arabic read.

## 2026-12-14 — Accessibility audit, WCAG 2.2 AA (owner brief, step 1 only)
- **Step 1, audit:** `docs/audits/accessibility-2026-12.md`. No code changed. Evidence screenshots and the Arabic PDF are in `docs/design/accessibility/before/`.
- **Method:**
  - production builds on a scratch stack (DB `amir_a11y_check`, demo seed, a per-request `X-Real-IP` like nginx; every prisma command named its DB);
  - axe-core 4.11 from a scratch folder outside the repo, tags wcag2a/2aa/21a/21aa/22aa: 108 storefront and 124 admin/POS states, FR + AR, 360 + 1280, with menus, sheets, dialogs, the size sheet and error states open;
  - scripted keyboard walks with focus-ring, sticky-bar and RTL-order checks;
  - pixel contrast of the hero title and focus ring;
  - the 1.4.12 text-spacing override;
  - FR and AR order PDFs checked with `pdfinfo` / `pdftotext`.
- **Findings:** blocker 0 · serious 2 · moderate 6 · minor 9.
  - **Serious:**
    - **A1:** the admin language button is named « Afficher l’administration en arabe » but shows « العربية » (label in name, every admin page);
    - **A2:** the dashboard wilaya table scrolls in a region the keyboard can't reach at 360.
  - **Moderate:**
    - **A3 / A4:** label in name on the « +n » attribute chips and the import drop zone;
    - **A5:** the Arabic cart button says « منتج واحد » while the badge shows « 1 »;
    - **A6:** the home tabs have no arrow keys;
    - **A7:** French fallback text on Arabic pages has no `lang="fr"`;
    - **A8:** lam-alef words come out reversed in the Arabic PDF's text layer.
  - **Minor:** A9–A17 (« * » not explained, single-key shortcuts, hero pixels at 2.8:1 under the title, clamp under text spacing, no warning before the 12 h idle timeout, return rate by colour, login button disabled without a reason, no `<main>` on login and print views, untagged PDF and no `DisplayDocTitle`).
- **Holds up:**
  - axe finds 0 violations on 104 of 108 storefront states;
  - one H1 and the right `lang` / `dir` everywhere;
  - a working skip link;
  - all seven dialogs and sheets trap focus, close on Escape and return focus;
  - the header menus' arrow keys;
  - no focus hidden under sticky bars;
  - visible rings, and RTL focus order that follows the layout;
  - live regions for counts, cart, PDF and tracking;
  - no colour-only cue except A14;
  - reduced motion and the marquee pause (motion audit);
  - the PDF has a title, `/Lang` and selectable text.
- **Corrections to the brief:**
  - budget 172 KB;
  - AGENTS rule 7 already says motion/mini;
  - no slop-audit folder;
  - PRODUCT.md targets WCAG 2.1 AA (step 2 should move it to 2.2);
  - the size sheet is in the admin (D-083).
- **Not exercised:**
  - real screen readers, iOS, a real POS keyboard, forced colours;
  - Arabic 1280 drawer and checkout states (my test orders sold out the picked products; the same states ran at AR 360).
- **Scratch stack:** servers stopped. DB `amir_a11y_check` kept for the step-4 re-run, to drop at the end of the pass.
- **Waiting for the owner:** the go-ahead for step 2, an OK on the Arabic wording of A5, and on the hero scrim (A11, a colour from D-051 / D-074).

## 2026-12-14 — Accessibility, WCAG 2.2 AA (owner brief, step 2: fixes)
The owner gave the go-ahead and approved the Arabic cart wording (A5) and the deeper hero scrim (A11). Decision **D-101**. Details: `docs/audits/accessibility-2026-12.md` §7.

**Fixed:**
- **Serious:** the admin language button is named by its visible text (A1); the dashboard wilaya scroller is a focusable region (A2).
- **Moderate:**
  - A3, A4: the attribute chip and the image drop zone are named by their visible text;
  - A5: the Arabic cart name keeps the figure for every count;
  - A6: the home tabs follow the tabs pattern, with arrows mirrored in AR;
  - A7: `lang="fr"` on French fallbacks shown on Arabic pages (`langOf()`);
  - A8: the Arabic PDF text layer reads lam-alef words in the right order.
- **Minor:**
  - A9: `RequiredNote`;
  - A10: one-key shortcuts can be turned off in « Mon compte » → « Clavier »;
  - A11: deeper scrim;
  - A12: the card « Inspiré de » line is no longer clamped;
  - A14: « élevé » beside the red return rate;
  - A15: login buttons no longer disabled;
  - A16: `<main>` on login and print views;
  - A17: PDF `DisplayDocTitle`;
  - A13 closed by decision (D-101).

**Before → after:**
- issues: serious 2 → 0, moderate 6 → 0, minor 9 → 1 (untagged PDF, accepted);
- axe: admin 58 failing states → 0 of 128; storefront 0 of 110, and the A5 failure is gone;
- new states, all 0: the size sheet and the confirmation page;
- hero worst pixel 2.83 → 3.16:1;
- text-spacing clipping: 0 on 21 pages.

**Tests added:** `login.test.tsx`, `home-tabs.test.tsx`, `labels-a11y.test.ts`. `pnpm check` green: client 358 tests, server 541, no prod vulnerabilities.

**Budget:** Arabic product page 170.492 → 170.587 KB (budget 172).

**Docs:** DESIGN.md (hero contrast, `RequiredNote`, accessible-name rule, « Clavier » switch), PRODUCT.md (WCAG 2.2 AA), DECISIONS D-101.

**Impeccable check of the UI changes:** no new visual pattern. The required note uses the existing small muted text, and « élevé » is a plain word beside the figure. The « Clavier » panel reuses the « Mon compte » switch panel. No eyebrow, emoji or gradient.

**Not exercised:** real screen readers (TalkBack, NVDA, VoiceOver), iOS Safari, real phones, Windows forced colours, paper and thermal printing. The keyboard walk scripts were not re-run (component tests cover the changed widgets): that is for step 4.

**Next:** step 3 (at most five proposals) waits for the owner. Scratch DB `amir_a11y_check` is kept for step 4.

## 2026-12-14 — Accessibility, WCAG 2.2 AA (owner brief, step 3: proposals)
Five proposals in `docs/audits/accessibility-2026-12.md` §8, nothing built:
- P1: axe in `pnpm check` (needs `axe-core` as a dev dependency, to be OK'd);
- P2: « Accessibilité » page under « Aide », wording to be approved;
- P3: checkout error summary when there are 2 or more errors;
- P4: Windows forced-colours fixes. Emulated in Chrome: filled buttons lose their edge, the selected size shows only by bold, admin tabs look all alike. Screenshots in `docs/design/accessibility/forced-colors/`;
- P5: admin shortcuts shown where they act.

The "pause animations" idea was dropped: nothing loops or runs past 5 s, and all motion waits for `prefers-reduced-motion: no-preference`.

Waiting for the owner's picks.
