#!/bin/bash
# Logical backup of the SAARTHI PostgreSQL database. Read-only: never modifies the database.
# Usage: DATABASE_URL=postgresql://user:pass@host:5432/saarthi scripts/ops/backup.sh [backup_dir]
# Restore (DESTRUCTIVE to the target database; get approval first):
#   pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" <file.dump>
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL (plain postgresql:// form, not postgresql+psycopg://)}"
DIR="${1:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$DIR"
OUT="$DIR/saarthi-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-privileges --file="$OUT" "$DATABASE_URL"
pg_restore --list "$OUT" >/dev/null   # verify the archive is readable
echo "backup ok: $OUT ($(du -h "$OUT" | cut -f1))"
find "$DIR" -name 'saarthi-*.dump' -mtime +"$KEEP_DAYS" -print -delete
