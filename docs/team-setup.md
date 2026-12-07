# Team setup — same code, same data, one command

This gets you a running OshoFree that is **identical to the lead's machine**: the same code, the same
database (campaigns, sharers, named consumers, payouts, invoices — everything), the same logins.

## What you need installed

- **Docker Desktop** (runs Postgres for you) — https://www.docker.com/products/docker-desktop/
- **Node 20 or newer** — `nvm install 20` if you use nvm
- **Git** access to this repository

Nothing else. You do not need Postgres installed on your machine; it runs in Docker on port **5433**
so it never collides with a Postgres you already have.

## Set up (first time)

```bash
git clone https://github.com/Globalproduct79/oshofree.git
cd oshofree
npm run setup
```

That one command:

1. creates your `.env` from `.env.example` (dev defaults — nothing to fill in),
2. starts Postgres in Docker and waits for it to be ready,
3. installs dependencies (`npm ci`),
4. restores the committed database snapshot (`db/snapshot.sql.gz`) so your database is an exact
   copy of the one the snapshot was taken from.

Then:

```bash
npm run dev
```

and open **http://localhost:3100**.

| Sign in as | Email | Password |
|---|---|---|
| Brand (Kola Bright) | `tunde@kolabright.demo` | `password` |
| Global (platform operator) | `admin@oshofree.demo` | `password` |

## Staying in sync with the shared data

The database travels in the repo as **`db/snapshot.sql.gz`**. The flow is:

- **Lead** (when the shared data should change): `npm run db:snapshot`, then commit `db/snapshot.sql.gz`.
  The snapshot goes into the repository, so it must only ever be taken from a database holding
  **demo data** — never real people's numbers, real API keys or real accounts.
- **Everyone else**: `git pull`, then `npm run db:restore`.

`db:restore` **drops and rebuilds your local `oshofree` database** as an exact copy of the snapshot —
anything you created locally in the app is gone after it. That is the point: one source of truth.
Your test database (`oshofree_test`) is never touched.

Code alone (no data change)? Just `git pull` — restore only when the snapshot file changed.

## The commands

| Command | What it does |
|---|---|
| `npm run setup` | Everything, from a fresh clone. Safe to re-run. |
| `npm run db:restore` | Replace your local database with the committed snapshot. |
| `npm run db:snapshot` | Dump your local database into `db/snapshot.sql.gz` (lead's job). |
| `npm run dev` | The app on http://localhost:3100. |
| `npm test` | The unit suite (own database; run **one** test process at a time). |

## If something goes wrong

- **"Docker is not running"** — open Docker Desktop, wait for the whale, run `npm run setup` again.
- **Port 5433 already in use** — an old container or another project holds it: `docker ps`, stop the
  holder, run `npm run setup` again.
- **Postgres did not come up** — `docker compose logs postgres` says why; usually a half-started
  container: `docker compose down && npm run setup`.
- **App runs but pages look stale or 404** — stop the dev server, `rm -rf .next`, `npm run dev`.
- **`db/snapshot.sql.gz` missing after clone** — `git pull`; if it is still missing, ask the lead to
  run `npm run db:snapshot` and commit it.

## Rules of the road

- Branch flow is **feature → `staging` → `main`** — never commit straight to `main`.
- Never run two test processes at once: the unit and e2e suites share `oshofree_test` and will
  deadlock each other.
- The schema comes from `prisma/migrations` only; the snapshot already contains the applied
  migration history, so a restore leaves Prisma in a consistent state.
