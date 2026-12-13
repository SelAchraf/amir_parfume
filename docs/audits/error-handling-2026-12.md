# Error-handling audit — 2026-12-13 (owner brief, step 1)

Scope: server, storefront (SSR and browser), admin, POS, print views, deploy setup. Step 1 only: nothing in the code changed.

## 1. Method and corrections

**Method.** Every failure below was caused locally, except where the « How » column says « code ».
- **Setup:**
  - API: production build (`dist/`, Node 24) on :4500, against the scratch DB `amir_errors_check` with the demo seed (D-065);
  - storefront: production build served on :3500;
  - extra API instances on :4501 (database refused, database hung);
  - extra web instances on :3502–:3504 (API returning 500, API hung, API down).
- **Tools:** curl for the API; headless Chrome (`playwright-core`, D-090) for storage; `psql` to check that the data stayed consistent.
- **Faults injected:**
  - a database that refuses connections (closed port);
  - a database that accepts and never answers (a Python socket that only accepts);
  - `pg_terminate_backend` on the scratch DB's connections;
  - SIGTERM during 8 concurrent orders;
  - concurrent identical requests;
  - 140 page loads in a minute;
  - corrupted and blocked `localStorage`.
- The owner's dev servers (:5173, :4000) and dev database were not touched. The scratch servers were stopped and the scratch DB dropped at the end.

**Earlier passes this builds on (not redone):**
- forms (`forms-2026-12.md`): FM10 resend window, FM19 upload progress, codes still missing for `OUT_OF_STOCK` and the import file errors;
- UX (`ux-2026-12.md`): F7 contact under checkout errors;
- D-079: admin « Réessayer »;
- D-080: PDF failure line.

**Corrections to the brief (the docs and the code win):**
1. `services/api.ts` does **not** use axios. It is a small `fetch` client for the storefront, kept small for the JS budget. axios is admin-only (`services/admin.ts`, 20 s timeout, CSRF retry and re-sign-in from D-092).
2. `errors.ts` also has `fieldError()` and `coded()` (D-092). Errors already carry `details: [{ path, code, message, params }]`, and most refusals already have a stable code (§5). The target shape in the brief (`fields`) is a rename of `details`, not new ground.
3. « An SSR call times out after 10 s and shows an error page »: true. But the page is the **root** boundary: no header, no contact, no button, and the status is **500** (§3, E6).
4. **Idempotency.** The owner chose FM10 **without a migration** in D-092 (a 2-minute resend window keyed on phone + items + IP hash). This brief allows « a new migration if needed ». Step 1 shows the window misses two real cases (E2). **Decision needed:** keep D-092's choice, or allow an `idempotencyKey` column (one migration, additive).
5. `docs/design/slop-audit-2026-12/` no longer exists (already noted by D-091 and D-092). AGENTS.md's Stack line already says CSS + `motion/mini` (fixed 2026-12-13); rule 7 never mentioned LazyMotion.

## 2. Current setup, verified

| Piece | What it does today | Verified |
|---|---|---|
| `lib/errors.ts` | `AppError(status, code, message, details)`; helpers for 400 / 401 / 403 / 404 / 409 / 410 / 429; `fieldError`, `coded` | read |
| `middleware/error-handler.ts` | `AppError` → its status and body. Anything with a 4xx `status` (body-parser) → that status with code `BAD_REQUEST`. Anything else → 500 `INTERNAL`. A `requestId` (UUID) is **made here**, only for errors | live |
| Logging | pino JSON with path-based redaction (`*.phone`, `*.address`, `*.customerName`…). Only 5xx are logged, once each, as `{ err, requestId, path }` | live |
| Transactions | Every multi-row write in orders, stock, décant pools, POS, checkout, users, settings, delivery and pages runs in `prisma.$transaction`, with the audit row inside. Stock and ml changes are guarded `UPDATE … WHERE` (no oversell) | read + live |
| DB constraint | `variants_pool_check` (`0 ≤ reservedMl ≤ openMl`) is a backstop; every ml write is already guarded in SQL, so no API path reached it | read + probes |
| Health | `GET /api/v1/health` runs `SELECT 1`: 200 / 503 | live |
| Shutdown | SIGTERM → `server.close()` → `prisma.$disconnect()` → exit 0. systemd `TimeoutStopSec=15`, `Restart=on-failure` | live |
| Background jobs | Hourly: session sweep, then auto-release of stale orders (bottles and ml, each order in its own transaction), then the upload sweep. Each is in try/catch and logs | read |
| Storefront client | `fetch`, 10 s timeout. Every failure (offline, timeout, refused) becomes `HttpError(0)`. 404 / 410 / 301 become HTTP semantics in loaders | live |
| Boundaries | root (`root.tsx`), shop pages (`app/page-boundary.tsx`), admin pages (`pages/admin/page-boundary.tsx`). React Router reloads the page by itself when a **route** chunk fails to load | read |
| Admin client | axios with 20 s timeout. `toApiError()` → `{status, code, message, details}`; `useErrorText()` translates codes (D-092) | read |

## 3. Failure inventory

Verdicts: **ok**, **gap** (works, but loses something), **bad** (wrong outcome).

### Server and API

| Where | What fails | Current behaviour | What the user sees | What is logged | Verdict |
|---|---|---|---|---|---|
| Any route | Malformed JSON | 400 `BAD_REQUEST` « Requête invalide » | generic | nothing | ok |
| Any route | Body > 100 kb | **413** with code `BAD_REQUEST` | generic « invalide » | nothing | gap (code) |
| Any route | Bad charset / content type | 415 `BAD_REQUEST`; a `text/plain` body is read as missing → 400 with Zod's English (« Invalid input: expected object… ») | depends on client | nothing | gap |
| Admin deletes and updates | Record already gone (P2025): attribute, attribute value, image alt, image order | **500 `INTERNAL`** | « Une erreur est survenue » | full stack, error level | **bad** |
| Check-then-insert (slug claim, username / email check) | Two creates at once (P2002) | **500** for the losers (6 creates → 2 × 500; 4 users → 3 × 500) | generic error, though the problem is « already taken » | stack; constraint name only, **no value** (checked: email not in log) | **bad** |
| `variants_pool_check` | A write breaking `reservedMl ≤ openMl` | would be 500 (23514) | generic | stack | ok today (unreachable), gap if a new path forgets the guard |
| Database refused | Down or restarting | every route **500 `INTERNAL`** in < 0.2 s; health 503 | « Une erreur est survenue » | one error per request: « Can't reach database server » | gap (should be 503, retryable) |
| Database hung | Accepts TCP, never answers | **every request and `/health` hang** (> 40 s, never answered); the pool has no connect timeout, Postgres no statement timeout | spinner until the browser, nginx (60 s) or SSR (10 s) gives up | **nothing** | **bad** |
| Database connections killed | `pg_terminate_backend` | pool reconnects; next requests 200 | nothing | nothing | ok |
| Cloudinary | Upload slow, down or failing | SDK default timeout. A failure is a plain Error → **500**. With 5 files, files 1–3 are stored on Cloudinary before file 4 fails; nothing is written in the DB, so **3 orphans** | generic error, no retry (FM19) | stack | gap |
| Unknown throw outside a request | `uncaughtException` / `unhandledRejection` | no handler: Node prints a plain-text stack to stderr and exits; systemd restarts it after 3 s | 502 for about 3 s | plain stack, not JSON, no context | gap |
| SIGTERM (deploy) | 8 orders in flight | **all 8 completed**, each with its line and movement; exit 0 | nothing | « shutting down » | ok |
| Deploy restart | `release.sh` runs `systemctl restart` | api and web are absent for about 1–3 s; nginx answers 502 (HTML) | see E14 | nginx error log | gap |
| Health | — | covers the DB; **hangs** when the DB hangs (release.sh's `--max-time 3` saves the rollback) | — | — | gap |

### Writes in several steps

| Where | What fails | Current behaviour | What the user sees | What is logged | Verdict |
|---|---|---|---|---|---|
| Checkout | Transaction | quote + order + number + reservations (bottles and ml) are atomic; any refusal rolls everything back (stock and counter included) | translated message, fields kept (D-092) | 5xx only | ok |
| Checkout | Answer lost, same IP, resent | the same order comes back (D-092) | « Merci » | — | ok |
| Checkout | **Two identical sends at once** | **two orders** (AP-…09 and AP-…10) | two calls from the shop | — | **bad** |
| Checkout | **Resent from another IP** (Wi-Fi → 4G) | **second order** (AP-…12, AP-…13), flagged duplicate | duplicate call; 2× stock held until cancelled | — | **bad** |
| POS sale | Answer lost (Wi-Fi, 20 s timeout) | cart kept, « Valider » again → **two sales**; checked: two identical POSTs → AP-…14 and AP-…15, stock −2 | « Connexion au serveur impossible » | — | **bad** |
| Order status change | Concurrent edit | atomic, audit inside, `ORDER_STALE` guard | translated message | — | ok |
| Product edit | **Two tabs** | no version check: the last save wins silently (prices, sizes, text) | nothing | audit shows both | **bad** |
| Taxonomy update / delete, image add / delete | Step 2 fails | write, then redirect row, then audit, as separate statements. If the redirect insert fails, the slug changes **without a 301**; if the audit fails, the change has no audit row | 500 after the change was saved | stack | gap |
| Import | Fails at product 37 | products are created one by one (each atomic): 36 stay, 500, no `product.import` audit row. A re-run skips the 36 (same key), so it can be repaired | generic 500, no count | stack | gap |
| Auto-release (hourly) | One order fails | logged, the loop goes on; the next hour retries | — | error per order | ok |
| Session sweep, upload sweep | DB down | logged, next hour retries | — | error | ok |

### What the user sees

| Where | What fails | Current behaviour | What the user sees | What is logged | Verdict |
|---|---|---|---|---|---|
| SSR, any page | API down / API 500 / API hung (10 s) / **API 429** | root `ErrorBoundary`, **HTTP 500** | bare page « Une erreur est survenue · Réessayez dans un instant. » (AR « حدث خطأ »): no header, footer, contact, button or request id. A 429 looks the same, and its `Retry-After: 55` is lost | web: about 30-line multi-line stack « HttpError: HTTP 0 », with no path, no cause and no API request id | **bad** |
| SSR | 404 / 410 / moved | 404 « Page introuvable », 410 « Ce parfum n'est plus disponible », 301; FR and AR; right status | right page in the shop shell | nothing | ok |
| Store rate limit | 300 API calls/min per visitor | about 3 API calls per SSR page → **page 101 within a minute is a 500** | bare error page | web stack | gap (and under CGNAT many shoppers share one IP, D-092) |
| Shop, client navigation | Offline / 500 | page boundary inside the shell: « Une erreur est survenue » + « Réessayer » (reload) | shell kept | nothing | gap (« hors ligne » never said) |
| Client fetch | **Non-JSON body** (nginx 502/504 HTML) | `JSON.parse` throws `SyntaxError`, which callers read as status 0 | checkout: « Connexion impossible. Vérifiez votre réseau » while it is the shop that is down | nothing | gap |
| Checkout submit | Offline, timeout, 409, 429, 422, blocked number | coded, translated FR / AR, fields kept, contact shown on 0 / 422 / 429 (D-092, F7) | right message | — | ok |
| Checkout | Fee changed meanwhile | the server recomputes; the shopper gets the new total on the confirmation | recap total may differ | — | ok (silent) |
| Checkout | Quote fails | silent: local prices stay, no « indisponible » marks | stale total until submit | — | gap (minor) |
| Order PDF | Chunk or font fails, download blocked | « failed » line, button kept (D-080) | message | nothing (by design) | ok |
| Admin page | API 500 / 404 / 403 | page boundary keeps the menu; « Réessayer » (D-079) | **`e.message`: the server's French in the Arabic admin**; a render crash always shows French « Une erreur est survenue » | — | gap |
| Admin | Session expires mid-edit | sign-in dialog over the form, then the save is sent (D-092) | ok | — | ok |
| Admin | CSRF mismatch | one automatic retry (D-092) | nothing | — | ok |
| Admin layout | Dictionary chunk fails (after a deploy) | loader throws → **root** boundary | bare page, no retry | — | gap |
| New-order polling | Fails for an hour | every error swallowed; badge and title keep the last count | **nothing says alerts stopped**; the chime may also be blocked (AudioContext needs a click) | nothing | **bad** |
| POS | Scan not found | 404 → name search → « Aucun article pour … » (translated) | ok | — | ok |
| POS | Scan, network error | `e.message` shown raw (French in AR) | « Connexion au serveur impossible… » in French | — | gap |
| POS | Sale, unreachable | cart kept; error translated | message; **a retry can sell twice** (above) | — | **bad** |
| POS | Receipt fetch fails after the sale | sale stands, no ticket, no message | done screen without the print button content | — | gap |
| Print views (`/imprimer`, ticket) | Load fails (non-401) | root boundary | bare page, no back link | — | gap |
| Storage | **Cart saved as `{}`, a string, or a line without `display`** | `.filter` / `l.display.priceDa` throw during render | **every page of the shop, FR and AR, shows « Une erreur est survenue » for good** in that browser; reloading does not help (checked with an `[]` control) | nothing | **bad** |
| Storage | Cart not JSON | ignored → empty cart | ok | — | ok |
| Storage | Removed product or old price in the cart | quote marks it « indisponible »; the server reprices | ok | — | ok |
| Storage | Blocked (private mode, in-app browser) | every page renders; the cart lives for the visit | ok | — | ok |
| Storage | Favourites, POS cart, admin preferences | same unchecked read as the cart (`storage.get<Card[]>`, POS `load<T>`) | same crash risk as the cart (code) | — | **bad** |
| Assets | Old chunk after a deploy | route chunks: React Router reloads once. Non-route `import()` (admin dictionaries, QR code, PDF) is not reloaded | PDF: message and retry; admin: root page | — | gap |
| nginx `/assets/` | 404 or 502 on an asset | `add_header … immutable always` also marks errors as cacheable for a year | possibly a cached broken asset | — | gap (low) |

## 4. Findings

Severity is the brief's scale: **data loss** (including duplicates), **user stuck**, **bad message**, **log noise**. They are listed by severity, then by reach.

| # | Area | Issue | How to reproduce | Severity | Fix (step 2) |
|---|---|---|---|---|---|
| E1 | POS | A retried sale is recorded twice (stock −2, takings doubled) | Two identical `POST /admin/pos/sales` → AP-2026-000014 and 000015. In the till: Wi-Fi drops after the server commits, then « Valider » again | **data loss** | Client key per sale attempt (UUID made when the cart is first filled, kept with the POS cart, renewed after success). The server stores it on the order: unique, so the same key returns the first sale. Needs **one additive migration** (`Order.idempotencyKey String? @unique`) |
| E2 | Checkout | Duplicate order on a concurrent double send, or on a resend from another IP | Two identical `POST /store/orders` at once → AP-…09 and 10. The same body from a second IP → AP-…12 and 13 | **data loss** (duplicate, stock held) | Same key as E1, sent by checkout (UUID per attempt, in this tab's draft). Keep D-092's window as the fallback for old tabs. **Owner decision (correction 4)** |
| E3 | Admin, product | Two tabs: last save silently overwrites the other | Open one product twice, change the price in A and the text in B, save both: A's price is gone | **data loss** | Send the `updatedAt` read; `updateMany … where updatedAt` → 409 `PRODUCT_STALE` « modifié entre-temps », the form keeps the edits (as `ORDER_STALE` does) |
| E4 | Storefront storage | A cart stored as `{}`, a string, or a line without `display` breaks the whole shop in that browser for good | `localStorage["amir.cart.v1"]="{}"`, then open `/`, `/panier`, `/commande` (FR and AR): root error page; reload does not help | **user stuck** | One `readList(key, isLine)` in `features/storage.ts`: not an array → `[]`; drop invalid entries. Use it for cart, storage event, favourites, POS cart. Test with the three shapes |
| E5 | Server, DB | A hung database hangs every request and `/health` with no log | API pointed at a socket that never answers: `/health` and `/store/settings` give nothing after 40 s | **user stuck** | pg pool `connectionTimeoutMillis` (5 s), `statement_timeout` (15 s) and `idle_in_transaction_session_timeout` on the connection; health with its own 2 s race. Connection errors → **503 `UNAVAILABLE`** (retryable) |
| E6 | SSR | API down, 5xx, timeout or **429** → bare root page, status 500, no shop contact, no way forward | Web against a closed port, a hung port or an API whose DB is refused: `/`, `/ar`, `/parfums`, `/commande` → 500 root page. 140 loads of `/parfums` → 40 × 500 | **user stuck** | Locale-layout boundary (header and footer kept where the shell data loaded; else a static shell) with « Réessayer », the shop phone and WhatsApp from a **build-time constant** (no API needed), and a discreet request id. Status 503 + `Retry-After` for down or timeout, 429 for a limit |
| E7 | POS / admin | Polling and the chime fail silently: the owner can miss orders for hours | API stopped while `/admin` is open: badge frozen, no sign | **user stuck** | After 3 failed polls in a row (90 s), a quiet banner « Alertes de commandes interrompues — reconnexion… » that clears on success. Show « Son bloqué, touchez pour l'activer » when `AudioContext.state` stays `suspended` |
| E8 | Server | P2002 / P2025 / refused DB / 413 / 415 come back as 500 or under the wrong code | Delete a missing attribute → 500. 6 concurrent attribute creates → 2 × 500. 4 users with one email → 3 × 500. Body > 100 kb → 413 `BAD_REQUEST` | **bad message** | Map in the handler: P2002 → 409 `CONFLICT` (with `fields` from `meta.target` or the constraint name, never values); P2025 → 404 `NOT_FOUND`; P2003 → 409 `IN_USE`; 23514 → 409 `CONSTRAINT`; connection errors (P1001, P1017, ECONNREFUSED, timeouts) → 503 `UNAVAILABLE`; body-parser 400 → `BAD_JSON`, 413 → `TOO_LARGE`, 415 → `UNSUPPORTED_TYPE` |
| E9 | Admin | Server French (and Zod English) reaches the Arabic admin | Page boundary prints `e.message`; POS scan network error prints `e.message`; `layout.tsx:431`. The admin dictionary lacks `INTERNAL`, `NOT_FOUND`, `GONE`, `CONFLICT`, `BAD_REQUEST`, `OUT_OF_STOCK`, `NO_FREE_BOTTLE`, `TOO_MANY_ORDERS`. 56 throws still carry free French text (20 `badRequest("…")`, 30 `notFound("…")`, 6 `conflict(…)`) | **bad message** | Boundary and flash through `errorTextOf()`. Add the missing codes FR + AR. Give the free-text throws codes, the ones the admin sees first (POS, stock, décants, import) |
| E10 | Storefront client | A non-JSON body (nginx 502 during a deploy) becomes « vérifiez votre réseau » | API stopped behind nginx; `api.ts:52` `JSON.parse` throws | **bad message** | Parse safely. Status from the response. `kind: offline \| timeout \| unavailable \| http`, using `navigator.onLine` and `AbortSignal.timeout`'s `TimeoutError` |
| E11 | Admin, print | Admin dictionary chunk failure and print-view failures land on the bare root page | Block `/assets/fr-*.js`, open `/admin` | **bad message** | Reload once on a failed dynamic import (sessionStorage guard, `vite:preloadError`); print views get a small boundary with « Retour à la commande » |
| E12 | Server writes | Change and audit (or redirect) not in one transaction: taxonomy update and delete, image add and delete, attributes | Code: `taxonomy.routes.ts:71-73`, `products.routes.ts:50-55` | **data loss** (minor: a slug without its 301, an unaudited change) | Wrap each in `$transaction` with the audit inside. Upload: on a DB failure, destroy what was just uploaded. Import: one `product.import` audit even on failure, and the report says how many were created before the failure |
| E13 | Logging | One request id, made too late: not on `req`, not in a response header, not in web logs, not on error pages. A 5xx log has no method, user id, status or code. The web logs a 30-line multi-line stack per failure | Any 500: the API log has `path` and `requestId`, nothing else; the web log has `HttpError: HTTP 0` | **log noise** | Middleware sets `req.id` (accept the web's `X-Request-Id` only with the internal key, else make one) and `X-Request-Id` on every response. 5xx log: `{requestId, method, route, status, code, userId}` plus `err`. The web forwards its id to the API and logs one JSON line per failure (`{requestId, path, status, kind}`) |
| E14 | Process | No `uncaughtException` / `unhandledRejection` handler: a crash leaves a plain stack, no structured fatal line | Code (`server.ts`) | **log noise** | Log `fatal` with pino (sync), then exit 1 (systemd restarts). Shutdown: a 10 s guard timer, `clearInterval`, wait for a running hourly job |
| E15 | Deploy | `systemctl restart` leaves about 1–3 s of nginx 502s; a checkout sent then gets a misleading message (E10). With E2's key, a retry is safe | Read `release.sh:17`; seen locally as refused connections | **user stuck** (seconds) | With E1 and E2 keys, the client may retry a POST once after 1 s on `unavailable`. nginx: `proxy_next_upstream error timeout` for GET only (no POST retry). Document in DEPLOYMENT.md |
| E16 | Rate limit | 300 API calls/min per visitor IP ≈ 100 SSR pages/min, shared under CGNAT. Over it: bare 500 (E6) | 140 loads of `/parfums` | **user stuck** (busy hours) | E6 shows it as 429 with a wait. Whether to raise the browse limit for SSR calls carrying the internal key: owner decision (§7) |
| E17 | Storefront | « Une erreur est survenue · Réessayez dans un instant » is the only text for offline, server down, timeout and limit. No request id. Contact only on the checkout form | All SSR and client cases above | **bad message** | Three texts FR + AR (offline / shop unavailable / too many visits), contact block and request id on the error page (E6) |
| E18 | nginx | `/assets/` adds `immutable` with `always`, so a 404 or 502 for an asset is cacheable for a year | Code `deploy/nginx/amir.conf:92` | **user stuck** (rare) | Drop `always` on that header (the header then applies to 2xx and 3xx only) |
| E19 | Validation messages | Zod's English (« Too small: expected string… ») in `details[].message`; one detail leaks the regex (`must match pattern /^[a-z0-9-]+$/`) | `GET /store/products/%00`, `GET /admin/pos/search?q=a` | **bad message** (internals) | French messages per code on the server (log language), clients keep translating codes |
| E20 | Tracking | A server failure or no answer on « Suivre ma commande » says « commande introuvable » | API stopped, then track a real order: « introuvable » | **bad message** (the customer thinks the order is lost) | 0 or 5xx → « Le suivi ne répond pas pour le moment », offline → its own line; only a 404 says « introuvable » |

**Top findings:** E1 and E2 (duplicate sales and orders), E3 (silent overwrite), E4 (a corrupted cart breaks the shop for good), E5 (a hung database hangs everything with no log), E6 (bare 500 page with no way forward), E7 (missed-order alerts fail silently).

## 5. Error codes in use today

Shape today: `{ error: { code, message, details?, requestId } }`, where `details` is `[{ path, code, message, params? }]`. Messages are French.

| Status | Codes |
|---|---|
| 400 | `BAD_REQUEST` (also Zod: generic details codes `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `TOO_SMALL`, `TOO_BIG`, `EMAIL_INVALID`, `URL_INVALID`, `FORMAT`, `INVALID`, plus refinement codes such as `PHONE_INVALID`, `PASSWORD_WEAK`, `DUPLICATE_SIZE`, the `DECANT_*` family, `HOURS_SAME`, `DISCOUNT_OVER`), `ADDRESS_REQUIRED`, `COMMUNE_MISMATCH`, `COMMUNE_REQUIRED`, `WILAYA_UNKNOWN`, `BAD_PASSWORD`, `LAST_SUPER_ADMIN`, `SELF_CHANGE`, `TOTP_INVALID`, `TOTP_NOT_SET_UP` |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `TOTP_REQUIRED`, `TOTP_INVALID` |
| 403 | `FORBIDDEN`, `CSRF`, `USERNAME_SUPER_ADMIN` |
| 404 | `NOT_FOUND` (30 different French texts) |
| 409 | `CONFLICT`, `IN_USE`, `SLUG_TAKEN`, `VALUE_TAKEN`, `USERNAME_TAKEN`, `EMAIL_TAKEN`, `OUT_OF_STOCK`, `LINE_UNAVAILABLE`, `MODE_UNAVAILABLE`, `STOCK_STATE`, `STOCK_BELOW_RESERVED`, `POOL_BELOW_RESERVED`, `DECANT_STOCK`, `DECANT_RESERVED`, `NOT_A_BOTTLE`, `NO_FREE_BOTTLE`, `ORDER_STALE`, `ORDER_CLOSED`, `ORDER_SHIPPED`, `ORDER_SAME_STATUS`, `ORDER_ITEMS_LOCKED`, `TOTP_ALREADY_ON`, `TOTP_OFF` |
| 410 | `GONE` |
| 413 / 415 | sent as `BAD_REQUEST` (E8) |
| 422 | `BOT_SUSPECT`, `ORDER_REFUSED` (blacklist: generic text, stays generic) |
| 429 | `TOO_MANY_REQUESTS`, `TOO_MANY_ORDERS` |
| 500 | `INTERNAL` (also P2002, P2025 and refused DB today, E8) |
| 503 | `UPLOAD_UNAVAILABLE` (also health `{status:"degraded"}`, not an error body) |

**Where they are translated:**
- **Admin** `errors.*` (FR + AR): 81 codes. Missing: `INTERNAL`, `NOT_FOUND`, `GONE`, `CONFLICT`, `BAD_REQUEST`, `OUT_OF_STOCK`, `NO_FREE_BOTTLE`, `TOO_MANY_ORDERS`, and the free-text import file errors (already listed by the forms pass).
- **Storefront:** no general table. Checkout maps status and code to 16 `checkout.err*` keys; tracking to 3; pages to `error`, `notFound`, `gone`.

## 6. Step 2 outline, in order

1. **Data first:**
   - the `idempotencyKey` migration for checkout and POS (E1, E2; owner decision);
   - product stale guard (E3);
   - change and audit in one transaction (E12);
   - safe storage reads (E4).
2. **One shape:** `{ error: { code, message, fields?, requestId } }`. `details` becomes `fields`. During the move the server sends both, so a cached old client keeps working. Then:
   - map Prisma and parser errors to the right status (E8);
   - French texts per Zod code (E19);
   - DB and Cloudinary timeouts, 503 `UNAVAILABLE` (E5).
3. **Request id end to end, logging and process** (E13, E14).
4. **Clients:**
   - one helper `apiError(err) → { status, code, fields, requestId, retryable, kind }` in `services/api.ts`, reused by `toApiError`;
   - FR + AR texts per code, the storefront's in a small table loaded only by the pages that need it (budget: Arabic product page has 0.2 KB left, D-092);
   - error page with contact and request id (E6, E17);
   - narrow boundaries around the gallery, brand strip, dashboard charts, POS cart and PDF button;
   - one reload on a failed dynamic import (E11);
   - polling banner (E7).
5. **Deploy:** nginx asset header (E18), GET-only `proxy_next_upstream`, DEPLOYMENT.md (E15).

Auth and blacklist messages stay generic; the CSP is not touched; no new runtime dependency is needed for any of the above.

## 7. Questions for the owner

1. **Idempotency (E1, E2):**
   - **(a)** one additive migration with an `idempotencyKey` on orders, used by checkout and the POS (recommended: it closes both the concurrent case and the IP change);
   - **(b)** keep D-092's no-migration window. Checkout keeps the two gaps, and the POS can only be guarded by a client-side lock, which does not survive a reload.
2. **SSR browse limit (E16):** keep 300/min per visitor, or let SSR calls that carry the internal key count once per page instead of once per API call.
3. **Error page contact (E6):** the shop phone and WhatsApp baked in at build time (works when the API is down, needs a rebuild if the number changes), or read from the last settings the browser saw (nothing on the very first visit).

**Answers (2026-12-13):** Q1, the migration: yes (« go ahead with step 2, add the idempotencyKey migration »). Q2 and Q3, confirmed by the owner the same day: the browse limit stays at 300/min (only its page changes), and the contact is a build-time constant pinned to the seed by a test (D-094).

## 8. Not exercised

- **Real conditions:** a real phone on slow 4G or offline mid-submit (the browser part was simulated by reading the code paths, not throttled); nginx in front (its 502 page was reasoned, not served).
- **Not on hardware:** a real Cloudinary outage (no credentials used); the receipt printer; a really expired session in a browser (D-092 covered it).
- **Too long or not built:** polling failing for a real hour (read from code); a 1 000-row export under load (`EXPORT_LIMIT` caps it).

## 9. Step 2 — status per finding (2026-12-13)

| # | Status | What changed |
|---|---|---|
| E1 | **fixed** | `orders.idempotencyKey` (new migration); the till sends one key per sale (localStorage, survives a reload) and retries once by itself. Tests: same key → same sale, concurrent pair → one sale, other seller → 409 |
| E2 | **fixed** | Checkout sends one key per attempt (sessionStorage), retries once after 1.5 s on no answer. Tests: another IP 10 min later → same order; concurrent pair → one order |
| E3 | **fixed** | `expectedUpdatedAt` → 409 `PRODUCT_STALE`, the edits stay in the form |
| E4 | **fixed** | `storage.list()` with `isCartLine` / `isCard`; four corrupt shapes walked in Chrome on `/ar/parfums`: page renders, no error |
| E5 | **fixed** | pg timeouts; `/health` 503 in 2.1 s; store calls 503 `UNAVAILABLE` in 5.1 s with `Retry-After`, one log line |
| E6 | **fixed** | 503 / 429 pages with `Retry-After`, in the page's language, retry, phone, WhatsApp, reference (locale and page boundaries) |
| E7 | **fixed** | Notice after 3 failed polls; hint when the browser kept the chime silent |
| E8 | **fixed** | `lib/error-map.ts` (table in ARCHITECTURE.md §2a), 26 tests |
| E9 | **mostly fixed** | Admin boundary, layout and POS flash translate codes; 30 new codes FR + AR. 14 `badRequest("…")` keep French text only (rare admin cases) |
| E10 | **fixed** | Safe parse; `kind` offline / timeout / network / http |
| E11 | **fixed** | One reload on a failed chunk (`vite:preloadError`, admin boundaries; 60 s guard). Print views fall to the root page, which links back to the admin |
| E12 | **fixed** | Transactions with the audit inside; uploads removed on DB failure; `IMPORT_PARTIAL`. Test: a trigger refusing the audit row leaves category and redirect unchanged |
| E13 | **fixed** | Request id through nginx → web → api, on responses, logs and error pages (walked: same id on page, web log, api log) |
| E14 | **fixed** | Fatal handlers; graceful SIGTERM (walked: an in-flight request still answered, exit 4.1 s later) |
| E15 | **fixed for orders** | Client retry with the same key. `proxy_next_upstream` for GET was not added (one reload covers a page) |
| E16 | **page only** | 429 « Beaucoup de visites » with `Retry-After`; the limit stays at 300/min (owner, Q2) |
| E17 | **fixed** | Separate texts for offline, unavailable, busy, error (FR + AR) |
| E18 | **fixed** | `always` dropped on `/assets/` and `/fonts/` |
| E19 | **fixed** | French text per code from `validate.ts`; the regex no longer reaches clients |
| E20 | **fixed** | Tracking tells « ne répond pas » / « hors ligne » from « introuvable » |

**Budget:** Arabic product page 169.8 → 171.8 KB gzip (1.8 KB over 170). Already trimmed: no new chunk for `Contain` or the contact, loader-only code kept out of the browser bundle, short root page. Owner decision in TASKS.

## 10. Step 3 — proposals (at most five, none built)

1. **Monitoring of the error lines.** Compared, not chosen:
   - *Self-hosted:* a cron or systemd timer on the VPS greps journald every 5 min for `"msg":"request failed"` and `"level":60` and for `/health` ≠ 200, and sends a WhatsApp or email to the owner. Privacy: nothing leaves the server but a count and request ids. CSP: none. Cost: none; misses the VPS itself being down (pair it with a free external uptime ping on `/health`, which sees only the status).
   - *Hosted service (Sentry-type):* error grouping, stacks, browser errors too. Privacy: stacks and URLs leave Algeria to a third party; needs scrubbing of PII and a line in the privacy page. CSP: one `connect-src` entry (and a script if the browser SDK is used, which also costs storefront JS we do not have). New dependency, needs the owner's OK.
2. **« Santé du système » card on the dashboard** (super admin): database up, last 24 h of 5xx count by code, last order alert poll, disk use. Privacy: counts only. CSP: none.
3. **Checkout failure alert:** when checkout answers 5xx or `UNAVAILABLE` more than N times in 10 min, flag it in the admin shell (and in proposal 1's message). Privacy: counts only. CSP: none.
4. **Remove the `details` alias** after the next deploy (one release of overlap), and give the last 14 `badRequest("…")` codes so the Arabic admin never shows French. Privacy / CSP: none.
5. **POS offline queue — only if made safe:** sales typed while the connection is down are kept with their key and sent on reconnect; the stock check then happens late, so a sale can be refused afterwards. Recommended only with a visible « en attente » state and a manual check. Privacy: the till's localStorage holds the pending sale (customer name and phone if typed). CSP: none.

## 11. Step 4 — failure cases, before → after (2026-12-13)

Production builds in the scratchpad: api on 4500 (test database, a socket that never answers on 5499, a closed port on 5498), web on 3500/3501. Owner's dev servers and dev database untouched.

| Case | Before (step 1) | After |
|---|---|---|
| DB hung: `/health` | no answer after 40 s | 503 `{"db":"down"}` in 2.1 s |
| DB hung: store call | no answer after 40 s | 503 `UNAVAILABLE`, `Retry-After: 5`, in 5.1 s; 1 log line for 2 failures |
| DB refused | 500 | `/health` 503 in 0.2 s, store 503 in 0.1 s |
| SIGTERM with a request in flight | (held up) | the request answered, exit 4.1 s later, « shutting down » logged |
| Web, api refused (`/`, `/ar/`, `/parfum/x`, `/ar/parfums`) | bare 500 root page | 503 + `Retry-After: 30`, title by kind in FR / AR, retry, phone, WhatsApp, « Référence xxxxxxxx », `dir=rtl` in Arabic |
| Web, api hung | 500 after 10 s | 503 after 10.2 s, same page |
| Web → api → DB hung | 500 | 503 in 5.5 s; the reference on the page is the api log's `requestId` |
| Corrupt cart / favourites (`{}`, string, line without display, broken JSON) | every page broken for good | `/ar/parfums` renders, no page error |
| Same POS sale twice / concurrently | two sales | one sale (tests) |
| Checkout twice, concurrent or other IP | two orders | one order (tests) |
| Two tabs saving one product | silent overwrite | 409 `PRODUCT_STALE`, edits kept (test) |
| P2025 / P2002 / 413 / bad JSON | 500 / wrong code | 404 / 409 field error / 413 `TOO_LARGE` / 400 `BAD_JSON` (tests) |
| Error pages at 360 px FR / AR | — | no overflow, retry first, contact and reference below (screenshots) |

**Not exercised:** nginx itself (not installed here: `nginx -t` and the 502 page on the real server are owner items); a real phone offline or on slow 4G mid-checkout; a Cloudinary outage (no credentials); the 429 page under real traffic (unit-tested); `uncaughtException` (code read, not triggered); polling failing in a real admin tab for 90 s (code and types only); a chunk 404 after a real deploy (unit-tested `reloadOnce`).
