# Walkthrough

Plain-language explanations of the real code, with pointers to files and functions.
Updated as each part lands.

## Repository layout

- `package.json`: declares `apps/*` as npm workspaces. `npm run test` at the root runs
  `npm run test` in each app that defines it (`--if-present` skips the others).
- `.nvmrc`: pins Node 26 for local development and CI.
- `.gitignore`: keeps `node_modules`, build output and every `.env*` file out of git, except
  `.env.example`, which holds placeholders only.

## Backend bootstrap (`apps/api`)

- `src/main.ts` `bootstrap()`: creates the Nest app from `AppModule`, applies `configureApp()`
  (`src/app.setup.ts`, which sets the `/api` prefix and is shared with the e2e tests), enables shutdown hooks (SIGTERM → cleanup, used later by the simulator lock), listens on `PORT`.
- `src/app.module.ts`: the root module. Every feature module gets added to its `imports`.
- `tsconfig.build.json`: compiles only `src/` (no specs) into `dist/`; `npm run start:prod` runs `dist/main.js`.

## Configuration and database connection

- `src/config/env.validation.ts` `validateEnv()`: turns `process.env` into a typed, validated
  `EnvironmentVariables` object. It throws (and the app exits) if anything is missing or malformed.
- `src/app.module.ts`: `ConfigModule.forRoot({ validate })`, then `TypeOrmModule.forRootAsync`,
  which reads `DATABASE_URL` from `ConfigService` and calls `buildDataSourceOptions()`.
- `src/users/user.entity.ts` `User`: id (uuid), email (unique), name, passwordHash (`select: false`),
  role (`fan`|`admin`, CHECK), createdAt.

## Migrations

- `src/database/migrations/1798032141832-CreateUsers.ts`: `up()` creates `users` with named
  constraints; `down()` drops it.
- `src/database/data-source.ts`: what the TypeORM CLI loads. It reads `.env` if present (real env vars
  win) and builds the same options as the app.
- `npm run db:migrate` (build + run), `npm run db:check` (build + drift check),
  `npm run migration:revert -w @krikbuzz/api`.
- `test/global-setup.ts`: drop the test schema, run every migration, then the contract tests start.

## Registration (`POST /api/auth/signup`)

1. `ValidationPipe` (`src/app.setup.ts`) turns the body into `SignupDto` (`src/auth/dto/signup.dto.ts`):
   trims and lowercases email, strips unknown fields like `role`, returns 400 if a rule fails.
2. `AuthController.signup()` → `AuthService.signup()` (`src/auth/auth.service.ts`).
3. `hashPassword()` (`src/auth/password.ts`) runs argon2id.
4. `UsersService.create()` inserts with `role: 'fan'`. A unique violation on `users_email_key` → 409.
5. `issueToken()` signs `{ sub, role }` with HS256 and returns `{ token, user: toPublicUser(user) }`.

## Login (`POST /api/auth/login`)

- `AuthService.login()` (`src/auth/auth.service.ts`): loads the user *with* the hash, verifies the
  password against the stored hash, or against `dummyHash` if there's no such user, so both paths take
  ~28 ms. Either failure throws the same `UnauthorizedException('Invalid email or password')`.

## Guards (who may call what)

- `src/auth/guards/jwt-auth.guard.ts` `JwtAuthGuard.canActivate()`: skip if `@Public()`. Otherwise
  extract the Bearer token, `jwtService.verifyAsync` (signature + HS256 + expiry), check the claims,
  and set `request.user = { id, role }`. Any failure → 401.
- `src/auth/guards/roles.guard.ts` `RolesGuard.canActivate()`: if the route has `@Roles(...)` and
  `request.user.role` isn't listed → 403.
- Both are registered as `APP_GUARD` in `src/auth/auth.module.ts`, so they apply to every route.
- `@CurrentUser()` (`src/auth/decorators/current-user.decorator.ts`) hands `request.user` to a handler.

## Admin seed

- `src/users/admin-seed.ts`: `parseAdminSeedEnv()` validates `ADMIN_*` env vars. `seedAdmin()` runs
  one `INSERT … ON CONFLICT … DO UPDATE` (create or promote, idempotent).
- `src/database/seed-admin.ts`: the CLI wrapper (`npm run db:seed:admin`).

## Scoring engine (`src/scoring/`)

- `engine.ts` `applyBall(state, ball)`: clone → (start innings 2 after the break) → `validateBall()` →
  team total and extras → striker stats → bowler stats → swap on odd runs run → wicket (the new batter
  takes the dismissed batter's end) → end-of-innings checks (target, all out, overs) → end-of-over
  (bowler change, swap if play continues) → match result → `lastBall` summary.
- `overs.ts`: `formatOvers()` ("18.3") and `runRate()`.
- `types.ts`: `BallInput`, `MatchState`, `InningsState`, `BallOutcome`. Pure data.
- Tests: `engine.spec.ts` (core rules), `engine.edge-cases.spec.ts` (wickets, endings, results,
  invalid input), `scoring.boundaries.spec.ts` (no framework/DB imports allowed).

## Health endpoint

- `src/health/health.controller.ts` `HealthController.check()`: `GET /api/health` returns `{ status: 'ok' }`.
  Liveness only, with no DB call (see D-017).
- `test/health.e2e-spec.ts`: boots `AppModule` + `configureApp()`, asserts the exact body and that
  `/health` (no prefix) is a 404.

## Frontend bootstrap (`apps/web`)

- `index.html` loads `src/main.tsx`, which mounts `<App />` into `#root` inside `<StrictMode>`.
- `vite.config.ts`: dev proxy, so `/api` → `http://localhost:3000` and `/ws` → the same host with
  `ws: true` (forwards the WebSocket Upgrade). The app only ever uses relative URLs.
- `npm run build` = `tsc -b` (type-check only, `noEmit`) then `vite build` → `apps/web/dist/`,
  which NestJS will serve in production.

## Local database

- `docker-compose.yml`: one `postgres:17-alpine` service on `127.0.0.1:5433`. The healthcheck runs
  `pg_isready`, and `npm run db:up` uses `--wait` so it returns only once Postgres accepts connections.
- `docker/postgres/init/01-create-test-db.sql` creates `krikbuzz_test` on first volume creation.
- `.env.example` lists every variable the app reads. Copy it to `.env` (git-ignored).

## Continuous integration

- `.github/workflows/ci.yml`: on every PR, `npm ci`, then lint, typecheck, `npm test`,
  `npm run test:e2e`, `npm run build`, with a Postgres 17 service on port 5433 for integration tests.

## Interview questions (filled in as the code lands)

### 1. How does a reconnecting fan get missed balls?

_TBD in PR 5._

### 2. How do we stop the AI from inventing statistics?

_TBD in PR 10._

### 3. What breaks first at 100,000 fans?

_TBD after PR 6 load tests, using real measurements._
