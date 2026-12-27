# Krikbuzz Live

A real-time cricket match centre. A simulated T20 match runs around the clock, and every ball reaches
every fan over a native WebSocket within milliseconds, with no gaps or duplicates after a reconnect.
Fans can predict the next over, climb a leaderboard, chat, read AI commentary, and ask questions that
are answered from the database, never made up.

For how the parts fit together, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Features

- **Live scoreboard and ball-by-ball feed:** the score, batters, bowler and chase equation update on
  every ball. A reconnecting browser asks for everything after the last ball it saw (`since`) and
  catches up exactly.
- **Scorecard:** batting and bowling tables for both innings.
- **Predictions and leaderboard:** before an over starts, fans pick how many runs it will go for
  (`0-5`, `6-10` or `11+`). The right bucket scores 10 points and the neighbouring bucket 3. Points are
  settled in the same database transaction as the ball that ends the over.
- **Fan chat:** rate limited and moderated, with a local blocklist first, then OpenAI moderation.
- **AI commentary:** a one-line description of each ball. The model may use only the facts of that
  ball; any other number or name is rejected and a template line is used instead.
- **Ask the match:** questions such as "Who is the top scorer?" or "What do they need?". The model only
  picks one of eight typed queries, the server runs fixed parameterised SQL, and the answer is built
  from the result.
- **Works without an AI key:** commentary and Ask fall back to templates, and chat to the local
  blocklist.
- **Offline scorecard:** the app shell is cached by a service worker, and the last scorecard is kept
  on the device, so the page still opens without a connection and goes live again by itself.
- **Accessible:** keyboard navigation, visible focus, labelled inputs, a live region that announces
  wickets and the end of each over, reduced motion support, and a layout that works at 360px. Checked
  with axe-core.

## Tech stack

| Part | Technology |
|---|---|
| Backend | NestJS 12, TypeScript, native WebSockets (`ws` via `@nestjs/platform-ws`) |
| Database | PostgreSQL 17, TypeORM with hand-written migrations |
| Frontend | React 19, Vite 8, TypeScript |
| Auth | JWT bearer tokens, argon2id password hashing |
| AI | OpenAI Responses API and moderation endpoint, behind a provider interface |
| Tests | Vitest (unit, integration, contract and load tests) |
| Hosting | Render (one web service plus Postgres) |

The API serves the built web app, so the whole product runs on one origin: REST under `/api` and the
WebSocket at `/ws`.

## API

All request and response bodies are JSON. Routes marked 🔒 need `Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | `{"status":"ok"}` |
| `POST` | `/api/auth/signup` | `{name, email, password}` → `{token, user}` |
| `POST` | `/api/auth/login` | `{email, password}` → `{token, user}` |
| `GET` | `/api/auth/me` 🔒 | The logged-in user |
| `GET` | `/api/matches` | All matches, including `demo` |
| `GET` | `/api/matches/:id` | Match summary and full scorecard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | `{balls}`: every ball after `since` |
| `GET` | `/api/matches/:id/commentary` | Recent commentary lines |
| `POST` | `/api/matches/:id/predictions` 🔒 | `{innings, over, bucket}` for an over that has not started (`over` counts from 0) |
| `GET` | `/api/matches/:id/predictions/me` 🔒 | The fan's own predictions |
| `GET` | `/api/matches/:id/leaderboard` | Prediction points, highest first |
| `GET` | `/api/matches/:id/chat` | Recent chat messages |
| `POST` | `/api/matches/:id/chat` 🔒 | `{text}`, up to 280 characters, 5 per 10 s |
| `POST` | `/api/matches/:id/ask` 🔒 | `{question}`, up to 200 characters, 5 per 30 s → `{answer}` |
| `POST` | `/api/matches/:id/simulate` 🔒 admin | `{action: "ball" \| "new-run"}`: bowl the next ball now, or start a new match |

Invalid input returns `400`, a missing or bad token `401`, a fan calling an admin route `403`, and a
rate limit `429` with `Retry-After`.

## WebSocket

```
wss://<host>/ws?matchId=demo&since=<last seq>
```

No token is needed. Without `since`, the socket receives new messages only. With `since`, it first
receives every stored ball after that `seq`, in order, then continues live. Invalid parameters close
the socket with code `1008`.

Every message has a `type`:

| `type` | When | Contains |
|---|---|---|
| `ball` | Every delivery | `seq` (increasing integer), innings, over, ball, runs, extras, wicket, score, batters and bowler |
| `commentary` | Shortly after each ball | The same `seq` and one line of text, with `source` `llm` or `template` |
| `leaderboard` | After each over | The new standings |
| `chat` | Each accepted chat message | Author and text |

```json
{ "type": "ball", "matchId": "demo", "seq": 1042, "innings": 2, "over": 13, "ball": 4,
  "runs": 4, "wicket": null, "score": { "runs": 97, "wickets": 4, "overs": "13.4", "target": 161 } }
```

(Shortened: a real ball message has more fields.)

## Getting started

**You need:** Node.js 26 (see `.nvmrc`) and Docker.

```bash
cp .env.example .env        # then set JWT_SECRET: openssl rand -base64 48
npm install
npm run db:up               # Postgres 17 on localhost:5433 (dev and test databases)
npm run db:migrate          # create the tables
npm run build
node apps/api/dist/main.js  # app and API on http://localhost:3000
```

The demo match starts by itself. For frontend work with hot reload, keep the server running and also
start Vite, at http://localhost:5173 (it forwards `/api` and `/ws` to port 3000):

```bash
npm run dev -w @krikbuzz/web
```

To create the admin account, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, then run
`npm run db:seed:admin`.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | `postgres://` connection string |
| `JWT_SECRET` | Yes | At least 32 characters; the server refuses to start without it |
| `PORT` | No | Default `3000` |
| `NODE_ENV` | No | `development`, `test` or `production` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | For the admin seed | Password of at least 12 characters |
| `OPENAI_API_KEY` | No | Turns on AI commentary, Ask rewording and OpenAI moderation |
| `OPENAI_MODEL` | No | Model for commentary and Ask (default `gpt-6-luna`) |
| `AI_TIMEOUT_MS`, `MODERATION_TIMEOUT_MS` | No | How long to wait for OpenAI before falling back (defaults 3000 and 1500) |

Settings are validated at start-up, so a missing or malformed value stops the server with a clear
message. `.env` is ignored by git; `.env.example` holds placeholders only.

## Scripts

| Command | What it does |
|---|---|
| `npm run build` | Build the API and the web app |
| `npm run lint` / `npm run typecheck` | oxlint and TypeScript |
| `npm test` | Unit tests for the API and the web app |
| `npm run test:e2e` | API integration and contract tests against the `krikbuzz_test` database |
| `npm run db:up` / `npm run db:down` | Start or stop the local Postgres container (data is kept) |
| `npm run db:psql` | Open a `psql` shell in the container |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:check` | Fail if the entities and migrations have drifted apart |
| `npm run db:seed:admin` | Create or update the admin account |
| `npm run contract-check -- --url <url>` | Call every graded endpoint on a running deployment |
| `npm run load-test -- --url <url>` | Connect WebSocket clients (`--clients N`, default 50) and check for missing, duplicate or out-of-order balls and latency |

## Testing

```bash
npm run db:up
npm run lint && npm run typecheck && npm test && npm run test:e2e
```

- **Unit tests** cover the scoring engine, prediction windows and points, reconnect backoff, feed state
  and the AI guardrails.
- **Integration tests** run against a real Postgres. They include a replay race (balls committed
  while a reconnecting client is catching up), concurrent predictions on the over boundary, and
  hallucination tests with a model that lies.
- **Contract tests** call every endpoint the way the graders do.
- **Load tests** check 50 and 1,000 WebSocket clients in CI. Locally, one instance served 10,000
  clients with nothing missing and a p95 latency of 152 ms (details in
  [ARCHITECTURE.md](ARCHITECTURE.md)).

CI (`.github/workflows/ci.yml`) runs lint, typecheck, all tests, the build and a schema drift check on
every pull request.

## Deployment (Render, free plan)

1. **New → Postgres:** Singapore region, PostgreSQL 17, Free. Copy its **Internal Database URL**.
2. **New → Web Service** from this repository, branch `main`, same region, Free:
   - Build command: `npm ci --include=dev && npm run build`
   - Start command: `npm run migration:run -w @krikbuzz/api && npm run seed:admin -w @krikbuzz/api && node apps/api/dist/main.js`
   - Health check path: `/api/health`
   - Environment: `NODE_VERSION=26`, `NODE_ENV=production`, `DATABASE_URL` (the internal URL),
     `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, and optionally `OPENAI_API_KEY`.
3. Once it is live, run `npm run contract-check -- --url https://<your-app>.onrender.com` and
   `npm run load-test -- --url https://<your-app>.onrender.com`.

Migrations and the admin seed run on every start, and both are safe to repeat. On the free plan the
service sleeps after 15 minutes without visitors and takes about a minute to wake, and the database is
deleted 30 days after it is created. [`render.yaml`](render.yaml) describes a paid, always-on setup as
a Render Blueprint.

## Project structure

```
apps/
  api/                 NestJS backend
    src/
      auth/            signup, login, JWT guards and roles
      scoring/         pure scoring engine
      simulator/       the demo match: one transaction per ball
      matches/         match, scorecard and ball history endpoints
      realtime/        WebSocket gateway, replay and live fan-out
      predictions/     predictions, settlement and leaderboard
      chat/            fan chat, rate limit and moderation
      ai/              language model provider and grounding check
      commentary/      AI ball commentary with template fallback
      ask/             Ask the match: typed queries and fixed SQL
      database/        data source, migrations and admin seed
    test/              integration, contract and load tests
  web/                 React frontend
    src/
      components/      match hero, tabs, feed, scorecard and panels
      feed/            WebSocket connection, reconnect and feed state
      match/           snapshot loading and the live score view
      offline/         saved scorecard for offline use
    public/            service worker, manifest and icons
scripts/               contract check, load test and burst test
docker/                local Postgres initialisation
```
