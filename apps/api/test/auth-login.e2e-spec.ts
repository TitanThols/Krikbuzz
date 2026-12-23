import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { JwtPayload } from '../src/auth/auth.types.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

const account = { email: 'fan@example.com', password: 'correct-horse-9', name: 'Asha Fan' };

describe('POST /api/auth/login (contract)', () => {
  let app: INestApplication<App>;
  let userId: string;
  const login = (body: unknown) =>
    request(app.getHttpServer()).post('/api/auth/login').send(body as object);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const res = await request(app.getHttpServer()).post('/api/auth/signup').send(account);
    userId = res.body.user.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('200: returns the same { token, user } shape as signup', async () => {
    const res = await login({ email: account.email, password: account.password }).expect(200);

    expect(Object.keys(res.body).sort()).toEqual(['token', 'user']);
    expect(res.body.user).toEqual({
      id: userId,
      email: account.email,
      name: account.name,
      role: 'fan',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|argon2/i);
  });

  it('issues a valid JWT for that user', async () => {
    const res = await login({ email: account.email, password: account.password }).expect(200);
    const payload = await app.get(JwtService).verifyAsync<JwtPayload>(res.body.token);
    expect(payload).toMatchObject({ sub: userId, role: 'fan' });
  });

  it('accepts the email in any case and with surrounding spaces', async () => {
    await login({ email: '  FAN@Example.com ', password: account.password }).expect(200);
  });

  it('401 for a wrong password', async () => {
    await login({ email: account.email, password: 'wrong-password' }).expect(401);
  });

  it('401 for an unknown email', async () => {
    await login({ email: 'nobody@example.com', password: account.password }).expect(401);
  });

  it('unknown email and wrong password are indistinguishable (same status and body)', async () => {
    const wrongPassword = await login({ email: account.email, password: 'wrong-password' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'wrong-password' });

    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(wrongPassword.body.message).toBe('Invalid email or password');
  });

  describe('400 on an invalid body', () => {
    it.each([
      ['empty body', {}],
      ['missing password', { email: account.email }],
      ['empty password', { email: account.email, password: '' }],
      ['non-string password', { email: account.email, password: 123 }],
      ['malformed email', { email: 'nope', password: account.password }],
    ])('%s', async (_label, body) => {
      await login(body).expect(400);
    });
  });
});
