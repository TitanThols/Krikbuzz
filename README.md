# Krikbuzz Live

A real-time cricket match centre: live scoreboard, ball-by-ball feed over native WebSockets,
predictions with a leaderboard, moderated fan chat, and grounded AI commentary.

## Layout

| Path | Purpose |
|---|---|
| `apps/api` | NestJS backend: REST under `/api`, WebSocket at `/ws`, serves the built web app |
| `apps/web` | React + Vite frontend |
| `scripts/` | Operational scripts (load test, cache warm-up) |
| `docs/` | Progress log, architecture decisions, code walkthrough |

## Requirements

- Node.js 26 (see `.nvmrc`)
- Docker (for local PostgreSQL)

## Local setup

```zsh
cp .env.example .env      # then set JWT_SECRET (openssl rand -base64 48)
npm install
npm run db:up             # Postgres 17 on localhost:5433 (dev db + krikbuzz_test)
npm run db:migrate        # create the tables
```

| Script | What it does |
|---|---|
| `npm run db:up` | Start Postgres and wait until it is healthy |
| `npm run db:psql` | Open a `psql` shell inside the container |
| `npm run db:down` | Stop Postgres (data is kept in the `pgdata` volume) |
| `npm run db:migrate` | Build the API and apply pending migrations |
| `npm run db:check` | Fail if entities and migrations have drifted apart |
| `npm run db:seed:admin` | Create/update the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` |
| `npm run load-test -- --url <base url>` | 50 WebSocket clients: missing / duplicate / out-of-order balls and latency |

## Deployment

One Render web service + Render Postgres, defined in [`render.yaml`](render.yaml).
Step-by-step guide: [`docs/DEPLOY.md`](docs/DEPLOY.md).

More instructions are added as each part of the system lands.
