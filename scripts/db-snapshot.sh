#!/usr/bin/env bash
# Dump the local oshofree database into db/snapshot.sql.gz — the file the whole team restores from.
# Run it whenever your local data should become the team's data, then commit the file.
#
# DEMO DATA ONLY. The snapshot is committed to the repository, so everything in the database at the
# moment you run this becomes visible to everyone who can read the repo. Never run it against a
# database holding real people's numbers, real API keys or a real admin account.
set -euo pipefail
cd "$(dirname "$0")/.."

CTR=$(docker compose ps -q postgres)
[ -n "$CTR" ] || { echo "Postgres is not running — start it with: docker compose up -d"; exit 1; }

echo "This snapshot will be committed and visible to everyone who can read the repository."
echo "Make sure the database holds demo data only — no real people, keys or accounts."

docker exec "$CTR" pg_dump -U oshofree -d oshofree --no-owner --no-privileges | gzip -9 > db/snapshot.sql.gz
ls -lh db/snapshot.sql.gz
echo "Snapshot written. Commit db/snapshot.sql.gz so the team can restore exactly this database."
