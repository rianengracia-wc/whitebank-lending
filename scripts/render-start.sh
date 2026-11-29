#!/bin/sh
# Render start command: migrate, seed, then serve. A free database can be slow to wake and the data source
# gives up after 2 s, so the migration is tried a few times. Never prints the database URL.
set -e
tries=5
i=1
until node apps/api/dist/migrate.js run; do
  if [ "$i" -ge "$tries" ]; then
    echo "Migrations failed after $tries attempts; not starting." >&2
    exit 1
  fi
  echo "Migration attempt $i of $tries failed; retrying in 3 s." >&2
  i=$((i + 1))
  sleep 3
done
node apps/api/dist/seed.js
exec node apps/api/dist/main.js
