import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { RealtimeHub } from '../src/realtime/realtime-hub.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

/**
 * The 50-client requirement as a repeatable test, and the same check at 1,000 clients (20 times the
 * requirement) so a fan-out regression shows up in CI. scripts/load-test.ts does it on a live link;
 * docs/PERFORMANCE.md has the measured numbers up to 10,000 clients.
 */
describe.each([
  { CLIENTS: 50, BALLS: 20 },
  { CLIENTS: 1000, BALLS: 5 },
])('WS with $CLIENTS clients (integration)', ({ CLIENTS, BALLS }) => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
  });

  afterAll(async () => {
    await app.close();
  });

  it('delivers every ball to every client once, in order, within 1 s', async () => {
    const baseUrl = await listen(app);
    const clients = await Promise.all(
      Array.from({ length: CLIENTS }, () => TestFeedClient.open(`${baseUrl}/ws?matchId=demo&since=0`)),
    );
    const hub = app.get(RealtimeHub);
    await clients[0].waitFor(() => hub.clientCount('demo') === CLIENTS);

    const received = new Map<TestFeedClient, number[]>(clients.map((c) => [c, []]));
    for (const client of clients) {
      // Time ball messages only: leaderboard pushes share the socket (D-039).
      client.socket.on('message', (data) => {
        if ((data as Buffer).toString('utf8').includes('"type":"ball"')) received.get(client)!.push(Date.now());
      });
    }
    const simulator = app.get(SimulatorService);
    const committedAt: number[] = [];
    for (let i = 0; i < BALLS; i++) {
      const ball = await simulator.bowlNext();
      committedAt.push(ball.ts);
    }

    const expected = Array.from({ length: BALLS }, (_, i) => i + 1);
    const latencies: number[] = [];
    for (const client of clients) {
      await client.waitFor((c) => c.seqs.length >= BALLS, 5000);
      expect(client.seqs).toEqual(expected);
      received.get(client)!.forEach((at, i) => latencies.push(at - committedAt[i]));
      client.close();
    }
    latencies.sort((a, b) => a - b);
    expect(latencies).toHaveLength(CLIENTS * BALLS);
    expect(latencies.at(-1)).toBeLessThan(1000);
  });
});
