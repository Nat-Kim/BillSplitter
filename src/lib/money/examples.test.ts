// Worked examples 1–5 from CALCULATIONS.md. Keep this file in sync with the doc.
// Example 6 (scanned receipts) is tested in src/state/scan.test.ts.
import { describe, expect, it } from 'vitest';
import { splitBill } from './splitBill';
import { byPerson, makeBill } from './testHelpers';

describe('CALCULATIONS.md examples', () => {
  it('Example 1 — shared items', () => {
    const r = splitBill(
      makeBill({
        people: ['Alice', 'Bob', 'Cara'],
        items: [
          ['Burger', 1500, ['Alice']],
          ['Pasta', 1850, ['Bob']],
          ['Salad', 1200, ['Cara']],
          ['Nachos', 1300, ['Alice', 'Bob', 'Cara']],
          ['Wine', 4000, ['Alice', 'Bob']],
        ],
        taxCents: 1281,
        tip: { kind: 'percent', percent: 18 },
      }),
    );
    expect(byPerson(r)).toEqual({
      Alice: { subtotal: 3934, discount: 0, net: 3934, tax: 512, serviceCharge: 0, tip: 708, total: 5154 },
      Bob: { subtotal: 4283, discount: 0, net: 4283, tax: 557, serviceCharge: 0, tip: 771, total: 5611 },
      Cara: { subtotal: 1633, discount: 0, net: 1633, tax: 212, serviceCharge: 0, tip: 294, total: 2139 },
    });
    expect(r).toMatchObject({ subtotal: 9850, tax: 1281, serviceCharge: 0, tip: 1773, total: 12904 });
  });

  it('Example 2 — even split', () => {
    const r = splitBill(
      makeBill({
        people: ['A', 'B', 'C', 'D'],
        items: [
          ['Pizza', 6000, ['A', 'B', 'C', 'D']],
          ['Drinks', 4000, ['A', 'B', 'C', 'D']],
        ],
        taxCents: 1300,
        tip: { kind: 'percent', percent: 15 },
      }),
    );
    const each = { subtotal: 2500, discount: 0, net: 2500, tax: 325, serviceCharge: 0, tip: 375, total: 3200 };
    expect(byPerson(r)).toEqual({ A: each, B: each, C: each, D: each });
    expect(r).toMatchObject({ subtotal: 10000, tax: 1300, serviceCharge: 0, tip: 1500, total: 12800 });
  });

  it('Example 3 — a $0 person (and a tie-break)', () => {
    const r = splitBill(
      makeBill({
        people: ['Eve', 'Finn', 'Gus'],
        items: [
          ['Steak', 2200, ['Eve']],
          ['Fish', 1800, ['Finn']],
          ['Fries', 900, ['Eve', 'Finn']],
        ],
        taxCents: 637,
        tip: { kind: 'percent', percent: 20 },
      }),
    );
    expect(byPerson(r)).toEqual({
      Eve: { subtotal: 2650, discount: 0, net: 2650, tax: 345, serviceCharge: 0, tip: 530, total: 3525 },
      Finn: { subtotal: 2250, discount: 0, net: 2250, tax: 292, serviceCharge: 0, tip: 450, total: 2992 },
      Gus: { subtotal: 0, discount: 0, net: 0, tax: 0, serviceCharge: 0, tip: 0, total: 0 },
    });
    expect(r).toMatchObject({ subtotal: 4900, tax: 637, serviceCharge: 0, tip: 980, total: 6517 });
  });

  it('Example 4 — discount', () => {
    const r = splitBill(
      makeBill({
        people: ['Hana', 'Ivan'],
        items: [
          ['Curry', 3000, ['Hana']],
          ['Noodles', 2000, ['Ivan']],
        ],
        discountCents: 1000,
        taxCents: 520,
        tip: { kind: 'percent', percent: 15 },
      }),
    );
    expect(byPerson(r)).toEqual({
      Hana: { subtotal: 3000, discount: 600, net: 2400, tax: 312, serviceCharge: 0, tip: 360, total: 3072 },
      Ivan: { subtotal: 2000, discount: 400, net: 1600, tax: 208, serviceCharge: 0, tip: 240, total: 2048 },
    });
    expect(r).toMatchObject({ subtotal: 5000, discount: 1000, net: 4000, tax: 520, serviceCharge: 0, tip: 600, total: 5120 });
  });

  it('Example 5 — penny rounding', () => {
    const r = splitBill(
      makeBill({
        people: ['Jo', 'Kai', 'Lee'],
        items: [['Platter', 1000, ['Jo', 'Kai', 'Lee']]],
        taxCents: 130,
        tip: { kind: 'percent', percent: 15 },
      }),
    );
    expect(byPerson(r)).toEqual({
      Jo: { subtotal: 334, discount: 0, net: 334, tax: 44, serviceCharge: 0, tip: 50, total: 428 },
      Kai: { subtotal: 333, discount: 0, net: 333, tax: 43, serviceCharge: 0, tip: 50, total: 426 },
      Lee: { subtotal: 333, discount: 0, net: 333, tax: 43, serviceCharge: 0, tip: 50, total: 426 },
    });
    expect(r).toMatchObject({ subtotal: 1000, tax: 130, serviceCharge: 0, tip: 150, total: 1280 });
  });
});
