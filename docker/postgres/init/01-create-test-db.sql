-- Separate database for integration tests, so test runs can truncate tables
-- without touching development data. Runs only on first volume creation.
CREATE DATABASE krikbuzz_test;
