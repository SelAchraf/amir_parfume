#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 VPS (DEPLOYMENT.md §1–3). Run as root:
#   sudo bash provision.sh <domain> <ssh-public-key-file>
# Safe to run again. It does NOT touch DNS, TLS (certbot runs after DNS points here) or secrets.
set -Eeuo pipefail

DOMAIN="${1:?usage: provision.sh <domain> <ssh-public-key-file>}"
PUBKEY_FILE="${2:?usage: provision.sh <domain> <ssh-public-key-file>}"
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "bad domain"; exit 1; }
[[ -s "$PUBKEY_FILE" ]] || { echo "no SSH public key in $PUBKEY_FILE"; exit 1; }
[[ $EUID -eq 0 ]] || { echo "run as root"; exit 1; }

log() { printf '\n== %s\n' "$*"; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"   # the deploy/ folder

log "packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq ca-certificates curl gnupg git ufw fail2ban unattended-upgrades \
  nginx certbot python3-certbot-nginx postgresql age rclone

if ! command -v node >/dev/null || [[ "$(node -v)" != v24.* ]]; then
  log "Node 24 (NodeSource apt repo, so unattended-upgrades patches it)"
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -q && apt-get install -yq nodejs
fi
corepack enable pnpm 2>/dev/null || npm install -g pnpm

log "timezone and automatic security updates"
timedatectl set-timezone Africa/Algiers
dpkg-reconfigure -f noninteractive unattended-upgrades
cat > /etc/apt/apt.conf.d/52amir-unattended <<'EOF'
Unattended-Upgrade::Origins-Pattern { "origin=Ubuntu,archive=${distro_codename}-security"; "origin=Node Source"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
EOF

log "users: deploy (SSH, sudo) and amir (runs the apps, no shell login)"
id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "" deploy
usermod -aG sudo deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy "$PUBKEY_FILE" /home/deploy/.ssh/authorized_keys
id amir >/dev/null 2>&1 || adduser --system --group --home /srv/amir --shell /usr/sbin/nologin amir

log "SSH: keys only, no root login"
cat > /etc/ssh/sshd_config.d/10-amir.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
X11Forwarding no
AllowUsers deploy
EOF
sshd -t && systemctl reload ssh

log "firewall: 22, 80, 443 only (3000 and 4000 stay on loopback)"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

log "fail2ban: sshd + repeated 429s on the login route"
install -m 644 "$HERE/fail2ban/amir-login.conf" /etc/fail2ban/filter.d/amir-login.conf
install -m 644 "$HERE/fail2ban/jail.local" /etc/fail2ban/jail.d/amir.local
systemctl enable --now fail2ban && systemctl restart fail2ban

log "PostgreSQL: database amir, role amir (no superuser, local only)"
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='amir'" | grep -q 1; then
  PGPASS="$(openssl rand -hex 24)"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q -c "CREATE ROLE amir LOGIN PASSWORD '$PGPASS' NOSUPERUSER NOCREATEDB NOCREATEROLE"
  sudo -u postgres createdb -O amir amir
  echo "DATABASE_URL=postgresql://amir:$PGPASS@127.0.0.1:5432/amir" > /root/amir-database-url
  chmod 600 /root/amir-database-url
  echo "   database URL written to /root/amir-database-url: move it into /srv/amir/shared/.env.api, then delete it"
fi

log "release layout under /srv/amir"
install -d -o amir -g amir -m 750 /srv/amir /srv/amir/releases /srv/amir/shared /srv/amir/backups
install -d -o amir -g amir -m 755 /var/www/certbot
for f in .env.api .env.web .env.backup; do
  [[ -f /srv/amir/shared/$f ]] || install -o amir -g amir -m 600 /dev/null "/srv/amir/shared/$f"
done

log "systemd units"
install -m 644 "$HERE"/systemd/amir-{api,web,backup}.service "$HERE"/systemd/amir-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable amir-api amir-web amir-backup.timer

log "sudo: amir may restart its two services, nothing else"
cat > /etc/sudoers.d/amir <<'EOF'
amir ALL=(root) NOPASSWD: /usr/bin/systemctl restart amir-api amir-web
EOF
chmod 440 /etc/sudoers.d/amir && visudo -cf /etc/sudoers.d/amir

log "nginx site for $DOMAIN"
install -m 644 "$HERE/nginx/amir-tls.conf" /etc/nginx/snippets/amir-tls.conf
sed "s/example\.dz/$DOMAIN/g" "$HERE/nginx/amir.conf" > /etc/nginx/sites-available/amir.conf
rm -f /etc/nginx/sites-enabled/default
echo "   enable it after certbot has a certificate (DEPLOYMENT.md §7)"

log "journald: keep app logs 30 days"
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nMaxRetentionSec=30day\nSystemMaxUse=1G\n' > /etc/systemd/journald.conf.d/amir.conf
systemctl restart systemd-journald

log "done. Next: DEPLOYMENT.md §3 (secrets), §7 (TLS), §4 (first release)"
