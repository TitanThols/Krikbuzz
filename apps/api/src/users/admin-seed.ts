import type { DataSource } from 'typeorm';
import { hashPassword } from '../auth/password.js';

export interface AdminSeedInput {
  email: string;
  password: string;
  name: string;
}

/** The value shipped in .env.example. Refuse to create an admin with it. */
const PLACEHOLDER_PASSWORD = 'replace-with-a-strong-password';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Reads and checks ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME. Throws with every problem listed. */
export function parseAdminSeedEnv(env: Record<string, string | undefined>): AdminSeedInput {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const password = env.ADMIN_PASSWORD ?? '';
  const name = env.ADMIN_NAME?.trim() || 'Match Admin';

  const problems: string[] = [];
  if (!EMAIL_PATTERN.test(email)) problems.push('ADMIN_EMAIL must be a valid email');
  if (password.length < 12) problems.push('ADMIN_PASSWORD must be at least 12 characters');
  if (password === PLACEHOLDER_PASSWORD) problems.push('ADMIN_PASSWORD is still the placeholder');
  if (password.length > 128) problems.push('ADMIN_PASSWORD must be at most 128 characters');
  if (name.length > 80) problems.push('ADMIN_NAME must be at most 80 characters');
  if (problems.length > 0) throw new Error(`Cannot seed admin: ${problems.join('; ')}`);

  return { email, password, name };
}

/**
 * Creates the admin, or updates the existing account with that email
 * (promotes it, resets name and password). Safe to run on every deploy.
 * Returns whether a new row was inserted.
 */
export async function seedAdmin(
  dataSource: DataSource,
  input: AdminSeedInput,
): Promise<{ id: string; created: boolean }> {
  const passwordHash = await hashPassword(input.password);
  // One atomic statement: no window between "does it exist?" and the write.
  // xmax = 0 is a Postgres idiom for "this row was inserted, not updated".
  const [row] = (await dataSource.query(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT ON CONSTRAINT users_email_key
     DO UPDATE SET role = 'admin', name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
     RETURNING id, (xmax = 0) AS created`,
    [input.email, input.name, passwordHash],
  )) as { id: string; created: boolean }[];
  return row;
}
