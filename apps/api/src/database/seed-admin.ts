/**
 * CLI: create or update the admin account from environment variables.
 *   npm run db:seed:admin               (repo root: builds, then runs)
 *   node dist/database/seed-admin.js    (production, after the build)
 */
import { parseAdminSeedEnv, seedAdmin } from '../users/admin-seed.js';
// Importing the CLI data source also loads .env files (real env vars win).
import dataSource from './data-source.js';

const input = parseAdminSeedEnv(process.env);

await dataSource.initialize();
try {
  const { id, created } = await seedAdmin(dataSource, input);
  // Never log the password.
  console.log(`${created ? 'Created' : 'Updated'} admin ${input.email} (id ${id})`);
} finally {
  await dataSource.destroy();
}
