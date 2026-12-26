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
 *
 * Scaling runs (measured numbers are in docs/PERFORMANCE.md):
 *   --batch 500     open connections 500 at a time, like fans arriving, not one burst
 *   --pid <pid>     local runs only: sample that server process's memory (RSS) and CPU with `ps`
 */
import { execFileSync } from 'node:child_process';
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
    batch: { type: 'string', default: '0' },
    pid: { type: 'string' },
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
    // A handshake that never completes counts as a failed connection instead of hanging the run.
    const timeout = setTimeout(() => {
      stats.error ??= 'connect timeout';
      resolve({ stats, socket });
    }, 10_000);
    socket.addEventListener('open', () => {
      clearTimeout(timeout);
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
      clearTimeout(timeout);
      stats.error ??= 'socket error';
      resolve({ stats, socket });
    });
    socket.addEventListener('close', () => {
      if (!stopping) stats.closedEarly = true;
    });
  });
}

let stopping = false;

/** Server memory (MB) and total CPU time used so far (s), from `ps`, for --pid runs on the same machine. */
function sampleServer(): { rssMb: number; cpuSec: number } | null {
  if (!values.pid) return null;
  const [rss, time] = execFileSync('ps', ['-o', 'rss=,time=', '-p', values.pid], { encoding: 'utf8' }).trim().split(/\s+/);
  // time is [[hh:]mm:]ss.cc
  const cpuSec = time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
  return { rssMb: Math.round(Number(rss) / 1024), cpuSec };
}

/** Opens every connection, `batch` at a time (0 = all at once). */
async function connectAll(since: number, arrivals: Map<number, number[]>) {
  const batch = Number(values.batch) || clientCount;
  const all: Awaited<ReturnType<typeof connect>>[] = [];
  for (let start = 0; start < clientCount; start += batch) {
    const size = Math.min(batch, clientCount - start);
    all.push(...(await Promise.all(Array.from({ length: size }, (_, i) => connect(start + i + 1, since, arrivals)))));
  }
  return all;
}

async function main(): Promise<void> {
  const since = await startSeq();
  console.log(`Connecting ${clientCount} clients to ${wsBase}/ws (match ${values.match}, since=${since})…`);
  const arrivals = new Map<number, number[]>();
  const idle = sampleServer();
  const connectStart = Date.now();
  const connections = await connectAll(since, arrivals);
  const connectMs = Date.now() - connectStart;
  const failed = connections.filter((c) => c.stats.error !== null).length;
  const connected = sampleServer();
  console.log(`${clientCount - failed} connected in ${connectMs} ms, ${failed} failed. Listening for ${durationMs / 1000}s…`);

  // Sample the server's memory every 2 s while balls flow, keeping the peak.
  let peakRssMb = connected?.rssMb ?? 0;
  const sampler = values.pid
    ? setInterval(() => (peakRssMb = Math.max(peakRssMb, sampleServer()?.rssMb ?? 0)), 2000)
    : null;
  await new Promise((resolve) => setTimeout(resolve, durationMs));
  if (sampler) clearInterval(sampler);
  const listened = sampleServer();
  // The window closes now; give balls already in flight a moment to land everywhere.
  // A loop, not Math.max(...seqs): spreading 10,000 clients × their seqs overflows the call stack.
  let lastExpected = since;
  for (const c of connections) for (const seq of c.stats.seqs) if (seq > lastExpected) lastExpected = seq;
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
    .map(([, times]) => times.reduce((a, b) => Math.max(a, b)) - times.reduce((a, b) => Math.min(a, b)))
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
  console.log(`  connect (ms)     ${connectMs} for all clients`);
  if (idle && connected && listened) {
    const perClientKb = Math.round(((connected.rssMb - idle.rssMb) * 1024) / Math.max(1, clientCount - failed));
    const cpuPct = Math.round(((listened.cpuSec - connected.cpuSec) / (durationMs / 1000)) * 1000) / 10;
    console.log(`  server RSS (MB)  idle ${idle.rssMb}  connected ${connected.rssMb}  peak ${peakRssMb}  (~${perClientKb} KB/client)`);
    console.log(`  server CPU       ${cpuPct}% of one core while listening (connecting excluded)`);
  }

  const ok = failed === 0 && expected.length > 0 && missing === 0 && dupes === 0 && order === 0 && max <= maxLatencyMs;
  console.log(ok ? '\nPASS' : `\nFAIL (needs: all connected, ≥1 ball, nothing missing/duplicated/out of order, max ≤ ${maxLatencyMs} ms)`);
  process.exitCode = ok ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err);
  // Exit outright: open sockets would otherwise keep the process alive.
  process.exit(1);
});
