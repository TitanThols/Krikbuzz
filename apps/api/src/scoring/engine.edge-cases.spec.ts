import { applyBall } from './engine.js';
import { InvalidBallError } from './errors.js';
import { current, dot, maidens, newMatch, nextBowler, play, runs } from './scoring.test-helpers.js';
import type { BallInput, MatchState, PlayerId } from './types.js';

const bowled = (bowler: PlayerId, playerOut: PlayerId): BallInput => ({
  bowler,
  batterRuns: 0,
  wicket: { kind: 'bowled', playerOut },
});

/** Dismiss the current striker `n` times with legal deliveries, rotating bowlers each over. */
function loseWickets(state: MatchState, n: number): MatchState {
  let s = state;
  for (let i = 0; i < n; i++) s = applyBall(s, bowled(nextBowler(s), current(s).striker as PlayerId));
  return s;
}

/** A 1-over match where the home side makes `total` in the first innings, all off h1's bat. */
function chaseOf(total: number): MatchState {
  let s = newMatch(1);
  const shots = [...Array.from({ length: Math.floor(total / 6) }, () => 6), total % 6];
  for (let i = 0; i < 6; i++) s = applyBall(s, i < shots.length && i < 5 ? runs('a11', shots[i]) : dot('a11'));
  return s;
}

describe('scoring engine: edge cases', () => {
  describe('wicket and strike interplay', () => {
    it('wicket on the last ball of an over: new batter comes in, then the ends change', () => {
      const s = play(newMatch(), dot('a11'), dot('a11'), dot('a11'), dot('a11'), dot('a11'), bowled('a11', 'h1'));
      // h3 replaces h1 at the striker's end, then the over ends and h2 faces the next over.
      expect(current(s).striker).toBe('h2');
      expect(current(s).nonStriker).toBe('h3');
      expect(s.lastBall).toMatchObject({ over: 0, ballInOver: 6, overComplete: true });
    });

    it('non-striker run out without a run: the new batter replaces the non-striker', () => {
      const s = play(newMatch(), { bowler: 'a11', batterRuns: 0, wicket: { kind: 'runout', playerOut: 'h2' } });
      expect([current(s).striker, current(s).nonStriker]).toEqual(['h1', 'h3']);
    });

    it('run out completing the second run: the run counts and the new batter takes that end', () => {
      // h1 hits, they complete 1 run (ends swap), h1 is run out going for the second.
      const s = play(newMatch(), { bowler: 'a11', batterRuns: 1, wicket: { kind: 'runout', playerOut: 'h1' } });
      const inn = current(s);
      expect(inn.runs).toBe(1);
      expect(inn.batters.h1).toMatchObject({ runs: 1, balls: 1, dismissal: 'runout' });
      expect(inn.bowlers.a11).toMatchObject({ runsConceded: 1, wickets: 0 });
      expect([inn.striker, inn.nonStriker]).toEqual(['h2', 'h3']);
    });

    it('run out off a no-ball: penalty counts, ball is not legal, bowler not credited', () => {
      const s = play(newMatch(), {
        bowler: 'a11',
        batterRuns: 0,
        extra: 'noball',
        wicket: { kind: 'runout', playerOut: 'h2' },
      });
      expect(current(s)).toMatchObject({ runs: 1, wickets: 1, legalBalls: 0 });
      expect(current(s).bowlers.a11.wickets).toBe(0);
    });

    it('stumped off a wide: 1 wide, bowler credited, ball not legal', () => {
      const s = play(newMatch(), {
        bowler: 'a11',
        batterRuns: 0,
        extra: 'wide',
        wicket: { kind: 'stumped', playerOut: 'h1' },
      });
      expect(current(s)).toMatchObject({ runs: 1, wickets: 1, legalBalls: 0 });
      expect(current(s).bowlers.a11).toMatchObject({ wickets: 1, wides: 1 });
      expect(current(s).striker).toBe('h3');
    });

    it('an over with extras still needs six legal balls', () => {
      const wide: BallInput = { bowler: 'a11', batterRuns: 0, extra: 'wide' };
      let s = play(newMatch(), wide, dot('a11'), wide, dot('a11'), dot('a11'), dot('a11'), dot('a11'));
      expect(s.lastBall?.overComplete).toBe(false);
      s = applyBall(s, dot('a11'));
      expect(s.lastBall).toMatchObject({ ballInOver: 6, overComplete: true });
      expect(current(s).bowlers.a11).toMatchObject({ legalBalls: 6, runsConceded: 2, wides: 2 });
    });
  });

  describe('end of innings', () => {
    it('all out after 10 wickets: innings ends, nobody left at one end', () => {
      const s = loseWickets(newMatch(), 10);
      const inn = current(s);
      expect(inn).toMatchObject({ wickets: 10, complete: true, endReason: 'all_out' });
      // Exactly one of the eleven is left not out.
      const notOut = Object.values(inn.batters).filter((b) => b.dismissal === null);
      expect(Object.keys(inn.batters)).toHaveLength(11);
      expect(notOut).toHaveLength(1);
      expect([inn.striker, inn.nonStriker]).toContain(null);
      expect(s.status).toBe('innings_break');
      expect(s.lastBall?.inningsComplete).toBe(true);
    });

    it('overs complete: the innings ends after maxOvers × 6 legal balls', () => {
      const s = maidens(newMatch(2), 2);
      expect(current(s)).toMatchObject({ legalBalls: 12, complete: true, endReason: 'overs_complete' });
      expect(s.status).toBe('innings_break');
    });

    it('the batters do not change ends after the final over (nothing left to bowl)', () => {
      const s = maidens(newMatch(1), 1);
      expect(current(s).complete).toBe(true);
      expect([current(s).striker, current(s).nonStriker]).toEqual(['h1', 'h2']);
    });

    it('the next delivery after the break starts innings 2 with target = first-innings runs + 1', () => {
      // Over 0: a 4 then five dots (finishing a11's over), then one maiden from a10.
      let s = play(newMatch(2), runs('a11', 4), dot('a11'), dot('a11'), dot('a11'), dot('a11'), dot('a11'));
      s = maidens(s, 1);
      expect(current(s).runs).toBe(4);
      s = applyBall(s, dot(nextBowler(s)));
      const inn2 = current(s);
      expect(s.innings).toHaveLength(2);
      expect(inn2).toMatchObject({
        number: 2,
        battingTeam: 'away',
        bowlingTeam: 'home',
        target: 5,
        striker: 'a1',
        nonStriker: 'a2',
        legalBalls: 1,
      });
      expect(s.lastBall).toMatchObject({ innings: 2, over: 0, ballInOver: 1 });
      expect(s.status).toBe('in_progress');
    });
  });

  describe('target reached mid-over', () => {
    it('ends the match immediately: remaining balls of the over are not bowled', () => {
      let s = chaseOf(4); // target 5
      s = applyBall(s, runs('h11', 4));
      s = applyBall(s, runs('h11', 1));

      expect(current(s)).toMatchObject({ runs: 5, legalBalls: 2, complete: true, endReason: 'target_reached' });
      expect(s.lastBall).toMatchObject({ over: 0, ballInOver: 2, overComplete: false, matchComplete: true });
      expect(s.status).toBe('complete');
      expect(s.result).toEqual({ kind: 'won', winner: 'away', by: 'wickets', margin: 10 });
      expect(() => applyBall(s, dot('h11'))).toThrow(/match is complete/);
    });

    it('a winning wide counts: extras can reach the target without a legal ball', () => {
      let s = chaseOf(0); // target 1
      s = applyBall(s, { bowler: 'h11', batterRuns: 0, extra: 'wide' });
      expect(current(s)).toMatchObject({ runs: 1, legalBalls: 0, endReason: 'target_reached' });
      expect(s.result).toMatchObject({ winner: 'away', by: 'wickets' });
    });

    it('wins by the right number of wickets', () => {
      let s = chaseOf(6); // target 7
      s = applyBall(s, bowled('h11', 'a1'));
      s = applyBall(s, runs('h11', 6));
      s = applyBall(s, runs('h11', 1));
      expect(s.result).toEqual({ kind: 'won', winner: 'away', by: 'wickets', margin: 9 });
    });
  });

  describe('match results', () => {
    it('defending side wins by runs when the chase falls short', () => {
      const s = maidens(chaseOf(10), 1); // chase makes 0 of 11
      expect(s.status).toBe('complete');
      expect(s.result).toEqual({ kind: 'won', winner: 'home', by: 'runs', margin: 10 });
    });

    it('scores level at the end is a tie', () => {
      let s = chaseOf(6); // target 7
      s = play(s, runs('h11', 6), dot('h11'), dot('h11'), dot('h11'), dot('h11'), dot('h11'));
      expect(current(s).runs).toBe(6);
      expect(s.result).toEqual({ kind: 'tie' });
    });

    it('a chasing side bowled out short of the target loses by runs', () => {
      let s = newMatch(20);
      // Home: a 6 off the first ball, then the rest of the 20 overs are dots.
      s = play(s, runs('a11', 6), dot('a11'), dot('a11'), dot('a11'), dot('a11'), dot('a11'));
      s = maidens(s, 19);
      s = applyBall(s, dot(nextBowler(s))); // first ball of the chase
      s = loseWickets(s, 10); // away: 0 all out
      expect(s.result).toEqual({ kind: 'won', winner: 'home', by: 'runs', margin: 6 });
      expect(current(s).endReason).toBe('all_out');
    });
  });

  describe('invalid deliveries are rejected (and change nothing)', () => {
    const fresh = () => newMatch();

    it.each<[string, BallInput]>([
      ['bowler from the batting side', { bowler: 'h11', batterRuns: 0 }],
      ['runs off the bat > 6', { bowler: 'a11', batterRuns: 7 }],
      ['negative runs', { bowler: 'a11', batterRuns: -1 }],
      ['fractional runs', { bowler: 'a11', batterRuns: 1.5 }],
      ['extraRuns without an extra', { bowler: 'a11', batterRuns: 0, extraRuns: 1 }],
      ['runs off the bat on a wide', { bowler: 'a11', batterRuns: 1, extra: 'wide' }],
      ['runs off the bat on a bye', { bowler: 'a11', batterRuns: 1, extra: 'bye', extraRuns: 1 }],
      ['a bye with no runs', { bowler: 'a11', batterRuns: 0, extra: 'bye' }],
      ['no-ball with both bat runs and byes', { bowler: 'a11', batterRuns: 1, extra: 'noball', extraRuns: 1 }],
      ['caught off a no-ball', { bowler: 'a11', batterRuns: 0, extra: 'noball', wicket: { kind: 'caught', playerOut: 'h1' } }],
      ['bowled off a wide', { bowler: 'a11', batterRuns: 0, extra: 'wide', wicket: { kind: 'bowled', playerOut: 'h1' } }],
      ['lbw off a leg-bye', { bowler: 'a11', batterRuns: 0, extra: 'legbye', extraRuns: 1, wicket: { kind: 'lbw', playerOut: 'h1' } }],
      ['dismissing a player not at the crease', { bowler: 'a11', batterRuns: 0, wicket: { kind: 'runout', playerOut: 'h5' } }],
      ['non-striker bowled', { bowler: 'a11', batterRuns: 0, wicket: { kind: 'bowled', playerOut: 'h2' } }],
      ['caught with runs scored', { bowler: 'a11', batterRuns: 2, wicket: { kind: 'caught', playerOut: 'h1' } }],
    ])('%s', (_label, ball) => {
      const s = fresh();
      const snapshot = structuredClone(s);
      expect(() => applyBall(s, ball)).toThrow(InvalidBallError);
      expect(s).toEqual(snapshot);
    });

    it('changing bowler mid-over', () => {
      const s = play(fresh(), dot('a11'));
      expect(() => applyBall(s, dot('a10'))).toThrow(/mid-over/);
    });

    it('a mid-over wide does not let the bowler change either', () => {
      const s = play(fresh(), { bowler: 'a11', batterRuns: 0, extra: 'wide' });
      expect(() => applyBall(s, dot('a10'))).toThrow(/mid-over/);
    });

    it('the same bowler bowling consecutive overs', () => {
      const s = maidens(fresh(), 1); // a11 bowled over 0
      expect(() => applyBall(s, dot('a11'))).toThrow(/consecutive/);
    });

    it('a bowler exceeding their quota (4 overs in T20)', () => {
      let s = fresh();
      for (let over = 0; over < 8; over++) {
        const bowler = over % 2 === 0 ? 'a11' : 'a10';
        for (let b = 0; b < 6; b++) s = applyBall(s, dot(bowler));
      }
      expect(current(s).bowlers.a11.legalBalls).toBe(24);
      expect(() => applyBall(s, dot('a11'))).toThrow(/maximum 4 overs/);
    });
  });
});
