# Security

Built in from Phase 2. Every phase's definition of done includes "no unguarded route, no client-trusted price".

## 1. Threat model

| Asset | Threat | Main controls |
|---|---|---|
| Admin accounts | credential stuffing, brute force, session theft | argon2id, lockout and IP rate limit, httpOnly + Secure + SameSite=Strict cookie, rotation on login, optional TOTP for every staff account (D-049), logout everywhere (audited); only the super-admin resets an admin's password or 2FA (D-096) |
| Role boundaries | a vendeur reaching admin data or another vendeur's sales | deny-by-default `requirePermission()` on every admin route; ownership filter in services (a vendeur sees web orders and only their own till sales, D-096); role-bypass tests for every route |
| Prices and totals | tampered cart or fee in the request | server recomputes subtotal, delivery fee and discount from the DB; client amounts are ignored |
| Stock | fake orders draining stock | reservation with auto-release (D-009, 2 days for new databases), phone validation, per-IP and per-phone rate limits, at most 5 open web orders per connection (D-096), duplicate detection, blacklist, honeypot |
| Customer PII (name, phone, address) | leakage through logs, enumeration through tracking, a shared phone | PII never logged (logger redaction); tracking needs order number **and** phone; generic errors; « Se souvenir de moi » (D-093) is opt-in, keeps name, phone, wilaya and commune in that browser's localStorage only (never the address, never on the server), and « Ce n'est pas moi » erases it; the checkout draft is sessionStorage (this tab); the last order (number, phone, name, address for the PDF) stays in this tab for 1 hour only (D-096) |
| CMS content | stored XSS | sanitize-html allow-list on write and again on render (server-side, in the CMS loader); strict CSP |
| Uploads | malicious files, SSRF | admin-only, 5 MB, MIME + magic-byte check, signed Cloudinary upload; Cloudinary keeps the original and re-encodes on delivery (`f_auto,q_auto`); never served by the API |
| Infrastructure | server compromise, data loss | UFW 22/80/443, SSH keys only + fail2ban, unattended-upgrades, least-privilege DB user, encrypted off-server backups the server cannot delete (`rclone copy`, B2 key without delete, D-096); a real restore test is an owner item (TASKS) |

## 2. Checklist (enforced in code review and the phase DoD)

**Auth & sessions**
- [x] argon2id (memory ≥ 19 MiB, t = 2) · lockout after 5 failures for 15 min, counted atomically so attempts sent at the same time all count (server audit B3) · login rate limit 10 per 15 min per IP, shared by every route that checks a password (login, password change, 2FA setup and disable)
- [x] Opaque token; DB stores only its HMAC-SHA256 hash · 12 h idle / 7 d absolute expiry · hourly sweep · rotate on login; sessions revoked on privilege change (D-028)
- [x] CSRF double-submit token on POST/PUT/PATCH/DELETE + Origin allow-list. A mismatch answers 403 `CSRF` (not `FORBIDDEN`); the admin client retries it once, reading the cookie again (D-092)
- [x] Session lost during an admin write: the client opens a sign-in dialog for **the same username** (never another account) and sends the write again once signed in. The normal login route, rate limit, lockout and TOTP apply (D-092)
- [x] Owner-recovery CLI (`pnpm --filter server user:recover`) works only from the server shell; it also turns 2FA fully off, so it can be enrolled again (server audit B4)
- [x] Optional TOTP 2FA for every staff account (D-049): RFC 6238, key AES-256-GCM sealed at rest, ±1 step, a code is never accepted twice, wrong codes count toward the lockout, turning it off needs password + code, a manager can reset it (audited)
- [x] Only the super-admin resets an admin's password or 2FA (403 `CREDENTIALS_SUPER_ADMIN`); admins still reset vendeurs (D-096) · « Déconnecter partout » writes an `auth.logout_all` audit row

**Authorization**
- [x] Every `/api/v1/admin/*` route declares a permission. A test enumerates the router and fails on any route without one.
- [x] Role matrix (D-015) is covered by tests: each role gets 403 where it should (catalog, users, audit, uploads, orders, stock, delivery, settings, pages, POS)
- [x] Vendeur queries are scoped to their own sales (`sellerId = self`) for « Ventes du jour », tickets and the dashboard (D-043, D-044), and for till sales in the orders list, counts, detail and moves (another seller's sale is 404; web orders stay visible, D-096); tested
- [x] Cost prices: not tracked (D-015), so nothing to hide

**Input / output**
- [x] Zod schemas on params, query and body for every route; unknown keys stripped
- [x] Prisma only. Raw SQL only through `$queryRaw` tagged templates (the one `$executeRawUnsafe` is the test-DB truncate helper, table names from `pg_tables`)
- [x] Rich text sanitized before storing (`lib/html.ts` in the pages schema) and again when rendering (`sanitize-html` in the CMS loader, server-side only)
- [x] Error handler returns generic messages with a request id; no stack traces in production

**HTTP**
- [x] API (helmet): CSP `default-src 'none'; frame-ancestors 'none'` (JSON only). Web app (`entry.server.tsx`, production only, D-048): `default-src 'self'; script-src 'self' 'nonce-…'` (per request, no `unsafe-inline`); `style-src 'self' 'unsafe-inline'; img-src 'self' https://res.cloudinary.com data:; frame-src https://www.google.com` (Maps embed on Contact); `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`; no pixel domains (D-012). Verified in a browser: no violation on storefront (FR + AR) and admin pages
- [x] HSTS (1 year, includeSubDomains; web app only over https) · nosniff · Referrer-Policy strict-origin-when-cross-origin · Permissions-Policy: camera, mic and geolocation off (web app also payment, usb) · COOP same-origin · X-Frame-Options DENY on the web app (the api sends helmet's SAMEORIGIN; its CSP `frame-ancestors 'none'` takes precedence in browsers)
- [x] CORS allow-list from env · JSON body limit 100 kb · `trust proxy` = `TRUST_PROXY` (1 = nginx) · api and web listen on 127.0.0.1 in production; with `NODE_ENV=production` the api refuses to start without `HOST` and `INTERNAL_API_KEY` (D-096)
- [x] SSR calls name the visitor with `X-Visitor-IP`, honoured only with the shared `INTERNAL_API_KEY`; nginx strips both headers from outside requests (D-050)

**Checkout abuse**
- [x] Algerian mobile validation `^0[567]\d{8}$` (normalized to +213)
- [x] Rate limit: 20 orders per hour per IP (D-092, CGNAT), 3 per hour per phone, at most 5 open (« Nouvelle ») web orders per connection (D-096) · every 429 carries `Retry-After` · same phone + same items within 30 min → flagged duplicate · blacklist → generic refusal
- [x] Honeypot field + minimum fill time (3 s)
- [x] Tracking: 10 lookups per 15 min per IP; needs number + phone, looked up together in one query (a wrong phone costs the same as a wrong number, D-096); `POST`, so the phone never sits in a URL

**Secrets & ops**
- [x] `config/env.ts` validates every variable at boot · `.env*` git-ignored, `.env.example` committed with empty secrets · `pnpm check` scans every tracked file for credentials (`server/src/test/secret-scan.ts`, D-096) · the Cloudinary key once committed (S1) is rotated by the owner (TASKS)
- [x] `pnpm audit --prod` inside `pnpm check` · Renovate (3-day release age) · pnpm `minimumReleaseAge` 1 day · install scripts only for the allow-listed packages · `--frozen-lockfile` on release · Node LTS pinned in `.nvmrc`
- [x] Logs: nginx access log without query strings; the web's per-request log discarded; failed sign-ins logged (`auth.login_failed`: reason, account id, IP; never the typed username)
- [x] Audit log for price, stock, status, role and settings changes (who, what, before → after, when); readable in « Journal d’activité » (Phase 7)

## 3. OWASP Top 10 review log

| Date | Phase | Reviewer | Result |
|---|---|---|---|
| 2026-12-02 | 8 | Claude (owner to confirm) | Checklist §2 verified item by item against the code; web-app CSP/headers added (D-048); optional TOTP 2FA (D-049). Open: shared SSR rate-limit IP (TASKS, Phase 9). Full OWASP pass before the staging deploy (Phase 9) |
| 2026-12-02 | 9 | Claude (owner to confirm) | OWASP Top 10:2025 pass, see §4. Fixed: shared SSR rate-limit IP (D-050), phone in tracking URLs (now POST), phones in access logs (query strings dropped), failed sign-ins not logged, api listening on all interfaces, no release-age guard for dependencies, `X-Robots-Tag` missing on staging. Deploy config rehearsed (DEPLOYMENT.md). Open: run on the real VPS, external TLS and header scan once the domain exists |
| 2026-12-14 | 9 | Claude (owner to confirm) | Security audit (`docs/audits/security-2026-12.md`, S1–S17, D-096): checklist re-verified against the code and attacked on a local production build with demo data. **Fixed:** a real Cloudinary key in `.env.example` (S1, critical; owner rotates), vendeurs reading other sellers' till sales (S4), stock and décant pools drained by one connection (S2), backups deletable from the server (S3), admin-to-admin credential resets (S11), production env without `HOST` / `INTERNAL_API_KEY` (S5), 500 on refused listing filters (S6), tracking timing (S7), last order kept in the tab (S8), logout-all unaudited (S13), multi-photo uploads over nginx's 6 MB (S14). Added: secret scan in `pnpm check` (P4). Re-run on the scratch stack after the fixes: all hold, role matrix 76 routes with 0 anomalies. Open (owner): Cloudinary rotation, GitHub push protection, B2 key, real restore test, nginx on the VPS, external TLS and header scan, strong unique production secrets |

**Uploads (Phase 3):** admin-only (`catalog:write`), 5 MB, 10 files, image MIME types only, magic-byte check, signed Cloudinary upload; never served by the API (D-030). The same middleware guards product images, category images, brand logos and note images (`POST /admin/catalog/notes/:id/image`, D-056); each upload and removal is audited.

**Product import file (D-062):** `POST /admin/stock/import` (`catalog:write`; the admin page is `/admin/produits/importer`, D-064), one file, 1 MB: `.xlsx` (declared xlsx/zip type and zip magic bytes) or `.csv` (text, no NUL byte). The xlsx reader inflates only the workbook, its relationships, shared strings and one sheet, with declared-size caps (24 MB a part, 48 MB total) against zip bombs; it uses no XML parser (no DTD, no entity expansion) and reads cell values, never formulas. The model download (`GET /admin/stock/import/template`) needs the same permission. The error report (`POST /admin/stock/import/report`, D-093) takes the same upload through the same checks, runs a dry run (nothing written, so no audit row) and sends the file back with an « erreur » column; text cells go through `neutralizeFormula`, so a cell starting with `=` cannot become a formula.

## 4. OWASP Top 10:2025 pass (Phase 9, before staging; updated 2026-12-14)

| # | Risk | Where it stands |
|---|---|---|
| A01 | Broken access control | Deny by default with `requirePermission()` on every admin route, an unguarded-route detector test, the role matrix and vendeur ownership tests. Public tracking needs the number + phone. Admin pages are client-only and hold no data without the api. No open redirect (no `?next=` parameter). CORS allow-list with credentials. **2026-12-14 (D-096):** vendeurs no longer read other sellers' till sales; only the super-admin resets an admin's credentials. |
| A02 | Security misconfiguration | Env validated at boot. Generic errors with a request id. `x-powered-by` off on both processes. CSP, HSTS and frame denial verified through nginx. No source maps in the client build. Staging is `noindex` by header and robots. **Fixed:** the api listened on all interfaces (now `HOST=127.0.0.1`); `X-Robots-Tag` was promised but not sent on staging. **2026-12-14 (D-096):** a real Cloudinary secret had been committed in `.env.example` (removed, owner rotates; a secret scan of every tracked file now runs in `pnpm check`); production refuses to start without `HOST` and `INTERNAL_API_KEY`. |
| A03 | Software supply chain | Lockfile, `--frozen-lockfile` on release, install scripts allow-listed, `pnpm audit --prod` in `pnpm check`, Renovate with vulnerability alerts. **Added:** pnpm `minimumReleaseAge` (1 day) and Renovate `minimumReleaseAge` (3 days). 2026-12-14: prod audit clean; one dev-only advisory (`effect` through the Prisma CLI) waits for Prisma (owner). |
| A04 | Cryptographic failures | argon2id. Session tokens stored as HMAC hashes. TOTP keys AES-256-GCM. TLS 1.2+ only. Cookies `Secure` + `HttpOnly` + `SameSite=Strict` in production. Backups encrypted with `age`, private key kept off the server. |
| A05 | Injection | Zod on every input. Prisma, with raw SQL only in tagged templates. CMS HTML sanitized on write and on render. JSON-LD escaped by React Router (`<` → `\u003c`). The only `dangerouslySetInnerHTML` uses are sanitized CMS HTML and our own dictionary. Order exports (CSV and XLSX, D-066) put a `'` before text starting with `= + - @`, tab or CR (`neutralizeFormula`); XLSX text is stored as shared strings, and the only formulas are the server's own SUBTOTAL totals. |
| A06 | Insecure design | Server-side prices, fees and totals. Atomic stock reservation with auto-release. Order limits (qty 1–10, at most 20 lines, 20 per hour per IP since D-092 (was 5, CGNAT), 3 per phone), honeypot, fill time, duplicate flag, blacklist. A resend of the same order (same phone, items and IP within 2 min) returns the first order instead of creating a second (D-092). **Fixed:** shared SSR rate-limit bucket (D-050). **2026-12-14 (D-096):** at most 5 open web orders per connection, so one source cannot hold a stock or décant pool; tracking looks up number and phone together. |
| A07 | Authentication failures | Lockout after 5 failures plus 10 per 15 min per IP (api) and 10/min (nginx). Same message for an unknown user. Dummy hash for constant time. Optional TOTP with replay protection. Sessions rotated on login and revoked on privilege change. fail2ban on repeated refusals. |
| A08 | Software or data integrity | Releases built from a git commit (`REVISION` file) with the frozen lockfile. Uploads magic-byte checked; Cloudinary keeps the original and re-encodes on delivery (`f_auto,q_auto`). Off-server backups are copied, never synced, with a key that cannot delete (D-096). No deserialisation of untrusted data beyond JSON. Audit log for price, stock, status, role and settings changes. |
| A09 | Logging and alerting failures | Audit log readable in « Journal d'activité ». **Fixed:** failed sign-ins were invisible until a lock (now `auth.login_failed`); phone numbers could reach the nginx and web logs through URLs (tracking now POST, query strings dropped). fail2ban acts on the access log. **D-094:** every response carries a request id (made by nginx, passed through web and api, shown on error pages). Each 5xx writes one structured line (`requestId`, method, route pattern, status, code, user id; no request values, no PII), outages are logged once per 10 s, and a crash outside a request writes one fatal line before the restart. Alerting on these lines is an owner choice (TASKS). **2026-12-14:** « Déconnecter partout » is audited (`auth.logout_all`). |
| A10 | Mishandling of exceptional conditions | Express 5 sends async errors to the generic handler. Permission checks fail closed. Checkout runs in a transaction. The health check covers the database, and a failed release health check rolls back automatically. An SSR api timeout (10 s) becomes an error page, not a hang. systemd restarts a crashed process. **D-094:** every error goes through one mapper (`lib/error-map.ts`), so database, parser and constraint errors get their own status and code and never leak internals. A hung database answers 503 within 5 s (pool, statement and transaction timeouts), and `/health` answers within 2 s. Graceful SIGTERM. Order writes are idempotent (`orders.idempotencyKey`), so retries and double taps never duplicate a sale. Multi-step writes (change, redirect and audit) share one transaction. Uploads are cleaned up if the database write fails. Stored client data that is invalid is dropped, not rendered. Auth and blacklist wording stays generic. The CSP is unchanged. **2026-12-14:** a listing whose filters the api refuses is shown without them, never as a 500 (D-096). |
