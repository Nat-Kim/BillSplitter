import { describe, expect, it } from 'vitest';
import { centsToInput, formatCents, MAX_BILL_CENTS, MAX_ITEM_CENTS, parseCents } from './cents';

describe('parseCents', () => {
  it.each([
    ['12', 1200],
    ['12.3', 1230],
    ['12.34', 1234],
    ['$12.34', 1234],
    ['  7.05 ', 705],
    ['.5', 50],
    ['0', 0],
    ['0.00', 0],
    ['12.', 1200],
    ['0.10', 10],
    ['10000', MAX_ITEM_CENTS],
    ['1,234.56', 123456],
    ['$1,234.56', 123456],
    ['$1,000', 100000],
    ['$ 12.50', 1250],
    ['10,000.00', MAX_ITEM_CENTS],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseCents(input)).toBe(cents);
  });

  it('avoids float errors (0.29 * 100 = 28.999… in floats)', () => {
    expect(parseCents('0.29')).toBe(29);
    expect(parseCents('1.15')).toBe(115);
    expect(parseCents('4.35')).toBe(435);
  });

  it.each(['', ' ', '$', '.', '-5', '-$5', '+5', 'abc', '12a', '1.234', '1.2.3', '$$5', '10000.01', '12,50', '1,23', ',5', '1,2345', '1,,234', '12,345,6'])(
    'rejects %j',
    (input) => {
      expect(parseCents(input)).toBeNull();
    },
  );

  it('accepts a custom max', () => {
    expect(parseCents('50', 5000)).toBe(5000);
    expect(parseCents('50', 4999)).toBeNull();
    expect(parseCents('99,999.99', MAX_BILL_CENTS)).toBe(9_999_999);
  });
});

describe('formatCents', () => {
  it.each([
    [0, '$0.00'],
    [5, '$0.05'],
    [1234, '$12.34'],
    [100000, '$1,000.00'],
    [-600, '-$6.00'],
  ])('formats %i as %s', (cents, text) => {
    expect(formatCents(cents)).toBe(text);
  });

  it('round-trips with parseCents', () => {
    for (const c of [0, 1, 99, 100, 1234, 999999]) {
      expect(parseCents(formatCents(c).replace(/,/g, ''))).toBe(c);
    }
  });

  it('rejects non-integers', () => {
    expect(() => formatCents(1.5)).toThrow(RangeError);
  });

  it('centsToInput gives a plain editable value', () => {
    expect(centsToInput(123456)).toBe('1234.56');
    expect(centsToInput(5)).toBe('0.05');
  });
});
