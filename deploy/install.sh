#!/usr/bin/env bash
# Puts a new version live. deploy.ps1 runs this on the server:
#   sudo bash install.sh <folder holding code.tar and pages.tar>
# If the new version isn't healthy, the old one goes straight back.
set -euo pipefail

incoming="$1"
base=/opt/chess-hub
release="$base/releases/$(date -u +%Y%m%d%H%M%S)"
previous="$(readlink -f "$base/current" || true)"
[[ -d "$previous" ]] || previous=""

point_to() { ln -sfn "$1" "$base/next" && mv -T "$base/next" "$base/current"; }
healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS -m 2 http://127.0.0.1:3001/api/health >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

for setting in CONTACT_EMAIL GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do
  if ! grep -qE "^$setting=.+" /etc/chess-hub.env; then echo "$setting is empty. Fill it in: sudo nano /etc/chess-hub.env"; exit 1; fi
done

echo "== Unpacking"
mkdir -p "$release/client/dist"
tar -xf "$incoming/code.tar" -C "$release"
tar -xf "$incoming/pages.tar" -C "$release/client/dist"

echo "== Installing libraries"
(cd "$release" && npm ci --omit=dev -w server -w shared --no-audit --no-fund --loglevel=error)
chown -R root:root "$release"
chmod -R a+rX "$release"

if [[ -n "$previous" && -f /var/lib/chess-hub/chess-hub.db ]]; then
  echo "== Backing up before changing anything"
  runuser -u chess-hub -- env DATABASE_PATH=/var/lib/chess-hub/chess-hub.db BACKUP_FOLDER=/var/lib/chess-hub/backups \
    node "$previous/server/src/ops/run-backup.ts" backup
fi

echo "== Switching over"
point_to "$release"
systemctl restart chess-hub
if healthy; then
  echo "Live: $(basename "$release")"
  # Keep the newest three, so there is always one to go back to.
  ls -1d "$base"/releases/* | sort | head -n -3 | while read -r old; do rm -rf -- "$old"; done
  exit 0
fi

echo "The new version did not start. Its last words:"
journalctl -u chess-hub -n 25 --no-pager || true
if [[ -n "$previous" ]]; then
  point_to "$previous"
  systemctl restart chess-hub
  if healthy; then echo "Went back to $(basename "$previous"), which is running."; else echo "The old version did not start either."; fi
else
  systemctl stop chess-hub
fi
rm -rf -- "$release"
exit 1
