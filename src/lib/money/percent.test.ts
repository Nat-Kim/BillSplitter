import { describe, expect, it } from 'vitest';
import { formatPercent, parsePercent, taxFromPercent } from './percent';

describe('parsePercent', () => {
  it.each([
    ['13', 13000],
    ['13.5', 13500],
    ['14.975', 14975],
    ['13%', 13000],
    [' 5 % ', 5000],
    ['.5', 500],
    ['0', 0],
    ['100', 100000],
    ['7.', 7000],
  ])('parses %j as %i milli-percent', (input, milli) => {
    expect(parsePercent(input)).toBe(milli);
  });

  it.each(['', ' ', '%', '.', '-1', 'abc', '13a', '1.2345', '100.001', '101', '13,5', '$13'])('rejects %j', (input) => {
    expect(parsePercent(input)).toBeNull();
  });
});

describe('taxFromPercent (round half up)', () => {
  it('rounds the CALCULATIONS.md examples', () => {
    expect(taxFromPercent(9850, 13000)).toBe(1281); // 12.805   → 12.81 (Example 1)
    expect(taxFromPercent(4000, 13000)).toBe(520); //  5.20 exact (Example 4, after discount)
    expect(taxFromPercent(5000, 14975)).toBe(749); //  7.4875   → 7.49 (Québec)
    expect(taxFromPercent(1000, 13000)).toBe(130); //  1.30 exact (Example 5)
  });

  it('rounds exactly half a cent up and anything less down', () => {
    expect(taxFromPercent(50, 1000)).toBe(1); //   0.5   → 1
    expect(taxFromPercent(150, 1000)).toBe(2); //  1.5   → 2
    expect(taxFromPercent(149, 1000)).toBe(1); //  1.49  → 1
    expect(taxFromPercent(1999, 5000)).toBe(100); // 99.95 → 100
  });

  it('handles zero base and zero rate', () => {
    expect(taxFromPercent(0, 13000)).toBe(0);
    expect(taxFromPercent(5000, 0)).toBe(0);
  });

  it('rejects non-integer input', () => {
    expect(() => taxFromPercent(10.5, 13000)).toThrow(RangeError);
    expect(() => taxFromPercent(1000, 13.5)).toThrow(RangeError);
  });
});

describe('formatPercent', () => {
  it.each([
    [13000, '13%'],
    [13500, '13.5%'],
    [14975, '14.975%'],
    [500, '0.5%'],
    [0, '0%'],
  ])('formats %i as %s', (milli, text) => {
    expect(formatPercent(milli)).toBe(text);
  });
});
