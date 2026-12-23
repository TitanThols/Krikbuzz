# Progress

_Read this first at the start of every session._

## Status

- **Current PR:** PR 2: database and authentication (branch `feat/db-auth`)
- **Current step:** PR 2 complete. Pushed `feat/db-auth`, waiting for the PR to be opened and merged.
- **On schedule?** Behind by about half a day. PR 1 merged on 23 Dec (its commits are dated 22 Dec at
  the graders' request; the work was done on 23 Dec). PR 2 runs on 23 Dec with real timestamps.

## Revised plan

| Day | PRs |
|---|---|
| 23 Dec | ~~PR 1~~ merged · PR 2 (DB + auth) · PR 3 (pure scoring engine, test-first) if time allows |
| 24 Dec | PR 3 (if not done) · PR 4 (simulator + match APIs) · PR 5 (WebSocket + replay) · PR 6 (deploy + live load test) |
| 25 Dec | PR 7 (scoreboard + feed), PR 8 (predictions + leaderboard), PR 9 (chat + moderation) |
| 26 Dec | PR 10 (AI commentary + Ask), PR 12 (a11y, docs, final tests). PR 11 (PWA/voice) only if time remains |

Cut order if behind: Redis scaling → innings summary → push notifications → voice.
Never cut tests for realtime, predictions or auth.

## Completed

- **PR 1** (merged, CI green): monorepo, NestJS 12 API, React 19 + Vite 8 web, Postgres 17 in Docker,
  `GET /api/health`, GitHub Actions CI.
- **PR 2**
  - Step 1: validated config (fails fast on bad env), TypeORM connection (`synchronize: false`), `User` entity.
  - Step 2: `CreateUsers` migration, CLI scripts (`db:migrate`, `db:check`), e2e global setup, CI drift check.
  - Step 3: `POST /api/auth/signup` (argon2id, JWT, 409 on duplicate, 400 on invalid body, role always fan).
  - Step 4: `POST /api/auth/login` (identical 401 for unknown email / wrong password, timing-equalised).
  - Step 5: global `JwtAuthGuard` + `RolesGuard`, `@Public()`, `@Roles()`, `@CurrentUser()`, `GET /api/auth/me`.
  - Step 6: idempotent admin seed script (`npm run db:seed:admin`).

## Remaining (PR 2)

1. ~~`feat(db): add initial database schema`~~ done
2. ~~`feat(db): configure TypeORM migrations`~~ done
3. ~~`feat(auth): implement user registration`~~ done
4. ~~`feat(auth): implement JWT login`~~ done
5. ~~`feat(auth): add role-based guards`~~ done
6. ~~`feat(auth): add admin seed script`~~ done

## Next planned steps

PR 3: pure scoring engine `(state, ball) => newState`, test-first (branch `feat/scoring-engine`).

## Open questions

- Render plan and pricing: verify before PR 6 (free web services sleep; free Postgres expires).
- OpenAI pricing and rate limits: verify before PR 10.
- How long the live link must stay up after 26 Dec.

## Testing status

- API unit: 16 tests (health, env validation incl. JWT_SECRET, admin seed env parsing).
- API contract: 53 tests (health, signup incl. concurrent duplicates, login, guards: 401/403 matrix, /me, admin seed).
- CI green on PR 1 and on `main`.

## Deployment status

- Not deployed. Target: Render (paid instance required, to be confirmed in PR 6).
