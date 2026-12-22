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

- `src/main.ts` `bootstrap()`: creates the Nest app from `AppModule`, sets the global `/api`
  prefix, enables shutdown hooks (SIGTERM → cleanup, used later by the simulator lock), listens on `PORT`.
- `src/app.module.ts`: the root module. Every feature module gets added to its `imports`.
- `tsconfig.build.json`: compiles only `src/` (no specs) into `dist/`; `npm run start:prod` runs `dist/main.js`.

## Interview questions (filled in as the code lands)

### 1. How does a reconnecting fan get missed balls?

_TBD in PR 5._

### 2. How do we stop the AI from inventing statistics?

_TBD in PR 10._

### 3. What breaks first at 100,000 fans?

_TBD after PR 6 load tests, using real measurements._
