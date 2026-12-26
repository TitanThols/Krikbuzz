# Performance

Measured numbers behind the walkthrough's question 3. Everything here comes from a run, not an
estimate, unless it says "estimate".

## Setup (26 Dec 2026)

- **Machine:** Apple M5 laptop (10 cores, 16 GB), Node 26.0.0, Postgres 17 in Docker on the same machine.
- **Server:** one API process (`node apps/api/dist/main.js`, production build), started fresh for the
  10,000-client run. The demo simulator bowls a ball every 2.5 s, and each ball also produces a
  commentary message (templates, no OpenAI key), so each ball means 2 frames per fan.
- **Client:** `scripts/load-test.ts`, a single Node process holding every socket, on the same machine.
  `--pid` samples the server's memory (RSS) and CPU time with `ps`.
- **Frame sizes:** a ball message averages 578 bytes of JSON, a commentary message 129 bytes.

## WebSocket fan-out

`node scripts/load-test.ts --url http://localhost:3000 --clients N --duration 30 --batch 500 --pid <server pid>`

| Clients | Connected | Missing / dupes / out of order | Latency p50 / p95 / max (ms) | Server RSS | Server CPU while listening |
|---:|---:|---|---|---|---|
| 50 (60 s) | 50 | 0 / 0 / 0 | 7 / 11 / 12 | n/a | n/a |
| 1,000 | 1,000 in 0.7 s | 0 / 0 / 0 | 23 / 37 / 43 | 97 → 167 MB | 1.8% of one core |
| 5,000 | 5,000 in 2.9 s | 0 / 0 / 0 | 50 / 83 / 112 | 163 → 272 MB | 4.5% of one core |
| 10,000 | 10,000 in 6.0 s | 0 / 0 / 0 | 78 / 152 / 230 | **133 → 338 MB (fresh server)** | **8.6% of one core** |

- **Memory per connection:** about **21 KB** (205 MB for 10,000 sockets on a fresh server). The 1,000 run
  shows more per client because the heap was still growing at start-up.
- **CPU per frame:** at 10,000 fans, 8.6% of a core for 2 frames per fan every 2.5 s works out to about
  **11 µs per frame sent**. Each message is serialised once and the same string is written to every
  socket (`realtime-hub.ts`: `onBall()` sends the ball's stored JSON, and `broadcast()` takes a
  prebuilt string).
- **Latency is mostly the test client.** One Node process reads all 10,000 sockets on one thread. The
  "spread" (first to last arrival of the same ball across clients) has a p50 of 141 ms at 10,000, while
  the server used under 9% of a core. Most of the rise from 7 ms to 152 ms is the client working through
  10,000 messages in turn.
- **Limit of the test machine:** macOS has 16,384 local ports, so above about 15,000 sockets one machine
  can't open more, and closed sockets hold their port for about 30 s (TIME_WAIT). Larger runs need
  several client machines.
- **In CI:** `test/ws-load.e2e-spec.ts` repeats the check at 50 and 1,000 clients (each ball to every
  client, once, in order, under 1 s). The 1,000-client case takes about 0.9 s.

## Write bursts

`node scripts/burst-test.ts --url http://localhost:3000 --fans 400` (local only: it creates accounts)

| What | Result |
|---|---|
| Signups, 50 in flight | **≈ 93/s**, p50 280 ms, p95 515 ms (argon2id, 19 MiB per hash, on libuv's 4 worker threads) |
| 400 predictions for the same over, all at once | **≈ 460–510/s**, p95 746–824 ms, all 201 |

Predictions are serialised on purpose. Each one locks the match row (`SELECT … FOR UPDATE`) to check
the window against the latest ball, which is what makes "no prediction after the over starts" exact
(D-038). The simulator's ball transaction takes the same lock.

## What these numbers mean for 100,000 fans (estimates from the measurements)

| Resource | Measured | At 100,000 fans |
|---|---|---|
| Socket memory | 21 KB each | ≈ 2.1 GB + ≈ 130 MB base. A 512 MB instance holds about **15,000–18,000**. |
| Fan-out CPU | ≈ 11 µs per frame | 2 frames × 100,000 per ball ≈ **2.2 s of one core per 2.5 s ball**, close to a full core, on Node's single thread. |
| Egress | 707 bytes per ball (both frames) per fan | ≈ 71 MB per ball, **≈ 28 MB/s (≈ 230 Mbit/s)** before compression. |
| Prediction burst | ≈ 500/s | If even 10% of fans predict in the ~15 s between overs, 10,000 predictions need ≈ 20 s, longer than the gap. Balls wait behind the same lock. |
| Login storm | ≈ 93 signups/s | 100,000 new accounts take ≈ 18 minutes; tokens are kept in the browser, so returning fans don't hash again. |
| Chat | O(messages × fans) | 10 messages/s to 100,000 fans = 1,000,000 frames/s, about 12× the ball fan-out (80,000 frames/s). |

Live-link numbers (Render) are added after the owner deploys and runs
`npm run load-test -- --url https://… --clients 50 --duration 60`.
