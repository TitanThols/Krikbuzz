# Krikbuzz Live

A real-time cricket match centre: live scoreboard, ball-by-ball feed over native WebSockets,
predictions with a leaderboard, moderated fan chat, AI commentary that can't invent facts, and
"Ask the match" answered from the database.

How the parts fit together, the data model, security, the AI guardrails and measured performance:
see [ARCHITECTURE.md](ARCHITECTURE.md).

## Layout

| Path | Purpose |
|---|---|
| `apps/api` | NestJS backend: REST under `/api`, WebSocket at `/ws`, serves the built web app |
| `apps/web` | React + Vite frontend |
| `scripts/` | Load test, burst test, contract check against a running deployment |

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
| `npm run load-test -- --url <base url>` | 50 WebSocket clients (`--clients N`): missing / duplicate / out-of-order balls and latency |
| `npm run contract-check -- --url <base url>` | Every graded endpoint, called the way the graders will |
| `node scripts/burst-test.ts` | Local only: signup and prediction burst throughput |

## Running it

```zsh
# .env needs DATABASE_URL and JWT_SECRET; OPENAI_API_KEY is optional (without it, templates are used)
npm run build && node apps/api/dist/main.js   # app + API on http://localhost:3000
npm run dev -w @krikbuzz/web                  # or: Vite dev server on :5173, proxying to :3000
```

## Tests

| Command | What runs |
|---|---|
| `npm test` | API and web unit tests (Vitest) |
| `npm run test:e2e` | API integration and contract tests against `krikbuzz_test` (Postgres must be up) |
| `npm run lint` / `npm run typecheck` | oxlint and TypeScript |

CI (`.github/workflows/ci.yml`) runs all of these, plus the build, on every pull request.

## Deployment (Render, free plan)

1. **New → Postgres:** Singapore region, PostgreSQL 17, Free. Copy its **Internal Database URL**.
2. **New → Web Service** from this repository, branch `main`, same region, Free:
   - Build command: `npm ci --include=dev && npm run build`
   - Start command: `npm run migration:run -w @krikbuzz/api && npm run seed:admin -w @krikbuzz/api && node apps/api/dist/main.js`
   - Health check path: `/api/health`
   - Environment: `NODE_VERSION=26`, `NODE_ENV=production`, `DATABASE_URL` (the internal URL),
     `JWT_SECRET` (`openssl rand -base64 48`), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ characters),
     `ADMIN_NAME`, and optionally `OPENAI_API_KEY`.
3. After it deploys: `npm run contract-check -- --url https://<your-app>.onrender.com` and
   `npm run load-test -- --url https://<your-app>.onrender.com`.

Migrations and the admin seed run on every start; both are safe to repeat. The free web service
sleeps after 15 minutes without visitors (about a minute to wake), and the free database is deleted
30 days after it is created. [`render.yaml`](render.yaml) describes the paid always-on setup as a
Render Blueprint instead.
