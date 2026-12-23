import { validateEnv } from './env.validation.js';

const valid = {
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  JWT_SECRET: 'a'.repeat(32),
};

describe('validateEnv', () => {
  it('accepts a minimal valid environment and applies defaults', () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
  });

  it('converts PORT from string to number', () => {
    expect(validateEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('fails fast when DATABASE_URL is missing', () => {
    expect(() => validateEnv({ JWT_SECRET: valid.JWT_SECRET })).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-postgres DATABASE_URL', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'mysql://x' })).toThrow(/postgres:\/\//);
  });

  it('rejects an out-of-range PORT', () => {
    expect(() => validateEnv({ ...valid, PORT: '70000' })).toThrow(/PORT/);
  });

  describe('JWT_SECRET', () => {
    it('fails fast when it is missing', () => {
      expect(() => validateEnv({ DATABASE_URL: valid.DATABASE_URL })).toThrow(/JWT_SECRET/);
    });

    it('rejects a short secret', () => {
      expect(() => validateEnv({ ...valid, JWT_SECRET: 'too-short' })).toThrow(/at least 32/);
    });

    it('rejects the .env.example placeholder', () => {
      expect(() =>
        validateEnv({ ...valid, JWT_SECRET: 'replace-with-a-long-random-string' }),
      ).toThrow(/placeholder/);
    });
  });
});
