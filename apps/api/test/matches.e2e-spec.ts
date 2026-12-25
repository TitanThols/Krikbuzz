import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

describe('GET /api/matches (contract)', () => {
  let app: INestApplication<App>;
  let simulator: SimulatorService;

  beforeAll(async () => {
    app = await createTestApp();
    simulator = app.get(SimulatorService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is public and lists the live demo match', async () => {
    const res = await request(app.getHttpServer()).get('/api/matches').expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    const demo = res.body.find((m: { id: string }) => m.id === 'demo');
    expect(demo).toMatchObject({ id: 'demo', status: 'live', run: 1, lastSeq: 0 });
    expect(demo.teams.map((t: { name: string }) => t.name).sort()).toEqual([
      'Deccan Sandpipers',
      'Mangrove Monsoons',
    ]);
  });

  it('reflects the latest ball', async () => {
    await simulator.bowlNext();
    const last = await simulator.bowlNext();
    const res = await request(app.getHttpServer()).get('/api/matches').expect(200);
    const demo = res.body.find((m: { id: string }) => m.id === 'demo');
    expect(demo.lastSeq).toBe(2);
    expect(demo.innings[0]).toMatchObject({ number: 1, runs: last.score.runs, overs: last.score.overs });
  });

  describe('GET /api/matches/:id', () => {
    it('returns the scorecard snapshot', async () => {
      await simulator.bowlNext();
      const res = await request(app.getHttpServer()).get('/api/matches/demo').expect(200);
      expect(res.body).toMatchObject({ id: 'demo', lastSeq: 1 });
      expect(res.body.state.innings[0].legalBalls).toBe(1);
    });

    it('returns 404 for an unknown match', async () => {
      await request(app.getHttpServer()).get('/api/matches/nope').expect(404);
    });
  });
});
