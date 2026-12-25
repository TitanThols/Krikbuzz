# Progress

_Read this first at the start of every session._

## Status

- **Current PR:** PR 4: simulator and match APIs (branch `feat/simulator-match-api`)
- **Current step:** PR 4 complete; PRs 5 and 6 are being built on top of it.
- **On schedule?** **No, one day behind.** PRs 4–6 were planned for 24 Dec; the work was done on 25 Dec.
  The 25 Dec PRs (7–9) move to the rest of 25 Dec and 26 Dec. If we fall further behind, cut PR 11
  (PWA/voice) first.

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

## Completed in PR 4

- `feat(simulator): add deterministic demo match generator` (seeded PRNG, 8 seeds, fictional teams)
- `feat(db): add matches and balls schema` (PK `(match_id, seq)`, ball message stored as text)
- `feat(simulator): implement demo match engine` (advisory-lock leader, 2.5 s chained ticks, one
  transaction per ball, publish after commit, restart recovery, endless loop)
- `feat(matches): add match listing endpoint` (`GET /api/matches`, `GET /api/matches/:id` snapshot)
- `feat(matches): add ball history endpoint` (`GET /api/matches/:id/balls?since=`, streamed in batches)
- `feat(matches): add admin simulate endpoint` (`POST /api/matches/:id/simulate`, D-008)

## Next planned steps

24 Dec: PR 4 (simulator + match APIs), PR 5 (WebSocket + replay), PR 6 (deploy + live load test).

## Open questions

- Render plan and pricing: verify before PR 6 (free web services sleep; free Postgres expires).
- OpenAI pricing and rate limits: verify before PR 10.
- How long the live link must stay up after 26 Dec.
- `GET /api/matches` returns a bare array (D-029). Confirm with the graders whether they expect
  `{ "matches": [...] }`.

## Testing status

- API unit: 95 tests (health, env validation, admin seed parsing, scoring engine, demo generator).
- API integration/contract: 82 tests (health, auth, guards, admin seed, simulator incl. advisory lock,
  publish-after-commit and restart recovery, matches, balls, simulate).
- CI green on PR 1 and on `main`.

## Deployment status

- Not deployed. Target: Render (paid instance required, to be confirmed in PR 6).
