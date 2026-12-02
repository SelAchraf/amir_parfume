# Deployment — Hostinger VPS (production)

> Skeleton (Phase 1). Commands and files are filled in and tested in Phase 9; scripts will live in `deploy/`.

## Target
Ubuntu LTS VPS · Node LTS (via nvm, version from `.nvmrc`) · pnpm · PostgreSQL · nginx · Certbot · systemd units `amir-web` (port 3000) and `amir-api` (port 4000).

## Outline
1. **Server hardening:** non-root deploy user, SSH keys only, `PasswordAuthentication no`, UFW (22/80/443), fail2ban, unattended-upgrades, timezone Africa/Algiers.
2. **PostgreSQL:** database `amir`, app role with only the privileges it needs (no superuser), local connections only.
3. **App layout:** `/srv/amir/releases/<timestamp>`, `/srv/amir/current` symlink, `/srv/amir/shared/.env.{api,web}` (mode 600).
4. **Release** (`deploy/scripts/release.sh`): fetch → `pnpm install --frozen-lockfile` → `pnpm build` → `pnpm --filter server exec prisma migrate deploy` → switch the symlink → `systemctl reload` → health check `/api/v1/health` → keep the last 5 releases.
5. **Rollback** (`rollback.sh`): point the symlink at the previous release and restart. Migrations are forward-only, so a release that changed the schema needs a compatible previous build.
6. **nginx:** HTTP→HTTPS, TLS 1.2+, HSTS, gzip + brotli, `server_tokens off`, `/api` → 4000, everything else → 3000, `/assets` immutable cache. Do **not** add a second `Content-Security-Policy`, `X-Frame-Options` or `Strict-Transport-Security` in nginx for these locations: the apps already send them (D-048, helmet on the API), and two CSP headers both apply, so a looser nginx copy breaks nothing but a stricter one breaks hydration (the per-request nonce). `/assets` and `/fonts` may add `X-Content-Type-Options: nosniff`. Rotating `SESSION_SECRET` signs everyone out **and** disables every 2FA authenticator (D-049).
7. **TLS:** `certbot --nginx -d <domain> -d www.<domain>`, auto-renew timer.
8. **Backups:** nightly `pg_dump -Fc` → encrypted with `age` → copied off-server; 14 daily and 8 weekly copies kept; restore is tested monthly with `deploy/scripts/restore.sh` into a scratch database.
9. **Logs:** journald + logrotate for nginx; app logs are JSON without PII.
10. **Search Console:** add a *Domain* property and verify it with the DNS TXT record Google gives. Under Sitemaps, submit `https://<domain>/sitemap.xml`. Check that `https://<domain>/robots.txt` lists the sitemap and does **not** say `Disallow: /` (that happens only when `SITE_NOINDEX=1`). Run the Rich Results Test on one product URL (Product + Breadcrumb) and on `/page/faq` (FAQPage). Ask for indexing of `/` and `/ar` with URL Inspection.

## Open
- Domain not chosen yet (see PROJECT.md).
