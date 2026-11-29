import { allocate, assertCents } from './allocate';

export interface Person {
  id: string;
  name: string;
}

export interface Item {
  id: string;
  name: string;
  priceCents: number;
  /** Person ids sharing this item. Order doesn't matter; the people list order is used. */
  assignedTo: string[];
}

/** What a percent tip is calculated on. Service charge is never tipped on. */
export type TipBase = 'preTax' | 'postTax';

export type Tip =
  | { kind: 'percent'; percent: number; base?: TipBase } // whole number, e.g. 18; base defaults to preTax
  | { kind: 'amount'; cents: number };

export interface Bill {
  people: Person[];
  items: Item[];
  discountCents: number;
  taxCents: number;
  /** Fixed service charge / auto-gratuity printed on the receipt. Split like tax. */
  serviceChargeCents: number;
  tip: Tip;
}

export interface PersonShare {
  personId: string;
  subtotal: number;
  discount: number;
  net: number;
  tax: number;
  serviceCharge: number;
  tip: number;
  total: number;
}

export interface SplitResult {
  shares: PersonShare[]; // same order as bill.people
  subtotal: number;
  discount: number;
  net: number;
  tax: number;
  serviceCharge: number;
  tip: number;
  total: number;
}

export type BillIssue =
  | { code: 'NO_PEOPLE' }
  | { code: 'DUPLICATE_PERSON'; personId: string }
  | { code: 'UNASSIGNED_ITEM'; itemId: string }
  | { code: 'UNKNOWN_PERSON'; itemId: string; personId: string }
  | { code: 'DUPLICATE_ASSIGNEE'; itemId: string; personId: string }
  | { code: 'INVALID_AMOUNT'; field: string }
  | { code: 'INVALID_TIP_PERCENT' }
  | { code: 'DISCOUNT_EXCEEDS_SUBTOTAL' };

export class BillError extends Error {
  constructor(public readonly issues: BillIssue[]) {
    super(`Invalid bill: ${issues.map((i) => i.code).join(', ')}`);
    this.name = 'BillError';
  }
}

const isCents = (n: number) => Number.isSafeInteger(n) && n >= 0;
export const MAX_TIP_PERCENT = 100;

/** Return every problem that would stop the bill from being split. Empty = OK. */
export function validateBill(bill: Bill): BillIssue[] {
  const issues: BillIssue[] = [];
  if (bill.people.length === 0) issues.push({ code: 'NO_PEOPLE' });

  const ids = new Set<string>();
  for (const p of bill.people) {
    if (ids.has(p.id)) issues.push({ code: 'DUPLICATE_PERSON', personId: p.id });
    ids.add(p.id);
  }

  let subtotal = 0;
  for (const item of bill.items) {
    if (!isCents(item.priceCents)) {
      issues.push({ code: 'INVALID_AMOUNT', field: `item:${item.id}` });
    } else {
      subtotal += item.priceCents;
    }
    if (item.assignedTo.length === 0) issues.push({ code: 'UNASSIGNED_ITEM', itemId: item.id });
    const seen = new Set<string>();
    for (const pid of item.assignedTo) {
      if (!ids.has(pid)) issues.push({ code: 'UNKNOWN_PERSON', itemId: item.id, personId: pid });
      if (seen.has(pid)) issues.push({ code: 'DUPLICATE_ASSIGNEE', itemId: item.id, personId: pid });
      seen.add(pid);
    }
  }

  if (!isCents(bill.discountCents)) issues.push({ code: 'INVALID_AMOUNT', field: 'discount' });
  else if (bill.discountCents > subtotal) issues.push({ code: 'DISCOUNT_EXCEEDS_SUBTOTAL' });
  if (!isCents(bill.taxCents)) issues.push({ code: 'INVALID_AMOUNT', field: 'tax' });
  if (!isCents(bill.serviceChargeCents)) issues.push({ code: 'INVALID_AMOUNT', field: 'serviceCharge' });

  if (bill.tip.kind === 'percent') {
    const p = bill.tip.percent;
    if (!Number.isInteger(p) || p < 0 || p > MAX_TIP_PERCENT) issues.push({ code: 'INVALID_TIP_PERCENT' });
  } else if (!isCents(bill.tip.cents)) {
    issues.push({ code: 'INVALID_AMOUNT', field: 'tip' });
  }
  return issues;
}

/** Percent tip on `base` cents, rounded half up: floor((base * pct + 50) / 100). */
export function tipFromPercent(base: number, percent: number): number {
  assertCents(base, 'tip base');
  return Math.floor((base * percent + 50) / 100);
}

/**
 * Weights for splitting tax and tip: each person's net. If everyone's net is 0
 * (e.g. a coupon covered the whole subtotal), fall back to pre-discount subtotals,
 * then to an even split, so tax/service/tip are never lost. See CALCULATIONS.md.
 */
function chargeWeights(net: number[], subtotal: number[]): number[] {
  if (net.some((n) => n > 0)) return net;
  if (subtotal.some((s) => s > 0)) return subtotal;
  return net.map(() => 1);
}

export interface ItemShare {
  itemId: string;
  name: string;
  /** This person's part of the item. */
  cents: number;
  /** How many people shared it. */
  ways: number;
}

/**
 * Step 1 of the split on its own: for each person (people-list order), their share of
 * every item they had. Items with no (known) assignees are skipped, so the UI can
 * show live numbers while assignment is still in progress.
 */
export function itemBreakdown(people: readonly Person[], items: readonly Item[]): ItemShare[][] {
  const index = new Map(people.map((p, i) => [p.id, i]));
  const out: ItemShare[][] = people.map(() => []);
  for (const item of items) {
    const assignees = [...new Set(item.assignedTo)]
      .map((id) => index.get(id))
      .filter((i): i is number => i !== undefined)
      .sort((a, b) => a - b);
    if (assignees.length === 0) continue;
    const parts = allocate(item.priceCents, assignees.map(() => 1));
    assignees.forEach((pi, k) =>
      out[pi]!.push({ itemId: item.id, name: item.name, cents: parts[k]!, ways: assignees.length }),
    );
  }
  return out;
}

/** Each person's item subtotal (the sum of their itemBreakdown). */
export function itemSubtotals(people: readonly Person[], items: readonly Item[]): number[] {
  return itemBreakdown(people, items).map((shares) => shares.reduce((a, s) => a + s.cents, 0));
}

/** Split a bill per CALCULATIONS.md. Throws BillError if validateBill finds issues. */
export function splitBill(bill: Bill): SplitResult {
  const issues = validateBill(bill);
  if (issues.length > 0) throw new BillError(issues);

  // 1. Item split: even among assignees, extra pennies to earlier people in the list.
  const subtotal = itemSubtotals(bill.people, bill.items);

  // 2. Discount, proportional to subtotal.
  const discount = allocate(bill.discountCents, subtotal);
  const net = subtotal.map((s, i) => s - discount[i]!);
  const netTotal = sum(net);

  // 3–4. Tax, service charge and tip, proportional to net.
  const tipBase = netTotal + (bill.tip.kind === 'percent' && bill.tip.base === 'postTax' ? bill.taxCents : 0);
  const tipTotal = bill.tip.kind === 'percent' ? tipFromPercent(tipBase, bill.tip.percent) : bill.tip.cents;
  const weights = chargeWeights(net, subtotal);
  const tax = allocate(bill.taxCents, weights);
  const service = allocate(bill.serviceChargeCents, weights);
  const tip = allocate(tipTotal, weights);

  const shares = bill.people.map((p, i) => ({
    personId: p.id,
    subtotal: subtotal[i]!,
    discount: discount[i]!,
    net: net[i]!,
    tax: tax[i]!,
    serviceCharge: service[i]!,
    tip: tip[i]!,
    total: net[i]! + tax[i]! + service[i]! + tip[i]!,
  }));

  const result: SplitResult = {
    shares,
    subtotal: sum(subtotal),
    discount: bill.discountCents,
    net: netTotal,
    tax: bill.taxCents,
    serviceCharge: bill.serviceChargeCents,
    tip: tipTotal,
    total: netTotal + bill.taxCents + bill.serviceChargeCents + tipTotal,
  };

  // Invariant: per-person totals always add up to the bill. Should be unreachable.
  if (sum(shares.map((s) => s.total)) !== result.total) {
    throw new Error('splitBill invariant violated: shares do not sum to bill total');
  }
  return result;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
