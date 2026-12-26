#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS_ON_STARTUP:-false}" = "true" ]; then
  echo "[street-fut-api] Running Drizzle migrations..."
  (cd /app/apps/api && pnpm exec drizzle-kit migrate)
fi

exec "$@"
