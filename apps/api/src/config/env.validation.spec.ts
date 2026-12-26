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

  it('enables the simulator with a 2.5 s tick by default', () => {
    const env = validateEnv(valid);
    expect(env.SIMULATOR_ENABLED).toBe('true');
    expect(env.SIMULATOR_TICK_MS).toBe(2500);
  });

  it('keeps SIMULATOR_ENABLED="false" as false and rejects other values', () => {
    expect(validateEnv({ ...valid, SIMULATOR_ENABLED: 'false' }).SIMULATOR_ENABLED).toBe('false');
    expect(() => validateEnv({ ...valid, SIMULATOR_ENABLED: 'yes' })).toThrow(/SIMULATOR_ENABLED/);
  });

  it('rejects a tick slower than the 3 s contract', () => {
    expect(() => validateEnv({ ...valid, SIMULATOR_TICK_MS: '3000' })).toThrow(/SIMULATOR_TICK_MS/);
  });

  it('treats OpenAI as optional, with a 1.5 s moderation timeout by default', () => {
    const env = validateEnv(valid);
    expect(env.OPENAI_API_KEY).toBe('');
    expect(env.MODERATION_TIMEOUT_MS).toBe(1500);
    expect(() => validateEnv({ ...valid, MODERATION_TIMEOUT_MS: '60000' })).toThrow(/MODERATION_TIMEOUT_MS/);
  });

  it('defaults the AI model and timeout', () => {
    const env = validateEnv(valid);
    expect(env.OPENAI_MODEL).toBe('gpt-6-luna');
    expect(env.AI_TIMEOUT_MS).toBe(3000);
    expect(() => validateEnv({ ...valid, AI_TIMEOUT_MS: '50' })).toThrow(/AI_TIMEOUT_MS/);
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
