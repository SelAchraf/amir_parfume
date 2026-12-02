# Security

Built in from Phase 2. Every phase's definition of done includes "no unguarded route, no client-trusted price".

## 1. Threat model

| Asset | Threat | Main controls |
|---|---|---|
| Admin accounts | credential stuffing, brute force, session theft | argon2id, lockout and IP rate limit, httpOnly + Secure + SameSite=Strict cookie, rotation on login, optional TOTP for super-admin, logout everywhere |
| Role boundaries | a vendeur reaching admin data or another vendeur's sales | deny-by-default `requirePermission()` on every admin route; ownership filter in services; role-bypass tests for every route |
| Prices and totals | tampered cart or fee in the request | server recomputes subtotal, delivery fee and discount from the DB; client amounts are ignored |
| Stock | fake orders draining stock | reservation with auto-release (D-009), phone validation, per-IP and per-phone rate limits, duplicate detection, blacklist, honeypot |
| Customer PII (name, phone, address) | leakage through logs, enumeration through tracking | PII never logged (logger redaction); tracking needs order number **and** phone; generic errors |
| CMS content | stored XSS | sanitize-html allow-list on write and DOMPurify on render; strict CSP |
| Uploads | malicious files, SSRF | admin-only, 5 MB, MIME + magic-byte check, signed Cloudinary upload, re-encoded; never served by the API |
| Infrastructure | server compromise, data loss | UFW 22/80/443, SSH keys only + fail2ban, unattended-upgrades, least-privilege DB user, encrypted off-server backups with tested restore |

## 2. Checklist (enforced in code review and the phase DoD)

**Auth & sessions**
- [x] argon2id (memory ≥ 19 MiB, t = 2) · lockout after 5 failures for 15 min · login rate limit 10 per 15 min per IP
- [x] Opaque token; DB stores only its HMAC-SHA256 hash · 12 h idle / 7 d absolute expiry · hourly sweep · rotate on login; sessions revoked on privilege change (D-028)
- [x] CSRF double-submit token on POST/PUT/PATCH/DELETE + Origin allow-list
- [x] Owner-recovery CLI (`pnpm --filter server user:recover`) works only from the server shell; it also resets 2FA
- [x] Optional TOTP 2FA for every staff account (D-049): RFC 6238, key AES-256-GCM sealed at rest, ±1 step, a code is never accepted twice, wrong codes count toward the lockout, turning it off needs password + code, a manager can reset it (audited)

**Authorization**
- [x] Every `/api/v1/admin/*` route declares a permission. A test enumerates the router and fails on any route without one.
- [x] Role matrix (D-015) is covered by tests: each role gets 403 where it should (catalog, users, audit, uploads, orders, stock, delivery, settings, pages, POS)
- [x] Vendeur queries are scoped to their own sales (`sellerId = self`) for « Ventes du jour », tickets and the dashboard (D-043, D-044); tested
- [x] Cost prices: not tracked (D-015), so nothing to hide

**Input / output**
- [x] Zod schemas on params, query and body for every route; unknown keys stripped
- [x] Prisma only. Raw SQL only through `$queryRaw` tagged templates (the one `$executeRawUnsafe` is the test-DB truncate helper, table names from `pg_tables`)
- [x] Rich text sanitized before storing (`lib/html.ts` in the pages schema) and again when rendering (`sanitize-html` in the CMS loader, server-side only)
- [x] Error handler returns generic messages with a request id; no stack traces in production

**HTTP**
- [x] API (helmet): CSP `default-src 'none'; frame-ancestors 'none'` (JSON only). Web app (`entry.server.tsx`, production only, D-048): `default-src 'self'; script-src 'self' 'nonce-…'` (per request, no `unsafe-inline`); `style-src 'self' 'unsafe-inline'; img-src 'self' https://res.cloudinary.com data:; frame-src https://www.google.com` (Maps embed on Contact); `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`; no pixel domains (D-012). Verified in a browser: no violation on storefront (FR + AR) and admin pages
- [x] HSTS (1 year, includeSubDomains; web app only over https) · nosniff · Referrer-Policy strict-origin-when-cross-origin · Permissions-Policy: camera, mic and geolocation off (web app also payment, usb) · COOP same-origin · X-Frame-Options DENY
- [x] CORS allow-list from env · JSON body limit 100 kb · `trust proxy` = 1 (nginx)

**Checkout abuse**
- [x] Algerian mobile validation `^0[567]\d{8}$` (normalized to +213)
- [x] Rate limit: 5 orders per hour per IP, 3 per hour per phone · same phone + same items within 30 min → flagged duplicate · blacklist → generic refusal
- [x] Honeypot field + minimum fill time (3 s)
- [x] Tracking: 10 lookups per 15 min per IP; needs number + phone

**Secrets & ops**
- [x] `config/env.ts` validates every variable at boot · `.env*` git-ignored, `.env.example` committed
- [x] `pnpm audit --prod` inside `pnpm check` · Renovate · Node LTS pinned in `.nvmrc`
- [x] Audit log for price, stock, status, role and settings changes (who, what, before → after, when); readable in « Journal d’activité » (Phase 7)

## 3. OWASP Top 10 review log

| Date | Phase | Reviewer | Result |
|---|---|---|---|
| 2026-12-02 | 8 | Claude (owner to confirm) | Checklist §2 verified item by item against the code; web-app CSP/headers added (D-048); optional TOTP 2FA (D-049). Open: shared SSR rate-limit IP (TASKS, Phase 9). Full OWASP pass before the staging deploy (Phase 9) |

**Uploads (Phase 3):** admin-only (`catalog:write`), 5 MB, 10 files, image MIME types only, magic-byte check, signed Cloudinary upload; never served by the API (D-030).
