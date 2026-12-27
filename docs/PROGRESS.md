# Progress

_Read this first at the start of every session._

## Status

- **Current PR:** PR 11: offline scorecard and voice input (branch `feat/offline-voice`, stacked on PR 12's
  `feat/polish-docs`, which is stacked on PR 10's `feat/ai-commentary`)
- **Current step:** all planned PRs are complete (PR 10: 5 commits, PR 12: 5, PR 11: 2), plus the UI
  redesign the owner asked for (branch `feat/ui-redesign`, stacked on PR 11). Waiting for the owner to
  push, merge and deploy. Then the live checks and the mock interview.
- **On schedule?** **Yes.** Everything planned for 26 Dec is done, including the optional PR 11.
- **Deployment:** not deployed yet. The owner deploys to Render (`chore/render-free-tier`), sets
  `OPENAI_API_KEY`, then runs `npm run contract-check` and `npm run load-test` against the live URL.

## Revised plan

| Day | PRs |
|---|---|
| 23 Dec | ~~PR 1~~ · ~~PR 2~~ · ~~PR 3~~ (all merged) |
| 24 Dec | Planned: PR 4, PR 5, PR 6. **Slipped to 25 Dec.** |
| 25 Dec | ~~PR 4~~ · ~~PR 5~~ · ~~PR 6~~ (merged) · ~~PR 7~~ (scoreboard + feed) · ~~PR 8~~ (predictions + leaderboard) · ~~PR 9~~ (chat + moderation) · deploy + live load test (owner) |
| 26 Dec | ~~PR 10~~ (AI commentary + Ask) · ~~PR 12~~ (a11y, docs, final tests) · ~~PR 11~~ (offline scorecard, voice) |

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

## Completed in PR 10

- `feat(ai): implement LLM provider interface` (`LlmProvider`, OpenAI Responses API over `fetch`, null
  provider without a key; pricing checked on 26 Dec, D-042)
- `feat(ai): add cached ball commentary` (background queue after the broadcast, facts-only input,
  grounding check, template fallback, `ball_commentary` with `source`, cache by facts hash; D-043)
- `feat(ai): implement Ask the match` (typed queries + schema, parameterised SQL, template answers,
  checked rewording, refusals with help text, 5 per 30 s; D-044)
- `test(ai): add hallucination guardrail tests` (22-question evaluation file, prompt injection,
  misbehaving model; rewordings must keep every number)
- `feat(ui): add commentary and Ask the match` (commentary under each ball, Ask panel; checked at 360 px)

## Completed in PR 12

- `feat(a11y): improve accessibility` (axe-core audit at 360/1280 px: chat region fixed, skip link;
  keyboard walk verified; no violations remain)
- `test(e2e): verify API contract` (one suite for the graders' table; `scripts/contract-check.ts` for
  the live link)
- `test(perf): verify live WebSocket performance` (10,000 clients on one instance; burst test; a crash
  in the load test fixed; 1,000 clients in CI; `docs/PERFORMANCE.md`)
- `docs(project): add architecture documentation` (`docs/ARCHITECTURE.md`, README)
- `docs(project): complete walkthrough documentation` (question 3 with measurements; sections for
  accessibility and the contract/performance checks)

## Completed in PR 11 (optional)

- `feat(pwa): add offline scorecard` (service worker for the app shell; last scorecard in localStorage
  with an offline banner and automatic recovery; manifest and icons; D-045)
- `feat(ask): add voice input` (Web Speech API where available; fills the box, the fan presses Ask; D-046)

## Completed in the UI redesign (owner request)

- `feat(ui): redesign the match centre` (broadcast layout from the owner's reference: match hero with
  crests and chase tracker, ARIA tabs, new Scorecard tab, Top fans, bundled OFL fonts; D-047)
- `feat(ui): use a cricket ball logo` (tab icon, app icons and header logo; offline cache renamed so
  returning visitors get the new icons)

## Next planned steps

26 Dec: the owner pushes and merges PRs 10, 12, 11 and the redesign (in that order), deploys, and runs
`npm run contract-check` and `npm run load-test` against the live URL; then the mock interview.

## Open questions

- The deploy itself: the owner chose Render's free tier (branch `chore/render-free-tier`, not merged yet).
- OpenAI: moderation verified free (25 Dec). Model pricing verified 26 Dec (`gpt-6-luna`, D-042): it has
  no free tier, so commentary and Ask need a paid key (about $0.10 for the demo's commentary, then cached).
  Without a key the app uses templates.
- How long the live link must stay up after 26 Dec.
- `GET /api/matches` returns a bare array (D-029). Confirm with the graders whether they expect
  `{ "matches": [...] }`.

## Testing status

- API unit: 261 tests. API integration/contract: 226 tests (adds the graders' contract suite and the
  1,000-client WebSocket case). Web unit: 50 tests (adds the saved scorecard and voice input).
- Load test (local): 50 clients p95 11 ms; 10,000 clients p95 152 ms, nothing missing, ~21 KB per socket
  (`docs/PERFORMANCE.md`). Live-link run pending (owner deploys).
- Accessibility: axe-core reports no violations at 360 px and 1280 px.
- CI green on `main` after PR 9.

## Deployment status

- Not deployed yet. `render.yaml` is ready: web `0.5c-512mb` ($7/month) + Postgres `0.1c-256mb`
  ($6/month), Singapore. Steps in `docs/DEPLOY.md`. Needs the owner's Render account and approval.
