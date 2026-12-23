import { QueryFailedError } from 'typeorm';

/** SQLSTATE 23505: an INSERT/UPDATE violated a unique constraint. */
const UNIQUE_VIOLATION = '23505';

/**
 * True when `err` is a unique-constraint violation, optionally on a specific
 * constraint (e.g. 'users_email_key'). Lets services turn a race the database
 * already resolved into a clean 409 instead of a 500.
 */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  if (!(err instanceof QueryFailedError)) return false;
  const driverError = err.driverError as { code?: string; constraint?: string };
  return (
    driverError.code === UNIQUE_VIOLATION &&
    (constraint === undefined || driverError.constraint === constraint)
  );
}
