# Architecture

> The authoritative data model is `server/prisma/schema.prisma` (first migration `20261202094604_init`). The ERD below summarises it; if they differ, the schema wins.

## 1. System

```mermaid
flowchart LR
  subgraph Browser
    S[Storefront<br/>SSR + hydrate]
    A[Admin /admin<br/>client-only, lazy bundle]
    P[POS /admin/caisse<br/>keyboard-wedge scanner]
  end
  subgraph VPS["Hostinger VPS (Ubuntu)"]
    N[nginx<br/>TLS, gzip/brotli, static cache]
    W[web: React Router 8 SSR<br/>Node, port 3000]
    API[api: Express /api/v1<br/>Node, port 4000]
    DB[(PostgreSQL)]
  end
  C[(Cloudinary<br/>images, f_auto,q_auto)]
  S & A & P -->|HTTPS| N
  N -->|/ , /ar/*| W
  N -->|/api/*| API
  W -->|loaders: fetch| API
  API --> DB
  API -->|signed upload| C
  S -->|img srcset| C
```

- **Two Node processes.** `web` renders the storefront HTML (SEO, social previews) and serves hashed assets. `api` is the only process that touches the database. Both run under systemd behind nginx.
- **One origin.** The site and `/api` share one domain, so the session cookie is first-party with `SameSite=Strict`. On staging, Vercel (web) and Render (api) are different origins, so the web app proxies `/api` with a Vercel rewrite and the cookie stays first-party (see TEST_DEPLOYMENT.md).
- **Shared rules (`shared/`, D-092).** `shared/rules.js` (plain ESM, types in `rules.d.ts`) holds the limits and input rules both sides use: phone, order number, names, addresses, quantities, DA and ml parsing. The server imports it by relative path (`../../../shared/rules.js`, the same from `src/` and `dist/`); the client through the `@shared/*` alias. The deploy archive carries the whole repo, so the folder is present on the VPS. Errors carry `details: [{ path, code, message, params }]`; clients translate `code`.
- **Admin is never server-rendered.** Its routes load lazily on the client, and its chunk is never requested by storefront pages (bundle budget, §9.2).

## 2. Request lifecycle (api)

`request → helmet/CSP → CORS (allow-list) → body limit (100 kb; uploads go through multer) → rate limit (per route group; store limits keyed on the visitor, who SSR calls name with the shared key, D-050) → cookie session → CSRF check (unsafe methods) → requireRole/requirePermission → Zod validate (params, query, body) → controller → service (Prisma) → response / error-handler (§2a: one error shape, request id, no PII in logs)`

## 2a. Errors (D-094)

**Shape.** Every refusal or failure from the api:

```json
{ "error": { "code": "PRODUCT_STALE", "message": "Ce produit a été modifié entre-temps…", "fields": [{ "path": "body.slug", "code": "SLUG_TAKEN", "message": "…", "params": {} }], "requestId": "9f0aa434-…" } }
```

- `code` is stable; clients translate it (storefront: `lib/i18n/locales`, admin: `components/admin/i18n` `errors.*`). `message` is French, for the log and as the last fallback.
- `fields` is present for field refusals (`path` such as `body.variants.1.size`, empty for the whole request). `details` carries the same list for one release (old tabs).
- `X-Request-Id` is on every response. nginx makes the id, the web passes it on, and the api accepts it or makes one. Error pages show its first 8 characters.
- 503 and 429 carry `Retry-After`.

**Where errors are mapped.** `lib/error-map.ts` turns any error into an `AppError`; `middleware/error-handler.ts` logs 5xx (one JSON line: `requestId, method, route pattern, status, code, userId, err`; no request values, no PII; outages throttled to one line per 10 s) and sends the shape. Domain refusals throw `coded(status, CODE, message, params)` or `fieldError(...)` from `lib/errors.ts`.

| Code | Status | When |
|---|---|---|
| `BAD_REQUEST` | 400 | Zod refusal (and a few older refusals with French text only); each field has its own code (`REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `TOO_SMALL`, `TOO_BIG`, `FORMAT`, `INVALID`, `PHONE_INVALID`…) |
| `BAD_JSON` / `TOO_LARGE` / `UNSUPPORTED_TYPE` | 400 / 413 / 415 | body parser |
| `UNAUTHORIZED` / `FORBIDDEN` / `CSRF` | 401 / 403 / 403 | session, permission, CSRF token (auth wording stays generic) |
| `NOT_FOUND` / `GONE` | 404 / 410 | missing record (including Prisma P2025) / retired product |
| `CONFLICT` / `IN_USE` / `CONSTRAINT` | 409 | unique clash without a known field / still referenced / CHECK violation |
| `USERNAME_TAKEN`, `EMAIL_TAKEN`, `SLUG_TAKEN`, `SKU_DUPLICATE`, `BARCODE_DUPLICATE` | 409 | unique clash on a known field (field error, value never echoed) |
| `PRODUCT_STALE`, `ORDER_STALE` | 409 | saved elsewhere since the form was loaded |
| `IDEMPOTENCY_CONFLICT` | 409 | an order key reused by another channel or seller |
| `OUT_OF_STOCK` {label}, `NO_FREE_BOTTLE`, `LINE_UNAVAILABLE`, `DECANT_STOCK`, `DECANT_HAS_OPEN_ML` | 409 | stock refusals (guarded updates, D-082) |
| `STATUS_FLOW` {from,to}, `ORDER_NOT_WEB`, `ITEMS_REQUIRED` | 409 / 400 | order rules |
| `BARCODE_TAKEN` {barcode, sku}, `SKU_TAKEN`, `SYSTEM_PAGE` | 409 | catalogue and pages |
| `IMAGE_TOO_BIG` {max}, `IMAGE_INVALID`, `IMAGE_LIMIT` {max}, `FILE_TYPE`, `IMPORT_TOO_BIG` {max}, `IMPORT_FILE_TYPE`, `XLSX_UNREADABLE`, `IMPORT_PARTIAL` {line, created, reason} | 400 / 409 | uploads and import |
| `TOO_MANY_REQUESTS`, `TOO_MANY_ORDERS` | 429 | rate limits, order flood per phone |
| `UPLOAD_FAILED` | 502 | Cloudinary failed or timed out (30 s) |
| `UNAVAILABLE` | 503 | database unreachable, hung or out of connections |
| `INTERNAL` | 500 | anything else (logged with the request id) |

**Clients.**
- Storefront: `services/api.ts` `apiError(err)` → `{ status, kind: http|offline|timeout|network, code, message, fields, requestId, retryable }`; `isUnavailable()` for « the shop does not answer ». Store loaders turn unavailable into a 503 and a limit into a 429 (`PageFailure`), rendered by the locale and page boundaries (`app/page-boundary.tsx`, `app/failure.ts`); the root boundary is a short last resort.
- Admin: `services/admin.ts` `toApiError()` (adds `requestId`, `retryable`, and `TIMEOUT`, `OFFLINE`, `NETWORK` for no answer); `components/admin/form-errors.ts` turns it into text in the admin language, with the reference on 5xx.
- Orders: checkout and POS send `idempotencyKey` (`lib/attempt-key.ts`), so a resend returns the same order.

## 3. Modules (`server/src/modules/<name>`)

| Module | Responsibility |
|---|---|
| auth | login and logout, sessions (rotate on login, hourly sweep), lockout, optional TOTP for super-admin |
| users | staff CRUD, role assignment, password reset, activity log |
| catalog | products, variants, barcodes, images, notes, attributes, categories, brands, slug redirects |
| storefront | public read endpoints: listing + facets, product, search, CMS pages, settings (cached) |
| checkout | quote (server-side totals) and place order: validation, anti-fraud, stock reservation |
| orders | admin list and detail, status flow, call attempts, item and fee edits, invoice / delivery note, export: Excel workbook (Commandes, Articles, Résumé) and CSV from shared columns in `orders.export.ts`, written by `lib/xlsx-writer.ts` (D-066) |
| inventory | stock adjustments, movements, low-stock list; décant pools: open a bottle (`POST /admin/stock/open-bottle`, `stock:open`), adjust open ml (`POST /admin/stock/open-ml`, `stock:write`), D-082; product import from the xlsx model or CSV (`import.service.ts`, model built by `import-template.ts` on `lib/xlsx.ts`, D-062; admin page under Produits, `/admin/produits/importer`, D-064) |
| pos | scan lookup by barcode, counter sale, receipt data |
| delivery | wilaya / commune rates; `DeliveryProvider` interface (manual implementation only, D-007) |
| pages | CMS (sanitized rich text, FR/AR) |
| settings | store info, hours, socials, announcement, homepage blocks |
| dashboard | aggregates (revenue online vs boutique, statuses, top products, wilayas) |
| audit | append-only log of admin mutations |

## 4. Data model (ERD)

Money is an **integer number of dinars** (`Int`), because DZD has no subunit in practice. Every label shown to customers has `Fr` and `Ar` fields.

```mermaid
erDiagram
  Category ||--o{ Product : contains
  Brand ||--o{ Product : makes
  Product ||--o{ Variant : "sold as"
  Product ||--o{ ProductImage : shows
  Product ||--o{ ProductNote : has
  Note ||--o{ ProductNote : "used in"
  Product ||--o{ ProductAttributeValue : tagged
  AttributeValue ||--o{ ProductAttributeValue : tags
  Attribute ||--o{ AttributeValue : offers
  Product |o--o{ Product : "inspiredBy (optional)"
  Variant ||--o{ Barcode : "scanned by"
  Variant ||--o{ StockMovement : moves
  Variant ||--o{ OrderItem : "ordered as"
  Order ||--|{ OrderItem : contains
  Order ||--o{ OrderStatusEvent : history
  Order ||--o{ CallAttempt : "confirmed by"
  Wilaya ||--o{ Commune : contains
  Wilaya ||--o{ Order : "ships to"
  Commune ||--o{ Order : "ships to"
  User ||--o{ Session : has
  User ||--o{ AuditLog : writes
  User ||--o{ Order : "sold (POS)"
  User ||--o{ CallAttempt : makes

  Category {
    string slug UK
    string nameFr_Ar
    bool isActive
    bool allowsInspiredBy "D-061: Inspirés, Orientaux"
  }
  Product {
    string slug UK
    string nameFr
    string nameAr
    enum gender "HOMME|FEMME|MIXTE"
    enum status "DRAFT|ACTIVE|ARCHIVED"
    string inspiredByName "nullable, only if category allowsInspiredBy"
    bool isNew
    bool isBestSeller
    bool isFeatured
    string seoTitleFr_Ar
    datetime deletedAt "soft delete, 410"
  }
  Variant {
    string sku UK "internal"
    enum concentration "EXTRAIT|PARFUM|EDP|EDT|EDC|HUILE|BRUME, null for bakhoor"
    decimal size
    enum sizeUnit "ML|G"
    int priceDa
    int compareAtDa "nullable"
    int stock
    int reserved
    int lowStockThreshold
    string decantSourceId "nullable, bottle a décant is poured from (D-082)"
    int openMl "ml open for décants"
    int reservedMl "ml held by web orders"
  }
  Barcode { string code UK }
  Attribute {
    string slug UK
    enum type "SINGLE|MULTI"
    bool isFilterable
  }
  ProductNote { enum layer "TOP|HEART|BASE" }
  Wilaya {
    int code PK "1..69"
    int homeFeeDa
    int deskFeeDa
    bool homeEnabled
    bool deskEnabled
    int delayDays
  }
  Order {
    string number UK "AP-2026-000123"
    enum source "WEB|BOUTIQUE"
    enum status "NOUVELLE..ANNULEE"
    string phoneNormalized "indexed"
    enum deliveryMode "HOME|DESK|PICKUP"
    int subtotalDa
    int deliveryFeeDa
    int discountDa "web 0 until promotions D-008; POS manual D-058"
    int totalDa
    enum paymentMethod "COD|CASH"
  }
  OrderItem {
    string productNameSnapshot
    string variantLabelSnapshot
    int unitPriceDa
    int qty
  }
  CallAttempt { enum outcome "PAS_DE_REPONSE|RAPPELER|CONFIRMEE|ANNULEE|FAUX_NUMERO" datetime callbackAt }
  StockMovement { int delta int quantityMl "nullable, ml moved (D-082)" enum reason "RECEPTION|CASSE|INVENTAIRE|RETOUR|VENTE_WEB|VENTE_BOUTIQUE|RESERVATION|LIBERATION|OUVERTURE_FLACON" }
  User { enum role "SUPER_ADMIN|ADMIN|VENDEUR" bool isActive int failedLogins datetime lockedUntil }
  Session { string tokenHash UK datetime expiresAt }
```

Tables not drawn above: `Page` (CMS, FR/AR sanitized HTML, `needsReview`), `Setting` (key → JSON: store info, hours, socials, announcement, home blocks, receipt width), `SlugRedirect` (old slug → entity, for 301s), `PhoneBlacklist`, `AuditLog` (actor, action, entity, diff JSON, IP, time).

**Indexes:** slug columns (unique); `Product(categoryId, status)`, `Product(brandId)`, `Product(gender)`, `Product(createdAt)`; `Variant(productId)`, `Variant(priceDa)`; `Barcode(code)` unique; `Order(status, createdAt)`, `Order(phoneNormalized)`, `Order(wilayaCode)`, `Order(source, createdAt)`; `Session(expiresAt)`.

**Stock rule:** `available = stock − reserved`. A web order reserves stock. Confirmed → Expédiée turns the reservation into a sale. Annulée or Retournée releases it. A POS sale decrements stock directly. Every change writes a `StockMovement` in the same transaction. **Décants (D-082)** have no stock of their own: `available = floor((openMl − reservedMl) / size)` on their bottle; the same steps move ml on the bottle (`reservedMl` held, `openMl` sold or returned), « Ouvrir un flacon » turns one free bottle into open ml (`lib/stock.ts`, `lib/decant.ts`).

**POS sale:** `Order` with `source BOUTIQUE`, `status LIVREE`, `paymentMethod CASH`, `deliveryMode PICKUP` and the seller (D-043). The till sends only the lines, an optional customer and an optional discount (D-058); the server recomputes subtotal, discount and total. The customer pays the exact total in cash, so no cash received or change is entered or stored (D-063).

## 5. Auth

- Opaque random session token in an `httpOnly; Secure; SameSite=Strict` cookie. Only its SHA-256 hash is stored in `Session`. No JWT in the browser (§9.1).
- Login rotates the session. Expiry: 12 h idle, 7 days absolute. An hourly sweep deletes expired rows. "Logout everywhere" deletes all of the user's sessions.
- Passwords use argon2id. After 5 failures in 15 min the account locks for 15 min, plus an IP rate limit.
- CSRF: double-submit token (a separate non-httpOnly cookie, echoed in `X-CSRF-Token`) on every unsafe method.

## 6. Image pipeline

Admin upload → multer (memory, 5 MB, images only, magic-byte check) → Cloudinary **signed** upload (folder `<CLOUDINARY_FOLDER>/products/<id>`, default `amir_parfume`, read by `lib/cloudinary-config.ts`, D-070) → `publicId`, width and height stored → the client builds URLs with `lib/image.ts`: one named preset per use (ratio, crop, srcset widths, `f_auto,q_auto`, blurred preview), rendered by `components/ui/picture.tsx` (D-072). Images are never served by the API server.

## 7. Caching

In-memory TTL cache (60 s) in the api for catalog facets, settings, wilaya rates and the till's search list. Every successful admin write, a placed order and the hourly auto-release clear it; a load still running when it is cleared answers its caller but is not kept (server audit B7). Public GETs send `Cache-Control: public, max-age=60, stale-while-revalidate=300` plus an ETag. Hashed assets are `immutable, max-age=31536000`.
