import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '../src/auth/auth.types.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

const valid = { email: 'fan@example.com', password: 'correct-horse-9', name: 'Asha Fan' };

describe('POST /api/auth/signup (contract)', () => {
  let app: INestApplication<App>;
  const signup = (body: unknown) =>
    request(app.getHttpServer()).post('/api/auth/signup').send(body as object);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('201: returns { token, user } and never the password or its hash', async () => {
    const res = await signup(valid).expect(201);

    expect(Object.keys(res.body).sort()).toEqual(['token', 'user']);
    expect(res.body.user).toEqual({
      id: expect.any(String),
      email: 'fan@example.com',
      name: 'Asha Fan',
      role: 'fan',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|argon2/i);
  });

  it('issues a JWT signed by us, whose subject is the new user', async () => {
    const res = await signup(valid).expect(201);
    const payload = await app.get(JwtService).verifyAsync<JwtPayload>(res.body.token);

    expect(payload.sub).toBe(res.body.user.id);
    expect(payload.role).toBe('fan');
  });

  it('always creates a fan, even when the body asks for admin', async () => {
    const res = await signup({ ...valid, role: 'admin' }).expect(201);
    expect(res.body.user.role).toBe('fan');

    const [row] = await app.get(DataSource).query('SELECT role FROM users WHERE id = $1', [
      res.body.user.id,
    ]);
    expect(row.role).toBe('fan');
  });

  it('stores an argon2id hash, never the plain password', async () => {
    const res = await signup(valid).expect(201);
    const [row] = await app.get(DataSource).query('SELECT password_hash FROM users WHERE id = $1', [
      res.body.user.id,
    ]);
    expect(row.password_hash).toMatch(/^\$argon2id\$/);
    expect(row.password_hash).not.toContain(valid.password);
  });

  it('normalises email: trims and lowercases', async () => {
    const res = await signup({ ...valid, email: '  Fan@Example.COM ' }).expect(201);
    expect(res.body.user.email).toBe('fan@example.com');
  });

  it('409 on a duplicate email, even with different casing', async () => {
    await signup(valid).expect(201);
    await signup({ ...valid, email: 'FAN@example.com', name: 'Someone Else' }).expect(409);
  });

  it('concurrent duplicate signups: exactly one 201 and one 409', async () => {
    const [a, b] = await Promise.all([signup(valid), signup(valid)]);

    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
    const [{ count }] = await app.get(DataSource).query('SELECT count(*)::int AS count FROM users');
    expect(count).toBe(1);
  });

  describe('400 on an invalid body', () => {
    it.each([
      ['empty body', {}],
      ['missing email', { password: valid.password, name: valid.name }],
      ['malformed email', { ...valid, email: 'not-an-email' }],
      ['missing password', { email: valid.email, name: valid.name }],
      ['short password', { ...valid, password: 'short' }],
      ['overlong password', { ...valid, password: 'x'.repeat(129) }],
      ['non-string password', { ...valid, password: 12345678 }],
      ['blank name', { ...valid, name: '   ' }],
      ['overlong name', { ...valid, name: 'n'.repeat(81) }],
    ])('%s', async (_label, body) => {
      await signup(body).expect(400);
    });

    it('malformed JSON', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/signup')
        .set('Content-Type', 'application/json')
        .send('{"email": ')
        .expect(400);
    });
  });
});
