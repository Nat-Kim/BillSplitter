import { describe, expect, it } from 'vitest';
import { splitBill } from '../lib/money';
import {
  billLines,
  draftToBill,
  initials,
  shareText,
  summarizeAssignments,
  validatePersonName,
} from './assign';
import { draftReducer, emptyDraft, MAX_PEOPLE, summarize, type BillDraft, type DraftAction } from './billDraft';

/** Build a draft: items as [name, price], people by name, then who-had-what by name. */
function build(opts: {
  items: [string, string][];
  people?: string[];
  had?: Record<string, string[]>; // item name → person names
  charges?: Partial<Pick<BillDraft, 'tax' | 'serviceCharge' | 'discount'>>;
  splitEvenly?: boolean;
}): BillDraft {
  let d = emptyDraft();
  const run = (a: DraftAction) => (d = draftReducer(d, a));
  for (const [name, price] of opts.items) {
    run({ type: 'updateItem', id: d.items[d.items.length - 1]!.id, patch: { name, price } });
  }
  for (const name of opts.people ?? []) run({ type: 'addPerson', name });
  for (const [itemName, names] of Object.entries(opts.had ?? {})) {
    const item = d.items.find((i) => i.name === itemName)!;
    for (const n of names) run({ type: 'toggleAssignee', itemId: item.id, personId: pid(d, n) });
  }
  for (const [field, value] of Object.entries(opts.charges ?? {})) {
    run({ type: 'setCharge', field: field as 'tax', value: value! });
  }
  if (opts.splitEvenly) run({ type: 'setSplitEvenly', on: true });
  return d;
}
const pid = (d: BillDraft, name: string) => d.people.find((p) => p.name === name)!.id;
const iid = (d: BillDraft, name: string) => d.items.find((i) => i.name === name)!.id;
const assign = (d: BillDraft) => summarizeAssignments(d, summarize(d));
const byName = (d: BillDraft, rec: Record<string, number>) =>
  Object.fromEntries(d.people.map((p) => [p.name, rec[p.id]]));

describe('people actions', () => {
  it('adds people with trimmed names and distinct colors', () => {
    const d = build({ items: [], people: ['  Ana   Lee ', 'Bo', 'Cy'] });
    expect(d.people.map((p) => p.name)).toEqual(['Ana Lee', 'Bo', 'Cy']);
    expect(d.people.map((p) => p.color)).toEqual([0, 1, 2]);
  });

  it('ignores blank names and stops at the max', () => {
    let d = build({ items: [], people: ['', '   '] });
    expect(d.people).toHaveLength(0);
    for (let i = 0; i < MAX_PEOPLE + 3; i++) d = draftReducer(d, { type: 'addPerson', name: `P${i}` });
    expect(d.people).toHaveLength(MAX_PEOPLE);
  });

  it('reuses a freed color', () => {
    let d = build({ items: [], people: ['A', 'B', 'C'] });
    d = draftReducer(d, { type: 'removePerson', id: pid(d, 'B') });
    d = draftReducer(d, { type: 'addPerson', name: 'D' });
    expect(d.people.find((p) => p.name === 'D')!.color).toBe(1);
  });

  it('renames, but not to blank', () => {
    let d = build({ items: [], people: ['Al'] });
    d = draftReducer(d, { type: 'renamePerson', id: pid(d, 'Al'), name: ' Alice ' });
    expect(d.people[0]!.name).toBe('Alice');
    d = draftReducer(d, { type: 'renamePerson', id: d.people[0]!.id, name: '  ' });
    expect(d.people[0]!.name).toBe('Alice');
  });

  it('removing a person unassigns them; restoring puts everything back', () => {
    let d = build({ items: [['Wine', '40'], ['Fries', '6']], people: ['A', 'B'], had: { Wine: ['A', 'B'], Fries: ['B'] } });
    const b = d.people[1]!;
    d = draftReducer(d, { type: 'removePerson', id: b.id });
    expect(d.assignments[iid(d, 'Wine')]).toEqual([pid(d, 'A')]);
    expect(d.assignments[iid(d, 'Fries')]).toEqual([]);
    expect(assign(d).blocker).toBe('Add 1 more person');

    d = draftReducer(d, { type: 'restorePerson', person: b, index: 1, itemIds: [iid(d, 'Wine'), iid(d, 'Fries')] });
    expect(d.people.map((p) => p.name)).toEqual(['A', 'B']);
    expect(assign(d).canContinue).toBe(true);
  });
});

describe('assigning items', () => {
  it('toggles a person on and off an item', () => {
    let d = build({ items: [['Pie', '6']], people: ['A', 'B'] });
    const item = iid(d, 'Pie');
    d = draftReducer(d, { type: 'toggleAssignee', itemId: item, personId: pid(d, 'A') });
    expect(d.assignments[item]).toEqual([pid(d, 'A')]);
    d = draftReducer(d, { type: 'toggleAssignee', itemId: item, personId: pid(d, 'A') });
    expect(d.assignments[item]).toEqual([]);
  });

  it('"Everyone" assigns all people, and can clear them', () => {
    let d = build({ items: [['Pie', '6']], people: ['A', 'B', 'C'] });
    d = draftReducer(d, { type: 'setEveryone', itemId: iid(d, 'Pie'), on: true });
    expect(assign(d).lines[0]!.assignedTo).toEqual(d.people.map((p) => p.id));
    d = draftReducer(d, { type: 'setEveryone', itemId: iid(d, 'Pie'), on: false });
    expect(assign(d).lines[0]!.needsSomeone).toBe(true);
  });

  it('lists assignees in people order, whatever order they were tapped', () => {
    const d = build({ items: [['Pie', '6']], people: ['A', 'B', 'C'], had: { Pie: ['C', 'A'] } });
    expect(assign(d).lines[0]!.assignedTo).toEqual([pid(d, 'A'), pid(d, 'C')]);
  });

  it('labels unnamed items like step 1 and skips invalid prices', () => {
    const d = build({ items: [['Soup', '5'], ['', '3'], ['Bad', '1.234'], ['', '2']] });
    expect(billLines(d, summarize(d)).map((l) => l.label)).toEqual(['Soup', 'Item 2', 'Item 4']);
  });

  it('flags unassigned items and counts them', () => {
    const d = build({ items: [['A1', '5'], ['A2', '5'], ['A3', '5']], people: ['X', 'Y'], had: { A2: ['X'] } });
    const s = assign(d);
    expect(s.lines.map((l) => l.needsSomeone)).toEqual([true, false, true]);
    expect(s.unassignedCount).toBe(2);
    expect(s.blocker).toBe('2 items need someone');
    expect(s.canContinue).toBe(false);
    expect(s.beforeTip).toBeNull();
  });

  it("doesn't require anyone for a $0 item", () => {
    const d = build({ items: [['Pie', '6'], ['Water', '0']], people: ['A', 'B'], had: { Pie: ['A'] } });
    const s = assign(d);
    expect(s.canContinue).toBe(true);
    expect(byName(d, s.subtotals)).toEqual({ A: 600, B: 0 });
  });

  it('gives live subtotals while assignment is in progress', () => {
    const d = build({ items: [['Nachos', '13'], ['Wine', '40']], people: ['A', 'B', 'C'], had: { Nachos: ['A', 'B', 'C'] } });
    expect(byName(d, assign(d).subtotals)).toEqual({ A: 434, B: 433, C: 433 });
  });

  it('needs the bill to be valid and at least 2 people', () => {
    expect(assign(build({ items: [] })).blocker).toBe('Finish the bill first');
    expect(assign(build({ items: [['Pie', '6']] })).blocker).toBe('Add at least 2 people');
    expect(assign(build({ items: [['Pie', '6']], people: ['A'] })).blocker).toBe('Add 1 more person');
  });
});

describe('connected to the calculation module', () => {
  const example1 = () =>
    build({
      items: [['Burger', '15.00'], ['Pasta', '18.50'], ['Salad', '12.00'], ['Nachos', '$13'], ['Wine', '40']],
      people: ['Alice', 'Bob', 'Cara'],
      had: { Burger: ['Alice'], Pasta: ['Bob'], Salad: ['Cara'], Nachos: ['Cara', 'Bob', 'Alice'], Wine: ['Bob', 'Alice'] },
      charges: { tax: '12.81' },
    });

  it('reproduces CALCULATIONS.md Example 1 exactly from the draft', () => {
    const d = example1();
    const result = splitBill(draftToBill(d, summarize(d), { kind: 'percent', percent: 18 }));
    expect(result.shares.map((s) => s.total)).toEqual([5154, 5611, 2139]);
    expect(result.total).toBe(12904);
  });

  it('shows totals before tip once everything is assigned', () => {
    const d = example1();
    const s = assign(d);
    expect(s.canContinue).toBe(true);
    // subtotal + tax, no tip: 3934+512, 4283+557, 1633+212
    expect(s.beforeTip!.shares.map((x) => x.total)).toEqual([4446, 4840, 1845]);
    expect(s.beforeTip!.total).toBe(9850 + 1281);
  });

  it('carries discount and service charge through', () => {
    const d = build({
      items: [['Curry', '30'], ['Noodles', '20']],
      people: ['Hana', 'Ivan'],
      had: { Curry: ['Hana'], Noodles: ['Ivan'] },
      charges: { discount: '10', tax: '5.20', serviceCharge: '4' },
    });
    const s = assign(d).beforeTip!;
    expect(s.shares.map((x) => [x.discount, x.tax, x.serviceCharge])).toEqual([[600, 312, 240], [400, 208, 160]]);
    expect(s.total).toBe(5000 - 1000 + 520 + 400);
  });
});

describe('"Just split evenly"', () => {
  it('needs no assignments and splits the whole subtotal as one amount', () => {
    const items: [string, string][] = Array.from({ length: 5 }, (_, i) => [`I${i}`, '1.00']);
    const d = build({ items, people: ['A', 'B', 'C'], splitEvenly: true });
    const s = assign(d);
    expect(s.canContinue).toBe(true);
    expect(s.lines.every((l) => l.assignedTo.length === 3 && !l.needsSomeone)).toBe(true);
    // One shared $5.00, not five shared $1.00s (which would give 170/165/165).
    expect(byName(d, s.subtotals)).toEqual({ A: 167, B: 167, C: 166 });
  });

  it('keeps manual assignments for when it is turned off again', () => {
    let d = build({ items: [['Pie', '6'], ['Tea', '3']], people: ['A', 'B'], had: { Pie: ['A'] }, splitEvenly: true });
    expect(assign(d).canContinue).toBe(true);
    d = draftReducer(d, { type: 'setSplitEvenly', on: false });
    const s = assign(d);
    expect(s.lines[0]!.assignedTo).toEqual([pid(d, 'A')]);
    expect(s.blocker).toBe('1 item needs someone');
  });

  it('applies tax and tip evenly too', () => {
    const d = build({ items: [['Pizza', '60'], ['Drinks', '40']], people: ['A', 'B', 'C', 'D'], charges: { tax: '13' }, splitEvenly: true });
    const r = splitBill(draftToBill(d, summarize(d), { kind: 'percent', percent: 15 }));
    expect(r.shares.map((s) => s.total)).toEqual([3200, 3200, 3200, 3200]); // Example 2
  });
});

describe('validatePersonName', () => {
  const d = build({ items: [], people: ['Alice', 'Bob'] });
  it('requires a name', () => expect(validatePersonName(d, '  ')).toBe('Enter a name'));
  it('rejects duplicates, ignoring case and spaces', () =>
    expect(validatePersonName(d, ' alice ')).toBe('Alice is already added'));
  it('lets a person keep their own name on rename', () =>
    expect(validatePersonName(d, 'ALICE', pid(d, 'Alice'))).toBeNull());
  it('accepts a new name', () => expect(validatePersonName(d, 'Cara')).toBeNull());
  it('stops at the max', () => {
    let full = d;
    for (let i = 0; i < MAX_PEOPLE; i++) full = draftReducer(full, { type: 'addPerson', name: `P${i}` });
    expect(validatePersonName(full, 'Zed')).toBe(`Up to ${MAX_PEOPLE} people`);
  });
});

describe('display helpers', () => {
  it('shareText', () => {
    expect(shareText(1500, 2)).toBe('$7.50 each');
    expect(shareText(1300, 3)).toBe('$4.34 / $4.33');
    expect(shareText(1500, 1)).toBe('$15.00');
    expect(shareText(1500, 0)).toBe('');
  });

  it('initials', () => {
    expect(initials('Ana Lee')).toBe('AL');
    expect(initials('bob')).toBe('B');
    expect(initials('Mary Jo Smith')).toBe('MS');
    expect(initials('Émile')).toBe('É');
  });
});
