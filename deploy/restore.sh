#!/usr/bin/env bash
# Puts a backup in place of the live database. On the server:
#   sudo bash restore.sh chess-hub-2026-12-24T030000.db.gz
# The database it replaces is moved aside, not deleted.
set -euo pipefail

file="${1:-}"
data=/var/lib/chess-hub
if [[ $EUID -ne 0 || ! -f "$file" ]]; then echo "Use: sudo bash restore.sh <backup.db.gz>"; exit 1; fi

aside="$data/replaced-$(date -u +%Y%m%d%H%M%S)"
work="$data/restoring"
trap 'rm -rf -- "$work"' EXIT
install -d -o chess-hub -g chess-hub -m 700 "$work"
install -o chess-hub -g chess-hub -m 600 "$file" "$work/backup.db.gz"
# Unpacked and checked first, while the site is still up. A damaged backup stops here.
runuser -u chess-hub -- node /opt/chess-hub/current/server/src/ops/run-backup.ts restore "$work/backup.db.gz" "$work/chess-hub.db"

systemctl stop chess-hub
install -d -o chess-hub -g chess-hub -m 700 "$aside"
for part in "$data"/chess-hub.db*; do if [[ -e "$part" ]]; then mv "$part" "$aside/"; fi; done
mv "$work/chess-hub.db" "$data/chess-hub.db"
systemctl start chess-hub
echo "Done. The old database is in $aside. Delete that folder once you're happy: it holds people's data."
