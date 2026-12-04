#!/usr/bin/env bash
# Daily SQLite backup (R-01). Cron: 15 3 * * * ~/apps/jars/deploy/backup.sh
# Online-safe copy via sqlite3 .backup, gzip, keep the newest $KEEP files.
set -euo pipefail
ENV_FILE="${JARS_ENV_FILE:-$HOME/.config/jars/env}"
DB_PATH="$(grep -E '^DB_PATH=' "$ENV_FILE" | cut -d= -f2-)"
DEST="${JARS_BACKUP_DIR:-$HOME/apps/jars-data/backups}"
KEEP="${JARS_BACKUP_KEEP:-14}"
mkdir -p "$DEST" && chmod 700 "$DEST"
out="$DEST/jars-$(date +%Y%m%d-%H%M%S).db"
sqlite3 "$DB_PATH" ".backup '$out'"
sqlite3 "$out" "PRAGMA integrity_check;" | grep -qx ok
gzip -9 "$out"
chmod 600 "$out.gz"
ls -1t "$DEST"/jars-*.db.gz | tail -n +"$((KEEP + 1))" | xargs -r rm --
echo "backup ok: $out.gz"
