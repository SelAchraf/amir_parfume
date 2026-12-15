# Tasks

## Phase 0 — Questionnaire ✅
- [x] Questionnaire, answers in PROJECT.md / DECISIONS.md (D-001…D-017)
- [x] Store info (address, phone, WhatsApp, hours), bakhoor confirmed

## Phase 1 — Plan ✅ (approved 2026-12-02)
- [x] PRODUCT.md, README.md, IMAGE_PLAN.md
- [x] AGENTS.md + CLAUDE.md
- [x] docs: ARCHITECTURE (system + ERD), DESIGN, SECURITY, SEO, DEPLOYMENT (skeleton), TEST_DEPLOYMENT (skeleton)
- [x] Design tokens + 2 homepage mockups (A champagne "Vitrine", B safran "Étagère"), FR + AR
- [x] Logo SVG set (lockup, horizontal, icon, light/dark, favicons, OG)
- [x] **Owner:** accent + composition → A champagne « Vitrine »
- [x] **Owner:** logo approved
- [x] **Owner:** D-019 SSR confirmed

## Phase 2 — Scaffold & data ✅ (approved 2026-12-02)
- [x] pnpm monorepo (Node 24 via devEngines), ESLint, Prettier, Vitest, `pnpm check` (lint + typecheck + test + audit), `.nvmrc`, `.editorconfig`, Renovate
- [x] Server: `config/env.ts` (Zod), `.env.example`, Express app (helmet CSP/HSTS, CORS allow-list, 100 kb limit, generic errors), health route, hourly session sweep
- [x] Prisma 7 schema (ARCHITECTURE.md §4) + migration `init`
- [x] Seeds (idempotent): settings (real store info), 69 wilayas + fees (placeholder, D-023) + 1,541 communes, 7 categories, 13 brands, 5 attributes, 36 notes, 6 CMS pages (FR/AR drafts), super-admin from env, 22 demo products (27 variants)
- [x] Owner-recovery CLI; `pnpm docs:catalog` → docs/catalog/*.md
- [x] Client: React Router 8 SSR scaffold, FR `/` + AR `/ar` with `lang`/`dir`, i18n, design tokens in Tailwind, self-hosted subset WOFF2 fonts, logo/favicons/OG in `public/`, holding page + 404 (real 404 status), SEO meta helper (canonical, hreflang)
- [x] **Owner:** delivery fees (D-023), CMS page drafts and demo product list approved (2026-12-02)

## Phase 3 — Auth, roles, admin shell, catalog CRUD ✅ (awaiting owner review)
- [x] Auth: login/logout/logout-all, `/me`, password change; sessions (HMAC-hashed token, idle + absolute expiry, rotation), CSRF double submit, Origin check, lockout + rate limit (D-028)
- [x] Permission matrix (D-015) + `requirePermission` on every admin route; tests: unguarded-route detector + role matrix
- [x] Users: list, create, role/active changes (rank rules, last super-admin protected, self-change blocked), password reset with one-time temporary password; audit log API
- [x] Catalog API: categories, brands (logo), attributes + values (SINGLE/MULTI), notes library, products (variants with multiple unique barcodes, auto SKU, notes pyramid, attributes, inspired-by, SEO, flags), bulk actions, soft delete, slug redirects (301 source), price-change audit, images (upload with magic-byte check, reorder, alt text, delete)
- [x] Admin UI (French, client-only, lazy; light surface D-027): login, shell with role-filtered nav, dashboard (catalogue counts + low stock), products list (search incl. barcode, filters, sort, bulk, pagination), product editor (variants, scanner-friendly barcode chips, notes pyramid, attributes, images drag-to-reorder, SEO counters, unsaved-changes guard), categories, brands, attributes, notes, users + activity, my account
- [x] Login switched to identifiant + mot de passe; full name, phone and email on each account; "Mes informations" self-service (D-032)
- [ ] **Owner:** try the admin: `pnpm --filter server user:recover -- --username owner`, log in with `owner`, then fill in "Mon compte"
- TOTP 2FA shipped in Phase 8 for every staff account (D-049); the full audit-log page shipped in Phase 7

## Phase 4 — Storefront ✅ (awaiting owner review)
- [x] Public API `/api/v1/store`: settings, nav, home, listing with disjunctive facets and search, product (301/404/410), categories, brands, pages, delivery rates + communes, quote, order, tracking; rate limits; cache invalidated by admin writes (D-033)
- [x] Checkout: server totals, atomic stock reservation, order numbers, honeypot / fill-time / blacklist / per-phone and per-IP limits / duplicate flag (D-034)
- [x] Storefront FR + AR (RTL): home « Vitrine », listings (all, gender, category, brand, search) with URL filters + mobile sheet, product page (gallery + full-screen viewer, sizes, live price/stock, pyramid, indicators, « Inspiré de », delivery estimate, related, sticky mobile bar), cart drawer + page, one-page COD checkout, confirmation, tracking, favourites, brands, CMS pages (server-sanitized, map on Contact), 404/410
- [x] SEO: meta, canonical, hreflang, OG, JSON-LD Store / Product / Breadcrumb / FAQPage
- [ ] **Owner:** browse the shop (`pnpm dev` → http://localhost:5173, `/ar` for Arabic) and place a test order
- Deferred per D-037: sitemap/robots (Phase 7), motion polish + CSP + per-locale dictionaries (Phase 8)

## Phase 5 — Orders admin, delivery fees, stock, settings ✅ (owner moved on to Phase 6, 2026-12-02)
- [x] Orders: list (status tabs with counts, search by number / name / phone / tracking, source, wilaya, dates, duplicates), detail, status flow with stock effects (D-038), confirmation-call queue (phone-friendly), call log, edit lines / customer / fee, carrier and tracking, invoice and delivery-note print (D-042), audited CSV export, new-order chime + badge + tab count (D-016), hourly auto-cancel of stale orders (D-039)
- [x] Phone blacklist (page and per-order button)
- [x] Stock: list with low / out / reserved filters, adjustments (reception, return, breakage, count) that can never drop below reserved units, movement history, low-stock thresholds; CSV product import with dry run (D-041)
- [x] Delivery fees editor (69 wilayas, inline + bulk set / ± DA / enable / delays), store settings (store info + legal ids, hours incl. closed days, socials, announcement, order rules, receipt width), CMS editor (sanitize on write, fixed system pages)
- [ ] **Owner:** review on `pnpm dev` → `/admin/commandes?status=NOUVELLE` (the call queue page was removed by D-057; place a test order on the shop first), `/admin/stock`, `/admin/livraison`, `/admin/reglages`, `/admin/pages`; fill in RC / NIF / NIS / AI if invoices are needed; relire the six seeded pages
- Users were already done in Phase 3. Next: Phase 6 (POS).

## Phase 6 — POS « Vente boutique » ✅ (awaiting owner review)
- [x] API `/admin/pos`: scan lookup (barcode, then SKU), name search, counter sale (catalogue prices, direct stock decrement that never takes units reserved by web orders, change computed), today's sales (a vendeur sees only their own), receipt data (D-043)
- [x] POS screen `/admin/caisse`: keyboard-wedge scanner input that works even when focus is elsewhere, cart with stock limits, quick cash buttons, change due (both removed by D-063), optional customer, keyboard shortcuts, phone-friendly, cart kept across reloads
- [x] Receipt: in-page print at 58 / 80 mm (setting) with an A4 option and opt-in auto-print; reprint page `/admin/caisse/ticket/:id` from « Ventes du jour » and the order page
- [x] Counter sales in the orders admin: no phone required, no delivery lines, cash received and change shown, return via « Retournée » (restocks)
- [ ] **Owner:** try a sale on `/admin/caisse` (type a demo barcode such as `2000000000107` and press Entrée), print a ticket, and tell us which receipt printer and scanner you buy (58 or 80 mm)

## Phase 7 — Dashboard, activity log, SEO completion ✅ (owner moved on to Phase 8, 2026-12-02)
- [x] API `GET /admin/dashboard/stats?from&to`: takings (articles, delivered) split site / boutique, previous-period comparison, daily or monthly series, best sellers, web funnel with confirmation and delivery rates, per-wilaya orders / returns / takings, confirmed-not-delivered pipeline, per-seller counter sales; a vendeur gets only their own counter sales (D-044)
- [x] Dashboard `/admin`: "right now" strip, period picker (today, 7 / 30 days, this / last month, 12 months, custom dates, in the URL), stacked site / boutique bar chart with tooltip and a table view, best sellers, web orders, wilayas, sellers, low stock; phone layout
- [x] Activity log `/admin/activite` (admins): filter by person, area and dates, before → after detail, link to the target; `/admin/audit` takes `action`, `from`, `to` (D-045)
- [x] `sitemap.xml` (FR + AR, hreflang, lastmod, product photo) and `robots.txt` (`SITE_NOINDEX=1` blocks staging); Search Console steps in DEPLOYMENT.md §10 (D-045)
- [ ] **Owner:** open `/admin` and switch periods; open `/admin/activite`; tell us whether the dashboard should count anything differently (it counts articles only, without delivery fees, on delivered orders)
- [x] **Phase 9 (found in Phase 7), done in Phase 9 (D-050):** SSR loaders reach the API from the web server's own address, so every shopper shares one browse rate limit (300/min). Before launch the web process must forward the visitor's IP (or be exempted with a shared secret) and the API must key its limits on that.
- [ ] **Owner, at launch:** Search Console (needs the domain)

## Phase 8 — Motion, performance, security pass ✅ (awaiting owner review)
- [x] One dictionary per page: FR pages load only French, AR pages only Arabic; key-parity test (D-046)
- [x] Motion with `motion/mini` (about 2 KB): page enter on client navigation, fly-to-cart into the header icon + pulse, all off under reduced motion (D-047)
- [x] Lenis evaluated and not adopted (D-047)
- [x] Web-app security headers: CSP with a per-request script nonce, HSTS on https, nosniff, Referrer-Policy, Permissions-Policy, COOP, frame denial; production only; no violation in a browser pass (D-048)
- [x] Optional TOTP 2FA for staff: enrol in « Mon compte » (QR or key), code step at login, replay and lockout protection, « Retirer la 2FA » for managers, `user:recover` resets it (D-049, migration `user_totp`)
- [x] Amiri subsets trimmed to Arabic + shaping features: 112 → 79 KB each, pixel-identical Arabic pages
- [x] SECURITY.md checklist verified item by item and ticked; review-log entry
- [x] Storefront initial JS 151.6–158.6 KB gzip per page (budget 170)
- [ ] **Owner:** add something to the cart on a product page (phone and desktop) and say whether the flight feels right; try « Mon compte » → Validation en deux étapes with your phone's authenticator app
- [x] **Phase 9:** shared SSR rate-limit IP (from Phase 7), full OWASP pass before staging

## Phase 9 — Deploy readiness (staging + production) ✅ (awaiting owner review)
- [x] SSR loaders forward the visitor's IP with a shared internal key; the API keys its store limits on it (from Phase 7, D-050). Verified live: one visitor gets 429 after 300 calls, another still gets 200, a forged header without the key is ignored
- [x] Proxy hop count configurable (`TRUST_PROXY`, default 1); api and web listen on 127.0.0.1 in production (`HOST`)
- [x] Staging sends `X-Robots-Tag: noindex, nofollow` on every web response when `SITE_NOINDEX=1`
- [x] Full OWASP Top 10:2025 pass (SECURITY.md §4). Fixed: tracking moved to `POST` (phone out of URLs), failed sign-ins logged, pnpm/Renovate release-age guard, the items above
- [x] Production build runs locally end to end (api from `dist/`, web from `build/`, real nginx config in front)
- [x] `deploy/`: provision, release (automatic rollback), rollback, backup (`age`), restore test, nginx + TLS snippet, systemd units + backup timer, fail2ban. Shellcheck clean, `nginx -t` and `systemd-analyze verify` pass; release → broken release → auto-rollback → `rollback.sh`, and backup → restore, all rehearsed
- [x] DEPLOYMENT.md and TEST_DEPLOYMENT.md completed
- [ ] **Owner:** choose and buy the domain; order the Hostinger VPS (Ubuntu 24.04); create the staging accounts (Vercel, Render, Supabase, Cloudinary) and an off-server backup target (Backblaze B2 or Google Drive for rclone). Then we run staging, followed by DEPLOYMENT.md §1–§8 on the VPS, together (they need your logins and secrets)
- [ ] **Owner:** make the backup key on your own computer (`age-keygen`, DEPLOYMENT.md §8) and keep it in two places
- [ ] **At go-live:** external TLS / header scan (SSL Labs, securityheaders.com), the staging `TRUST_PROXY` check (TEST_DEPLOYMENT.md), Search Console (DEPLOYMENT.md §10)

## Storefront redesign — « Atelier Rosé » ✅ (awaiting owner review)
- [x] Light palette tokens with contrast checked (D-051); admin unchanged
- [x] Every storefront page on the light ground: header, announcement, footer, cart drawer, checkout, tracking, 404, CMS / Contact (map), favourites, brands
- [x] Light product stage, light-ground logo, selection / focus / scrollbars / `theme-color`
- [x] design-taste-frontend pass: one button pair and one field style, lead card and category mosaic fill their grids, families band, selected-state accent, empty states
- [x] Brand strip pause button (Impeccable audit, WCAG 2.2.2)
- [x] Screenshots FR/AR at 1440 and 360, live contrast audit, bundle 151.3–158.6 KB
- [ ] **Owner:** browse `pnpm dev` → http://localhost:5173 and `/ar`, and say whether the rose accent and the cream ground feel right for the shop
- [ ] **Owner, later:** the OG image and favicon still use the noir logo plate (the logo stays monochrome); say if the social preview should move to a light plate


## Admin and POS redesign — « Atelier Rosé » ✅ (awaiting owner review)
- [x] Admin tokens on the storefront family, dark and gold tokens removed, contrast checked (D-052)
- [x] Light sidebar with the light-ground logo, rose active item, « Menu » collapse kept
- [x] Every admin page, login + 2FA, POS (large targets), sheets, toasts, badges, bulk bars, chart series; print views and the QR stay black on white
- [x] design-taste-frontend pass and Impeccable audit (nested variant boxes and a long footnote fixed)
- [x] Screenshots for each role at 1440 / 360, LTR and RTL, live contrast audit, print PDFs, bundle 156.4–158.6 KB; QA data removed
- [ ] **Owner:** sign in to `/admin` and use it for a while (orders, a product, the POS); say whether the light sidebar and the rose accent work for a full day, or whether you want to see the deep-plum sidebar variant

## Admin sidebar — icons and icon rail (D-053) ✅ (awaiting owner review)
- [x] Authored admin icon set, one icon per nav item, toggle chevrons, logout, sound
- [x] `lg`+ rail (236 → 72 px, persisted, Ctrl/⌘ + B), tooltips on hover and focus, corner badge, avatar footer; « Menu » below `lg` with icons
- [x] Checked at 1280 (expanded, rail, reload, RTL), 768 and 360; keyboard and contrast; Impeccable audit; `pnpm check`
- [x] Follow-up: group headings removed (hairlines), sound switch moved to « Mon compte », single scroll area in the sidebar
- [ ] **Owner:** on `pnpm dev`, fold the sidebar with the double-chevron button beside the logo or Ctrl + B, reload, and say whether the icons read clearly (especially « À confirmer », « Vente boutique », « Numéros bloqués »); check « Son des nouvelles commandes » in « Mon compte »

## Admin UI pass (owner brief, 2026-12-03)
- [x] **Phase 1:** `Select` with its own chevron (logical, mirrors in RTL), raw selects moved to it; `useDirty` + `Button pristine` on every edit form
- [ ] **Owner:** review Phase 1 on `pnpm dev` (open any edit sheet or « Informations de la boutique »: Save stays muted until you change a field)
- [x] **Phase 2a:** admin FR/AR switcher, lazy `admin` namespace, `dir`/`lang`, locale formats; sidebar, dashboard, catalogue pages (D-054)
- [ ] **Owner:** review Phase 2a on `pnpm dev` (sidebar footer « العربية », then dashboard, products, a product sheet, categories, brands, attributes, notes)
- [x] **Phase 2b:** orders, queue, order detail, POS, stock (+ import), delivery, blacklist, pages (+ editor), settings, users, activity, account, login; `labels.ts` reduced to tones + print wording (D-054)
- [ ] **Owner:** review Phase 2b on `pnpm dev` in « العربية »: an order (call buttons, timeline, WhatsApp), « À confirmer », the POS (sell then « Ventes du jour »), stock history, « Informations de la boutique » hours, users, activity details; and the language button on the login page
- [x] **Phase 3:** dashboard KPI cards are full-card links to filtered lists (orders `?status=` takes several statuses), custom dates inline at 40 px, « Voir tous les stocks bas »
- [ ] **Owner:** review Phase 3 on `pnpm dev`: click each of the four cards on the dashboard, « Dates… » (desktop and phone width), and the link under « Stock bas »
- [x] **Phase 4:** « À confirmer » leaves the sidebar (the call queue page stays); the count badge sits on « Commandes », which stays active on every orders page; title count, chime and banner unchanged (D-055)
- [ ] **Owner:** review Phase 4 on `pnpm dev`: the sidebar (expanded and folded), the badge on « Commandes », a new order arriving (chime, tab title, banner), and the « File d’appels » button on the orders page *(button and page removed in Phase 6, D-057)*
- [x] **Phase 5:** catalogue tables share one row model (whole row opens the sheet, keyboard-ready); brand logos; attributes table with value chips and product counts; notes table with images (migration `note_image`, upload + remove endpoints, D-056); phone header no longer stretches on short pages
- [ ] **Owner:** review Phase 5 on `pnpm dev`: categories, brands, attributes (the « … » chip, « Supprimer » on an attribute in use), notes (create one, then add and remove its image). Run `pnpm --filter server db:migrate` first if the dev database predates this phase
- [x] **Phase 6:** modals close on an outside click and Escape (top layer only, focus back to the opener), with « Abandonner les modifications ? » for unsaved input and no close while saving; every `window.confirm` replaced by the same dialog. Call queue page removed, its call bar, WhatsApp, callback badge and number history moved to the order page (D-057). Manual discount at the till, DA or %, new `pos:discount` (D-058). Product edit in five section tabs synced with `?section=`. Products list prices and stock aligned at the end
- [ ] **Owner:** review Phase 6 on `pnpm dev` (restart `pnpm dev` first, see PROGRESS): open and close a few sheets (click outside, Escape, change a field then close); an order « Nouvelle » (call button, WhatsApp, « À rappeler »); the banner link; a till sale with « Remise » in DA then in %, its ticket and « Ventes du jour »; a product's sections (break a size price, save); the products list in FR and AR. Decide whether vendeurs keep `pos:discount` or get a cap (D-058)


## Admin: shared image dropzone ✅ (awaiting owner review)
- [x] `ImageDropzone` + `ImageDropTarget` (`components/admin/image-dropzone.tsx`): whole box is the button, drag highlight, type filter, busy/disabled, FR/AR copy
- [x] Used for product photos, note image, brand logo, category image (drop on the preview replaces) and the stock import CSV
- [ ] **Owner:** on `pnpm dev`, drag a few photos onto a product's « Photos » tab, then a logo onto a brand, then an image onto an existing category image to replace it; try Tab + Enter on the zone; check the same in « العربية »
- [ ] **Later (pre-existing):** photo card actions overflow at four columns; ← → move buttons are Unicode arrows, not admin icons
- [x] Products list: « Modifié » column replaced by « Modifier » / « Supprimer » row actions
- [ ] **Owner:** on `pnpm dev`, open « Produits », use « Modifier » and « Supprimer » on a row (Annuler first), also in « العربية »

## Admin: table figures, cursor, photos in create forms, edit from « Modifier » (D-059) ✅ (awaiting owner review)
- [x] Numeric columns end-aligned with tabular figures through one shared class (`NUM_COL` / `TH_NUM` / `TD_NUM`)
- [x] Pointer cursor on every button from the base layer; disabled stays `not-allowed`
- [x] Photos in the create form of products, categories, brands and notes (pending uploads attached on the first save, orphans swept after 24 h; migration `pending_images`)
- [x] Catalogue rows no longer open the editor; « Modifier » only (« Voir » for read-only accounts)
- [ ] **Owner:** restart `pnpm dev` if the API did not reload, then on `pnpm dev`: create a product with photos (reorder them, type an alt text) and save; create a category, a brand and a note with a picture; check that clicking a row does nothing, and the figures in « Produits », « Commandes » and « Stock », also in « العربية »

## Admin: pages and search for brands, notes and blocked numbers ✅ (awaiting owner review)
- [x] Server paging + `q` on brands and notes (full list kept without `page` for the product form) and on the blacklist (number in any spelling, or reason)
- [x] Search box, shared `Pager` (also used by orders, products, stock), « no result » state, page kept after save/delete, back one page when a page empties
- [ ] **Owner:** on `pnpm dev`, search « Marques », « Notes olfactives » and « Numéros bloqués » (try a number as `0555 12 34 56` and as `+213555123456`), also in « العربية »; with more than 50 rows, go to page 2 and delete one. Say whether brands should sort by name only instead of display order

## « Inspiré de » only for Inspirés and Orientaux (D-061) ✅ (awaiting owner review)
- [x] `Category.allowsInspiredBy` (migration sets it for `inspires` and `orientaux`), seeds
- [x] Server refuses « Inspiré de » elsewhere (create, update, CSV import); store API hides leftover values
- [x] Catégories checkbox; product form shows the field only where allowed, legacy values kept visible with « Effacer »
- [x] Follow-up: `PATCH` on categories, brands, attributes and attribute values keeps omitted `sort` / `isActive` / `isFilterable` (no more reset to defaults)
- [ ] **Owner:** run `pnpm --filter server db:migrate` if the dev API did not pick it up, restart `pnpm dev`, then: open a Designer product (no « Inspiré de » field), an Inspirés one (field shown), switch a new product's category between them; in Catégories, open « Designer » and see « Accepte « Inspiré de » » unchecked; also in « العربية »

### Admin: « Importer des produits » page (2026-12-06)
- [x] Two columns: file and result on the main side, « Format du fichier » column reference on the side (below on phones)
- [x] Check runs as soon as a file is chosen; result and its action (« Importer N produits », « Voir les produits », « Importer un autre fichier ») sit right under the file row
- [x] Error lines listed in order, products with an error line marked « À corriger », line runs (« 8–13 »), four figures, mobile row layout, RTL fixes
- [ ] **Owner:** open Produits › Importer des produits (moved by D-064), drop the template, then a file with a mistake; also in « العربية » on a phone

## Import model xlsx with lists; no creation on import (D-062) ✅ (awaiting owner review)
- [x] `GET /admin/stock/import/template`: styled workbook from live data (Mode d’emploi, Produits, Listes hidden), lists + number validation, notes, frozen panes, print setup
- [x] Upload accepts `.xlsx` and `.csv` (type + magic bytes), reads « Produits », skips untouched examples, strips « * »
- [x] No brand creation; unknown brand / category / gender / concentration / unit / status = line error (Map lookups)
- [x] Client download through axios blob, CSV builder removed, FR + AR texts, « Nouvelle marque » gone
- [ ] **Owner:** restart `pnpm dev` if the API did not reload, then in Produits › Importer des produits: « Télécharger le modèle », open it in Excel (lists, notes on headers, pink cells, Arabic columns right-to-left, print preview), fill two rows, save, drop it back; try a brand that does not exist; also in « العربية »
- [ ] **Owner:** the brief asked for the sheet name « Mode d'emploi »; it uses the typographic apostrophe « Mode d’emploi » like the rest of the French copy. Say if you prefer the straight one

## POS: no cash received, no change (D-063) ✅ (awaiting owner review)
- [x] « Espèces reçues (DA) » field, its hint, « Exact » and round-sum buttons, « Il manque… » and the change line removed from the till; checkout no longer blocked on cash
- [x] Done screen: « Monnaie à rendre » removed, the total takes its place; print, new sale, auto-print, A4 and the Entrée / P shortcuts kept
- [x] Ticket: « Espèces reçues » and « Rendu » removed, « Payé en espèces / مدفوع نقدًا » under the total; order page: cash received and change rows removed
- [x] Server: `amountReceivedDa` out of the sale schema and service, `changeDa` out of the sale and receipt responses; tests updated (+ sale with no amount)
- [x] Migration `20261206135828_drop_order_amount_received` drops `orders.amountReceivedDa`; unused FR + AR keys deleted
- [ ] **Owner:** restart `pnpm dev` (new Prisma client), run `pnpm --filter server db:migrate` if your dev DB did not get the migration, then ring up a sale with and without « Remise », print the ticket, and open the sale from « Commandes »; also in « العربية » on a phone

## Product import moved to Produits (D-064) ✅ (awaiting owner review)
- [x] Route `produits/importer` (before `produits/:id`), page renamed `product-import.tsx`, « Produits » back link
- [x] `/admin/stock/import` → 301 to `/admin/produits/importer`
- [x] « Importer des produits » next to « Nouveau produit » (`catalog:write` only); empty catalogue offers « Créer un produit ou importer un fichier »
- [x] Stock page: import button removed; `stock.import` key removed, `products.import` + `products.emptyActions` added (FR + AR), unused `products.create` removed
- [x] Model's « Mode d’emploi » now says « Produits › Importer des produits »
- [ ] **Owner:** open Produits, click « Importer des produits », come back with « Produits »; open an old `/admin/stock/import` bookmark; check Stock has no import button; also in « العربية » on a phone

## Demo staff and demo orders in the seed (D-065) ✅ (awaiting owner review)
- [x] `demo-users.json` (1 admin, 4 vendeurs), password from `SEED_DEMO_PASSWORD` (policy-checked), upsert by username
- [x] `demo-orders.json` (30 web, 10 counter, every status), created through the order / POS services, reserved numbers `AP-<year>-99NNNN`, backdated history, idempotent
- [x] Demo variant stock no longer reset by a re-seed; opening RECEPTION movement
- [x] Refused with `NODE_ENV=production`; tests in `prisma/seeds.test.ts`; `.env.example`, AGENTS.md, README
- [ ] **Owner:** set `SEED_DEMO_PASSWORD` in `server/.env`, run `SEED_DEMO=true pnpm --filter server db:seed`, sign in as `demo.nadia` and `demo.yanis`, look at the dashboard, Commandes (the flagged duplicate, calls, history), Caisse sales, Stock history, Activité, the CSV export and a print page
- [ ] **Owner:** decide for staging (api on `NODE_ENV=production`): keep the one-off `NODE_ENV=development` seed command (TEST_DEPLOYMENT.md), or ask for a separate staging switch
- [x] **Owner:** the brief asked for `amountReceivedDa` on counter sales; D-063 dropped that column, so it is not seeded. Answered 2026-12-08: it does not come back

## Orders export: Excel workbook + CSV (D-066) ✅ (awaiting owner review)
- [x] `GET /admin/orders/export.xlsx`: « Commandes », « Articles », « Résumé »; real dates and numbers, phone as text, frozen header, autofilter, SUBTOTAL totals; `lib/xlsx-writer.ts`, no new dependency
- [x] CSV kept on the same column definitions, money numeric, `?lines=true` per line
- [x] 5,000 cap stated in « Résumé », `X-Export-Truncated`, UI warning; formula escaping on every text cell
- [x] One audit entry per export (format, filters without the search text, count, truncated)
- [x] « Exporter » menu (Excel / CSV / CSV par article), count, FR + AR, keyboard, 360 px and RTL checked
- [x] Tests (export, filters, escaping, truncation, audit, role matrix); D-066, ARCHITECTURE, SECURITY
- [ ] **Owner:** export from Commandes in Excel (Windows, French locale): check the « DA » format, the dates, filter a status and watch the total row follow
- [x] **Owner:** « Montant reçu » / « Monnaie rendue » were in the brief but D-063 removed that data. Answered 2026-12-08: it does not come back

## Utilisateurs: all edits from « Modifier » (D-067) ✅ (awaiting owner review)
- [x] Contacts and role as plain text in the list; one « Modifier » button per row
- [x] Sheet: details, role, new password, active state, 2FA removal; server `password` on PATCH, old reset route removed; tests
- [ ] **Owner:** set a new password for a demo account from « Modifier » and sign in with it
- [x] « Désactiver » / « Activer » button back on each row (owner request)
- [x] Confirmation before « Désactiver » / « Activer » on the row (owner request)

## Order page: tabs and clearer cards ✅ (awaiting owner review)
- [x] « Articles » / « Appel de confirmation » / « Historique » tabs (`?tab=`, counts, unsaved marker, focus after a call)
- [x] Items list and editor, call panel with context and past attempts, timeline by day with filter
- [x] « Client et livraison » and « Expédition »: copy buttons, dates, reasons when locked; FR + AR; tests
- [ ] **Owner:** on a new demo order, log « Pas de réponse », then « Confirmée »; edit the items and switch tabs; also in « العربية » on a phone
- [ ] **Owner:** decide whether « Appel » should disappear once the order is « Confirmée » (today it stays until « Expédiée »)
- [ ] **Owner:** decide whether carrier and tracking should be required for « Expédiée » (today the server accepts it without them)
- [x] Back link to « Commandes », keeping the list's filters and page (owner request)
- [x] « Client et livraison »: labels on every value; WhatsApp and copy buttons removed (owner request)
- [x] « Frais de livraison » highlighted, « Ses commandes » removed (owner request)
- [x] « Appeler » and « WhatsApp » removed from the call tab (owner request)
- [x] « Historique » redrawn: icon and tone per status, counts on the filters, clearer notes (owner request)

## Live search on every search bar ✅ (awaiting owner review)
- [x] Shared debounce + live search hooks, tests (typing, page reset, replace, filters kept, late answers)
- [x] Storefront header and `/recherche`; in-app search results fixed (they listed the whole catalogue)
- [x] Admin lists, « Ajouter un article » on the order page, name suggestions in Caisse
- [x] Dimmed results while loading, announced counts, FR + AR, 360 px and RTL checked
- [x] ~~**Owner:** on a phone, type in the header search without pressing Enter, then go back once~~: the header search is gone (D-087); the same check now applies to the field on the listing pages (below)
- [ ] **Owner:** in Caisse, type a perfume name, then scan a few items in a row with the real scanner

## Catalogue pictures from Wikimedia Commons (D-068) ✅ (awaiting owner review)
- [x] Fetch script with licence filter, SVG check and credits; `images:fetch`; tests
- [x] 36 note pictures, 4 brand logos in `client/public/catalog/`, wired into the seed (staff uploads kept)
- [x] Admin thumbnails keep a fixed square
- [ ] **Owner:** run `pnpm --filter server db:seed`, then look through « Notes olfactives » and « Marques »; swap any picture you dislike by changing its file in `seeds/image-sources.json` and running `images:fetch`
- [ ] **Owner:** Yves Saint Laurent shows the « Saint Laurent Paris » house logo (the only free one); keep it or go back to the text tile
- [ ] **Owner:** product photos — no freely licensed source exists; get the supplier's or brands' press files, or use the in-store guide (`IMAGE_PLAN.md`)
- [x] **Later (design decision):** show note pictures on product pages and logos on the storefront brands page

## Product photos and logos from the brands' own websites (D-069) ✅ (awaiting owner review)
- [x] `official` sources in `images:fetch` (brand-domain check, credits), tests
- [x] 3 products × 2 photos (Afnan 9 PM, Supremacy Collector's Edition, Armaf CDNIM); logos Afnan, Armaf, Rasasi
- [ ] **Owner:** run `SEED_DEMO=true … pnpm --filter server db:seed` and look at those three product pages and « Marques »
- [ ] **Owner:** for the other 19 products, get the supplier's press files (Lattafa, Ard Al Zaafaran, Maison Alhambra, Al Haramain, Rasasi, Dior, YSL, Gaultier, Creed, 4711) or shoot them in store; or name the official domains to open next (e.g. Creed, Al Haramain, 4711 moved)
- [ ] **Later (design):** brand photos have their own grey/white ground; decide whether to cut them out for the light stage

## Cloudinary root folder `amir_parfume` (D-070) ✅ (awaiting owner review)
- [x] Account + folder from the env (`CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET`, `_FOLDER`), used by uploads and seed; seed moves its own earlier pictures
- [ ] **Owner:** fill the four `CLOUDINARY_*` lines in `server/.env` (see `.env.example`), run the seed and check the `amir_parfume` folder in the Cloudinary console; then delete the old `amir/seed` folder there if it exists
- [ ] **Owner:** pictures you uploaded by hand under `amir/…` stay there; re-upload them in the admin if you want them under `amir_parfume`

## Storefront pictures and polish (owner brief, 2026-12-08; D-072)
- [x] **Step 1:** image presets, shared `<Picture>`, tests; cards, hero, gallery and cart lines moved to it
- [ ] **Owner:** review step 1 on `pnpm dev` (home, `/parfums`, a product, the cart), also in « عربي »
- [x] **Step 2:** product page gallery (swipe, thumbnails, RTL), cards, checkout, order summary, wishlist, search
- [ ] **Owner:** review step 2 on a real phone: swipe the Sauvage photos, tap one, add to cart, open the checkout; also in « عربي »
- [x] **Step 3:** brands (logos) and categories (tiles, listing header)
- [ ] **Owner:** review step 3: home « Par rayon » and the logo strip, « Marques », a brand, a category; also in « عربي »
- [ ] **Owner:** larger picture for the Bakhoor category (360 px wide, soft in its page header)
- [x] **Step 4:** notes pyramid with pictures
- [ ] **Owner:** review step 4: the pyramid on Khamrah, 9 PM and Fakhar Femme, on a phone and in « عربي »
- [ ] **Owner:** note pictures that read poorly when small, to swap in « Notes olfactives »: tabac, notes marines, ambroxan, musc blanc, santal, cèdre
- [x] **Step 5:** overall polish, JSON-LD images (done in step 3), full audit
- [ ] **Owner:** review step 5 on a phone: menu, filters, empty cart, a search with no result, footer; also in « عربي »
- [ ] **Owner:** read the new Arabic plurals and the « لم نجد أي عطر » message
- [ ] **Owner:** larger photos for Sauvage (340 px) and Ana Abiyedh Rouge (188 px): they look soft on the product page

## Storefront UI/UX pass (owner brief, 2026-12-08; D-074) ✅ (awaiting owner review)
- [x] Home: two sections removed, full-bleed hero, scent families index, tab bar, draggable brand strip
- [x] Header: three entries with lists, language switch; storefront `Select`; logos without white ground; no picture on brand and category pages
- [ ] **Owner:** review on a phone and a computer: hero, header lists, swipe the brand strip, « Marques », a category; also in « العربية »
- [ ] **Owner:** « Mis en avant sur l’accueil » (product form) and the « Accueil » badge no longer match what they do; rename or remove them?

## Footer edits (owner request, 2026-12-08)
- [x] Address opens Google Maps, number opens WhatsApp, with icons
- [x] Duplicate « WhatsApp » link removed from « Aide »
- [x] Bottom bar: social networks with icons; CGV and Confidentialité in « Aide »
- [x] Copyright line with the developer credit

## « Aide » pages (owner brief, 2026-12-08; D-075) ✅ (awaiting owner review)
- [x] Shared layout, navigation, sections list, order steps, fees by wilaya, FAQ accordion, contact cards, « Besoin d’aide ? »
- [ ] **Owner:** review the six pages on a phone and a computer, also in « العربية »; read the new Arabic texts
- [ ] **Owner:** CGV are short (no seller RC / NIF, no disputes clause): provide the legal text

## Storefront slop audit (owner brief, 2026-12-08; D-076) ✅ (awaiting owner review)
- [x] Detect, then all high, medium and low items fixed, except the « Orientaux » picture (kept by the owner)
- [ ] **Owner:** may customers open the parcel before paying? If so, the sentence can come back (D-076)
- [ ] **Owner:** review on a phone, FR and AR: cards, Khamrah, cart, checkout, tracking, filters; read the new texts
- [x] Five improvements built (D-077): lighter error view, shorter phone photo, checkout summary line, price filter after Genre, one link style
- [ ] **Owner:** review those five on a phone (photo size, checkout line) and a computer (link hover)

## Admin, POS and print slop audit (owner brief, 2026-12-08; D-078) ✅ (awaiting owner review)
- [x] 39 findings fixed
- [ ] **Owner:** at the counter, scan while the discount field is selected, and print a ticket on the 80 mm printer
- [ ] **Owner:** read the new Arabic admin texts
- [ ] **Owner:** in the admin, edit the texts the seed cannot change on this database: categories Niche and Designer, the FAQ décant answer (10 ml), « Aromatique » in Arabic (أروماتي)
- [x] Five improvements built (D-079): next order to call, change due at the till (removed the same day), keyboard shortcuts panel, new product on one tab, shared loading and error states
- [x] No cash received or change at the till: confirmed by the owner, permanent (D-063)
- [ ] **Owner:** try a real round of calls with « Commande suivante », and create a product from the first tab

## Product page (owner request, 2026-12-08) ✅
- [x] « Commander sur WhatsApp » removed for good; do not bring it back
- [x] Payment line under « Ajouter au panier » removed for good; do not bring it back
- [x] Cart drawer and page: « Retirer » is a trash icon at the top corner of each article
- [x] Empty cart drawer: content centred (drawer only)

## Forms (owner request, 2026-12-08) ✅
- [x] Red star after the label of every mandatory field, shop and admin

## Order pages, PDF summary, product photos (owner brief, 2026-12-09; D-080) ✅ (awaiting owner review)
- [x] « Merci, commande reçue »: large number with « Copier le numéro », three next steps with the real phone, delay, place and total; « Suivre ma commande », « Continuer mes achats », PDF button; fallback unchanged for a typed or shared link
- [x] Owner request: tracking page without the « Articles » section; « Suivi » timeline beside the status card (end side) from 1024 px, under it on phones; « À payer à la livraison » added to the card
- [x] Owner request: no check mark beside the title and no « Articles » section on the confirmation page (the PDF and the tracking page carry the details)
- [x] « Suivre ma commande »: number prefilled from `?commande=`, format checked (AP-YYYY-NNNNNN), searching state, « Commande introuvable » with what to check and the shop's call and WhatsApp links, too-many-searches message, status card (status since, order date, expected delay, carrier, tracking number), timeline, items; cancelled and returned orders get their own card; focus moves to the result
- [x] OrderSummary: unit price per line, delivery mode and place, subtotal, delivery fee, discount when above 0, « À payer à la livraison »
- [x] PDF summary made in the browser (D-080): automatic once per order after checkout, button on both pages, FR and AR (RTL), customer block only from the tab that ordered
- [x] Product photos full screen: arrows on the photo's start and end sides, « 2 / 5 », swipe, mirrored in Arabic; arrows on the page photo on mouse hover
- [ ] **Owner:** place an order on an iPhone (Safari) and an Android phone: does the PDF save or open, and does the button work after?
- [ ] **Owner:** open an Arabic PDF and read it (names, communes, amounts)

## Navbar and footer tweaks (owner request, 2026-12-09) ✅ (awaiting owner review)
- [x] Desktop navbar: « Suivre ma commande » after « Marques »
- [x] Phone menu « Nous joindre »: removed at the owner's request (built first; open/closed line dropped for the JS budget)
- [x] Footer: « Favoris » out of « Boutique »; shop email after WhatsApp when set
- [x] i18n: `footer.follow` deleted, `footer.about2` → `footer.aboutPage`
- [x] Footer: « CGV » spelled out (« Conditions générales de vente »); the « Aide » side navigation keeps « CGV »
- [ ] **Owner:** review the desktop nav at 1024 and 1440, and the footer on a phone, FR and « العربية »
- [ ] **Owner:** the shop email in the settings is `amirparfume@exemple.com` (placeholder?): set the real one or clear it
- [x] Home hero title: a line about perfume in general (« Le parfum arrive avant vous et reste après vous »)
- [ ] **Owner:** read the new hero title in both languages

## Home: « Comment commander » (owner brief, 2026-12-09) ✅ — replaced on the home page by « Décants » (D-086)
- [x] Closing section after the brand logos: three steps (order, confirmation call, cash on receipt), « Voir les parfums » and WhatsApp (when set); FR + AR; scroll-drawn thread (CSS only)
- [x] Test: FR + AR render, ordered steps, WhatsApp link only with a number
- [ ] **Owner:** read the section on a phone and a computer, FR and « العربية », including the new Arabic texts
- [ ] **Owner:** if the confirmation calls later come from one fixed number, it can be shown in the trust strip's call cell (D-086)

## Docker removed, local PostgreSQL 18 for development (owner request, 2026-12-09, D-081) ✅ (awaiting owner review)
- [x] `docker-compose.yml` and `pnpm db:up` removed; `.env.example`, test setup, README « Local database », AGENTS.md, D-025/D-031/D-081 updated
- [x] `db:migrate`, `db:seed` and `pnpm check` green against `localhost:5432`
- [x] Old docker container `amir_parfume-db-1` and volume `amir_parfume_amir_pg` removed (owner request)
- [ ] **Owner:** review the diff

## Décants poured from opened bottles (owner brief, 2026-12-09, D-082) ✅ (awaiting owner review)
- [x] Migration `20261209181021_decant_pool`: `Variant.decantSourceId`, `openMl`, `reservedMl` (CHECKs), `StockReason.OUVERTURE_FLACON`, `StockMovement.quantityMl`
- [x] Server: availability from the bottle's ml, used by the store, quote, checkout, POS and admin; order reserve / confirm / ship / cancel / return on the ml; POS sale from the open ml; « Ouvrir un flacon » (`stock:open`, admins) and open-ml adjust (`CASSE` / `INVENTAIRE`, never below reserved), both audited; product editor validation
- [x] Admin: « Décant de… » and « Puisé dans » in the product editor; Stock → Décants tab, « Ouvrir un flacon » with confirmation, « Ajuster », ml history; « (décant) » on order and POS lines; FR + AR
- [x] Storefront: no new text or block; the size picker and cart use the new count
- [x] Demo data: Khamrah, Sauvage, Aventus, Dirham Oud décants; unconfirmed orders hold décant ml; existing databases converted once by the seed
- [x] Tests: `decant.test.ts` (13), role matrix (+4), `seeds.test.ts` décant and ml-ledger rules
- [ ] **Owner:** open a bottle and sell a décant in the admin (Stock → Décants), FR and « العربية »
- [ ] **Owner:** check the demo prices (Khamrah 5 ml 700 / 30 ml 2 900, Sauvage 2 000 / 3 500, Aventus 4 500 / 8 000)
- [ ] **Owner:** on the real catalogue, mark each décant size « Décant de… » its bottle (since D-084 its remaining units become ml in the bottle; first ship or cancel the open orders that hold it)

## « Contenances et prix »: size table + size sheet (owner brief, 2026-12-10, D-083) ✅ (awaiting owner review)
- [x] Overview table (stacked rows under 640 px): size, SKU + barcode count, price with struck price and −x %, stock with low / out badges or the décant's open ml, on sale / disabled, « Modifier » / « Supprimer » (confirmed, only with another size)
- [x] Size sheet for new and existing sizes on a local draft: Format (with « Décant de… »), Prix (shop preview), Stock, Codes-barres, En vente; duplicate / size / price checks before « Ajouter » / « Appliquer »; discard prompt; read-only « Voir »
- [x] Save errors flag their row and open the size on the field; first tab of a new product unchanged (D-079)
- [x] `variant-draft.ts` + tests, `variant-table.tsx`; FR + AR strings
- [ ] **Owner:** edit, add and remove a size on a real product, FR and « العربية », phone and computer, then save


## « Flacon ouvert » — brief of 2026-12-10, gaps over D-082 (D-084) ✅ (awaiting owner review)
- [x] **Owner:** OK on D-084 (2026-12-10): turn a size's stock into ml automatically; keep whole ml
- [x] Phase 1 (server): `convertToDecant` in `lib/stock.ts` (refused while orders hold units; two INVENTAIRE movements « Passage en décant : n × s ml »; `decantConversions` in the `product.update` audit); `pool.low` + `counts.lowPools` in the stock list; tests (conversion, refusal while held, low pool, grams untouched). `pnpm check` green
- [x] Phase 2 (admin UI): « Flacons ouverts pour les décants » panel in the product editor (sealed / open / reserved, « Ouvrir un flacon » with confirmation and its reason when disabled, « Ajuster les ml »); conversion note and « held by orders » warning in the size sheet; low-bottle note and row flag on Stock → Décants; « 54 ml dispo » on POS décant lines (`freeMl`); shared `components/admin/decant-pool.tsx`; FR + AR; 360 px and RTL checked; impeccable audit; `pnpm check` green
- [ ] **Owner:** in the admin, open a bottle from a product's « Contenances et prix » tab, turn a size with stock into a décant, then sell a décant at the POS, FR and « العربية »

## « Flacon » vs « Décant » + « Disponible en décant » filter (owner brief, 2026-12-10, D-085) ✅ (awaiting owner review)
- [x] Critique of « Contenances et prix » in PROGRESS before building
- [x] Size table and phone list grouped « Flacons entiers » / « Décants » by size; « puisé dans … » and « n décants puisés ici »
- [x] Size sheet: « Type : Flacon entier / Décant » first in Format, « Puisé dans » for décants, disabled « Décant » with its reason; server rules unchanged
- [x] Storefront: `?decant=1` filter + `decant` facet (with `inStock`: a fillable décant), checkbox in the listing, « Flacon » / « Décant » rows in the size picker; FR + AR
- [x] Tests: `variant-draft.test.ts` +3, `store.test.ts` +3 (real Postgres); 1440 / 360 px, FR / AR, focus order, read-only; audit; JS budget (Arabic product 169.7 KB)
- [ ] **Owner:** review the editor on Aventus, Khamrah and Bakhoor, and the listing with « Disponible en décant », FR and « العربية »
- [ ] **Owner:** decide on the card hint « aussi en décant » (proposed in PROGRESS, not built)
- [ ] **Owner:** decide whether switching a bottle off should also stop the décants poured from it (today they still sell; the filter leaves them out)
- [x] Indexable « Décants » landing page: built as /decants (D-086)
- [ ] Watch: the Arabic product page has 0.3 KB of JS budget left

## « Décants » in one click + home section (owner brief, 2026-12-10, D-086) ✅ (awaiting owner review)
- [x] Critique of the home page in PROGRESS before building
- [x] /decants + /ar/decants: listing with `decant=1` forced, own H1 and intro, canonical / hreflang / BreadcrumbList / ItemList, sitemap; filters on top stay `noindex`
- [x] Décant cards (décant size and price, open the product page on that size with `?v=`)
- [x] Header « Décants » after « Parfums », desktop and phone menu; header tests updated
- [x] Home « Décants » section replaces « Comment commander » (component, test, `howto.*`, `thread-draw` removed); 4th trust cell « Appel de confirmation avant l’envoi »
- [x] `home.decants` + real-Postgres tests; DESIGN.md, SEO.md, D-086
- [x] 360 / 1440, FR / AR, keyboard, LCP, JS budget (Arabic product 169.8 KB), audit; `pnpm check` green
- [ ] **Owner:** review home and /decants on a phone and a computer, FR and « العربية », including the new Arabic texts (« العينات », intro, « ابتداءً من »)
- [ ] **Owner:** the hero text link « Ou en décant, dès 700 DA » was proposed and not built (`docs/design/home/proposal-hero-link-360.jpg`): keep it out, or ask for it
- [ ] **Owner:** swap the generated décants picture for a photo of the shop's own décant vials when you have one (same crops: wide 800 / 1280 / 2000 px and their mirrored `-rtl` copies in `client/public/home/`)
- [ ] **Owner:** the square crops `decants-square-*.webp` are unused by the final layout: delete them or keep them for later
- [ ] Watch: the Arabic product page has 0.2 KB of JS budget left

## Search moves from the header to the listing pages (owner brief, 2026-12-10, D-087) ✅ (awaiting owner review)
- [x] Header: search button, panel, state and `nav.search` removed; icons rechecked at 360 and 1440 px, FR and « العربية »
- [x] One search component (`components/store/search-form.tsx`, live wrapper `search-field.tsx`) used by `/recherche`, every listing and the 404 page
- [x] Every listing searches within its scope (`q` with brand, gender, category, décants, all perfumes, plus filters, sort, page reset); placeholder names the scope; `q` counts as a filter (badge, « Tout effacer »); empty state offers the whole catalogue
- [x] `/recherche` unchanged; SEO: `?q=` stays `noindex,follow`, canonical on the bare listing
- [x] Tests (listing search in a scope, page reset, clearing, the header without search, the 404 form), `pnpm check` green
- [ ] **Owner:** on a phone, search inside a brand (e.g. Lattafa), go back once, then clear with the × and with « Tout effacer »; also in « العربية »
- [ ] **Owner:** decide whether the home page needs a search field (proposed place in PROGRESS, not built)
- [ ] **Owner:** decide whether to add chips for every active filter (today none exist; the field itself shows the search)
- [ ] Watch: the Arabic listing pages have 0.5 KB of JS budget left (the product page now has 1.1 KB)


## UX audit and fixes (owner brief, 2026-12-11, D-088, D-089) ✅ steps 1–2 (awaiting owner review)
- [x] Step 1: audit `docs/audits/ux-2026-12.md` (journeys, findings, top 10)
- [x] Step 2: top 10 fixed. Search typos, Arabic brands and family words; contact after a failed checkout; unknown-number call wording; « Inspiré de » on cards; chip prices and décant labels; folded note and remembered wilaya; call summary; « Commencer les appels »; bulk « Préparée »; sold-out next step and COD line
- [x] Tests, walks at 320 / 360 / 1280 px FR and AR, `pnpm check` green
- [ ] **Owner:** run `pnpm --filter server db:seed` once so the dev DB's brands get their Arabic names (the migration is already applied)
- [ ] **Owner:** read the new call wording (« un numéro que vous ne connaissez pas ») and the décant line, FR and « العربية »
- [ ] **Owner:** test checkout with 3–5 real customers from an Instagram link, FR and AR: time to « Merci », where they scroll back, whether they see « Inspiré de »
- [ ] **Owner:** watch one real round of confirmation calls with « Commencer les appels »: is the call tab enough without « Articles »?
- [ ] **Owner:** time one real POS sale with the scanner
- [ ] **Owner:** fill the Arabic names of products customers write in Arabic (e.g. « سوفاج »), so search finds them
- [ ] **Owner:** decide on the 4 remaining step-3 proposals (audit §6: 2–5); proposal 1 is built
- [ ] **Owner:** `.gemini/` (created by the Impeccable update) is untracked: delete it or ignore it
- [ ] Watch: the Arabic listing has 0.2 KB of JS budget left

## Mobile and responsive audit and fixes (owner brief, 2026-12-11, D-090) ✅ steps 1, 2 and 4 (awaiting owner review)
- [x] Step 1: audit `docs/audits/mobile-responsive-2026-12.md` (M1–M19), screenshots in `docs/design/mobile-responsive/before/`
- [x] Step 2: shared fixes first (16 px fields on touch, pointer-based target sizes, safe areas, scroll padding, short-screen variant, header in px, `min-w-0` / container queries, table scroll cue), then pages (POS cart, product editor, brands, product title, invoice, 58 mm ticket, keyboard hints, PDF message)
- [x] Point 4: `pnpm sweep:overflow` (`client/scripts/overflow-sweep.mjs`, `playwright-core` 1.65.2 as a dev dependency)
- [x] Step 4: re-sweep 320–2560 px FR and AR, after screenshots in `docs/design/mobile-responsive/after/`, `pnpm check` green
- [ ] Step 3: owner picks among the proposals (audit, « Step 3 »); none is built
- [x] Watch: the Arabic listing has 0.1 KB of JS budget left (now 4.0 KB left after D-091)
- [ ] **Owner:** order from an Instagram story link on your own Android phone, FR and « العربية »: cart kept on reload, WhatsApp and call links, the PDF button (what does it do?)
- [ ] **Owner:** order from a TikTok bio link on your own Android phone, same checks
- [ ] **Owner:** go through checkout on an iPhone (Safari): no zoom on any field, buy bar and « Commander » clear of the home bar, an error on « Confirmer la commande » lands on the field under the header
- [ ] **Owner:** use the admin on your phone for one day: confirm orders, call customers, open an order; say which screen you need most (an orders card layout is proposed)
- [ ] **Owner:** try the POS on the counter device you plan to buy: say its screen size; scan with the on-screen keyboard closed; print a ticket on the thermal printer (58 or 80 mm)
- [ ] **Owner:** set Android to its largest font and open the shop in Chrome and in Instagram
- [ ] **Owner:** for a sharper hero on very large screens, provide the hero photo at 2560 px or more (today's master is 1916 px, M17)

## Animation and motion audit and fixes (owner brief, 2026-12-13, D-091) ✅ steps 1–4 (awaiting owner review)
- [x] Step 1: audit `docs/audits/animations-2026-12.md` (inventory of 38 animations, A1–A17)
- [x] Step 2: removed (families reveal, rail transition, thumbnail shadow transition), then fixed (one flight per add, drawer at 70 % of the flight, page enter in CSS, theme motion tokens, hero tokens and stagger, 320 ms hovers, marquee layer, one sheet motion, `busy` dim)
- [x] Step 3: proposals 1–4 built (fly-to-cart fix, order-placed mark, POS line tint and tick, `motion.test.tsx`); proposal 5 (View Transitions) not built
- [x] Step 4: traces before → after, interruptions, reduced motion, FR and AR, Impeccable scans, JS per route, DESIGN.md §6, `pnpm check` green
- [ ] **Owner:** check the motion on your own Android phone, FR and « العربية »: the hero, the brand strip (drag it, pause it), add to cart twice quickly (one bottle), open and close the cart and the filters, the « Merci » page after a real order
- [ ] **Owner:** turn on "Remove animations" in Android's accessibility settings and repeat: nothing should move, and the cart should open at once
- [ ] **Owner:** on the POS machine, scan the same item twice and another once: is the tint on the line enough to see which line changed, at the counter's light?
- [x] **Owner:** approved fixing AGENTS.md (2026-12-13): the Stack line now says "Motion: CSS, plus `motion/mini` (WAAPI) for the fly-to-cart only (D-047, D-091)"; rule 7 never mentioned LazyMotion and is unchanged
- [ ] **Owner:** decide whether View Transitions from listing to product are wanted now that listings have 4 KB of budget (CSS only, Chromium first)

## Forms and validation (owner brief, 2026-12-13, D-092, D-093) — steps 1–4 done (awaiting owner review)
- [x] Step 1: `docs/audits/forms-2026-12.md` (inventory, FM1–FM24, components to unify)
- [x] Step 2: shared rules (`shared/`), stable error codes FR + AR, unified fields, FM1–FM24 (audit §13)
- [x] Step 4: tests, walks FR / AR at 360 px, Impeccable scans, JS per route, DESIGN.md + SECURITY.md
- [ ] **Owner:** place a test order with autofill on your own phone (Chrome on Android, then Safari): do name, phone and address fill, and does the order go through at once?
- [ ] **Owner:** create a real product with two sizes and a décant
- [ ] **Owner:** run a real import file
- [x] Step 3 (owner picked 1–4, D-093): phone read-back, remember me on this device, bulk delivery fees, import error report
- [ ] **Owner:** paste the « Se souvenir de moi » sentence into the « Confidentialité » page of any database seeded before today (yours, and production if seeded earlier) (FR + AR text in `server/prisma/seeds/pages.json`; the seed does not overwrite an existing page)
- [ ] **Owner:** on your phone, order once with « Se souvenir de moi » ticked, open the checkout again, then try « Ce n'est pas moi »
- [ ] **Owner:** delivery fees: tick a few wilayas, « Ajouter » 100, check the highlighted rows, then « Annuler » (or save)
- [ ] **Owner:** import a file with a mistake, download « le fichier avec les erreurs », fix it in Excel and drop it back
- [ ] Later: upload progress and retry (FM19); codes for the remaining free-text messages (`OUT_OF_STOCK`, import file errors)

## Error handling (owner brief, 2026-12-13) — steps 1–4 done (awaiting owner review)
- [x] Step 1: `docs/audits/error-handling-2026-12.md` (failure inventory, E1–E20, error codes in use)
- [x] Owner go-ahead for step 2 with the `idempotencyKey` migration
- [x] Step 2: fixes E1–E20 (status per finding: audit §9), D-094; migration `20261213170000_order_idempotency_key`
- [x] Step 3: five proposals in audit §10 (none built)
- [x] Step 4: cases re-run before → after (audit §11), tests, ARCHITECTURE §2a, SECURITY A09/A10, DEPLOYMENT §4/§6/§9
- [x] **Owner:** JS budget: accepted; the budget is now 172 KB gzip (AGENTS.md rule 7, D-094). Arabic product page at 171.8 KB
- [x] **Owner:** audit §7 Q2 and Q3 answered: browse limit stays at 300/min; error-page contact stays a build-time constant (D-094)
- [ ] **Owner:** choose monitoring (audit §10 proposal 1: self-hosted journald check, or a hosted service) and any of proposals 2–5
- [ ] **Owner:** check the error pages on your phone (FR and AR): stop the api on staging, open the shop, tap « Réessayer », the phone and WhatsApp links
- [ ] **Owner:** on staging, deploy (`release.sh`) while an order is being placed: the order must arrive once, and the page must recover by itself or with « Réessayer »
- [ ] **Owner:** on the server, `sudo nginx -t` after installing the new `amir.conf` (request id, `always` removed); not testable here
- [ ] After the next deploy: remove the `details` alias next to `fields` in the error body (D-094)


## Server audit (owner brief, 2026-12-13) — steps 1–4 done (awaiting owner review)
- [x] Step 1: `docs/audits/server-2026-12.md` (B1–B13, R1–R4, S1–S10, P1–P3, missing tests)
- [x] Owner go-ahead for step 2; §5 answered with the recommendations (Q1 remove the delivery routes, Q2 masked log path, Q3 indexes now)
- [x] Step 2: fixes and `/simplify` (status per finding: audit §7), D-095; migration `20261214090000_audit_indexes`
- [x] Step 3: five proposals in audit §8 (none built)
- [x] Step 4: tests 491 → 505, seed idempotent with and without demo, dev walk (audit §9)
- [ ] **Owner:** pick any of the audit §8 proposals (1 reconciliation check, 2 slow-query log, 3 order moves on a row lock, 4 shared low-stock and 2FA-off helpers, 5 admin wording for an excluded bound)
- [ ] **Owner:** run `pnpm --filter server db:deploy` on staging and production to add the two indexes (additive)
- [ ] **Owner:** the dev database holds the walk's test order AP-2026-000003 (confirmed, holds stock), sale AP-2026-000004 and an opened Khamrah bottle: cancel the order or keep them
- [ ] Watch: the pg « client.query() while already executing » deprecation comes from Prisma 7.10's adapter; update Prisma before any move to pg 9

## Security audit (owner brief, 2026-12-14) — steps 1–4 done (awaiting owner review)
- [x] Step 1: `docs/audits/security-2026-12.md` (drift table, S1–S17, step-2 plan)
- [x] **Owner, now:** rotate the Cloudinary API secret (it is in `server/.env.example` and in git history on GitHub, S1); check the account's media and usage since 2026-12-07; never reuse the dev passwords — done 2026-12-14: new key `amir-api-staging` (Master admin: the « Media library user » role gets 403 on API uploads), checked with a test upload and delete
- [x] **Owner:** go-ahead for step 2 and answers to audit §7 (recorded at the end of the audit; repo public, so S1 is critical)
- [x] Step 2: fixes S1–S8, S11, S13, S14, each with a failing test first (audit §9, D-096)
- [x] **Owner:** after rotating, put the new Cloudinary key in your own `server/.env` and in Render and Vercel (staging), then disable the old key — done 2026-12-14, old key deleted
- [x] **Owner, staging:** add `HOST=0.0.0.0` to the Render api (and check `INTERNAL_API_KEY` is set on both Render and Vercel): since S5 the api refuses to start in production without them
- [ ] **Owner:** set « libération automatique » to 2 days in Réglages on any database seeded before D-096 (the seed only changes new ones)
- [ ] **Owner, backups:** create the B2 application key without `deleteFiles`, and a lifecycle rule on the bucket (DEPLOYMENT §8)
- [x] **Owner:** review step 2 and say go for step 3
- [x] Step 3: five proposals (audit §10, P1–P5)
- [x] **Owner:** picks: P4 only (P3 not now)
- [x] P4: secret scan of every tracked file in `pnpm check` (audit §10)
- [ ] **Owner, GitHub:** Settings → Code security: turn on secret scanning and push protection (free on public repos)
- [ ] **Owner:** never reuse the local database, super-admin or demo passwords that were in the old `.env.example` (public in the history)
- [x] Step 4: probes re-run on a scratch production build (audit §11), SECURITY.md drift, §3 row and §4 updated
- [ ] **Owner, VPS:** after installing nginx, check what could not be tested here: `limit_req` on login and orders, the 6 MB body cap with a 4 MB photo, fail2ban banning after repeated refusals, and that `X-Visitor-IP` / `X-Internal-Key` sent from outside are stripped
- [ ] **Owner, at go-live:** the external TLS and header scan (SSL Labs, securityheaders.com) is the go-live item in Phase 9 above; expect A or better and the headers in SECURITY.md §2
- [ ] **Owner:** a real restore test: take last night's B2 copy, decrypt it with the offline `age` key on another machine, restore it into a scratch database (DEPLOYMENT §8) and open a few orders; repeat every 3 months
- [ ] **Owner, production secrets:** generate new values on the server (`openssl rand -base64 48` for `SESSION_SECRET`, `openssl rand -hex 32` for `INTERNAL_API_KEY`), unique to production (never the staging or dev ones), a strong unique super-admin password removed from `.env.api` after the first seed, and a separate Cloudinary key for production

## i18n and RTL audit (owner brief, 2026-12-14) — step 1 done (awaiting owner review)
- [x] Step 1: `docs/audits/i18n-rtl-2026-12.md` (findings I1–I16, Arabic rewrites R1–R33, French F1–F3, glossary, step-2 plan); before screenshots in `docs/design/i18n-rtl/before/`
- [x] **Owner:** approve or edit the wording (audit §4) and answer Q1–Q5 (audit §7), then say go for step 2 — all approved 2026-12-14
- [x] Step 2: fixes I1–I8, I10–I12, R1–R33, F1–F3, glossary applied (audit §8, D-097); I9 not done (budget, admin has its own boundary)
- [ ] **Owner, database:** apply migration `20261214180000_commune_arabic_names` (`pnpm --filter server db:deploy` on staging and production): 40 Arabic commune names — **dev already done** (applied by mistake on 2026-12-14 during the SEO audit setup, together with `20261214090000_audit_indexes`)
- [ ] **Owner, by hand in Catégories** (seeds don't overwrite existing rows): Arabic names « Designer » → « عطور المصممين », « Niche » → « عطور النيش », « Inspirés » → « عطور مستوحاة », « Brumes & huiles » → « رذاذ وزيوت عطرية », and that category's Arabic description → « رذاذ للجسم والشعر وزيوت عطرية. »
- [ ] **Owner:** run `pnpm --filter server db:seed` once so the note « Fleur d’oranger » gets its typographic apostrophe (notes are updated by the seed)
- [ ] **Owner, content:** give an Arabic name to products whose name has French words (« Coffret… », « … brume corps & cheveux », « … huile parfumée », « … Femme »), see audit I13
- [ ] **Owner:** a native Arabic speaker reads the new texts (audit §4 and D-097, especially the delays « من يومين إلى 4 أيام » and the admin counts)
- [ ] **Owner:** check the shop on an Android phone set to Arabic
- [x] **Owner:** review step 2 and say go for steps 3 and 4 (2026-12-14)
- [x] Step 3: five proposals in audit §9 (P1 lint ban on physical direction, P2 glossary + test, P3 « Sans arabe » in the admin, P4 FR/AR walk script, P5 Arabic folding in search)
- [x] Step 4: re-run on a scratch stack (audit §10): Arabic admin 17 pages × 2 widths clean, Arabic PDF checked, one bidi slip fixed (call tab), DESIGN §3 updated, screenshots in `docs/design/i18n-rtl/after/`
- [x] **Owner:** pick among P1–P5 — all five, playwright-core OK (2026-12-14)
- [x] P1–P5 built (audit §11, D-098)
- [ ] **Owner:** in the admin, open Produits → « Texte arabe » → « Sans arabe » and give those products an Arabic name or description (the dashboard line counts the online ones)
- [ ] **Owner:** a native Arabic speaker also reads the « Sans arabe » strings (audit §11) and « إلى 69 ولاية، إلى المنزل… » (Aide, livraison)
- [ ] **Owner, before each release touching text or layout:** run `pnpm --filter client i18n:walk` against a stack with data (AGENTS commands)

## SEO audit (owner brief, 2026-12-14) — step 1 done (awaiting owner review)
- [x] Step 1: `docs/audits/seo-2026-12.md` (G1–G21, proposed content §4, questions §5, step-2 plan §6)
- [x] **Owner:** answers Q1–Q5 (2026-12-14, audit §5: no street; Arabic brand name in AR title + description; slogan H1 kept; thin pages below 3 products; all of §4 approved)
- [x] **Owner:** go for step 2 (2026-12-14)
- [x] Step 2: G1–G17, G19 (audit §7, D-099); G18 closed (slogan kept)
- [ ] **Owner, existing databases** (seeds don't overwrite rayons): in Admin → Catégories, enter the §4.1 SEO titles and descriptions (FR + AR) of the 7 rayons, or ask for a one-off data migration
- [ ] **Owner:** in Admin → Pages → Référencement, enter the §4.2 descriptions of the six « Aide » pages
- [ ] **Owner, optional:** SEO titles for the « Aide » pages and French brand pages (today « Contact | Amir Parfume », « Dior | Amir Parfume »)
- [ ] **Owner:** a native Arabic reader checks the new Arabic SEO texts (audit §4, D-099)
- [x] **Owner:** go for steps 3 and 4 (2026-12-14)
- [x] Step 3: five proposals in audit §8 (P1 scent-family pages, P2 1200×630 share card per product, P3 « Autres parfums {marque} » on product pages, P4 image SEO, P5 Organization + WebSite JSON-LD)
- [x] Step 4: re-run on a scratch stack (audit §9), SEO.md rules and status updated
- [x] **Owner:** pick among P1–P5 — all five (2026-12-14)
- [x] P1–P5 built (audit §10, D-100)
- [ ] **Owner:** in the product editor, link « Inspiré de » to the catalogue product when the original is sold here, so its page shows « Parfums inspirés de … » (demo data links none)
- [ ] **Owner:** a native Arabic reader also checks the D-100 strings (« العائلة العطرية: … », « عطور أخرى من … », « كل عطور … », « عطور مستوحاة من … »)
- [ ] **Owner, at go-live:** share one product link on WhatsApp to check the 1200×630 card (Cloudinary only)
- [ ] **Owner, at go-live (production domain):** Search Console: add the Domain property (DNS TXT), submit `https://<domain>/sitemap.xml`, check robots.txt has no `Disallow: /`, ask for indexing of `/` and `/ar` (DEPLOYMENT §10)
- [ ] **Owner, at go-live:** Rich Results Test on one product URL (Product with one Offer per size + BreadcrumbList), `/page/faq` (FAQPage) and `/page/contact` (Store); fix anything it reports before asking for indexing
- [ ] **Owner, at go-live:** Google Business Profile: the name, address (« Mohammadia 16131, Alger », Q1), phone 0540 56 76 53, hours and website must match Réglages exactly; add the site URL and the Instagram and TikTok links there
- [ ] **Owner, at go-live:** re-run Lighthouse on staging or production with Cloudinary on (the demo stack served full-size photos, audit G21)

## Accessibility audit, WCAG 2.2 AA (owner brief, 2026-12-14) — steps 1–3 done (awaiting owner picks)
- [x] Step 1: `docs/audits/accessibility-2026-12.md` (A1–A17, checklist §4, step-2 plan §6)
- [x] **Owner:** go for step 2
- [x] **Owner:** OK the Arabic cart-button wording (A5) and a deeper hero scrim (A11)
- [x] Step 2: fixes, serious first (A1, A2), then moderate and minor (D-101; audit §7)
- [x] Step 3: at most five proposals (audit §8: P1 axe in check, P2 « Accessibilité » page, P3 checkout error summary, P4 forced colours, P5 admin shortcut hints)
- [ ] **Owner:** pick from P1–P5 (P1 needs OK for `axe-core` as a dev dependency; P2 needs the page wording approved)
- [ ] Build the picked proposals
- [ ] Step 4: re-run axe and the manual checks, before → after; drop DB `amir_a11y_check`
- [ ] **Owner:** TalkBack on Android in FR and AR (home → product → cart → checkout → confirmation PDF)
- [ ] **Owner:** NVDA on the admin PC (orders, product editor with its size sheet, POS)
- [ ] **Owner:** a phone with large text (Android font size at maximum) on home, product and checkout
- [ ] **Owner:** a real keyboard on the POS (scan field, F2, F9, Enter, P)
