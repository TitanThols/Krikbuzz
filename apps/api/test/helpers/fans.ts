import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

let counter = 0;

/** Signs up a new fan and returns their token and id. */
export async function signUpFan(app: INestApplication<App>, name = 'Asha Fan'): Promise<{ token: string; id: string }> {
  counter += 1;
  const res = await request(app.getHttpServer())
    .post('/api/auth/signup')
    .send({ email: `fan${counter}-${Date.now()}@example.com`, password: 'correct-horse-9', name })
    .expect(201);
  return { token: res.body.token, id: res.body.user.id };
}
