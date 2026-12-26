/**
 * Burst test for the two write paths that do real work per fan: signup (argon2id hashing) and a
 * prediction burst at an over boundary (every prediction takes the match row lock).
 *
 *   node scripts/burst-test.ts --url http://localhost:3000 --fans 400
 *
 * LOCAL USE: it creates --fans accounts (perf-<time>-<n>@example.com) and one prediction each.
 * Don't point it at the graded deployment. Results are in docs/PERFORMANCE.md.
 */
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { url: { type: 'string', default: 'http://localhost:3000' }, fans: { type: 'string', default: '400' } },
});
const base = values.url.replace(/\/$/, '');
const fans = Number(values.fans);

const post = (path: string, body: unknown, token?: string) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

// 1. Signups, 50 in flight.
const tag = Date.now();
const tokens: string[] = [];
const signupMs: number[] = [];
let started = Date.now();
for (let i = 0; i < fans; i += 50) {
  const batch = await Promise.all(
    Array.from({ length: Math.min(50, fans - i) }, async (_, j) => {
      const t = Date.now();
      const res = await post('/api/auth/signup', { email: `perf-${tag}-${i + j}@example.com`, password: 'perf-check-1234', name: `Perf ${i + j}` });
      signupMs.push(Date.now() - t);
      return ((await res.json()) as { token: string }).token;
    }),
  );
  tokens.push(...batch);
}
const signupSec = (Date.now() - started) / 1000;
signupMs.sort((a, b) => a - b);
console.log(`signups      ${fans} in ${signupSec.toFixed(1)} s = ${Math.round(fans / signupSec)}/s  p50 ${pct(signupMs, 50)} ms  p95 ${pct(signupMs, 95)} ms`);

// 2. Wait for an over to end, then every fan predicts the same over at once (two overs ahead, so the
//    window stays open for the whole burst).
interface Ball { over: number; innings: number; overComplete: boolean; inningsComplete: boolean }
const latest = async () => ((await (await fetch(`${base}/api/matches/demo/balls?since=0`)).json()) as { balls: Ball[] }).balls.at(-1);
let ball = await latest();
while (!ball || !ball.overComplete || ball.inningsComplete || ball.over >= 18) {
  await new Promise((resolve) => setTimeout(resolve, 300));
  ball = await latest();
}
const pick = { innings: ball.innings, over: ball.over + 2, bucket: '6-10' };
const times: number[] = [];
const statuses: Record<number, number> = {};
started = Date.now();
await Promise.all(
  tokens.map(async (token) => {
    const t = Date.now();
    const res = await post('/api/matches/demo/predictions', pick, token);
    times.push(Date.now() - t);
    statuses[res.status] = (statuses[res.status] ?? 0) + 1;
  }),
);
const sec = (Date.now() - started) / 1000;
times.sort((a, b) => a - b);
console.log(
  `predictions  ${fans} at once in ${sec.toFixed(2)} s = ${Math.round(fans / sec)}/s  p50 ${pct(times, 50)} ms  p95 ${pct(times, 95)} ms  max ${times.at(-1)} ms  statuses ${JSON.stringify(statuses)}`,
);
