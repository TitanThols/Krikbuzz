import { SlidingWindowRateLimiter } from './rate-limiter.js';

describe('SlidingWindowRateLimiter (5 per 10 s)', () => {
  let now: number;
  let limiter: SlidingWindowRateLimiter;

  beforeEach(() => {
    now = 1_000_000;
    limiter = new SlidingWindowRateLimiter(5, 10_000, () => now);
  });

  it('allows 5 and refuses the 6th, saying how long to wait', () => {
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.hit('u1').allowed).toBe(true);
      now += 1000;
    }
    expect(limiter.hit('u1')).toEqual({ allowed: false, retryAfterMs: 5000 });
  });

  it('slides: one slot frees up as the oldest hit leaves the window', () => {
    for (let i = 0; i < 5; i += 1) {
      limiter.hit('u1'); // at 0 s, 1 s, 2 s, 3 s, 4 s
      now += 1000;
    }
    now += 4_999; // 9.999 s after the first hit
    expect(limiter.hit('u1').allowed).toBe(false);
    now += 1; // the first hit leaves the window
    expect(limiter.hit('u1').allowed).toBe(true);
    expect(limiter.hit('u1').allowed).toBe(false);
  });

  it('refused attempts do not push the wait further out', () => {
    for (let i = 0; i < 5; i += 1) limiter.hit('u1');
    for (let i = 0; i < 20; i += 1) limiter.hit('u1');
    now += 10_000;
    expect(limiter.hit('u1').allowed).toBe(true);
  });

  it('counts each user separately', () => {
    for (let i = 0; i < 5; i += 1) limiter.hit('u1');
    expect(limiter.hit('u2').allowed).toBe(true);
  });

  it('sweep forgets idle users', () => {
    limiter.hit('u1');
    limiter.hit('u2');
    now += 10_000;
    limiter.hit('u2');
    limiter.sweep();
    expect(limiter.size).toBe(1);
  });
});
