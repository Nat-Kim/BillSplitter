import { describe, expect, it } from 'vitest';
import { sampleSplit } from './sample';

describe('landing page sample bill', () => {
  const { fair, even, overpay } = sampleSplit();

  it('both splits add up exactly to the same bill total', () => {
    expect(fair.total).toBe(even.total);
    expect(fair.shares.reduce((a, s) => a + s.total, 0)).toBe(fair.total);
    expect(even.shares.reduce((a, s) => a + s.total, 0)).toBe(even.total);
  });

  it('subtotal, tax and 18% pre-tax tip are what the page shows', () => {
    expect(fair.subtotal).toBe(7600);
    expect(fair.tax).toBe(988);
    expect(fair.tip).toBe(1368);
    expect(fair.total).toBe(9956);
  });

  it('Josh (salad + lemonade) overpays when split evenly; overpayments net to zero', () => {
    expect(overpay[2]).toBeGreaterThan(0);
    expect(overpay.reduce((a, b) => a + b, 0)).toBe(0);
  });
});
