import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { RealtimeHub } from '../src/realtime/realtime-hub.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

describe('WS replay with since (contract)', () => {
  let app: INestApplication<App>;
  let simulator: SimulatorService;
  let hub: RealtimeHub;
  let baseUrl: string;
  const clients: TestFeedClient[] = [];
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  /** Opens a client and waits until it is registered and fully caught up. */
  const connect = async (query: string, expectedSeqs: number[]) => {
    const client = await TestFeedClient.open(`${baseUrl}/ws?matchId=demo${query}`);
    clients.push(client);
    await client.waitFor((c) => c.seqs.length >= expectedSeqs.length);
    await client.waitFor(() => hub.clientCount('demo') >= 1);
    expect(client.seqs).toEqual(expectedSeqs);
    return client;
  };
  const bowl = async (n: number) => {
    for (let i = 0; i < n; i++) await simulator.bowlNext();
  };

  beforeAll(async () => {
    app = await createTestApp();
    simulator = app.get(SimulatorService);
    hub = app.get(RealtimeHub);
    baseUrl = await listen(app);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
    await bowl(5);
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  afterAll(async () => {
    await app.close();
  });

  it('since=2 replays 3, 4, 5 and then continues live', async () => {
    const client = await connect('&since=2', [3, 4, 5]);
    await bowl(1);
    await client.waitFor((c) => c.seqs.length === 4);
    expect(client.seqs).toEqual([3, 4, 5, 6]);
  });

  it('since=0 replays the whole history', async () => {
    await connect('&since=0', range(1, 5));
  });

  it('without since sends only new balls (D-007)', async () => {
    const client = await connect('', []);
    await bowl(2);
    await client.waitFor((c) => c.seqs.length === 2);
    expect(client.seqs).toEqual([6, 7]);
  });

  it('since beyond the latest ball means live only, and the next ball still arrives', async () => {
    const client = await connect('&since=999', []);
    await bowl(1);
    await client.waitFor((c) => c.seqs.length === 1);
    expect(client.seqs).toEqual([6]);
  });

  it('a fan who drops and reconnects with their last seq misses nothing and gets no duplicates', async () => {
    const first = await connect('&since=0', range(1, 5));
    await bowl(1);
    await first.waitFor((c) => c.seqs.length === 6);
    const lastSeen = first.seqs.at(-1)!;
    first.close();
    await first.waitForClose();

    await bowl(3); // balls 7-9 happen while the fan is away
    const second = await connect(`&since=${lastSeen}`, [7, 8, 9]);
    await bowl(1);
    await second.waitFor((c) => c.seqs.length === 4);

    expect([...first.seqs, ...second.seqs]).toEqual(range(1, 10));
  });
});
