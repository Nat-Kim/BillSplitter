import { describe, expect, it } from 'vitest';
import { parseCents } from '../lib/money';
import { draftReducer, emptyDraft, summarize } from './billDraft';
import { applyScan, expandItem, MAX_EXPAND_QUANTITY, type ScanResult } from './scan';

/** A scan result with nothing in it; tests override what they need. */
function scan(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    readable: true,
    items: [],
    taxes: [],
    serviceCharge: '',
    discounts: [],
    tip: '',
    subtotal: '',
    total: '',
    ...overrides,
  };
}

const filled = (items: { name: string; price: string }[]) => items.filter((i) => i.name || i.price);
const prices = (items: { price: string }[]) => items.map((i) => i.price);

describe('CALCULATIONS.md examples', () => {
  it('Example 6 — scanned receipt (quantity lines and the total check)', () => {
    const scanned = scan({
      items: [
        { name: 'Taco', quantity: 3, lineTotal: '10.00' },
        { name: 'Beer', quantity: 1, lineTotal: '7.00' },
      ],
      taxes: ['0.85', '1.36'],
      subtotal: '17.00',
      total: '19.21',
    });
    const { draft, totalCheck } = applyScan(emptyDraft(), scanned);
    expect(filled(draft.items).map((i) => [i.name, i.price])).toEqual([
      ['Taco', '3.34'],
      ['Taco', '3.33'],
      ['Taco', '3.33'],
      ['Beer', '7.00'],
    ]);
    expect(draft.tax).toBe('2.21');
    expect(totalCheck).toEqual({ printed: 1921, scanned: 1921, matches: true });

    // A misread price ("7.00" read as "7.10") shows up against the printed total.
    const misread = applyScan(emptyDraft(), {
      ...scanned,
      items: [scanned.items[0]!, { name: 'Beer', quantity: 1, lineTotal: '7.10' }],
    });
    expect(misread.totalCheck).toEqual({ printed: 1921, scanned: 1931, matches: false });
  });
});

describe('expandItem', () => {
  it('keeps a single item as one row', () => {
    const rows = expandItem({ name: '  Margherita   pizza ', quantity: 1, lineTotal: '18.00' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Margherita pizza', price: '18.00' });
  });

  it('splits "2 × Beer $14.00" into two Beer rows of 7.00', () => {
    const rows = expandItem({ name: 'Beer', quantity: 2, lineTotal: '14.00' });
    expect(rows.map((r) => r.name)).toEqual(['Beer', 'Beer']);
    expect(prices(rows)).toEqual(['7.00', '7.00']);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
  });

  it('uneven splits still add up exactly to the line total (extra cent goes first)', () => {
    const rows = expandItem({ name: 'Taco', quantity: 3, lineTotal: '10.00' });
    expect(prices(rows)).toEqual(['3.34', '3.33', '3.33']);
    const sum = rows.reduce((s, r) => s + parseCents(r.price)!, 0);
    expect(sum).toBe(1000);
  });

  it(`keeps more than ${MAX_EXPAND_QUANTITY} units as one row with the count in the name`, () => {
    const rows = expandItem({ name: 'Wings', quantity: 12, lineTotal: '$24' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: '12× Wings', price: '24.00' });
  });

  it('keeps an unreadable price as printed so the normal price error shows', () => {
    const rows = expandItem({ name: 'Soup', quantity: 2, lineTotal: '8,50' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: '2× Soup', price: '8,50' });
  });

  it('treats a zero, fractional or missing quantity as one item', () => {
    expect(expandItem({ name: 'A', quantity: 0, lineTotal: '5' })).toHaveLength(1);
    expect(expandItem({ name: 'B', quantity: 1.5, lineTotal: '5' })[0]).toMatchObject({ name: 'B' });
  });
});

describe('applyScan', () => {
  const receipt = scan({
    items: [
      { name: 'Burger', quantity: 1, lineTotal: '16.00' },
      { name: 'Beer', quantity: 2, lineTotal: '14.00' },
    ],
    taxes: ['1.50', '2.40'], // e.g. GST + PST
    serviceCharge: '',
    discounts: ['5.00'],
    subtotal: '30.00',
    total: '28.90',
  });

  it('fills items, sums several tax lines, and sets discount and subtotal', () => {
    const { draft, warnings } = applyScan(emptyDraft(), receipt);
    expect(warnings).toEqual([]);
    expect(filled(draft.items).map((i) => [i.name, i.price])).toEqual([
      ['Burger', '16.00'],
      ['Beer', '7.00'],
      ['Beer', '7.00'],
    ]);
    expect(draft).toMatchObject({
      tax: '3.90',
      taxMode: 'amount',
      discount: '5.00',
      serviceCharge: '',
      receiptSubtotal: '30.00',
      step: 1,
    });
  });

  it('ends with the usual blank "add item" row and passes validation', () => {
    const { draft } = applyScan(emptyDraft(), receipt);
    expect(draft.items.at(-1)).toMatchObject({ name: '', price: '' });
    const s = summarize(draft);
    expect(s.isValid).toBe(true);
    expect(s.subtotal).toBe(3000);
  });

  it('matches the printed total: items − discount + tax + service', () => {
    const { totalCheck } = applyScan(emptyDraft(), receipt);
    expect(totalCheck).toEqual({ printed: 2890, scanned: 2890, matches: true });
  });

  it('flags a total that does not match (e.g. a misread item)', () => {
    const { totalCheck } = applyScan(emptyDraft(), { ...receipt, total: '29.90' });
    expect(totalCheck).toEqual({ printed: 2990, scanned: 2890, matches: false });
  });

  it('accepts a printed total that already includes a written tip', () => {
    const { totalCheck } = applyScan(emptyDraft(), { ...receipt, tip: '5.00', total: '33.90' });
    expect(totalCheck?.matches).toBe(true);
  });

  it('has no total check when no total was printed', () => {
    expect(applyScan(emptyDraft(), { ...receipt, total: '' }).totalCheck).toBeNull();
  });

  it('keeps people and tip settings, replaces items, clears assignments', () => {
    let d = emptyDraft();
    d = draftReducer(d, { type: 'addPerson', name: 'Ana' });
    d = draftReducer(d, { type: 'updateItem', id: d.items[0]!.id, patch: { name: 'Old', price: '9' } });
    d = draftReducer(d, { type: 'setEveryone', itemId: d.items[0]!.id, on: true });
    d = draftReducer(d, { type: 'setTip', patch: { tipChoice: '20' } });

    const { draft } = applyScan(d, receipt);
    expect(draft.people.map((p) => p.name)).toEqual(['Ana']);
    expect(draft.tipChoice).toBe('20');
    expect(draft.items.some((i) => i.name === 'Old')).toBe(false);
    expect(draft.assignments).toEqual({});
  });

  it('switches tax back to an amount even if the user had a % entered', () => {
    const d = { ...emptyDraft(), taxMode: 'percent' as const, taxPercent: '13' };
    const { draft } = applyScan(d, receipt);
    expect(draft).toMatchObject({ taxMode: 'amount', taxPercent: '', tax: '3.90' });
  });

  it('pre-fills a tip written on the receipt as a custom $ tip for step 3', () => {
    const d = draftReducer(emptyDraft(), { type: 'setTip', patch: { tipChoice: '20' } });
    const { draft, tipFromReceipt, warnings } = applyScan(d, { ...receipt, tip: '6' });
    expect(warnings).toEqual([]);
    expect(tipFromReceipt).toBe(600);
    expect(draft).toMatchObject({ tipChoice: 'customAmount', tipAmount: '6.00' });
  });

  it.each([
    ['no tip on the receipt', ''],
    ['a $0 tip line', '0.00'],
  ])('keeps the chosen tip when there is %s', (_label, tip) => {
    const d = draftReducer(emptyDraft(), { type: 'setTip', patch: { tipChoice: '20' } });
    const { draft, tipFromReceipt } = applyScan(d, { ...receipt, tip });
    expect(tipFromReceipt).toBeNull();
    expect(draft).toMatchObject({ tipChoice: '20', tipAmount: '' });
  });

  it('warns and keeps the chosen tip when the written tip is unreadable', () => {
    const d = draftReducer(emptyDraft(), { type: 'setTip', patch: { tipChoice: '15' } });
    const { draft, tipFromReceipt, warnings } = applyScan(d, { ...receipt, tip: '8,5O' });
    expect(warnings).toEqual(['unreadable-tip']);
    expect(tipFromReceipt).toBeNull();
    expect(draft.tipChoice).toBe('15');
  });

  it('Undo brings back the tip choice from before the scan', () => {
    const before = draftReducer(emptyDraft(), { type: 'setTip', patch: { tipChoice: '25' } });
    let d = draftReducer(before, { type: 'replaceDraft', draft: applyScan(before, { ...receipt, tip: '5' }).draft });
    expect(d.tipChoice).toBe('customAmount');
    d = draftReducer(d, { type: 'replaceDraft', draft: before });
    expect(d).toMatchObject({ tipChoice: '25', tipAmount: '' });
  });

  it('records a service charge', () => {
    const { draft } = applyScan(emptyDraft(), { ...receipt, serviceCharge: '4.50' });
    expect(draft.serviceCharge).toBe('4.50');
  });

  it('ignores blank entries in the tax and discount lists', () => {
    const { draft, warnings } = applyScan(emptyDraft(), { ...receipt, taxes: ['3.90', ''], discounts: [''] });
    expect(warnings).toEqual([]);
    expect(draft).toMatchObject({ tax: '3.90', discount: '' });
  });

  it('warns and leaves the field empty when a charge is unreadable', () => {
    const { draft, warnings, totalCheck } = applyScan(emptyDraft(), { ...receipt, taxes: ['1.50', 'abc'] });
    expect(warnings).toEqual(['unreadable-tax']);
    expect(draft.tax).toBe('');
    expect(totalCheck).toBeNull();
  });

  it('drops an unreadable printed subtotal instead of showing a bogus warning', () => {
    expect(applyScan(emptyDraft(), { ...receipt, subtotal: '3O.00' }).draft.receiptSubtotal).toBe('');
  });

  it('can be applied and undone through the reducer', () => {
    let d = draftReducer(emptyDraft(), { type: 'addPerson', name: 'Ana' });
    const before = d;
    d = draftReducer(d, { type: 'replaceDraft', draft: applyScan(d, receipt).draft });
    expect(filled(d.items)).toHaveLength(3);
    d = draftReducer(d, { type: 'replaceDraft', draft: before });
    expect(d).toEqual(before);
  });

  it('warns when nothing was found and leaves one blank row', () => {
    const { draft, warnings } = applyScan(emptyDraft(), scan());
    expect(warnings).toEqual(['no-items']);
    expect(draft.items).toHaveLength(1);
  });
});
