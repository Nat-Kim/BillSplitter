// The whole bill being built: items and charges as typed (raw strings, so half-typed
// values like "12." survive), plus people and who had what. Money is only ever turned
// into cents via parseCents.
import { MAX_BILL_CENTS, MAX_ITEM_CENTS, parseCents, parsePercent, taxFromPercent, type TipBase } from '../lib/money';

export interface DraftItem {
  id: string;
  name: string;
  price: string; // as typed
}

export interface DraftPerson {
  id: string;
  name: string;
  /** Index into the avatar palette; stays put when others are removed. */
  color: number;
}

export type ChargeField = 'tax' | 'taxPercent' | 'serviceCharge' | 'discount' | 'receiptSubtotal';
export type TaxMode = 'amount' | 'percent';
export type TipChoice = '0' | '15' | '18' | '20' | '25' | 'customPercent' | 'customAmount';
export type TipFields = Pick<BillDraft, 'tipChoice' | 'tipPercent' | 'tipAmount' | 'tipBase'>;
export type Step = 1 | 2 | 3;

export const MAX_PEOPLE = 20;
export const MIN_PEOPLE = 2;
export const MAX_NAME_LENGTH = 24;
export const PALETTE_SIZE = 8;

export interface BillDraft {
  version: 1;
  items: DraftItem[];
  tax: string;
  /** "amount": tax as printed on the receipt; "percent": computed from taxPercent. */
  taxMode: TaxMode;
  taxPercent: string; // as typed, e.g. "13" or "14.975"
  serviceCharge: string;
  discount: string;
  /** Optional: the subtotal printed on the receipt, used only as a cross-check. */
  receiptSubtotal: string;
  people: DraftPerson[];
  /** item id → person ids who had it. Kept for deleted items so Undo can restore them. */
  assignments: Record<string, string[]>;
  /** "Just split evenly": ignore assignments, everyone shares the whole bill. */
  splitEvenly: boolean;
  tipChoice: TipChoice;
  tipPercent: string; // custom %, as typed
  tipAmount: string; // custom $, as typed
  tipBase: TipBase;
  step: Step;
}

export type DraftAction =
  | { type: 'updateItem'; id: string; patch: Partial<Pick<DraftItem, 'name' | 'price'>> }
  | { type: 'removeItem'; id: string }
  | { type: 'restoreItem'; item: DraftItem; index: number }
  | { type: 'setCharge'; field: ChargeField; value: string }
  | { type: 'setTaxMode'; mode: TaxMode }
  | { type: 'addPerson'; name: string }
  | { type: 'renamePerson'; id: string; name: string }
  | { type: 'removePerson'; id: string }
  | { type: 'restorePerson'; person: DraftPerson; index: number; itemIds: string[] }
  | { type: 'toggleAssignee'; itemId: string; personId: string }
  | { type: 'setEveryone'; itemId: string; on: boolean }
  | { type: 'setSplitEvenly'; on: boolean }
  | { type: 'setStep'; step: Step }
  | { type: 'setTip'; patch: Partial<TipFields> }
  /** Swap in a whole draft: a scanned receipt (see scan.ts), or the old one on Undo. */
  | { type: 'replaceDraft'; draft: BillDraft }
  | { type: 'reset' };

let counter = 0;
/** Unique id. Not crypto.randomUUID: that's missing on plain-http LAN dev URLs. */
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const blankItem = (): DraftItem => ({ id: newId(), name: '', price: '' });

export const isBlank = (item: DraftItem) => item.name.trim() === '' && item.price.trim() === '';

export function emptyDraft(): BillDraft {
  return {
    version: 1,
    items: [blankItem()],
    tax: '',
    taxMode: 'amount',
    taxPercent: '',
    serviceCharge: '',
    discount: '',
    receiptSubtotal: '',
    people: [],
    assignments: {},
    splitEvenly: false,
    tipChoice: '0',
    tipPercent: '',
    tipAmount: '',
    tipBase: 'preTax',
    step: 1,
  };
}

/** The list always ends with exactly one blank "add item" row. */
export function normalize(draft: BillDraft): BillDraft {
  const items = [...draft.items];
  while (items.length >= 2 && isBlank(items[items.length - 1]!) && isBlank(items[items.length - 2]!)) {
    items.pop();
  }
  if (items.length === 0 || !isBlank(items[items.length - 1]!)) items.push(blankItem());
  return { ...draft, items };
}

export function draftReducer(draft: BillDraft, action: DraftAction): BillDraft {
  switch (action.type) {
    case 'updateItem':
      return normalize({
        ...draft,
        items: draft.items.map((it) => (it.id === action.id ? { ...it, ...action.patch } : it)),
      });
    case 'removeItem':
      return normalize({ ...draft, items: draft.items.filter((it) => it.id !== action.id) });
    case 'restoreItem': {
      const items = [...draft.items];
      items.splice(Math.min(action.index, items.length), 0, action.item);
      return normalize({ ...draft, items });
    }
    case 'setCharge':
      return { ...draft, [action.field]: action.value };
    case 'setTaxMode':
      return { ...draft, taxMode: action.mode };
    case 'addPerson': {
      const name = cleanName(action.name);
      if (!name || draft.people.length >= MAX_PEOPLE) return draft;
      return { ...draft, people: [...draft.people, { id: newId(), name, color: nextColor(draft.people) }] };
    }
    case 'renamePerson': {
      const name = cleanName(action.name);
      if (!name) return draft;
      return { ...draft, people: draft.people.map((p) => (p.id === action.id ? { ...p, name } : p)) };
    }
    case 'removePerson': {
      const assignments: Record<string, string[]> = {};
      for (const [itemId, ids] of Object.entries(draft.assignments)) {
        assignments[itemId] = ids.filter((id) => id !== action.id);
      }
      return { ...draft, people: draft.people.filter((p) => p.id !== action.id), assignments };
    }
    case 'restorePerson': {
      if (draft.people.some((p) => p.id === action.person.id)) return draft;
      const people = [...draft.people];
      people.splice(Math.min(action.index, people.length), 0, action.person);
      const assignments = { ...draft.assignments };
      for (const itemId of action.itemIds) {
        assignments[itemId] = [...(assignments[itemId] ?? []), action.person.id];
      }
      return { ...draft, people, assignments };
    }
    case 'toggleAssignee': {
      const current = draft.assignments[action.itemId] ?? [];
      const next = current.includes(action.personId)
        ? current.filter((id) => id !== action.personId)
        : [...current, action.personId];
      return { ...draft, assignments: { ...draft.assignments, [action.itemId]: next } };
    }
    case 'setEveryone':
      return {
        ...draft,
        assignments: { ...draft.assignments, [action.itemId]: action.on ? draft.people.map((p) => p.id) : [] },
      };
    case 'setSplitEvenly':
      return { ...draft, splitEvenly: action.on };
    case 'setStep':
      return { ...draft, step: action.step };
    case 'setTip':
      return { ...draft, ...action.patch };
    case 'replaceDraft':
      return normalize(action.draft);
    case 'reset':
      return emptyDraft();
  }
}

/** Trim and collapse spaces; cap length. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
}

/** First palette color not in use (or the least-used one past 8 people). */
function nextColor(people: DraftPerson[]): number {
  const counts = Array.from({ length: PALETTE_SIZE }, (_, c) => people.filter((p) => p.color === c).length);
  return counts.indexOf(Math.min(...counts));
}

// ---- Derived values -------------------------------------------------------

export type FieldError = string | null;

export interface DraftSummary {
  /** Cents per item id (null if blank or invalid). */
  itemCents: Record<string, number | null>;
  itemErrors: Record<string, FieldError>;
  chargeErrors: Record<ChargeField, FieldError>;
  subtotal: number;
  tax: number;
  /** In percent mode: the rate (milli-percent) and the amount it applied to. Else null. */
  taxRate: number | null;
  taxBase: number;
  serviceCharge: number;
  discount: number;
  /** subtotal − discount + tax + service charge (before tip). */
  totalBeforeTip: number;
  /** Items that count: non-blank rows. */
  filledItemCount: number;
  hasPricedItem: boolean;
  /** Receipt subtotal minus our subtotal, or null if not entered/invalid. */
  receiptDifference: number | null;
  isValid: boolean;
}

const PRICE_HELP = 'Enter a price like 12.50';

function parseField(value: string, max: number, tooBig: string): { cents: number; error: FieldError } {
  if (value.trim() === '') return { cents: 0, error: null };
  const cents = parseCents(value, max);
  if (cents !== null) return { cents, error: null };
  // Friendlier messages for the common mistakes.
  if (parseCents(value, Number.MAX_SAFE_INTEGER) !== null) return { cents: 0, error: tooBig };
  if (/^\$?\s*\d+,\d{1,2}$/.test(value.trim())) return { cents: 0, error: 'Use a dot for cents, like 12.50' };
  return { cents: 0, error: PRICE_HELP };
}

export function summarize(draft: BillDraft): DraftSummary {
  const itemCents: Record<string, number | null> = {};
  const itemErrors: Record<string, FieldError> = {};
  let subtotal = 0;
  let filledItemCount = 0;
  let hasPricedItem = false;

  for (const item of draft.items) {
    if (isBlank(item)) {
      itemCents[item.id] = null;
      itemErrors[item.id] = null;
      continue;
    }
    filledItemCount += 1;
    if (item.price.trim() === '') {
      itemCents[item.id] = null;
      itemErrors[item.id] = 'Add a price';
      continue;
    }
    const { cents, error } = parseField(item.price, MAX_ITEM_CENTS, 'Max $10,000 per item');
    itemCents[item.id] = error ? null : cents;
    itemErrors[item.id] = error;
    if (!error) {
      subtotal += cents;
      if (cents > 0) hasPricedItem = true;
    }
  }

  const service = parseField(draft.serviceCharge, MAX_BILL_CENTS, 'That looks too high');
  const discount = parseField(draft.discount, MAX_BILL_CENTS, 'That looks too high');
  const receipt = parseField(draft.receiptSubtotal, MAX_BILL_CENTS, 'That looks too high');

  let discountError = discount.error;
  if (!discountError && discount.cents > subtotal) discountError = "Can't be more than the subtotal";
  const discountCents = discountError ? 0 : discount.cents;

  // Tax: typed amount, or a rate applied to the discounted subtotal (CALCULATIONS.md).
  const taxBase = subtotal - discountCents;
  let tax: { cents: number; error: FieldError };
  let taxRate: number | null = null;
  let taxPercentError: FieldError = null;
  if (draft.taxMode === 'percent') {
    const rate = draft.taxPercent.trim() === '' ? 0 : parsePercent(draft.taxPercent);
    if (rate === null) taxPercentError = 'Enter a rate like 13 or 14.975';
    taxRate = rate ?? 0;
    tax = { cents: taxFromPercent(taxBase, taxRate), error: null };
  } else {
    tax = parseField(draft.tax, MAX_BILL_CENTS, 'That looks too high');
  }

  const chargeErrors: Record<ChargeField, FieldError> = {
    tax: tax.error,
    taxPercent: taxPercentError,
    serviceCharge: service.error,
    discount: discountError,
    receiptSubtotal: receipt.error,
  };

  const receiptDifference =
    draft.receiptSubtotal.trim() !== '' && !receipt.error ? receipt.cents - subtotal : null;

  const isValid =
    Object.values(itemErrors).every((e) => e === null) && Object.values(chargeErrors).every((e) => e === null);

  return {
    itemCents,
    itemErrors,
    chargeErrors,
    subtotal,
    tax: tax.cents,
    taxRate,
    taxBase,
    serviceCharge: service.cents,
    discount: discountCents,
    totalBeforeTip: subtotal - discountCents + tax.cents + service.cents,
    filledItemCount,
    hasPricedItem,
    receiptDifference,
    isValid,
  };
}

/** Step 1 is complete: at least one item with a price > $0 and no errors. */
export const canContinue = (s: DraftSummary) => s.hasPricedItem && s.isValid;
