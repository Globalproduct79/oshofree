#!/usr/bin/env bash
# Replace the local oshofree database with the committed snapshot (db/snapshot.sql.gz).
# DESTRUCTIVE to your local data: the oshofree database is dropped and rebuilt as the snapshot.
# The test database (oshofree_test) is untouched.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f db/snapshot.sql.gz ] || { echo "db/snapshot.sql.gz is missing — git pull, or ask for a fresh one (npm run db:snapshot)"; exit 1; }
CTR=$(docker compose ps -q postgres)
[ -n "$CTR" ] || { echo "Postgres is not running — start it with: docker compose up -d"; exit 1; }

echo "Dropping and rebuilding the oshofree database from db/snapshot.sql.gz…"
docker exec "$CTR" psql -U oshofree -d template1 -qc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='oshofree' AND pid<>pg_backend_pid()" >/dev/null
docker exec "$CTR" psql -U oshofree -d template1 -qc "DROP DATABASE IF EXISTS oshofree"
docker exec "$CTR" psql -U oshofree -d template1 -qc "CREATE DATABASE oshofree"
gunzip -c db/snapshot.sql.gz | docker exec -i "$CTR" psql -U oshofree -d oshofree -q

echo "Restored. Your database now matches the snapshot exactly."
