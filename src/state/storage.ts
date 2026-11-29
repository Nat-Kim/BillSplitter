import { emptyDraft, normalize, PALETTE_SIZE, type BillDraft, type DraftItem, type DraftPerson, type TipChoice } from './billDraft';

const TIP_CHOICES: TipChoice[] = ['15', '18', '20', '25', 'customPercent', 'customAmount'];

export const DRAFT_KEY = 'splitit:bill:v1';
export const THEME_KEY = 'splitit:theme';

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** localStorage, or null if unavailable (some private modes throw on access). */
export function browserStorage(): KV | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

const isStr = (v: unknown): v is string => typeof v === 'string';

function isItem(v: unknown): v is DraftItem {
  const o = v as DraftItem;
  return !!o && typeof o === 'object' && isStr(o.id) && isStr(o.name) && isStr(o.price);
}

function isPerson(v: unknown): v is DraftPerson {
  const o = v as DraftPerson;
  return !!o && typeof o === 'object' && isStr(o.id) && isStr(o.name) && o.name.trim() !== '';
}

/** Keep only people that look valid and have unique ids; fix up colors. */
function loadPeople(v: unknown): DraftPerson[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.filter(isPerson).flatMap((p, i) => {
    if (seen.has(p.id)) return [];
    seen.add(p.id);
    const color = Number.isInteger(p.color) && p.color >= 0 && p.color < PALETTE_SIZE ? p.color : i % PALETTE_SIZE;
    return [{ id: p.id, name: p.name, color }];
  });
}

/** Keep assignments for known items, listing only known people. */
function loadAssignments(v: unknown, itemIds: Set<string>, personIds: Set<string>): Record<string, string[]> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string[]> = {};
  for (const [itemId, ids] of Object.entries(v as Record<string, unknown>)) {
    if (!itemIds.has(itemId) || !Array.isArray(ids)) continue;
    out[itemId] = [...new Set(ids.filter((id): id is string => isStr(id) && personIds.has(id)))];
  }
  return out;
}

/** Load the saved draft; anything missing, corrupt, or from another version → empty bill. */
export function loadDraft(store: KV | null = browserStorage()): BillDraft {
  try {
    const raw = store?.getItem(DRAFT_KEY);
    if (!raw) return emptyDraft();
    const d = JSON.parse(raw) as Partial<BillDraft>;
    if (d.version !== 1 || !Array.isArray(d.items) || !d.items.every(isItem)) return emptyDraft();
    const ids = new Set(d.items.map((i) => i.id));
    if (ids.size !== d.items.length) return emptyDraft();
    const people = loadPeople(d.people);
    return normalize({
      version: 1,
      items: d.items.map(({ id, name, price }) => ({ id, name, price })),
      tax: isStr(d.tax) ? d.tax : '',
      taxMode: d.taxMode === 'percent' ? 'percent' : 'amount',
      taxPercent: isStr(d.taxPercent) ? d.taxPercent : '',
      serviceCharge: isStr(d.serviceCharge) ? d.serviceCharge : '',
      discount: isStr(d.discount) ? d.discount : '',
      receiptSubtotal: isStr(d.receiptSubtotal) ? d.receiptSubtotal : '',
      people,
      assignments: loadAssignments(d.assignments, ids, new Set(people.map((p) => p.id))),
      splitEvenly: d.splitEvenly === true,
      tipChoice: TIP_CHOICES.includes(d.tipChoice as TipChoice) ? (d.tipChoice as TipChoice) : '18',
      tipPercent: isStr(d.tipPercent) ? d.tipPercent : '',
      tipAmount: isStr(d.tipAmount) ? d.tipAmount : '',
      tipBase: d.tipBase === 'postTax' ? 'postTax' : 'preTax',
      step: d.step === 2 || d.step === 3 ? d.step : 1,
    });
  } catch {
    return emptyDraft();
  }
}

/** Save the draft. Returns false if storage is full or unavailable. */
export function saveDraft(draft: BillDraft, store: KV | null = browserStorage()): boolean {
  if (!store) return false;
  try {
    store.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export type ThemePref = 'light' | 'dark' | null;

export function loadTheme(store: KV | null = browserStorage()): ThemePref {
  try {
    const t = store?.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: ThemePref, store: KV | null = browserStorage()): void {
  try {
    if (theme) store?.setItem(THEME_KEY, theme);
    else store?.removeItem(THEME_KEY);
  } catch {
    // ignore — theme just won't persist
  }
}
