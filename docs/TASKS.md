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

## Phase 2 — Scaffold & data ✅ (awaiting owner review)
- [x] pnpm monorepo (Node 24 via devEngines), ESLint, Prettier, Vitest, `pnpm check` (lint + typecheck + test + audit), `.nvmrc`, `.editorconfig`, Renovate
- [x] Server: `config/env.ts` (Zod), `.env.example`, Express app (helmet CSP/HSTS, CORS allow-list, 100 kb limit, generic errors), health route, hourly session sweep
- [x] Prisma 7 schema (ARCHITECTURE.md §4) + migration `init`
- [x] Seeds (idempotent): settings (real store info), 69 wilayas + fees (placeholder, D-023) + 1,541 communes, 7 categories, 13 brands, 5 attributes, 36 notes, 6 CMS pages (FR/AR drafts), super-admin from env, 22 demo products (27 variants)
- [x] Owner-recovery CLI; `pnpm docs:catalog` → docs/catalog/*.md
- [x] Client: React Router 8 SSR scaffold, FR `/` + AR `/ar` with `lang`/`dir`, i18n, design tokens in Tailwind, self-hosted subset WOFF2 fonts, logo/favicons/OG in `public/`, holding page + 404 (real 404 status), SEO meta helper (canonical, hreflang)
- [ ] **Owner:** review the placeholder delivery fees (D-023), CMS page drafts, and demo product list

## Phase 3 — Auth, roles, admin shell, catalog CRUD (next)
- [ ] Sessions + CSRF + login/logout/lockout, role permissions matrix (D-015) + route-guard test
- [ ] Admin shell (lazy, client-only), users basics
- [ ] Catalog CRUD: products + variants + barcodes, categories, brands, attributes, notes, images (Cloudinary signed upload, drag-to-reorder), slug redirects, audit log

## Phases 3–9
See §13 of the brief. Broken into tasks when each phase starts.
