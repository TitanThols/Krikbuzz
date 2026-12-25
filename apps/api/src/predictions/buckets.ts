/**
 * Prediction buckets and points (pure). Runs in an over include extras.
 * Neighbours: 0-5 ↔ 6-10 ↔ 11+. 0-5 and 11+ are NOT neighbours.
 */
export const BUCKETS = ['0-5', '6-10', '11+'] as const;
export type Bucket = (typeof BUCKETS)[number];

export const POINTS_EXACT = 10;
export const POINTS_NEIGHBOUR = 3;

export function bucketFor(overRuns: number): Bucket {
  if (overRuns <= 5) return '0-5';
  if (overRuns <= 10) return '6-10';
  return '11+';
}

export function pointsFor(predicted: Bucket, overRuns: number): number {
  const distance = Math.abs(BUCKETS.indexOf(predicted) - BUCKETS.indexOf(bucketFor(overRuns)));
  if (distance === 0) return POINTS_EXACT;
  if (distance === 1) return POINTS_NEIGHBOUR;
  return 0;
}
