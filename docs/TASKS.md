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
- Deferred: CSV product import (with Stock in Phase 5), TOTP 2FA for super-admin (Phase 8), full audit-log page (Phase 7 dashboard)

## Phase 4 — Storefront ✅ (awaiting owner review)
- [x] Public API `/api/v1/store`: settings, nav, home, listing with disjunctive facets and search, product (301/404/410), categories, brands, pages, delivery rates + communes, quote, order, tracking; rate limits; cache invalidated by admin writes (D-033)
- [x] Checkout: server totals, atomic stock reservation, order numbers, honeypot / fill-time / blacklist / per-phone and per-IP limits / duplicate flag (D-034)
- [x] Storefront FR + AR (RTL): home « Vitrine », listings (all, gender, category, brand, search) with URL filters + mobile sheet, product page (gallery + zoom, sizes, live price/stock, pyramid, indicators, « Inspiré de », delivery estimate, related, sticky mobile bar, WhatsApp order), cart drawer + page, one-page COD checkout, confirmation, tracking, favourites, brands, CMS pages (server-sanitized, map on Contact), 404/410
- [x] SEO: meta, canonical, hreflang, OG, JSON-LD Store / Product / Breadcrumb / FAQPage
- [ ] **Owner:** browse the shop (`pnpm dev` → http://localhost:5173, `/ar` for Arabic) and place a test order
- Deferred per D-037: sitemap/robots (Phase 7), motion polish + CSP + per-locale dictionaries (Phase 8)

## Phase 5 — Orders admin, delivery fees, stock, settings, users (next)
- [ ] Orders list + filters, detail, status flow, confirmation-call queue, call log, edit items/fees, invoice / delivery note print, CSV export, new-order sound + badge
- [ ] Stock adjustments with reasons + movement history + low stock; CSV product import
- [ ] Delivery fees editor (69 wilayas, bulk), store settings editor, CMS editor (sanitize on write), phone blacklist

## Phases 3–9
See §13 of the brief. Broken into tasks when each phase starts.
