# Decisions

Short records of each architectural choice: what we picked, what else we considered, and why.
Revise these before interviews.

---

## D-001 · Monorepo with npm workspaces

- **Choice:** One repo, `apps/api` and `apps/web` as npm workspaces under a root `package.json`.
- **Alternatives:** Two repos; pnpm or Turborepo; one repo with two unrelated `package.json` files.
- **Why:** One `npm install`, one lockfile, one CI job. The deployed app is a single service anyway
  (NestJS serves the built web app). npm ships with Node, so there is no extra tool to explain.
- **Trade-off:** No build caching or task graph like Turborepo. That's fine for two apps.

## D-002 · No shared types package (for now)

- **Choice:** The web app keeps its own copy of the API and WebSocket message types.
- **Alternative:** `packages/shared` imported by both apps.
- **Why:** Wiring a TS workspace package into both the Nest build and Vite costs setup time we don't have.
- **Trade-off:** The frontend copy can drift. Server-side contract tests protect the real contract.

## D-003 · Native WebSockets, one origin

- **Choice:** `@nestjs/platform-ws` (the `ws` library), not Socket.IO. NestJS serves the built React
  app, so the frontend, `/api` and `/ws` share one URL.
- **Why:** The graders use a plain WebSocket client, and Socket.IO speaks its own protocol on top of
  WebSocket. One origin also means no CORS and one deployment.

## D-004 · Over numbering

- **Choice:** `over` is **zero-based** and `innings` is 1 or 2. A ball message carries the over it
  belongs to: `over: 18, ball: 3` displays as "18.3". The 6th legal ball is `over: 18, ball: 6`, and
  the score after it reads "19.0". Predictions use the same numbers.
- **Why:** It matches cricket notation, where 18.3 means 18 completed overs and 3 balls.

## D-005 · Prediction window

- **Choice:** Accept a prediction for any over in the **current innings that has not started**. An
  over starts with its first delivery, including a wide. An over that has started or finished
  returns 409. Over numbers outside 0–19 return 400.
- **Why:** Lenient enough that "current over + 1" always works. The server decides from match state,
  inside a transaction that locks the match row.

## D-006 · Innings ending mid-over

- **Choice:** Score the over using the actual runs. Mark predictions for later overs that will never
  be bowled as `void`. When a demo loop ends, void its remaining pending predictions.

## D-007 · WebSocket `since` handling

| Input | Behaviour |
|---|---|
| missing | live balls only, no replay |
| greater than the latest seq | live only |
| not a non-negative integer | send `{"type":"error"}` then close with code 1008 |
| unknown `matchId` | close with code 1008 |

- **Alternative rejected:** treating a missing `since` as `since=0`, which would send the whole
  history to every casual connection.

## D-008 · `POST /api/matches/:id/simulate` (admin)

- **Choice:** With no body, bowl the next ball immediately and return `{ ball }`. With
  `{"action":"new-run"}`, end the current loop, void its pending predictions and start the next
  seed. Both go through the simulator's single-writer lock, so the demo never stops.
- **Alternative rejected:** pause/resume, because it breaks "always live".

## D-009 · Replay history growth

- **Numbers:** 86,400 s / 2.5 s ≈ 34,560 balls/day. At about 350 B each, that's about 12 MB/day of JSON
  and about 15 MB/day in Postgres including indexes (about 450 MB/month).
- **Choice:** Keep the contract: `since=0` returns everything. Gzip HTTP responses. Stream replay in
  batches of 1,000 (`seq > last ORDER BY seq LIMIT 1000`) so memory stays flat. Keep payloads compact.
  The web app loads a snapshot (scorecard + last 30 balls) and connects with `since=lastSeq`.

## D-010 · Simulator restart recovery

- **Choice:** A pure function generates each loop's whole match from its seed. The `matches` row
  stores the seed and the next delivery index, updated in the same transaction as each ball. After a
  restart we regenerate from the seed and continue. Seq numbers continue without resetting.
- **Bonus:** Identical loops mean identical ball facts, which keeps the commentary cache warm (D-013).

## D-011 · Single simulator instance

- **Choice:** A session-level `pg_try_advisory_lock` held on a **dedicated** connection that is never
  returned to the pool. Standby instances retry every second. The unique `(match_id, seq)` constraint
  is the safety net. Ticks use a chained `setTimeout`, never `setInterval`, so they can't overlap.
- **Pitfall:** Taking a session lock on a pooled connection means the lock can be lost or leaked.
- **Trade-off:** During a rolling deploy, the lock handoff can create a gap longer than 3 seconds.

## D-012 · Hosting: Render

- **Status:** Chosen by the owner. Plan and pricing verified on 25 Dec (see D-033).
- **Requirements:** persistent WebSockets, never sleeps, one always-on instance, managed Postgres
  with room for about 500 MB/month.

## D-013 · AI provider and commentary caching

- **Provider:** OpenAI, behind an `LlmProvider` interface with three implementations: OpenAI,
  `MockProvider` for tests, and a template-only `NullProvider` (the app works without a key).
  Pricing and limits are verified in PR 10.
- **Cache key:** sha256 of the ball's cricket facts with keys in a fixed order, plus the prompt
  version and model. Seq, loop number and timestamps are excluded. Only validated LLM output is
  cached; template fallbacks are not.
- **Volume:** No cache would mean about 34,560 calls/day. With about 8 seeds × 250 balls, there are
  about 2,000 unique balls ever.

## D-014 · NestJS 12 tooling: ES modules, Vitest, oxlint

- **Choice:** Keep what `nest new` generates in NestJS 12: ES modules (`"type": "module"`),
  Vitest for tests, oxlint for linting.
- **Alternative:** Jest, as the original brief said. Jest's ES-module support is still experimental,
  so we'd need `--experimental-vm-modules` with ts-jest, or a CommonJS rewrite.
- **Why:** Vitest runs ES modules and TypeScript natively, and its API is Jest-compatible
  (`describe`/`it`/`expect`; `vi.fn()` instead of `jest.fn()`). The brief's testing goals are unchanged.
- **Consequence:** Relative imports need a `.js` extension (`./app.module.js`), even in `.ts` files.
  Node resolves the compiled output, and that is the file name it will see.
- **Removed from the scaffold:** `@nestjs/observe` (hosted telemetry that sends data to a third party
  and needs keys), `@nestjs/mau` and the `deploy` script (Nest's own hosting; we use Render), and
  generator-written `AGENTS.md`/`CLAUDE.md`.

## D-015 · Frontend dev setup: Vite proxy, one origin

- **Choice:** In dev, Vite (port 5173) proxies `/api` and `/ws` to NestJS (port 3000). In production,
  NestJS serves the built app. Either way, the browser only sees one origin.
- **Why:** No CORS configuration and no backend URL baked into the bundle. The frontend uses
  relative URLs (`/api/...`, `ws(s)://<same host>/ws`) everywhere.
- **Detail:** `ws: true` on the `/ws` proxy forwards the HTTP Upgrade handshake that WebSockets need.
- **Two TypeScript versions:** the web template pins TS 7 (the Go-based compiler); the Nest 12
  toolchain expects TS 6. npm workspaces put TS 6 at the root and nest TS 7 under `apps/web/node_modules`.

## D-016 · Local Postgres in Docker

- **Choice:** `postgres:17-alpine` via Docker Compose, on `127.0.0.1:5433`, with a named volume.
  An init script creates a second database, `krikbuzz_test`, for integration tests.
- **Why 17:** matches the local `psql` 17 client and is offered by Render (confirm in PR 6).
- **Why 5433 and 127.0.0.1:** a Homebrew Postgres already owns 5432. Binding to localhost keeps the
  weak dev password off the network.
- **Why a separate test database:** tests truncate tables between runs, and that must never touch dev data.
- **Gotcha:** `docker-entrypoint-initdb.d` scripts run **only when the volume is first created**.
  To re-run them: `docker compose down -v` (this deletes local data).
- **Config:** one root `.env` (copied from `.env.example`) feeds both Compose and the API.
  `.env.example` holds placeholders and local-only defaults; real secrets live only in `.env` and Render.

## D-017 · Health endpoint and shared app setup

- **Choice:** `GET /api/health` returns exactly `{ "status": "ok" }`. It is a **liveness** check and
  does not query the database.
- **Alternative:** a readiness check that pings Postgres and returns 503 when it is down.
- **Why:** Render restarts an instance whose health check fails. A brief Postgres blip would then
  kill a healthy process and every open WebSocket. If we need DB health later, it goes on a
  separate route, so the contract shape stays exact.
- **`configureApp()`:** the e2e tests build the app from `AppModule`, not `main.ts`. Global
  configuration (the `/api` prefix now; pipes and the WebSocket adapter later) lives in
  `src/app.setup.ts`, and both call it, so tests hit the same routes as production.
- **Tests:** `*.spec.ts` are unit tests (`npm test`). `test/*.e2e-spec.ts` are contract tests that
  boot the app and send real HTTP requests with supertest (`npm run test:e2e`). `--passWithNoTests`
  was removed, so a broken test glob fails instead of passing silently.

## D-018 · CI on GitHub Actions

- **Trigger:** every pull request, plus pushes to `main`. One job runs `npm ci`, lint, typecheck,
  unit tests, e2e tests and build.
- **Postgres service:** `postgres:17-alpine` on port 5433, the same as local, so integration tests
  from PR 2 on use the same `DATABASE_URL` shape everywhere.
- **`npm ci`, not `npm install`:** installs exactly what the lockfile says and fails if it is out of
  sync with `package.json`. The build is reproducible.
- **Safety:** `permissions: contents: read` (least privilege) and `concurrency` with
  `cancel-in-progress` (a new push cancels the stale run). `JWT_SECRET` in CI is a throwaway value.
- **Verified locally:** `actionlint` passes, and the full pipeline passes on a fresh clone with `npm ci`.
- **Merge gate (manual step on GitHub):** after the first run, mark the `Lint, typecheck, test, build`
  check as required in the branch protection settings for `main`.

## D-019 · Validated configuration that fails fast

- **Choice:** `@nestjs/config` with a `validate` function built on class-validator
  (`src/config/env.validation.ts`). Every variable the app reads is declared there with its rules.
- **Why:** A missing `DATABASE_URL` (or, from Step 4, `JWT_SECRET`) crashes at startup with a clear
  message, instead of failing on the first request hours later.
- **Detail:** Env values are strings. `enableImplicitConversion` converts them using the property
  types, which relies on TypeScript's decorator metadata (`emitDecoratorMetadata` + `reflect-metadata`).

## D-020 · TypeORM setup and schema conventions

- **Choice:** TypeORM 1.x via `TypeOrmModule.forRootAsync`, with `synchronize: false`. One function,
  `buildDataSourceOptions()`, is shared by the app and the CLI. Entities are listed as classes, not globs.
- **Schema grows per feature:** PR 2 creates `users` only. Each later table arrives in the PR that
  uses it, with its own migration.
- **Explicit constraint names** (`users_pkey`, `users_email_key`, `users_role_check`): readable
  errors, and the hand-written migration matches the entity exactly.
- **Role as `varchar` + `CHECK`**, not a Postgres `ENUM`: enums are awkward to change in migrations.
  The CHECK gives the same guarantee.
- **`select: false` on `passwordHash`:** the hash is excluded from every query by default. Code has to
  ask for it explicitly (login only), so it can't leak into an API response by accident.
- **Tests:** `test/setup.ts` loads `reflect-metadata` for Vitest (Nest normally loads it at boot).
  Contract tests always target `krikbuzz_test` and run files one at a time (`fileParallelism: false`).

## D-021 · Migrations: hand-written, verified by a drift check

- **Choice:** Migrations are written by hand as plain SQL (`src/database/migrations/`) and listed as
  classes in `buildDataSourceOptions()`. The TypeORM CLI runs them from the compiled
  `dist/database/data-source.js`.
- **Drift check:** `typeorm migration:generate --check` compares the entities with a migrated
  database and exits 1 if they differ. CI runs it, so an entity can't change without a migration.
- **Why not generated migrations?** Hand-written SQL is easier to review and explain. The generator is
  also dangerous: for a `varchar(80)` → `varchar(100)` change it proposed `DROP COLUMN` + `ADD COLUMN`,
  which would delete every value. The safe version is `ALTER COLUMN ... TYPE`.
- **Transactions:** `migrationsTransactionMode: 'each'`, so a failing migration rolls back on its own.
- **Tests:** `test/global-setup.ts` drops the test schema and runs all migrations before the contract
  tests, so tests run against exactly the production schema.
- **Production (PR 6):** migrations run as a release step before the new version starts, never via
  `synchronize`.

## D-022 · Registration

- **Endpoint:** `POST /api/auth/signup` `{ email, password, name }` → `201 { token, user }`.
- **Validation:** a global `ValidationPipe` with `transform`, `whitelist: true` and
  **`forbidNonWhitelisted: false`**. Unknown fields such as `role` are **stripped, not rejected**, so
  signup with `role: "admin"` still succeeds as a fan. (A mutation test proves `true` would break this.)
- **Rules:** email trimmed and lowercased, max 254. Password 8–128 characters (the upper bound stops
  huge inputs from tying up argon2). Name trimmed, 1–80.
- **Role:** hard-coded to `fan` in `AuthService.signup`. Admins come only from the seed script.
- **Duplicates:** no "does it exist?" pre-check, because it would race. The `users_email_key` unique
  constraint decides, and `isUniqueViolation()` (SQLSTATE 23505) turns that error into `409`.
  A test fires two identical signups concurrently and expects exactly one 201 and one 409.
- **Hashing:** argon2id, m=19 MiB, t=2, p=1 (OWASP minimum). Salt per hash, stored in the encoded string.
- **JWT:** HS256, 7-day expiry, payload `{ sub: userId, role }`. `JWT_SECRET` is required (≥ 32 characters,
  and not the `.env.example` placeholder) or the app won't start. Verification pins
  `algorithms: ['HS256']` to block algorithm-confusion attacks.
- **Trade-off:** the role inside the token is trusted until it expires (no DB lookup per request).
  Demoting an admin takes effect when their token expires. That's acceptable for this app.
- **Never leak the hash:** `select: false` on the column plus an explicit `toPublicUser()` allow-list.

## D-023 · Login

- **Endpoint:** `POST /api/auth/login` `{ email, password }` → `200 { token, user }` (same shape as signup).
- **One error for both failures:** unknown email and wrong password both return
  `401 { message: "Invalid email or password" }`. A test asserts the two responses are identical.
- **Timing:** for an unknown email we still run `argon2.verify` against a dummy hash computed once at
  startup with the same parameters. Measured on the real server: wrong password 28.9 ms vs unknown
  email 28.0 ms (median of 15). Without it, the fast path would reveal which emails are registered.
- **400 vs 401:** a malformed body (missing or empty fields, not an email) is a 400. Well-formed but
  wrong credentials are a 401.
- **Loading the hash:** `UsersService.findByEmailWithPasswordHash()` is the only query that selects
  `passwordHash` (excluded by default).
- **Not yet:** brute-force throttling on login. Candidate for PR 9, alongside the chat rate limiter.

## D-024 · Guards: secure by default

- **Choice:** two global guards (`APP_GUARD`), run in order:
  1. `JwtAuthGuard`: every HTTP route needs `Authorization: Bearer <jwt>` unless marked `@Public()`.
     Missing, malformed, forged, tampered, `alg: none`, expired, or a bad role claim → **401**.
  2. `RolesGuard`: only on routes with `@Roles('admin')`. Valid token but wrong role → **403**.
- **Alternative:** `@UseGuards(JwtAuthGuard)` on each protected route.
- **Why global:** a forgotten `@Public()` is a loud 401 that contract tests catch (a mutation test
  proves it). A forgotten `@UseGuards` is a silent security hole.
- **Rule for future PRs:** every public GET (`/matches`, `/balls`, `/leaderboard`) must carry `@Public()`.
- **HTTP only:** both guards return `true` for non-HTTP contexts. The WebSocket feed is public by contract.
- **401 vs 403:** 401 = "we don't know who you are". 403 = "we know, and you're not allowed".
  An admin route with no token gives 401, not 403.
- **`GET /api/auth/me`:** returns the profile, and 401 if the account behind a valid token was deleted.
- **Tests:** a probe controller mounted only in `test/auth-guards.e2e-spec.ts` exercises public,
  authenticated and admin routes before real admin endpoints exist.

## D-025 · Admin seed script

- **Choice:** `npm run db:seed:admin` (dev) or `node dist/database/seed-admin.js` (production) reads
  `ADMIN_EMAIL`, `ADMIN_PASSWORD` (≥ 12 characters, not the placeholder) and `ADMIN_NAME`.
- **Idempotent upsert:** one statement,
  `INSERT … ON CONFLICT ON CONSTRAINT users_email_key DO UPDATE SET role='admin', …`.
  Safe to run on every deploy: re-running rotates the password, and an existing fan with that email is promoted.
  `RETURNING (xmax = 0)` tells us whether the row was inserted or updated.
- **Why an env-driven script and not an endpoint:** no HTTP path can ever create an admin.
  Signup hard-codes `fan`.
- **Testability:** the logic lives in `src/users/admin-seed.ts` (`parseAdminSeedEnv`, `seedAdmin`).
  The CLI file is a thin wrapper. Contract tests cover create, idempotency, password rotation and promotion.
- **Never logs the password.**

## D-026 · Pure scoring engine

- **Shape:** `applyBall(state, ball) → newState` in `src/scoring/engine.ts`, plus `createMatch()`.
  No Nest, TypeORM, `pg`, clock or I/O. An architecture test (`scoring.boundaries.spec.ts`) fails CI if
  any engine file imports them.
- **Purity:** the input is `structuredClone`d and never mutated (tested by deep-freezing the input).
  The same state and ball always produce the same result, which is what makes the simulator replayable
  after a restart (D-010).
- **Invalid input throws `InvalidBallError`** instead of corrupting the scorecard. Examples: the wrong
  bowler mid-over, a bowler bowling consecutive overs or more than `maxOversPerBowler`, "caught" off a
  no-ball, runs off the bat on a wide.
- **Input:** `{ bowler, batterRuns, extra?, extraRuns?, wicket? }`. `extraRuns` excludes the automatic
  1-run wide/no-ball penalty, so a wide that reaches the boundary is `extraRuns: 4` → 5 wides.
- **Rules encoded:**
  - Wides and no-balls are not legal balls; overs count legal balls only.
  - A wide isn't a ball faced; a no-ball is.
  - The bowler is charged for runs off the bat plus wides and no-balls, never for byes or leg-byes.
  - Strike rotates on an odd number of runs actually run (bat + byes, or runs off a wide), then again at
    the end of the over. So a single off the 6th ball keeps strike.
  - On a wicket, the new batter takes the dismissed batter's end (after any rotation). Run-outs are not
    credited to the bowler.
- **Output for ball messages:** `state.lastBall` = innings, zero-based `over`, `ballInOver` (legal balls
  in that over so far), `legal`, runs, wicket, `overComplete` / `inningsComplete` / `matchComplete`.
- **Helpers:** `formatOvers(111) = "18.3"`, `runRate(runs, legalBalls) = runs / (legalBalls / 6)`
  (0 before the first legal ball).
- **Simplifications (documented, not modelled):** free hits after a no-ball; mid-over bowler changes
  (for example, injury); a run 4 is counted as a "four"; byes off a no-ball count as byes.

## D-027 · Scoring edge cases and how the tests were validated

- **Covered:** wicket on the last ball (the new batter ends up non-striker after the over-end swap);
  run-outs of either batter, with and without completed runs, and off a no-ball; stumped off a wide;
  overs with extras still needing 6 legal balls; all out; overs complete; innings 2 starting
  automatically with target = first innings + 1; target reached mid-over (by runs, or by a wide) ending
  the match at once; win by wickets, win by runs, tie; 15 kinds of invalid delivery, each leaving the
  state untouched; bowler quota, consecutive overs, mid-over changes.
- **Mutation testing (by hand):** four realistic bugs were planted one at a time (credit run-outs to the
  bowler, count wides as balls faced, ignore the target, swap ends after the final over). The first three
  were caught. The fourth survived, so a test was added ("batters do not change ends after the final
  over"), and now all four are caught.
- **Lesson worth repeating in interviews:** four first-run failures were all bugs in the *tests*, not the
  engine. The engine's validation (consecutive overs, "not at the crease") correctly rejected impossible
  sequences that the test helpers had produced. Strict input validation pays for itself.

## D-028 · Demo simulator implementation

- **Script from a seed:** `generateDemoMatch(seed)` produces the whole match up front as a list of
  deliveries, using a seeded PRNG (mulberry32), so it's identical every time. Fictional teams
  (Mangrove Monsoons, Deccan Sandpipers) and players. A seeded toss decides who bats first.
- **Checkpoint in the `matches` row:** run number, seed, next delivery index, last seq and the scorecard
  state (jsonb). Updated in the same transaction as each `balls` insert, so the two can never disagree.
  After a restart the simulator regenerates the script from the seed and carries on from
  `next_delivery`. (Storing the state as well as the index also gives the web app its snapshot.)
- **Every tick bowls a ball,** including the first ball of innings 2 and the first ball of a new run. The
  innings break and the loop restart therefore never leave a gap longer than one tick (2.5 s).
- **Concurrency, three layers:** (1) an in-process queue (`serialize`) so a tick and an admin call never
  overlap; (2) `SELECT … FOR UPDATE` on the match row, so writers in different processes take turns;
  (3) the `(match_id, seq)` primary key as the final safety net.
- **Leader election:** `pg_try_advisory_lock` on a dedicated connection. Each tick first pings that
  connection; if it died, Postgres has already released the lock, so the instance steps down and
  re-competes. Shutdown unlocks explicitly so a new instance takes over within about a second.
- **Publish after commit:** `BallEvents.publish()` runs after `dataSource.transaction()` resolves. A test
  counts committed transactions at publish time; a planted bug (publishing inside the transaction) fails it.
  (A first version of that test only checked that another connection could see the row; that version
  passed even with the bug, because the COMMIT usually wins the race, so it was replaced.)
- **Commit order = seq order:** seq is assigned while holding the row lock, so ball n+1 can't commit
  before ball n. That's why batched replay reads can never skip a ball.
- **Config:** `SIMULATOR_ENABLED` (`"true"`/`"false"`, a string because implicit conversion turns the
  string `"false"` into `true`) and `SIMULATOR_TICK_MS` (50–2900, default 2500). Contract tests disable
  the simulator and bowl balls by hand.

## D-029 · Match and ball endpoints

- **`GET /api/matches` returns a bare JSON array.** The contract says "a list of matches including id
  `demo`" and, unlike `/balls`, gives no wrapper object. **Risk:** if the graders expect
  `{ "matches": [...] }` this fails. It's a one-line change, so confirm with the graders if possible.
- **Status:** the demo is always `status: "live"`; `phase` says whether the current run is in progress,
  at the innings break, or complete.
- **Ball storage:** the ball message is stored as **text**, exactly as broadcast. Replay sends those
  bytes unchanged (no parse/re-serialise, and live and replayed messages are byte-identical). A few
  fields are also real columns (`innings`, `over`, `total_runs`, `is_wicket`) for predictions and
  Ask-the-match queries.
- **`(match_id, seq)` is the primary key,** which is the required unique constraint (a primary key is
  unique and not null). It also serves the replay range scan, so no extra index is needed.
- **`since` on HTTP:** missing → 0 (everything, as the contract says); not a non-negative integer, or
  larger than a Postgres integer → 400; unknown match → 404. (WebSocket rules are different: D-007.)
- **Streaming:** the response is written batch by batch (1,000 rows, keyset pagination) with
  backpressure. Memory stays flat however long the history gets.
- **Simulate:** implemented as D-008. `{}` or `{"action":"ball"}` → `200 { ball }`;
  `{"action":"new-run"}` → `200 { run }`. Unknown action → 400; any match except `demo` → 404.
  Voiding predictions on a new run arrives with predictions in PR 8.

## D-030 · Reconnect replay

- **Sequence (from the brief):** register as catching-up → buffer live balls → query stored balls after
  `since` → send them in order → send the buffer, skipping seqs already sent → switch to live.
- **`lastSentSeq` per client** is the single rule behind "no duplicates, never out of order": `deliver()`
  drops any seq at or below it. Starting it at the (clamped) `since` also means a ball the client already
  had is never re-sent.
- **`since` is clamped to the match's `last_seq`** in the gateway. Without the clamp, `since=999` with
  the latest ball at 5 would set the floor to 999, and balls 6–999 would be silently dropped. With it,
  "since beyond the latest" behaves as D-007 says: live only.
- **Batched replay with backpressure:** batches of 1,000 (keyset pagination, D-029). Before the next
  batch the hub waits while the socket has more than 512 KB unsent, and gives up after 30 s stalled.
  So a phone on a slow network replaying a long history is paced, not disconnected.
- **Failure:** if the replay query fails, close with 1011 (server error); the browser reconnects.
- **Testing a race deterministically:** the unit tests use a fake history whose "query" waits until the
  test releases it, so a live ball can be published at an exact moment. The e2e test wraps the real
  `BallHistoryService.after()` and commits real balls between the query and the sending. Both were
  checked against planted bugs (no buffering; no duplicate check): each bug fails several tests.

## D-031 · WebSocket operations

- **Serialise once:** the simulator calls `JSON.stringify` once per ball; the same string is stored in
  `balls.message`, broadcast to every client and returned by replay.
- **Slow clients:** before each live send, if `bufferedAmount` > 2 MB the client is terminated (it can
  reconnect and replay). Nest's own `maxSendBufferSize` doesn't cover messages a gateway pushes on its own
  (its docs say so), so the hub checks itself.
- **Dead sockets:** ping every 30 s; a client that didn't pong since the last ping is terminated. The
  interval is `unref()`'d so it never keeps the process alive.
- **Client messages:** none are needed (chat is posted over HTTP), so `maxPayload` is 4 KB and incoming
  messages are ignored.
- **Deploys:** `WsAdapter` with `gracefulShutdown` closes sockets with 1001 ("Going Away") on SIGTERM,
  so browsers reconnect, with `since`, to the new instance.
- **Unknown/invalid parameters:** `{"type":"error","message":…}` then close 1008 (policy violation).
  The message is there because close reasons are easy to miss in browser dev tools.

## D-032 · Load testing

- **`scripts/load-test.ts`:** Node's built-in `WebSocket` (a plain client, like the graders'), no
  dependencies; Node 26 runs the `.ts` file directly. Clients connect with `since=<lastSeq>` so they
  all expect the same balls. Reports missing, duplicates, ordering errors, latency p50/p95/max
  (receive time − the ball's server `ts`) and spread (last − first arrival of a ball across clients,
  which doesn't depend on clocks agreeing). Exit code 1 on any failure or a ball slower than 1 s.
- **Local result (25 Dec, MacBook, server and clients on one machine, 60 s, 50 clients):** 24 balls ×
  50 = 1,200 deliveries; 0 missing, 0 duplicates, 0 ordering errors; latency p50 7 ms, p95 11 ms,
  max 12 ms; spread max 4 ms. This shows the server's own overhead; the live-link run (PR 6) adds the
  network.
- **Also in CI:** `test/ws-load.e2e-spec.ts` runs 50 clients × 20 balls and requires every ball,
  in order, under 1 s.

## D-033 · Production deployment on Render

- **Blueprint (`render.yaml`)** instead of clicking through the dashboard: the setup is reviewed in a
  PR like code and can be recreated exactly.
- **Plans (render.com/pricing and the Blueprint spec, checked 25 Dec 2026):** web `0.5c-512mb` ($7/month)
  and Postgres `0.1c-256mb` ($6/month) + $0.30/GB storage. Free web services spin down after 15 minutes
  idle and free Postgres is deleted after 30 days, so neither meets "always live". (Plan IDs changed:
  the older `starter`/`basic-256mb` names that many guides still show are not valid in the spec.)
- **One instance** (`numInstances: 1`). The advisory lock would idle a second instance's simulator, and
  the WebSocket hub is in-process, so a second instance's clients would get no balls. Scaling out needs
  Redis pub/sub (optional feature G1).
- **Singapore region** for both, the closest Render region to India. The database must be in the same
  region to use the internal connection string (private network, no SSL configuration needed).
  `ipAllowList: []` blocks all access from the internet.
- **Build:** `npm ci --include=dev && npm run build`. `NODE_ENV=production` would make `npm ci` skip
  devDependencies, which the build needs. Node 26 is pinned with `NODE_VERSION` (highest precedence on
  Render) and `.nvmrc`.
- **Pre-deploy command:** migrations, then the idempotent admin seed. They run before the new version
  starts; if either fails, the deploy stops and the old version keeps serving. (Paid plans only.)
- **Secrets:** `JWT_SECRET` is generated by Render (`generateValue`); `ADMIN_EMAIL`/`ADMIN_PASSWORD`
  are `sync: false`, typed into Render at setup and never in git.
- **Auto-deploy only when CI passes** (`autoDeployTrigger: checksPass`).
- **Health check** is the liveness endpoint (D-017), so a database blip doesn't restart the instance and
  drop every WebSocket.
- **One origin:** `serveWebApp()` serves `apps/web/dist` from NestJS: hashed `/assets/*` are cached for a
  year, `index.html` is never cached, and any other HTML GET outside `/api` and `/ws` gets `index.html`
  (client-side routes). Unknown `/api/*` paths still return JSON 404s.
- **gzip** (`compression` middleware) for HTTP responses, as D-009 planned for long `/balls` histories.
  WebSocket frames don't go through it.
- **Rehearsed locally (25 Dec):** fresh clone, `NODE_ENV=production`, the exact build, pre-deploy and
  start commands against an empty database: build OK, both migrations, admin created, page + API + gzip +
  admin simulate OK. Rolling-deploy handoff with two instances: the second stayed idle until the first
  got SIGTERM, then took over; 14 balls, no missing or duplicate seqs, longest gap 2.5 s.
- **Not done yet:** the actual deploy (needs the owner's Render account and approval) and the live-link
  load test.

## D-034 · Visual direction: Floodlights

_Superseded on 26 Dec by D-047 (the layout and contrast rules carry over; the palette and fonts changed)._

- **Chosen by the owner (25 Dec)** from three proposals (Floodlights, Scorebook, Ticker).
- **Look:** a night match under stadium lights. Deep navy (`#0b1426`), big monospace tabular digits for
  the score, amber for boundaries, red for wickets, green for "live". A light theme follows the OS setting.
- **Contrast:** every text colour is checked against its background and noted in `index.css` (all ≥ 5.9:1;
  AA needs 4.5:1). Colour is never the only signal: chips carry text (4, 6, W, wd), and the badge has a word.
- **System fonts only:** nothing to download, which suits a phone on a weak network and avoids
  third-party font requests.
- **Checked at 360px** with a real browser in device emulation (headless Chrome's normal window can't go
  below 500px, so the first screenshot attempt was misleading). No horizontal scrolling; long names
  shorten with "…".

## D-035 · Web data flow: snapshot + recent balls + live

- **Load:** the snapshot (`GET /api/matches/demo`), then connect with `since = lastSeq − 30`. The feed
  shows recent balls immediately; the page never downloads the whole history (D-009).
- **Live scoreboard without refetching:** each ball message now carries `crease` (striker, non-striker
  and bowler figures after the ball). The browser never recomputes cricket statistics; the server stays the
  only source of truth. Old stored balls without `crease` still work (the field is optional in the client).
- **When the snapshot is refreshed:** only when a ball from a new innings or run arrives, or the match ends
  (team order, first-innings score, result). About twice per 10-minute loop, not once per ball, which
  matters at 100,000 fans.
- **Announcements:** derived during render from the newest live ball that is a wicket or an end of
  over/innings/match. Balls replayed on load are never announced.

## D-036 · Browser reconnection

- **Since:** every reconnect sends the last seq the browser received; duplicates (`seq ≤ lastSeq`) are
  dropped in both `FeedConnection` and the feed reducer.
- **Backoff:** `reconnectDelay(n) = e/2 + random·e/2` with `e = min(15 s, 0.5 s·2ⁿ)` ("equal jitter").
  Pure exponential backoff would make every browser that lost the connection during a deploy retry at the
  same instants. The random half spreads them out, and the fixed half stops a tight retry loop.
- **States:** Connecting (first attempt), Live (open), Reconnecting (retrying), Offline (the browser reports
  no network, or the server rejected the parameters with 1008, which is never retried).
- **Online/offline events:** coming back online reconnects at once instead of waiting out the backoff.
- **Stall watchdog:** browsers answer server pings invisibly, so a half-dead connection can look open. The
  demo sends a ball every 2.5 s, so 15 s of silence means the connection is dead: close it and retry.
- **Verified:** unit tests with a fake socket and fake timers; and a real browser across a server restart
  (Live → Reconnecting → Live; the feed carried on from seq 89 to 93 with no gaps or duplicates).

## D-038 · Prediction window and locking

(D-037 is the free-tier hosting decision on the `chore/render-free-tier` branch.)

- **Which over is open:** any over of the current innings that has not started. An over starts with its
  first delivery, including a wide or no-ball (the engine sets `currentBowler` on every delivery and clears
  it when the over ends). At the innings break innings 2 is open; when a run has finished, predictions go to
  innings 1 of the next run. Over numbers are zero-based, as in ball messages.
- **Locking:** the check and the insert run in one transaction that first takes the match row with
  `SELECT … FOR UPDATE`. The simulator takes the same lock for every ball (D-027), so the two are
  serialised: a prediction either commits before the ball's transaction reads the row, or it waits and then
  sees the over as started and gets 409. Without the lock the check could read the state from before the
  ball and the prediction would be stored after the over began.
- **Duplicates:** no "already predicted?" query first (two requests could both see "no"). The unique
  constraint `(user_id, match_id, run_number, innings, over)` decides; the violation becomes 409. The run
  number is part of the key so fans can predict the same over again in the next demo loop.
- **Cost:** the lock is held for one indexed read and one insert, a few milliseconds. At demo scale that is
  fine; at 100,000 fans predicting in the same second, the single hot row becomes the bottleneck (see the
  scaling notes in DESIGN, to be written in PR 12).
- **Verified:** a test holds the row lock, sends a prediction, confirms in `pg_stat_activity` that it is
  waiting, bowls over 0's first ball and commits; the prediction gets 409. With the lock removed the same
  test gets 201 (mutation check). Five identical concurrent requests give one 201 and four 409s.

## D-039 · Scoring predictions and the leaderboard

- **Where scoring runs:** inside the simulator's ball transaction, right after the ball is inserted
  (`settlePredictions`, a plain function). The ball and the points it settles commit together or not at all:
  a crash between "ball stored" and "points awarded" is impossible, so there is nothing to catch up on after
  a restart. The cost is that the simulator imports one function from `predictions/`; the predictions module
  imports the simulator for everything else, so there is no module cycle.
- **What is scored:** when a ball completes an over, or ends the innings mid-over, that over is scored on the
  sum of `total_runs` of its stored balls (extras included). Points come from `pointsFor()` (10 exact,
  3 neighbour, 0 otherwise; `0-5` and `11+` are not neighbours), one `UPDATE` per bucket, so the TypeScript
  function is the only definition of scoring.
- **Idempotent:** every update has `status = 'pending'` in its `WHERE`. Settling the same over twice changes
  nothing the second time (tested, and mutation-checked by removing that condition).
- **Voiding:** when an innings ends, pending predictions for its later overs are voided (they can never be
  bowled). When the match ends, anything still pending in that run is voided. An admin `new-run` voids
  everything pending in older runs. Void predictions score nothing and don't count as played.
- **Leaderboard:** `SUM(points)` of scored predictions per fan across all runs of the match, so points
  accumulate over demo loops and survive restarts. `RANK()` (ties share a rank), top 20, names only (no
  emails). A partial index on `(match_id, user_id) WHERE status = 'scored'` serves it.
- **Pushes:** after any ball that ends an over, innings or match, the whole top 20 goes out over the same
  WebSocket as `{"type":"leaderboard","matchId","afterSeq","leaderboard":[...]}`. About 40 pushes per loop,
  one small query each. Pushes are queued so an older board can't overtake a newer one; `afterSeq` (not
  `seq`, which belongs to balls) lets a client ignore stale copies. Clients still replaying history are
  skipped; they load the board over HTTP when the page opens.
- **At 100,000 fans:** the aggregate query would get slow. The next step would be a `fan_points` table updated
  in the same settle transaction, and pushing only when the top 20 actually changes.

## D-040 · Browser session: JWT in localStorage

- **Choice:** the login response (`{token, user}`) is stored in `localStorage` and sent as
  `Authorization: Bearer`. A reload keeps the fan logged in; an expired token (`exp` in the JWT payload) is
  dropped on load, and any 401 logs the fan out.
- **Trade-off:** script injected into the page could read the token (an httpOnly cookie could not be read).
  Mitigations here: React escapes all text, chat (PR 9) renders plain text only, no third-party scripts,
  tokens expire after 7 days. A cookie would need CSRF protection and a different auth contract from the
  one the graders test (Bearer tokens), so it isn't worth it for this project.
- **Over numbers in the UI:** the API is zero-based (D-004); fans see `over + 1` ("Over 12" is the twelfth
  over), matching how the scoreboard labels the over in progress.

## D-041 · Chat: rate limit, then local blocklist, then OpenAI moderation

- **Order in `ChatService.send`:** validation (400: empty, over 280 characters, not a string) → match exists
  (404) → **rate limit** (429) → **moderation** (422) → store → broadcast. The rate limit comes before any
  moderation request is spent, and nothing blocked is ever stored or broadcast. Both are tested, and the
  order is mutation-checked.
- **Rate limit:** 5 messages per 10 s per user, sliding window, in memory (`SlidingWindowRateLimiter`). Blocked
  attempts count too, so spamming abuse is still spamming. The 429 carries `Retry-After` and
  `retryAfterSeconds`. In memory is right for the single instance `render.yaml` runs; several instances would
  need Redis (optional feature G1).
- **Local blocklist first** (`moderation/local-moderator.ts`): instant, free, works offline, and covers Hindi
  (Devanagari) and Hinglish, which OpenAI's documentation does not mention. Before matching, the text is
  normalised: lower case, accents removed, Cyrillic/Greek look-alikes mapped, symbols mapped to letters
  (`@→a`, `$→s`, `0→o`, `1→i`…), repeated letters collapsed (`fuuuck`), `*` treated as a wildcard (`f*ck`),
  and all words also run together to catch spaced-out letters (`f u c k`, `ch.u.t.i.y.a`). Three kinds of rule:
  whole words, distinctive roots (only ones no innocent word contains), and threat phrases. Mild swearing and
  cricket's violent slang pass ("what a killer ball", "murdered the bowling"). Ambiguous short words are left
  out on purpose ("bc", "mc", "ass", "niggle", "lode").
- **Then OpenAI** (`omni-moderation-latest`, only if `OPENAI_API_KEY` is set), for context the list can't judge
  ("you are worthless"). Per OpenAI's moderation guide and model page (checked 25 Dec 2026), the endpoint is
  free; free-tier limits are 250 requests/min and 5,000/day. Plain `violence` flags are ignored because of
  cricket slang; threats are `harassment/threatening`.
- **Failure:** a 1.5 s timeout (`MODERATION_TIMEOUT_MS`, enforced with `AbortSignal.timeout`). On timeout,
  network error, non-2xx or an odd body, the local result stands and a warning is logged (without the message
  text or the key). Chat never waits longer than the timeout and keeps working if OpenAI is down.
- **Plain text:** the server tidies text to one line (control and zero-width characters removed) and stores it
  as is; the browser renders it as text, never HTML.
- **Limits of this approach:** a blocklist can't tell banter from bullying and will miss new spellings; at
  5,000 OpenAI checks a day the free tier would run out around 1,000 active chatters, after which chat
  silently falls back to the list (logged).

## D-042 · AI provider, volume and cost

- **Interface:** `LlmProvider.generate({instructions, input, maxOutputTokens, jsonSchema?})` → text
  (`src/ai/llm-provider.ts`). Features depend on the `LLM_PROVIDER` token only. Without `OPENAI_API_KEY` it is
  `null` and every feature uses its deterministic template path, so the whole app works, and is tested,
  without network calls. Tests swap in fakes (slow, failing, lying).
- **Provider:** OpenAI, because the owner already has a key and chat moderation uses OpenAI's free endpoint.
  Raw `fetch` to the Responses API (`POST /v1/responses`), no SDK dependency. `reasoning.effort: "none"` (short
  factual text, no reasoning tokens) and `store: false`.
- **Model and prices** (OpenAI pricing page and model page, checked 26 Dec 2026): `gpt-6-luna`, the cheapest
  current text model: $0.10 per 1M input tokens, $0.50 per 1M output. Its model page lists **no free tier**
  ("Not supported"); the first paid tier allows 5,000 requests/min. Configurable with `OPENAI_MODEL`.
- **Volume:** one ball every 2.5 s = 34,560 balls/day. One commentary call ≈ 300 input + 40 output tokens
  ≈ $0.00005.
  | Design | Calls | Cost |
  |---|---|---|
  | Every ball, no cache | 34,560/day | ≈ $1.73/day, $52/month |
  | Cache by hash of ball facts (chosen) | 1,936 once (all deliveries of the 8 seeds), then 0 | ≈ $0.10 in total |
  | Ask the match (classify + phrase) | 2 per question | ≈ $0.0001/question; $0.10/day at 1,000 questions |
  The demo loops over 8 fixed seeds, so identical balls recur every 8 runs (≈ 81 minutes); the cache key is a
  hash of the ball's facts (not its seq), stored in Postgres, so it also survives restarts and redeploys.
- **Timeout:** `AI_TIMEOUT_MS` (3 s) per request. A slow or failing provider only ever means a template line or
  a template answer, never a delayed ball (see D-043).

## D-043 · AI ball commentary: broadcast first, queue, cache, verify

- **Ball first:** the simulator publishes the committed ball and the hub sends it before anything else.
  `CommentaryService` only subscribes to `BallEvents`; its listener pushes the ball onto an in-memory queue
  and returns. A slow or dead model therefore never delays a ball (tested with a model that hangs past the
  timeout: the ball arrives in under 250 ms, the commentary later).
- **Separate message:** `{"type":"commentary","matchId","seq","text","source"}`, sent after the ball it
  describes. `seq` is the ball's own seq, so a client attaches the line to that ball; commentary is never
  ordered by itself.
- **Only the ball's facts go to the model** (`commentary-facts.ts`): position ("4.3"), event, bowler, striker,
  batting team, runs, extras, wicket, score, target, innings/match end. No seq, run number or time, so the same
  delivery in a later loop has the same facts.
- **Cache:** key = sha256 of those facts. Before calling the model, look for an `llm` row with the same hash
  in `ball_commentary` and reuse it. The 8 seeds contain 1,936 deliveries, so after about 81 minutes every ball
  is a cache hit, also after restarts (it's in Postgres). Costs in D-042.
- **Verification** (`ai/grounding.ts`, shared with Ask): every number in the line (digits, number words,
  ordinals like "fifth") must be in the facts, and every capitalised word must be a name from the facts or an
  ordinary word. Also one line, at most 200 characters. A line that fails (e.g. "his 50", "Kohli") is
  discarded and a **template line** built only from the facts is used. All 1,936 demo template lines pass the
  same check (unit test).
- **Stored:** `ball_commentary (match_id, seq)` with `facts_hash`, `text` and `source` (`llm` or `template`);
  a line reused from the cache counts as `llm`. Insert is `ON CONFLICT DO NOTHING`, so re-processing is harmless.
- **Back-pressure:** the queue holds at most 20 balls (the oldest waiting one gets a template), and a ball
  that waited over 10 s gets a template: late commentary is noise.
- **Single instance:** only the instance that bowls the ball sees the event, so only the simulator leader
  generates commentary; nothing is duplicated.

## D-044 · Ask the match: the model never supplies statistics

- **Pipeline** (`src/ask/`):
  1. Validation (400), match exists (404), **rate limit** 5 questions per 30 s per fan (429), all before any
     model call.
  2. **Classify:** the model turns the question into one typed query, using strict structured output
     (`ASK_QUERY_SCHEMA`): `current_score`, `top_scorer`, `best_bowler`, `player_stats`, `over_runs`,
     `chase_status`, `last_wicket`, `boundaries` or `unsupported`, with `player`, `innings`, `over`
     parameters. Its input is JSON `{question, players}` and the instructions say the question is data.
     Without a key, or if the call fails, `classifyLocally()` (keyword rules) does the same job.
  3. **Validate:** `parseAskQuery()` checks the shape by hand (exact keys, known type, innings 1–2, over 1–20,
     required parameters), so even a provider that ignores structured output can't smuggle anything in.
     Invalid → keyword rules.
  4. **Execute:** `AskExecutor` runs fixed, parameterised queries written in code (`SELECT … WHERE match_id =
     $1 …`). The model never writes SQL. Player names are resolved against the two squads
     (`resolvePlayer`); anyone else ("Kohli") is refused.
  5. **Answer:** a template filled with the results: always correct.
  6. **Optional rewording:** the model may reword *our* answer (it never sees the fan's question at this step).
     The rewording is accepted only if every number and name in it appears in the template answer
     (`checkGrounded`, shared with commentary) and it still contains every number of the template (added
     26 Dec after the guardrail tests: a rewording that drops the facts is no answer); otherwise the
     template is returned.
- **Refusals:** unsupported questions, unknown players and missing data get a polite answer that lists what can
  be asked. Refusals are never reworded.
- **Response:** `200 {answer, query, source}`: `answer` is the contract; `query` shows what the question became;
  `source` says who wrote the wording (`llm` or `template`). The numbers always come from Postgres.
- **Overs:** fans count overs from 1 ("over 5" is the fifth); storage is zero-based (D-004), so the executor
  queries `over - 1`.

## D-045 · Offline scorecard (PWA)

- **Decision (26 Dec, optional PR 11):** a hand-written service worker (`apps/web/public/sw.js`) and a web
  app manifest, with no PWA plugin or new dependency.
- **The shell is cached, match data is not.** On install the worker fetches `/`, reads the hashed
  `/assets/…` file names from it and caches them with the icons. Navigations are network-first (a deploy
  shows up at once; the cached page only when the network fails), and `/assets/` is cache-first because
  hashed names never change. `/api/*` and `/ws` always go to the network, so a cached response can never
  pass for live data.
- **The last scorecard is kept by the page**, not the worker: `offline/saved-match.ts` writes the snapshot
  and the newest 30 balls to localStorage on every ball (about 20 KB). If the snapshot can't load, the page
  shows that copy with an "offline, saved at …" banner and the Offline badge, retries on the browser's
  `online` event and every 15 s, and goes live again without a reload.
- **Production builds only:** in development the worker would cache Vite's modules.
- **Verified** in headless Chrome by killing the server: the page loaded from the cache, showed the saved
  scorecard and 30 feed rows, and switched back to Live when the server returned.

## D-046 · Voice input for Ask the match

- **Decision (26 Dec, optional PR 11):** a microphone button in the Ask panel using the browser's Web Speech
  API (`SpeechRecognition` / `webkitSpeechRecognition`), shown only where it exists. No library, no server
  audio handling.
- **The words fill the box; the fan presses Ask.** A misheard question is never sent by itself, and the
  question then goes through exactly the same pipeline and guardrails as a typed one (D-044).
- **Privacy:** in Chrome, recognition runs on Google's speech service, so the audio leaves the device. The
  button only starts after a click, the browser asks for microphone permission, and typing always works.
- **Failures** (permission denied, no speech, no network) show a plain message that offers typing instead.

## D-047 · Redesign: broadcast match centre

- **Decision (26 Dec, owner request):** restyle the web app after a design reference the owner supplied
  (a lime-on-dark broadcast layout). Same data and API; only the presentation changed.
- **Layout:** a match hero (both teams, big scores, who is at the crease, and a chase or innings
  tracker), then tabs for Commentary, Scorecard, Leaderboard and Fan chat, with a "Play along" sidebar
  (Predict the next over, Ask the match, Top fans). On phones the sidebar drops below the tabs.
- **Tabs follow the WAI-ARIA tabs pattern** (`components/Tabs.tsx`): `role="tablist"`/`tab`/`tabpanel`,
  one tab stop with arrow keys, Home and End. Every panel stays mounted (`hidden` when inactive), so chat
  and leaderboard keep receiving live messages while another tab is open.
- **New Scorecard tab** built only from the snapshot's `innings` (batting and bowling tables). The browser
  still computes no cricket statistics except the extras line (innings runs minus the batters' runs). It
  reloads the snapshot at the end of each over while the tab is open.
- **Dark only** (`color-scheme: dark`): the broadcast look is the design. Contrast is noted in
  `index.css`; the lowest text pair is 5.1:1 (AA needs 4.5:1). Colour is still never the only signal.
- **Fonts are bundled, not fetched:** Barlow Condensed (headings, scores) and Inter (text), both under the
  SIL Open Font License, installed from npm (`@fontsource`) and built into `/assets/`. No third-party font
  request, and the offline scorecard (D-045) keeps its fonts. This replaces D-034's system fonts.
- **No copied branding:** the reference showed real franchise logos. The demo's teams are fictional, so
  each gets a generic shield crest with its initials and a colour picked deterministically from the team
  id (`match/team-style.ts`, never the same as the opponent's).
- **Checked** with axe-core at 360px and 1280px (no violations), a keyboard Tab walk, arrow-key tab
  switching, and the offline test from D-045 against the new page.

