#!/usr/bin/env bash
# One command from a fresh clone to a running OshoFree with the same database as the snapshot's author.
# Safe to re-run: it only creates what is missing, except the database, which it rebuilds from the snapshot.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v docker >/dev/null || { echo "Install Docker Desktop first: https://www.docker.com/products/docker-desktop/"; exit 1; }
command -v node   >/dev/null || { echo "Install Node 20 or newer first (for example: nvm install 20)"; exit 1; }
docker info >/dev/null 2>&1   || { echo "Docker is installed but not running — open Docker Desktop and try again."; exit 1; }

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example (dev defaults; nothing to fill in for local work)."
fi

echo "Starting Postgres (Docker, port 5433)…"
docker compose up -d
CTR=$(docker compose ps -q postgres)
for _ in $(seq 1 60); do
  docker exec "$CTR" pg_isready -U oshofree -q 2>/dev/null && break
  sleep 1
done
docker exec "$CTR" pg_isready -U oshofree -q || { echo "Postgres did not come up — check: docker compose logs postgres"; exit 1; }

echo "Installing dependencies…"
npm ci

echo "Restoring the shared database snapshot…"
bash scripts/db-restore.sh

cat <<'EOF'

Done — same code, same data as the snapshot.

  npm run dev          then open http://localhost:3100
  Sign in as a brand:  tunde@kolabright.demo / password
  Sign in as Global:   admin@oshofree.demo  / password

  npm test             the unit suite (uses its own oshofree_test database)
EOF
