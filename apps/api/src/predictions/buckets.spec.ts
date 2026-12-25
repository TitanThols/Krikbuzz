import { bucketFor, pointsFor } from './buckets.js';

describe('prediction buckets and points', () => {
  it.each([
    [0, '0-5'],
    [5, '0-5'],
    [6, '6-10'],
    [10, '6-10'],
    [11, '11+'],
    [36, '11+'],
  ])('%i runs is bucket %s', (runs, bucket) => {
    expect(bucketFor(runs)).toBe(bucket);
  });

  it('gives 10 for the right bucket', () => {
    expect(pointsFor('0-5', 3)).toBe(10);
    expect(pointsFor('6-10', 6)).toBe(10);
    expect(pointsFor('11+', 20)).toBe(10);
  });

  it('gives 3 for a neighbouring bucket', () => {
    expect(pointsFor('0-5', 7)).toBe(3);
    expect(pointsFor('6-10', 5)).toBe(3);
    expect(pointsFor('6-10', 11)).toBe(3);
    expect(pointsFor('11+', 10)).toBe(3);
  });

  it('gives 0 when 0-5 and 11+ meet: they are not neighbours', () => {
    expect(pointsFor('0-5', 11)).toBe(0);
    expect(pointsFor('11+', 0)).toBe(0);
  });
});
