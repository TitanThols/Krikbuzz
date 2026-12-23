import { applyBall, createMatch } from './engine.js';
import type { BallInput, MatchState, PlayerId } from './types.js';

/** Two fictional XIs: home bats first. h1..h11 and a1..a11. */
export const HOME = Array.from({ length: 11 }, (_, i) => `h${i + 1}`);
export const AWAY = Array.from({ length: 11 }, (_, i) => `a${i + 1}`);

export function newMatch(maxOvers = 20): MatchState {
  return createMatch({
    teams: [
      { id: 'home', battingOrder: HOME },
      { id: 'away', battingOrder: AWAY },
    ],
    config: { maxOvers, maxOversPerBowler: Math.max(1, Math.ceil(maxOvers / 5)) },
  });
}

/** A plain legal delivery. */
export const dot = (bowler: PlayerId): BallInput => ({ bowler, batterRuns: 0 });
export const runs = (bowler: PlayerId, batterRuns: number): BallInput => ({ bowler, batterRuns });

/** Apply deliveries in order. */
export function play(state: MatchState, ...balls: BallInput[]): MatchState {
  return balls.reduce(applyBall, state);
}

/** The innings in progress (or just finished). */
export function current(state: MatchState) {
  return state.innings[state.innings.length - 1];
}

/**
 * The bowler for the next over: rotates through the fielding side's last five
 * players by over number, so nobody bowls consecutive overs or more than 4 of 20.
 */
export function nextBowler(state: MatchState): PlayerId {
  const startsSecondInnings = state.status === 'innings_break';
  const innings = current(state);
  const fielding = startsSecondInnings || innings.number === 2 ? HOME : AWAY;
  const overIndex = startsSecondInnings ? 0 : Math.floor(innings.legalBalls / 6);
  return fielding[10 - (overIndex % 5)];
}

/** Bowl `overs` complete maiden overs. */
export function maidens(state: MatchState, overs: number): MatchState {
  let s = state;
  for (let o = 0; o < overs; o++) {
    const bowler = nextBowler(s);
    for (let b = 0; b < 6; b++) s = applyBall(s, dot(bowler));
  }
  return s;
}
