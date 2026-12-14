# AGENTS.md — rules for contributors and AI agents

**Read first, every session:** this file → `docs/PROGRESS.md` (latest entry) → `docs/TASKS.md` → whichever of `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/SECURITY.md`, `docs/SEO.md` the task touches. Don't re-scan the whole codebase when the docs answer the question.

## Project
Amir Parfume: perfume e-commerce + admin + POS for one shop in Mohammadia (Algiers). Cash on delivery, 69 wilayas, French (default) + Arabic (RTL). Product facts are in `PRODUCT.md` and `docs/PROJECT.md`.

## Stack
pnpm workspaces · `client/`: React + Vite + TS, React Router (framework mode, SSR for the storefront, D-019), Tailwind, Motion: CSS, plus `motion/mini` (WAAPI) for the fly-to-cart only (D-047, D-091), react-i18next, axios · `server/`: Express + TS, Prisma + PostgreSQL, Zod, cookie sessions, multer → Cloudinary · Vitest, ESLint, Prettier.

## Commands
| | |
|---|---|
| `pnpm dev` | client (5173, proxies /api) + server (4000) in watch mode |
| `pnpm check` | lint + typecheck + test + `pnpm audit --prod`. **Must be green before you finish.** Server tests need the local PostgreSQL running (localhost:5432, real Postgres, D-031, D-081). |
| `pnpm --filter server db:migrate` | create and apply a new migration (dev) |
| `pnpm --filter server db:seed` | idempotent seeds from `server/prisma/seeds/*.json` |
| `SEED_DEMO=true SEED_DEMO_PASSWORD=... pnpm --filter server db:seed` | same, plus demo products, the five `demo.*` staff accounts (that password) and 40 demo orders (D-065); refused when `NODE_ENV=production` |
| `pnpm --filter server db:generate` | regenerate the Prisma client |
| `pnpm docs:catalog` | regenerate `docs/catalog/*.md` |
| `BASE=… ADMIN_USER=… ADMIN_PASSWORD=… pnpm --filter client i18n:walk` | FR/AR walk of a running stack: storefront FR + AR and admin AR at 360 and 1280, checks `dir`/`lang`, overflow, raw keys, French words on Arabic screens, page errors; screenshots in `client/.i18n-walk/` (D-098) |
| `pnpm --filter server images:fetch` | download the brand and note pictures listed in `seeds/image-sources.json` from Wikimedia Commons, with credits (D-068; `NODE_USE_ENV_PROXY=1` behind a proxy) |
| `pnpm --filter server user:recover -- --username <u>` | owner recovery (server shell only) |
| `client/scripts/subset-fonts.sh` | rebuild the WOFF2 font subsets |

## Folder map
See §3 of the brief, mirrored in `docs/ARCHITECTURE.md`. Server feature code lives in `server/src/modules/<name>/` (routes, controller, service, schema, tests). Client: `client/src/root.tsx` + `client/src/routes.ts` (React Router app directory = `src`, D-019), storefront pages in `client/src/pages/`, admin pages in `client/src/pages/admin/` (lazy, client-only). Node 24 comes from pnpm `devEngines`, so always run tools through `pnpm`.

## Rules
1. **Prisma:** every schema change is a new migration. **Never edit an applied migration.** Seeds use `upsert` and read JSON.
2. **Money** is integer DA. **Never trust client prices, fees or totals.** The server recomputes them.
3. **Every admin route declares a permission** with `requirePermission()` (deny by default). `permissions.test.ts` fails on any unguarded route. Hiding a button is not security. Add role-matrix cases for each new route. Admin writes go through `audit()`.
4. **Validate** params, query and body with Zod. Don't log PII (phone, address, name).
5. **i18n/RTL:** no hard-coded UI strings. One word per concept: `docs/GLOSSARY.md` (tested). Physical left/right classes fail the lint, and physical CSS properties fail a test (D-098). Every customer-facing field has FR + AR. Use logical CSS properties (`ms-`, `me-`, `start`, `end`), never left or right. Mirror directional icons. Isolate numbers with units as LTR runs.
6. **Design:** follow `docs/DESIGN.md` tokens. Run the **Impeccable** audit on any UI change and log it in `docs/PROGRESS.md`. Never: eyebrow labels above headings, emoji icons, gradient text, invented stats or reviews.
7. **Performance:** storefront initial JS < 172 KB gzip (raised from 170 KB by the owner on 2026-12-13, D-094). Admin code never imported from storefront routes. Images go through `lib/image.ts` (Cloudinary `f_auto,q_auto`, srcset, explicit size).
8. **SEO:** new public pages ship with title, description, canonical, hreflang and JSON-LD where relevant (`docs/SEO.md`).
9. Follow `docs/SECURITY.md` and `docs/SEO.md` checklists.
10. **Finish a task by** running `pnpm check`, then updating `docs/PROGRESS.md` (dated entry) and `docs/TASKS.md`.
11. **Never commit or push.** Agents leave every change uncommitted in the working tree, even when a task brief asks for a commit; the owner reviews and commits. No `git commit`, `git push`, `git commit --amend`, rebase or reset of existing commits.

## Conventions
TypeScript strict, no `any` (use `unknown` + narrowing). Named exports. File names in kebab-case, components in PascalCase. Commit messages (written by the owner): conventional commits (`feat(orders): …`).
