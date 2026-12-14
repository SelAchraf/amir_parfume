# Security audit, 2026-12-14 (owner brief, step 1: verify and test only)

Scope: the whole app (server, client, config, dependencies, `deploy/`). Every claim in `docs/SECURITY.md` §1, §2 and §4 was checked against today's code, and the local stack was attacked with demo data. **No code was changed in this step.** Earlier findings are referenced, not redone: forms (FM1–FM24), error handling (E1–E20), server (B1–B13, R1–R4), slop audits (D-076 to D-079).

## 1. Method and corrections

**Stack under test.** Everything ran on this machine, against demo data, with no traffic to production, Cloudinary, Google or any other third party:
- production builds (`pnpm --filter server build`, `pnpm --filter client build`);
- the api from `dist/` on 127.0.0.1:4500 with `NODE_ENV=production`, `TRUST_PROXY=1`, an `INTERNAL_API_KEY` and Cloudinary **blanked** (uploads stop at 503 `UPLOAD_UNAVAILABLE`, so nothing left the machine);
- the web on :3500 (`react-router-serve`);
- a small node proxy on :8080 standing in for nginx: one origin, `X-Forwarded-For` / `X-Real-IP` overwritten, `X-Visitor-IP` / `X-Internal-Key` stripped (D-050);
- scratch database `amir_security_check`: `migrate deploy`, then the seed with `SEED_DEMO=true` (5 `demo.*` accounts, 40 orders).

The attack scripts were node scripts (`fetch`) plus headless Chrome (playwright-core, system Chrome) for XSS, CSP and the PDF. The scratch servers were stopped and the database dropped at the end. The rate limits were checked only up to the first 429.

**Corrections to the brief (the docs win):**
1. The storefront budget is **172 KB gzip**, not 170 KB (owner, 2026-12-13, AGENTS.md rule 7, D-094). Nothing in this step touches the bundle.
2. AGENTS.md rule 7 and the stack line no longer say « LazyMotion + m ». They already say CSS plus `motion/mini` (D-047, D-091).
3. `docs/design/slop-audit-2026-12/` no longer exists. The slop findings live in D-076 to D-079 (as the earlier audits noted).
4. The `/security-review` command reviews a branch diff. This repo had a clean tree, and `origin/HEAD` does not resolve, so it could not run. The review was done by hand, following this brief.
5. D-080 stores more than the order number in sessionStorage: `amir.lastOrder` holds the number, phone, **name and address** (for the PDF's customer block). See finding S8.

## 2. Drift: SECURITY.md item by item

Status: **true** (proved by code or a request) · **drifted** (the code or the doc moved) · **not covered** (no control or no test behind the claim).

### §1 Threat model

| Item | Status | Evidence |
|---|---|---|
| Admin accounts: argon2id, lockout + IP limit, httpOnly + Secure + SameSite=Strict, rotation, TOTP, logout everywhere | true | `lib/password.ts:4` (m 19 MiB, t 2). Live: 5 failures lock; 6 parallel failures lock (B3 holds); production cookies are `__Host-amir_sid; HttpOnly; Secure; SameSite=Strict`; the old cookie is dead after a new login; `logout-all` kills the other devices |
| Role boundaries: deny by default, ownership filter, role tests | **drifted** | All 76 admin routes are guarded (live matrix below). But a vendeur reads other sellers' till sales through `/admin/orders` (S4) |
| Prices and totals recomputed | true | Live: a checkout with `unitPriceDa: 1, totalDa: 1, discountDa: 99999, status: LIVREE, source: BOUTIQUE` → 201 at the real price (26 900 DA). A POS sale with `unitPriceDa: 1, totalDa: 1, sellerId: other` → 5 000 DA, seller = self |
| Stock: reservation, auto-release, limits, duplicate, blacklist, honeypot | **not covered** for draining | Each control works (below), but 9 orders from one IP with invented phones held a whole décant pool (S2) |
| Customer PII: never logged, tracking needs number + phone, remember-me opt-in, draft in sessionStorage | true, with S7 and S8 | Logs scanned after every test: no phone, name, address, typed username or password. Tracking: wrong phone = same 404 as a missing number. A small timing gap (S7); the last order stays in sessionStorage (S8) |
| CMS: sanitize-html on write and « DOMPurify on render »; strict CSP | **drifted (doc)** | No DOMPurify in the project. Render-side sanitizing is `sanitize-html` in the CMS loader, server-side (`client/src/pages/cms.tsx:15-35`). Behaviour is right (scripts, handlers, `javascript:` / `data:` links, `<iframe>`, `<style>` all dropped on write, live) |
| Uploads: admin-only, 5 MB, MIME + magic bytes, signed upload, « re-encoded », never served by the api | true (wording) | Live: SVG, fake PNG, 6 MB, 11 files all refused. Cloudinary stores the original; it is re-encoded **on delivery** (`f_auto,q_auto`, `lib/image.ts:68`). The admin thumbnail shows the original URL (`image-manager.tsx:114`) inside an `<img>`, so a polyglot cannot run |
| Infrastructure: UFW, SSH keys, fail2ban, unattended-upgrades, least-privilege DB user, encrypted off-server backups | true, with S3 | `provision.sh:49-64`, `:74`. Backups are encrypted, but the server holds the credentials that can delete the off-server copies (S3) |

### §2 Checklist

| Item | Status | Evidence |
|---|---|---|
| argon2id m ≥ 19 MiB, t = 2 · lockout 5 / 15 min, atomic | true | `password.ts:4`; live parallel test locked the account |
| Login limit 10 / 15 min per IP, shared by login, password change, 2FA setup and disable | true | `rate-limit.ts:15`; `auth.routes.ts`. Live: 12 wrong current passwords → 10 × 400, then 429 (B6 holds) |
| Opaque token, HMAC-SHA256 in DB · 12 h idle / 7 d absolute · hourly sweep · rotation · revoked on privilege change | true | `tokens.ts`, `auth.ts:15-16`, `server.ts:13`. Live (timestamps moved in the DB): idle 11 h 59 → 200, 12 h 01 → 401; past the absolute expiry → 401. Role change, password reset, deactivation each → 401 at once |
| CSRF double submit + Origin allow-list; 403 `CSRF` | true | Live: every one of the 50 admin write routes without the token → 403 `CSRF`; multipart without the token → 403 `CSRF`; foreign `Origin` and `Origin: null` → 403. Requests without `Origin` pass by design (no browser cookies) |
| Re-sign-in for the same username only | true | Unchanged since D-092 (client); not retested |
| Recovery CLI from the server shell only, turns 2FA off | true | No HTTP route (`POST /auth/recover` 404, `/admin/users/recover` 401); `prisma/lib/recover-owner.ts` |
| TOTP: RFC 6238, AES-256-GCM, ±1 step, no replay, wrong codes count, off needs password + code, manager reset | true | `totp.ts:95`. Live: the same code twice → `TOTP_INVALID`; disable without the password → 400; a reset by the super-admin → 204, audited |
| Every admin route declares a permission; test walks the router | true | 76 routes enumerated from the built router; live matrix: no session → 401 on all 76 |
| Role matrix covered by tests | true | Live: vendeur 403 on every route outside its 7 permissions, never 401/403 inside them |
| Vendeur scoped to own sales for « Ventes du jour », tickets, dashboard | true as worded, **drifted** in spirit | Those three are scoped (`pos.service.ts:154`, `:179`; `dashboard.service.ts:28`). The orders list and detail are not (S4) |
| Cost prices not tracked | true | No cost field in the schema |
| Zod everywhere; unknown keys stripped | true | `validate.ts`; only the listing query has a `catchall`, for attribute filters, each value ≤ 400 characters. Mass-assignment sends (role, price, total, sellerId, status, openMl, reservedMl) changed nothing |
| Prisma only; raw SQL as tagged templates; one `$executeRawUnsafe` (test truncate) | true | grep: every `$queryRaw` / `$executeRaw` is a tagged template; `test/db.ts:9` is the only unsafe call |
| Rich text sanitized on write and on render | true | See §1 (DOMPurify wording) |
| Generic errors with a request id, no stack in production | true | The 500 page from S6 holds « Une erreur est survenue » and a reference, no stack |
| API CSP `default-src 'none'; frame-ancestors 'none'`; web CSP with nonce, no `unsafe-inline` script, Maps frame, no pixel domains | true | Headers on `/`, `/ar`, product, admin, login, both print views, the ticket, 404 and 500: one CSP each, with a nonce. Browser walk of 32 storefront pages (30 plus the confirmation with its PDF, FR and AR) and 40 admin pages (FR and AR): **0 violations, 0 inline scripts without a nonce** |
| HSTS · nosniff · Referrer-Policy · Permissions-Policy · COOP · X-Frame-Options DENY | **drifted (doc)** | All present on the web pages. The api sends `X-Frame-Options: SAMEORIGIN` (helmet default), not DENY; its CSP `frame-ancestors 'none'` wins in browsers, so no risk. HSTS is sent only over https (not testable here) |
| CORS allow-list · JSON 100 kb · trust proxy · api and web on 127.0.0.1 in production | true, with S5 | `app.ts:14,34,35`; preflight from a foreign origin gets no `Access-Control-Allow-Origin`. Loopback binding comes from systemd (`amir-api.service`, `amir-web.service`), not from the env check (S5) |
| `X-Visitor-IP` only with the key; nginx strips both | true | Live: rotating `X-Forwarded-For`, `X-Visitor-IP` alone, `X-Visitor-IP` + the real key through the proxy, and a wrong key direct: all in one rate-limit bucket |
| Algerian mobile validation, normalized to +213 | true | Arabic-Indic, Persian digits, `+213`, `00213`, spaces and brackets all normalize (live) |
| « Rate limit: **5** orders per hour per IP, 3 per phone · duplicate · blacklist » | **drifted (doc)** | The IP limit is **20 / h** since D-092 (§4 A06 already says so). Live: 4th order on one phone from 4 IPs → 429; the blacklist refused all 6 spellings of a blocked number |
| Honeypot + 3 s | true (weak by design) | Live: honeypot → 422, `elapsedMs: 100` → 422. `elapsedMs` is sent by the client, so a script just sends 5000 (it stops only naive bots) |
| Tracking: 10 / 15 min per IP; number + phone; POST | true | Live: 11th guess from one IP → 429 |
| `config/env.ts` validates · `.env*` ignored · **`.env.example` committed** | **drifted** | `server/.env.example:30-32` holds a real Cloudinary key and secret, in git history since 871368c (2026-12-07) and on `origin/main` (S1) |
| `pnpm audit --prod` in check · Renovate 3 days · pnpm 1 day · install scripts allow-listed · frozen lockfile · Node pinned in `.nvmrc` | true, with S9 | `package.json` check; `renovate.json`; `pnpm-workspace.yaml` (`allowBuilds`: argon2, esbuild, prisma, @prisma/engines, and those are the only 4 packages with install scripts); `release.sh:50`. `pnpm audit --prod`: clean; with dev deps: 1 high (S9). `.nvmrc` says `24` (major only); the exact version (24.23.0) is pinned by `devEngines` and the lockfile, with checksums |
| Logs: nginx without query strings; web per-request log discarded; `auth.login_failed` without the username | true | `amir.conf` `log_format amir` uses `$uri`; `amir-web.service` `StandardOutput=null`. Live: 18 `login failed` lines, each with reason, account id and IP only |
| Audit log for price, stock, status, role, settings | true, with S13 | Every write made during the tests left its row (16 kinds). Not audited: « Déconnecter partout » and call attempts (S13) |
| Product import file (D-062, D-093) | true | Live: CSV with a NUL, CSV named `.xlsx`, a 300 MB-sheet zip bomb → refused; an xlsx with a DTD and an external entity → read as text, entity never expanded; 80 000 rows → capped at 1 000; 900 000 columns → « Fichier vide » in 51 ms; the report endpoint the same. The api stayed healthy (RSS 368 MB) |

### §4 OWASP Top 10:2025

| # | Status | Evidence |
|---|---|---|
| A01 | **drifted** | S4 (vendeur reads others' till sales). « No open redirect »: true (no `next=` / `returnTo` in the admin login or layout) |
| A02 | **drifted** | S1 (secret in the repo), S5 (production env check). `x-powered-by` absent on both processes; no source maps (`find client/build server/dist -name '*.map'`: 0; no `sourceMappingURL`) |
| A03 | true, with S9 | See §2 |
| A04 | true | argon2id, HMAC tokens, AES-256-GCM, TLS 1.2+ (`amir-tls.conf`), `__Host-` cookies |
| A05 | true | Stored XSS: payloads in product (FR/AR names, descriptions, « Inspiré de », SEO), category, brand, note, CMS page, announcement, store name and address, user name, order name / address / note, call note, POS customer name: **none ran** on the 72 pages walked, print views and the ticket included. Reflected: `q`, `sort`, `page`, `brand`, attribute filters, `priceMin`, a 404 path: none ran (but S6). JSON-LD: every block parses, no raw `</script>`. `javascript:` / `data:` links in settings → 400 `URL_HTTPS`. Exports: every payload cell starts with `'` in CSV and XLSX; the only formulas are the server's SUBTOTALs. Filenames are fixed (`commandes-YYYY-MM-DD.csv`) |
| A06 | **not covered** | S2 (stock and décant ml held by fake orders) |
| A07 | true, with S10, S11, S17 | Same message and same time for an unknown user (30 ms both, after the first call warms the dummy hash) |
| A08 | true, with S3 | PDF built in the browser has no `/JavaScript`, `/OpenAction`, `/AA`, `/Launch`, `/URI`, `/AcroForm` |
| A09 | true, with S13 | |
| A10 | true, with S6 | |

## 3. What was tested, in short

| Area | Result |
|---|---|
| Authorization: 76 admin routes × no session / vendeur / admin, plus each write without CSRF | no anomaly |
| IDOR | **S4**; the receipt route refuses (403). Users: an ADMIN cannot edit the SUPER_ADMIN (403) nor create one (403). A vendeur's `PATCH /auth/profile {role}` is stripped |
| Tracking | number + wrong phone = missing number (404, same text); 10 / 15 min; timing gap **S7** |
| Mass assignment (checkout, POS, order edit, profile, product variants) | stripped or recomputed |
| Auth and sessions | lockout, B3, B6, rotation, revocation, idle and absolute expiry, logout everywhere, TOTP replay, 2FA off rules, no recovery route, cookie flags |
| CSRF / CORS | all writes, multipart and import included; `text/plain` bodies never parse |
| XSS / injection | none ran; S6 found on the way |
| CSP and headers | 0 violations; api X-Frame-Options wording |
| Uploads and import | all refused or bounded |
| Checkout abuse | money, quantities (0, −1, 11, 1.5, 1e9, « 2 »), 21 lines, merged lines capped at 10, honeypot, fill time, per-phone and per-IP limits, spoofing, blacklist variants, **S2** |
| SSRF | none: the only server-side fetch is `scripts/fetch-catalog-images.ts`, run by the owner, with URLs from a repo file. SSR calls encode slugs (`services/store.ts:62-66`) and stay on `API_INTERNAL_URL` |
| Secrets in the repo and its history | **S1** (the only real secret; the other hits are docs and code) |
| Logs during all of the above | no PII |
| Supply chain | **S9** (dev only) |
| Deploy files (read, not run) | **S3**, S14 |

## 4. Findings

Severity: **critical** (exploitable now, high impact) · **high** · **medium** · **low** · **nit**, with the reason. OWASP Top 10:2025 category.

| ID | Area | OWASP | Issue | How to reproduce locally | Severity (why) | Fix |
|---|---|---|---|---|---|---|
| S1 | Config, repo | A02 | `server/.env.example:30-32` holds the real Cloudinary cloud name, API key and **API secret** (identical to the dev `.env`), committed in 871368c (2026-12-07) and pushed to `origin/main` on GitHub. Lines 39 and 46 hold the dev super-admin and demo password. With the secret, anyone can upload, overwrite or delete every picture in that Cloudinary account and run up its usage | `git log -p -S CLOUDINARY_API_SECRET -- server/.env.example`; `git branch -r --contains 871368c` → `origin/main` | **high**; **critical** if the GitHub repo is public (not checked here: no `gh`). A live credential, already off the machine, valid until rotated | **Owner:** rotate the Cloudinary API secret now (Cloudinary console → API Keys: new key, disable the old one), put the new one in the dev `.env` and later `.env.api`, and look at the account's media and usage since 2026-12-07. **Step 2:** placeholders in `.env.example` (no real values), plus a test in `pnpm check` that fails when `.env.example` carries a value for a secret key. A history rewrite (`git filter-repo` + force push) is the owner's choice; it does not replace rotation. Never reuse the dev passwords anywhere |
| S2 | Checkout, stock | A06 | Unconfirmed web orders hold stock and décant ml for `autoReleaseUnconfirmedDays` (3 in the seed). The limits allow 20 orders / h per IP and 3 / h per phone, and any valid mobile number is accepted, so one IP holds up to 20 × 20 lines × 10 units an hour. The fill-time check is client-asserted | 9 orders from one visitor IP, invented phones, 1 décant each: the 10 ml décant went from 9 available to **0**; the 10th → 409 `OUT_OF_STOCK`. The bottle shows « épuisé » to real shoppers until staff cancel each order | **medium**: no data loss and staff can cancel, but a cheap, repeatable way to make products unsellable for days; scales with IPs | Tighten what exists, no new mechanism: (a) at most **N unconfirmed web orders per visitor IP at a time** (`ipHash`, status `NOUVELLE`), e.g. 5, answered with the existing 429 `TOO_MANY_ORDERS`; (b) the owner may lower `autoReleaseUnconfirmedDays` to 1. Regression test: the (N+1)th open order from one IP → 429, a confirmed one frees a slot. **Owner question Q2** (N, CGNAT) |
| S3 | Deploy, backups | A08 | `backup.sh:49` runs `rclone sync` with remote credentials kept on the server (`RCLONE_CONFIG` in `/srv/amir/shared`). Anyone who takes the server, or a bad prune, can delete or replace the off-server copies too, so the « encrypted off-server backups » do not survive a compromise | Read the script; a `sync` mirrors deletions to the remote | **medium**: needs a server compromise first, but then both the data and every backup are gone (ransomware case) | Deploy files only: `rclone copy` (never deletes remotely) with a **remote key that cannot delete** (Backblaze B2 application key without `deleteFiles`, or object lock / versioning), and retention by the bucket's lifecycle rule instead of local pruning. DEPLOYMENT.md §8 updated. Not testable here (no remote); a shellcheck run and a dry run against a local remote |
| S4 | Orders | A01 | A vendeur (`orders:read`) lists every till sale with `/admin/orders?source=BOUTIQUE` and opens any of them (`GET /admin/orders/:id`): seller, totals, discount, and the POS customer's name and phone. The receipt route for the same sale refuses (403, `pos.service.ts:179`), and SECURITY.md §1 names « another vendeur's sales » as a threat | Signed in as `demo.yanis` (vendeur): `/admin/orders?source=BOUTIQUE` → 200, 10 sales; detail of a sale by Sabrina → 200 | **medium**: insider only, but it breaks a stated boundary and the two routes disagree | In `orders.list` / `detail` (and the `otherOrders` / `phoneHistory` parts of the detail): an actor without `orders:write` sees BOUTIQUE orders only where `sellerId = self`; web orders unchanged (vendeurs confirm calls, D-015). Role-matrix cases: vendeur → own sale 200, other's sale 404, list total excludes others |
| S5 | Config | A02 | In production the env check does not require `HOST` or `INTERNAL_API_KEY` (`env.ts:18`, `:22`). systemd sets `HOST`, but if the api is started any other way it listens on every interface with `TRUST_PROXY=1`, and a forged `X-Forwarded-For` then picks its own rate-limit bucket (shown live on :4500 directly). Without the key, every shopper shares one browse bucket again (D-050 undone silently) | Start the api without `HOST`, send `X-Forwarded-For: 203.0.113.n` straight to it: a fresh `ratelimit` remaining on each call | **low**: the shipped units set `HOST`, and UFW closes 4000; this guards against a hand-started or misconfigured process | `superRefine`: `NODE_ENV=production` requires `HOST` and `INTERNAL_API_KEY`. Test in `env.test.ts` |
| S6 | Storefront SSR | A10 | Listing parameters the api refuses (`sort`, `page`, `pageSize`, `priceMin`, `gender` out of range or not a number) turn into a **500** page and one error log line with a stack each | `curl -o /dev/null -w '%{http_code}' 'localhost:8080/parfums?page=0'` → 500 (also `?sort=x`, `?priceMin=x`, `?gender=x`, `?page=99999`); `web.log` gets `render failed … HTTP 400` | **low**: no leak (the page is the generic one with a reference), but anyone can fill the error log and any future alerting with fake 500s, and a mistyped link shows « Une erreur est survenue » | The listing loader treats the api's 400 as « bad filters »: drop the refused parameters and render (or redirect to) the clean listing; a 400 is never a 500. Test: `/parfums?page=0` → 200 or 3xx, no `render failed` |
| S7 | Tracking | A07 | For a wrong phone, an existing order number costs one larger query (lines, photos, events) before the 404; a missing number does not. Median 4.1 ms against 2.4 ms over 40 runs each | Track the same real number with a wrong phone vs `AP-2026-0900xx` | **low**: numbers are sequential, so existence says little beyond volume; the phone stays unguessable at 10 tries / 15 min | Look up by number **and** `phoneNormalized` in one query (`findFirst`), so both misses take the same path. Test: wrong phone still 404 with the same body |
| S8 | Storefront, PII | A04 / privacy | `amir.lastOrder` in sessionStorage keeps the name, phone and address after checkout and is never removed (`checkout.tsx:244`; nothing calls `removeItem`). sessionStorage lives as long as the tab, and browsers that restore tabs restore it too | Place an order, close and restore the tab, read `sessionStorage["amir.lastOrder"]` | **low**: same device and same tab only; a shared phone or a shop tablet is the case that matters | Store `savedAt`; ignore and remove after 1 h (the confirmation and PDF are used right after ordering). Client test: older than 1 h → null and removed |
| S9 | Supply chain | A03 | `pnpm audit` with dev dependencies: 1 high, `effect` 3.20.0 (ReDoS in `Schema.TemplateLiteral`, GHSA-7589-6fvf-x4pw), pulled by the Prisma CLI's config loader. `pnpm audit --prod` is clean | `pnpm audit` | **low**: build-time only, never fed outside input | `pnpm.overrides` (`effect: ^3.22.1`) or wait for the Prisma release that bumps it. Changing resolution needs a `pnpm install` (careful with running dev servers): **owner question Q4** |
| S10 | Auth | A07 | A right password without a code answers `TOTP_REQUIRED`, a wrong one `INVALID_CREDENTIALS`: for a 2FA account the form confirms that a guessed password is right, and that answer costs nothing toward the lockout | Live: `demo.sabrina` with 2FA, right password, no code → `TOTP_REQUIRED` | **low**: the attacker still needs the code; the per-IP limit and lockout still slow guessing. A known trade-off of D-049 | Owner choice (Q5): keep, or always show the code field and answer one generic error until both are right |
| S11 | Users | A01 | An ADMIN can reset another ADMIN's password and 2FA (`canManageRole`, `roles.ts:43`) and then sign in as them | Live: `PATCH /admin/users/:id {password}` on a peer admin → 200 | **low** (by design, D-015): insider; every step is audited | Owner choice (Q6): password and 2FA resets of an ADMIN reserved to the SUPER_ADMIN |
| S12 | Orders, privacy | A01 / A09 | Vendeurs can page through every web order's name, phone and address (100 per page, 300 requests / min), and reads are not audited. Exports are admin-only and audited (D-066) | `/admin/orders?pageSize=100&page=n` as a vendeur | **low** (by design: vendeurs call customers, D-015) | Owner choice (Q7): leave, or limit vendeurs to orders still to confirm (`NOUVELLE`, `CONFIRMEE`), which is what the call work needs |
| S13 | Audit | A09 | « Déconnecter partout » and call attempts write no audit row. Call attempts keep who and when in their own table; logout everywhere leaves no trace | Use both, then `/admin/activite` | **nit** | `auth.logout_all` audit row (with the count and IP). Call attempts: no change |
| S14 | Deploy, nginx | — | nginx caps bodies at 6 MB (`amir.conf:54`), but the admin sends every dropped photo in **one** request (`services/admin.ts:250`, api limit 10 × 5 MB). Two 4 MB photos dropped together get a 413 in production only | Not reproducible without nginx (read) | **nit** (functional, not a security gap) | The admin sends one request per photo (no api change; also gives a per-photo failure). nginx stays at 6 MB |
| S15 | Docs | — | Drift in SECURITY.md: DOMPurify (§1), « 5 orders per hour » (§2), api X-Frame-Options DENY (§2), « re-encoded » uploads (§1, A08) | §2 above | **nit** | Correct the wording in step 4 |
| S16 | Privacy | A09 / privacy | No retention rule: orders keep name, phone and address for ever; `orders.ipHash`, audit-log IPs and session IPs / user agents are kept (sessions until the sweep, the rest for ever); journald keeps login IPs 30 days. Algerian law 18-07 (context, not legal advice) expects data kept no longer than its purpose and a declaration to the ANPDP | Read the schema and `server.ts` jobs | **info** | Step 3 proposal (retention rule) |
| S17 | Auth | A07 | Anyone who knows a username can lock it for 15 min (5 wrong passwords, from several IPs). The seeded owner login is `super-admin`, an obvious guess | Live: `demo.lina` locked by 5 tries | **info** (accepted trade-off of a lockout) | Owner: choose a non-obvious username for the real super-admin (`Mon compte` lets the super-admin rename it) |

**Checked and fine** (no finding): user enumeration by message or time; session fixation; CSRF on multipart and the import; CORS; `Origin: null`; GET routes that change state (none, apart from the export's own audit row and the session touch); `$queryRaw` use; Content-Disposition filenames; SVG and polyglot uploads; xlsx zip bomb and entities; SSRF; JSON-LD; open redirect; source maps; stack traces; `x-powered-by`; PII in logs; the PDF; price, fee and total tampering; quantities; the blacklist with every phone spelling; header spoofing through the proxy.

## 5. Earlier audits: still fixed?

| Audit | Checked live this time | Result |
|---|---|---|
| Server B3 (parallel wrong passwords) | 6 parallel failures, then the right password | locked: still fixed |
| Server B6 (password change limit) | 12 wrong current passwords from one IP | 429 from the 11th: still fixed |
| Server B4 (recovery turns 2FA off) | code read (`recover-owner.ts`) | still fixed |
| Server R1 / R2 (audit rows) | not exercised (photos need Cloudinary) | — |
| Error E8 / E19 (error mapping, no internals) | every refusal above came back with a code, French text and a request id; no regex, no Zod English | still fixed |
| Error E13 (request id) | every response carried `X-Request-Id` | still fixed |
| Error E2 (idempotent checkout) | not exercised again | — |
| Forms FM (Arabic digits, phone rules) | Arabic-Indic and Persian digits, `+213`, `00213` normalized at checkout and in the blacklist | still fixed |

## 6. Step 2 plan (after approval)

Critical and high first, each with a regression test that fails before the fix:
1. **S1:** placeholders in `.env.example`; a test that fails on a real value. The rotation itself is the owner's (Cloudinary console).
2. **S4:** vendeur scope on the orders list and detail; role-matrix cases.
3. **S2:** open unconfirmed orders per IP (N from Q2); checkout test.
4. **S3:** `backup.sh` with `rclone copy` and a no-delete key; DEPLOYMENT.md §8.
5. **S5, S6, S7, S8, S13:** each with its test.
6. **S9, S10, S11, S12, S14:** only as the owner answers Q4–Q7 (and S14 if approved).

No new runtime dependency, no CSP change, no migration expected (S2 reads `orders.ipHash`, which exists and is indexed by phone only; at today's volume the count is cheap, and an index would be a new migration: owner's call if wanted).

## 7. Questions for the owner

1. **S1:** is the GitHub repository public? Either way, please rotate the Cloudinary secret. Should step 2 also rewrite git history (a force push you would run), or is rotation enough?
2. **S2:** how many unconfirmed web orders may one connection hold at a time? 5 is proposed (a family or office behind one IP rarely has more than a few calls waiting). And may `autoReleaseUnconfirmedDays` go from 3 to 1?
3. **S3:** which off-server target will you use (Backblaze B2 or Google Drive)? B2 supports a key that cannot delete; Google Drive does not, so it would need a different setup.
4. **S9:** override `effect` now (one `pnpm install`), or wait for Prisma?
5. **S10:** keep « TOTP_REQUIRED » after a right password, or one generic error until both are right?
6. **S11:** should resetting an ADMIN's password or 2FA be reserved to the SUPER_ADMIN?
7. **S12:** should vendeurs see only orders still to confirm?

## 8. Not exercised

- nginx itself (not installed here): the proxy stand-in copies its header rules, but not `limit_req`, the 6 MB limit or fail2ban. The VPS check stays an owner item.
- TLS and HSTS (no https locally); the external TLS and header scan waits for the domain.
- Cloudinary: no upload or delete was sent (rules of engagement), so the signed upload, re-encoding and the photo audit rows were read, not run.
- The real backup and restore (no `age`, no remote here).
- Load beyond the first 429 of each limit.
- A real phone or browser with restored tabs (S8 reasoned from browser behaviour).
- Whether the GitHub repository is public.
- The import with a zip that lies about its sizes (the earlier server audit read fflate's behaviour; not crafted).

### Owner answers (2026-12-14)

| Q | Answer |
|---|---|
| Q1 (S1) | The repository is **public** (needed for the Render, Supabase and Vercel test deploys; private once on the VPS), so S1 is **critical**. Rotation only: the owner creates a new Cloudinary key and disables the old one. No history rewrite. |
| Q2 (S2) | At most **5** unconfirmed web orders per visitor IP at a time. `autoReleaseUnconfirmedDays` goes from 3 to **2**. |
| Q3 (S3) | Backblaze B2: `rclone copy` with a key that cannot delete, retention by the bucket's lifecycle rule. |
| Q4 (S9) | Wait for Prisma's update (no override). |
| Q5 (S10) | Keep « TOTP_REQUIRED » as it is. |
| Q6 (S11) | Resetting an ADMIN's password or 2FA is reserved to the SUPER_ADMIN. |
| Q7 (S12) | Vendeurs keep seeing all web orders (S4 still hides other sellers' till sales). |

Step 2 approved as planned in §6, S14 included.

## 9. Step 2 status (2026-12-14)

Each fix has a regression test, run red before the fix (for the right reason) and green after.

| Finding | Fix | Test (red, then green) |
|---|---|---|
| S1 critical | `.env.example`: empty Cloudinary values, `SEED_DEMO=false`, password lines commented out. **Rotation is the owner's** (TASKS) | `config/env.test.ts` « .env.example »: 5 red against the old file |
| S4 high | `orders.service` `visibleTo()`: a vendeur's list, counts, detail, other orders, phone history and moves see web orders and their own till sales; another seller's sale is 404 | `orders.test.ts` « a vendeur sees only their own till sales » (2) |
| S2 high | 5 open web orders per connection (`ipHash`), 429 with `Retry-After`; seed auto-release 2 days | `store.test.ts` « open orders per connection » |
| S3 medium | `backup.sh`: `rclone copy --immutable`; DEPLOYMENT §8: B2 key without `deleteFiles`, lifecycle retention | `bash -n` only (no rclone, age or B2 here) |
| S11 medium | only the super-admin resets an admin's password or 2FA (`CREDENTIALS_SUPER_ADMIN`); the user sheet locks the field for others | `users.test.ts` « only the super-admin resets an admin's credentials » (2) |
| S5 low | production requires `HOST` and `INTERNAL_API_KEY`; TEST_DEPLOYMENT: `HOST=0.0.0.0` on Render | `env.test.ts` « requires HOST and INTERNAL_API_KEY in production » |
| S6 low | the listing loader drops the filters a 400 names (or keeps the bare scope) and asks again | `listing.test.ts` (2) |
| S7 low | `track` looks up number and phone in one query | `store.test.ts` « never echoes the phone » (wrong phone loads nothing) |
| S8 low | `amir.lastOrder` carries `savedAt`, forgotten after 1 h | `last-order.test.ts` (2) |
| S13 nit | `auth.logout_all` audit row with the count (FR + AR label) | `auth.test.ts` « logout everywhere is audited » |
| S14 nit | the admin sends one request per photo (`uploadEach`) | `upload-each.test.ts` (2) |

Not changed, per the owner's answers: S9 (Q4), S10 (Q5), S12 (Q7). S15–S17 were informational (S17's `.env.example` comment is in). Decision: D-096.

## 10. Step 3: proposals (not built; owner picks)

Five at most, from what steps 1 and 2 found. None needs a migration, a new dependency, a new CSP origin or storefront JS.

| # | Proposal | Why (evidence) | Cost and impact |
|---|---|---|---|
| P1 | **Make the S2 cap visible and adjustable.** Log each refusal as `checkout.open_cap` (a short hash prefix, no PII). Move the 5 into Réglages (`orders.openOrdersPerConnection`, 0 = off) | D-092 raised the hourly limit from 5 to 20 because mobile carriers put many shoppers behind one address (CGNAT). If calls lag and orders wait in « Nouvelle », the cap of 5 can refuse real customers on the same carrier address. Today nobody would know | Small. Settings are JSON rows (no migration). One field in Réglages (FR + AR). Tests: the log event, the setting, 0 = off |
| P2 | **Require 2FA for admins and the super-admin.** After a password-only login, the session can only open « Mon compte » enrolment until 2FA is on. Vendeurs stay optional; `user:recover` unchanged | 2FA is optional for every account (D-049). Admin accounts can change prices, users and settings, and export every customer's name, phone and address. S11 closed one takeover path; a guessed or reused password is the remaining one | Medium. Changes D-049. Server guard plus a client redirect; admin code only. Role-matrix tests for the "enrol first" state |
| P3 | **Active sessions in « Mon compte ».** List each signed-in device (browser from the user agent, masked IP, last seen), with « Déconnecter » per session, audited | « Déconnecter partout » exists, but nobody can see a stolen session. `sessions` already stores `ip` and `userAgent` | Medium. Two routes (list, revoke own), a section in « Mon compte » (FR + AR, RTL). Tests: you only see and revoke your own |
| P4 | **Secret guard on the whole repo.** Extend the S1 test into a scan of `git ls-files` for credential shapes: `cloudinary://` with a secret, a Postgres URL with a password, private keys, a tracked `.env`. **Owner:** turn on GitHub secret scanning and push protection (free on public repos) | S1 stayed a week on a public repo, and only `.env.example` is guarded today | Small. One test in `pnpm check`, no dependency. GitHub settings are yours |
| P5 | **CSP violation reports.** `report-to` a same-origin `/api/v1/csp-report`: rate-limited, 8 KB body cap. Each report is logged as a warning with the directive and the blocked host only | Step 1 found 0 violations on 72 pages, locally. In production a report is the first sign of an injected script or a page the CSP breaks, and today it goes nowhere | Small. A header change and one public route (limiter, Zod). No new origin, no client JS. Tests: accepted shape, size cap, limiter |

My order if you want fewer: **P4, then P1, P2, P5, P3.** P4 and P1 are small and follow straight from S1 and S2. P2 has the biggest effect on risk, but it changes how admins sign in.

**Owner picks (2026-12-14):** P4 only; P3 not now; P1, P2 and P5 not picked.

**P4 built:**
- `server/src/test/secret-scan.ts` scans every file in `git ls-files` (part of `pnpm check`). It flags:
  - a tracked `.env` file;
  - a private key;
  - a secret variable with a value;
  - a Cloudinary URL with a secret;
  - a database URL with a password.
- Let through: placeholders, the local dev database (`amir_dev`) and short test fakes. A hit names the file, the line and the kind, never the value.
- Run against `server/.env.example` as committed in 871368c, it flags the Cloudinary key and secret, and also the local database password, `SUPERADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` in that old file. Those are local values, but they are public in the history: never reuse them.

## 11. Step 4: re-run after the fixes (2026-12-14)

Same setup as step 1:
- production builds of the working tree, the api on :4500 (`NODE_ENV=production`, Cloudinary blanked), the web on :3500, the nginx stand-in proxy on :8080;
- a fresh scratch database with demo data, dropped at the end.

| Finding | Step 1 | Re-run |
|---|---|---|
| S4 | `demo.yanis` read every till sale and another seller's sale in detail | List: 3 of 10 sales, exactly his own (checked against the database). Another seller's sale: **404** |
| S11 | not tested live (read in code) | `demo.nadia` → another admin: password **403** and 2FA reset **403** (`CREDENTIALS_SUPER_ADMIN`). Editing a vendeur: 200 |
| S2 | 9 orders from one IP emptied a décant pool | Seven orders from one connection, invented phones: `201 ×5`, then **429** `TOO_MANY_REQUESTS` with `Retry-After: 600`. Another connection still orders (201) |
| S7 | median 4.1 ms (right number, wrong phone) vs 2.4 ms (unknown number) | **3.59 ms vs 3.52 ms** (40 interleaved runs each); right phone 200, wrong phone 404, unknown number 404 |
| S13 | no trace of « Déconnecter partout » | 200 `{revoked: 4}` and an `auth.logout_all` row with the count and the IP |
| S5 | the api started without `HOST` and took forged `X-Forwarded-For` | With `NODE_ENV=production` and no `HOST`, the api stops at boot with `Invalid environment` |
| S6 | `?page=0`, `?sort=x`, `?priceMin=x`, `?gender=x`, `?page=99999` → 500 | **First re-run: `?gender=x` and `?pageSize=500` on `/parfums` still 500.** The loader treated `gender` and `pageSize` as the page's own scope even when they came from the address. Fixed: the scope is only what the route sets, and `pageSize` is never read from the address. New test, red first. After: 12 URLs over every listing kind (FR + AR, combined bad filters) → **200**, 0 `render failed` lines, `noindex,follow` on the filtered page |
| Role and CSRF matrix | 76 routes, 0 anomalies | **76 routes, 0 anomalies** (the orders routes changed in S4) |
| S1 | real key in `.env.example` | Secret scan in `pnpm check`; it flags the 871368c file. Rotation: owner |

**Not re-run live:**
- S8 and S14: unit tests only. S14 needs nginx; S8 needs a tab left open for an hour.
- S3: `bash -n` only; no rclone, age or B2 here.
- Everything step 1 found already fixed was not repeated.
