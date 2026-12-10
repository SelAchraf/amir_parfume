# Amir Parfume

Online shop, admin panel and in-store POS for **Amir Parfume** (« امير للعطور »), a perfume shop in Mohammadia, Algiers. Cash on delivery to all 69 wilayas, in French and Arabic.

> Status: **Phase 2 done** (scaffold, tooling, database, seeds). See `docs/PROGRESS.md`.

## Where things are
- `PRODUCT.md`: who it's for and what it must do
- `docs/`: project, architecture, decisions, design, security, SEO, deployment, tasks, progress
- `docs/design/logo/`: logo set (SVG + PNG) and its build script

## Getting started
```bash
pnpm install                          # pnpm downloads Node 24 for this repo (devEngines)
cp server/.env.example server/.env    # set SESSION_SECRET, SUPERADMIN_USERNAME/PASSWORD; SEED_DEMO=true + SEED_DEMO_PASSWORD for demo data
pnpm --filter server db:deploy && pnpm --filter server db:seed
pnpm dev                              # http://localhost:5173 (FR) and /ar (AR); API on :4000
pnpm check                            # lint + typecheck + tests + audit
```

## Local database
Development uses the machine's own PostgreSQL 18 on `localhost:5432` (no Docker). Create the role and the dev database once:
```bash
sudo -u postgres psql -c "CREATE USER amir WITH PASSWORD 'amir_dev' CREATEDB;"
sudo -u postgres createdb -O amir amir_parfume
```
`server/.env.example` already points at `postgresql://amir:amir_dev@localhost:5432/amir_parfume`. The test database `amir_parfume_test` is created and migrated automatically by the server tests (`CREATEDB` is what allows that).
