#!/usr/bin/env bash
# Build and switch to a new release (DEPLOYMENT.md §4).
#   deploy/scripts/release.sh [git-ref]          (default: main)
# Runs as the `amir` user. Layout under $AMIR_ROOT (default /srv/amir):
#   repo/            bare clone of the git repository (`git clone --bare <url> repo`)
#   releases/<ts>/   one directory per release
#   current ->       symlink to the live release
#   shared/.env.api  api environment (mode 600); also read by `prisma migrate deploy`
#   shared/.env.web  web environment; VITE_* values are baked in at build time
# A failed health check puts the previous release back automatically.
set -Eeuo pipefail
export PRISMA_HIDE_UPDATE_MESSAGE=1

REF="${1:-main}"
ROOT="${AMIR_ROOT:-/srv/amir}"
KEEP="${AMIR_KEEP_RELEASES:-5}"
RESTART_CMD="${AMIR_RESTART_CMD:-sudo /usr/bin/systemctl restart amir-api amir-web}"
API_HEALTH="${AMIR_API_HEALTH:-http://127.0.0.1:4000/api/v1/health}"
WEB_HEALTH="${AMIR_WEB_HEALTH:-http://127.0.0.1:3000/robots.txt}"  # web process up; the api check covers the DB

log() { printf '[release %s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { log "ERROR: $*"; exit 1; }

[[ -d "$ROOT/repo" ]] || die "$ROOT/repo missing: git clone --bare <url> $ROOT/repo"
[[ -f "$ROOT/shared/.env.api" && -f "$ROOT/shared/.env.web" ]] || die "missing $ROOT/shared/.env.api or .env.web"

exec 9>"$ROOT/.release.lock"
flock -n 9 || die "another release is running"

log "fetching $REF"
git -C "$ROOT/repo" fetch --quiet --prune origin '+refs/heads/*:refs/heads/*' '+refs/tags/*:refs/tags/*' 2>/dev/null \
  || log "fetch skipped (no origin remote)"
COMMIT="$(git -C "$ROOT/repo" rev-parse --verify "$REF^{commit}")" || die "unknown ref $REF"

TS="$(date +%Y%m%d%H%M%S)"
DIR="$ROOT/releases/$TS"
mkdir -p "$DIR"
git -C "$ROOT/repo" archive "$COMMIT" | tar -x -C "$DIR"
echo "$COMMIT" > "$DIR/REVISION"
log "release $TS from $REF (${COMMIT:0:12})"

cleanup_failed() { log "build failed, removing $DIR"; rm -rf "$DIR"; }
trap cleanup_failed ERR

# The api's .env serves prisma.config.ts (dotenv) during migrate deploy; systemd reads the same file.
ln -s "$ROOT/shared/.env.api" "$DIR/server/.env"

cd "$DIR"
log "installing dependencies (frozen lockfile)"
pnpm install --frozen-lockfile --reporter=append-only >/dev/null

log "building"
# shellcheck disable=SC1091 # server-side secrets file
( set -a; . "$ROOT/shared/.env.web"; set +a; pnpm build ) >/dev/null

log "applying migrations"
( cd server && pnpm exec prisma migrate deploy )

trap - ERR

PREV="$(readlink -f "$ROOT/current" 2>/dev/null || true)"
switch_to() {
  ln -sfn "$1" "$ROOT/current.tmp"
  mv -Tf "$ROOT/current.tmp" "$ROOT/current"
}

healthy() {
  local _
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 3 "$API_HEALTH" >/dev/null 2>&1 && curl -fsS --max-time 5 -o /dev/null "$WEB_HEALTH" 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  return 1
}

log "switching current -> $TS"
switch_to "$DIR"
$RESTART_CMD 9>&-  # the release lock must not outlive this script

if healthy; then
  log "healthy"
else
  if [[ -n "$PREV" && -d "$PREV" ]]; then
    log "health check failed: back to $(basename "$PREV")"
    switch_to "$PREV"
    $RESTART_CMD 9>&-  # the release lock must not outlive this script
    if healthy; then
      log "previous release is serving again"
    else
      log "previous release is not healthy either: check journalctl -u amir-api -u amir-web"
    fi
  fi
  die "release $TS is not healthy (kept in releases/ for inspection)"
fi

log "keeping the last $KEEP releases"
CURRENT="$(readlink -f "$ROOT/current")"
mapfile -t OLD < <(find "$ROOT/releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r | tail -n +"$((KEEP + 1))")
for r in "${OLD[@]}"; do
  [[ "$ROOT/releases/$r" == "$CURRENT" ]] || rm -rf "${ROOT:?}/releases/$r"
done
log "done: $TS (${COMMIT:0:12})"
