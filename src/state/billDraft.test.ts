import { describe, expect, it } from 'vitest';
import { canContinue, draftReducer, emptyDraft, summarize, type BillDraft } from './billDraft';

/** Build a draft from [name, price] pairs (a trailing blank row is added automatically). */
function draftWith(items: [string, string][], charges: Partial<BillDraft> = {}): BillDraft {
  let d = emptyDraft();
  for (const [name, price] of items) {
    const last = d.items[d.items.length - 1]!;
    d = draftReducer(d, { type: 'updateItem', id: last.id, patch: { name, price } });
  }
  return { ...d, ...charges };
}

describe('draftReducer', () => {
  it('starts with one blank row', () => {
    const d = emptyDraft();
    expect(d.items).toHaveLength(1);
    expect(d.items[0]).toMatchObject({ name: '', price: '' });
  });

  it('typing in the blank row adds a new blank row after it', () => {
    let d = emptyDraft();
    const first = d.items[0]!.id;
    d = draftReducer(d, { type: 'updateItem', id: first, patch: { name: 'Burger' } });
    expect(d.items).toHaveLength(2);
    expect(d.items[0]).toMatchObject({ id: first, name: 'Burger' });
    expect(d.items[1]).toMatchObject({ name: '', price: '' });
  });

  it('clearing the last filled row keeps it and drops the extra blank row', () => {
    let d = draftWith([['Burger', '15']]);
    const id = d.items[0]!.id;
    d = draftReducer(d, { type: 'updateItem', id, patch: { name: '', price: '' } });
    expect(d.items.map((i) => i.id)).toEqual([id]);
  });

  it('edits an item', () => {
    let d = draftWith([['Burger', '15']]);
    d = draftReducer(d, { type: 'updateItem', id: d.items[0]!.id, patch: { price: '16.50' } });
    expect(d.items[0]).toMatchObject({ name: 'Burger', price: '16.50' });
  });

  it('removes an item and can restore it at the same position', () => {
    let d = draftWith([['A', '1'], ['B', '2'], ['C', '3']]);
    const b = d.items[1]!;
    d = draftReducer(d, { type: 'removeItem', id: b.id });
    expect(d.items.map((i) => i.name)).toEqual(['A', 'C', '']);
    d = draftReducer(d, { type: 'restoreItem', item: b, index: 1 });
    expect(d.items.map((i) => i.name)).toEqual(['A', 'B', 'C', '']);
  });

  it('removing the only item leaves a blank row', () => {
    let d = draftWith([['A', '1']]);
    d = draftReducer(d, { type: 'removeItem', id: d.items[0]!.id });
    expect(d.items).toHaveLength(1);
    expect(d.items[0]).toMatchObject({ name: '', price: '' });
  });

  it('sets charges and resets', () => {
    let d = draftReducer(emptyDraft(), { type: 'setCharge', field: 'tax', value: '5.20' });
    expect(d.tax).toBe('5.20');
    d = draftReducer(d, { type: 'reset' });
    expect(d).toMatchObject({ tax: '', items: [{ name: '', price: '' }] });
  });
});

describe('summarize', () => {
  it('adds up prices typed with "$" and commas', () => {
    const s = summarize(draftWith([['Wine', '$1,200.00'], ['Bread', '4.5'], ['Soup', '$7']]));
    expect(s.subtotal).toBe(121150);
    expect(s.filledItemCount).toBe(3);
    expect(canContinue(s)).toBe(true);
  });

  it('computes total before tip: subtotal − discount + tax + service charge', () => {
    const s = summarize(
      draftWith([['Curry', '30'], ['Noodles', '20']], { discount: '10', tax: '5.20', serviceCharge: '$8.01' }),
    );
    expect(s).toMatchObject({ subtotal: 5000, discount: 1000, tax: 520, serviceCharge: 801, totalBeforeTip: 5321 });
  });

  it('flags a bad price but keeps adding the good ones', () => {
    const d = draftWith([['A', '12'], ['B', '12,50'], ['C', 'abc']]);
    const s = summarize(d);
    expect(s.subtotal).toBe(1200);
    expect(s.itemErrors[d.items[1]!.id]).toBe('Use a dot for cents, like 12.50');
    expect(s.itemErrors[d.items[2]!.id]).toBe('Enter a price like 12.50');
    expect(canContinue(s)).toBe(false);
  });

  it('flags an item that has a name but no price', () => {
    const d = draftWith([['Burger', '']]);
    expect(summarize(d).itemErrors[d.items[0]!.id]).toBe('Add a price');
  });

  it('flags prices over $10,000 with a specific message', () => {
    const d = draftWith([['Yacht', '10,000.01']]);
    expect(summarize(d).itemErrors[d.items[0]!.id]).toBe('Max $10,000 per item');
  });

  it('ignores blank rows', () => {
    const d = draftWith([['A', '5']]);
    const s = summarize(d);
    expect(s.filledItemCount).toBe(1);
    expect(Object.values(s.itemErrors).every((e) => e === null)).toBe(true);
  });

  it('allows a price-only item (name is optional)', () => {
    expect(canContinue(summarize(draftWith([['', '9.99']])))).toBe(true);
  });

  it('needs at least one item over $0 to continue', () => {
    expect(canContinue(summarize(emptyDraft()))).toBe(false);
    expect(canContinue(summarize(draftWith([['Water', '0']])))).toBe(false);
    expect(canContinue(summarize(draftWith([['Water', '0'], ['Pie', '6']])))).toBe(true);
  });

  it('rejects a discount bigger than the subtotal and leaves it out of the total', () => {
    const s = summarize(draftWith([['A', '10']], { discount: '15' }));
    expect(s.chargeErrors.discount).toBe("Can't be more than the subtotal");
    expect(s.totalBeforeTip).toBe(1000);
    expect(canContinue(s)).toBe(false);
  });

  it('flags invalid tax and service charge', () => {
    const s = summarize(draftWith([['A', '10']], { tax: '-1', serviceCharge: '1.234' }));
    expect(s.chargeErrors.tax).not.toBeNull();
    expect(s.chargeErrors.serviceCharge).not.toBeNull();
    expect(canContinue(s)).toBe(false);
  });

  it('compares against the receipt subtotal', () => {
    expect(summarize(draftWith([['A', '10'], ['B', '5']], { receiptSubtotal: '15.00' })).receiptDifference).toBe(0);
    expect(summarize(draftWith([['A', '10']], { receiptSubtotal: '$12.50' })).receiptDifference).toBe(250);
    expect(summarize(draftWith([['A', '10']], { receiptSubtotal: '8' })).receiptDifference).toBe(-200);
    expect(summarize(draftWith([['A', '10']])).receiptDifference).toBeNull();
  });

  it('a receipt-subtotal mismatch is a warning, not a blocker', () => {
    expect(canContinue(summarize(draftWith([['A', '10']], { receiptSubtotal: '12' })))).toBe(true);
  });
});

describe('tax as a percentage', () => {
  const pct = (rate: string, charges: Partial<BillDraft> = {}) =>
    summarize({ ...draftWith([['Curry', '30'], ['Noodles', '20']], charges), taxMode: 'percent', taxPercent: rate });

  it('applies the rate to the subtotal, rounding half up', () => {
    const s = summarize({ ...draftWith([['A', '98.50']]), taxMode: 'percent', taxPercent: '13' });
    expect(s).toMatchObject({ tax: 1281, taxRate: 13000, taxBase: 9850 }); // 12.805 → 12.81
  });

  it('applies the rate after the discount', () => {
    expect(pct('13', { discount: '10' })).toMatchObject({ taxBase: 4000, tax: 520, totalBeforeTip: 4520 });
  });

  it('accepts three decimals (Québec 14.975%)', () => {
    expect(pct('14.975').tax).toBe(749); // 7.4875 → 7.49
  });

  it('ignores the typed amount while in percent mode, and vice versa', () => {
    expect(pct('5', { tax: '99' }).tax).toBe(250);
    const amount = summarize({ ...draftWith([['A', '50']], { tax: '6.50' }), taxPercent: '13' });
    expect(amount).toMatchObject({ tax: 650, taxRate: null });
  });

  it('treats a blank rate as no tax', () => {
    expect(pct('')).toMatchObject({ tax: 0, taxRate: 0 });
    expect(canContinue(pct(''))).toBe(true);
  });

  it('flags a bad rate and blocks Next', () => {
    const s = pct('13,5');
    expect(s.chargeErrors.taxPercent).toBe('Enter a rate like 13 or 14.975');
    expect(s.tax).toBe(0);
    expect(canContinue(s)).toBe(false);
  });

  it('switches mode via the reducer', () => {
    const d = draftReducer(emptyDraft(), { type: 'setTaxMode', mode: 'percent' });
    expect(d.taxMode).toBe('percent');
    expect(draftReducer(d, { type: 'setTaxMode', mode: 'amount' }).taxMode).toBe('amount');
  });
});
