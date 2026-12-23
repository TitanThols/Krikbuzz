import { InvalidBallError } from './errors.js';
import { BALLS_PER_OVER } from './overs.js';
import type {
  BallInput,
  BatterStats,
  BowlerStats,
  ExtraType,
  InningsState,
  MatchConfig,
  MatchResult,
  MatchState,
  PlayerId,
  TeamSetup,
  WicketKind,
} from './types.js';

/**
 * Pure scoring engine: (state, ball) => newState.
 * No framework, database or clock. Same input → same output, input never mutated.
 */

const PENALTY = 1;

/** Dismissals credited to the bowler. A run-out never is. */
const BOWLER_WICKETS: ReadonlySet<WicketKind> = new Set([
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hitwicket',
]);

/** Which dismissals are possible on each kind of delivery. */
const POSSIBLE_WICKETS: Record<ExtraType | 'none', ReadonlySet<WicketKind>> = {
  none: new Set(['bowled', 'caught', 'lbw', 'stumped', 'hitwicket', 'runout']),
  wide: new Set(['stumped', 'hitwicket', 'runout']),
  noball: new Set(['runout']),
  bye: new Set(['runout']),
  legbye: new Set(['runout']),
};

export function createMatch(setup: {
  teams: [TeamSetup, TeamSetup];
  config: MatchConfig;
}): MatchState {
  const { teams, config } = setup;
  const allPlayers = teams.flatMap((t) => t.battingOrder);
  if (teams.some((t) => t.battingOrder.length < 2)) {
    throw new Error('Each team needs at least two players');
  }
  if (new Set(allPlayers).size !== allPlayers.length) {
    throw new Error('Player ids must be unique across both teams');
  }
  if (!Number.isInteger(config.maxOvers) || config.maxOvers < 1) {
    throw new Error('maxOvers must be a positive integer');
  }
  return {
    config: { ...config },
    teams: structuredClone(teams),
    status: 'in_progress',
    innings: [newInnings(1, teams[0], teams[1], null)],
    result: null,
    lastBall: null,
  };
}

export function applyBall(state: MatchState, ball: BallInput): MatchState {
  if (state.status === 'complete') throw new InvalidBallError('The match is complete');

  const next = structuredClone(state);
  // The first delivery after the innings break starts the chase.
  if (next.status === 'innings_break') {
    next.innings.push(newInnings(2, next.teams[1], next.teams[0], next.innings[0].runs + 1));
    next.status = 'in_progress';
  }
  const inn = next.innings[next.innings.length - 1];
  const battingOrder = teamById(next, inn.battingTeam).battingOrder;
  validateBall(next, inn, ball);

  const extra = ball.extra ?? null;
  const ranExtras = ball.extraRuns ?? 0;
  const legal = extra !== 'wide' && extra !== 'noball';
  const penalty = legal ? 0 : PENALTY;
  const totalRuns = ball.batterRuns + penalty + ranExtras;
  const over = Math.floor(inn.legalBalls / BALLS_PER_OVER);
  const striker = inn.striker as PlayerId; // validateBall guarantees a striker

  // Team total and extras.
  inn.runs += totalRuns;
  if (extra === 'wide') inn.extras.wides += penalty + ranExtras;
  if (extra === 'noball') inn.extras.noBalls += penalty;
  if (extra === 'bye' || extra === 'noball') inn.extras.byes += ranExtras;
  if (extra === 'legbye') inn.extras.legByes += ranExtras;
  if (legal) inn.legalBalls += 1;

  // Striker: a wide is not a ball faced; a no-ball is.
  const batter = inn.batters[striker];
  if (extra !== 'wide') batter.balls += 1;
  batter.runs += ball.batterRuns;
  if (ball.batterRuns === 4) batter.fours += 1;
  if (ball.batterRuns === 6) batter.sixes += 1;

  // Bowler: charged for runs off the bat, wides and no-balls; never for byes/leg-byes.
  const bowler = (inn.bowlers[ball.bowler] ??= newBowler(ball.bowler));
  if (legal) bowler.legalBalls += 1;
  bowler.runsConceded += ball.batterRuns + penalty + (extra === 'wide' ? ranExtras : 0);
  if (extra === 'wide') bowler.wides += 1;
  if (extra === 'noball') bowler.noBalls += 1;
  inn.currentBowler = ball.bowler;

  // An odd number of runs actually run means the batters have swapped ends.
  if ((ball.batterRuns + ranExtras) % 2 === 1) swapStrike(inn);

  // Wicket: the new batter takes the dismissed batter's end.
  if (ball.wicket) {
    const { kind, playerOut } = ball.wicket;
    inn.wickets += 1;
    inn.batters[playerOut].dismissal = kind;
    if (BOWLER_WICKETS.has(kind)) bowler.wickets += 1;

    const allOut = inn.wickets >= battingOrder.length - 1;
    const incoming = allOut ? null : battingOrder[inn.nextBatterIndex++];
    if (incoming) inn.batters[incoming] = newBatter(incoming);
    if (inn.striker === playerOut) inn.striker = incoming;
    else inn.nonStriker = incoming;
  }

  // End of innings: a target reached mid-over ends it immediately.
  if (inn.target !== null && inn.runs >= inn.target) endInnings(inn, 'target_reached');
  else if (inn.wickets >= battingOrder.length - 1) endInnings(inn, 'all_out');
  else if (inn.legalBalls >= next.config.maxOvers * BALLS_PER_OVER) endInnings(inn, 'overs_complete');

  // End of over: bowler change, and the batters swap ends (if play continues).
  const overComplete = legal && inn.legalBalls % BALLS_PER_OVER === 0;
  if (overComplete) {
    inn.previousBowler = inn.currentBowler;
    inn.currentBowler = null;
    if (!inn.complete) swapStrike(inn);
  }

  if (inn.complete) {
    if (inn.number === 1) {
      next.status = 'innings_break';
    } else {
      next.status = 'complete';
      next.result = computeResult(next);
    }
  }

  next.lastBall = {
    innings: inn.number,
    over,
    ballInOver: inn.legalBalls - over * BALLS_PER_OVER,
    legal,
    striker,
    bowler: ball.bowler,
    batterRuns: ball.batterRuns,
    extra,
    extraRuns: penalty + ranExtras,
    totalRuns,
    wicket: ball.wicket ? { ...ball.wicket } : null,
    overComplete,
    inningsComplete: inn.complete,
    matchComplete: next.status === 'complete',
  };
  return next;
}

function validateBall(state: MatchState, inn: InningsState, ball: BallInput): void {
  const fail = (msg: string): never => {
    throw new InvalidBallError(msg);
  };
  const extra = ball.extra ?? null;
  const ranExtras = ball.extraRuns ?? 0;

  if (inn.striker === null || inn.nonStriker === null) fail('No batters at the crease');
  if (!teamById(state, inn.bowlingTeam).battingOrder.includes(ball.bowler)) {
    fail(`${ball.bowler} is not in the bowling side`);
  }
  if (!isRunCount(ball.batterRuns)) fail('batterRuns must be an integer from 0 to 6');
  if (!isRunCount(ranExtras)) fail('extraRuns must be an integer from 0 to 6');

  if (extra === null && ranExtras > 0) fail('extraRuns given without an extra type');
  if ((extra === 'wide' || extra === 'bye' || extra === 'legbye') && ball.batterRuns > 0) {
    fail(`No runs off the bat on a ${extra}`);
  }
  if ((extra === 'bye' || extra === 'legbye') && ranExtras === 0) fail(`A ${extra} needs runs`);
  if (extra === 'noball' && ball.batterRuns > 0 && ranExtras > 0) {
    fail('A no-ball is either hit for runs or run as byes, not both');
  }

  if (ball.wicket) {
    const { kind, playerOut } = ball.wicket;
    if (!POSSIBLE_WICKETS[extra ?? 'none'].has(kind)) fail(`Cannot be ${kind} off a ${extra}`);
    if (playerOut !== inn.striker && playerOut !== inn.nonStriker) {
      fail(`${playerOut} is not at the crease`);
    }
    if (kind !== 'runout') {
      if (playerOut !== inn.striker) fail(`Only the striker can be ${kind}`);
      if (ball.batterRuns + ranExtras > 0) fail(`No runs can be scored when ${kind}`);
    }
  }

  // Bowling changes happen only between overs, never the same bowler twice in a row.
  if (inn.currentBowler !== null) {
    if (ball.bowler !== inn.currentBowler) fail('The bowler cannot change mid-over');
  } else {
    if (ball.bowler === inn.previousBowler) fail('A bowler cannot bowl consecutive overs');
    const oversBowled = Math.floor((inn.bowlers[ball.bowler]?.legalBalls ?? 0) / BALLS_PER_OVER);
    if (oversBowled >= state.config.maxOversPerBowler) {
      fail(`${ball.bowler} has bowled the maximum ${state.config.maxOversPerBowler} overs`);
    }
  }
}

function computeResult(state: MatchState): MatchResult {
  const [first, second] = state.innings;
  const target = second.target as number;
  if (second.runs >= target) {
    const wicketsInHand = teamById(state, second.battingTeam).battingOrder.length - 1 - second.wickets;
    return { kind: 'won', winner: second.battingTeam, by: 'wickets', margin: wicketsInHand };
  }
  if (second.runs === target - 1) return { kind: 'tie' };
  return { kind: 'won', winner: first.battingTeam, by: 'runs', margin: target - 1 - second.runs };
}

function newInnings(
  number: 1 | 2,
  batting: TeamSetup,
  bowling: TeamSetup,
  target: number | null,
): InningsState {
  const [striker, nonStriker] = batting.battingOrder;
  return {
    number,
    battingTeam: batting.id,
    bowlingTeam: bowling.id,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    striker,
    nonStriker,
    nextBatterIndex: 2,
    currentBowler: null,
    previousBowler: null,
    batters: { [striker]: newBatter(striker), [nonStriker]: newBatter(nonStriker) },
    bowlers: {},
    target,
    complete: false,
    endReason: null,
  };
}

function newBatter(id: PlayerId): BatterStats {
  return { id, runs: 0, balls: 0, fours: 0, sixes: 0, dismissal: null };
}

function newBowler(id: PlayerId): BowlerStats {
  return { id, legalBalls: 0, runsConceded: 0, wickets: 0, wides: 0, noBalls: 0 };
}

function swapStrike(inn: InningsState): void {
  [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
}

function endInnings(inn: InningsState, reason: InningsState['endReason']): void {
  inn.complete = true;
  inn.endReason = reason;
}

function teamById(state: MatchState, id: string): TeamSetup {
  return state.teams[0].id === id ? state.teams[0] : state.teams[1];
}

function isRunCount(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= 6;
}
