export const BALLS_PER_OVER = 6;

/** Cricket notation: 111 legal balls → "18.3" (18 complete overs and 3 balls). Not a decimal. */
export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;
}

/** Runs per over: runs / (legal balls / 6). 0 before the first legal ball. */
export function runRate(runs: number, legalBalls: number): number {
  return legalBalls === 0 ? 0 : runs / (legalBalls / BALLS_PER_OVER);
}
