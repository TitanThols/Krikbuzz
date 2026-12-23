import { defineConfig } from 'vitest/config';

// Contract tests boot the real app against a real Postgres: always the
// dedicated test database, never the dev one.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://krikbuzz:krikbuzz@localhost:5433/krikbuzz_test';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['./test/setup.ts'],
    include: ['**/*.e2e-spec.ts'],
    // Env vars set here win over any .env file (dotenv never overrides).
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DATABASE_URL,
    },
    // Test files share one database, so run them one at a time.
    fileParallelism: false,
  },
});
