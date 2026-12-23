/** The dedicated test database. Contract tests never touch the dev database. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://krikbuzz:krikbuzz@localhost:5433/krikbuzz_test';
