import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/test-db.js';

// Contract tests boot the real app against a real Postgres: always the
// dedicated test database, never the dev one.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['./test/setup.ts'],
    // Rebuild the test schema from migrations once per run.
    globalSetup: ['./test/global-setup.ts'],
    include: ['**/*.e2e-spec.ts'],
    // Env vars set here win over any .env file (dotenv never overrides).
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DATABASE_URL,
      // Throwaway value for tests only.
      JWT_SECRET: 'test-only-jwt-secret-0123456789abcdef',
      // Tests bowl balls by hand; a test that needs ticking calls start().
      SIMULATOR_ENABLED: 'false',
      SIMULATOR_TICK_MS: '100',
      // Never call the real OpenAI from tests, even if the developer has a key.
      OPENAI_API_KEY: '',
      // Fake slow models time out quickly in tests.
      AI_TIMEOUT_MS: '300',
    },
    // Test files share one database, so run them one at a time.
    fileParallelism: false,
  },
});
