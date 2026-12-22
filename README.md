# Krikbuzz Live

A real-time cricket match centre: live scoreboard, ball-by-ball feed over native WebSockets,
predictions with a leaderboard, moderated fan chat, and grounded AI commentary.

## Layout

| Path | Purpose |
|---|---|
| `apps/api` | NestJS backend: REST under `/api`, WebSocket at `/ws`, serves the built web app |
| `apps/web` | React + Vite frontend |
| `scripts/` | Operational scripts (load test, cache warm-up) |
| `docs/` | Progress log, architecture decisions, code walkthrough |

## Requirements

- Node.js 26 (see `.nvmrc`)
- Docker (for local PostgreSQL)

Setup instructions are added as each part of the system lands.
