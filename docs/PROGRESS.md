# Progress

_Read this first at the start of every session._

## Status

- **Current PR:** PR 1: repository setup and application skeletons
- **Current step:** PR 1 complete. Pushed `chore/repo-setup`, waiting for the PR to be opened and merged.
- **On schedule?** Behind by one day. Work started on 23 Dec instead of 22 Dec. The plan below
  compresses the remaining days. The 22 Dec commits are backdated at the graders' request; the
  work itself was done on 23 Dec.

## Revised plan

| Day | PRs |
|---|---|
| 23 Dec | PR 1 (skeletons, Docker, health, CI), PR 3 (pure scoring engine, test-first) |
| 24 Dec | PR 2 (DB + auth), PR 4 (simulator + match APIs), PR 5 (WebSocket + replay), PR 6 (deploy + live load test) |
| 25 Dec | PR 7 (scoreboard + feed), PR 8 (predictions + leaderboard), PR 9 (chat + moderation) |
| 26 Dec | PR 10 (AI commentary + Ask), PR 12 (a11y, docs, final tests). PR 11 (PWA/voice) only if time remains |

Cut order if behind: Redis scaling → innings summary → push notifications → voice.
Never cut tests for realtime, predictions or auth.

## Completed

- Step 1 `chore(repo): initialize monorepo structure` pushed to `main` (initial commit).
- Step 2 `feat(api): initialize NestJS application`: NestJS 12 in `apps/api` (strict TS, ES modules, Vitest, oxlint).
- Step 3 `feat(web): initialize React and Vite application`: React 19 + Vite 8, dev proxy for `/api` and `/ws`.
- Step 4 `chore(docker): configure PostgreSQL environment`: Postgres 17 on `127.0.0.1:5433`, `.env.example`.
- Step 5 `feat(api): implement health endpoint`: unit test + contract (e2e) test.
- Step 6 `ci(github): configure pull request validation`: GitHub Actions with a Postgres service.

## Remaining (PR 1)

1. ~~`chore(repo): initialize monorepo structure`~~ done
2. ~~`feat(api): initialize NestJS application`~~ done
3. ~~`feat(web): initialize React and Vite application`~~ done
4. ~~`chore(docker): configure PostgreSQL environment`~~ done
5. ~~`feat(api): implement health endpoint`~~ done
6. ~~`ci(github): configure pull request validation`~~ done

## Next planned steps

PR 3 (scoring engine, test-first), then PR 2 (database + auth).

## Open questions

- Render plan and pricing: verify before PR 6 (free web services sleep; free Postgres expires).
- OpenAI pricing and rate limits: verify before PR 10.
- How long the live link must stay up after 26 Dec.

## Testing status

- API: 1 unit test, 2 contract tests (`GET /api/health`), all passing. A mutation check confirmed the contract test fails on a wrong body.
- `lint`, `typecheck` and `build` pass for both apps.

## Deployment status

- Not deployed. Target: Render (paid instance required, to be confirmed in PR 6).
