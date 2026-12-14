#!/usr/bin/env bash
# Nightly encrypted database backup (DEPLOYMENT.md §8), run by amir-backup.timer.
# Environment (/srv/amir/shared/.env.backup, mode 600):
#   BACKUP_DATABASE_URL  postgresql://… of the app database (read access is enough)
#   AGE_RECIPIENT        public key from `age-keygen` (the private key is kept OFF the server)
#   RCLONE_REMOTE        optional off-server copy target, e.g. b2:amir-backups. Its key must be unable to
#                        delete (Backblaze B2 application key without deleteFiles): retention there is the
#                        bucket's lifecycle rule, so a compromised server cannot wipe the copies (security audit S3).
#   RCLONE_CONFIG        optional, e.g. /srv/amir/shared/rclone.conf
#   BACKUP_DIR           default /srv/amir/backups
# Keeps 14 daily and 8 weekly (Sunday) copies here. The remote only ever receives new files.
set -Eeuo pipefail
umask 077

: "${BACKUP_DATABASE_URL:?BACKUP_DATABASE_URL is required}"
: "${AGE_RECIPIENT:?AGE_RECIPIENT is required}"
DIR="${BACKUP_DIR:-/srv/amir/backups}"
DAILY_KEEP="${BACKUP_DAILY_KEEP:-14}"
WEEKLY_KEEP="${BACKUP_WEEKLY_KEEP:-8}"

log() { printf '[backup] %s\n' "$*"; }

mkdir -p "$DIR/daily" "$DIR/weekly"
STAMP="$(date +%Y-%m-%d_%H%M)"
FILE="$DIR/daily/amir-$STAMP.dump.age"
TMP="$FILE.partial"
trap 'rm -f "$TMP"' EXIT

# Custom format (compressed, restorable table by table); never written unencrypted.
pg_dump --format=custom --no-owner --no-privileges --dbname="$BACKUP_DATABASE_URL" | age -r "$AGE_RECIPIENT" > "$TMP"
[[ -s "$TMP" ]] || { log "empty dump"; exit 1; }
mv "$TMP" "$FILE"
log "wrote $(basename "$FILE") ($(du -h "$FILE" | cut -f1))"

if [[ "$(date +%u)" == "7" ]]; then
  cp "$FILE" "$DIR/weekly/"
  log "weekly copy kept"
fi

prune() { # dir keep: names sort by date, so the oldest come first
  local files=("$1"/amir-*.dump.age) n
  [[ -e "${files[0]}" ]] || return 0
  n=$(( ${#files[@]} - $2 ))
  (( n > 0 )) && rm -f "${files[@]:0:n}"
  return 0
}
prune "$DIR/daily" "$DAILY_KEEP"
prune "$DIR/weekly" "$WEEKLY_KEEP"

if [[ -n "${RCLONE_REMOTE:-}" ]]; then
  # copy, never sync: nothing is deleted on the remote. --immutable refuses to replace a file already there.
  rclone copy "$DIR" "$RCLONE_REMOTE" --immutable --include 'daily/amir-*.dump.age' --include 'weekly/amir-*.dump.age'
  log "copied to $RCLONE_REMOTE"
else
  log "WARNING: RCLONE_REMOTE not set, the backup exists only on this server"
fi
