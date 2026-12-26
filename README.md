# Krikbuzz Live

A real-time cricket match centre: live scoreboard, ball-by-ball feed over native WebSockets,
predictions with a leaderboard, moderated fan chat, AI commentary that can't invent facts, and
"Ask the match" answered from the database.

| Read | For |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the parts fit together, data model, security, scaling |
| [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) | The code path for every feature, and the three interview answers |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | Load-test measurements (up to 10,000 WebSocket clients) |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Every design decision and its reason (D-001 …) |
| [docs/PROGRESS.md](docs/PROGRESS.md) | What is done, what is next |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Deploying to Render |

## Layout

| Path | Purpose |
|---|---|
| `apps/api` | NestJS backend: REST under `/api`, WebSocket at `/ws`, serves the built web app |
| `apps/web` | React + Vite frontend |
| `scripts/` | Load test, burst test, contract check against a running deployment |
| `docs/` | Architecture, walkthrough, performance, decisions, progress, deployment |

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

## Deployment

One Render web service + Render Postgres, defined in [`render.yaml`](render.yaml).
Step-by-step guide: [`docs/DEPLOY.md`](docs/DEPLOY.md). After deploying, run
`npm run contract-check -- --url https://<your-app>.onrender.com`.
