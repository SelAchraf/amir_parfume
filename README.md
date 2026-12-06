# Amir Parfume

Online shop, admin panel and in-store POS for **Amir Parfume** (« امير للعطور »), a perfume shop in Mohammadia, Algiers. Cash on delivery to all 69 wilayas, in French and Arabic.

> Status: **Phase 2 done** (scaffold, tooling, database, seeds). See `docs/PROGRESS.md`.

## Where things are
- `PRODUCT.md`: who it's for and what it must do
- `docs/`: project, architecture, decisions, design, security, SEO, deployment, tasks, progress
- `docs/design/mockups/`: homepage directions (open the HTML files in a browser; add `#ar` for Arabic)
- `docs/design/logo/`: logo set (SVG + PNG) and its build script

## Getting started
```bash
pnpm install                          # pnpm downloads Node 24 for this repo (devEngines)
pnpm db:up                            # Postgres 18 in docker on localhost:5433
cp server/.env.example server/.env    # set SESSION_SECRET, SUPERADMIN_USERNAME/PASSWORD; SEED_DEMO=true + SEED_DEMO_PASSWORD for demo data
pnpm --filter server db:deploy && pnpm --filter server db:seed
pnpm dev                              # http://localhost:5173 (FR) and /ar (AR); API on :4000
pnpm check                            # lint + typecheck + tests + audit
```
