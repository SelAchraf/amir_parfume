# Test deployment — free staging

> Skeleton (Phase 1); completed and tested in Phase 9.

| Piece | Service | Notes |
|---|---|---|
| web (SSR storefront + admin) | **Vercel** | React Router Vercel preset; `vercel.json` rewrite `/api/:path*` → Render URL so cookies stay first-party |
| api | **Render** (free web service) | cold start of about 30–50 s after 15 min idle, so expect a slow first request; `/api/v1/health` for the health check |
| Database | **Supabase** Postgres | `DATABASE_URL` = **pooled** (port 6543, `?pgbouncer=true&connection_limit=1`) for the app; `DIRECT_URL` = direct (5432) for `prisma migrate deploy` |
| Images | **Cloudinary** | separate `amir-staging` folder; signed uploads |

## Env per service (names only; values never committed)
- api: `NODE_ENV`, `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`, `CORS_ORIGINS`, `CLOUDINARY_URL`, `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` (seed only)
- web: `API_INTERNAL_URL` (for SSR loaders), `VITE_PUBLIC_SITE_URL` (**build time**: canonical, hreflang and sitemap URLs), `SITE_NOINDEX=1` (robots.txt disallows everything on staging)

## Notes
- Staging sends `X-Robots-Tag: noindex` on every response.
- Seeds run against staging with demo products only.
