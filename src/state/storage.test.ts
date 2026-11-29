import { describe, expect, it } from 'vitest';
import { draftReducer, emptyDraft } from './billDraft';
import { DRAFT_KEY, loadDraft, loadTheme, saveDraft, saveTheme, THEME_KEY } from './storage';

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('draft storage', () => {
  it('round-trips a draft', () => {
    const store = memoryStore();
    let d = emptyDraft();
    d = draftReducer(d, { type: 'updateItem', id: d.items[0]!.id, patch: { name: 'Pho', price: '14.5' } });
    d = draftReducer(d, { type: 'setCharge', field: 'tax', value: '1.89' });
    expect(saveDraft(d, store)).toBe(true);
    expect(loadDraft(store)).toEqual(d);
  });

  it('returns an empty draft when nothing is saved', () => {
    expect(loadDraft(memoryStore()).items).toHaveLength(1);
  });

  it.each([
    ['not JSON', '{oops'],
    ['wrong version', JSON.stringify({ version: 2, items: [] })],
    ['items not an array', JSON.stringify({ version: 1, items: 'x' })],
    ['bad item', JSON.stringify({ version: 1, items: [{ id: 1, name: 'a', price: '1' }] })],
    ['duplicate ids', JSON.stringify({ version: 1, items: [{ id: 'a', name: '', price: '1' }, { id: 'a', name: '', price: '2' }] })],
    ['null', 'null'],
  ])('falls back to an empty draft on %s', (_, raw) => {
    const d = loadDraft(memoryStore({ [DRAFT_KEY]: raw }));
    expect(d.items).toHaveLength(1);
    expect(d.tax).toBe('');
  });

  it('fills in missing charge fields and adds the trailing blank row', () => {
    const raw = JSON.stringify({ version: 1, items: [{ id: 'a', name: 'Pie', price: '6' }] });
    const d = loadDraft(memoryStore({ [DRAFT_KEY]: raw }));
    expect(d.items).toHaveLength(2);
    expect(d).toMatchObject({ tax: '', serviceCharge: '', discount: '', receiptSubtotal: '' });
  });

  it('round-trips people, assignments, split-evenly and step', () => {
    const store = memoryStore();
    let d = emptyDraft();
    d = draftReducer(d, { type: 'updateItem', id: d.items[0]!.id, patch: { name: 'Pie', price: '6' } });
    d = draftReducer(d, { type: 'addPerson', name: 'Ana' });
    d = draftReducer(d, { type: 'addPerson', name: 'Bo' });
    d = draftReducer(d, { type: 'toggleAssignee', itemId: d.items[0]!.id, personId: d.people[1]!.id });
    d = draftReducer(d, { type: 'setSplitEvenly', on: true });
    d = draftReducer(d, { type: 'setStep', step: 2 });
    d = draftReducer(d, { type: 'setTaxMode', mode: 'percent' });
    d = draftReducer(d, { type: 'setCharge', field: 'taxPercent', value: '14.975' });
    saveDraft(d, store);
    expect(loadDraft(store)).toEqual(d);
  });

  it('cleans up junk people and assignments', () => {
    const raw = JSON.stringify({
      version: 1,
      items: [{ id: 'i1', name: 'Pie', price: '6' }],
      people: [{ id: 'p1', name: 'Ana', color: 99 }, { id: 'p1', name: 'Dup', color: 1 }, { id: 'p2', name: '  ' }, 'junk'],
      assignments: { i1: ['p1', 'ghost', 'p1', 7], gone: ['p1'] },
      splitEvenly: 'yes',
      step: 9,
    });
    const d = loadDraft(memoryStore({ [DRAFT_KEY]: raw }));
    expect(d.people).toEqual([{ id: 'p1', name: 'Ana', color: 0 }]);
    expect(d.assignments).toEqual({ i1: ['p1'] });
    expect(d.splitEvenly).toBe(false);
    expect(d.step).toBe(1);
  });

  it('loads a step-1-only draft saved before people existed', () => {
    const raw = JSON.stringify({ version: 1, items: [{ id: 'a', name: 'Pie', price: '6' }], tax: '1' });
    expect(loadDraft(memoryStore({ [DRAFT_KEY]: raw }))).toMatchObject({ people: [], assignments: {}, splitEvenly: false, step: 1, taxMode: 'amount', taxPercent: '' });
  });

  it('survives storage that throws or is unavailable', () => {
    const broken = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('quota'); },
      removeItem: () => { throw new Error('denied'); },
    };
    expect(loadDraft(broken).items).toHaveLength(1);
    expect(saveDraft(emptyDraft(), broken)).toBe(false);
    expect(saveDraft(emptyDraft(), null)).toBe(false);
    expect(loadTheme(broken)).toBeNull();
    expect(() => saveTheme('dark', broken)).not.toThrow();
  });
});

describe('theme storage', () => {
  it('saves, loads, and clears the theme', () => {
    const store = memoryStore();
    expect(loadTheme(store)).toBeNull();
    saveTheme('dark', store);
    expect(loadTheme(store)).toBe('dark');
    saveTheme(null, store);
    expect(store.data.has(THEME_KEY)).toBe(false);
  });

  it('ignores junk values', () => {
    expect(loadTheme(memoryStore({ [THEME_KEY]: 'purple' }))).toBeNull();
  });
});
