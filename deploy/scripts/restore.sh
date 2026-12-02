#!/usr/bin/env bash
# Restore a backup into a SCRATCH database and check it (DEPLOYMENT.md §8, monthly test).
#   deploy/scripts/restore.sh <backup.dump.age> <age-identity-file> [--keep]
# Environment: RESTORE_ADMIN_URL  postgresql://… of a role allowed to CREATE/DROP DATABASE
#              RESTORE_DB         scratch database name (default amir_restore_test)
# It never touches the live database. Restoring production for real is a manual, documented
# procedure (DEPLOYMENT.md §8) because it needs the api stopped first.
set -Eeuo pipefail

FILE="${1:?usage: restore.sh <backup.dump.age> <age-identity-file> [--keep]}"
IDENTITY="${2:?usage: restore.sh <backup.dump.age> <age-identity-file> [--keep]}"
KEEP="${3:-}"
: "${RESTORE_ADMIN_URL:?RESTORE_ADMIN_URL is required}"
DB="${RESTORE_DB:-amir_restore_test}"
[[ "$DB" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "bad RESTORE_DB"; exit 1; }
[[ "$DB" != "amir" ]] || { echo "refusing to restore over the live database name"; exit 1; }

log() { printf '[restore] %s\n' "$*"; }

# Same server and credentials, other database.
base="${RESTORE_ADMIN_URL%%\?*}"
query=""; [[ "$RESTORE_ADMIN_URL" == *\?* ]] && query="?${RESTORE_ADMIN_URL#*\?}"
SCRATCH_URL="${base%/*}/$DB$query"

psql -v ON_ERROR_STOP=1 -q --dbname="$RESTORE_ADMIN_URL" -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
log "decrypting and restoring $(basename "$FILE") into $DB"
age -d -i "$IDENTITY" "$FILE" | pg_restore --no-owner --no-privileges --exit-on-error --dbname="$SCRATCH_URL"

log "checks"
psql -v ON_ERROR_STOP=1 --dbname="$SCRATCH_URL" -At -F ' ' <<'SQL'
SELECT 'migrations', count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL;
SELECT 'users', count(*) FROM users;
SELECT 'products', count(*) FROM products;
SELECT 'orders', count(*) FROM orders;
SELECT 'latest_order', coalesce(max("createdAt")::text, 'none') FROM orders;
SQL

if [[ "$KEEP" == "--keep" ]]; then
  log "kept $DB for inspection; drop it with: psql \"\$RESTORE_ADMIN_URL\" -c 'DROP DATABASE $DB'"
else
  psql -q --dbname="$RESTORE_ADMIN_URL" -c "DROP DATABASE $DB"
  log "ok, $DB dropped"
fi
