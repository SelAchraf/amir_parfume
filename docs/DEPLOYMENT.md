# Deployment — Hostinger VPS (production)

Files live in `deploy/`. Rehearsed on 2026-12-02 (Phase 9): releases, automatic rollback and `rollback.sh` against a local copy of the layout; the nginx site in the official nginx image in front of the production build; encrypted backup and scratch restore in a `postgres:18` container; scripts pass shellcheck; systemd units pass `systemd-analyze verify`. **Not yet run on the real VPS**: that needs the server and the domain.

## Target
Ubuntu 24.04 LTS VPS · Node 24 from the NodeSource apt repository (patched by unattended-upgrades; systemd needs a fixed `/usr/bin/node`) · pnpm · PostgreSQL · nginx · Certbot · systemd units `amir-web` (127.0.0.1:3000) and `amir-api` (127.0.0.1:4000).

| Path | What |
|---|---|
| `deploy/scripts/provision.sh` | one-time server setup (§1–3) |
| `deploy/scripts/release.sh` | build and switch to a release (§4) |
| `deploy/scripts/rollback.sh` | put an earlier release back (§5) |
| `deploy/nginx/amir.conf`, `amir-tls.conf` | site and TLS snippet (§6) |
| `deploy/systemd/*` | `amir-api`, `amir-web`, `amir-backup` + timer |
| `deploy/fail2ban/*` | sshd jail and the sign-in jail |
| `deploy/scripts/backup.sh`, `restore.sh` | nightly backup and restore test (§8) |

## 1. Server hardening (`provision.sh`)
From your computer: `scp -r deploy you@server:` then on the server `sudo bash deploy/scripts/provision.sh <domain> ~/.ssh/authorized_keys`.

It installs the packages, sets the timezone to Africa/Algiers and turns on automatic security updates (reboot at 04:30 when needed). It also creates the `deploy` user (SSH key login, sudo) and the `amir` user (runs the apps, no login shell). SSH is set to keys only with no root login, and only `deploy` may log in. **Before you close your session, check that `ssh deploy@server` works from a second terminal.** Then it sets up UFW (22, 80, 443 only) and fail2ban (sshd, plus 20 refused sign-ins in 15 min → banned for 1 h). Running it twice is safe.

## 2. PostgreSQL
`provision.sh` creates the `amir` database and the `amir` role (no superuser, no CREATEDB). Connections are local only. The connection URL is written once to `/root/amir-database-url`: move it into `.env.api`, then delete the file.

## 3. App layout and secrets
```
/srv/amir/repo             bare git clone (git clone --bare <url> /srv/amir/repo)
/srv/amir/releases/<ts>/   one folder per release, last 5 kept
/srv/amir/current          symlink to the live release
/srv/amir/shared/.env.api  mode 600, owner amir
/srv/amir/shared/.env.web  mode 600
/srv/amir/shared/.env.backup
/srv/amir/backups/         encrypted dumps
```
**`.env.api`**: `DATABASE_URL`, `SESSION_SECRET` (`openssl rand -base64 48`), `INTERNAL_API_KEY` (`openssl rand -hex 32`, **same value** in `.env.web`), `CORS_ORIGINS=https://<domain>`, `PUBLIC_SITE_URL=https://<domain>`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER=amir_parfume` (D-070), `SUPERADMIN_USERNAME`, `SUPERADMIN_NAME`, `SUPERADMIN_PASSWORD` (first seed only, then remove it), `SEED_DEMO=false`. `TRUST_PROXY` stays at its default of 1 (nginx). systemd sets `HOST=127.0.0.1` and `NODE_ENV=production`. With `NODE_ENV=production` the api refuses to start without `HOST` and `INTERNAL_API_KEY` (security audit S5).

**`.env.web`**: `API_INTERNAL_URL=http://127.0.0.1:4000`, `VITE_PUBLIC_SITE_URL=https://<domain>` (baked into the build: canonical URLs, hreflang, sitemap and whether HSTS is sent), `INTERNAL_API_KEY`. Never set `SITE_NOINDEX` in production.

**`.env.backup`**: see §8.

## 4. Release (`release.sh`)
As `amir` (`sudo -u amir -H bash`): `/srv/amir/current/deploy/scripts/release.sh main`. For the very first release use the copy from your upload: `bash ~/deploy/scripts/release.sh main`.

Steps: lock (one release at a time) → `git fetch` → `git archive <ref>` into `releases/<ts>` → `pnpm install --frozen-lockfile` → `pnpm build` with `.env.web` loaded → `prisma migrate deploy` → atomic symlink switch → `systemctl restart amir-api amir-web` (the only sudo right `amir` has) → health check (api `/api/v1/health`, which includes the database, and web `/robots.txt`) for 30 s → keep the last 5 releases. **If the health check fails, the previous release is put back automatically** and the failed one stays in `releases/` for inspection. A failed build never touches `current`.

**What a restart costs (D-094).** On SIGTERM the api stops accepting connections, lets requests in flight and a running hourly job finish, closes the database pool and exits, within 10 s (systemd's `TimeoutStopSec` is 15). For the second or so the api is down, nginx answers 502. Checkout and the till retry once by themselves after 1.5 s, using the same order key, so a send caught by the restart never makes a second order. A shop page loaded at that moment shows « La boutique ne répond pas » with « Réessayer » (503 and `Retry-After`).

**First deploy only**, after the first release: `cd /srv/amir/current/server && pnpm db:seed` (settings, wilayas and communes, catalogue reference data, CMS pages, the super-admin). Then remove `SUPERADMIN_PASSWORD` from `.env.api` and sign in to change the password. Seeds are idempotent, but do not rerun them casually.

## 5. Rollback (`rollback.sh`)
`/srv/amir/current/deploy/scripts/rollback.sh` goes back one release; `rollback.sh <ts>` goes to a named one. Migrations are forward-only, so before rolling back over a schema change, check `git log <old>..<new> -- server/prisma/migrations`. Additive migrations (all of them so far) are safe for the older build.

## 6. nginx
`provision.sh` installs the site with the domain filled in and the TLS snippet. The site is **enabled after §7**. What it does: HTTP → HTTPS, `www` → apex, TLS 1.2+, HTTP/2, gzip (brotli once `libnginx-mod-http-brotli-filter` is installed), `server_tokens off`. `/api` goes to 4000 and everything else to 3000. `/assets` gets `immutable` for one year and `/fonts` 30 days. Body limit is 6 MB (photos are 5 MB each), and `/api/v1/auth/login` is held to 10 requests/min per IP on top of the api's own limits.

- **Visitor IP (D-050):** nginx overwrites `X-Real-IP` and `X-Forwarded-For` with the peer address and **removes** any `X-Visitor-IP` / `X-Internal-Key` a client sends. Tested: 305 outside requests with the real key and forged headers all fell into one rate-limit bucket.
- **Access log without query strings** (`log_format amir`): an admin search can put a phone number in a URL. Tested: a phone in `?q=` never reached the log. The web process's own per-request log goes nowhere (`StandardOutput=null`), and its errors still reach journald.
- **Request id (D-094):** nginx makes `$request_id`, sends it to both apps as `X-Request-Id` and writes it at the end of each access-log line. The api and the web log the same id, and error pages show its first 8 characters as « Référence ». To find a failure the owner reports: `journalctl -u amir-api -u amir-web | grep <8 chars>` and `grep <8 chars> /var/log/nginx/amir.access.log`.
- **Static caching:** the year-long `immutable` header on `/assets/` (30 days on `/fonts/`) is added only to successful answers (no `always`). A 404 for a chunk an old tab asks for after a deploy is therefore never cached, and the page reloads itself once to pick up the new build.
- Do **not** add `Content-Security-Policy`, `X-Frame-Options` or `Strict-Transport-Security` in nginx: the apps send them (D-048 web nonce, helmet on the api). Two CSP headers both apply, and a stricter nginx copy would break hydration. Rotating `SESSION_SECRET` signs everyone out **and** disables every 2FA authenticator (D-049).

## 7. TLS
DNS: `A` (and `AAAA` if the VPS has IPv6) for `<domain>` and `www.<domain>` → the VPS.
```
# first certificate: nothing serves port 80 yet, so certbot runs its own server
sudo systemctl stop nginx
sudo certbot certonly --standalone -d <domain> -d www.<domain>
sudo ln -s /etc/nginx/sites-available/amir.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl start nginx
# renewals go through the site's /.well-known/acme-challenge/ location, no downtime
sudo certbot reconfigure --cert-name <domain> --webroot -w /var/www/certbot --deploy-hook "systemctl reload nginx"
sudo certbot renew --dry-run
sudo systemctl list-timers | grep certbot          # auto-renewal timer is active
```
Check: `curl -I https://<domain>` shows `strict-transport-security` and a `content-security-policy` with a nonce. SSL Labs should give A or A+.

## 8. Backups
`/srv/amir/shared/.env.backup` (mode 600):
```
BACKUP_DATABASE_URL=postgresql://amir:…@127.0.0.1:5432/amir
AGE_RECIPIENT=age1…            # public key only
RCLONE_REMOTE=<remote>:amir-backups   # off-server copy (Backblaze B2, Google Drive, …)
RCLONE_CONFIG=/srv/amir/shared/rclone.conf
```
Make the key pair **on your own computer**: `age-keygen -o amir-backup.key`. Keep `amir-backup.key` in two safe places (password manager + USB). Only the public line `age1…` goes on the server. Then: `sudo systemctl start amir-backup` once and check `journalctl -u amir-backup`. The timer runs every night at 03:30. Retention: 14 daily copies and 8 weekly (Sunday) copies on the server. A dump is never written to disk unencrypted.

**Off-server copies cannot be deleted from the server (security audit S3).** The script uses `rclone copy --immutable`, never `sync`: it only adds new files. On Backblaze B2:
1. Create a private bucket `amir-backups` and give it a **lifecycle rule** that keeps files 120 days (14 daily and 8 weekly copies fit well inside it).
2. Create an **application key restricted to that bucket** with `listBuckets, listFiles, readFiles, writeFiles` only (no `deleteFiles`). That key goes in `rclone.conf` on the server. Keep the master key off the server.
3. Optional: turn on B2 Object Lock for the bucket, so not even the master key can delete a copy before its date.
If the server is ever taken over, the attacker can read the encrypted dumps (useless without the `age` key) but cannot remove or replace them.

**Monthly restore test** (on your computer or the server, with the identity file brought in temporarily):
```
RESTORE_ADMIN_URL=postgresql://<role that may CREATE DATABASE>@…/postgres \
  deploy/scripts/restore.sh amir-YYYY-MM-DD_0330.dump.age amir-backup.key
```
It restores into `amir_restore_test`, prints migration, user, product and order counts and the latest order date, then drops it (`--keep` to inspect). It refuses the live database name. Rehearsed: 4 migrations, 1 user, 22 products restored.

**Real restore** (data loss): `sudo systemctl stop amir-api amir-web` → `age -d -i amir-backup.key <file> | pg_restore --clean --if-exists --no-owner --no-privileges -d "$DATABASE_URL"` → `sudo systemctl start amir-api amir-web` → check the latest orders in the admin.

## 9. Logs
journald keeps 30 days (max 1 GB): `journalctl -u amir-api -f`. The api logs JSON with customer PII redacted at the source.
- **Failures (D-094):** each 5xx is one line `"msg":"request failed"` with `requestId`, method, route pattern (never the path values), status, code and user id. A database outage writes one line per 10 s with `skippedSinceLast`. A crash outside a request writes one `"level":60` (fatal) line, then the process exits and systemd restarts it. The web writes one JSON line `"msg":"api call failed"` per failed api call (path without its query), to stderr, so journald keeps it.
- **Health:** `GET /api/v1/health` answers `{"status":"ok","db":"up"}`, or 503 `degraded/down` within 2 s when the database does not answer. Failed sign-ins are logged as `"event":"auth.login_failed"` with the reason, account id and IP, never the typed username. nginx: `/var/log/nginx/amir.*.log`, rotated by Ubuntu's logrotate.

## 10. Search Console
Add a *Domain* property and verify it with the DNS TXT record Google gives. Under Sitemaps, submit `https://<domain>/sitemap.xml`. Check that `https://<domain>/robots.txt` lists the sitemap and does **not** say `Disallow: /` (that happens only when `SITE_NOINDEX=1`). Run the Rich Results Test on one product URL (Product + Breadcrumb) and on `/page/faq` (FAQPage). Ask for indexing of `/` and `/ar` with URL Inspection.

## Open
- Domain not chosen yet (see PROJECT.md). The VPS run of §1–§8 happens once the server and domain exist.
