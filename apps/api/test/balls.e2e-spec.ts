import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { BallHistoryService } from '../src/matches/ball-history.service.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

describe('GET /api/matches/:id/balls (contract)', () => {
  let app: INestApplication<App>;
  let simulator: SimulatorService;
  const get = (path: string) => request(app.getHttpServer()).get(path);
  const seqs = (body: { balls: { seq: number }[] }) => body.balls.map((b) => b.seq);

  beforeAll(async () => {
    app = await createTestApp();
    simulator = app.get(SimulatorService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
    for (let i = 0; i < 5; i++) await simulator.bowlNext();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is public and returns every ball after since, in order', async () => {
    const res = await get('/api/matches/demo/balls?since=2').expect(200).expect('Content-Type', /json/);
    expect(seqs(res.body)).toEqual([3, 4, 5]);
    for (const ball of res.body.balls) {
      expect(ball.type).toBe('ball');
      expect(Number.isInteger(ball.seq)).toBe(true);
    }
  });

  it('returns the whole history when since is 0 or missing', async () => {
    expect(seqs((await get('/api/matches/demo/balls?since=0').expect(200)).body)).toEqual([1, 2, 3, 4, 5]);
    expect(seqs((await get('/api/matches/demo/balls').expect(200)).body)).toEqual([1, 2, 3, 4, 5]);
  });

  it('returns an empty list when the client is up to date', async () => {
    expect((await get('/api/matches/demo/balls?since=5').expect(200)).body).toEqual({ balls: [] });
    expect((await get('/api/matches/demo/balls?since=999').expect(200)).body).toEqual({ balls: [] });
  });

  it('returns the same message the simulator produced', async () => {
    const next = await simulator.bowlNext();
    const res = await get('/api/matches/demo/balls?since=5').expect(200);
    expect(res.body.balls).toEqual([next]);
  });

  it('stays valid JSON and in order across batch boundaries', async () => {
    const history = app.get(BallHistoryService);
    const original = history.after.bind(history);
    const spy = vi.spyOn(history, 'after').mockImplementation((id, since) => original(id, since, 2));
    try {
      const res = await get('/api/matches/demo/balls?since=0').expect(200);
      expect(seqs(res.body)).toEqual([1, 2, 3, 4, 5]);
    } finally {
      spy.mockRestore();
    }
  });

  it.each(['abc', '-1', '1.5', '99999999999'])('rejects since=%s with 400', async (since) => {
    await get(`/api/matches/demo/balls?since=${since}`).expect(400);
  });

  it('returns 404 for an unknown match', async () => {
    await get('/api/matches/nope/balls?since=0').expect(404);
  });
});
