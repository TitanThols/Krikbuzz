import type { BallMessage, MatchSnapshot } from '../api/types.ts'

export interface TargetOver {
  innings: 1 | 2
  /** Zero-based, as the API expects. */
  over: number
  /** True when this over belongs to the next demo run (the match just ended). */
  nextRun: boolean
}

/**
 * Which over a fan can predict now: the next one, while the current over is
 * being bowled. Mirrors the server's rules (apps/api/src/predictions/
 * prediction-window.ts); the server still decides, this only picks what to show.
 * Null during the last over of an innings (there is no next over in it).
 */
export function targetOver(latest: BallMessage | null, snapshot: MatchSnapshot | null): TargetOver | null {
  if (latest) return fromBall(latest, snapshot?.state.config.maxOvers ?? 20)
  if (snapshot) return fromSnapshot(snapshot)
  return null
}

function fromBall(ball: BallMessage, maxOvers: number): TargetOver | null {
  if (ball.matchComplete) return { innings: 1, over: 0, nextRun: true }
  if (ball.inningsComplete) return { innings: 2, over: 0, nextRun: false }
  const over = ball.over + 1
  return over < maxOvers ? { innings: ball.innings as 1 | 2, over, nextRun: false } : null
}

function fromSnapshot(snapshot: MatchSnapshot): TargetOver | null {
  if (snapshot.phase === 'complete') return { innings: 1, over: 0, nextRun: true }
  if (snapshot.phase === 'innings_break') return { innings: 2, over: 0, nextRun: false }
  const inn = snapshot.state.innings[snapshot.state.innings.length - 1]
  if (!inn) return { innings: 1, over: 0, nextRun: false }
  const current = Math.floor(inn.legalBalls / 6)
  const over = inn.currentBowler === null ? current : current + 1
  return over < snapshot.state.config.maxOvers ? { innings: inn.number, over, nextRun: false } : null
}
