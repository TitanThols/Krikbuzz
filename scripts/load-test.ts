/**
 * WebSocket load test: N plain WebSocket clients watch the demo match and we
 * check that every ball reaches every client, once, in order, quickly.
 *
 *   node scripts/load-test.ts --url https://your-app.onrender.com --clients 50 --duration 60
 *   npm run load-test -- --url http://localhost:3000
 *
 * Uses Node's built-in WebSocket (no dependencies). Node 26 runs this .ts file
 * directly (type stripping), so it only uses erasable TypeScript syntax.
 *
 * Measures, per client and overall:
 *   missing   seqs some client never got (expected = every seq after the start, up to
 *             the highest seq any client had received when the test window closed)
 *   dupes     seqs a client received more than once
 *   order     balls that arrived with a lower seq than the previous one
 *   latency   receive time − the ball's server `ts` (p50 / p95 / max). Depends on the two
 *             clocks agreeing: run on an NTP-synced machine. `spread` (last − first
 *             arrival of the same ball across clients) needs no clock agreement.
 * Exits with 1 if anything is missing, duplicated, out of order, or slower than 1 s.
 */
import { parseArgs } from 'node:util';

interface BallMsg {
  type: string;
  seq: number;
  ts: number;
}

interface ClientStats {
  id: number;
  seqs: number[];
  /** [seq, ms] for balls broadcast after this client connected. */
  latencies: [number, number][];
  connectedAt: number;
  error: string | null;
  closedEarly: boolean;
}

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3000' },
    clients: { type: 'string', default: '50' },
    duration: { type: 'string', default: '60' },
    match: { type: 'string', default: 'demo' },
    'max-latency': { type: 'string', default: '1000' },
  },
});
const httpBase = values.url.replace(/\/$/, '');
const wsBase = httpBase.replace(/^http/, 'ws');
const clientCount = Number(values.clients);
const durationMs = Number(values.duration) * 1000;
const maxLatencyMs = Number(values['max-latency']);

const percentile = (sorted: number[], p: number) =>
  sorted.length === 0 ? NaN : sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function startSeq(): Promise<number> {
  const res = await fetch(`${httpBase}/api/matches`);
  if (!res.ok) throw new Error(`GET /api/matches → ${res.status}`);
  const matches = (await res.json()) as { id: string; lastSeq: number }[];
  const match = matches.find((m) => m.id === values.match);
  if (!match) throw new Error(`Match ${values.match} not found`);
  return match.lastSeq;
}

function connect(id: number, since: number, arrivals: Map<number, number[]>): Promise<{ stats: ClientStats; socket: WebSocket }> {
  return new Promise((resolve) => {
    const stats: ClientStats = { id, seqs: [], latencies: [], connectedAt: 0, error: null, closedEarly: false };
    const socket = new WebSocket(`${wsBase}/ws?matchId=${values.match}&since=${since}`);
    socket.addEventListener('open', () => {
      stats.connectedAt = Date.now();
      resolve({ stats, socket });
    });
    socket.addEventListener('message', (event) => {
      const now = Date.now();
      const msg = JSON.parse(String(event.data)) as BallMsg;
      if (msg.type !== 'ball') return;
      stats.seqs.push(msg.seq);
      // Balls created before we connected are replays: their age isn't broadcast latency.
      if (msg.ts >= stats.connectedAt) stats.latencies.push([msg.seq, now - msg.ts]);
      const times = arrivals.get(msg.seq) ?? [];
      times.push(now);
      arrivals.set(msg.seq, times);
    });
    socket.addEventListener('error', () => {
      stats.error ??= 'socket error';
      resolve({ stats, socket });
    });
    socket.addEventListener('close', () => {
      if (!stopping) stats.closedEarly = true;
    });
  });
}

let stopping = false;

async function main(): Promise<void> {
  const since = await startSeq();
  console.log(`Connecting ${clientCount} clients to ${wsBase}/ws (match ${values.match}, since=${since})…`);
  const arrivals = new Map<number, number[]>();
  const connections = await Promise.all(
    Array.from({ length: clientCount }, (_, i) => connect(i + 1, since, arrivals)),
  );
  const failed = connections.filter((c) => c.stats.error !== null).length;
  console.log(`${clientCount - failed} connected, ${failed} failed. Listening for ${durationMs / 1000}s…`);

  await new Promise((resolve) => setTimeout(resolve, durationMs));
  // The window closes now; give balls already in flight a moment to land everywhere.
  const lastExpected = Math.max(since, ...connections.flatMap((c) => c.stats.seqs));
  await new Promise((resolve) => setTimeout(resolve, 1500));
  stopping = true;
  for (const { socket } of connections) socket.close();

  const expected = Array.from({ length: lastExpected - since }, (_, i) => since + 1 + i);
  let missing = 0;
  let dupes = 0;
  let order = 0;
  const allLatencies: number[] = [];
  for (const { stats } of connections) {
    const seen = new Set<number>();
    stats.seqs.forEach((seq, i) => {
      if (seen.has(seq)) dupes += 1;
      seen.add(seq);
      if (i > 0 && seq < stats.seqs[i - 1]) order += 1;
    });
    const clientMissing = expected.filter((seq) => !seen.has(seq)).length;
    missing += clientMissing;
    for (const [seq, ms] of stats.latencies) if (seq <= lastExpected) allLatencies.push(ms);
    if (clientMissing > 0 || stats.closedEarly) {
      console.log(`  client ${stats.id}: missing ${clientMissing}${stats.closedEarly ? ', closed early' : ''}`);
    }
  }
  allLatencies.sort((a, b) => a - b);
  const spreads = [...arrivals.entries()]
    .filter(([seq]) => seq <= lastExpected)
    .map(([, times]) => Math.max(...times) - Math.min(...times))
    .sort((a, b) => a - b);

  const p50 = percentile(allLatencies, 50);
  const p95 = percentile(allLatencies, 95);
  const max = allLatencies.at(-1) ?? NaN;
  console.log('\nResults');
  console.log(`  clients          ${clientCount} (${failed} failed to connect)`);
  console.log(`  balls expected   ${expected.length} per client (seq ${since + 1}–${lastExpected})`);
  console.log(`  deliveries       ${allLatencies.length} live`);
  console.log(`  missing          ${missing}`);
  console.log(`  duplicates       ${dupes}`);
  console.log(`  ordering errors  ${order}`);
  console.log(`  latency (ms)     p50 ${p50}  p95 ${p95}  max ${max}`);
  console.log(`  spread (ms)      p50 ${percentile(spreads, 50)}  max ${spreads.at(-1) ?? NaN}`);

  const ok = failed === 0 && expected.length > 0 && missing === 0 && dupes === 0 && order === 0 && max <= maxLatencyMs;
  console.log(ok ? '\nPASS' : `\nFAIL (needs: all connected, ≥1 ball, nothing missing/duplicated/out of order, max ≤ ${maxLatencyMs} ms)`);
  process.exitCode = ok ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
