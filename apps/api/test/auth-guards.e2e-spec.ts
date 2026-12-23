import { randomUUID } from 'node:crypto';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../src/auth/auth.types.js';
import { CurrentUser } from '../src/auth/decorators/current-user.decorator.js';
import { Public } from '../src/auth/decorators/public.decorator.js';
import { Roles } from '../src/auth/decorators/roles.decorator.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

/** Probe routes mounted only in this test, to exercise the global guards. */
@Controller('probe')
class GuardProbeController {
  @Public()
  @Get('public')
  open() {
    return { ok: true };
  }

  @Get('authenticated')
  authenticated(@CurrentUser() user: AuthUser) {
    return { user };
  }

  @Roles('admin')
  @Get('admin')
  adminOnly() {
    return { ok: true };
  }
}

const b64url = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');

describe('Auth guards (contract)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let fan: { token: string; id: string };
  const get = (path: string, auth?: string) => {
    const req = request(app.getHttpServer()).get(path);
    return auth === undefined ? req : req.set('Authorization', auth);
  };

  beforeAll(async () => {
    app = await createTestApp([GuardProbeController]);
    jwt = app.get(JwtService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const res = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email: 'fan@example.com', password: 'correct-horse-9', name: 'Asha Fan' });
    fan = { token: res.body.token, id: res.body.user.id };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('public routes', () => {
    it('need no token', async () => {
      await get('/api/probe/public').expect(200);
    });
  });

  describe('protected routes (default): 401 without a valid token', () => {
    it('accepts a valid bearer token and exposes the caller', async () => {
      const res = await get('/api/probe/authenticated', `Bearer ${fan.token}`).expect(200);
      expect(res.body.user).toEqual({ id: fan.id, role: 'fan' });
    });

    it.each([
      ['no Authorization header', undefined],
      ['empty header', ''],
      ['scheme without token', 'Bearer'],
      ['wrong scheme', 'Basic dXNlcjpwYXNz'],
      ['token without scheme', 'eyJhbGciOiJIUzI1NiJ9.e30.x'],
      ['garbage token', 'Bearer not.a.jwt'],
    ])('%s → 401', async (_label, header) => {
      await get('/api/probe/authenticated', header).expect(401);
    });

    it('token signed with a different secret → 401', async () => {
      const forged = await new JwtService({ secret: 'some-other-secret-0123456789abcdef' }).signAsync(
        { sub: fan.id, role: 'admin' },
      );
      await get('/api/probe/authenticated', `Bearer ${forged}`).expect(401);
    });

    it('tampered payload (role changed, original signature kept) → 401', async () => {
      const [header, , signature] = fan.token.split('.');
      const tampered = `${header}.${b64url({ sub: fan.id, role: 'admin' })}.${signature}`;
      await get('/api/probe/admin', `Bearer ${tampered}`).expect(401);
    });

    it('unsigned token (alg: none) → 401', async () => {
      const unsigned = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: fan.id, role: 'admin' })}.`;
      await get('/api/probe/admin', `Bearer ${unsigned}`).expect(401);
    });

    it('expired token → 401', async () => {
      const secret = process.env.JWT_SECRET as string;
      const expired = await new JwtService({ secret }).signAsync({
        sub: fan.id,
        role: 'fan',
        exp: Math.floor(Date.now() / 1000) - 60,
      });
      await get('/api/probe/authenticated', `Bearer ${expired}`).expect(401);
    });

    it('correctly signed token with an unknown role → 401', async () => {
      const odd = await jwt.signAsync({ sub: fan.id, role: 'superuser' });
      await get('/api/probe/authenticated', `Bearer ${odd}`).expect(401);
    });
  });

  describe('role-restricted routes', () => {
    it('fan → 403 (authenticated, wrong role)', async () => {
      await get('/api/probe/admin', `Bearer ${fan.token}`).expect(403);
    });

    it('admin → 200', async () => {
      const admin = await jwt.signAsync({ sub: randomUUID(), role: 'admin' });
      await get('/api/probe/admin', `Bearer ${admin}`).expect(200);
    });

    it('no token → 401, not 403', async () => {
      await get('/api/probe/admin').expect(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the caller profile', async () => {
      const res = await get('/api/auth/me', `Bearer ${fan.token}`).expect(200);
      expect(res.body).toEqual({
        user: { id: fan.id, email: 'fan@example.com', name: 'Asha Fan', role: 'fan' },
      });
    });

    it('401 without a token', async () => {
      await get('/api/auth/me').expect(401);
    });

    it('401 when the account behind a valid token no longer exists', async () => {
      await app.get(DataSource).query('DELETE FROM users WHERE id = $1', [fan.id]);
      await get('/api/auth/me', `Bearer ${fan.token}`).expect(401);
    });
  });
});
