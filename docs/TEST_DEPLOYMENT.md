# Test deployment — free staging

> Prepared in Phase 9; goes live once the owner has created the accounts below (it needs their logins and secrets). Not run yet.

| Piece | Service | Notes |
|---|---|---|
| web (SSR storefront + admin) | **Vercel** | React Router Vercel preset (`@vercel/react-router`, added when staging is created, only when `VERCEL=1` so the VPS build is unchanged); `vercel.json` rewrite `/api/:path*` → Render URL so cookies stay first-party |
| api | **Render** (free web service) | cold start of about 30–50 s after 15 min idle, so expect a slow first request; `/api/v1/health` for the health check. Build: `pnpm install --frozen-lockfile && pnpm --filter server build`; pre-deploy: `pnpm --filter server db:deploy`; start: `pnpm --filter server start` |
| Database | **Supabase** Postgres | `DATABASE_URL` = **pooled** (port 6543, `?pgbouncer=true&connection_limit=1`) for the app; `DIRECT_URL` = direct (5432) for `prisma migrate deploy` |
| Images | **Cloudinary** | separate `amir-staging` folder; signed uploads |

## Env per service (names only; values never committed)
- api: `NODE_ENV=production`, `HOST=0.0.0.0` (required in production since security audit S5; Render reaches the api on every interface), `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`, `INTERNAL_API_KEY` (same as web; required in production, the api refuses to start without it), `CORS_ORIGINS` (the Vercel URL), `PUBLIC_SITE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`, `TRUST_PROXY` (see below), `SUPERADMIN_USERNAME`, `SUPERADMIN_NAME`, `SUPERADMIN_PASSWORD` (seed only), `SEED_DEMO=true`
- web: `API_INTERNAL_URL` (the Render URL, for SSR loaders), `INTERNAL_API_KEY`, `VITE_PUBLIC_SITE_URL` (**build time**: canonical, hreflang and sitemap URLs), `SITE_NOINDEX=1`

## Visitor IP on staging (D-050)
- **SSR calls:** Vercel sets `X-Real-IP` to the visitor's address on every function request, so the web app forwards it with `INTERNAL_API_KEY` as in production.
- **Browser calls** reach Render through the Vercel rewrite, so there are two proxies (Vercel, then Render's own). Start with `TRUST_PROXY=2`. Then sign in once with a wrong password from a known address and read Render's log: the `"event":"auth.login_failed"` line shows the `ip` the api saw. If it is a Vercel or Render address rather than yours, raise or lower `TRUST_PROXY` by one and try again.

## Notes
- With `SITE_NOINDEX=1`, every web response (pages, data requests, robots.txt, sitemap) carries `X-Robots-Tag: noindex, nofollow` and robots.txt disallows everything. Tested on the production build.
- Seeds run against staging with demo data (`SEED_DEMO=true`). Since D-065 the seed refuses demo data when `NODE_ENV=production`, which the staging api uses: run the seed as a one-off command with `NODE_ENV=development SEED_DEMO=true SEED_DEMO_PASSWORD=… pnpm --filter server db:seed` against the staging `DATABASE_URL`.
- Staging is a test copy: never put real customer data in it.
