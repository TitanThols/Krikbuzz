import { createHash } from 'node:crypto';
import type { BallMessage } from '../matches/ball-message.js';
import { DEMO_TEAMS } from '../simulator/demo-teams.js';
import type { GroundingFacts } from '../ai/grounding.js';

export type BallEvent = 'wicket' | 'six' | 'four' | 'wide' | 'noball' | 'bye' | 'legbye' | 'runs' | 'dot';

/**
 * Everything the model may know about one delivery, and nothing else (no
 * seq, run number or time). Identical deliveries in later demo loops produce
 * identical facts, so their hash finds the cached line.
 */
export interface CommentaryFacts {
  /** "4.3": the delivery's place in the innings (an extra keeps the next ball's number). */
  ball: string;
  event: BallEvent;
  bowler: string;
  striker: string;
  battingTeam: string;
  batterRuns: number;
  extraRuns: number;
  /** Everything this delivery added. */
  runs: number;
  wicket: { kind: string; playerOut: string } | null;
  /** Innings score after the ball. */
  score: { runs: number; wickets: number };
  target: number | null;
  inningsComplete: boolean;
  matchComplete: boolean;
}

const teamName = (id: string) => DEMO_TEAMS.find((t) => t.id === id)?.name ?? id;

export function eventOf(ball: BallMessage): BallEvent {
  if (ball.wicket) return 'wicket';
  if (ball.extra === 'wide' || ball.extra === 'noball') return ball.extra;
  if (ball.batterRuns === 6) return 'six';
  if (ball.batterRuns === 4) return 'four';
  if (ball.extra === 'bye' || ball.extra === 'legbye') return ball.extra;
  return ball.runs > 0 ? 'runs' : 'dot';
}

/** Built field by field in a fixed order, so the JSON (and its hash) is stable. */
export function factsFor(ball: BallMessage): CommentaryFacts {
  return {
    ball: `${ball.over}.${ball.legal ? ball.ball : ball.ball + 1}`,
    event: eventOf(ball),
    bowler: ball.bowler,
    striker: ball.striker,
    battingTeam: teamName(ball.battingTeam),
    batterRuns: ball.batterRuns,
    extraRuns: ball.extraRuns,
    runs: ball.runs,
    wicket: ball.wicket ? { kind: ball.wicket.kind, playerOut: ball.wicket.playerOut } : null,
    score: { runs: ball.score.runs, wickets: ball.score.wickets },
    target: ball.score.target,
    inningsComplete: ball.inningsComplete,
    matchComplete: ball.matchComplete,
  };
}

export function hashFacts(facts: CommentaryFacts): string {
  return createHash('sha256').update(JSON.stringify(facts)).digest('hex');
}

/** What the grounding check allows a commentary line to mention. */
export function groundingFor(facts: CommentaryFacts): GroundingFacts {
  const numbers: (number | string)[] = [facts.batterRuns, facts.extraRuns, facts.runs, facts.score.runs, facts.score.wickets];
  numbers.push(facts.ball, ...facts.ball.split('.'));
  if (facts.target !== null) numbers.push(facts.target);
  const names = [facts.bowler, facts.striker, facts.battingTeam];
  if (facts.wicket) names.push(facts.wicket.playerOut);
  return { numbers, names };
}
