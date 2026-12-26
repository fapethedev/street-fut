#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DATABASE_URL="${DATABASE_DIRECT_URL:-${DATABASE_URL:-}}"

if [ -z "$DATABASE_URL" ]; then
  echo "[backup] ERROR: DATABASE_URL or DATABASE_DIRECT_URL must be set" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/street-fut-${STAMP}.dump"

echo "[backup] Dumping PostgreSQL database to ${OUT_FILE}..."
pg_dump --format=custom --no-owner --no-acl --dbname="$DATABASE_URL" --file="$OUT_FILE"

echo "[backup] Verifying archive integrity..."
pg_restore --list "$OUT_FILE" > /dev/null

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name 'street-fut-*.dump' -type f -mtime +"${RETENTION_DAYS}" -delete

echo "[backup] Done: ${OUT_FILE}"
