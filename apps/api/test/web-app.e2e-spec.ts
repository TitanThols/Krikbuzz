import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { serveWebApp } from '../src/web-app.js';
import { createTestApp } from './helpers/test-app.js';

/** One origin: the built web app, /api and /ws are all served by NestJS. */
describe('Serving the web app (integration)', () => {
  let app: INestApplication<App>;
  let dir: string;
  const get = (path: string, accept = 'text/html') =>
    request(app.getHttpServer()).get(path).set('Accept', accept);

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'krikbuzz-web-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Krikbuzz Live</title>');
    writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.log("app")');
    app = await createTestApp([], (a) => serveWebApp(a as unknown as NestExpressApplication, dir));
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves index.html at / without caching it', async () => {
    const res = await get('/').expect(200).expect('Content-Type', /html/);
    expect(res.text).toContain('Krikbuzz Live');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('serves index.html for client-side routes', async () => {
    const res = await get('/matches/demo').expect(200);
    expect(res.text).toContain('Krikbuzz Live');
  });

  it('serves hashed assets with a long cache lifetime', async () => {
    const res = await get('/assets/index-abc123.js', '*/*').expect(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('leaves /api alone: real routes answer, unknown ones are JSON 404s', async () => {
    await get('/api/health', '*/*').expect(200, { status: 'ok' });
    const res = await get('/api/nope').expect(404);
    expect(res.headers['content-type']).toMatch(/json/);
  });

  it('gzips responses for clients that accept it', async () => {
    const res = await get('/api/matches', 'application/json').set('Accept-Encoding', 'gzip');
    // Tiny bodies are below the compression threshold; check the middleware is wired.
    expect(res.headers['vary']).toMatch(/Accept-Encoding/i);
  });
});
