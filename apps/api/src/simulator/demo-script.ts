import {
  type BallInput,
  createMatch,
  applyBall,
  type BowlerStats,
  type MatchConfig,
  type MatchState,
  type PlayerId,
  type TeamSetup,
  BALLS_PER_OVER,
} from '../scoring/index.js';
import { BOWLERS_PER_SIDE, DEMO_TEAMS, type DemoTeam } from './demo-teams.js';
import { type Random, seededRandom, weightedPick } from './random.js';

/**
 * Generates a whole demo match from a seed, as a list of deliveries.
 * Pure and deterministic: the same seed always yields the same match, so after a
 * restart the simulator regenerates the script and carries on from the stored
 * delivery index (D-010). No database, clock or framework.
 */

/** Each demo loop ("run") uses the next seed from this fixed pool. */
export const DEMO_SEEDS: readonly number[] = [1101, 2207, 3313, 4409, 5501, 6607, 7703, 8819];

export const DEMO_CONFIG: MatchConfig = { maxOvers: 20, maxOversPerBowler: 4 };

/** Run numbers start at 1. */
export function seedForRun(run: number): number {
  return DEMO_SEEDS[(run - 1) % DEMO_SEEDS.length];
}

export interface DemoScript {
  seed: number;
  /** teams[0] bats first (decided by a seeded toss). */
  teams: [DemoTeam, DemoTeam];
  config: MatchConfig;
  deliveries: BallInput[];
}

/** Rough T20 outcome mix, per delivery (weights, not percentages). */
const OUTCOMES = {
  dot: 33,
  one: 30,
  two: 8,
  three: 1,
  four: 11,
  six: 5,
  wide: 3,
  noball: 1,
  legbye: 2,
  bye: 1,
  wicket: 5,
};
const DISMISSALS = { bowled: 25, caught: 45, lbw: 15, stumped: 5, runout: 10 };
const BAT_RUNS = { dot: 0, one: 1, two: 2, three: 3, four: 4, six: 6 } as const;

export function generateDemoMatch(seed: number): DemoScript {
  const random = seededRandom(seed);
  const teams: [DemoTeam, DemoTeam] =
    random() < 0.5 ? [DEMO_TEAMS[0], DEMO_TEAMS[1]] : [DEMO_TEAMS[1], DEMO_TEAMS[0]];

  let state = createMatch({ teams: teams.map(toSetup) as [TeamSetup, TeamSetup], config: DEMO_CONFIG });
  const deliveries: BallInput[] = [];
  while (state.status !== 'complete') {
    if (deliveries.length > 1000) throw new Error(`Seed ${seed} did not finish a match`);
    const ball = nextDelivery(state, teams, random);
    // applyBall validates: an impossible delivery here is a generator bug and throws.
    state = applyBall(state, ball);
    deliveries.push(ball);
  }
  return { seed, teams, config: DEMO_CONFIG, deliveries };
}

/** A fresh scoring state for a script, ready for its first delivery. */
export function initialState(script: DemoScript): MatchState {
  return createMatch({ teams: script.teams.map(toSetup) as [TeamSetup, TeamSetup], config: script.config });
}

function nextDelivery(state: MatchState, teams: [DemoTeam, DemoTeam], random: Random): BallInput {
  // At the innings break the engine creates innings 2 when this ball is applied.
  const atBreak = state.status === 'innings_break';
  const inn = state.innings[state.innings.length - 1];
  const bowlingSide = atBreak || inn.number === 2 ? teams[0] : teams[1];
  const bowler = atBreak
    ? pickBowler(bowlingSide, {}, null, random)
    : (inn.currentBowler ?? pickBowler(bowlingSide, inn.bowlers, inn.previousBowler, random));

  const outcome = weightedPick(random, OUTCOMES);
  switch (outcome) {
    case 'wide':
      return { bowler, batterRuns: 0, extra: 'wide', extraRuns: random() < 0.05 ? 4 : 0 };
    case 'noball':
      return { bowler, batterRuns: [0, 1, 4][Math.floor(random() * 3)], extra: 'noball' };
    case 'legbye':
    case 'bye':
      return { bowler, batterRuns: 0, extra: outcome, extraRuns: random() < 0.8 ? 1 : 4 };
    case 'wicket': {
      // The new innings' openers are not in the state yet: keep its first ball simple.
      if (atBreak || !inn.striker || !inn.nonStriker) return { bowler, batterRuns: 0 };
      const kind = weightedPick(random, DISMISSALS);
      if (kind !== 'runout') return { bowler, batterRuns: 0, wicket: { kind, playerOut: inn.striker } };
      const playerOut = random() < 0.5 ? inn.striker : inn.nonStriker;
      return { bowler, batterRuns: random() < 0.5 ? 0 : 1, wicket: { kind, playerOut } };
    }
    default:
      return { bowler, batterRuns: BAT_RUNS[outcome] };
  }
}

/**
 * Picks the eligible bowler with the fewest overs (ties broken at random).
 * With six bowlers × 4 overs this can never run out of options in 20 overs,
 * and never picks the previous over's bowler.
 */
function pickBowler(
  side: DemoTeam,
  bowled: Record<PlayerId, BowlerStats>,
  previous: PlayerId | null,
  random: Random,
): PlayerId {
  const overs = (id: PlayerId) => Math.floor((bowled[id]?.legalBalls ?? 0) / BALLS_PER_OVER);
  const eligible = side.battingOrder
    .slice(-BOWLERS_PER_SIDE)
    .filter((id) => id !== previous && overs(id) < DEMO_CONFIG.maxOversPerBowler);
  const fewest = Math.min(...eligible.map(overs));
  const candidates = eligible.filter((id) => overs(id) === fewest);
  return candidates[Math.floor(random() * candidates.length)];
}

function toSetup(team: DemoTeam): TeamSetup {
  return { id: team.id, battingOrder: [...team.battingOrder] };
}
