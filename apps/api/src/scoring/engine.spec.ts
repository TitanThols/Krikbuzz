import { applyBall } from './engine.js';
import { formatOvers, runRate } from './overs.js';
import { current, dot, newMatch, play, runs } from './scoring.test-helpers.js';
import type { MatchState } from './types.js';

// First over of innings 1 is bowled by a11, the second by a10.
const B1 = 'a11';
const B2 = 'a10';

describe('scoring engine: core rules', () => {
  describe('createMatch', () => {
    it('starts innings 1 at 0/0 with the first two in the order at the crease', () => {
      const inn = current(newMatch());
      expect(inn).toMatchObject({
        number: 1,
        battingTeam: 'home',
        bowlingTeam: 'away',
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        striker: 'h1',
        nonStriker: 'h2',
        nextBatterIndex: 2,
        target: null,
        complete: false,
      });
    });
  });

  describe('runs off the bat', () => {
    it('credits the team, the striker and the bowler', () => {
      const inn = current(play(newMatch(), runs(B1, 4)));
      expect(inn.runs).toBe(4);
      expect(inn.batters.h1).toMatchObject({ runs: 4, balls: 1, fours: 1, sixes: 0 });
      expect(inn.bowlers[B1]).toMatchObject({ legalBalls: 1, runsConceded: 4 });
    });

    it('counts a six', () => {
      expect(current(play(newMatch(), runs(B1, 6))).batters.h1.sixes).toBe(1);
    });
  });

  describe('overs count legal balls only', () => {
    it('formats legal balls as overs.balls: 18.3 means 18 overs and 3 balls', () => {
      expect(formatOvers(0)).toBe('0.0');
      expect(formatOvers(5)).toBe('0.5');
      expect(formatOvers(6)).toBe('1.0');
      expect(formatOvers(111)).toBe('18.3');
      expect(formatOvers(120)).toBe('20.0');
    });

    it('does not count wides or no-balls towards the over', () => {
      const s = play(newMatch(), dot(B1), { bowler: B1, batterRuns: 0, extra: 'wide' }, {
        bowler: B1,
        batterRuns: 0,
        extra: 'noball',
      });
      expect(current(s).legalBalls).toBe(1);
      expect(formatOvers(current(s).legalBalls)).toBe('0.1');
    });
  });

  describe('run rate = runs / (legal balls / 6)', () => {
    it('computes runs per over', () => {
      expect(runRate(150, 111)).toBeCloseTo(8.108, 3);
      expect(runRate(36, 36)).toBe(6);
    });

    it('is 0 before any legal ball (no division by zero)', () => {
      expect(runRate(5, 0)).toBe(0);
    });
  });

  describe('wides', () => {
    it('add a 1-run penalty, are not legal, and are not a ball faced', () => {
      const s = play(newMatch(), { bowler: B1, batterRuns: 0, extra: 'wide' });
      const inn = current(s);
      expect(inn.runs).toBe(1);
      expect(inn.legalBalls).toBe(0);
      expect(inn.extras.wides).toBe(1);
      expect(inn.batters.h1.balls).toBe(0);
      expect(inn.bowlers[B1]).toMatchObject({ legalBalls: 0, runsConceded: 1, wides: 1 });
      expect(s.lastBall).toMatchObject({ legal: false, totalRuns: 1, extraRuns: 1 });
    });

    it('a wide that runs to the boundary is 5 wides and keeps strike', () => {
      const inn = current(play(newMatch(), { bowler: B1, batterRuns: 0, extra: 'wide', extraRuns: 4 }));
      expect(inn.runs).toBe(5);
      expect(inn.extras.wides).toBe(5);
      expect(inn.striker).toBe('h1');
    });

    it('one run taken off a wide rotates strike', () => {
      const inn = current(play(newMatch(), { bowler: B1, batterRuns: 0, extra: 'wide', extraRuns: 1 }));
      expect(inn.runs).toBe(2);
      expect(inn.striker).toBe('h2');
    });
  });

  describe('no-balls', () => {
    it('add a 1-run penalty plus runs off the bat, are not legal, but are a ball faced', () => {
      const inn = current(play(newMatch(), { bowler: B1, batterRuns: 4, extra: 'noball' }));
      expect(inn.runs).toBe(5);
      expect(inn.legalBalls).toBe(0);
      expect(inn.extras.noBalls).toBe(1);
      expect(inn.batters.h1).toMatchObject({ runs: 4, balls: 1, fours: 1 });
      expect(inn.bowlers[B1]).toMatchObject({ legalBalls: 0, runsConceded: 5, noBalls: 1 });
    });
  });

  describe('byes and leg-byes', () => {
    it('byes count for the team, not the batter or the bowler, and are legal', () => {
      const inn = current(play(newMatch(), { bowler: B1, batterRuns: 0, extra: 'bye', extraRuns: 2 }));
      expect(inn.runs).toBe(2);
      expect(inn.extras.byes).toBe(2);
      expect(inn.legalBalls).toBe(1);
      expect(inn.batters.h1).toMatchObject({ runs: 0, balls: 1 });
      expect(inn.bowlers[B1]).toMatchObject({ legalBalls: 1, runsConceded: 0 });
    });

    it('leg-byes behave the same and an odd number rotates strike', () => {
      const inn = current(play(newMatch(), { bowler: B1, batterRuns: 0, extra: 'legbye', extraRuns: 1 }));
      expect(inn.extras.legByes).toBe(1);
      expect(inn.bowlers[B1].runsConceded).toBe(0);
      expect(inn.striker).toBe('h2');
    });
  });

  describe('strike rotation', () => {
    it('odd runs swap the batters', () => {
      const inn = current(play(newMatch(), runs(B1, 1)));
      expect([inn.striker, inn.nonStriker]).toEqual(['h2', 'h1']);
    });

    it('even runs do not', () => {
      const inn = current(play(newMatch(), runs(B1, 2)));
      expect([inn.striker, inn.nonStriker]).toEqual(['h1', 'h2']);
    });

    it('the batters swap at the end of an over', () => {
      const s = play(newMatch(), ...Array.from({ length: 6 }, () => dot(B1)));
      expect([current(s).striker, current(s).nonStriker]).toEqual(['h2', 'h1']);
      expect(s.lastBall?.overComplete).toBe(true);
    });

    it('a single off the last ball of the over keeps the striker on strike', () => {
      const balls = [...Array.from({ length: 5 }, () => dot(B1)), runs(B1, 1)];
      expect(current(play(newMatch(), ...balls)).striker).toBe('h1');
    });
  });

  describe('lastBall numbering (zero-based overs, as in ball messages)', () => {
    it('labels deliveries with the over they belong to', () => {
      let s: MatchState = newMatch();
      s = applyBall(s, dot(B1));
      expect(s.lastBall).toMatchObject({ innings: 1, over: 0, ballInOver: 1, legal: true });

      s = play(s, dot(B1), dot(B1), dot(B1), dot(B1), dot(B1));
      expect(s.lastBall).toMatchObject({ over: 0, ballInOver: 6, overComplete: true });

      s = applyBall(s, { bowler: B2, batterRuns: 0, extra: 'wide' });
      expect(s.lastBall).toMatchObject({ over: 1, ballInOver: 0, legal: false, overComplete: false });

      s = applyBall(s, dot(B2));
      expect(s.lastBall).toMatchObject({ over: 1, ballInOver: 1, legal: true });
    });
  });

  describe('wickets', () => {
    it('credits the bowler and brings the next batter in on strike', () => {
      const s = play(newMatch(), { bowler: B1, batterRuns: 0, wicket: { kind: 'bowled', playerOut: 'h1' } });
      const inn = current(s);
      expect(inn.wickets).toBe(1);
      expect(inn.bowlers[B1].wickets).toBe(1);
      expect(inn.batters.h1.dismissal).toBe('bowled');
      expect(inn.striker).toBe('h3');
      expect(inn.nonStriker).toBe('h2');
      expect(inn.batters.h3).toMatchObject({ runs: 0, balls: 0, dismissal: null });
    });

    it('a run-out is not credited to the bowler', () => {
      const s = play(newMatch(), { bowler: B1, batterRuns: 0, wicket: { kind: 'runout', playerOut: 'h2' } });
      const inn = current(s);
      expect(inn.wickets).toBe(1);
      expect(inn.bowlers[B1].wickets).toBe(0);
      expect(inn.batters.h2.dismissal).toBe('runout');
    });
  });

  describe('purity', () => {
    it('never mutates the input state', () => {
      const before = newMatch();
      const snapshot = structuredClone(before);
      deepFreeze(before);

      const after = applyBall(before, runs(B1, 4));

      expect(before).toEqual(snapshot);
      expect(after).not.toBe(before);
    });

    it('is deterministic: same state and ball give the same result', () => {
      const s = newMatch();
      expect(applyBall(s, runs(B1, 3))).toEqual(applyBall(s, runs(B1, 3)));
    });
  });
});

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}
