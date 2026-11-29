import { describe, expect, it } from 'vitest';
import { allocate } from './allocate';
import { seededRandom } from './testHelpers';

describe('allocate', () => {
  it('splits evenly when it divides', () => {
    expect(allocate(900, [1, 1, 1])).toEqual([300, 300, 300]);
  });

  it('gives extra pennies to earlier recipients on ties', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(101, [1, 1, 1])).toEqual([34, 34, 33]);
    expect(allocate(5, [1, 1, 1, 1, 1, 1, 1])).toEqual([1, 1, 1, 1, 1, 0, 0]);
  });

  it('gives extra pennies to the largest remainder, not just the first', () => {
    // exact: 43.42 / 43.29 / 43.29 -> Jo gets it (CALCULATIONS.md Example 5)
    expect(allocate(130, [334, 333, 333])).toEqual([44, 43, 43]);
    // exact: 50.10 / 49.95 / 49.95 -> the two .95s get it
    expect(allocate(150, [334, 333, 333])).toEqual([50, 50, 50]);
  });

  it('is proportional', () => {
    expect(allocate(1000, [3000, 2000])).toEqual([600, 400]);
  });

  it('gives zero-weight recipients nothing', () => {
    expect(allocate(637, [2650, 2250, 0])).toEqual([345, 292, 0]);
    expect(allocate(7, [0, 1, 0])).toEqual([0, 7, 0]);
  });

  it('returns all zeros when every weight is zero', () => {
    expect(allocate(500, [0, 0])).toEqual([0, 0]);
  });

  it('handles zero total, a single recipient, and an empty list', () => {
    expect(allocate(0, [5, 3])).toEqual([0, 0]);
    expect(allocate(1234, [7])).toEqual([1234]);
    expect(allocate(0, [])).toEqual([]);
  });

  it('rejects non-integer or negative amounts', () => {
    expect(() => allocate(10.5, [1])).toThrow(RangeError);
    expect(() => allocate(-1, [1])).toThrow(RangeError);
    expect(() => allocate(10, [1, -1])).toThrow(RangeError);
    expect(() => allocate(10, [0.5, 1])).toThrow(RangeError);
    expect(() => allocate(NaN, [1])).toThrow(RangeError);
  });

  it('refuses amounts too large for exact integer math', () => {
    expect(() => allocate(Number.MAX_SAFE_INTEGER, [Number.MAX_SAFE_INTEGER])).toThrow(RangeError);
  });

  it('always sums exactly to the total (randomized)', () => {
    const rand = seededRandom(42);
    for (let run = 0; run < 2000; run++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 20);
      const weights = Array.from({ length: n }, () => (rand() < 0.2 ? 0 : Math.floor(rand() * 100_000)));
      const parts = allocate(total, weights);
      const W = weights.reduce((a, b) => a + b, 0);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(W === 0 ? 0 : total);
      // No part is more than 1 cent away from its exact share.
      parts.forEach((p, i) => {
        if (W > 0) expect(Math.abs(p - (total * weights[i]!) / W)).toBeLessThan(1);
        else expect(p).toBe(0);
      });
    }
  });
});
