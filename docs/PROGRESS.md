# Progress

_Read this first at the start of every session._

## Status

- **Current PR:** PR 9: chat and moderation (branch `feat/chat`, stacked on PR 8, which is stacked on PR 7)
- **Current step:** PR 9 complete (3 commits). PRs 7–9 wait for the owner to push/merge. Next: deploy, then
  PR 10 (AI commentary + Ask the match) on 26 Dec.
- **On schedule?** **One day behind, catching up.** PRs 4–6 (planned 24 Dec) were done and merged on
  25 Dec morning; PRs 7, 8 and 9 are done on 25 Dec, so the 25 Dec plan is complete; PR 10 and PR 12 on 26 Dec.
  PR 11 (PWA/voice) is the first to cut.
- **Deployment:** `render.yaml` is merged; waiting for the owner to deploy and run the live load test.

## Revised plan

| Day | PRs |
|---|---|
| 23 Dec | ~~PR 1~~ · ~~PR 2~~ · ~~PR 3~~ (all merged) |
| 24 Dec | Planned: PR 4, PR 5, PR 6. **Slipped to 25 Dec.** |
| 25 Dec | ~~PR 4~~ · ~~PR 5~~ · ~~PR 6~~ (merged) · ~~PR 7~~ (scoreboard + feed) · ~~PR 8~~ (predictions + leaderboard) · ~~PR 9~~ (chat + moderation) · deploy + live load test (owner) |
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

## Completed in PR 5

- `feat(ws): implement native WebSocket gateway` (`/ws`, `@nestjs/platform-ws`, D-007 parameter rules)
- `feat(ws): implement ball broadcasting` (serialise once, 2 MB send-buffer cap, 30 s heartbeat)
- `feat(ws): add reconnect replay buffering` (register → buffer → query → send → drain → live)
- `test(ws): cover replay race conditions` (gated fake history + real mid-replay commits; mutation-checked)
- `test(ws): add 50-client load testing` (`scripts/load-test.ts`; local run: 0 missing/dupes/order errors,
  p95 11 ms, max 12 ms)

## Completed in PR 6

- `feat(api): serve the built web app and compress responses` (one origin; SPA fallback; gzip)
- `chore(deploy): configure production deployment` (`render.yaml`, `docs/DEPLOY.md`; production and
  rolling-deploy handoff rehearsed locally)

## Completed in PR 7

- `feat(ui): implement responsive scoreboard` (Floodlights design; `crease` figures added to ball messages)
- `feat(ui): add live ball-by-ball feed` (snapshot + last 30 balls + live; over chips; aria-live for
  wickets/over ends)
- `feat(ui): implement WebSocket reconnection` (since, duplicates ignored, backoff + jitter, online/offline,
  stall watchdog, Live/Reconnecting/Offline badge)

## Completed in PR 8

- `feat(predictions): add prediction API` (POST/GET me; window rules; unique constraint → 409)
- `feat(predictions): implement prediction locking` (match row lock shared with the simulator; tested by
  holding the lock mid-request, mutation-checked)
- `feat(leaderboard): implement points calculation` (scored in the ball's transaction, idempotent, voiding;
  public leaderboard; WS push after each over)
- `feat(ui): add predictions and leaderboard` (log in / sign up, bucket buttons, recent picks, live table)

## Completed in PR 9

- `feat(chat): implement fan chat API` (POST/GET, plain one-line text, 280 characters, WS `type: "chat"`)
- `feat(chat): add moderation and rate limiting` (5 per 10 s → 429 before moderation; local blocklist for
  English/Hindi/Hinglish with symbol tricks; optional free OpenAI moderation with a 1.5 s timeout and
  logged fallback; 422 before store/broadcast)
- `feat(ui): implement realtime fan chat` (history + live, plain text, counter, 422/429 messages)

## Next planned steps

24 Dec: PR 4 (simulator + match APIs), PR 5 (WebSocket + replay), PR 6 (deploy + live load test).

## Open questions

- Owner approval of about $13–14/month on Render, then the deploy itself (`docs/DEPLOY.md`).
- OpenAI: moderation verified free (25 Dec; free tier 250 requests/min, 5,000/day). Model pricing for
  PR 10 commentary and Ask must still be checked, with volume/cost numbers shown before building.
- How long the live link must stay up after 26 Dec.
- `GET /api/matches` returns a bare array (D-029). Confirm with the graders whether they expect
  `{ "matches": [...] }`.

## Testing status

- API unit: 210 tests (health, env validation, admin seed parsing, scoring engine, demo generator,
  WebSocket parameters, hub broadcasting/heartbeat/backpressure, replay races, buckets/points,
  prediction window, rate limiter, local moderation in three languages, OpenAI moderation fallbacks).
- API integration/contract: 156 tests (health, auth, guards, admin seed, simulator incl. advisory lock,
  publish-after-commit and restart recovery, matches, balls, simulate, WebSocket gateway, replay,
  replay races, 50 clients, serving the web app, predictions, prediction locking, settling, leaderboard, chat, moderation and rate limiting).
- Web unit: 42 tests (score view, feed state and formatting, announcements, reconnection, session,
  target over, chat state).
- Load test (local, 50 clients, 60 s): PASS. Live-link run pending (owner deploys).
- CI green on PR 1 and on `main`.

## Deployment status

- Not deployed yet. `render.yaml` is ready: web `0.5c-512mb` ($7/month) + Postgres `0.1c-256mb`
  ($6/month), Singapore. Steps in `docs/DEPLOY.md`. Needs the owner's Render account and approval.
