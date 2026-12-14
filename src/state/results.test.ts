import { describe, expect, it } from 'vitest';
import { draftReducer, emptyDraft, summarize, type BillDraft, type DraftAction, type TipFields } from './billDraft';
import { computeResults, personSlipText, summaryText, tipFromDraft } from './results';

/** CALCULATIONS.md Example 1 as the user would enter it. */
function example1(tip: Partial<TipFields> = {}, extra: Partial<BillDraft> = {}): BillDraft {
  let d = emptyDraft();
  const run = (a: DraftAction) => (d = draftReducer(d, a));
  const items: [string, string][] = [['Burger', '15'], ['Pasta', '18.50'], ['Salad', '12'], ['Nachos', '13'], ['Wine', '40']];
  for (const [name, price] of items) run({ type: 'updateItem', id: d.items[d.items.length - 1]!.id, patch: { name, price } });
  for (const name of ['Alice', 'Bob', 'Cara']) run({ type: 'addPerson', name });
  const p = (n: string) => d.people.find((x) => x.name === n)!.id;
  const had: Record<string, string[]> = { Burger: ['Alice'], Pasta: ['Bob'], Salad: ['Cara'], Nachos: ['Alice', 'Bob', 'Cara'], Wine: ['Alice', 'Bob'] };
  for (const [item, who] of Object.entries(had)) {
    const id = d.items.find((i) => i.name === item)!.id;
    for (const n of who) run({ type: 'toggleAssignee', itemId: id, personId: p(n) });
  }
  run({ type: 'setCharge', field: 'tax', value: '12.81' });
  run({ type: 'setTip', patch: { tipChoice: '18', ...tip } }); // Example 1 tips 18%
  return { ...d, ...extra };
}
const results = (d: BillDraft) => computeResults(d, summarize(d));
const totals = (d: BillDraft) => results(d).result.shares.map((s) => s.total);

describe('tipFromDraft', () => {
  it('defaults to 0% (no tip) before tax', () => {
    expect(tipFromDraft(emptyDraft())).toEqual({ tip: { kind: 'percent', percent: 0, base: 'preTax' }, percent: 0, error: null });
  });

  it('reads presets, custom %, and custom amounts', () => {
    const d = emptyDraft();
    expect(tipFromDraft({ ...d, tipChoice: '25', tipBase: 'postTax' }).tip).toEqual({ kind: 'percent', percent: 25, base: 'postTax' });
    expect(tipFromDraft({ ...d, tipChoice: 'customPercent', tipPercent: '22%' }).percent).toBe(22);
    expect(tipFromDraft({ ...d, tipChoice: 'customAmount', tipAmount: '$20' }).tip).toEqual({ kind: 'amount', cents: 2000 });
  });

  it('treats blank custom fields as no tip', () => {
    expect(tipFromDraft({ ...emptyDraft(), tipChoice: 'customPercent' }).percent).toBe(0);
    expect(tipFromDraft({ ...emptyDraft(), tipChoice: 'customAmount' }).tip).toEqual({ kind: 'amount', cents: 0 });
  });

  it('flags bad custom values', () => {
    expect(tipFromDraft({ ...emptyDraft(), tipChoice: 'customPercent', tipPercent: '17.5' }).error).toBe('Use a whole number from 0 to 100');
    expect(tipFromDraft({ ...emptyDraft(), tipChoice: 'customPercent', tipPercent: '120' }).error).not.toBeNull();
    expect(tipFromDraft({ ...emptyDraft(), tipChoice: 'customAmount', tipAmount: 'lots' }).error).toBe('Enter an amount like 20.00');
  });
});

describe('computeResults', () => {
  it('reproduces CALCULATIONS.md Example 1 at 18%', () => {
    const r = results(example1({ tipChoice: '18' }));
    expect(r.result.shares.map((s) => s.total)).toEqual([5154, 5611, 2139]);
    expect(r.result.total).toBe(12904);
    expect(r.sumOfTotals).toBe(12904);
    expect(r.tipBaseCents).toBe(9850);
  });

  it('tips after tax when asked', () => {
    const r = results(example1({ tipChoice: '18', tipBase: 'postTax' }));
    expect(r.result.tip).toBe(2004);
    expect(r.tipBaseCents).toBe(11131);
    expect(r.sumOfTotals).toBe(r.result.total);
  });

  it('uses a custom amount and ignores tip base for it', () => {
    const r = results(example1({ tipChoice: 'customAmount', tipAmount: '30', tipBase: 'postTax' }));
    expect(r.result.tip).toBe(3000);
    expect(r.sumOfTotals).toBe(9850 + 1281 + 3000);
  });

  it('gives a per-item breakdown that adds up to each subtotal', () => {
    const r = results(example1());
    expect(r.items[0]).toEqual([
      { itemId: expect.any(String), name: 'Burger', cents: 1500, ways: 1 },
      { itemId: expect.any(String), name: 'Nachos', cents: 434, ways: 3 },
      { itemId: expect.any(String), name: 'Wine', cents: 2000, ways: 2 },
    ]);
    r.result.shares.forEach((s, i) => expect(r.items[i]!.reduce((a, x) => a + x.cents, 0)).toBe(s.subtotal));
  });

  it('shows "Everything" as the only item when split evenly', () => {
    const r = results(example1({}, { splitEvenly: true }));
    expect(r.items.map((list) => list.map((x) => [x.name, x.ways]))).toEqual([[['Everything', 3]], [['Everything', 3]], [['Everything', 3]]]);
    expect(totals(example1({}, { splitEvenly: true })).reduce((a, b) => a + b)).toBe(12904);
  });
});

describe('summaryText', () => {
  it('lists each person and how the total is made up', () => {
    const d = example1();
    expect(summaryText(d, results(d))).toBe(
      [
        'Bill split — $129.04 total',
        '',
        '• Alice: $51.54',
        '• Bob: $56.11',
        '• Cara: $21.39',
        '',
        'Items $98.50 + tax $12.81 + tip $17.73 (18%)',
        'Split with DivvyIt · divvyit.ca',
      ].join('\n'),
    );
  });

  it('mentions discount, service charge, after-tax tips, and dollar tips', () => {
    const d = example1({ tipChoice: '20', tipBase: 'postTax' }, { discount: '10', serviceCharge: '5' });
    expect(summaryText(d, results(d))).toContain('Items $98.50 + discount −$10.00 + tax $12.81 + service $5.00 + tip $20.26 (20% after tax)');
    const d2 = example1({ tipChoice: 'customAmount', tipAmount: '15' });
    expect(summaryText(d2, results(d2))).toContain('+ tip $15.00\n');
  });

  it('leaves out a $0 tip', () => {
    const d = example1({ tipChoice: 'customAmount', tipAmount: '0' });
    expect(summaryText(d, results(d))).toContain('Items $98.50 + tax $12.81\n');
  });
});

describe('personSlipText', () => {
  it("lists one person's items, tax and tip, adding up to their total", () => {
    const d = example1();
    expect(personSlipText(d, results(d), 0)).toBe(
      [
        'Alice owes $51.54',
        '',
        '• Burger: $15.00',
        '• Nachos (split 3 ways): $4.34',
        '• Wine (split 2 ways): $20.00',
        '• Tax: $5.12',
        '• Tip: $7.08',
        '',
        'Bill total $129.04 · Split with DivvyIt · divvyit.ca',
      ].join('\n'),
    );
  });

  it('includes discount and service charge shares when there are any', () => {
    const d = example1({}, { discount: '10', serviceCharge: '5' });
    const r = results(d);
    const text = personSlipText(d, r, 1);
    expect(text).toMatch(/^Bob owes \$/);
    expect(text).toContain('• Discount: −$');
    expect(text).toContain('• Service charge: $');
  });

  it('returns an empty string for an unknown index', () => {
    const d = example1();
    expect(personSlipText(d, results(d), 9)).toBe('');
  });
});
