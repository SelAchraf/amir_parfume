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
- [x] Owner-recovery CLI (`pnpm --filter server user:recover`) works only from the server shell

**Authorization**
- [x] Every `/api/v1/admin/*` route declares a permission. A test enumerates the router and fails on any route without one.
- [x] Role matrix (D-015) is covered by tests: each role gets 403 where it should (catalog, users, audit, uploads, orders, stock, delivery, settings, pages, POS)
- [x] Vendeur queries are scoped to their own sales (`sellerId = self`) for « Ventes du jour », tickets and the dashboard (D-043, D-044); tested
- [ ] Cost prices: not tracked (D-015), so nothing to hide

**Input / output**
- [x] Zod schemas on params, query and body for every route; unknown keys stripped
- [ ] Prisma only. Raw SQL only through `$queryRaw` tagged templates.
- [ ] Rich text sanitized before storing and again when rendering
- [x] Error handler returns generic messages with a request id; no stack traces in production

**HTTP**
- [ ] helmet: CSP `default-src 'self'; img-src 'self' https://res.cloudinary.com data:; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src https://www.google.com` (Maps embed on Contact); no pixel domains (D-012)
- [ ] HSTS (1 year, includeSubDomains) · nosniff · Referrer-Policy strict-origin-when-cross-origin · Permissions-Policy: camera, mic and geolocation off
- [ ] CORS allow-list from env · JSON body limit 100 kb · `trust proxy` = 1 (nginx)

**Checkout abuse**
- [ ] Algerian mobile validation `^0[567]\d{8}$` (normalized to +213)
- [ ] Rate limit: 5 orders per hour per IP, 3 per hour per phone · same phone + same items within 30 min → flagged duplicate · blacklist → generic refusal
- [ ] Honeypot field + minimum fill time (3 s)
- [ ] Tracking: 10 lookups per 15 min per IP; needs number + phone

**Secrets & ops**
- [ ] `config/env.ts` validates every variable at boot · `.env*` git-ignored, `.env.example` committed
- [ ] `pnpm audit --prod` inside `pnpm check` · Renovate · Node LTS pinned in `.nvmrc`
- [ ] Audit log for price, stock, status, role and settings changes (who, what, before → after, when)

## 3. OWASP Top 10 review log

| Date | Phase | Reviewer | Result |
|---|---|---|---|
| — | — | — | First review before the staging deploy (Phase 9) and after each later phase |

**Uploads (Phase 3):** admin-only (`catalog:write`), 5 MB, 10 files, image MIME types only, magic-byte check, signed Cloudinary upload; never served by the API (D-030).
