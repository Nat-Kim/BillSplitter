import { describe, expect, it } from 'vitest';
import { BillError, itemBreakdown, itemSubtotals, splitBill, tipFromPercent, validateBill, type Bill } from './splitBill';
import { byPerson, makeBill, seededRandom } from './testHelpers';

const codes = (bill: Bill) => validateBill(bill).map((i) => i.code);

describe('tipFromPercent', () => {
  it('rounds half up', () => {
    expect(tipFromPercent(10, 15)).toBe(2); // 1.5 -> 2
    expect(tipFromPercent(30, 15)).toBe(5); // 4.5 -> 5
    expect(tipFromPercent(13, 15)).toBe(2); // 1.95 -> 2
    expect(tipFromPercent(9, 15)).toBe(1); // 1.35 -> 1
    expect(tipFromPercent(9850, 18)).toBe(1773); // 1773.0
  });

  it('handles 0% and $0 base', () => {
    expect(tipFromPercent(5000, 0)).toBe(0);
    expect(tipFromPercent(0, 20)).toBe(0);
  });
});

describe('splitBill — tips', () => {
  it('uses a custom dollar tip as entered', () => {
    const r = splitBill(
      makeBill({ people: ['A', 'B'], items: [['X', 3000, ['A']], ['Y', 1000, ['B']]], tip: { kind: 'amount', cents: 1001 } }),
    );
    expect(r.tip).toBe(1001);
    expect(byPerson(r).A!.tip + byPerson(r).B!.tip).toBe(1001);
    expect(byPerson(r).A!.tip).toBe(751); // 750.75
  });

  it('allows $0 tax and $0 tip', () => {
    const r = splitBill(makeBill({ people: ['A', 'B'], items: [['X', 1001, ['A', 'B']]] }));
    expect(byPerson(r)).toEqual({
      A: { subtotal: 501, discount: 0, net: 501, tax: 0, serviceCharge: 0, tip: 0, total: 501 },
      B: { subtotal: 500, discount: 0, net: 500, tax: 0, serviceCharge: 0, tip: 0, total: 500 },
    });
  });

  it('bases percent tip on the discounted, pre-tax subtotal', () => {
    const r = splitBill(
      makeBill({ people: ['A'], items: [['X', 5000, ['A']]], discountCents: 1000, taxCents: 520, tip: { kind: 'percent', percent: 20 } }),
    );
    expect(r.tip).toBe(800); // 20% of 4000, not of 5000 or 4520
  });
});

describe('splitBill — service charge', () => {
  it('splits a service charge like tax and leaves it out of the tip base', () => {
    const r = splitBill(
      makeBill({
        people: ['A', 'B'],
        items: [['X', 3000, ['A']], ['Y', 1000, ['B']]],
        taxCents: 520,
        serviceChargeCents: 801,
        tip: { kind: 'percent', percent: 15 },
      }),
    );
    expect(r.tip).toBe(600); // 15% of 4000 — service charge is not tipped on
    expect(byPerson(r)).toEqual({
      A: { subtotal: 3000, discount: 0, net: 3000, tax: 390, serviceCharge: 601, tip: 450, total: 4441 },
      B: { subtotal: 1000, discount: 0, net: 1000, tax: 130, serviceCharge: 200, tip: 150, total: 1480 },
    });
    expect(r.total).toBe(5921);
  });

  it('rejects an invalid service charge', () => {
    const bill = makeBill({ people: ['A'], items: [['X', 100, ['A']]], serviceChargeCents: -5 });
    expect(validateBill(bill)).toEqual([{ code: 'INVALID_AMOUNT', field: 'serviceCharge' }]);
  });
});

describe('splitBill — sharing and ordering', () => {
  it('uses people-list order for penny ties, not the order of assignedTo', () => {
    const r = splitBill(makeBill({ people: ['A', 'B', 'C'], items: [['X', 100, ['C', 'B', 'A']]] }));
    expect(byPerson(r).A!.subtotal).toBe(34);
    expect(byPerson(r).B!.subtotal).toBe(33);
    expect(byPerson(r).C!.subtotal).toBe(33);
  });

  it('accumulates pennies across many shared items (earlier person may pay a bit more)', () => {
    const items: [string, number, string[]][] = Array.from({ length: 5 }, (_, i) => [`I${i}`, 100, ['A', 'B', 'C']]);
    const r = splitBill(makeBill({ people: ['A', 'B', 'C'], items }));
    expect(r.shares.map((s) => s.subtotal)).toEqual([170, 165, 165]);
  });

  it('allows a $0 item', () => {
    const r = splitBill(makeBill({ people: ['A', 'B'], items: [['Comped', 0, ['A']], ['X', 500, ['B']]], taxCents: 65 }));
    expect(byPerson(r).A!.total).toBe(0);
    expect(byPerson(r).B!.total).toBe(565);
  });

  it('returns shares in people-list order', () => {
    const r = splitBill(makeBill({ people: ['Zed', 'Amy'], items: [['X', 100, ['Amy', 'Zed']]] }));
    expect(r.shares.map((s) => s.personId)).toEqual(['Zed', 'Amy']);
  });

  it('handles a bill with people but no items', () => {
    const r = splitBill(makeBill({ people: ['A', 'B'], items: [] }));
    expect(r.total).toBe(0);
    expect(r.shares.every((s) => s.total === 0)).toBe(true);
  });
});

describe('splitBill — discount edge cases', () => {
  it('allows a discount equal to the subtotal; tax falls back to pre-discount shares', () => {
    const r = splitBill(
      makeBill({ people: ['A', 'B'], items: [['X', 3000, ['A']], ['Y', 1000, ['B']]], discountCents: 4000, taxCents: 520, tip: { kind: 'amount', cents: 400 } }),
    );
    expect(byPerson(r)).toEqual({
      A: { subtotal: 3000, discount: 3000, net: 0, tax: 390, serviceCharge: 0, tip: 300, total: 690 },
      B: { subtotal: 1000, discount: 1000, net: 0, tax: 130, serviceCharge: 0, tip: 100, total: 230 },
    });
    expect(r.total).toBe(920);
  });

  it('splits tax evenly if every item is $0', () => {
    const r = splitBill(makeBill({ people: ['A', 'B', 'C'], items: [['Comped', 0, ['A']]], taxCents: 100 }));
    expect(r.shares.map((s) => s.tax)).toEqual([34, 33, 33]);
    expect(r.total).toBe(100);
  });

  it('never makes anyone net negative', () => {
    const r = splitBill(
      makeBill({ people: ['A', 'B', 'C'], items: [['X', 1, ['A']], ['Y', 1, ['B']], ['Z', 1, ['C']]], discountCents: 2 }),
    );
    expect(r.shares.map((s) => s.net)).toEqual([0, 0, 1]);
  });
});

describe('validateBill / splitBill errors', () => {
  const ok = () => makeBill({ people: ['A', 'B'], items: [['X', 1000, ['A', 'B']]] });

  it('accepts a valid bill', () => {
    expect(validateBill(ok())).toEqual([]);
  });

  it('rejects an unassigned item', () => {
    const bill = makeBill({ people: ['A'], items: [['X', 1000, []]] });
    expect(validateBill(bill)).toEqual([{ code: 'UNASSIGNED_ITEM', itemId: 'item1' }]);
    expect(() => splitBill(bill)).toThrow(BillError);
  });

  it('rejects a discount larger than the subtotal', () => {
    expect(codes({ ...ok(), discountCents: 1001 })).toEqual(['DISCOUNT_EXCEEDS_SUBTOTAL']);
  });

  it('rejects no people, duplicate people, unknown and duplicate assignees', () => {
    expect(codes(makeBill({ people: [], items: [] }))).toEqual(['NO_PEOPLE']);
    expect(codes(makeBill({ people: ['A', 'A'], items: [] }))).toEqual(['DUPLICATE_PERSON']);
    expect(codes(makeBill({ people: ['A'], items: [['X', 100, ['Ghost']]] }))).toEqual(['UNKNOWN_PERSON']);
    expect(codes(makeBill({ people: ['A'], items: [['X', 100, ['A', 'A']]] }))).toEqual(['DUPLICATE_ASSIGNEE']);
  });

  it('rejects non-integer, negative, or NaN money', () => {
    expect(codes(makeBill({ people: ['A'], items: [['X', 12.34, ['A']]] }))).toEqual(['INVALID_AMOUNT']);
    expect(codes(makeBill({ people: ['A'], items: [['X', -100, ['A']]] }))).toEqual(['INVALID_AMOUNT']);
    expect(codes({ ...ok(), taxCents: 1.5 })).toEqual(['INVALID_AMOUNT']);
    expect(codes({ ...ok(), taxCents: NaN })).toEqual(['INVALID_AMOUNT']);
    expect(codes({ ...ok(), discountCents: -1 })).toEqual(['INVALID_AMOUNT']);
    expect(codes({ ...ok(), tip: { kind: 'amount', cents: 0.01 } })).toEqual(['INVALID_AMOUNT']);
  });

  it('rejects fractional, negative, or huge tip percents', () => {
    expect(codes({ ...ok(), tip: { kind: 'percent', percent: 17.5 } })).toEqual(['INVALID_TIP_PERCENT']);
    expect(codes({ ...ok(), tip: { kind: 'percent', percent: -5 } })).toEqual(['INVALID_TIP_PERCENT']);
    expect(codes({ ...ok(), tip: { kind: 'percent', percent: 101 } })).toEqual(['INVALID_TIP_PERCENT']);
  });

  it('reports every issue at once', () => {
    const bill = makeBill({ people: ['A'], items: [['X', 100, []], ['Y', 100, ['B']]], discountCents: 500 });
    expect(codes(bill)).toEqual(['UNASSIGNED_ITEM', 'UNKNOWN_PERSON', 'DISCOUNT_EXCEEDS_SUBTOTAL']);
  });

  it('BillError carries the issues', () => {
    try {
      splitBill(makeBill({ people: [], items: [] }));
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(BillError);
      expect((e as BillError).issues).toEqual([{ code: 'NO_PEOPLE' }]);
    }
  });
});

describe('splitBill — invariant (randomized bills)', () => {
  it('per-person totals always sum to items − discount + tax + tip, and nobody goes negative', () => {
    const rand = seededRandom(7);
    const int = (max: number) => Math.floor(rand() * max);
    for (let run = 0; run < 1000; run++) {
      const people = Array.from({ length: 1 + int(20) }, (_, i) => `P${i}`);
      const items: [string, number, string[]][] = Array.from({ length: int(15) }, (_, i) => {
        const assignees = people.filter(() => rand() < 0.4);
        return [`I${i}`, int(20_000), assignees.length ? assignees : [people[int(people.length)]!]];
      });
      const subtotal = items.reduce((a, [, p]) => a + p, 0);
      const bill = makeBill({
        people,
        items,
        discountCents: rand() < 0.3 ? int(subtotal + 1) : 0,
        taxCents: int(3000),
        serviceChargeCents: rand() < 0.3 ? int(3000) : 0,
        tip: rand() < 0.5 ? { kind: 'percent', percent: int(31) } : { kind: 'amount', cents: int(5000) },
      });
      const r = splitBill(bill);
      const sumOf = (k: 'subtotal' | 'discount' | 'tax' | 'serviceCharge' | 'tip' | 'total') => r.shares.reduce((a, s) => a + s[k], 0);
      expect(sumOf('subtotal')).toBe(subtotal);
      expect(sumOf('discount')).toBe(bill.discountCents);
      expect(sumOf('tax')).toBe(bill.taxCents);
      expect(sumOf('tip')).toBe(r.tip);
      expect(sumOf('serviceCharge')).toBe(bill.serviceChargeCents);
      expect(sumOf('total')).toBe(subtotal - bill.discountCents + bill.taxCents + bill.serviceChargeCents + r.tip);
      for (const s of r.shares) {
        expect(Number.isInteger(s.total)).toBe(true);
        expect(s.net).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('itemSubtotals', () => {
  it('matches splitBill subtotals and skips unassigned or unknown assignees', () => {
    const bill = makeBill({
      people: ['A', 'B', 'C'],
      items: [['X', 100, ['C', 'A', 'B']], ['Y', 500, []], ['Z', 300, ['B', 'Ghost']]],
    });
    expect(itemSubtotals(bill.people, bill.items)).toEqual([34, 333, 33]);
  });

  it('ignores a person listed twice on one item', () => {
    const bill = makeBill({ people: ['A', 'B'], items: [['X', 100, ['A', 'A', 'B']]] });
    expect(itemSubtotals(bill.people, bill.items)).toEqual([50, 50]);
  });
});

describe('itemBreakdown', () => {
  it("lists each person's share of each item, with how many shared it", () => {
    const bill = makeBill({ people: ['A', 'B'], items: [['Nachos', 1301, ['B', 'A']], ['Pie', 600, ['B']], ['Lost', 99, []]] });
    expect(itemBreakdown(bill.people, bill.items)).toEqual([
      [{ itemId: 'item1', name: 'Nachos', cents: 651, ways: 2 }],
      [
        { itemId: 'item1', name: 'Nachos', cents: 650, ways: 2 },
        { itemId: 'item2', name: 'Pie', cents: 600, ways: 1 },
      ],
    ]);
  });
});

describe('splitBill — tip before or after tax', () => {
  const ex1 = (base?: 'preTax' | 'postTax') =>
    splitBill(
      makeBill({
        people: ['Alice', 'Bob', 'Cara'],
        items: [['Burger', 1500, ['Alice']], ['Pasta', 1850, ['Bob']], ['Salad', 1200, ['Cara']], ['Nachos', 1300, ['Alice', 'Bob', 'Cara']], ['Wine', 4000, ['Alice', 'Bob']]],
        taxCents: 1281,
        serviceChargeCents: 500,
        tip: { kind: 'percent', percent: 18, base },
      }),
    );

  it('defaults to before tax (and never tips on the service charge)', () => {
    expect(ex1().tip).toBe(1773); // 18% of 98.50
    expect(ex1('preTax').tip).toBe(1773);
  });

  it('after tax: tips on items − discount + tax, rounded half up', () => {
    const r = ex1('postTax');
    expect(r.tip).toBe(2004); // 18% of 111.31 = 20.0358 → 20.04
    expect(r.shares.reduce((a, s) => a + s.tip, 0)).toBe(2004);
    expect(r.total).toBe(9850 + 1281 + 500 + 2004);
  });

  it('applies after-tax tips after a discount', () => {
    const r = splitBill(makeBill({ people: ['A'], items: [['X', 5000, ['A']]], discountCents: 1000, taxCents: 520, tip: { kind: 'percent', percent: 15, base: 'postTax' } }));
    expect(r.tip).toBe(678); // 15% of 45.20 = 6.78
  });
});
