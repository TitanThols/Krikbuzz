# Architecture

How Krikbuzz Live fits together. The reasons behind each choice are in [DECISIONS.md](DECISIONS.md)
(D-numbers below). The code path for each feature is in [WALKTHROUGH.md](WALKTHROUGH.md), and the
measured limits are in [PERFORMANCE.md](PERFORMANCE.md).

## The system

```mermaid
flowchart LR
  subgraph Browser
    W[React app<br/>apps/web]
  end
  subgraph "One Node process (apps/api)"
    REST[REST controllers<br/>/api/*]
    GW[WS gateway<br/>/ws]
    HUB[RealtimeHub<br/>replay + live fan-out]
    SIM[Simulator<br/>advisory-lock leader]
    EV((BallEvents))
    PRED[Predictions<br/>settle in ball tx]
    COM[Commentary queue]
    ASK[Ask the match]
    CHAT[Chat + moderation]
    LLM[[LlmProvider]]
  end
  PG[(PostgreSQL)]
  OAI[(OpenAI API)]

  W -- HTTPS JSON --> REST
  W <-- WebSocket --> GW
  GW --> HUB
  SIM -- one tx per ball --> PG
  SIM -- after commit --> EV
  EV --> HUB
  EV --> COM
  SIM --> PRED
  REST --> PG
  HUB -- replay query --> PG
  COM --> LLM
  ASK --> LLM
  CHAT -- moderation --> OAI
  LLM --> OAI
  COM -- commentary --> HUB
  CHAT -- chat --> HUB
  PRED -- leaderboard --> HUB
```

- **One origin (D-003, D-015):** the API serves the built web app, REST under `/api` and the WebSocket
  at `/ws`. In development Vite proxies both, so the browser never needs CORS.
- **One process, one instance (D-011, D-033):** the hub keeps its sockets in memory and the simulator
  runs only on the instance holding a Postgres advisory lock. Scaling out would add Redis pub/sub
  between instances (optional feature G1, not built); see "Scaling" below.

## A ball's journey

1. **Simulator** (`simulator/simulator.service.ts`): every 2.5 s, only on the advisory-lock holder,
   opens one transaction: `SELECT … FOR UPDATE` on the match row, applies the next seeded delivery with
   the pure scoring engine (`scoring/`), inserts the ball with the next `seq`, settles the predictions
   for an over that just ended, and updates the match state (D-026, D-028, D-039).
2. **After commit**, `BallEvents` notifies its listeners synchronously. A ball that never committed is
   never broadcast.
3. **RealtimeHub** sends the ball's stored JSON to every live socket. Sockets still replaying history
   buffer it (D-030).
4. **CommentaryService** queues the ball, which is already on its way to fans. A model line, or a
   template, follows later as a `commentary` message with the same `seq` (D-043).
5. If an over ended, the new **leaderboard** is pushed as a `leaderboard` message.

## Reconnects without gaps or duplicates (D-007, D-030, D-036)

- Every message carries a per-match integer `seq`, assigned under the match row lock.
- The browser reconnects to `/ws?matchId=demo&since=<last seq>`, using exponential backoff with jitter.
- The hub registers the socket as "catching up" *before* querying, replays from Postgres in batches,
  then flushes the buffer, skipping any seq ≤ the last one sent. The walkthrough's question 1 has the
  proof.

## Data model

| Table | Key | Holds |
|---|---|---|
| `users` | `id` uuid; unique `email` | name, argon2id `password_hash` (never selected by default), `role` fan/admin |
| `matches` | `id` (`demo`) | `run_number`, `last_seq`, `next_delivery`, scorecard `state` (jsonb) |
| `balls` | (`match_id`, `seq`) | the stored ball `message` plus columns for queries: innings, over, runs, wicket |
| `predictions` | `id`; unique (user, match, run, innings, over) | bucket, status pending/scored/void, points |
| `chat_messages` | `id`; index (match, created_at) | one-line text, user |
| `ball_commentary` | (`match_id`, `seq`) → `balls` | `facts_hash`, text, `source` llm/template |

Schema changes go through hand-written migrations only (`synchronize: false`), and CI runs a drift
check comparing entities with migrations (D-020, D-021).

## Security model

- **Auth (D-022 to D-024):** JWT bearer tokens. Guards apply to every route by default, `@Public()`
  marks the public GETs, and `simulate` also needs the admin role. The WebSocket needs no token.
- **Writes are rate limited per user:** chat 5 per 10 s and Ask 5 per 30 s (429 + `Retry-After`).
- **Untrusted text:** chat and questions are tidied (control and zero-width characters removed), length
  checked, and rendered by React as text only. Chat passes a local blocklist and then OpenAI moderation
  (D-041). Questions reach the model only as JSON data.
- **The model is never trusted (D-044):** it picks a typed query, our code runs parameterised SQL, and
  any wording it adds must pass the grounding check. Details are in the walkthrough's question 2.
- **Secrets** come only from the environment, validated at start-up (D-019). `.env.example` has
  placeholders only.

## AI (D-042 to D-044)

- `LlmProvider` is a one-method interface. `OpenAiProvider` calls the Responses API with a timeout,
  and with no API key the provider is `null`: commentary and Ask then use templates, and every feature
  keeps working.
- Commentary is cached by a hash of the ball's facts, so repeated demo loops cost nothing after the
  first: 1,936 distinct deliveries ≈ $0.10 once.

## Web app (`apps/web`)

- `useMatch` loads a snapshot and the recent balls, then follows the socket (`feed/connection.ts`:
  states Live / Reconnecting / Offline). Other message types (leaderboard, chat, commentary) arrive
  through `onEvent`.
- Layout (D-047): a match hero (scores, crease, chase tracker), tabs for Commentary, Scorecard,
  Leaderboard and Fan chat, and a sidebar with Predictions, Ask the match and Top fans. Each panel has
  loading, empty and error states.
- Accessibility: skip link, visible focus, labelled inputs, a polite live region for wickets and over
  endings, and reduced motion. Checked with axe-core at 360px and 1280px.

## Scaling (measured, see PERFORMANCE.md)

One instance handled 10,000 sockets with p95 152 ms at about 21 KB each. Going from there to 100,000
fans would take, in order:

1. **Prediction writes off the match row lock:** check the window against an in-memory "current over"
   (or a `predictions_open` row) and insert without `FOR UPDATE`, so a burst can't delay balls.
2. **More memory or more instances**, with Redis pub/sub so every instance's hub receives every ball.
   The advisory lock already keeps a single simulator.
3. **Chat fan-out limits:** slow mode or sampling at high volume, since chat costs O(messages × fans).
4. **A CDN or edge cache** for the public GETs, and permessage-deflate or smaller frames to cut egress.
