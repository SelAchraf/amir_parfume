#!/usr/bin/env bash
# Put the previous release (or a named one) back live (DEPLOYMENT.md §5).
#   deploy/scripts/rollback.sh             # the release just before `current`
#   deploy/scripts/rollback.sh 20270115093000
# Migrations are forward-only: rolling back over a schema change needs a build that works with
# the newer schema. Check `git log -- server/prisma/migrations` between the two revisions first.
set -Eeuo pipefail

ROOT="${AMIR_ROOT:-/srv/amir}"
RESTART_CMD="${AMIR_RESTART_CMD:-sudo /usr/bin/systemctl restart amir-api amir-web}"
API_HEALTH="${AMIR_API_HEALTH:-http://127.0.0.1:4000/api/v1/health}"

log() { printf '[rollback] %s\n' "$*"; }

CURRENT="$(basename "$(readlink -f "$ROOT/current")")"
if [[ $# -ge 1 ]]; then
  TARGET="$1"
else
  TARGET="$(find "$ROOT/releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort | awk -v c="$CURRENT" '$0 < c' | tail -n 1)"
fi
[[ -n "$TARGET" && -d "$ROOT/releases/$TARGET" ]] || { log "no release to roll back to (current: $CURRENT)"; exit 1; }
[[ "$TARGET" != "$CURRENT" ]] || { log "$TARGET is already live"; exit 0; }

log "$CURRENT -> $TARGET ($(cut -c1-12 "$ROOT/releases/$TARGET/REVISION" 2>/dev/null || echo '?'))"
ln -sfn "$ROOT/releases/$TARGET" "$ROOT/current.tmp"
mv -Tf "$ROOT/current.tmp" "$ROOT/current"
$RESTART_CMD

for _ in $(seq 1 30); do
  if curl -fsS --max-time 3 "$API_HEALTH" >/dev/null 2>&1; then log "healthy"; exit 0; fi
  sleep 1
done
log "api not healthy after rollback: journalctl -u amir-api -n 50"
exit 1
