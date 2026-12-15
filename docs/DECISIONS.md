# Decisions (ADRs)

Format: context → decision → consequences. Status: Accepted unless noted.

## D-001 — Store name and brand
- **Context:** The logo reads "AMIR PARFUME". An older Instagram account was called "The Perfume HQ".
- **Decision:** The brand is **Amir Parfume**, spelling kept. The logo will be redrawn as a clean SVG: new crown and bottle line-art, with none of the stock illustration or its watermark.
- **Consequences:** The logo set in `docs/design/logo/` was **approved by the owner on 2026-12-02**.

## D-002 — Accent colour and homepage (decided 2026-12-02)
- **Superseded in part by D-051** (2026-12-02): the storefront is now light (« Atelier Rosé ») with a deep-rose accent; the « Vitrine » composition stays.
- **Decision:** **Champagne** `#C8A96A` (hover `#DCC392`), with homepage composition **A "Vitrine"** (lit shop-window hero, product label with sizes and add-to-cart, trust ledger, asymmetric shop grid, family index, « Inspiré de » pairing, category mosaic, hours). Saffron is dropped.

## D-003 — Catalog model (accepted as proposed)
- Gender: enum on Product (`HOMME | FEMME | MIXTE`).
- Category: one per product (Designer, Niche, Oriental, Dupe/Inspiré, plus Coffrets and Body & huiles, see D-004). Each category has an image, FR/AR names and a slug.
- Brand: its own table.
- Variant: concentration enum (`EXTRAIT | PARFUM | EDP | EDT | EDC | HUILE | BRUME`), size in ml, price, compare-at price, stock and **several barcodes**. The SKU is internal only.
- Attributes: generic, admin-managed (single or multi-select, filterable flag, FR/AR) for family, season, occasion, longevity and sillage.
- Notes library, linked to products with a layer (top / heart / base).
- Collections: flags (`isNew`, `isBestSeller`, `isFeatured`). "Promotion" is derived from the compare-at price.
- Dupe link: optional `inspiredByName` text, plus an optional relation to a catalog product.

## D-004 — Extra product types
- **Décants** are variants (5 / 10 ml) of the same product, not separate products. **Amended by D-082:** a décant has no stock of its own; it is poured from an opened bottle of the same product.
- **Coffrets** form a category. Contents are described in the description for now; a structured pack model comes with promotions (D-008).
- **Body mists and oils** are products whose variant concentration is `BRUME` or `HUILE`.
- **Bakhoor (confirmed 2026-12-02):** its own category, « Bakhoor » / « بخور ». Bakhoor products use `gender = MIXTE`. A variant's `concentration` is **nullable** (null for bakhoor), and its size is in **grams**, so the variant gets `sizeUnit: ML | G`. Notes and family attributes still apply. Product pages hide the concentration, the longevity/sillage indicators and the « Inspiré de » block when they don't apply.

## D-005 — Dupes
- **Decision:** Show « Inspiré de X » / « مستوحى من X » as **plain text**: no logo of the original brand, and never the words "copie" or "replica". A short notice on dupe product pages says the product is an original creation inspired by the scent's olfactive profile and is not affiliated with the original brand.

## D-006 — Payment
- **Decision:** Cash on delivery only. `Order.paymentMethod` is an enum (`COD` today) so CIB, Edahabia or BaridiMob can be added later without reshaping orders.

## D-007 — Delivery
- Home and stop-desk fees per wilaya (69), no free-shipping threshold.
- No carrier chosen, so tracking is manual: the admin enters the tracking number and carrier name.
- A `DeliveryProvider` interface is defined in the server, with only a manual implementation. Yalidine or ZR Express can be added later behind it.

## D-008 — Promotions deferred
- **Decision:** No promo codes, quantity offers or packs at launch. Only the per-variant compare-at price (strike-through price and % badge).
- **Consequences:** The order totals service has a single `applyDiscounts()` step that does nothing today, so promotions can be added later without rewriting checkout. The checkout UI has no promo field.

## D-009 — Order confirmation workflow
- Statuses: `NOUVELLE → CONFIRMEE → PREPAREE → EXPEDIEE → LIVREE | RETOURNEE | ANNULEE`.
- Call attempts are logged with an outcome (`PAS_DE_REPONSE`, `RAPPELER`, `CONFIRMEE`, `ANNULEE`, `FAUX_NUMERO`), a note, the agent and a time. The admin has a "To confirm" queue sorted by the next callback. *Changed by D-057: the queue page is gone; the order page carries the call workflow and the orders list filtered on « Nouvelle » shows each order's callback.*
- Stock is reserved when the order is placed, released on Annulée or Retournée, and released automatically if the order is not confirmed after N days (configurable).

## D-010 — Returns
- Refund or exchange within 7 days, **sealed products only**. The CMS "Livraison & retours" page is seeded from this and marked for review.

## D-011 — POS hardware unknown
- Scanner: any keyboard-wedge (USB or Bluetooth HID) scanner works with the same input handling, so no driver is needed.
- Receipt: browser print with CSS for **58 mm and 80 mm**, selected in Store settings (default 80 mm). A PDF/A4 fallback is available when no thermal printer is connected.

## D-012 — Customers and marketing
- Guest checkout only. Orders are tracked with the order number and phone.
- Local wishlist (localStorage).
- No reviews, newsletter, WhatsApp opt-in or **tracking pixels**. The CSP therefore allows only own origins and Cloudinary.

## D-013 — Languages
- French is the default, Arabic is full RTL, no English. URLs: `/` = FR (default), `/ar/...` = Arabic. hreflang `fr-DZ`, `ar-DZ`, x-default → FR.

## D-014 — Product photos (Accepted with caution)
*Amended by D-068: pictures may now be fetched automatically from Wikimedia Commons, free licences only.*
- **Context:** The owner has no photos and plans to have them scraped from another website after the build.
- **Decision:** Not done now. When it comes up, check first that the source allows reuse: brand press kits or the supplier's official assets are fine; another shop's own photos are not. Images are re-uploaded to Cloudinary, never hotlinked. A short photo guide for in-store shots is included as a fallback.
- Demo seed images until then: neutral placeholders in `client/public/perfumes/`.

## D-015 — Roles (matrix from §6 confirmed)
| Area | Super-admin | Admin | Vendeur |
|---|---|---|---|
| Dashboard | full | full | own sales only |
| POS | ✓ | ✓ | ✓ |
| Orders | ✓ | ✓ | view + call log + status up to Confirmée/Annulée |
| Catalog (products, categories, brands, attributes) | ✓ | ✓ | read |
| Stock | ✓ | ✓ | read |
| Delivery fees, Store info, Pages | ✓ | ✓ | — |
| Users | ✓ | admins/vendeurs only | — |

- Cost prices: **not tracked** (owner's answer), so this column is dropped.
- Deny by default. Guards are enforced on the server for every route.

## D-016 — Notifications
- In-admin only: polling every 30 s, or SSE, for new orders, with a sound and an unread badge. No email, Telegram or WhatsApp.

## D-017 — Admin UX target
- The owner edits products on **desktop**, so forms are dense, keyboard-friendly and in two columns. Admin layouts still work on tablet but are not optimised for phone, except the POS and the order "To confirm" queue.

## D-018 — Typography and design system (Phase 1)
- **Decision:** Bodoni Moda (display) + Manrope (UI) for Latin; Amiri (display) + Tajawal (UI) for Arabic. All are SIL OFL, self-hosted and subset. Tokens are in DESIGN.md.
- **Consequences:** No licensing cost. Bodoni needs optical-size control (`opsz`), because the default poster cut is too thin on phones.

## D-019 — Rendering: React Router framework mode with SSR (Accepted by the owner, 2026-12-02)
- **Context:** The storefront must be indexable, and WhatsApp and Instagram previews need real HTML. Prices and stock change often, so pages prerendered at build time would go stale between deploys.
- **Options:** (a) client SPA + a prerender step: stale prices, needs a rebuild on every catalog edit; (b) Vike: replaces React Router, which conflicts with the pinned "React Router data routers with loaders"; (c) **React Router framework mode** (v8, the current major): the same loaders API, SSR per request, Vite-based.
- **Decision:** (c). Storefront routes render on the server in a `web` Node process. Admin routes are client-only (`clientLoader`, lazy). The api stays a separate Express process.
- **Consequences:** One extra Node process on the VPS. React Router requires `root.tsx` and `routes.ts` at the top of its app directory, so they live in `client/src/` (`appDirectory: "src"`) instead of `client/src/app/router.tsx`. `src/app/` keeps the locale boundary; the rest of the §3 folder shape is unchanged. Staging web runs on Vercel with the React Router preset.

## D-020 — URL scheme
- French unprefixed, Arabic under `/ar`. Latin slugs shared by both languages. Product URL is `/parfum/{brand}-{name}` with no gender segment, so editing the gender doesn't break links. Details in SEO.md.

## D-021 — Sessions instead of JWT
- Opaque token in an httpOnly cookie; the DB stores its hash. Revocation is immediate (logout everywhere, disabling a user), which signed JWTs can't do without a denylist. Details in ARCHITECTURE.md §5.

## D-022 — Money as integer dinars
- `Int` DA everywhere (price, compare-at, fees, totals). No floats and no subunits.

## D-023 — Delivery fees by zone (approved by the owner, 2026-12-02)
- **Context:** The owner's real fees are unknown and no carrier is chosen (D-007).
- **Decision:** `delivery-rates.json` seeds every wilaya by zone (home / stop-desk DA, delay in days): Alger 400/250 (1–2) · nearby (Blida, Boumerdès, Tipaza) 600/400 (1–2) · north 700/450 (2–3) · highlands, including the new wilayas 59–69, 800/550 (2–4) · south 1100/700 (3–6) · far south 1500/1000 (5–8). The owner approved these fees on 2026-12-02 (`delivery.ratesNeedReview = false`). They stay editable per wilaya in the admin.
- **Wilaya list:** 69 wilayas and 1,541 communes per loi 26-06 and décret 26-206 (59 Aflou … 69 El Abiodh Sidi Cheikh). The new wilayas only start operating on 1 January 2027, and carriers may still route those communes under their former wilaya. This is to be checked with the chosen carrier (D-007). Data source and licence are in `server/prisma/seeds/NOTICE.md`.

## D-024 — Toolchain versions (Phase 2)
- **Node 24 LTS**, pinned through pnpm `devEngines.runtime` (pnpm downloads it for this repo, so nothing global changes) and `.nvmrc` for servers. The machine's Node 20 is past end of life and too old for Prisma 7 and React Router 8.
- **TypeScript 5.9**: TypeScript 7 is out, but typescript-eslint supports only < 6.1.
- **Prisma 7.10** (stable): the `prisma-client` generator → `server/src/generated/prisma`, datasource URL in `prisma.config.ts`, client through `@prisma/adapter-pg`. The npm `latest` tag points at an 8.0 release candidate, which is deliberately not used.
- **React Router 8.5**, Vite 8, Tailwind 4, Vitest 5, ESLint 10, Express 5, Zod 4.
- Native build scripts are limited to `argon2`, `esbuild` and `prisma` (`allowBuilds` in `pnpm-workspace.yaml`).

## D-025 — Development database in Docker
- **Replaced by D-081** (2026-12-09): development now uses the machine's own PostgreSQL 18 on 5432, and the Docker setup was removed.
- `docker compose up -d db` (Postgres 18) on `127.0.0.1:5433`, so it doesn't touch the machine's own PostgreSQL on 5432.

## D-026 — Seed policy
- Re-running the seed never overwrites owner edits: categories, brands, pages, settings and fees are created once (`update: {}`). Reference data (wilaya and commune names, notes) is refreshed.
- Demo products (and, since D-065, demo staff and demo orders) load only with `SEED_DEMO=true`. Their SKUs start with `DEMO-`, barcodes are valid EAN-13 in the 20 in-store prefix, and images are labelled placeholders (`client/public/perfumes/b1–b5.png`). Never seed demo data in production.
- The super-admin is created from `SUPERADMIN_*` env only if no super-admin exists. Recovery: `pnpm --filter server user:recover -- --email <email>`.

## D-027 — Admin uses a light surface
- **Superseded in part by D-052** (2026-12-03): the sidebar is light (powder) and the rose accent replaces `or-fonce`; the light ground, Bodoni titles and the no-side-bar active state stay.
- **Context:** The storefront is dark (D-002). The admin is used for long data-entry sessions on a desktop under shop lighting (D-017).
- **Decision:** The admin has a light ground (`papier #F7F6F3`, white panels, ink `#18181A`) with a noir sidebar carrying the logo. Page titles use Bodoni, and the focus ring is darker champagne (`or-fonce #7F6229`, ≥ 3:1 on white). Tokens are in `client/src/styles/app.css` (`@utility admin`).
- **Consequences:** The admin and the storefront are visually distinct. Shared fonts and the accent keep it on-brand.

## D-028 — Auth implementation details (Phase 3)
- Session token: 32 random bytes in an httpOnly cookie. The database stores `HMAC-SHA256(SESSION_SECRET, token)`, so a database leak alone cannot forge a cookie. Cookie names are `__Host-amir_sid` and `__Host-amir_csrf` in production, `amir_sid` and `amir_csrf` in development.
- Expiry: 12 h idle (touched at most once a minute), 7 days absolute. Rotated on login. Role change, deactivation or password reset revokes the user's sessions; a password change revokes the user's other sessions.
- CSRF: double-submit token (readable cookie → `X-CSRF-Token`), compared in constant time, on every unsafe admin and auth route. An Origin allow-list check also applies to every unsafe API request.
- Lockout: 5 failures → 15 min lock, plus 10 logins per 15 min per IP. Unknown email, wrong password, disabled and locked accounts all return the same message, and the response time is equalised with a dummy hash.
- Optional TOTP was deferred to Phase 8 and is now in place for every staff account: see D-049.

## D-029 — Stock is only changed through Stock movements
- The product form sets **initial** stock when a variant is created (recorded as a `RECEPTION` movement). After that, stock is read-only in the product form and changes only through the Stock module (Phase 5), the POS (Phase 6) and orders, each with a reason. This keeps a full movement history.

## D-030 — Image storage without Cloudinary (development only)
- With no `CLOUDINARY_URL`, uploads are written to `client/public/uploads/` (served by the web app, never by the API), and to the OS temp directory during tests. In production a missing `CLOUDINARY_URL` returns 503. Every upload passes multer limits (5 MB, 10 files, declared type) **and** a magic-byte check with `file-type`.

## D-031 — Integration tests use a real Postgres
- Server tests run against `amir_parfume_test` on the local PostgreSQL (`TEST_DATABASE_URL`, default `postgresql://amir:amir_dev@localhost:5432/amir_parfume_test`; D-081). The database is created and migrated automatically by `src/test/global-setup.ts`, and tables are truncated between tests. Test files run one after another. The local PostgreSQL must be running for `pnpm check`.

## D-032 — Staff log in with a username (owner request, 2026-12-02)
- **Decision:** Admin login is **identifiant + mot de passe**. The username is unique and lowercase, 3–32 characters from `a-z 0-9 . - _`, and login matches it case-insensitively with spaces trimmed. Each account also has a **full name** (shown in the admin and later on POS receipts) and an optional **phone** (Algerian mobile, stored as +213…) and optional **email**. Phone and email are contact details only; the login refuses an email.
- **Self-service:** "Mon compte" lets anyone edit their own name, phone and email. The username and role are changed only by a manager (rank rules from D-015). Changing someone's username signs them out.
- **Migration:** `20261202120000_user_username_login` adds `username` (backfilled from the email's local part, e.g. `owner@example.com` → `owner`) and `phone`, and makes `email` optional. It was hand-written because `migrate dev` is interactive here; verified with `prisma migrate diff` (no drift).
- **Ops:** seed env `SUPERADMIN_USERNAME` (+ optional `SUPERADMIN_EMAIL`); recovery is `pnpm --filter server user:recover -- --username <identifiant>`.

## D-033 — Public catalog served from an in-memory index
- **Context:** About 50 products. Filters need facet counts, accent- and Arabic-insensitive search, and sorting by the "from" price, none of which Prisma does cheaply.
- **Decision:** `/api/v1/store` loads every ACTIVE product (active category and brand, at least one active variant) into a 60 s in-memory index. Filtering, **disjunctive facets** (each facet ignores its own filter), search (folded FR/AR text over name, brand, notes and the inspired-by name) and sorting run in memory. Any successful admin write clears the cache, so edits show immediately. Public GETs send `Cache-Control: public, max-age=60, stale-while-revalidate=300` plus an ETag.
- **Consequences:** Fast and simple up to a few thousand products. Past that, move filtering to SQL behind the same API.

## D-034 — Checkout and anti-fraud rules
- The server recomputes every price, fee and total (`quote()`). Client amounts are never read. `applyDiscounts()` is the empty hook for promotions (D-008).
- Stock is reserved inside the order transaction with a guarded `UPDATE … WHERE stock - reserved >= qty` (tagged `$executeRaw`), so concurrent orders can never oversell. This is proven by a test where two orders race for the last unit.
- Order numbers `AP-YYYY-NNNNNN` come from a per-year `OrderCounter` row (migration `20261202130000_order_counter`).
- Refusals: honeypot filled or form sent in under 3 s → 422. Blacklisted phone → 422 with a WhatsApp invitation. More than 3 web orders per phone per hour → 429, plus 5 per hour per IP. Same phone and same items within 30 min → order created but **flagged duplicate** for the confirmation agent. The IP is stored only as an HMAC hash.
- Tracking needs the order number **and** the phone. Any mismatch is a plain 404, and the phone is never echoed back.

## D-035 — The full bottle represents a perfume
- Cards, page titles and the pre-selected size use the largest size (the full bottle, falling back to the largest size in stock). Décants are extra sizes, and the card shows "dès <cheapest price>" when several sizes exist (replaced by D-076). Products without a concentration (bakhoor) show their category instead.

## D-036 — Storefront uses `fetch`, the admin keeps axios
- axios added 20.7 KB gzip to every shop page. The storefront now uses a small `fetch` client (`services/api.ts`), and axios stays in the lazy admin bundle. Shop pages measure about 157 KB gzip (budget 170).

## D-037 — Deferred from Phase 4 (planned, not forgotten)
- **Phase 7 (SEO completion):** `sitemap.xml` and `robots.txt`. Meta, canonical, hreflang, Product/AggregateOffer, BreadcrumbList, Store and FAQPage JSON-LD are already live.
- **Phase 8 (motion and performance):** Framer Motion (LazyMotion) page transitions, fly-to-cart, Lenis smooth scroll evaluation, per-locale dictionary splitting (both dictionaries ship today, about 6 KB), and a security-headers / CSP pass for the web app. The API already has its own CSP. Done in Phase 8: D-046 (dictionaries), D-047 (motion, Lenis not adopted), D-048 (web-app headers).
- **Phase 5:** admin order list, confirmation queue, new-order sound and badge, stock adjustments, delivery-fee editor, CMS editor (sanitize on write; storefront rendering already sanitizes on the server).

## D-038 — Order status flow and its stock effects (Phase 5)
- **Flow:** Nouvelle → Confirmée | Annulée · Confirmée → Préparée | Expédiée | Annulée · Préparée → Expédiée | Annulée · Expédiée → Livrée | Retournée · Livrée → Retournée (7-day returns, D-010). Retournée and Annulée are final. Any other move is a 409.
- **Stock:** a web order holds a reservation while Nouvelle, Confirmée or Préparée. Annulée releases it (`LIBERATION`). Expédiée turns it into a sale (`LIBERATION` + `VENTE_WEB`, stock and reserved both drop). Retournée puts the units back (`RETOUR`). All stock writes go through `server/src/lib/stock.ts`: guarded UPDATEs plus a movement row in the same transaction, so stock can never go negative or below what is reserved.
- **Roles (D-015):** a Vendeur may only confirm or cancel an order that has not been prepared. Editing lines, fees and addresses, shipping, the blacklist and the CSV export need `orders:write`.
- **Concurrency:** each status change is an UPDATE guarded by the previous status (and edits by `updatedAt`). If two people act at once, one wins and the other gets "La commande a été modifiée entre-temps".
- **Call log:** the outcome drives the status. « Confirmée » confirms a new order. « Annulée » and « Faux numéro » cancel it with a reason. « À rappeler » requires a time, and the queue orders calls as: callbacks due → never called (oldest first) → already tried → callbacks later.

## D-039 — "Automatic release" means automatic cancellation
- **Context:** D-009 says unconfirmed orders release their stock after N days. Releasing the reservation while leaving the order « Nouvelle » would let it be confirmed later with no stock behind it.
- **Decision:** an hourly job cancels web orders still « Nouvelle » after `settings.orders.autoReleaseUnconfirmedDays` (default 3, 2 for new databases since D-096; 0 = off) **with no call logged in that time**. The reason is recorded and the history line shows "Automatique".

## D-040 — Order edits and customer data in the audit log
- Edited lines keep the price the customer saw, and added lines take today's catalogue price. Lines can be changed only before shipping. Changing the wilaya or mode recomputes the fee from the rates unless a fee is typed, which is a manual override.
- The audit log never copies customer data: changed personal fields (name, phone, address, note) are listed by name only, blacklisted phones are masked (`+2135****653`), and a CSV export records who exported it and which filters were used, never the rows.

## D-041 — CSV product import: create only
- One row per size. Rows with the same brand and name make one product. ~~Missing brands are created~~ (amended by D-062: brands must exist too), and categories must already exist. A product already in the catalogue is **skipped, never overwritten**. New products default to « Brouillon ». Initial stock is a `RECEPTION` movement (D-029).
- A dry run validates the whole file (columns, values, barcode clashes in the file and in the database) and returns errors by line. The import runs only when the dry run is clean. The import reads UTF-8 or Windows-1252, the format French Excel saves by default, and the separator can be `;`, `,` or tab.

## D-042 — Print documents, CMS pages, settings
- **Invoice title:** the document is called « Facture » only once the shop's legal identifiers (RC, NIF, NIS, AI) are filled in Informations. Until then it is called « Bon de commande », so the shop never issues an incomplete invoice. The delivery note shows the amount to collect and signature boxes. Both are A4 browser prints.
- **CMS:** pages are sanitized on write on the server, with the same allow-list as the storefront renderer, which sanitizes again on output. Pasting inserts plain text. The six pages linked from the footer keep a fixed address and cannot be deleted. Saving a page clears « À relire ». A renamed page gets a 301.
- **Settings:** one form per key, validated by key and merged over the stored value. `orders.numberPrefix` is not editable because tracking validates `AP-YYYY-NNNNNN`. Opening hours now support « Fermé » days on the storefront too.
- **New-order alerts (D-016):** the admin polls every 30 s while the tab is visible. A badge on « À confirmer », a count in the tab title, a banner and a synthesised two-note chime (no audio file) signal a new order. The chime can be muted, and that setting is remembered per browser.

## D-043 — Counter sales (POS, Phase 6)
- **What can be sold:** any active size of a product that is not deleted, online or not (a draft can already be on the shelf). Only unreserved units: `stock − reserved`. Units held by web orders are never sold at the counter. This is enforced by a guarded UPDATE, and two tills racing for the last unit are tested.
- **The sale:** prices come from the catalogue, never from the till. It is recorded as an `Order` with `source BOUTIQUE`, `status LIVREE`, `paymentMethod CASH`, `deliveryMode PICKUP`, the seller, cash received and a `VENTE_BOUTIQUE` movement per line, in one transaction. Cash received must cover the total; an empty field means the exact amount. No discount at the till (D-008). *Amended by D-058: a manual discount per sale. Amended by D-063: no cash received or change.*
- **Walk-in customers are anonymous:** name and phone are optional. Anonymous sales store an empty phone, and the order page never links them to each other. Duplicate detection on web orders now only compares web orders.
- **Returns:** an admin records « Retournée » on the sale, which puts the units back (D-038). A vendeur cannot.
- **Visibility (D-015):** « Ventes du jour » shows a vendeur only their own sales; admins can switch to the whole shop. A vendeur can reprint only their own tickets.
- **Scanner:** any keyboard-wedge scanner. Keys typed while no field has focus are sent to the scan field, so a scan is never lost. Enter looks up a barcode, then a SKU, then falls back to a name search. Shortcuts: F2 (scan), F9 or Ctrl+Entrée (encaisser), Entrée (next customer), P (print).
- **Receipt:** printed from the till page without a pop-up: the ticket is portalled and everything else is hidden in print. `@page` is sized to 58 or 80 mm (Informations setting), with an A4 option when there is no thermal printer. Automatic printing after each sale is an opt-in, remembered per till. The cart survives a page reload (localStorage on that till).
- **Not done:** no idempotency key on a sale. The button is disabled while the request runs. If the network drops after the server saved the sale, the till shows an error and the sale appears in « Ventes du jour »; check there before ringing it up again.

## D-044 — Sales statistics: what the dashboard counts (Phase 7)
- **« Encaissé »** = orders delivered in the period, on the **articles subtotal**. Delivery fees are collected for the carrier, so they are left out. A counter sale counts on the day it is rung up; a web order counts on the day it is marked « Livrée ». If an order is returned later it drops out, so a past period's figure can go down.
- **Web funnel** = web orders *received* in the period, by their status today. Confirmation rate = confirmed or later ÷ every order no longer « Nouvelle ». Delivery rate = « Livrée » ÷ (« Livrée » + « Retournée »). The same counts are shown per wilaya, with a return rate highlighted at 30 % or more.
- **« Confirmé, pas encore livré »** = web orders Confirmée, Préparée or Expédiée right now, **total including the fee**, because that is what the courier collects.
- **Periods** are Algiers calendar days (UTC+1, no daylight saving), both ends included, at most 367 days. Bars are per day up to 62 days, per month beyond. The comparison is with the same number of days just before.
- **Best sellers** group all sizes of a product, ranked by units and then amount.
- **Vendeur (D-015):** `dashboard:read_own` returns only their own counter sales. The site, wilaya, pipeline and per-seller blocks are `null` for them, whatever the query asks for. One endpoint, `GET /admin/dashboard/stats`, takes either permission and is scoped in the service.
- Computed on each request from the orders table. That is fine at this shop's volume (hundreds of orders a month). A daily rollup table can come later if it gets slow.

## D-045 — Sitemap, robots.txt, activity log (Phase 7)
- `/sitemap.xml` and `/robots.txt` are server-rendered resource routes of the web app. The sitemap reads the public `GET /store/sitemap`, which is cached 60 s and cleared on admin writes. It lists home, `/parfums`, the three genders, `/marques`, rayons and marques **that have at least one product online**, every online product (with its first photo) and published CMS pages. Each URL appears in FR and AR with `xhtml:link` hreflang alternates (fr-DZ, ar-DZ, x-default). A listing's `lastmod` is the latest change to the listing itself or to any product on it.
- `robots.txt` disallows `/admin`, `/api`, `/panier`, `/commande`, `/suivi`, `/recherche`, `/favoris` and their `/ar` twins, and links the sitemap. Filtered listings stay crawlable because they carry `noindex,follow` themselves. With `SITE_NOINDEX=1` (staging), it disallows everything.
- **Activity log** (`/admin/activite`, `audit:read`): filters by person, area (an action family such as `order.`, or a prefix such as `attribute*`) and Algiers dates; 50 per page; each entry shows its before → after detail and links to the target. Entries whose account was deleted read « Compte supprimé », and background jobs read « Système ». Customer data never appears (D-040).

## D-046 — One dictionary per page (Phase 8)
- Each language has its own locale boundary route (`app/locale-fr.tsx`, `app/locale-ar.tsx`) that imports **only** its JSON dictionary. The boundary passes it to i18next and exposes it as `handle.dict`. Route `meta` functions read it with `translator(matches)`. A French page never downloads the Arabic dictionary and the reverse; about 3 KB gzip less per page.
- No fallback language: a key missing in one dictionary would show raw, so a test fails when the FR and AR key sets differ or a value is empty.

## D-047 — Motion: `motion/mini`, page enter, fly-to-cart; Lenis not adopted (Phase 8)
- **Library:** Motion's `animate` from `motion/mini` (pinned `motion@14.14.0`), which drives the browser's Web Animations API. About 2 KB gzip, against about 20 KB for LazyMotion + `m` + `domAnimation`, for the same transform/opacity animations. The storefront stays under the 170 KB budget (151.6–158.6 KB per page, measured on the production build).
- **Presets** live in `client/src/components/motion/motion.ts`: `pageEnter` (content rises 8 px from 35 % opacity, 320 ms expo-out, on client navigation only, never on first load), `pulse` (cart icon) and `flyTo`. WAAPI ignores the CSS reduced-motion override, so every preset checks `prefers-reduced-motion` and does nothing.
- **Fly-to-cart:** a copy of the product picture arcs into the header cart icon (600 ms, `EASE_TRAVEL` ease-in-out, because expo-out finishes before the eye can follow), the icon pulses, then the cart drawer opens. It leaves from the picture when at least 40 % of it is on screen, otherwise from the button pressed. It is used on the product page (main button and sticky bar) and the home hero. With reduced motion the drawer opens at once.
- **Lenis is not adopted.** It does nothing for touch scrolling on Android by default, where most customers are. It would cost about 5 KB of the remaining budget, and it interferes with dialogs (cart drawer, filters sheet), sticky bars and React Router's scroll restoration. Native scrolling stays.

## D-048 — Security headers on the web app (Phase 8)
- `entry.server.tsx` sets them on every HTML response **in production** (dev keeps Vite's inline scripts working). CSP: `default-src 'self'`; scripts from our origin plus a **per-request nonce** for React Router's inline hydration scripts (no `'unsafe-inline'` for scripts); styles allow inline (React style props, blur placeholders); images from our origin, Cloudinary and `data:`; the only frame is Google Maps on Contact; `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`. Plus nosniff, Referrer-Policy, Permissions-Policy, COOP same-origin and X-Frame-Options DENY. HSTS and `upgrade-insecure-requests` only when `VITE_PUBLIC_SITE_URL` is https.
- Adding any third-party script, font, pixel or API origin needs a CSP change here (and a decision, D-012). nginx must pass these headers through, not replace them (DEPLOYMENT.md).

## D-049 — Optional two-step sign-in (TOTP) for staff (Phase 8)
- **Who:** any staff account can turn it on in « Mon compte ». D-028 planned it for the super-admin; it is offered to everyone because a vendeur's account also reaches orders and customer phones, and it stays optional. Recommended for the owner.
- **How:** RFC 6238 (SHA-1, 6 digits, 30 s), compatible with Google Authenticator, Microsoft Authenticator, 2FAS and others; written over `node:crypto` and tested against the RFC vectors, no dependency. Enrolment: password → QR code (drawn in the browser by `qrcode-generator`, admin bundle only) or a typed key → first code turns it on.
- **Storage:** the key is AES-256-GCM sealed with a key derived from `SESSION_SECRET`. Rotating that secret disables every authenticator (staff re-enrol; the owner uses `user:recover`).
- **Login:** right password and no code → `TOTP_REQUIRED`, and the form asks for the code. Codes from one step before or after are accepted (clock drift), but a code is never accepted twice (last used step, conditional update). A wrong code counts toward the 5-failure lockout.
- **Turning it off** needs the password and a current code. A lost phone: a manager who can manage that role uses « Retirer la 2FA » in Utilisateurs (`users:write`, audited `user.reset_2fa`), and `user:recover` resets it for the owner. No recovery codes, because a manager can always reset it in a one-shop team.


## D-050 — Visitor IP for SSR calls; deploy scripts (Phase 9)
- **Problem (found in Phase 7):** SSR loaders call the api from the web server's own address, so every shopper shared one browse limit (300/min) and one busy minute could block the whole shop.
- **Decision:** a server-only root middleware (`client/src/lib/visitor.server.ts`) reads `X-Real-IP`, which only the trusted proxy sets (nginx in production, Vercel on staging), and keeps it per request in an `AsyncLocalStorage`. SSR api calls send it as `X-Visitor-IP` together with `X-Internal-Key`, a secret shared by the two processes (`INTERNAL_API_KEY`, ≥ 32 characters). The api (`lib/client-ip.ts`) uses that IP only when the key matches (constant-time compare) and the value is a single valid IP. Otherwise it uses `req.ip`. The store limiters and the checkout's per-IP rule key on it. Without the key configured, nothing changes.
- **Why not exempt SSR from the limits:** a scraper hitting pages would then reach the api without limit. Keyed per visitor, the 300/min browse limit still applies to each person.
- **Defence:** nginx strips both headers from outside requests, and the web (3000) and api (4000) processes listen on 127.0.0.1 only (`HOST`). `TRUST_PROXY` (default 1) sets the proxy hop count for browser requests.
- **Also in Phase 9:** order tracking is now `POST /store/orders/track` (the phone no longer appears in URLs or access logs); nginx logs paths without query strings; failed sign-ins are logged; pnpm resolves only versions published for at least a day (`minimumReleaseAge`). Deploy: `deploy/` scripts with atomic symlink releases, automatic rollback on a failed health check, and `age`-encrypted nightly backups (DEPLOYMENT.md). Node comes from NodeSource apt rather than nvm, because systemd needs a fixed path and unattended-upgrades then patches it.

## D-051 — Storefront palette « Atelier Rosé »: light ground replaces the dark one (2026-12-02)
- **Supersedes** the dark storefront ground and the champagne accent of D-002 (the « Vitrine » home composition stays). Requested by the owner: a light, soft palette that suits a perfume boutique and does not reuse the logo colours (noir, ivoire, smoke grey, champagne).
- **Palette** (DESIGN.md §2): page ground `creme #F8F2EE`, raised surfaces and the product stage `nacre #FFFBF8`, hover fills and section bands `poudre #EFE3DD`, hairlines `ligne #E2D3CC`, borders that must be seen `ligne-forte #8F7A82` (≥ 3:1, WCAG 1.4.11), ink `prune #2E2026`, secondary text `brume #6E5C62`, one accent `#8C3A50` (deep rose) with a deeper hover `#742B40`, `sauge #56695A` for rare trust hints, `danger #B3261E`. Every text pair passes AA; the live audit of 22 page variants found none below.
- **Naming:** the owner's brief called the ink `--encre`; in code it is `--color-prune`, because `encre` is already the admin's ink (D-027) and changing it would restyle the admin.
- **Admin unchanged (D-027):** the former dark tokens stay for the admin sidebar and the login backdrop only (`noir`, `charbon`, `graphite`, `ivoire`, `fumee`), plus `champagne` and `ligne-noir` for the sidebar's badge and borders. The admin looks exactly as before.
- **Logo** stays monochrome: the storefront uses the existing light-ground variant (`logo-horizontal-light.svg`, noir ink). Favicons and the OG image are unchanged.
- **Why the accent hovers darker, not lighter:** on a light ground a lighter fill reads as disabled; deepening it reads as pressed in.
- **Consequences:** product photos are shot or cut out on a transparent background (IMAGE_PLAN.md) and sit on the daylight stage; the stage adds a faint floor tone, so cut-outs without their own shadow still stand on something.

## D-052 — Admin and POS « Atelier Rosé »: light sidebar, rose accent (2026-12-03)
- **Updates D-027.** Requested by the owner: the admin and POS should match the storefront palette (D-051), with no black parts (noir sidebar, near-black ink) and no champagne or gold left, and must not look like the logo colours.
- **Decision:** the admin shares the storefront's base tokens where values match (`papier` = `creme`, `encre` = `prune`, `encre-2` = `brume`, `alerte` = `danger`, panels on `nacre`, control borders on `ligne-forte`). The sidebar is light (`poudre`) with the light-ground logo; the active item is a nacre fill, rose text and bold weight (still no coloured side bar). The deep-rose `accent` replaces `or-fonce` for primary buttons, links, the focus ring and selection. New status tints (`succes-fond`, `avis`/`avis-fond`, `info`/`info-fond`) and `accent-fond` for selection; chart series are accent and `cuivre`. Full table in DESIGN.md §9.
- **Why light, not a deep-plum sidebar:** the admin is used all day; a light column keeps the eye on the work, matches the storefront and avoids a dark block that reads as the old noir. A plum sidebar was considered and not built.
- **Departures from the brief's starting values:** control borders use `ligne-forte #8F7A82` (3.9:1) instead of `#CDBCB4` (1.8:1, too faint for WCAG 1.4.11; `trait` stays a decorative hairline); the accent hover deepens to `#742B40` as on the storefront (D-051) instead of lightening to `#A54862`; panels use `nacre #FFFBF8` rather than pure white.
- **Status colours:** a confirmed order is blue (`info`), not ink; a cancelled order is neutral, red is kept for returns and errors, so the brand rose never stands for "error".
- **Unchanged:** print views (A4 order, delivery note, thermal ticket) stay black on white; the 2FA QR code stays black on white.


## D-053 — Admin sidebar: icons and a collapsible icon rail (2026-12-03)
- **Extends D-052** (palette and active style unchanged). Requested by the owner: an icon on every nav item and a sidebar that folds to an icon-only rail, laid out like their reference screenshot but in Atelier Rosé colours (no navy, no gold side bar, no crown badge).
- **Decision:** one authored admin icon set (`components/admin/icons.tsx`, 24 px grid, 1.5 stroke, `currentColor`), separate from the storefront set so neither bundle imports the other. From `lg` up a bordered toggle beside the logo folds the column from 236 to 72 px (200 ms grid transition, none under reduced motion); Ctrl/⌘ + B does the same except while typing. The choice is stored per device in `localStorage` (`admin.sidebar.collapsed`). Below `lg` nothing changes: the « Menu » disclosure, now with icons.
- **Rail details:** labels stay in the accessibility tree (`sr-only`); the logo becomes the crown-and-flacon mark (`logo-icon.svg`); the « à confirmer » count moves to the icon's top-end corner; the footer shows an initials avatar (link to « Mon compte »), then logout as an icon button.
- **Tooltips:** one shared fixed-position label, shown on mouse hover and keyboard focus (`:focus-visible`), hidden on leave, blur, nav scroll and Échap, placed on the inline-end side. Fixed positioning, because the nav scrolls and would clip an absolutely positioned tooltip. It repeats the accessible name, so it is `aria-hidden`.
- **Revised the same day at the owner's request:** no group headings in either state (one `trait` hairline between groups); the new-order sound moved from the sidebar footer to a « Son des nouvelles commandes » switch in « Mon compte » (`role="switch"`, same `useOrderAlerts` state via the outlet context); one scroll area: the column is `sticky` at `h-svh`, the aside clips, only the nav scrolls (`min-h-0`, `overscroll-contain`, thin token scrollbar, gutter reserved on both edges). The scrollbar thumb is `trait-fort`, not `trait`: `trait` on `poudre` is about 1.1:1 and the thumb would be invisible.

## D-054 — Admin language: French or Arabic, switched per device (2026-12-03)
- **Updates D-019** (the admin was French-only). Requested by the owner: a « Français / العربية » switch in the admin, so staff who read Arabic first can work in it.
- **Decision:** a language button in the sidebar footer, above « Se déconnecter » (translate icon; it reads « العربية » in French and « Français » in Arabic, and works in the icon rail). The choice is stored per device in `localStorage` (`admin.lang`). Arabic turns the whole admin RTL (`dir`/`lang` on the shell and `<html>`, restored when leaving the admin).
- **Strings:** a separate i18next instance with an `admin` namespace (`components/admin/i18n/`), *not* registered as react-i18next's global, so the storefront's per-locale instances (D-046) are untouched. Each language is its own lazy chunk (~14 KB gzip with every page) loaded by the admin layout's `clientLoader`; no fallback language, so only one is downloaded. A test keeps the two files on the same keys, placeholders and tags. No i18next plurals: neutral wording (« commande(s) », « عدد المنتجات: 3 »).
- **Content:** lists and labels show the admin language's field (`nameAr`, `labelAr`…), falling back to French when the Arabic one is empty. In French no Arabic content appears in lists (the Arabic column of categories is gone); edit forms keep both inputs. The api now returns `nameAr` where a list needs it (products, categories, dashboard wilayas); a deleted seller comes back as `null` and the client labels it.
- **Formats:** money, sizes and percentages in an isolated LTR run (`<Num>`), « دج », « مل », « غ » in Arabic, Latin digits in both (as written in Algeria); dates through `Intl` `ar-DZ` / `fr-DZ`, Africa/Algiers.
- **Not translated, by choice:** printed tickets, invoices and delivery notes (their two Arabic receipt lines stay the only Arabic in French mode); api error messages stay French; the hydrate fallback carries the only two inline strings, because it shows before any dictionary loads.
- **Rollout:** Phase 2a covered the shell, dashboard and catalogue pages; Phase 2b (done) the rest: orders, the confirmation queue, order detail, POS, stock and stock import, delivery fees, blacklist, CMS pages and editor, shop settings, users, activity, account, two-factor and the login page. `labels.ts` now holds only the status tones and the French wording of printed documents.
- **Stored text stays as stored:** order lines show the product name and size snapshotted at order time; the POS cart shows the variant label as entered. Customer notes, addresses and call notes are shown as typed.
- **POS receipt** (on screen and printed) is pinned to French (`dir="ltr" lang="fr"`), like the other printed documents.
- **Login** has its own small language button under the form (same `admin.lang` key), so the page before sign-in can be read in Arabic too.
- **Activity log:** action names, field names, status and role values are translated; the wording « من ← إلى » keeps the arrow pointing in the reading direction.

## D-055 — « À confirmer » leaves the sidebar; « Commandes » carries the count (2026-12-03)
*Replaced by D-057: the call queue page is gone; the sidebar badge stays.*
- **Updates D-016 and D-053.** Requested by the owner: one orders entry in the sidebar instead of two.
- **Checked first:** `/admin/commandes/a-confirmer` is not just the orders list filtered on « Nouvelle ». It is the call workflow of D-009: one card per order with the call button, WhatsApp, the number's history, the call outcomes (`call-form.tsx`) that move the status, and « À rappeler » ordering. So the page stays; only its sidebar item goes (owner's choice).
- **Decision:** the sidebar has « Commandes » only. It carries the count of orders to confirm, as a badge in the expanded sidebar and on the icon's corner in the rail. « Commandes » stays highlighted on every orders page (list, call queue, order detail). The count in the tab title, the new-order chime (mute switch in « Mon compte ») and the banner keep working as before, because they come from the admin layout (`useOrderAlerts`), not from the item.
- **The call queue opens from:** the primary button on the orders page (with the count), and the new-order banner's « Ouvrir la file d’appels ». The dashboard's « Commandes à confirmer » card opens the orders list filtered on « Nouvelle » (Phase 3 brief).
- The `confirm` icon (handset with a tick) was only used by that item and is removed from the admin icon set.

## D-056 — Note images: admin-only, uploaded by hand (2026-12-03)
- **Requested by the owner** for the notes table (image | Note | Produits | actions).
- **Decision:** `Note` gains `imagePublicId` and `imageUrl` (migration `20261203151930_note_image`, nullable, nothing to backfill). `POST /admin/catalog/notes/:id/image` uploads one picture with the same pipeline as brand logos (`catalog:write`, multer 5 MB, image types, magic-byte check, signed Cloudinary upload to `amir/notes`, audit `note.image`). The previous picture is deleted from storage on replace, and `DELETE /admin/catalog/notes/:id/image` (`note.image_delete`) and deleting the note remove it too.
- **Admin-only (replaced by D-072, 2026-12-08: product pages now show the pictures):** the shop's queries pick note fields explicitly (`slug`, `nameFr`, `nameAr`), so the picture never reaches the storefront. A test checks the public product response. Showing notes with pictures on product pages would be a separate decision (design, weight, licence of each picture).
- ~~**No scraping (D-014):** pictures come only from a manual upload by staff; nothing is fetched from another site.~~ Replaced by D-068 at the owner's request: the seed fills note images from Wikimedia Commons; staff uploads still win.
- **Attributes api:** the admin list now returns `productCount`, the number of distinct products using any value of the attribute (one SQL `COUNT(DISTINCT)`), used by the attributes table and by the delete guard.

## D-057 — The call queue page is removed; the order page carries the call workflow (2026-12-04)
- **Replaces D-055** (its sidebar part stays: one « Commandes » entry with the count badge). Requested by the owner: one place to confirm an order, not a list beside a queue.
- **Removed:** the page `/admin/commandes/a-confirmer` (`order-queue.tsx`), its route, the « File d’appels » button on the orders page, `GET /admin/orders/queue` with `orders.queue()`, their tests and role-matrix case, and the `queue` translations.
- **Moved to the order page** (`order.tsx`), because it only existed on the queue: the large « Appeler 0661 … » button (48 px, `tel:`), the WhatsApp button with the order number in the message, the « À rappeler » badge (red when the time has come, amber before) in the header and above the call outcomes, and the number's history line (first order, or other orders · delivered · returned in red · cancelled). The api's order detail now returns `phoneHistory` and `nextCallAt` (the latest « À rappeler » slot while the order is « Nouvelle »).
- **Already on the order page:** the call outcomes that move the status (`call-form.tsx`: confirmed, no answer, call back with the slot picker, cancelled with a reason, wrong number), the plain `tel:` and WhatsApp links in the customer block, the call history in the timeline, the list of other orders with the same number, the customer note.
- **On the orders list:** rows of « Nouvelle » orders show the same « À rappeler » badge (`nextCallAt` on each row), so the list filtered on « Nouvelle » is the new queue. The order of D-009 (callbacks due first) is no longer a separate view: the list stays sorted by date.
- **Links that opened the queue** now open `/admin/commandes?status=NOUVELLE`: the new-order banner (« Voir les commandes à confirmer ») and the dashboard card. The badge, the count in the tab title and the chime are unchanged.

## D-058 — Manual discount at the till (2026-12-04)
- **Amends D-043** (« no discount at the till »). **D-008 stays deferred:** no promotions, codes or automatic rules, and web orders keep `discountDa = 0`.
- **What it is:** one discount per counter sale, typed by the seller: an amount in DA or a percentage of the subtotal (« Remise », with a DA / % switch). The till shows subtotal → remise → total live and checks the field inline (whole number, not negative, 100 % at most, not more than the subtotal). Cash received and change use the discounted total.
- **Server:** the sale body takes `discount: { type: "AMOUNT" | "PERCENT", value: int }` (Zod: 0 to 10 000 000 DA or 0 to 100 %). The server recomputes the subtotal from the catalogue, then the discount: a percentage is rounded down to the dinar; an amount above the subtotal is refused (400), never silently capped. It stores `Order.discountDa`, and `totalDa = subtotal − discount`. No total sent by the till is read. The audit entry `pos.sale` carries `subtotalDa`, `totalDa` and `discount { type, value, amountDa }`.
- **Permission:** a new `pos:discount`. Default: every role that can sell has it (super admin, admin, vendeur), with no cap, and every discount is in the activity log. Proposal for the owner: if vendeurs should not discount, or only up to a limit (say 10 %), remove `pos:discount` from VENDEUR in `roles.ts` (the field then disappears from their till and the server answers 403), or ask for a cap per role, which would be a small follow-up.
- **Shown on:** the ticket (Sous-total, Remise, Total), the till's done screen, « Ventes du jour », the order page, the invoice print, and the orders CSV (new « Remise (DA) » column).
- **Dashboard:** takings, the series, by source, by seller, the web funnel and the comparison with the previous period use the net amount (subtotal − discount). Best sellers stay counted at catalogue price (units and gross sales per product).


## D-059 — Photos in create forms: upload first, attach on the first save (2026-12-06)
- **Need:** a product, category, brand or note can get its photos in the create form, before it exists, instead of only after the first save.
- **Chosen: pending uploads, then ids in the create request** (option a of the brief). `POST /admin/catalog/uploads?kind=product|category|brand|note` (`catalog:write`, audited `catalog.image.stage`) takes files through the same multer → magic-byte check → Cloudinary path as every other upload and stores each in a new `pending_images` table (kind, uploader, url, publicId, size). The create routes take `images: [{ id, altFr, altAr }]` (product, up to 12, display order = array order) or `imageId` (category, brand, note). In the create transaction, `consumePending()` deletes the rows it attaches: each id must exist, be of that kind and have been uploaded by the same account. An id that is unknown, foreign, of another kind, sent twice or already attached is refused with 400 and nothing is created; the delete is the claim, so two concurrent creates cannot both attach one id.
- **Why not multipart create (option b):** the product create body is deep JSON (variants, notes, attributes), which would have to travel as a string field and be parsed before Zod; every validation error would come after the Cloudinary upload, and a retry would upload again. With pending ids, uploads happen as files are picked (preview at once, same uploader as the edit form), the create stays plain JSON, and retries reuse the same images.
- **Orphans:** the form discards its pending image when it is replaced, removed or the sheet is closed (`DELETE /admin/catalog/uploads/:id`, own uploads only, audited `catalog.image.discard`); anything left is swept with its file by the hourly job after 24 h. One account holds at most 30 pending images.
- **Edit forms unchanged:** once the entity exists, its own image routes save each change at once, as before.

## D-060 — Login names are changed by the super-admin only (2026-12-06)
**Context:** the owner wants control of who signs in under which name. Admins could rename other admins and vendeurs, and nobody could rename themself.
**Decision:** only a `SUPER_ADMIN` changes a `username`. That covers their own from « Mon compte » (`PATCH /auth/profile`; this session stays, the others end) and any other account from Utilisateurs (`PATCH /admin/users/:id`; the renamed user's sessions end, as before). Everyone else gets 403 `USERNAME_SUPER_ADMIN`; an unchanged username in the body is not a rename. The interface locks the field for non-super-admins, but the server is the guard.
**Consequence:** an admin who manages a vendeur's account asks the super-admin for a rename. Role and activation rules are unchanged.

## D-061 — « Inspiré de » only for categories that allow it (2026-12-06)
**Context:** the « Inspiré de » field (`Product.inspiredByName` + `inspiredByProductId`, D-003, D-005) showed on every product form and the server took it whatever the category, so a Dior or Niche product could end up with a dupe label and the storefront notice. It only makes sense for « Inspirés » and « Orientaux ».
**Decision:** a per-category flag, `Category.allowsInspiredBy` (default `false`), not a list of slugs in the code. Migration `category_allows_inspired_by` adds it and sets it for `inspires` and `orientaux` (the seed never overwrites existing categories, so the SQL does it; `categories.json` carries it for new databases). The owner toggles it in Catégories (« Accepte « Inspiré de » »).
- **Server:** product create and update refuse a non-empty « Inspiré de » (text or linked product) on a category without the flag: 400 « « Inspiré de » n’est disponible que pour les catégories qui l’autorisent (Inspirés, Orientaux). ». The check uses the values the product will have after the save: the final category, and the stored text when the body leaves it out. The CSV import reports the same message as a row error. A `PATCH` on a category that omits the flag keeps it.
- **Storefront:** the store API returns no `inspiredBy` / `inspiredByName` (product page, cards, home « Inspiré de » block) for a product whose category lacks the flag, and that text is left out of search, so leftover data never shows the block or the D-005 notice.
- **Admin form:** the field shows only when the selected category allows it. If the category does not but the product holds a value (legacy data, or the category was just changed), the field stays visible with the error and an « Effacer » button, so nothing is dropped without the admin seeing it.
**Consequence:** turning the flag off on a category does not change its products' data; they lose the storefront block at once and must be cleared before their next save.

## D-062 — The import model is a styled xlsx with drop-down lists; the import creates no brand (2026-12-06)
**Context:** the « Importer des produits » model was a CSV built in the browser. A CSV holds no drop-down list, so brands, categories and enum values were typed by hand, and a typo in a brand silently created a new brand (D-041).
**Decision:**
- **Model:** `GET /admin/stock/import/template` (`catalog:write`, like the import) builds `modele-import-produits.xlsx` on the server from live data, so its lists match the site at download time. Sheets: « Mode d’emploi » (opens first: AMIR PARFUME title, generation date, seven numbered steps, no gridlines), « Produits » (the 17 `TEMPLATE_HEADER` columns, two example rows, input area to row 1001), « Listes » (`veryHidden`: brands, category slugs, genre, the French concentration labels, unité, statut; named ranges `liste_<colonne>`). List validation (`errorStyle="stop"`, French message) on marque, categorie, genre, concentration, unite, statut; whole-number validation on prix (≥ 1), prix_barre, stock, seuil (≥ 0); decimal > 0 on contenance; input messages on selection; a note on every header (what goes there, one example), « * » on required headers.
- **Look (admin palette, DESIGN.md §9):** Calibri throughout (Bodoni and Manrope are not embedded in an xlsx); header bold nacre on accent, 28 pt high, indented, frozen with the first two columns, autofilter; drop-down input cells on `accent-fond`, free text on `nacre`; example rows italic `encre-2` on `poudre`; `trait` hairlines on rows 2–1001; prices and stock as `#,##0`, codes-barres as text; nom_ar and description_ar right-to-left; landscape, one page wide, header repeated on print; creator « Amir Parfume ».
- **Library:** **fflate** (zip only, no dependency) with the SpreadsheetML written by hand in `server/src/lib/xlsx.ts` and `modules/inventory/import-template.ts`. exceljs was tried first and refused: `pnpm audit --prod` reported two moderate advisories through it (uuid < 11.1.1, glob ≤ 14.0.5 via archiver/unzipper) with no fixed exceljs release; overriding those majors could break archiver.
- **Upload:** `.xlsx` or `.csv`, 1 MB. An `.xlsx` must declare an xlsx/zip/octet-stream type and start with the zip magic bytes; a CSV must be text (no NUL). The reader takes the « Produits » sheet (else the first visible one), cell values only (a formula gives its last computed value), keeps Excel's row numbers for error lines, ignores styled empty rows, and limits inflated part sizes (24 MB a part, 48 MB in all) against zip bombs. It scans the few XML elements it needs and decodes only the predefined entities: no DTD or entity expansion. Headers lose their « * » before matching. Untouched example rows are skipped and counted (`examples`).
- **Nothing is created that does not exist (amends D-041):** brand, category, gender, concentration, unit and status must each match a known value, or the line is an error and nothing is imported. The brand creation, the `newBrands` report field and the « Nouvelle marque » badge are gone. The only defaults left: empty unit = ml (or g when the size says « 50 g »), empty status = brouillon, empty concentration = none (bakhoor, D-004). Lookups are `Map`s: before, a value such as « constructor » read `Object.prototype` and passed the first check. The ambiguous gender alias « m » (mixte, but also read as masculin) was removed.
**Consequence:** a missing brand or category is created in Catalogue first, then the model is downloaded again. CSV files keep working.

## D-063 — POS: the customer pays the exact total (2026-12-06)
**Context:** in the shop the customer always pays the exact total in cash. Typing the cash received and working out change was a step nobody used.
**Decision:** POS: the customer always pays the exact total; amount received and change were removed, and the amountReceivedDa column was dropped (the cash amounts recorded on past sales are lost).
- The till sends only the lines, an optional customer and an optional discount. The server still recomputes subtotal, discount and total from the catalogue (rule 2); a cash amount or total sent by a client is ignored (Zod strips unknown keys).
- The sale is still `paymentMethod CASH`. The ticket shows « Payé en espèces / مدفوع نقدًا » under the total instead of « Espèces reçues » and « Rendu ». The done screen shows the total in large type where the change was; the order page no longer lists cash received or change for counter sales.
- Migration `20261206135828_drop_order_amount_received` (`ALTER TABLE "orders" DROP COLUMN "amountReceivedDa"`).
**Consequence:** to bring change back later, the column has to be added again; the old values cannot be recovered.

## D-064 — « Importer des produits » lives on the Produits page (2026-12-06)
**Context:** the import sat on the Stock page (`/admin/stock/import`), but it creates new catalogue items (products, their sizes and their opening stock, booked as a `RECEPTION` movement). It skips products that already exist (same brand + name) and never restocks them, and the server guards it with `catalog:write`, not `stock:write`.
**Decision:** the page moves to `/admin/produits/importer` (`pages/admin/product-import.tsx`), with a « Produits » back link. The Produits page shows « Importer des produits » (secondary) next to « Nouveau produit » for accounts with `catalog:write`, and its empty state offers « Créer un produit ou importer un fichier ». The Stock page no longer links to it; restocking stays there (« Ajuster » → Réception). `/admin/stock/import` answers with a 301 to the new address so bookmarks still work.
**Unchanged:** the API (`POST /admin/stock/import`, `GET /admin/stock/import/template`, both `catalog:write`) and the import rules (D-062).

## D-065 — Demo staff and demo orders in the seed (2026-12-06)
**Context:** the admin (dashboard, Commandes, Caisse, Stock, Activité, CSV export, print pages) could only be tried on an empty order book.
**Decision:** with `SEED_DEMO=true`, the seed (`prisma/lib/demo-seed.ts`) adds, after the demo products:
- **Staff:** `seeds/demo-users.json`, one ADMIN and four VENDEUR, usernames `demo.*` (D-032 rules), fictional phones, `example.com` emails, no password in the repo. They all get `SEED_DEMO_PASSWORD`, hashed with `hashPassword` (argon2id, as in users.service); the seed stops before writing anything if the variable is missing or fails the admin password policy (12+ characters, letters and digits). Upsert by username; no super-admin is created and no other account is read or changed.
- **Orders:** `seeds/demo-orders.json`, 40 orders (30 WEB, 10 BOUTIQUE) over the last 30 days, every status, 12 wilayas, HOME and DESK, carriers and tracking numbers on shipped ones, cancel reasons, two orders sharing a phone and an item (flagged duplicate). The JSON holds items (SKU + qty), customer, address, mode, status, call outcomes and day/time, never an amount; one counter sale carries the percentage the seller typed (D-058).
- **Through the app's code:** web orders go through `placeOrder` (prices, wilaya fee, reservation, duplicate check), calls through `logCall` (by a vendeur, which confirms or cancels as in the app), later steps through `changeStatus` (by the admin: sale on shipping, restock on return), counter sales through the POS `sell` (by their vendeur). Stock, `OrderStatusEvent`, `CallAttempt` and audit rows are the ones those functions write.
- **What the seed does itself:** each order moves to a reserved number `AP-<year>-99NNNN` (NNNN = the JSON key; real numbering would need 990 000 orders in a year to reach it), the stock notes and audit entry written with the counter's number follow, and the counter steps back. Then every row of the order is backdated to its step (staff steps between 09:00 and 22:00 Algiers time, squeezed when they would pass the present).
- **Idempotent:** an order whose reserved number exists is skipped, so a second run adds nothing. Demo variant stock is now set only when the variant is created (a re-seed no longer resets it under the orders), and a demo variant whose movements do not add up to its stock gets one RECEPTION « Stock initial (démo) » for the difference.
- **Never in production:** `SEED_DEMO=true` with `NODE_ENV=production` stops the seed (D-026).
**Consequences:** `amountReceivedDa` from the brief is not stored: D-063 dropped the column and counter sales are paid at the exact total. Staging, whose api runs with `NODE_ENV=production`, is seeded with a one-off `NODE_ENV=development` command (TEST_DEPLOYMENT.md). There is no « remove demo data » command: deleting the orders would leave their stock movements behind, so a clean slate means resetting the database.

## D-066 — Orders export: a formatted Excel workbook, CSV kept (2026-12-06)
**Context:** « Exporter (CSV) » gave one row per order with every item in one text cell, dates as text and a silent 5,000-row cap. The shop wants to sort, filter and total.
**Decision:** `GET /admin/orders/export.xlsx` (same filters as the list, `orders:write`, `Cache-Control: no-store`), file `commandes-YYYY-MM-DD.xlsx` (Algiers date), with three sheets:
- **Commandes:** one row per order: number, date, source, status, POS seller, customer, phone, wilaya, commune, address, delivery mode, item count, subtotal, discount, delivery fee, total, payment, carrier, tracking number, calls, confirmation / shipping / delivery-or-return dates (first or last matching `OrderStatusEvent`, else the date stamped on the order), possible duplicate (Oui/Non), note, cancel reason.
- **Articles:** one row per order line: number, date, status, product and size snapshots, SKU (empty when the variant was deleted), quantity, unit price, line total.
- **Résumé:** export date, exporter's full name, the filters in French, the order count, count and amount per status, total, delivered amount. Static figures computed from the exported rows.
- **Cells:** dates are real Excel date-times in Algiers wall-clock time (`dd/mm/yyyy hh:mm`); money is numeric with `#,##0 "DA"`; the phone is text (`@`), so its leading 0 stays; text is in shared strings (UTF-8, Arabic intact). Bold header row on the accent fill, frozen header, autofilter, column widths, and a « Total (lignes visibles) » row with `SUBTOTAL(109,…)` so totals follow Excel's filters (cached values hold the unfiltered sums; `fullCalcOnLoad`).
- **Formulas:** every text cell goes through `neutralizeFormula` (leading `'` before `= + - @`, tab, CR), shared with the CSV, and is a string cell, never a formula. The only formulas are the SUBTOTAL totals the server writes.
- **No new dependency:** `lib/xlsx-writer.ts` (style registry, shared strings, dates, number formats, freeze, autofilter, formulas) on top of `packXlsx`/fflate, the same approach as the import model (D-062; exceljs fails `pnpm audit --prod`).
- **CSV kept:** `/export.csv` uses the same column definitions (`orders.export.ts`, one list per sheet, read by both writers so they cannot drift): money numeric with « (DA) » in the header, dates as `dd/mm/yyyy hh:mm` text; `?lines=true` gives the Articles columns (`commandes-articles-YYYY-MM-DD.csv`).
- **Cap:** 5,000 most recent orders. Past that, « Résumé » says how many matched, both formats send `X-Export-Truncated: true` (and `X-Export-Count`), and the UI warns before the download, from the list total.
- **Audit:** one `order.export` per export: `{ format, perLine?, filters, count, truncated }`. The search text is replaced by `search: true` (it can be a name or a phone number).
- **UI:** « Exporter » menu button (Excel par défaut, CSV, CSV par article) showing how many orders will be exported.
**Consequences:** « Montant reçu » and « Monnaie rendue » from the brief are not in the export: D-063 dropped `amountReceivedDa` and counter sales are paid at the exact total. The import model (`import-template.ts`) still has its own writer; it could move to `xlsx-writer.ts` later.


## D-067 — Staff accounts are edited from « Modifier » (2026-12-06)
**Context:** the Utilisateurs rows carried a role list, « Nouveau mot de passe », « Retirer la 2FA » and « Désactiver ».
**Decision:** the row shows plain text (contacts are no longer links), « Modifier », and « Désactiver » / « Activer » depending on the account state (restored at the owner's request the same day). The « Modifier » sheet holds the details, role, new password, active switch and 2FA removal. Everything is saved by « Enregistrer », except 2FA removal, which keeps its own confirmation and endpoint.
- The manager types the new password (same policy as at creation); `PATCH /admin/users/:id` accepts `password`. It signs the person out, unlocks the account and is audited as `user.reset_password`, never with its value. `POST /admin/users/:id/reset-password` (generated password) is removed.
- `password` on your own account is refused (`SELF_CHANGE`): « Mon compte » asks for the current one.

## D-068 — Catalogue pictures fetched from Wikimedia Commons (2026-12-07)
- **Replaces the « no scraping » rule** of D-014 and D-056, at the owner's request (brands, notes and products had no pictures).
- **Source: Wikimedia Commons only**, because each file there carries a machine-readable licence. Kept: public domain, CC0, CC BY, CC BY-SA. Refused by the script: NC, ND, GFDL-only and anything else. Other shops' photos and the brands' own product shots are still not used: their reuse is not allowed (D-014 stands for those).
- **How:** `server/prisma/seeds/image-sources.json` names one Commons file per record, chosen by hand from search results and checked by eye. `pnpm --filter server images:fetch` downloads them to `client/public/catalog/{brands,notes,products}/<slug>.<ext>` (bitmaps 800 px wide, SVG as is) and writes author, licence and source to `seeds/image-credits.json` and `client/public/catalog/CREDITS.md`. CC BY and CC BY-SA require that credit. Run again, it only fetches new or changed entries (`--force` for all). Behind a proxy: `NODE_USE_ENV_PROXY=1`.
- **SVG safety:** logos are served from the shop's own domain, so an SVG with a script, event handler, `foreignObject`, entity or outside link is refused.
- **Seed:** `brands.json` gains `logo` and `notes.json` gains `image` (paths under `client/public`). The seed sets them only where the record has no picture, so a picture uploaded by staff is never replaced. With `CLOUDINARY_URL` set they are uploaded to Cloudinary (`amir/seed/brands|notes/…`, now `amir_parfume/seed/…`, D-070), as D-014 asks, and a local `/catalog/…` picture left by an earlier seed without Cloudinary is moved there too. Otherwise the local path is stored.
- **What was found (2026-12-07):** all 36 notes (photos of the raw material); logos for Dior, Saint Laurent, Jean Paul Gaultier and Creed (public domain, under the threshold of originality; still trademarks, used here only to name the brand sold). **No logo** on Commons for Lattafa, Ard Al Zaafaran, Afnan, Armaf, Rasasi, Al Haramain, Maison Alhambra, French Avenue or 4711. **No product photo** with a free licence for any of the 22 demo products: they keep the placeholders in `client/public/perfumes/`.
- **Still admin-only (replaced by D-072: both are now shown):** note images are not sent to the storefront (D-056), and the storefront brands page does not draw logos yet. Showing either is a separate design decision.

## D-069 — Product photos and logos from the brands' own websites (2026-12-07)
- **Extends D-068**, at the owner's request (« Official brand sites » chosen over « any website »). D-014 already counts a brand's own assets as reusable; other shops' photos stay forbidden.
- **How:** `image-sources.json` gains `officialSites` (brand slug → its own domains) and `official.brands` / `official.products` (image URL + the brand page showing it). `images:fetch` refuses any URL or page outside that brand's domains, so a file from a reseller cannot slip in. Credits say « Official brand image », with the brand's domain as author and the product page as source. Product files are `catalog/products/<slug>-<n>.<ext>`; `demo-products.json` lists them in `images`.
- **Robots:** the script identifies itself as a bot and reads only pages and public feeds that answer it. Sites that turn robots away (Lattafa, Dior) are left alone, not worked around.
- **What was found (2026-12-07):** Afnan « 9 PM » and « Supremacy Collector's Edition », Armaf « Club de Nuit Intense Man » (2 photos each); logos for Afnan, Armaf, Rasasi. Not found: Rasasi « Hawas » is not on rasasi.com (only on its separate shops); Al Haramain, Ard Al Zaafaran, Creed, YSL, 4711 and Jean Paul Gaultier moved to other domains or did not answer; Maison Alhambra belongs to Lattafa, and French Avenue's page on fragranceworld.ae has no usable logo. These keep the placeholders and letter tiles.
- **Alt text:** placeholders keep « (visuel provisoire) »; brand photos say « <name>, flacon ».
- **Look:** brand photos come on their own grey or white ground, not cut out for the light stage (D-051).

## D-070 — One Cloudinary root folder: `amir_parfume` (2026-12-07)
- **Owner request:** every picture of the site lives under a folder named `amir_parfume` in Cloudinary.
- **Decision:** the account and the root folder come from the environment: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (all three or none; a half-filled set stops startup) and `CLOUDINARY_FOLDER` (default `amir_parfume`; letters, digits, `_`, `-`, nested with `/`). The older single `CLOUDINARY_URL` still works. `server/src/lib/cloudinary-config.ts` reads them (no SDK import, so a bad value is reported by the env check). Admin uploads go to `<folder>/<kind>/…` (products, brands, categories, notes), the seed to `<folder>/seed/<kind>/<file>`. The root was a fixed `amir` before.
- **Existing pictures:** stored URLs keep working wherever they are. With Cloudinary configured, the seed moves its own earlier pictures (local `/catalog/` or `/perfumes/` paths, and a `…/seed/` folder under another root, such as the old `amir/seed/` or a folder renamed since) to `<folder>/seed/`; categories now follow the same rule as brands and notes. Pictures uploaded by staff under `amir/…` are never touched: re-upload them in the admin to move them, or move them in the Cloudinary console. Demo product photos are rebuilt on every demo seed, so they move by themselves. The old `amir/seed/` files stay in Cloudinary until deleted there.
- **Dynamic folders (2026-12-07):** on Cloudinary accounts with dynamic folders, the slashes in a public id do not place a file in a Media Library folder; the first real seed put every file in Home. Uploads now also send `asset_folder` (`<folder>/<kind>` for the admin, `<folder>/seed/<kind>` for the seed). The seed revisits every picture it placed (`…/seed/<kind>/…` public ids, local paths) and, when a file already exists in another Media Library folder, moves it with `api.update(asset_folder)`. Staff uploads are never touched.

## D-071 — Product pictures from Fragrantica, owner override (2026-12-08)
- **Overrides D-014, D-068 and D-069 for product photos**, at the owner's explicit request after being told the risks: Fragrantica's terms forbid scraping, and its bottle pictures are brand or member photos with no reuse licence. The owner accepts that risk.
- **How:** Fragrantica's pages sit behind an anti-bot wall (HTTP 403) and were not worked around. The Fragrantica id of each perfume was found by web search, and the bottle picture was downloaded once from its image host (`fimgs.net/mdimg/perfume/o.<id>.jpg`), 1 s apart. Files are in `client/public/catalog/products/<slug>/<slug>-<n>.<ext>`, 800 px wide at most.
- **Mapping (slug → Fragrantica id):** lattafa-khamrah and lattafa-coffret-khamrah 75805, lattafa-ana-abiyedh-rouge 63062, lattafa-asad 72821, lattafa-yara 76880, ard-al-zaafaran-dirham-oud 94050, ard-al-zaafaran-mousuf 88518, afnan-9-pm 65414, armaf-club-de-nuit-intense-man 34696, rasasi-hawas-for-him 46890, al-haramain-amber-oud-gold-edition 51816, maison-alhambra-delilah 90273, lattafa-fakhar-femme 70466 (« Fakhar Rose », the women's Fakhar), dior-sauvage 31861 (EDT) + 48100 (EDP), yves-saint-laurent-libre 56077, jean-paul-gaultier-le-male-le-parfum 61856, creed-aventus 9828, afnan-supremacy-collectors-edition 98689, 4711-echt-kolnisch-wasser 3256, lattafa-yara-brume 122810 (« Yara Body Mist »).
- **Not found:** ard-al-zaafaran-bakhoor-dirham and al-haramain-amber-oud-huile have no Fragrantica entry; they keep their placeholders.
- **Wired (2026-12-08):** `demo-products.json` points each product at its folder; this replaces the D-069 brand photos of Afnan 9 PM, Supremacy and Club de Nuit Intense Man (their files stay at the folder root, credited, unused). `image-credits.json` and `CREDITS.md` list each file with the licence « Fragrantica (owner override, D-071) »; the credits test accepts it only for `catalog/products/<slug>/…` files whose source is a fragrantica.com perfume page and whose file is on fimgs.net.
- **Cloudinary name:** a file in a product's own folder is uploaded as `<folder>/seed/products/<slug>/<file>`, so `afnan-9-pm/afnan-9-pm-1` never reuses the id of the older `afnan-9-pm-1` (the seed uploads with `overwrite: false`, so a shared id would have kept the old picture). Other seed files keep their id.
- **Gaps filled (2026-12-08):** brand logos for Lattafa (from lattafa-usa.com, Lattafa's US store; lattafa.com itself is behind a Cloudflare challenge, not worked around), Al Haramain (ahp.alharamainperfumes.com), 4711 (4711.com) and French Avenue (sa.frenchavenue.com) are fetched by `images:fetch` as official brand images (`officialSites` gains those domains). Amber Oud huile gets Parfumo's picture of Al Haramain's 12 ml oil, credited « Parfumo (owner override, D-071) »; its label reads « Amber »: Al Haramain sells no oil named « Amber Oud ».
- **Still missing:** logos for Ard Al Zaafaran and Maison Alhambra, and a picture for Bakhoor Dirham. Neither house has a reachable website, Parfumo and Fragrantica give no logo to automated readers, and the resellers that carry them sit behind bot checks.
- **Clean-up (2026-12-08):** unused pictures removed at the owner's request: the placeholders `client/public/perfumes/b1–b5.png` (rebuild with `docs/design/placeholders/build.py` if ever needed) and the 6 D-069 brand-site photos at the root of `catalog/products/` (with their `official.products` sources and credits, so `images:fetch` does not fetch them again). Bakhoor Dirham now has no picture until the owner adds one; the storefront shows the empty stage in its place. Bare file names in `demo-products.json` still resolve to `perfumes/` if a placeholder is ever brought back.

## D-072 — Named image presets and one `<Picture>` for the storefront (2026-12-08)
- **Presets** in `client/src/lib/image.ts`: `product-card`, `product-stage`, `product-thumb`, `cart-line`, `brand-logo`, `category-lead`, `category-tile`, `category-hero`, `note-chip`. Each fixes the ratio, the Cloudinary crop, the srcset widths (from the sizes really rendered, up to 2x–3x phones) and the default `sizes`. Always `f_auto,q_auto`.
- **Bottles are never cropped:** `c_fit` inside the tile minus a margin, then `c_lpad,b_auto`. `e_trim` was tried to even out bottle sizes and refused: `b_auto` then samples the bottle and draws dark bars (Armaf). Logos `c_pad,b_transparent`; categories and notes `c_fill,g_auto`.
- **White photo grounds** are dissolved into the light stage with `mix-blend-multiply`. No transform, opacity or z-index may sit between the picture and the stage (the hero puts the blend on its moving wrapper for that reason).
- **No enlarged files:** product photos store their size, so the srcset stops at the first width that shows the whole original.
- **`<Picture>`** (`components/ui/picture.tsx`) replaces `StageImage`: box sized before the file arrives, lazy unless `priority`, blurred preview removed once loaded (it used to stay visible round the bottle), fallback when the file is missing or fails, including failures before hydration. Local `/catalog/…` files get the same box with `object-fit`.
- **Note pictures are public** (replaces the admin-only rule of D-056): the product response gives each note `imageUrl`, never `imagePublicId`. They are round and grow from head to base (56 / 64 / 72 px), because the base lasts longest on the skin.
- The admin keeps `imageUrl()`.

## D-073 — Plural forms and French spacing on the storefront (2026-12-08)
- **Plurals** use i18next suffixes: `_one` / `_other` in French, all six forms in Arabic. `meta` functions run outside i18next and use `pluralKey()`. The dictionary test compares keys without their suffix and requires every form of each language. One key, `listing.count`, replaces three copies of « parfum(s) ».
- **French spacing:** `frenchSpaces()` adds no-break spaces to category, brand and product descriptions and CMS pages when they are displayed. The stored text is not changed, so staff can type normally.
- **Arabic fonts** (Tajawal regular, Amiri bold, about 90 KB) are preloaded on Arabic pages only.

## D-074 — Full-bleed hero, shorter header, draggable brand strip (2026-12-08)
- **Hero:** the owner's pictures in `client/public/hero/` replace the hero product, the pointer light and the add-to-cart card. The preload is in the route's `meta`, not `links`: only `meta` knows the language, and each language has its own crop.
- **No LazyMotion `m`** (the brief asked for it): about 20 KB gzip more (D-047) would put the home page near 185 KB, over the 170 KB budget, and `m` would keep the server-rendered title hidden until the JS arrives. The hero entrance is CSS; the families reveal uses `motion/mini`. Same movement, no motion under `prefers-reduced-motion`. The picture fades from 40 %, not 0, so it counts for LCP from its first paint.
- **`GET /store/home`:** `hero` and `inspired` removed. `families` gain `count` and `notes` (the three notes frequent in that family and rarer elsewhere, from the catalogue); families without perfumes are left out.
- **White boxes round logos:** the page-enter animation left a `transform` on `<main>` after each in-app navigation, which isolates `mix-blend-multiply`. It is now cleared, and `<main>` has its own cream ground. Cloudinary also removes white (only white, so a white logo on a dark plate keeps its plate) and trims the margins.
- **Brand strip:** one speed drives drift, throw and stop (`brand-marquee.tsx`). After a drag it moves on even with the mouse over it.
- **Admin « Mis en avant sur l’accueil »** no longer picks a home product; it still ranks « Les plus demandés ».

## D-075 — « Aide » pages: structure from the template, text from the CMS (2026-12-08)
- **No schema change, same allow-list.** The loader cuts the sanitized HTML at each `<h2>` (`lib/cms-sections.ts`); anchor ids are made there, on the server. A first paragraph before any `<h2>` is the intro; Livraison and FAQ have one in the dictionary.
- **FAQ:** each `<h2>` is a question. No topic groups for five questions.
- **Livraison:** the order steps (dictionary) and the fees (delivery settings) follow the first CMS section.
- **« Aide » in the breadcrumb is text:** it has no page. `BreadcrumbList` leaves it out, since a middle item needs a URL.
- **No « Besoin d’aide ? » on Contact:** that page already shows the same phone, WhatsApp and hours.
- **Sections list** sits under the current page's name rather than in a third column; shown from three sections up.
- Seeds never overwrite pages (D-026): a database seeded before this date keeps its old texts, which still display correctly.

## D-076 — Storefront slop audit: what the shop says is what the customer gets (2026-12-08)
- **Card price = the size written on the card** (the full bottle). « dès 1 200 DA » next to « 100 ml » was the 10 ml price. Price sorting, the price filter and its bounds follow the same price. The promo filter still matches any discounted size. Two sizes tied (Sauvage EDT / EDP 100 ml): the first one.
- **Checkout shows no total before a wilaya is chosen:** « Livraison : selon la wilaya », then fee and total together. A send error appears beside the button.
- **« Vérifiez votre colis avant de payer » removed:** no policy page promises it. Back if the carrier allows it.
- **404, 410 and page errors stay inside the shop:** a pathless layout (`app/page-boundary.tsx`) holds the error boundary (its content: D-077). `root.tsx` keeps the last-resort screen.
- **Cart lines:** concentration and size are rebuilt from the quote in the language being read; the saved label only fills in until it arrives.
- **« Orientaux » picture:** the owner keeps their own (audit item H6 closed without change).

## D-077 — Storefront improvements after the audit (2026-12-08)
- **Missing product or category:** title, sentence and one button, inside the shared boundary. A lazy view was tried: Vite's preload helper (0.9 KB) then loads on every page, and the text is blank without JS. The category photos stay on the unknown-address page, which loads its own code.
- **Phone product photo** is sized by screen height (`svh`), so size, price and button fit under it.
- **Checkout on phones** opens with a line (articles, subtotal, then total once the wilaya is chosen) that leads to the summary.

## D-078 — Admin, POS and print audit (2026-12-08)
- **« Faux numéro » asks first:** it cancels the order, and a cancelled order cannot be reopened.
- **Scanner:** at least 6 keys, each within 50 ms of the last, then Enter, counts as a scan even when the discount or a client field has the focus. The code goes to the scan field and the other field gets its old value back (`pos-input.ts`).
- **Saved POS cart** is checked when the page opens; damaged lines are dropped.
- **Ticket page size:** `80mm auto` is not valid CSS, so the ticket is measured and `@page` gets its height in mm.
- **Delivery delays** are all checked before the first write. The message is in the row, not in a toast, which would cover the save bar.
- **New product:** no brand or category is preselected.
- **Dashboard:** above +200 % only the earlier amount is shown; a return rate turns red from 5 parcels.
- **Confirmation page:** « Merci » only when this tab holds the order; otherwise « Suivre votre commande ».
- **Seed texts** (Niche, Designer, FAQ décants, « أروماتي ») reach new databases only (D-026).

## D-079 — Admin improvements after the audit (2026-12-08)
- **« Commande suivante »** appears after a logged call, or a confirmation or cancellation from the status box. Order: callbacks whose time has come, then the orders called least, then the oldest. Later callbacks are left out. Not shown while item edits are unsaved. It reads the existing orders list; no new route.
- **No cash field at the till:** one was built, then removed the same day. Customers always pay the exact total (D-063 stands, permanent): do not propose it again.
- **Shortcuts:** « / » goes to the page's search, « ? » lists the shortcuts (also the button beside the logo). Neither works at the till, where the keyboard belongs to the scanner. While a sheet is open, the till's own keys do nothing, so F9 cannot sell behind it.
- **New product:** concentration, size, price, stock and barcodes of the first size are on the first tab, same data as « Contenances et prix ». Existing products keep their tabs.
- **A page that fails keeps the menu** and offers « Réessayer » (`pages/admin/page-boundary.tsx`). Lists share `ListPanel` (dimmed while loading); lists inside sheets share `LoadState`.

## D-080 — Order summary PDF made in the browser: pdf-lib + fontkit + bidi-js (2026-12-09)
- **What:** after checkout the confirmation page downloads `amir-parfume-<NUMBER>.pdf` once per order (sessionStorage flag `amir.pdfAuto.<number>`, set before the download starts, so a reload does not repeat it). « Télécharger le récapitulatif (PDF) » stays on the confirmation page and on the tracking result, because iOS Safari and others may block or only open an automatic download. A failure shows one line and keeps the button. Title « Récapitulatif de commande » / « ملخص الطلب », never « Facture » (D-042); a footnote says it is not an invoice.
- **No server route, no stored file.** The PDF is drawn in the tab. Amounts are the tracking response's, as sent; the tracking response gained only `items[].unitPriceDa` (an order-line snapshot, no PII). It still has no name or address: the checkout keeps the name and the home address in this tab's sessionStorage next to the phone (`features/cart/last-order.ts`). Without them (tracking page in another tab, another device) the PDF has no customer block. Nothing is logged.
- **Library: pdf-lib 1.17.1 + @pdf-lib/fontkit 1.1.1 + bidi-js 1.1.0** (MIT, no known advisories, no `eval`, so the CSP holds). fontkit applies the fonts' OpenType tables: Arabic joining forms, lam-alef, marks (shadda) and right-to-left glyph order were checked by eye on real names (« عود مود », « دخون الإمارات الملكي »), communes (« بئر مراد رايس », « عين بنيان ») and addresses. pdf-lib has no bidi, so `render-order-pdf.ts` runs each line through the Unicode bidi algorithm (bidi-js), cuts it into runs of one level and one font, reorders them (rule L2) and lets fontkit reverse the Arabic ones. Latin words, numbers and phones inside Arabic are isolated as left-to-right runs. Amounts are laid out as the page's `num` span lays them out (a first-strong isolate: « دج » to the left of the figure, as measured on the product page).
  - Rejected: **jsPDF** (Arabic through presentation forms only, which the subset fonts do not contain; weak marks and mixed runs), **pdfmake / @react-pdf** (pdfkit underneath, no bidi, heavier), **printing an HTML page** (not a download), **a canvas picture** (text not selectable, blurry, heavier).
- **Weight:** about 516 KB gzip in one chunk (`make-order-pdf`), loaded with `import()` only when a PDF is made, plus 5 TrueType fonts (about 75 KB gzip) from `/fonts/pdf/`. None of it is in a page's initial JS. The PDF's own words live in `features/order-pdf/{fr,ar}.json`, in that chunk, not in every page's dictionary (key-parity test included). Vite's chunk-size warning for that chunk is expected.
- **Fonts:** fontkit 1.1.1 cannot read WOFF2, so `scripts/subset-fonts.sh` also writes TrueType subsets of the same OFL fonts: Manrope 400/700 and Bodoni Moda 500 (the variable fonts are fixed at one weight first: fontkit would take Manrope's default 200), Tajawal 400/700 for Arabic. Arabic headings use Tajawal Bold: Amiri Bold would add 108 KB gzip for one title.
- **Known limit:** copying Arabic text out of the PDF may give the letters in visual order (no ToUnicode reordering); reading and printing are right.

## D-081 — Development database is the local PostgreSQL 18, Docker removed (2026-12-09)
- **Owner request:** stop using Docker for development. Replaces D-025.
- **Decision:** the dev database is the machine's own PostgreSQL 18 (18.6, Ubuntu) on `localhost:5432`: role `amir` (password `amir_dev`, `CREATEDB`), dev database `amir_parfume`, test database `amir_parfume_test` (created and migrated by the tests, D-031). Setup commands are in README « Local database ».
- **Removed:** `docker-compose.yml` and the `pnpm db:up` script. `server/.env.example`, the test defaults (`server/vitest.config.ts`, `server/src/test/global-setup.ts`), README and AGENTS.md now point at the local server.
- **Production unaffected:** it already used the VPS PostgreSQL (`docs/DEPLOYMENT.md`); nothing in `deploy/` depended on docker-compose.

## D-082 — Décants poured from opened bottles (2026-12-09)
- **Owner request:** a décant is filled from a bottle the shop has opened. Selling a 10 ml décant must not count as a separate stock line. Amends D-004.
- **Model:**
  - `Variant.decantSourceId` points at a bottle of the same product, the same concentration, in ml, larger than the décant.
  - The bottle gains `openMl`: ml poured out of opened bottles and still unsold. It also gains `reservedMl`: ml held by web orders.
  - A décant's own `stock` and `reserved` stay 0.
  - Database CHECKs: `0 ≤ reservedMl ≤ openMl`, and a variant is never its own source.
  - `StockReason` gains `OUVERTURE_FLACON`. `StockMovement.quantityMl` (nullable) records the ml moved: on `reservedMl` for RESERVATION and LIBERATION, on `openMl` otherwise. A décant's movement keeps `delta` in décants and is written on the décant itself.
- **Availability:** a décant's available count is `floor((openMl − reservedMl) / size)`, worked out from its bottle. The storefront's size picker, the cart, the quote and checkout, the POS and the admin all read the same value, and the server works it out again at every quote and checkout (rule 2). On the storefront nothing changed except the number: no new text, badge or block.
- **Lifecycle:** the same as bottles (D-020).
  - A web order reserves the ml on the bottle.
  - Confirmée keeps them reserved.
  - Expédiée takes them out of `openMl` (the sale).
  - Annulée releases them.
  - Retournée puts them back into `openMl`.
  - The POS sells straight from `openMl`.
  - Every write is a guarded `UPDATE … WHERE`, as for bottles, so the last ml goes to a single order (tested with three racing orders).
- **Opening a bottle:** « Ouvrir un flacon » on Stock → Décants, behind a confirmation.
  - One write takes one bottle out of free stock (`stock − 1`, refused with 409 when every bottle is reserved or none is left) and adds its size to `openMl`. It writes two OUVERTURE_FLACON movements (−1 bottle, +N ml) and is audited (`stock.openBottle`).
  - New permission `stock:open`: super-admin and admin; a vendeur only reads stock (D-015).
- **Adjusting the open ml:** « Ajuster » with `CASSE` (ml lost) or `INVENTAIRE` (ml counted). It never goes below `reservedMl`. It needs `stock:write` and is audited (`stock.adjustOpenMl`). A décant's own unit adjustment is refused (409 `DECANT_STOCK`); a RETOUR movement is still allowed.
- **Product editor:** « Décant de… » on each size line. A décant line shows « Puisé dans : EDP 100 ml — 63 ml ouverts » in place of its stock field.
  - The server refuses:
    - a source from another product, a source that is itself a décant, a décant that is not smaller, in whole ml, or of the same concentration;
    - making a décant of a size that still has stock or open ml;
    - removing a bottle that still holds open or reserved ml;
    - changing a décant's bottle or size while open web orders hold it.
- **Admin labels:** order and POS lines read « EDP 10 ml (décant) ».
- **Rejected:**
  - **A per-product ml pool:** two concentrations of one product are different liquids.
  - **Décants with their own stock:** this is the old model. It counts the same liquid twice and lets a décant sell after its bottle is gone.
  - **Taking ml off at Confirmée:** the owner chose « Expédiée », the same as bottles.
- **Demo data (D-065):**
  - Khamrah: 5 ml (700 DA), 10 ml and 30 ml (2 900 DA) are décants of the EDP 100 ml, 63 ml open.
  - Sauvage: 5 ml (2 000) and 10 ml (3 500) décants of the EDP 100 ml, 8 ml open (so 1 × 5 ml, 0 × 10 ml).
  - Aventus: 5 ml (4 500) and 10 ml (8 000), nothing open, 1 bottle left.
  - Dirham Oud (Ard Al Zaafaran): 10 ml is a décant of the 100 ml, 40 ml open.
  - Unconfirmed demo orders hold Khamrah 10 ml and Dirham 10 ml.
  - On an existing database the seed turns the old 10 ml lines into décants once. It moves their reservations onto the bottle's `reservedMl` and zeroes their stock with « Passage en décant (démo) » movements. Four demo orders (5, 10, 31, 33) that sold those 10 ml lines in shipped states now sell the 100 ml bottle, so a fresh and a converted database end the same.
  - `seeds.test.ts` checks the décant rules and that each pool's `openMl` and `reservedMl` equal the sum of its ml movements and of its open orders.
- **FAQ:** unchanged; « un décant de 10 ml, pour les parfums qui en ont un » is still true.

## D-083 — Product sizes: an overview table, each size edited in a sheet (2026-12-10)
- **What:** « Contenances et prix » no longer stacks one open fieldset per size. It is a table, one row per size: concentration · size, SKU and barcode count, price (struck price and « −x % » when set), stock with « Stock bas » / « En rupture » (D-082 décants show the bottle's open ml), « En vente » / « Désactivée », then « Modifier » and « Supprimer ». Under 640 px the same rows are a stacked list. « Modifier » and « Ajouter une contenance » open the side `Sheet` (not a centred dialog: ten fields in four groups fit the 560 px sheet, and every other admin editor uses it).
- **A draft, one save:** the sheet edits a copy of the size. « Ajouter » / « Appliquer » puts it into the product form, « Annuler », Escape or the backdrop drop it (a changed draft asks first). The product is still saved once, with the save bar; no new route. Before applying, the browser refuses a size or price of 0 and a concentration + size + unit the product already has; the server still checks everything (rule 2).
- **Delete** asks first and says when décants poured from that bottle become full bottles again. It is offered only while the product keeps another size.
- **Errors after a save:** the row is tinted and names its error until it changes; a server error on a size opens that size's sheet on the field.
- **Read-only roles:** « Voir » opens the same sheet with every field off. To allow it, each panel of the editor now disables its own fields instead of one fieldset around the whole page (which also disabled the section bar for those roles).
- **Unchanged:** a new product's first size stays on the first tab (D-079); the field renderers are shared by both places.

## D-084 — « Flacon ouvert »: what the 2026-12-10 brief adds to D-082 (2026-12-10)
- **Context:** the owner's « Option B » brief (2026-12-10) asks for décants poured from an open bottle measured in ml. D-082 (2026-12-09) already built this: `decantSourceId`, `openMl` / `reservedMl` with CHECKs, guarded single-statement helpers in `lib/stock.ts`, one décant branch for checkout, orders, POS and stock, the `floor((openMl − reservedMl) / size)` availability on the storefront and POS, « Ouvrir un flacon » (409 when no bottle is free), the open-ml adjustment (never below reserved), the role matrix and 13 real-Postgres tests. The brief's number D-081 is taken (Docker removal), so this is D-084. This entry lists only what is missing, or where the brief and D-082 differ.
- **Kept from D-082 (unless the owner says otherwise):**
  - `StockMovement.quantityMl` instead of new ml reasons: one movement per change, the reasons stay the same words for bottles and ml (the brief allows either).
  - Routes `POST /stock/open-bottle` and `POST /stock/open-ml` (variant id in the body) rather than `/:variantId/open`: the same guard, validation and audit; renaming them only churns the client.
  - « Ouvrir un flacon » needs `stock:open`. Only the super-admin and admin roles hold `stock:write` and `stock:open` (a vendeur only reads stock, D-015), so the brief's `stock:write` gives the same people access.
  - The CSV/XLSX import creates new products only and has no « décant de » column, so it cannot give a décant any stock. Nothing to change.
- **Owner's choices (2026-12-10): (1) convert automatically, (2) keep whole ml.**
- **Differences that were put to the owner:**
  1. **Converting a size that has stock into a décant.** D-082 refuses it: the size must be at 0 first. The brief: refused only while `reserved > 0`; otherwise `stock × size` ml go into the bottle's `openMl` (one movement on each side, audited) and the size's stock becomes 0. *Recommended: do as the brief says.* It replaces the owner's manual step on the real catalogue (TASKS: « mark each décant size once its own stock is 0 »).
  2. **Tenths of a ml (2.5 ml décants).** D-082 counts whole ml and refuses a décant whose size is not a whole number. The brief stores tenths. That needs a migration multiplying `openMl`, `reservedMl` and `quantityMl` by 10, with every guard, display and seed changed to match. *Recommended: keep whole ml* unless the shop really sells 2.5 ml. Every current décant is 5, 10 or 30 ml.
- **How the conversion works (built):** when a save links a size that was a bottle to its source, `convertToDecant` (in `lib/stock.ts`) locks the row. It refuses while `reserved > 0`, sets `stock` to 0 under a guard on the expected count, and adds `stock × size` ml to the bottle's `openMl`. It writes two INVENTAIRE movements, « Passage en décant : 3 × 5 ml » (−3 on the size, +15 ml on the bottle). The `product.update` audit lists `decantConversions`. No new `StockReason`, so no migration.
- **Additions (no owner choice needed):**
  - Product editor: on each bottle size that has décants, a card « Flacons scellés : 3 · Flacon ouvert : 64 ml » with « Ouvrir un flacon » (confirmation; disabled with the reason when none is free, or for roles without `stock:open`) and « Ajuster les ml ». It reuses the Stock → Décants dialogs and routes.
  - Stock page: a warning when an opened bottle holds less than its smallest active décant (« Sauvage EDP : 4 ml restants »). Shown on the Décants tab, and counted with the « Stock bas » sizes.
  - POS: a décant line reads « 64 ml dispo » (the free ml of its bottle) instead of « 6 en stock ».
  - Tests: converting a size with stock (if 1 is accepted), refused while reserved; opening while every sealed bottle is reserved (if not already covered); a bakhoor (g) size sells and reserves on unit stock as before.
- **Built (Phase 2):**
  - The product-editor panel lists the saved bottles that feed décants or still hold opened ml. Its figures come from the server, not from the form. Opening or adjusting writes to the stock at once and does not touch the product's unsaved edits, so the panel says « sans enregistrer le produit ». After an opening, the bottle's stock in the form and its saved copy are both updated, so the size table stays correct without making the form dirty. Read-only roles see the figures without the buttons.
  - The size sheet says what a save will do (« son stock (2) passe dans le flacon ouvert : 120 ml de plus »), or that open orders still hold the size, before the server refuses it.
  - A low bottle on Stock → Décants is a warning (`avis`), not an error: the décants can still be sold until the ml run out.
  - « Ouvrir un flacon » and the ml sheet now live in `components/admin/decant-pool.tsx`, shared by Stock and the product editor.

## D-085 — « Flacon » vs « Décant » made visible; « Disponible en décant » filter (2026-12-10)
- **No schema change.** A size is a décant when `decantSourceId` is set (D-082); everything below reads that. No column, enum or stock reason added.
- **Editor table: two titled groups, not décants nested under their bottle.**
  - « Flacons entiers », then « Décants », each ordered by size (then concentration). In the table each group is a `<tbody>` with a `scope="colgroup"` row header; under 640 px it is a headed list.
  - **Why not nesting:** a product nearly always has one bottle size. Nesting would then look the same, but cost an indent that breaks in RTL and at 360 px, and a rule for a décant whose bottle was just removed in the form. The link is written on both sides instead: a décant row says « puisé dans Eau de parfum 100 ml » and keeps « 53 ml ouverts »; its bottle says « 3 décants puisés ici ».
  - **No groups when the product has whole sizes only** (bakhoor, most perfumes): one plain list, as before. A lone « Flacons entiers » heading would add nothing, and it would be wrong for grams.
  - **Only the display is sorted.** The form's line order, the indexes that server errors point to, and the saved `sort` are unchanged.
  - **Group headings carry no count:** « Flacons entiers 3 » read like a stock figure.
- **Size sheet: the type is the first choice.** At the top of Format, a two-option radio group « Flacon entier » / « Décant » (the bordered-option pattern of the open-ml sheet, 44 px). « Décant » shows « Puisé dans » (only this product's whole sizes in ml, as before, with no « Aucun » option) and locks the concentration and unit. Choosing it preselects a larger bottle of the same concentration, else the largest. « Flacon entier » clears the source.
  - « Décant » is disabled with a one-line reason in two cases: the product has no whole size in ml (« ajoutez-en un d'abord »), or other sizes are poured from this one (« il reste un flacon entier »).
  - **No new client rule.** Same concentration, smaller, whole ml, the conversion of a size with stock (`convertToDecant`, D-084) and the refusal while reserved all stay on the server, on the same save path.
- **Storefront filter `?decant=1`:**
  - A product matches when it has an active décant whose bottle is active.
  - **With `inStock`**, that décant must be fillable (`available ≥ 1`, from `availableOf`, D-082). Otherwise a perfume whose only stock is sealed bottles would be listed as « disponible en décant ».
  - **The `decant` facet** counts like the others, with every other filter applied. The `inStock` count also tightens when « décant » is checked, so each count matches what ticking its box would give.
  - **SEO:** a query string, so canonical → the unfiltered listing, plus `noindex,follow` (existing rule). No new indexable page.
- **Product page:** with both kinds, the size chips are two labelled rows, « Flacon » and « Décant », in the existing order. The labels take the legend's style, and the legend « Contenance » is then visually hidden (still read by screen readers), because `t-micro` stays off the storefront (D-076). Products with one kind are unchanged. No badge, banner or card hint.
- **Rejected:** a `type` column or enum (it would duplicate `decantSourceId`); nesting décants under bottles (above); counting a décant as « disponible » from sealed bottles (nothing opens a bottle automatically, D-084); a « Décants » landing page (left to the owner, TASKS); a card hint « aussi en décant » (proposed in PROGRESS, not built).

## D-086 — « Décants » one click away: /decants, header link, home section in place of « Comment commander » (2026-12-10)
- **/decants (+ /ar/decants), an indexable listing.** The same `pages/listing.tsx` (route ids `listing-decants`, `listing-decants-ar`), whose loader forces `decant=1` (D-085 rule: an active décant whose bottle is on sale). The other filters, sort and pagination work as on any listing; the « Disponible en décant » box is not shown there (it is the page). Own H1 « Décants de parfum » / « عينات العطور » and a two-sentence intro (the same perfume, poured from our opened bottle into a small size, D-082), also the meta description. Self-canonical, hreflang fr-DZ / ar-DZ / x-default, BreadcrumbList and ItemList; a query string on top of it keeps the existing rule (`noindex,follow`, canonical → /decants). In the sitemap while a perfume is sold as a décant, dated by the last change on one of them (`decants` in `/store/sitemap`). The `?decant=1` filter on other listings stays `noindex`.
  - **Why indexable:** « décant parfum » is something shoppers search for and share; a filtered URL can never rank, and the D-085 follow-up already proposed it.
  - **The intro names no sizes.** Décants are 5, 10, 15 or 30 ml depending on the perfume (D-084); the cards show the real ones.
- **Décant cards.** On the décant views (`/decants`, `?decant=1`, the home section) a card shows the size and price of the décant: the smallest one that can be filled now, else the smallest. Sorting by price and the price filter read that price too. Such a card carries `decant: true` and opens the product page on that size (`?v=<variant id>`, read by the size picker; an unknown id falls back to the usual choice; the canonical stays the product URL). Elsewhere the card is still the full bottle (D-076).
- **Header:** « Décants » / « العينات » right after « Parfums », a plain link with the same active tone as « Marques », on desktop and in the phone menu (same order there). `NavMenus` now takes one ordered list of groups and links.
- **Home: « Décants » replaces « Comment commander » as the last section.** `poudre` band on the footer's hairline (the `-mb-24` join is kept), picture on the start side, heading, intro, « Dès {prix} » (the lowest price among décants that can be filled now, else among all décants on sale, so it is never a size that cannot be ordered), four cards, « Voir tous les décants ». Data: `home.decants = { minPrice, products }` from the cached catalogue index, fillable perfumes first, newest first. Hidden when no perfume is sold as a décant. Four cards, not six: one row of four from `lg` keeps the section to about one screen, and the brief allows four.
- **Why « Comment commander » can go:** two of its three steps (cash on delivery, 69 wilayas) are the trust strip's first cells. Its one unique message, the confirmation call, still reaches the customer:
  1. the trust strip's new cell « Appel de confirmation avant l'envoi » / « Sans confirmation, la commande ne part pas » (the owner's wording of 2026-12-09);
  2. checkout (« Nous vous appelons pour confirmer avant l'envoi », and the phone field's hint);
  3. the confirmation page (« Nous vous appelons au … pour confirmer »), tracking and the « Comment commander » help steps.
  The component, its test, the `howto.*` keys and the `thread-draw` utility are removed (nothing else used them).
- **Picture:** `docs/design/home/decants-source.jpg`, crops in `client/public/home/` (wide, wide RTL; square crops also committed, unused). It ships as pre-encoded WebP with `srcset`, explicit size, `loading="lazy"` and an FR / AR alt, like the hero (D-074), not through Cloudinary: it is the site's own editorial picture, not a catalogue upload, and has no Cloudinary transforms to gain. Mirrored in Arabic so the vials face the text.
- **Rule for generated imagery:** an editorial picture may be AI-generated only as a mood picture: plain unbranded glass (atomisers, vials, a generic bottle), no brand bottle, logo, label or readable text, nothing that looks like a specific product, in the DESIGN.md palette. Never a product picture (D-014, D-068 still govern the catalogue). The owner's own photo of the shop's décant vials replaces it when supplied.
- **Motion:** CSS only (`settle-in`, a scroll-timeline scale from 104 %), not LazyMotion: DESIGN.md keeps Motion to `motion/mini` presets (D-047), and this costs no JS. Static without scroll timelines or with reduced motion; far below the fold, so LCP stays the hero picture.
- **Rejected:** a text link beside the hero button (« Ou en décant, dès 700 DA »): at 360 px it wraps under the button onto the bright foot of the picture, where the phone scrim gives no contrast (proposal screenshot `docs/design/home/proposal-hero-link-360.jpg`); the header link already gives one click from every page. Six cards (two rows from `lg`: the section grows to two screens).

## D-087 — Search moves from the header to the listing pages (2026-12-10)
- **Context:** The owner's brief of 2026-12-10: no search in the storefront header; search where products are listed, and inside the page's own scope.
- **Header:** the search button, its panel, state and effects, and `nav.search` are removed. The bar keeps the language switch, favourites (from `sm`) and the bag, each a 44 px target.
- **Every listing searches within itself:** `/parfums`, `/parfums/:genre`, `/rayon/:slug`, `/marques/:slug`, `/decants` and their `/ar` copies read `q` like any other filter. It combines with the scope, the filters and the sort; a new text drops `page`. The loader trims `q` and cuts it to 80 characters (`SEARCH_MAX`, the server's limit). Live search keeps its rules: two letters at least, a typing pause, Enter at once. The first letters push one history entry, refining or clearing replaces it, so Back leaves the search in one step.
  - **Placement:** from `lg`, the field heads the filter column (a 272 px track, was 250, so « Chercher dans Yves Saint Laurent » fits without an ellipsis). The count and sort stay over the grid. On phones it is the toolbar's first row, then « Filtrer » and the sort, then the count. It never moves while results load, and it stays mounted when a search finds nothing.
  - **Words:** the placeholder (also the accessible name) names the scope: « Chercher dans Lattafa » / « ابحث في Lattafa », « Chercher un parfum homme » / « ابحث عن عطر رجالي », « Chercher un décant », « Chercher un parfum ». « Chercher » rather than « Rechercher » keeps every current brand and category inside the field at 14 px.
  - **A filter like the others:** `q` counts in the « Filtrer » badge and in « Tout effacer ». There is no active-filter chip row on the listings, and one chip would only repeat the field beside it, so the field's own clear button (×, shown only when there is text) does that job.
  - **Nothing found inside a scope:** « Aucun résultat pour « oud » dans Lattafa. », then « Chercher dans tout le catalogue » (`/recherche?q=…`, the primary button) and « Tout effacer » (ghost).
- **`/recherche` keeps its behaviour:** the field above the title (the title grows below it), the « Rechercher » button, and `q` is the page, not a filter (« Tout effacer » keeps it, the badge leaves it out). On phones the button now sits full width under the field, so the long placeholder fits.
- **One component:** `components/store/search-form.tsx` (`SearchForm`: magnifier, field, clear button, optional submit; a plain GET form when it has no live handler) and `search-field.tsx` (`SearchField`, the live wrapper over `useLiveSearch`). They are two files because Rollup splits chunks by module. The plain form must not pull the live search code into pages that do not need it.
- **Other pages:**
  - **404 page** (`not-found.tsx`, a mistyped or old address): the plain form, sending to `/recherche`, replaces « Voir les parfums » as the main way out; the rayon tiles stay below. The visitor came for something by name.
  - **Not added to the shared 404/410 view** (`page-boundary.tsx`, unknown product or brand slug): it ships with every page, and the form there cost 0.8 KB on all of them, leaving the Arabic product page 0.1 KB under budget. It keeps « Voir les parfums », which leads to a listing with the field first.
  - **Home:** not added. The hero has one action (D-074, D-086), and it leads to /parfums, where the field is the first control. A field in « Nos parfums » would compete with its tabs. Open question for the owner.
  - **Brands page:** not added. Twelve brands fit on one screen of logos, and each brand page now searches within itself.
  - **Empty favourites and cart:** not added. Their « Voir les parfums » leads to the field. A search box on a page about saved items or the bag mixes two tasks.
  - **Checkout, tracking, CMS pages:** excluded by the brief.
- **SEO:** unchanged rules. Any query string, `q` included, gives `noindex,follow` with the canonical on the bare listing and no ItemList; `/recherche` stays `noindex` and disallowed in robots.txt (D-045). There is no SearchAction JSON-LD on the home page, so nothing points at a removed control.
- **Performance:** the live search code now loads only on listings. Every other page is 0.9 KB lighter; the listings are 0.9 KB heavier (Arabic listing 169.5 KB of 170).

## D-088 — Search forgives typos and reads Arabic brand names, family and gender words (2026-12-11)
- **Context:** UX audit 2026-12 (`docs/audits/ux-2026-12.md`, F1, top 10 #1). « kamrah », « لطافة », « frais » and « homme » found nothing, and the empty state said nothing useful.
- **Arabic brand names:** `Brand.nameAr` (optional, new migration `20261211174136_brand_name_ar`). It is set in the admin's brand form (« Nom en arabe », right-to-left field), and the seed fills it for the 13 seeded brands only when it is empty, so an owner's edit is never overwritten. It is searched, not shown: the storefront keeps the Latin brand names (logos and labels), and the card payload leaves it out.
- **More words in the search text:** the brand in Arabic, the attribute values' FR and AR labels (famille, saison, occasion…), and the gender in both languages (homme / رجالي, femme / نسائي, mixte / مختلط). All words are folded by the same `fold()`.
- **Typos:** only when a search finds nothing. Each word that is not in the catalogue's vocabulary takes its closest word (edit distance, a swap of two neighbours counts as one). Words under 4 letters get no edits, 4–6 letters get 1, 7 and more get 2. Ties go to the most frequent word. The search then runs again with the same scope and filters. The page says « Aucun résultat pour « kamrah ». Voici « khamrah ». », and the live region says the same. With no close word (« zzqqxx »), or none inside the scope (« kamrah » in Creed), the listing stays empty with its own hint. The vocabulary is built once per catalogue index (WeakMap), so the extra pass costs nothing when there are results.
- **Empty hint:** with only a search active, « Vérifiez l’orthographe, ou cherchez une marque ou une note : Lattafa, vanille, oud. » (`listing.noMatchHint`); with filters, the existing hint about the filters.
- **Not done:** Latin ↔ Arabic transliteration of product names (« سوفاج » finds Sauvage only once the product's Arabic name is filled), synonyms beyond the attribute labels, search logs.

## D-089 — UX audit 2026-12: what changed for the shopper, the owner and the vendeur (2026-12-11)
- **Context:** the owner's four-step UX brief of 2026-12-11. The audit is `docs/audits/ux-2026-12.md`, and the owner approved all of its top 10 for step 2. The rule: remove steps or fields rather than add UI, inside DESIGN.md.
- **Checkout failure (F7):** when the order cannot be placed for a reason the shopper cannot fix (network, refused 422, too many attempts 429, server error), the alert is followed by the shop's call and WhatsApp links (`ShopContact`). A stock or field error (409, 400) shows no contact: the shopper can fix it on the page.
- **Confirmation call (F6):** the phone hint and the confirmation's first step say the call may come from a number the shopper does not know. Step 3 names the amount to pay in cash on delivery. A « Une question sur votre commande ? » block with the contact links follows the PDF button. No call number is shown: calls do not come from one fixed number (owner, 2026-12-09).
- **« Inspiré de » (F2):** one line under the brand on every card (two lines at most, the original's name isolated with `<bdi>`), and under the product's H1. It was only further down the product page before.
- **Sizes (F3):** each size chip shows its price. The « Décant » group says what a décant is (« Le même parfum, versé de notre flacon ouvert »). Cart, checkout, tracking and the PDF add « (décant) » to the line. The server sends `decant` on quote and tracking lines, so no price or label comes from the client.
- **Sold out (F11) and cash on delivery (F13):** a sold-out size offers « Disponible en 100 ml » (another size in stock, one tap), or, when the product has none, « Voir les parfums disponibles du même rayon » (`/rayon/…?inStock=1`). The line « Paiement à la livraison · appel de confirmation avant l’envoi » sits under the button.
- **Checkout length (F9):** the note sits behind « Ajouter une remarque » and opens in place, with focus inside. The wilaya chosen in the product page's estimate or at checkout is remembered on the device (`localStorage` `amir.wilaya`, a code, not PII). The checkout preselects it, and the product page then shows the fee and delay without a tap. This also covers step-3 proposal 1.
- **Call tab (F4):** the call tab now begins with the items (qty, name, size, « (décant) »), the delivery mode and place, and « À encaisser » with the total. There is no switch to « Articles » during a call.
- **« Commencer les appels » (F5):** a primary button on the orders list (« Nouvelle » or all tabs, with `orders:confirm` and orders waiting). It opens the first order of the call queue (D-079: due callbacks first), not the newest one. « Commande suivante » then chains the round.
- **Bulk « Préparée » (F10):** on the « Confirmée » tab, with `orders:write`: row checkboxes, select all, and « Marquer préparées ». Each order goes through the existing status route (permission, audit, stock rules unchanged). One toast gives the count, and failures are counted, not hidden. No new API route.
- **Out of scope, as the brief says:** no promotions, payment, carrier API, pixels, accounts, reviews, invented numbers or urgency. The call and WhatsApp buttons on the admin order page stay removed (owner, 2026-12-07). The POS has no cash field (D-063).

## D-090 — Mobile and responsive pass: touch-first sizes, safe areas, short screens, an overflow sweep (2026-12-11)
- **Context:** the owner's mobile and responsive brief of 2026-12-11. The audit is `docs/audits/mobile-responsive-2026-12.md` (M1–M19). The owner approved step 2 and left M3 (16 px admin fields), M4 (large text) and the overflow sweep's dependency to our judgment.
- **16 px fields on touch screens, admin included (M3):** one unlayered rule in `app.css` sets text inputs, selects and textareas to 16 px under `pointer: coarse`. Larger fields (`text-lg`, the POS scan field) keep their size. Desktop keeps the 13–15 px admin sizes (DESIGN.md §9) and the 14 px filter fields. Keying on the pointer, not the width, covers an iPad at 1024 px and leaves a narrow desktop window alone.
- **Pointer, not width, for target sizes (M9, M10):** storefront sizes that shrink at `lg` now shrink at `lg` *and* `pointer-fine`. Admin controls under 40 px get `pointer-coarse:` heights or a stretched `::after` hit area: `Check`, `Switch`, `size="sm"` buttons and selects, chips, fee and hours inputs, period tabs, « ? », table links, the barcode « × ».
- **Safe areas (M7):** `viewport-fit=cover`. The bottom bars (product buy bar, admin save bar, POS total bar, toasts) and the sheet and drawer footers pad `max(padding, env(safe-area-inset-bottom))`. The page body and the full-width sheets pad `max(inset-left, inset-right)` on both sides, which is symmetric and so needs no left / right in RTL.
- **Keyboard and short screens (M5, M6):** `scroll-padding-top` follows the sticky header, and `scroll-padding-bottom` follows the buy bar or the save bar, so a focused field lands clear of them. A `short` variant (height ≤ 30 rem) does four things:
  - the storefront header and the admin save bar become static;
  - the POS total bar stays in flow (a `tall` variant gates `fixed`);
  - the cart drawer packs subtotal, note, « Commander » and « Voir le panier » into two columns;
  - the home hero is the screen height minus the header, so « Voir les parfums » is on the first screen.
- **Large text (M4):** the storefront header’s chrome is in px (64 px bar, 44 px icon buttons, logo) and its words stay in rem. The language label becomes screen-reader only when the header row is under 20.4 rem (a container query). At 130 % and 200 % text the page no longer scrolls sideways.
- **Container and `min-w-0` (M1, M2, M12):**
  - POS cart lines lay out by the cart's width (`@container`, two rows under 36 rem), and the total column is 320 px from `lg`, 360 px from `xl`.
  - `Field` is a `minmax(0, 1fr)` grid, so the product editor's truncated SEO hint no longer widens the form.
  - The brands page has one column until 768 px.
- **Smaller fixes:**
  - product H1 steps down for names over 40 characters (`data-long`) (M11);
  - invoice money columns have widths and padding (M13);
  - 58 mm ticket number on its own line (M16);
  - admin descriptions capped at 75–80 ch (M18);
  - product filters wrap instead of shrinking;
  - admin tables show a scroll cue (`scroll-cue-x`, scrolling shadows) (M8);
  - keyboard hints: `enterkeyhint` on checkout and tracking, `address-line1`, `inputmode` tel / email / url / numeric in settings and delivery fees (M15).
- **PDF message (M14):** « Récapitulatif prêt. Rien ne s’est ouvert ? Ouvrez la page dans votre navigateur. » replaces « téléchargé », because Instagram and TikTok may drop the file silently. There is no user-agent sniffing.
- **Overflow sweep:**
  - `pnpm sweep:overflow` runs `client/scripts/overflow-sweep.mjs`, built on `playwright-core` with the system Chrome. It is a client **dev** dependency, version 1.65.2: the repo's minimum release age refused 1.66.0, and nothing ships to the site.
  - It checks the storefront (plus the admin, with `SWEEP_ADMIN_USER` / `SWEEP_ADMIN_PASSWORD`) from 320 to 2560 px in FR and AR, and the storefront at 130 % and 200 % text. It fails on sideways scroll or text off screen or cut.
  - It is not in `pnpm check`, because it needs a running site with data.
- **Not done:**
  - M17: the largest hero master is 1916 px, so a 2560 px crop needs a larger photo from the owner.
  - M19: the hero crop at 640–900 px is a matter of taste, left as is.
  - The admin orders card layout and the POS counter-tablet layout are step-3 proposals.

## D-091 — Motion audit: one system, page enter in CSS, one bottle per flight (2026-12-13)
- **Audit:** `docs/audits/animations-2026-12.md` (inventory of 38 animations, findings A1–A17, before → after). DESIGN.md §6 now holds the complete list of allowed animations; anything else needs a decision.
- **Removed:**
  - the families index scroll reveal (`revealOnScroll`, `data-reveal`): a staggered fade-up that hid tiles until it played;
  - the admin rail's `grid-template-columns` transition (layout on every frame; the rail now folds at once);
  - the gallery thumbnails' `box-shadow` transition.
- **Page enter is CSS.** `page-in` keyframes (320 ms, no fill) are replayed on `<main>` and on the home tab panel by `replay()` in `components/motion/replay.ts`, which needs no library. `motion.ts` and `motion/mini` are now imported only by the cart flight, so only the product page loads them. Storefront JS (gzip, FR / AR): home 167.7 / 168.1 → 163.7 / 164.1, listings 169.5 / 169.9 → 165.6 / 166.0, checkout 166.6 / 167.0 → 162.7 / 163.1, product 169.3 / 169.7 → 169.2 / 169.6. The class leaves nothing on `<main>` afterwards, which also retires the D-074 inline-style cleanup.
- **Fly-to-cart (A1, A5).** One flight at a time (a module flag in `features/cart/fly.ts`): a second tap during the flight adds nothing and returns `false`, so « Ajouté » isn't reset. The flight is 480 ms (`DURATION.travel`), and the drawer opens at 70 % of it (`ARRIVE_AT`) through `flyTo`'s new `onArrive`, which runs exactly once, even when the animation is cancelled. Tap → drawer: about 1 s → about 0.5 s on a 4× throttled phone.
- **Tokens.** `@theme` sets `--default-transition-duration: 160ms` and `--default-transition-timing-function: var(--ease-expo)`, so the 30-odd bare `transition*` classes that used Tailwind's 150 ms `cubic-bezier(0.4, 0, 0.2, 1)` follow the system. `--duration-state` / `-ui` / `-reveal` are CSS variables. Admin `duration-150` became `duration-160`. Hover answers on cards and tiles went from 640 ms to 320 ms.
- **Hero.** `hero-settle` and `hero-rise` utilities at 640 ms. The rise's delay is a `--rise-delay` variable inside the utility, because the `animate-[…]` shorthand had been resetting `[animation-delay:…]` to 0 (the "title, then button" stagger never ran). The button now follows the title by 120 ms.
- **Sheets.** The cart drawer, the listing's filter sheet and the photo zoom share `sheet`: `@starting-style` plus `overlay` / `display` `allow-discrete` transitions, 320 ms in and 160 ms out, with a backdrop fade. They are instant where unsupported (exit needs Chromium today) and with reduced motion. The `drawer-in` keyframes are gone. Admin sheets stay instant.
- **Smaller:**
  - the marquee sets `will-change` only while it moves and drops it off screen;
  - listing results dim through the `busy` utility (`aria-busy`, 60 % after 200 ms, as in the admin), instead of at once;
  - the buy bar takes the expo token through the theme default.
- **Added (proposals 2–4).**
  - *Order placed:* on `/commande/confirmee`, when this tab placed the order, the tracking steps' done mark (accent circle, check) sits beside the title and scales in once (`check-in`, 320 ms). Static with reduced motion.
  - *POS scanned item:* the added or raised cart line gets an `accent-fond` tint that holds and fades (`pos-hit`, 400 ms, 160 ms fade). Its quantity ticks from 125 % when it grew (`pos-tick`, 160 ms). With reduced motion the tint holds 600 ms and goes at once, so the cue stays.
  - *Test:* `components/motion/motion.test.tsx`. Under reduced motion `replay`, `pulse` and `flyTo` do nothing, and `flyTo` still calls `onArrive` once. A double tap during a flight adds one bottle. Every `@utility` in `app.css` that animates is guarded by `prefers-reduced-motion`. No component uses a Tailwind `animate-*` class without `motion-safe:` (spinner excepted).
- **Not built:** View Transitions from listing to product (proposal 5). The budget was too tight, it was patchy outside Chromium, and it would be a second way to arrive on a page. With 4 KB freed on listings it can be reconsidered, as CSS `@view-transition` only.
- **AGENTS.md:** its Stack line said "Framer Motion (LazyMotion + m)". With the owner's approval (2026-12-13) it now reads "Motion: CSS, plus `motion/mini` (WAAPI) for the fly-to-cart only (D-047, D-091)". Rule 7 never mentioned LazyMotion (the brief said it did); it is unchanged.

## D-092 — Forms and validation: shared rules, stable error codes, nothing typed is lost (2026-12-13)
- **Audit:** `docs/audits/forms-2026-12.md` (field inventory, client vs server rules, findings FM1–FM24, what changed in step 2).
- **Shared rules (owner's choice: a root `shared/` folder).** `shared/rules.js` is plain ESM JavaScript with a hand-written `rules.d.ts`. It holds the limits (`LIMITS`: name 80, address 300, note 500, 10 per line, 20 lines, price 10 000 000 DA, fee 100 000 DA, stock 100 000) and the rules both sides use: Algerian mobile (Arabic and Persian digits, « +213 (0) », separators), order number (« ap 2026 000123 », « 2026-000123 »), name and address checks (a name needs a letter), and whole-number parsing for DA, ml and units (« 1 500 DA » and Arabic digits are read; « 1.500 » and « 1,5 » are refused, never guessed).
  - Why plain JS rather than TypeScript or client Zod: the server compiles with `rootDir: src` and runs `dist/`, so a `.ts` file outside it would not build; the same relative path works from `src/` and `dist/`. Client Zod would cost 3–15 KB on pages that have 0.2–0.4 KB of budget left.
  - The server imports it by relative path; the client through the `@shared/*` alias (tsconfig paths, which Vite reads).
  - Pages loaded everywhere do not import it: the cart keeps `MAX_QTY = 10` and `lib/phone.ts` keeps the display helpers, each pinned to the shared value by a test. Importing it there put its 0.8 KB chunk on every page (the Arabic product page went to 170.5 KB).
  - `server/src/lib/rules-agreement.test.ts` checks that the server's Zod schemas accept and refuse exactly what the shared functions do (phone, quantity, price, ml).
- **Stable error codes.** Every refusal carries `details: [{ path, code, message, params? }]`. `path` is the field (`body.variants.1.size`), `code` is stable (`REQUIRED`, `TOO_LONG`, `PHONE_INVALID`, `DUPLICATE_SIZE`…), `params` carries the figures (`max`, `line`, `count`). The French `message` stays as a fallback. The validator maps Zod issues to generic codes; refinements and services give their own (`fieldError()` and `coded()` in `lib/errors.ts`). The settings route used to build its own error list without codes; it now uses the same mapper.
  - The storefront translates the codes in `checkout.*`; the admin in a new `errors` namespace (FR + AR), with per-field wording where a generic one would mislead (`errors.field.username.FORMAT`). `useErrorText()` and `errorMessage()` replace the 35 places that showed the server's French text in an Arabic admin.
- **Field components.**
  - Storefront `components/store/form.tsx`: `Field` (label, control, then the error in place of the hint, ids wired), `FormAlert`, `fieldClass`.
  - Admin `components/admin/ui.tsx`:
    - `Field` now marks its control `aria-invalid` and `aria-required` itself; with a `name`, it shows the server's message for that field from `FieldErrors` (`useFieldErrors()`).
    - `NumberInput`: a text input with the numeric keyboard and the shared parse. Empty stays `null`, never 0, and wrong text stays on screen with a message after the field is left. It replaces every `type="number"` that held money, ml, stock, days or a sort order.
- **Checkout.**
  - The same rules as the server before sending.
  - A send within 3 s of opening waits quietly instead of being refused as a bot.
  - One send however many taps.
  - What was typed is kept in `sessionStorage` (this tab only) until the order is placed (FM9).
  - A retry when the communes fail to load.
  - One message per refusal code: busy connection, too many orders on this number, retry, refused.
- **Order limits (owner's choice).**
  - 20 orders per hour per IP (was 5): mobile carriers put many people behind one address (CGNAT). The per-phone limit stays at 3 per hour.
  - *Resend window* (FM10, the owner chose no migration): the same phone, the same items and quantities, from the same IP, within 2 minutes of a web order that is not cancelled, returns that order instead of creating a second one. It runs after the blacklist and before the per-phone limit.
- **Admin.**
  - The delivery table saves in one request, `PUT /admin/delivery` (`delivery:write`, audited per row, all or nothing). A cleared fee is refused, not saved as 0.
  - Settings: the shop's phone and WhatsApp accept a national mobile; social links get `https://` added; hours refuse the same opening and closing time, on that day; coordinates are typed as text, so a cleared box is no longer 0.
  - A typed slug that is taken is refused on the field (`SLUG_TAKEN`) instead of silently becoming `-2`; generated slugs still get `-2`.
  - A product refuses the same concentration and size twice (`DUPLICATE_SIZE`), the import too.
  - Leave guards on settings and the account page.
  - Images of the wrong type or over 5 MB are named instead of dropped without a word.
- **Session expiry during a save (FM24).** A 401 on a write opens a sign-in dialog over the form, for the same account only. After sign-in the write is sent again, and nothing typed is lost. A CSRF mismatch (code `CSRF`, token renewed in another tab) is retried once.
- **Not done:** upload progress bars (FM19); the order items editor keeps its own quantity input (1–50, clamped). Codes for the remaining free-text server messages (`OUT_OF_STOCK` with a product name, import file errors, a few catalogue refusals) fall back to the French text.

## D-093 — Forms step 3: phone read-back, remember me, bulk delivery fees, import error report (2026-12-13)
- **Context:** the owner picked proposals 1–4 of `docs/audits/forms-2026-12.md` §14 (the typed wilaya picker, 5, was left out).
- **Phone read-back (checkout).** Once the phone is a valid mobile, a line above « Commander » reads « Nous vous appellerons au 0661 23 45 67 pour confirmer. » (AR too), the number formatted by the shared rule and isolated as an LTR run. The confirmation call is the only contact, so a wrong digit loses the order.
- **Remember me on this device (checkout).**
  - A box « Se souvenir de moi sur cet appareil », unticked by default, with a line saying what is kept: name, phone (stored as « 0661 23 45 67 »), wilaya and commune, in `localStorage` (`amir.shopper`), written only when an order is placed with the box ticked. The address is never kept. Nothing is stored on the server: no accounts (D-092 stays).
  - On the next visit the fields are filled (unless this tab has a draft, which wins), the box is ticked, and « Ce n'est pas moi » empties the fields and erases the record. Unticking and ordering erases it too.
  - The privacy page seed says so (FR + AR). The seed never overwrites an existing page, so a page seeded earlier needs the sentence pasted in by the owner (TASKS).
  - The localStorage removal lives in the checkout, not in `features/storage.ts`, which every page loads (Arabic product page at 169.8 KB).
- **Bulk delivery fees (admin, `delivery:write`).**
  - Row checkboxes and « Tout sélectionner » (the visible rows, so the filter narrows the choice). A bar: which fee (both, home, stop-desk), « Fixer à », « Ajouter » or « Retirer », an amount, « Appliquer ».
  - The change is written into the table as unsaved edits, highlighted, and saved with the table's own all-or-nothing `PUT /admin/delivery` (D-092). « Annuler » undoes it. A result under 0 DA or over 100 000 DA is refused with the wilaya named, never clamped.
  - An earlier bulk bar (saving at once through `POST /admin/delivery/bulk`, blocked while other edits were pending) was removed on 2026-12-05 without a recorded reason; this one differs in that nothing is saved before the owner sees it. `POST /admin/delivery/bulk` stays (unused by the page); it now refuses an added amount that passes the 100 000 DA cap (`TOO_BIG`), which it used to store.
- **Import error report (admin, `catalog:write`).**
  - `POST /admin/stock/import/report`: the same upload and checks as the import, a dry run, then an xlsx: « Produits » is the file as sent, with an « erreur » column first and the refused rows tinted, rows at their original line; « Erreurs » lists every message with its line (including whole-file ones on line 1).
  - The importer ignores unknown columns, so the corrected report is imported as it is.
  - Messages are the importer's French text (D-054), as on the page. The proposal said FR or AR; this is French only.
  - The page shows « Télécharger le fichier avec les erreurs » when a checked file has errors; it downloads as `<nom>-erreurs.xlsx`.
- **Not built:** the typed wilaya picker (proposal 5). It was built on 2026-12-13 after all, then removed the same day at the owner's request: skipped for good.

## D-094 — Error handling: one error shape, idempotent orders, honest error pages (2026-12-13)
- **Context:** the owner's error-handling brief. Step 1 is the audit `docs/audits/error-handling-2026-12.md` (E1–E20). For step 2 the owner said « go ahead with step 2, add the idempotencyKey migration ». The other two questions in §7 had no answer, so the defaults below apply until the owner says otherwise.
- **One API error shape:** `{ error: { code, message, fields?, requestId } }`.
  - `message` is French: the log language and the last fallback. Clients translate `code`, and each field's `code`, with D-092's dictionaries.
  - `details` is sent next to `fields`, with the same content, for one release so open tabs keep working. Remove it after the next deploy.
- **Errors mapped in one place, `server/src/lib/error-map.ts`:**
  - body parser: 400 `BAD_JSON`, 413 `TOO_LARGE`, 415 `UNSUPPORTED_TYPE`;
  - database unreachable, hung or out of connections: 503 `UNAVAILABLE` with `Retry-After: 5`;
  - CHECK violation: 409 `CONSTRAINT`; foreign key: 409 `IN_USE`;
  - unique violation: 409 `CONFLICT`, or a field error (`USERNAME_TAKEN`, `EMAIL_TAKEN`, `SLUG_TAKEN`, `SKU_DUPLICATE`, `BARCODE_DUPLICATE`) named from the constraint, never from the value;
  - record not found: 404 `NOT_FOUND`;
  - anything else: 500 `INTERNAL` with « Une erreur est survenue ». Internals never reach the client.
  - Zod's English defaults become French per code (`REQUIRED`, `TOO_SHORT`…). The admin and POS refusals that were free French text now carry codes; the codes are listed in ARCHITECTURE.md §2a.
- **Request id:**
  - nginx makes it (`$request_id`). The web server passes it to the API in `X-Request-Id`; the API accepts it, or makes one.
  - It appears in every response header, in every 5xx log line (`requestId, method, route pattern, status, code, userId`, no path values, no PII), in the web's one-line JSON log, and on the error pages as its first 8 characters.
  - A database outage is logged once per 10 s, with how many failures were skipped.
- **Idempotent orders (E1, E2):**
  - a new migration, `20261213170000_order_idempotency_key`, adds `orders.idempotencyKey TEXT UNIQUE`, nullable;
  - checkout and the POS send a client UUID per attempt. It is kept for as long as the attempt is the same (`sessionStorage` for checkout, `localStorage` for the till, so a reload resends the same key) and forgotten after success;
  - the server returns the order already made for that key. A concurrent pair is settled by the unique index. The same key from the other channel or another seller → 409 `IDEMPOTENCY_CONFLICT`;
  - with the key, both clients retry once by themselves, 1.5 s after a failure with no answer (not when offline, not on 429);
  - this supersedes the « no migration » choice of D-092 FM10. D-092's resend window stays as the fallback for tabs opened before the deploy.
- **Stale product save (E3):** the editor sends the `updatedAt` it loaded. A save made elsewhere in between → 409 `PRODUCT_STALE`, and the form keeps the edits.
- **Writes in one transaction (E12):** taxonomy writes (change, its 301 redirect and its audit row) and product image add or delete with their audit row. An upload is removed from Cloudinary if the database write fails. An interrupted import writes its audit row and answers `IMPORT_PARTIAL` with the line and the count already created.
- **Server process:**
  - outbound limits: pg connect 5 s, statement 20 s, query 25 s, idle-in-transaction 30 s; Cloudinary upload 30 s, which becomes 502 `UPLOAD_FAILED`;
  - `/health` checks the database within 2 s and answers 503 when it is down;
  - SIGTERM: stop accepting, let requests in flight and a running hourly job finish, then close the pool; forced exit after 10 s;
  - `uncaughtException` and `unhandledRejection`: one `fatal` log line, then exit 1 (systemd restarts).
- **Storefront error pages:**
  - the store loaders turn an API that is down or timing out into 503, and its limit into 429, both with `Retry-After`. The locale boundaries render the page error with the dictionary their chunk already carries, so the api being down no longer reaches the bare root page;
  - the words follow the kind: offline, shop unavailable, too many visits, error. Each page offers « Réessayer » (or the catalogue for 404/410), the shop phone and WhatsApp when a retry may not be enough, and the reference;
  - the root boundary is a short last resort, FR or AR, for a crash of the shell itself and the print views.
- **Error-page contact (audit §7 Q3):** a build-time constant, `client/src/lib/shop-contact.ts`, so it works with the api down. A test pins it to `server/prisma/seeds/settings.json`. If the shop number changes, change both and redeploy. **Confirmed by the owner (2026-12-13).**
- **SSR browse limit (audit §7 Q2):** unchanged at 300 per minute per visitor. Only the page shown when it is hit changed (429 « Beaucoup de visites », not a bare 500). **Confirmed by the owner (2026-12-13).**
- **Client robustness:**
  - stored lists (cart, favourites) drop anything that is not a valid line instead of breaking every page (E4);
  - an HTML 502 from nginx is a 502, not a JSON SyntaxError (E10);
  - a failed chunk import reloads the page once (a 60 s guard against loops);
  - narrow boundaries (`Contain`) around the product gallery, the brand strip, the dashboard chart and the POS cart. The order PDF already reports its own failures;
  - order alerts say so after 3 failed polls (90 s), and when the browser kept the chime silent (E7).
- **nginx:**
  - `$request_id` is passed on and logged;
  - the year-long cache header on `/assets/` and `/fonts/` no longer uses `always`, so a 404 for an old chunk is never cached (E18).
- **Unchanged:**
  - the CSP;
  - the generic wording of auth and blacklist refusals;
  - no new runtime dependency.
- **JS budget:** the Arabic product page is at 171.8 KB, against 169.8 KB before this pass. **The owner accepted it and raised the storefront budget from 170 KB to 172 KB gzip (2026-12-13; AGENTS.md rule 7).** That leaves 0.2 KB on the Arabic product page: the next storefront addition must pay for itself.

## D-095 — Server audit: stock moves checked on the version read, one failure counted per attempt, dead routes removed (2026-12-14)
- **Context:** the owner's server quality and slop brief. Audit: `docs/audits/server-2026-12.md` (B1–B13, R1–R4, S1–S10, P1–P3; step-2 status §7). The owner approved step 2 and asked for the recommended answer wherever a choice was theirs (§5 Q1–Q3).
- **Order moves are guarded on `updatedAt` as well as the status (B1).** A cancel, a shipment or a call outcome that read the order before a line edit is refused with 409 `ORDER_STALE`, instead of releasing or selling the old quantities. This is the same optimistic check the line and detail edits already used. Waiting on a row lock instead is proposal 3, not built.
- **The failed-login count is atomic (B3).** Every wrong password sent at the same time counts; the reset of an expired lock happens once. The password change shares the login limiter (B6).
- **Owner recovery turns 2FA fully off (B4).** It clears the key, `totpEnabledAt` and the last step, like a manager's reset. The logic lives in `prisma/lib/recover-owner.ts`, so it is tested.
- **« Stock bas » is decided before paging (B2).** The same rule as the stock page (`availableOf`, the décant pool), so the product list, its pages and the dashboard card agree.
- **The cache never keeps data loaded before a clear (B7).** The POS search list now uses the same cache (P1).
- **The 5xx log line names the endpoint with its values masked (B9, owner Q2).** The path is logged with every segment that is not a plain word replaced by `:x` (`/api/v1/admin/blacklist/:x`). Express has already lost the route pattern by the time the handler runs.
- **Removed (owner Q1):** `PATCH /admin/delivery/:code` and `POST /admin/delivery/bulk`, which no page called. The bulk route also clamped a negative fee to 0, against D-093. The fee table saves through `PUT /admin/delivery` only (D-092).
- **New migration `20261214090000_audit_indexes` (owner Q3):** indexes `orders(status, deliveredAt)` and `stock_movements(createdAt)`.
- **Smaller API changes:**
  - `IMPORT_PARTIAL` names its cause (message and `params.reason`), and a database refusal there is 409, not 500.
  - Field errors carry `params.exclusive` for excluded bounds.
  - `DISCOUNT_OVER` and the décant refusals use `fieldError` (top-level code = the field code, path `body.…`).
  - The unused `orderSchema.locale` is gone; Zod strips the field the client still sends.
- **Not changed:**
  - the pg « client.query() while already executing » warning, which comes from Prisma 7.10's interpreter (TASKS);
  - the 14 free-text refusals and the `details` alias (already tracked, D-094).

## D-096 — Security audit: rotated Cloudinary secret, vendeur order scope, open orders per connection, append-only backups (2026-12-14)
- **Context:** the owner's security brief. Audit: `docs/audits/security-2026-12.md` (S1–S17, owner answers Q1–Q7). The owner approved step 2 as planned in §6, S14 included.
- **S1 (critical, the repo is public):** the real Cloudinary key and secret had been in `server/.env.example` since 871368c. The file now holds empty values, and `env.test.ts` fails if a secret or a credentialed `cloudinary://` line comes back, comments included. **The owner rotates the key** (TASKS). The git history is not rewritten (owner Q1): the old key is dead once rotated.
- **S4:** a vendeur sees web orders and **their own** till sales only. This applies to the list, its status counts, the detail, the other orders and phone history in it, and every move. Another seller's till sale is a 404. Vendeurs keep all web orders (owner Q7).
- **S2:** at most **5 open (« Nouvelle ») web orders per connection** (the HMAC'd IP), on top of 3 per phone per hour. The 6th is 429 `TOO_MANY_REQUESTS`. Every 429 now carries `Retry-After` (600 s when the limiter set none). Confirming or cancelling an order frees a place. The seed default for auto-release is now **2 days** (owner Q2); existing databases keep their value until changed in Réglages.
- **S3:** `backup.sh` uses `rclone copy --immutable`, never `sync`. The B2 key on the server cannot delete (owner Q3, Backblaze B2). Retention is a bucket lifecycle rule (DEPLOYMENT §8).
- **S11:** only the super-admin resets an **admin's** password or 2FA (403 `CREDENTIALS_SUPER_ADMIN`; owner Q6). Admins still reset vendeurs. The user sheet locks the field and hides the button for them.
- **S5:** with `NODE_ENV=production`, the api refuses to start without `HOST` and `INTERNAL_API_KEY`. Staging on Render sets `HOST=0.0.0.0` (TEST_DEPLOYMENT).
- **S6:** a listing whose query string the api refuses (`?sort=x`, `?page=0`) is shown without the refused filters (or with its bare scope), never as a 500.
- **S7:** tracking looks the order up by number **and** phone in one query, so a wrong phone costs the same as a wrong number.
- **S8:** the last order in sessionStorage (name, phone, address for the PDF) carries `savedAt` and is forgotten after 1 hour.
- **S13:** « Déconnecter partout » writes an `auth.logout_all` row with the number of sessions ended. Call attempts are unchanged: they keep who and when in their own table.
- **S14:** the admin uploads product photos one request each, so the 6 MB nginx cap holds. A refused photo no longer takes the others with it. nginx stays at 6 MB.
- **Not changed:**
  - S9, the dev-only `effect` advisory through the Prisma CLI: waits for Prisma (owner Q4);
  - S10, `TOTP_REQUIRED` stays as it is (owner Q5);
  - the CSP, with no new origin and no `unsafe-inline`;
  - no new dependency, no schema change.
- **Step 3 (owner pick P4):** a secret scan of every tracked file runs in `pnpm check` (`server/src/test/secret-scan.ts`). P1, P2, P3 and P5 stay proposals (audit §10).
- **Step 4:** the re-run found `?gender=x` and `?pageSize=500` on `/parfums` still answering 500. The listing loader now keeps only what the route itself sets (`pageSize`, and the gender, category, brand or décant scope from the path) when the api refuses a filter. `pageSize` is never read from the address. SECURITY.md §1, §2 and §4 are corrected (DOMPurify, 20 orders per hour, the api's X-Frame-Options, re-encoding on delivery, TOTP for every account) and have a §3 row.


## D-097 — i18n and RTL: phrases that agree in Arabic, French no-break spaces at load, clean commune names (2026-12-14)
- **Context:** the owner's i18n/RTL brief. Audit: `docs/audits/i18n-rtl-2026-12.md` (I1–I16, rewrites R1–R33 and F1–F3). The owner approved every rewrite. Q1–Q4 got no wording proposal, so they stay as they were: « عينة », « امير للعطور », « ماركة » / « علامة », concentrations transliterated in the admin. For Q5, commune 16 is named « تنركوك », like its daira (« زاوية دباغ » is the commune's seat).
- **Gender listings (I1):** no more « عطور {{gender}} ». `listing.titleGender` and `search.scopeGender` have one phrase per gender (« عطور رجالية », « العطور النسائية », « عطور للجنسين »). « مختلط » became « للجنسين » on the storefront, as in the admin. The field label keeps the interpolated singular (« ابحث عن عطر رجالي »), which agrees.
- **Delivery delays (I2):** `deliveryDays(t, min, max)` (`lib/i18n/translate.ts`) serves the product page, the Aide table, checkout, confirmation, tracking and the PDF. `delay.exact` agrees with the maximum (« يوم واحد », « يومين », « 3 أيام », « 12 يوماً »). `delay.range` agrees with the minimum (« من يوم إلى يومين », « من يومين إلى 4 أيام », « من 3 إلى 6 أيام »). `_zero` gives the same day in both languages, and min = max shows one figure. Both ends agree, which goes one step past R4's « من {{min}} … » for min = 2. The helper takes i18next's `t`, which picks the forms. Three Arabic range forms are left out because i18next falls back to `_other` and they read exactly as it; the plural test lists that exception by name.
- **Language switch (I3):** the header link keeps the query (`?q`, filters, page, `?v`). hreflang and canonical stay without it.
- **French spacing (I4):** `frenchDict()` (`lib/i18n/french.ts`) applies `frenchSpaces` once, when the French storefront tree, the French admin and the French PDF strings load. The JSON files keep ordinary spaces.
- **Communes (I5):** 40 Arabic names (39 cleanups plus commune 16) lose tatweel, Arabic presentation forms and double spaces; the PDF font subsets don't contain those glyphs. Seeds can't fix existing rows (`createMany … skipDuplicates`), so migration `20261214180000_commune_arabic_names` rewrites each row only if it still holds the seeded value. It is data only, with no schema change. A seeds test now refuses tatweel, presentation forms and stray spaces in any Arabic seed field.
- **Admin (I6, I8):**
  - Arabic counts keep D-054's « label: n » pattern (R20–R26). D-054 stands: no i18next plural sets in the admin. A test allows only `_one` / `_zero` beside the general key.
  - Three server refusals get stable codes, each translated in the admin: `INSPIRED_BY_NOT_ALLOWED`, `INSPIRED_BY_SELF`, and `ATTRIBUTE_SINGLE` with the attribute's name.
  - `errors.BAD_REQUEST` covers the remaining 400s.
- **Not done: I9** (the root error page in the Arabic admin). The admin layout already has its own error page in the admin language (`pages/admin/layout.tsx`). The root page only covers login and the French-only print views. Its few bytes on every storefront page did not fit the budget.
- **Arabic letter-spacing (I11):** `.btn-primary` has none under `:lang(ar)` (DESIGN §3).
- **Dictionary hygiene (I12):**
  - 9 dead storefront keys and 28 dead admin keys removed;
  - the storefront, admin and PDF tests fail on any key the code never names;
  - the storefront test checks that every French string loads with no-break spaces.
- **JS budget:** the Arabic product page measures 171.985 KB (HEAD: 171.865), under 172 KB. Most of the 0.12 KB comes from the delay helper, the approved Arabic wording and the switch keeping the query.
- **Step 4 (re-run):**
  - the Arabic admin walk (17 pages × 1280 and 360) found one more bidi slip: the call tab's place line glued the wilaya number to the customer's Latin address. It is now a `<Num>` like everywhere else;
  - Arabic `Intl` dates (« 2026/12/14 12:40. » on screen) are correct and stay as they are;
  - DESIGN §3 has the D-097 wording rules.
- **Step 3:** five proposals (audit §9, P1–P5). None is built until the owner picks; P4 needs a dev dependency.

## D-098 — i18n guards: lint and CSS test for physical direction, a tested glossary, « Sans arabe » in the admin, a FR/AR walk, Arabic folding (2026-12-14)
- **Context:** step 3 of the i18n/RTL brief. The owner picked all five proposals (audit §9) and gave the OK for `playwright-core`, which was already a direct dev dependency of the client. Details and proof: audit §11.
- **P1:** physical left/right classes are a lint error in `client/src`, and physical CSS properties fail `src/styles/rtl.test.ts`. The spinner uses `border-e-transparent`. AGENTS rule 5 points to both.
- **P2:** `docs/GLOSSARY.md` is the reference for words. The retired Arabic words are refused by the storefront and admin dictionary tests; the list is in `client/src/lib/i18n/glossary.test-util.ts`, and both change together.
- **P3:** « Sans arabe » means a customer-facing text the Arabic site would show in French.
  - **Products** (server rule `lib/arabic-gaps.ts`): a name with French words and no Arabic name, or a French description with no Arabic one. Brand-style names (« Aventus », « Gold Edition ») are not flagged.
  - **Categories, brands, attributes and notes** (admin, `noArabic`): the Arabic field is empty or copies the French.
  - **Where it shows:** a filter (`?arabic=missing`), a badge, and a dashboard line for online products. Admin only; no storefront JS, no migration.
- **P4:** `pnpm --filter client i18n:walk` repeats the audit's step-4 checks against a running stack. It is run by hand, not in `pnpm check`, because it needs a stack with data.
- **P5:** search folding covers Persian and Maghreb letters and Arabic-Indic digits. Customer names and addresses are stored without tatweel or presentation forms (`plainArabic`, shared with the client).

## D-099 — SEO: meta built on the server, one address per page, one Offer per size, thin pages out of the index (2026-12-14)
- **Context:** the owner's SEO brief. Audit: `docs/audits/seo-2026-12.md` (G1–G21; answers Q1–Q5 in §5; step-2 status in §7).
- **Meta in the loaders:** titles, descriptions, Open Graph, hreflang and JSON-LD of the public pages (home, listings, /decants, /marques, products, CMS) are built in each route's loader by `lib/seo.server.ts`, which runs on the server only. `meta` returns `loaderData.meta`. Pages without data (cart, checkout, tracking, favourites, errors) keep their small `pageTitle` + `noindex`. The SEO-only wording (audit §4.3) lives in that module, not in the shared dictionaries. Effect: the Arabic product page is 1.66 KB lighter (170.327 KB).
- **One address per page:** a path with uppercase letters or a trailing slash answers 301 to the lowercase path without the slash, in one hop with the query kept (request middleware, `lib/canonical-path.ts`). A slug the api refuses (400) is a 404. `/parfums?decant=1` → 301 `/decants`. `?page=N` alone is its own canonical.
- **Products:** title ≤ 60 (concentration dropped when the name holds it, then size, then brand). Description: the text cut at a word, then « Dès {prix} · Paiement à la livraison, livraison dans les 69 wilayas. » (and the Arabic). One `Offer` per size with `sku`, `gtin13` (a global EAN-13 only; in-store 2… codes and other restricted ranges are never sent), availability from `available` (the décant pool, D-082), condition and seller. Still no AggregateRating or Review (D-012).
- **Thin pages:** rayon and brand pages with fewer than `INDEX_MIN_PRODUCTS` (3) products online are `noindex,follow` and out of the sitemap (owner Q4); they come back on their own.
- **Previews:** the default share picture is `og-image.jpg`; `og:image:width/height/alt` and `og:locale:alternate` on every page; one `og:type`.
- **Local SEO:** Store JSON-LD reads locality and region from the commune and wilaya in Réglages and the postcode from the address (the commune list's `postCode` is the ONS number), adds `priceRange`, and is also on /page/contact. No street address (owner Q1).
- **Arabic brand names (extends D-088, owner Q2):** the Arabic name appears in the Arabic `<title>` and description of the brand page and in /ar/marques's title, never on the page itself.
- **Admin:** SEO title / description in the brand sheet; all SEO counters at 60 / 155.
- **Home H1:** the slogan stays (owner Q3).

## D-100 — SEO follow-ups: scent-family pages, product share cards, house and inspiration rails, image names, Organization (2026-12-14)
- **Context:** step 3 of the SEO brief. The owner picked all five proposals (audit §8). Details and proof: audit §10.
- **Scent families (P1):**
  - `/parfums/famille/<slug>` (+ `/ar`) is the listing scoped to one family. Its H1 is « Famille olfactive : {label} » / « العائلة العطرية: {label} ». Like rayons and brands, it is indexed and in the sitemap from 3 products (`INDEX_MIN_PRODUCTS`, D-099).
  - Home tiles and product chips link there. Filtered `?famille=` URLs stay noindex filters.
- **Share card (P2):** a product's Cloudinary photo is shared as a 1200×630 JPEG card with the bottle padded on the page ground (#f8f2ee).
- **Rails (P3):**
  - « Autres parfums {marque} » with a link to the brand page;
  - « Parfums inspirés de {nom} » when catalogue products name this one as their original.
- **Images (P4):**
  - product uploads are named after the slug;
  - new photos get a « {Marque} {Nom} » alt, plus the Arabic one when the product has an Arabic name;
  - the admin shows the shop's fallback alt as placeholder;
  - the sitemap lists every product photo.
- **Identity (P5):** home JSON-LD adds `Organization` (PNG logo `/icon-512.png`, profiles, contact) and `WebSite` (with the Arabic name).
- **Not changed:** no new dependency; no migration. Storefront JS +0.17 KB (Arabic product page 170.492 KB).

## D-101 — Accessibility: WCAG 2.2 AA, names from visible text, one-key shortcuts that can be turned off (2026-12-14)
- **Context:** step 2 of the accessibility brief (`docs/audits/accessibility-2026-12.md`, A1–A17). The owner approved the Arabic cart wording (A5) and a deeper hero scrim (A11).
- **Target:** WCAG **2.2 AA** (PRODUCT.md updated from 2.1).
- **Names come from what is shown (2.5.3).** A control whose text is visible has no `aria-label` that replaces it. The extra words go in an `sr-only` span after the visible text:
  - the admin language button: « العربية — Afficher l’administration en arabe »;
  - the attribute « +n » chip;
  - the image drop zone (named by its own title and rules).

  The Arabic cart name keeps the figure for every count: `nav.cartCount_one` / `_two` read « السلة، عدد المنتجات: {{count}} » (D-054 neutral pattern); a test checks every count.
- **Keyboard:**
  - the home « Nos parfums » tabs follow the tabs pattern: one tab stop; ← → mirrored in Arabic, Home and End move and select; the panel is labelled by its tab;
  - the dashboard wilaya table's scroller is a focusable, labelled region.
- **One-key shortcuts (2.1.4):** « ? », « / » and the till's « P » can be turned off per device in « Mon compte » → « Clavier » (`amir-admin:single-keys`). They are on by default. F2, F9, Ctrl + Entrée and Ctrl + B keep working.
- **Language of parts (3.1.2):** when an Arabic page shows a French name or description because the Arabic is empty, that text carries `lang="fr"` (`langOf()` in `useLocale` and `useAdminI18n`). Applies to cards, the product title and description, cart and checkout lines, and the admin product list. Brand and perfume names are proper names and stay unmarked when they have no fallback.
- **Forms:**
  - « Les champs marqués * sont obligatoires. » / « الحقول التي تحمل * إجبارية. » (`RequiredNote`) on checkout, tracking, admin login, the product editor and its size sheet;
  - the admin login no longer disables « Se connecter » or « Vérifier »: a press names the missing field and focuses it (D-092).
- **Session (2.2.1), no warning built:** every role can read orders, so the admin polls every 30 s while visible and that keeps the session alive. The 12 h idle limit only ends a session hidden or closed for 12 h, and the re-sign-in dialog over the form keeps every input (D-092). A warning would only show in a hidden tab.
- **PDF:**
  - the Arabic text layer maps lam-alef ligatures in reading order, so copied and read-aloud text is right (`fixLigatureText`);
  - viewers show the title (`DisplayDocTitle`);
  - still untagged (pdf-lib), by choice.
- **Other:**
  - a high return rate says « élevé » / « مرتفع » beside the red;
  - login and print views have a `<main>`;
  - the card « Inspiré de » line is no longer clamped (1.4.12).
- **Hero (A11):** the wide scrim is deeper (76 % → 60 % at 40 % → transparent at 70 %, was 72 / 52 / 66). The title's worst pixel is now ≥ 3.16:1 at every measured size (was 2.83).
- **Not changed:** no new dependency (an axe check in `pnpm check` would need `axe-core` as a dev dependency; not added); no migration. Storefront JS: Arabic product page 170.492 → 170.587 KB (budget 172).
