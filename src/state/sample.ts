// The example dinner shown on the landing page, run through the real split engine so
// every number on the page is one the calculator would produce.
import { splitBill, type Bill, type Item, type SplitResult } from '../lib/money';
import type { DraftPerson } from './billDraft';

export const SAMPLE_PEOPLE: DraftPerson[] = [
  { id: 'dcho', name: 'Dcho', color: 0 },
  { id: 'matt', name: 'Matt', color: 1 },
  { id: 'josh', name: 'Josh', color: 3 },
];

const everyone = SAMPLE_PEOPLE.map((p) => p.id);

export const SAMPLE_ITEMS: Item[] = [
  { id: 'pizza', name: 'Margherita pizza', priceCents: 1800, assignedTo: ['dcho', 'matt'] },
  { id: 'steak', name: 'Ribeye', priceCents: 3400, assignedTo: ['matt'] },
  { id: 'salad', name: 'Caesar salad', priceCents: 1250, assignedTo: ['josh'] },
  { id: 'bread', name: 'Garlic bread', priceCents: 700, assignedTo: everyone },
  { id: 'lemonade', name: 'Lemonade', priceCents: 450, assignedTo: ['josh'] },
];

const base: Omit<Bill, 'items'> = {
  people: SAMPLE_PEOPLE.map(({ id, name }) => ({ id, name })),
  discountCents: 0,
  taxCents: 988, // 13% of $76.00
  serviceChargeCents: 0,
  tip: { kind: 'percent', percent: 18, base: 'preTax' },
};

export interface SampleSplit {
  /** Split by who had what. */
  fair: SplitResult;
  /** The same bill, everything shared by everyone. */
  even: SplitResult;
  /** Per person (same order as SAMPLE_PEOPLE): even share minus fair share. Positive = overpays. */
  overpay: number[];
}

export function sampleSplit(): SampleSplit {
  const fair = splitBill({ ...base, items: SAMPLE_ITEMS });
  const even = splitBill({ ...base, items: SAMPLE_ITEMS.map((it) => ({ ...it, assignedTo: everyone })) });
  const overpay = fair.shares.map((s, i) => (even.shares[i]?.total ?? 0) - s.total);
  return { fair, even, overpay };
}
