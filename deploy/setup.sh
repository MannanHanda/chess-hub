#!/usr/bin/env bash
# Prepares a new Ubuntu server for Chess Hub. Run it once, as root:
#   sudo bash setup.sh your-address.app
# Safe to run again: it never replaces your settings or your data.
set -euo pipefail

domain="${1:-}"
if [[ ! "$domain" =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]]; then echo "Say which web address: sudo bash setup.sh your-address.app"; exit 1; fi
if [[ $EUID -ne 0 ]]; then echo "Run this with sudo"; exit 1; fi
here="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive

echo "== Spare memory. The free server has 1 GB, and installing needs a little more"
if [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

echo "== Node 26 and Caddy, from their makers' own package lists"
apt-get update -q
apt-get install -yq curl gnupg ca-certificates unattended-upgrades
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource.gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/nodesource.gpg
echo "deb [signed-by=/usr/share/keyrings/nodesource.gpg] https://deb.nodesource.com/node_26.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
printf 'Package: nodejs\nPin: origin deb.nodesource.com\nPin-Priority: 1001\n' > /etc/apt/preferences.d/nodesource
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
chmod a+r /usr/share/keyrings/nodesource.gpg /usr/share/keyrings/caddy-stable-archive-keyring.gpg
apt-get update -q
apt-get install -yq nodejs caddy

echo "== Security updates install themselves"
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades

echo "== A user with no password and no login, so a break-in to the app isn't a break-in to the server"
id chess-hub >/dev/null 2>&1 || useradd --system --home-dir /var/lib/chess-hub --shell /usr/sbin/nologin chess-hub
install -d -o chess-hub -g chess-hub -m 700 /var/lib/chess-hub /var/lib/chess-hub/backups
install -d /opt/chess-hub/releases

if [[ ! -f /etc/chess-hub.env ]]; then
  sed -e "s|YOUR_ADDRESS|$domain|" -e "s|MADE_BY_SETUP|$(openssl rand -hex 32)|" "$here/chess-hub.env" > /etc/chess-hub.env
fi
chown root:chess-hub /etc/chess-hub.env
chmod 640 /etc/chess-hub.env

install -m 644 "$here/chess-hub.service" /etc/systemd/system/chess-hub.service
systemctl daemon-reload
systemctl enable -q chess-hub

sed "s|YOUR_ADDRESS|$domain|" "$here/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl reload-or-restart caddy

echo
echo "Ready. Next:"
echo "  1. Fill in the empty lines:  sudo nano /etc/chess-hub.env"
echo "  2. From your own computer:   npm run deploy -- -Server $(logname 2>/dev/null || echo USER)@$domain"
