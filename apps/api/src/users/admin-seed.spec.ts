import { parseAdminSeedEnv } from './admin-seed.js';

const valid = { ADMIN_EMAIL: 'Admin@Example.com ', ADMIN_PASSWORD: 'a-strong-passphrase' };

describe('parseAdminSeedEnv', () => {
  it('normalises the email and defaults the name', () => {
    expect(parseAdminSeedEnv(valid)).toEqual({
      email: 'admin@example.com',
      password: 'a-strong-passphrase',
      name: 'Match Admin',
    });
  });

  it('uses ADMIN_NAME when given', () => {
    expect(parseAdminSeedEnv({ ...valid, ADMIN_NAME: ' Umpire ' }).name).toBe('Umpire');
  });

  it.each([
    ['missing email', { ADMIN_PASSWORD: valid.ADMIN_PASSWORD }, /ADMIN_EMAIL/],
    ['bad email', { ...valid, ADMIN_EMAIL: 'admin' }, /ADMIN_EMAIL/],
    ['missing password', { ADMIN_EMAIL: valid.ADMIN_EMAIL }, /at least 12/],
    ['short password', { ...valid, ADMIN_PASSWORD: 'short' }, /at least 12/],
    ['placeholder password', { ...valid, ADMIN_PASSWORD: 'replace-with-a-strong-password' }, /placeholder/],
  ])('rejects %s', (_label, env, message) => {
    expect(() => parseAdminSeedEnv(env)).toThrow(message);
  });
});
