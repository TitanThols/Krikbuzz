import type { BallMessage, BatterLine, BowlerLine, MatchResult, MatchSnapshot, TeamSummary } from '../api/types.ts'

/** Everything the scoreboard shows, from a snapshot and (later) the newest ball. */
export interface ScoreView {
  run: number
  innings: 1 | 2
  batting: TeamSummary
  bowling: TeamSummary
  runs: number
  wickets: number
  overs: string
  legalBalls: number
  maxOvers: number
  target: number | null
  striker: BatterLine | null
  nonStriker: BatterLine | null
  bowler: BowlerLine | null
  /** Score of the first innings, shown during the chase. */
  firstInnings: { team: TeamSummary; runs: number; wickets: number; overs: string } | null
  phase: MatchSnapshot['phase']
  result: MatchResult | null
}

export const formatOvers = (legalBalls: number) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`
const parseOvers = (overs: string) => {
  const [o, b] = overs.split('.').map(Number)
  return o * 6 + (b || 0)
}

/** Run rate = runs / (legal balls / 6). "–" before the first legal ball. */
export function runRate(runs: number, legalBalls: number): string {
  return legalBalls === 0 ? '–' : (runs / (legalBalls / 6)).toFixed(2)
}

/** Runs and balls still needed in a chase, or null if there is no chase on. */
export function requirement(view: ScoreView): { runs: number; balls: number } | null {
  if (view.target === null || view.phase === 'complete') return null
  return { runs: Math.max(0, view.target - view.runs), balls: view.maxOvers * 6 - view.legalBalls }
}

export function fromSnapshot(snapshot: MatchSnapshot): ScoreView {
  const team = (id: string) => snapshot.teams.find((t) => t.id === id) ?? { id, name: id, shortName: id }
  const all = snapshot.state.innings
  const inn = all[all.length - 1]
  const batter = (id: string | null): BatterLine | null => {
    const b = id ? inn.batters[id] : undefined
    return b ? { name: b.id, runs: b.runs, balls: b.balls } : null
  }
  const bowlerId = inn.currentBowler ?? inn.previousBowler
  const b = bowlerId ? inn.bowlers[bowlerId] : undefined
  const first = all.length > 1 ? all[0] : null
  return {
    run: snapshot.run,
    innings: inn.number,
    batting: team(inn.battingTeam),
    bowling: team(inn.bowlingTeam),
    runs: inn.runs,
    wickets: inn.wickets,
    overs: formatOvers(inn.legalBalls),
    legalBalls: inn.legalBalls,
    maxOvers: snapshot.state.config.maxOvers,
    target: inn.target,
    striker: inn.complete ? null : batter(inn.striker),
    nonStriker: inn.complete ? null : batter(inn.nonStriker),
    bowler: b ? { name: b.id, overs: formatOvers(b.legalBalls), runs: b.runsConceded, wickets: b.wickets } : null,
    firstInnings: first
      ? { team: team(first.battingTeam), runs: first.runs, wickets: first.wickets, overs: formatOvers(first.legalBalls) }
      : null,
    phase: snapshot.phase,
    result: snapshot.result,
  }
}

/**
 * Moves the view forward with a newer ball of the same run and innings.
 * Anything else (a new innings or run) needs a fresh snapshot: returns null.
 */
export function withBall(view: ScoreView, ball: BallMessage): ScoreView | null {
  if (ball.run !== view.run || ball.innings !== view.innings) return null
  return {
    ...view,
    runs: ball.score.runs,
    wickets: ball.score.wickets,
    overs: ball.score.overs,
    legalBalls: parseOvers(ball.score.overs),
    target: ball.score.target,
    striker: ball.crease ? ball.crease.striker : view.striker,
    nonStriker: ball.crease ? ball.crease.nonStriker : view.nonStriker,
    bowler: ball.crease ? ball.crease.bowler : view.bowler,
    phase: ball.matchComplete ? 'complete' : ball.inningsComplete ? 'innings_break' : 'in_progress',
  }
}

/**
 * The snapshot moved forward by every newer ball. `stale` means a fresh
 * snapshot is needed: a ball from a new innings or run arrived (team order,
 * first-innings score), or the match just ended (the result).
 */
export function combine(snapshot: MatchSnapshot, balls: BallMessage[]): { view: ScoreView; stale: boolean } {
  let view = fromSnapshot(snapshot)
  for (const ball of balls) {
    if (ball.seq <= snapshot.lastSeq) continue
    const next = withBall(view, ball)
    if (!next) return { view, stale: true }
    view = next
    if (ball.matchComplete) return { view, stale: true }
  }
  return { view, stale: false }
}
