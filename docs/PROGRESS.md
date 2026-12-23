# Progress

_Read this first at the start of every session._

## Status

- **Current PR:** PR 3: scoring engine (branch `feat/scoring-engine`)
- **Current step:** PR 3 complete. Pushed `feat/scoring-engine`, waiting for the PR to be opened and merged.
- **On schedule?** Yes, for 23 Dec (PRs 1–3 done). PR 1 and PR 2 merged on 23 Dec (PR 1's commits are dated 22 Dec at the
  graders' request). PR 3 on 23 Dec evening puts us back on the original plan.

## Revised plan

| Day | PRs |
|---|---|
| 23 Dec | ~~PR 1~~ merged · ~~PR 2~~ merged · PR 3 (pure scoring engine, test-first) |
| 24 Dec | PR 3 (if not done) · PR 4 (simulator + match APIs) · PR 5 (WebSocket + replay) · PR 6 (deploy + live load test) |
| 25 Dec | PR 7 (scoreboard + feed), PR 8 (predictions + leaderboard), PR 9 (chat + moderation) |
| 26 Dec | PR 10 (AI commentary + Ask), PR 12 (a11y, docs, final tests). PR 11 (PWA/voice) only if time remains |

Cut order if behind: Redis scaling → innings summary → push notifications → voice.
Never cut tests for realtime, predictions or auth.

## Completed

- **PR 1** (merged, CI green): monorepo, NestJS 12 API, React 19 + Vite 8 web, Postgres 17 in Docker,
  `GET /api/health`, GitHub Actions CI.
- **PR 2** (merged, CI green)
  - Step 1: validated config (fails fast on bad env), TypeORM connection (`synchronize: false`), `User` entity.
  - Step 2: `CreateUsers` migration, CLI scripts (`db:migrate`, `db:check`), e2e global setup, CI drift check.
  - Step 3: `POST /api/auth/signup` (argon2id, JWT, 409 on duplicate, 400 on invalid body, role always fan).
  - Step 4: `POST /api/auth/login` (identical 401 for unknown email / wrong password, timing-equalised).
  - Step 5: global `JwtAuthGuard` + `RolesGuard`, `@Public()`, `@Roles()`, `@CurrentUser()`, `GET /api/auth/me`.
  - Step 6: idempotent admin seed script (`npm run db:seed:admin`).

## Completed in PR 3

- Step 1: `applyBall` / `createMatch`, `formatOvers`, `runRate`, `InvalidBallError`; 22 core tests (written
  first) + a boundary test.
- Step 2: 35 edge-case tests; hand mutation testing (4/4 planted bugs caught).

## Remaining (PR 3)

1. ~~`feat(scoring): implement pure scoring engine`~~ done
2. ~~`test(scoring): cover cricket scoring edge cases`~~ done

## Next planned steps

24 Dec: PR 4 (simulator + match APIs), PR 5 (WebSocket + replay), PR 6 (deploy + live load test).

## Open questions

- Render plan and pricing: verify before PR 6 (free web services sleep; free Postgres expires).
- OpenAI pricing and rate limits: verify before PR 10.
- How long the live link must stay up after 26 Dec.

## Testing status

- API unit: 79 tests (health, env validation, admin seed parsing, scoring engine: 22 core + 35 edge cases + boundaries).
- API contract: 53 tests (health, signup incl. concurrent duplicates, login, guards: 401/403 matrix, /me, admin seed).
- CI green on PR 1 and on `main`.

## Deployment status

- Not deployed. Target: Render (paid instance required, to be confirmed in PR 6).
